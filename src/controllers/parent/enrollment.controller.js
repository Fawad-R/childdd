// controllers/parent/enrollment.controller.js
const EnrollmentApplication = require('../../models/EnrollmentApplication');
const Child = require('../../models/Child');

// Get all enrollments for logged-in parent
exports.getParentEnrollments = async (req, res, next) => {
  try {
    const parentId = req.user._id;
    
    // Find all children associated with this parent
    const children = await Child.find({
      tenantId: req.tenantId,
      'parents.userId': parentId
    }).select('_id profile.firstName profile.lastName profile.avatar');

    // Get enrollment applications for these children
    const childIds = children.map(c => c._id);
    
    const enrollments = await EnrollmentApplication.find({
      tenantId: req.tenantId,
      childId: { $in: childIds }
    })
    .populate('childId', 'profile')
    .sort({ createdAt: -1 });

    res.json({
      success: true,
      data: {
        children: children.map(child => ({
          _id: child._id,
          name: `${child.profile.firstName} ${child.profile.lastName}`,
          avatar: child.profile.avatar,
          enrollment: enrollments.find(e => e.childId._id.toString() === child._id.toString())
        }))
      }
    });
  } catch (error) {
    next(error);
  }
};

// Get specific enrollment by child ID
exports.getEnrollmentByChild = async (req, res, next) => {
  try {
    const { childId } = req.params;
    const parentId = req.user._id;

    // Verify parent has access to this child
    const child = await Child.findOne({
      _id: childId,
      tenantId: req.tenantId,
      'parents.userId': parentId
    });

    if (!child) {
      return res.status(403).json({
        success: false,
        message: 'Unauthorized access to this child'
      });
    }

    let enrollment = await EnrollmentApplication.findOne({
      childId,
      tenantId: req.tenantId
    }).populate('childId', 'profile');

    // If no enrollment exists, create one
    if (!enrollment) {
      enrollment = await EnrollmentApplication.create({
        childId,
        tenantId: req.tenantId,
        createdBy: parentId,
        status: 'draft'
      });
    }

    res.json({
      success: true,
      data: enrollment
    });
  } catch (error) {
    next(error);
  }
};

// Update enrollment section
exports.updateEnrollmentSection = async (req, res, next) => {
  try {
    const { childId } = req.params;
    const { section, data } = req.body;
    const parentId = req.user._id;

    // Verify access
    const child = await Child.findOne({
      _id: childId,
      tenantId: req.tenantId,
      'parents.userId': parentId
    });

    if (!child) {
      return res.status(403).json({
        success: false,
        message: 'Unauthorized'
      });
    }

    let enrollment = await EnrollmentApplication.findOne({
      childId,
      tenantId: req.tenantId
    });

    if (!enrollment) {
      enrollment = await EnrollmentApplication.create({
        childId,
        tenantId: req.tenantId,
        createdBy: parentId
      });
    }

    // Update the specific section
    const updatePath = {};
    const completionPath = `completionStatus.${section}`;
    
    // Map section names to data fields
    const sectionMapping = {
      generalInfo: 'generalInfo',
      addressInfo: 'addressInfo',
      healthInfo: 'healthInfo',
      agreements: 'agreements',
      signature: 'signature'
    };

    if (sectionMapping[section]) {
      updatePath[sectionMapping[section]] = data;
      updatePath[`${completionPath}.completed`] = true;
      updatePath[`${completionPath}.completedAt`] = new Date();
    }

    enrollment = await EnrollmentApplication.findOneAndUpdate(
      { _id: enrollment._id },
      { $set: updatePath },
      { new: true, runValidators: true }
    );

    // Calculate progress
    enrollment.calculateProgress();
    enrollment.updateStatus();
    await enrollment.save();

    res.json({
      success: true,
      message: 'Section updated successfully',
      data: enrollment
    });
  } catch (error) {
    next(error);
  }
};

// Submit enrollment
exports.submitEnrollment = async (req, res, next) => {
  try {
    const { childId } = req.params;
    const parentId = req.user._id;

    const enrollment = await EnrollmentApplication.findOne({
      childId,
      tenantId: req.tenantId,
      createdBy: parentId
    });

    if (!enrollment) {
      return res.status(404).json({
        success: false,
        message: 'Enrollment not found'
      });
    }

    // Check if all sections are completed
    const allCompleted = Object.values(enrollment.completionStatus)
      .every(section => section.completed);

    if (!allCompleted) {
      return res.status(400).json({
        success: false,
        message: 'Please complete all sections before submitting'
      });
    }

    enrollment.status = 'submitted';
    enrollment.submittedAt = new Date();
    await enrollment.save();

    // Update child enrollment status
    await Child.findByIdAndUpdate(childId, {
      'enrollment.status': 'pending'
    });

    res.json({
      success: true,
      message: 'Enrollment submitted successfully',
      data: enrollment
    });
  } catch (error) {
    next(error);
  }
};

// Save signature
exports.saveSignature = async (req, res, next) => {
  try {
    const { childId } = req.params;
    const { signatureData } = req.body;
    const parentId = req.user._id;

    const enrollment = await EnrollmentApplication.findOne({
      childId,
      tenantId: req.tenantId,
      createdBy: parentId
    });

    if (!enrollment) {
      return res.status(404).json({
        success: false,
        message: 'Enrollment not found'
      });
    }

    enrollment.signature = {
      signatureData,
      signedBy: `${req.user.profile.firstName} ${req.user.profile.lastName}`,
      signedAt: new Date(),
      ipAddress: req.ip
    };

    enrollment.completionStatus.signature.completed = true;
    enrollment.completionStatus.signature.completedAt = new Date();

    enrollment.calculateProgress();
    enrollment.updateStatus();
    await enrollment.save();

    res.json({
      success: true,
      message: 'Signature saved successfully',
      data: enrollment
    });
  } catch (error) {
    next(error);
  }
};

// Upload document
exports.uploadDocument = async (req, res, next) => {
  try {
    const { childId } = req.params;
    const { type, name, url, expiryDate } = req.body;
    const parentId = req.user._id;

    const enrollment = await EnrollmentApplication.findOne({
      childId,
      tenantId: req.tenantId,
      createdBy: parentId
    });

    if (!enrollment) {
      return res.status(404).json({
        success: false,
        message: 'Enrollment not found'
      });
    }

    enrollment.documents.push({
      type,
      name,
      url,
      uploadedAt: new Date(),
      expiryDate
    });

    await enrollment.save();

    res.json({
      success: true,
      message: 'Document uploaded successfully',
      data: enrollment.documents
    });
  } catch (error) {
    next(error);
  }
};