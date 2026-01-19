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
 * PUT /parent/children/:childId
 * Parent updates their child's profile
 */
exports.updateMyChild = async (req, res, next) => {
  try {
    const parentId = req.user._id;
    const tenantId = req.user.tenantId;
    const { childId } = req.params;
    console.log('parentId',parentId)
    console.log('tenantId',tenantId)
    console.log('childId',childId)
    // Validate child exists and belongs to this parent
    const child = await Child.findOne({
      _id: childId,
      tenantId,
      'parents.userId': parentId,
    });
    console.log('child',child)


    if (!child) {
      return next(new ApiError(404, 'Child not found or you do not have access'));
    }

    // Extract payload sections
    const { basic, enrollment, medical, guardians } = req.body;

    // Prepare update object
    const updateData = {};

    // 1. Basic Information
    if (basic) {
      if (basic.name) {
        const [firstName, ...rest] = basic.name.trim().split(' ');
        updateData['profile.firstName'] = firstName;
        updateData['profile.lastName'] = rest.join(' ') || ' ';
      }
      if (basic.dob) {
        updateData['profile.dateOfBirth'] = new Date(basic.dob);
      }
      if (basic.gender) {
        updateData['profile.gender'] = basic.gender;
      }
      if (basic.address !== undefined) {
        updateData['profile.address'] = basic.address;
      }
    }

    // 2. Enrollment Information
    if (enrollment?.enrollmentDate) {
      updateData['enrollment.enrollmentDate'] = new Date(enrollment.enrollmentDate);
    }

    // 3. Medical Information
    if (medical) {
      if (medical.allergies !== undefined) {
        updateData['profile.allergies'] = Array.isArray(medical.allergies) 
          ? medical.allergies 
          : [];
      }
      if (medical.medicalConditions !== undefined) {
        updateData['profile.medicalConditions'] = Array.isArray(medical.medicalConditions) 
          ? medical.medicalConditions 
          : [];
      }
      if (medical.specialNeeds !== undefined) {
        updateData['profile.specialNeeds'] = Array.isArray(medical.specialNeeds) 
          ? medical.specialNeeds 
          : [];
      }

      // Emergency contact (stored in emergencyContacts array)
      if (medical.emergencyContact !== undefined || medical.doctorName !== undefined || medical.doctorContact !== undefined) {
        const emergencyContacts = [];

        // Add emergency contact if provided
        if (medical.emergencyContact) {
          emergencyContacts.push({
            name: medical.emergencyContact,
            relationship: 'emergency',
            phone: medical.emergencyContact,
            priority: 1,
          });
        }

        // Add doctor as emergency contact if provided
        if (medical.doctorName || medical.doctorContact) {
          emergencyContacts.push({
            name: medical.doctorName || 'Doctor',
            relationship: 'doctor',
            phone: medical.doctorContact || '',
            priority: 2,
          });
        }

        if (emergencyContacts.length > 0) {
          updateData['emergencyContacts'] = emergencyContacts;
        }
      }

      // Handle documents (vaccination records, prescriptions, etc.)
      if (medical.documents && Array.isArray(medical.documents)) {
        const processedDocuments = medical.documents.map(doc => ({
          type: doc.type?.includes('pdf') ? 'immunization' : 'medical',
          name: doc.name || 'Uploaded Document',
          url: doc.data || '', // Base64 data or URL
          uploadedAt: doc.uploadedAt ? new Date(doc.uploadedAt) : new Date(),
          expiryDate: null,
        }));

        updateData['documents'] = processedDocuments;
      }

      // Store medicine info in notes field
      if (medical.medicine !== undefined) {
        const medicineNote = medical.medicine ? `Emergency Medicine: ${medical.medicine}` : '';
        updateData['notes'] = medicineNote;
      }
    }

    // 4. Guardians / Authorized Pickup Persons
    if (guardians && Array.isArray(guardians)) {
      // Primary guardian (first in array)
      const primaryGuardian = guardians[0];
      
      if (primaryGuardian) {
        // Update primary parent info
        const parentIndex = child.parents.findIndex(p => p.isPrimary);
        
        if (parentIndex !== -1) {
          // Update existing primary parent
          updateData[`parents.${parentIndex}.relationship`] = primaryGuardian.relationship || 'guardian';
          
          // Note: We don't update name, phone, email here as they're stored in User model
          // If you need to update those, you'd need to update the User document separately
        }
      }

      // Authorized pickup persons (remaining guardians)
      const authorizedPickupPersons = guardians.slice(1).map(guardian => ({
        name: guardian.name || '',
        relationship: guardian.relationship || '',
        phone: guardian.phone || '',
        idVerified: false,
        photo: '',
      }));

      if (authorizedPickupPersons.length > 0) {
        updateData['authorizedPickup'] = authorizedPickupPersons;
      } else {
        updateData['authorizedPickup'] = [];
      }
    }

    // Perform the update
    const updatedChild = await Child.findByIdAndUpdate(
      childId,
      { $set: updateData },
      { new: true, runValidators: true }
    ).populate('enrollment.enrollmentId', 'completionStatus overallProgress status applicationNumber');

    res.status(200).json({
      success: true,
      message: 'Child profile updated successfully',
      data: updatedChild,
    });
  } catch (err) {
    console.error('Update child error:', err);
    next(err);
  }
};

