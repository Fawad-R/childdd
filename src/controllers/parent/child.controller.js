const { default: mongoose } = require('mongoose');
const Child = require('../../models/Child');
const Tenant = require('../../models/Tenant');
const EnrollmentApplication = require('../../models/EnrollmentApplication');
const ApiError = require('../../utils/ApiError');

/**
 * GET /parent/children
 * List all children linked to this parent
 */
exports.getMyChildren = async (req, res, next) => {
  try {
    const parentId = req.user._id;

    const children = await Child.find({ 'parents.userId': parentId })
      .populate('enrollment.enrollmentId', 'completionStatus overallProgress status applicationNumber')
      .select('profile enrollment classroom parents');

    res.json({ success: true, data: children });
  } catch (err) {
    next(err);
  }
};

/**
 * GET /parent/children/:id/profile
 * Get a child profile if the child belongs to the logged-in parent
 */
exports.getMyChildProfile = async (req, res, next) => {
  try {
    const parentId = req.user._id;
    const childId = req.params.id;

    const child = await Child.findOne({ _id: childId, 'parents.userId': parentId })
      .populate('parents.userId', 'profile email phone')
      .populate('classroom.current', 'title grade teacher')
      .populate('classroom.history.classroom', 'title grade teacher')
      .populate('enrollment.enrollmentId', 'completionStatus overallProgress status applicationNumber');

    if (!child) return next(new ApiError(404, 'Child not found'));

    res.json({
      success: true,
      data: {
        basic: {
          name: child.fullName,
          age: child.age,
          dob: child.profile.dateOfBirth,
          gender: child.profile.gender,
          avatar: child.profile.avatar,
        },
        enrollment: child.enrollment,
        classroom: {
          current: child.classroom.current,
          history: child.classroom.history,
        },
        medical: {
          allergies: child.profile.allergies,
          medicalConditions: child.profile.medicalConditions,
          specialNeeds: child.profile.specialNeeds,
        },
        parents: child.parents,
        emergencyContacts: child.emergencyContacts,
        documents: child.documents,
      },
    });
  } catch (err) {
    next(err);
  }
};

/**
 * POST /parent/children
 * Parent adds a new child (linked to themselves) + auto-create enrollment
 */
exports.createMyChild = async (req, res, next) => {
  try {
    const parentId = req.user._id;
    const tenantId = req.user.tenantId;

    // Frontend payload
    const { name, age, joiningDate, contact } = req.body;

    if (!name || !joiningDate) {
      return next(new ApiError(400, 'Missing required fields: name or joiningDate'));
    }

    // Split full name into first and last
    const [firstName, ...rest] = name.trim().split(' ');
    const lastName = rest.join(' ') || ' ';

    // Convert age to dateOfBirth (approximate)
    const dateOfBirth = age ? new Date(new Date().setFullYear(new Date().getFullYear() - Number(age))) : null;

    // Create enrollment application first
    const enrollmentApplication = await EnrollmentApplication.create({
      tenantId,
      childId: new mongoose.Types.ObjectId(), // Temporary ID, will be updated
      createdBy: parentId,
      status: 'draft',
      parentInfo: [
        {
          firstName: req.user.profile.firstName || '',
          lastName: req.user.profile.lastName || '',
          email: req.user.email,
          phone: req.user.phone || contact || '',
          relationship: 'father', // You can make this dynamic
        },
      ],
    });

    // Minimal enrollment object
    const enrollment = {
      enrollmentId: enrollmentApplication._id,
      enrollmentDate: new Date(joiningDate),
      status: 'pending',
    };

    // Minimal profile object
    const profile = {
      firstName,
      lastName,
      dateOfBirth,
      gender: 'other', // default if not provided
      avatar: '',
      bloodGroup: '',
      allergies: [],
      medicalConditions: [],
      specialNeeds: [],
    };

    // Minimal parents array
    const parents = [
      {
        userId: parentId,
        relationship: 'father',
        isPrimary: true,
        emergencyContact: true,
      },
    ];

    const childData = {
      tenantId,
      profile,
      enrollment,
      parents,
      emergencyContacts: [],
      authorizedPickup: [],
      classroom: {},
      createdBy: parentId,
    };

    const child = await Child.create(childData);

    // Update the enrollment application with the actual child ID
    enrollmentApplication.childId = child._id;
    await enrollmentApplication.save();

    // Increment tenant's child count
    await Tenant.findByIdAndUpdate(tenantId, { $inc: { 'currentCounts.children': 1 } });

    // Populate the enrollment before sending response
    const populatedChild = await Child.findById(child._id)
      .populate('enrollment.enrollmentId', 'completionStatus overallProgress status applicationNumber');

    res.status(201).json({ 
      success: true, 
      message: 'Child added successfully', 
      data: populatedChild 
    });
  } catch (err) {
    next(err);
  }
};

/**
 * PUT /parent/children/:id
 * Update child info (only fields allowed for parent)
 */
exports.updateMyChild = async (req, res, next) => {
  try {
    const parentId = req.user._id;
    const childId = req.params.id;

    // Check if child belongs to this parent
    const child = await Child.findOne({
      _id: childId,
      'parents.userId': parentId,
    });

    if (!child) {
      return next(new ApiError(404, 'Child not found or not authorized'));
    }

    // Build the update object with proper dot notation
    const updates = {};

    // Handle nested profile fields
    if (req.body['profile.allergies'] !== undefined) {
      updates['profile.allergies'] = req.body['profile.allergies'];
    }
    if (req.body['profile.medicalConditions'] !== undefined) {
      updates['profile.medicalConditions'] = req.body['profile.medicalConditions'];
    }
    if (req.body['profile.specialNeeds'] !== undefined) {
      updates['profile.specialNeeds'] = req.body['profile.specialNeeds'];
    }

    // Handle top-level arrays
    if (req.body.emergencyContacts !== undefined) {
      updates.emergencyContacts = req.body.emergencyContacts;
    }
    if (req.body.authorizedPickup !== undefined) {
      updates.authorizedPickup = req.body.authorizedPickup;
    }

    // Perform the update
    const updatedChild = await Child.findByIdAndUpdate(
      childId,
      { $set: updates },
      { new: true, runValidators: true }
    )
      .populate('parents.userId', 'profile email')
      .populate('classroom.current', 'title grade teacher')
      .populate('enrollment.enrollmentId', 'completionStatus overallProgress status applicationNumber');

    res.json({
      success: true,
      message: 'Child updated successfully',
      data: updatedChild,
    });
  } catch (err) {
    next(err);
  }
};