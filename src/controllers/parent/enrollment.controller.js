const EnrollmentApplication = require('../../models/EnrollmentApplication');
const Child = require('../../models/Child');

// Get all enrollments for logged-in parent
exports.getParentEnrollments = async (req, res, next) => {
  try {
    const parentId = req.user._id;
    
    const children = await Child.find({
      tenantId: req.tenantId,
      'parents.userId': parentId
    }).select('_id profile.firstName profile.lastName profile.avatar');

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

    const updatePath = {};
    const completionPath = `completionStatus.${section}`;
    
    const sectionMapping = {
      generalInfo: 'generalInfo',
      addressInfo: 'addressInfo',
      healthInfo: 'healthInfo',
      agreements: 'agreements',
      // signature: 'signature'
    };

if (section === "signature") {
  return res.status(400).json({
    success: false,
    message: "Signature must be saved using signature API"
  });
}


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

// Accept Terms and Conditions
exports.acceptTerms = async (req, res, next) => {
  try {
    const { childId } = req.params;
    const { termsAccepted, privacyAccepted, photoConsentAccepted } = req.body;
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

    // Update agreements
    enrollment.agreements = {
      termsAccepted: termsAccepted || false,
      privacyAccepted: privacyAccepted || false,
      photoConsentAccepted: photoConsentAccepted || false,
      acceptedAt: new Date()
    };

    // Mark agreements section as completed if all are accepted
    const allAccepted = termsAccepted && privacyAccepted && photoConsentAccepted;
    
    if (allAccepted) {
      enrollment.completionStatus.agreements.completed = true;
      enrollment.completionStatus.agreements.completedAt = new Date();
    } else {
      enrollment.completionStatus.agreements.completed = false;
    }

    enrollment.calculateProgress();
    enrollment.updateStatus();
    await enrollment.save();

    res.json({
      success: true,
      message: allAccepted ? 'Terms accepted successfully' : 'Please accept all terms to complete this section',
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

    if (!signatureData) {
      return res.status(400).json({
        success: false,
        message: 'Signature data is required'
      });
    }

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

    // Save signature
    enrollment.signature = {
      signatureData,
      signedBy: `${req.user.profile.firstName} ${req.user.profile.lastName}`,
      signedAt: new Date(),
      ipAddress: req.ip
    };

    // Mark signature section as completed
    enrollment.completionStatus.signature.completed = true;
    enrollment.completionStatus.signature.completedAt = new Date();
    enrollment.completionStatus.signature.signatureUrl = signatureData;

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
    const completionStatus = enrollment.completionStatus;
    const incompleteSections = [];

    if (!completionStatus.generalInfo.completed) incompleteSections.push('General Information');
    if (!completionStatus.addressInfo.completed) incompleteSections.push('Address Information');
    if (!completionStatus.healthInfo.completed) incompleteSections.push('Health Information');
    if (!completionStatus.agreements.completed) incompleteSections.push('Terms & Agreements');
    if (!completionStatus.signature.completed) incompleteSections.push('Signature');

    if (incompleteSections.length > 0) {
      return res.status(400).json({
        success: false,
        message: 'Please complete all sections before submitting',
        incompleteSections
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