/**
 * GET /parent/children/:childId
 * Parent retrieves their child's complete profile
 */
exports.getMyChildProfile = async (req, res, next) => {
  try {
    const parentId = req.user._id;
    const tenantId = req.user.tenantId;
    const { childId } = req.params;

    // Find child and validate access
    const child = await Child.findOne({
      _id: childId,
      tenantId,
      'parents.userId': parentId,
    })
      .populate('enrollment.enrollmentId', 'completionStatus overallProgress status applicationNumber')
      .populate('parents.userId', 'email phone profile.firstName profile.lastName');

    if (!child) {
      return next(new ApiError(404, 'Child not found or you do not have access'));
    }

    // Transform to match frontend format
    const transformedData = {
      basic: {
        name: `${child.profile.firstName} ${child.profile.lastName}`.trim(),
        dob: child.profile.dateOfBirth,
        gender: child.profile.gender,
        address: child.profile.address || '',
      },
      enrollment: {
        enrollmentDate: child.enrollment.enrollmentDate,
        status: child.enrollment.status,
      },
      medical: {
        allergies: child.profile.allergies || [],
        medicalConditions: child.profile.medicalConditions || [],
        specialNeeds: child.profile.specialNeeds || [],
        emergencyContact: child.emergencyContacts?.find(ec => ec.relationship === 'emergency')?.phone || '',
        medicine: child.notes || '',
        doctorName: child.emergencyContacts?.find(ec => ec.relationship === 'doctor')?.name || '',
        doctorContact: child.emergencyContacts?.find(ec => ec.relationship === 'doctor')?.phone || '',
        documents: child.documents?.map(doc => ({
          name: doc.name,
          type: doc.type,
          data: doc.url,
          uploadedAt: doc.uploadedAt,
          size: 0, // Size not stored in DB
        })) || [],
      },
      guardians: [],
    };

    // Build guardians array
    // Primary guardian first
    const primaryParent = child.parents.find(p => p.isPrimary);
    if (primaryParent && primaryParent.userId) {
      const parentUser = primaryParent.userId;
      transformedData.guardians.push({
        id: 'primary',
        name: `${parentUser.profile?.firstName || ''} ${parentUser.profile?.lastName || ''}`.trim(),
        relationship: primaryParent.relationship || 'guardian',
        phone: parentUser.phone || '',
        email: parentUser.email || '',
        initials: parentUser.profile?.firstName?.[0]?.toUpperCase() || 'P',
        bgColor: 'bg-cyan-100',
      });
    }

    // Add authorized pickup persons
    if (child.authorizedPickup && child.authorizedPickup.length > 0) {
      child.authorizedPickup.forEach((person, idx) => {
        const colors = ['bg-pink-100', 'bg-yellow-100', 'bg-green-100', 'bg-purple-100'];
        transformedData.guardians.push({
          id: `pickup-${idx}`,
          name: person.name,
          relationship: person.relationship,
          phone: person.phone,
          email: '',
          initials: person.name?.split(' ').map(n => n[0]).join('').toUpperCase() || 'AP',
          bgColor: colors[idx % colors.length],
        });
      });
    }

    res.status(200).json({
      success: true,
      data: transformedData,
    });
  } catch (err) {
    console.error('Get child profile error:', err);
    next(err);
  }
};
/**
 * PUT /parent/children/:id
 * Update child info (only fields allowed for parent)
 */
// exports.updateMyChild = async (req, res, next) => {
//   try {
//     const parentId = req.user._id;
//     const childId = req.params.id;

//     // Check if child belongs to this parent
//     const child = await Child.findOne({
//       _id: childId,
//       'parents.userId': parentId,
//     });

//     if (!child) {
//       return next(new ApiError(404, 'Child not found or not authorized'));
//     }

//     // Build the update object with proper dot notation
//     const updates = {};

//     // Handle nested profile fields
//     if (req.body['profile.allergies'] !== undefined) {
//       updates['profile.allergies'] = req.body['profile.allergies'];
//     }
//     if (req.body['profile.medicalConditions'] !== undefined) {
//       updates['profile.medicalConditions'] = req.body['profile.medicalConditions'];
//     }
//     if (req.body['profile.specialNeeds'] !== undefined) {
//       updates['profile.specialNeeds'] = req.body['profile.specialNeeds'];
//     }

//     // Handle top-level arrays
//     if (req.body.emergencyContacts !== undefined) {
//       updates.emergencyContacts = req.body.emergencyContacts;
//     }
//     if (req.body.authorizedPickup !== undefined) {
//       updates.authorizedPickup = req.body.authorizedPickup;
//     }

//     // Perform the update
//     const updatedChild = await Child.findByIdAndUpdate(
//       childId,
//       { $set: updates },
//       { new: true, runValidators: true }
//     )
//       .populate('parents.userId', 'profile email')
//       .populate('classroom.current', 'title grade teacher')
//       .populate('enrollment.enrollmentId', 'completionStatus overallProgress status applicationNumber');

//     res.json({
//       success: true,
//       message: 'Child updated successfully',
//       data: updatedChild,
//     });
//   } catch (err) {
//     next(err);
//   }
// };