const { default: mongoose } = require('mongoose');
const Child = require('../../models/Child');
const Tenant = require('../../models/Tenant');
const EnrollmentApplication = require('../../models/EnrollmentApplication');
const ApiError = require('../../utils/ApiError');
const User = require('../../models/User');

// Add this helper at the top of child.controller.js
const cloudinary = require('../../config/cloudinary');

/**
 * Uploads base64 documents to Cloudinary and returns clean document objects.
 * Skips documents that already have a URL (already uploaded).
 */
const uploadDocumentsToCloudinary = async (documents = []) => {
  const uploaded = await Promise.all(
    documents.map(async (doc) => {
      // Already a Cloudinary URL — no re-upload needed
      if (doc.url && !doc.data) {
        return doc;
      }

      // Must have base64 data to upload
      if (!doc.data) return null;

      try {
        const result = await cloudinary.uploader.upload(doc.data, {
          folder: 'child_documents',
          resource_type: 'auto',
          public_id: `${Date.now()}_${doc.name?.replace(/\s+/g, '_') || 'document'}`,
        });

        return {
          type: doc.type?.includes('pdf') ? 'immunization' : 'medical',
          name: doc.name || 'Uploaded Document',
          url: result.secure_url,
          uploadedAt: doc.uploadedAt ? new Date(doc.uploadedAt) : new Date(),
          expiryDate: null,
        };
      } catch (err) {
        console.error(`Failed to upload document "${doc.name}":`, err.message);
        return null; // skip failed uploads
      }
    })
  );

  return uploaded.filter(Boolean); // remove nulls
};
/**
 * HELPER FUNCTION: Sync Enrollment Completion Status
 * Automatically updates enrollment sections based on child data
 */
const syncEnrollmentCompletion = async (child, enrollmentId) => {
  try {
    console.log('child, enrollmentId >>>>',child, enrollmentId)
    const enrollment = await EnrollmentApplication.findById(enrollmentId);
    console.log('child, enrollmentId >>>>',enrollment)

    if (!enrollment) return;

    const updates = {};
    const now = new Date();

    // 1. CHECK GENERAL INFO (name, dob, gender)
    const hasGeneralInfo = 
      child.profile?.firstName && 
      child.profile?.lastName && 
      child.profile?.dateOfBirth && 
      child.profile?.gender;

    if (hasGeneralInfo && !enrollment.completionStatus.generalInfo.completed) {
      updates['completionStatus.generalInfo.completed'] = true;
      updates['completionStatus.generalInfo.completedAt'] = now;
      
      // Also update the generalInfo data in enrollment
      updates['generalInfo'] = {
        firstName: child.profile.firstName,
        lastName: child.profile.lastName,
        dateOfBirth: child.profile.dateOfBirth,
        gender: child.profile.gender,
        nickname: child.profile.nickname || ''
      };
    }

    // 2. CHECK ADDRESS INFO
    const hasAddressInfo = child.profile?.address;
    
    if (hasAddressInfo && !enrollment.completionStatus.addressInfo.completed) {
      updates['completionStatus.addressInfo.completed'] = true;
      updates['completionStatus.addressInfo.completedAt'] = now;
      
      // Parse address if it's a string, or use structured data
      updates['addressInfo'] = {
        street: child.profile.address,
        city: '',
        state: '',
        zipCode: '',
        country: 'USA'
      };
    }

    // 3. CHECK HEALTH INFO (allergies, medical conditions, emergency contacts)
    const hasHealthInfo = 
      (child.profile?.allergies && child.profile.allergies.length > 0) ||
      (child.profile?.medicalConditions && child.profile.medicalConditions.length > 0) ||
      (child.emergencyContacts && child.emergencyContacts.length > 0);

    if (hasHealthInfo && !enrollment.completionStatus.healthInfo.completed) {
      updates['completionStatus.healthInfo.completed'] = true;
      updates['completionStatus.healthInfo.completedAt'] = now;
      
      // Find doctor and emergency contacts
      const doctorContact = child.emergencyContacts?.find(ec => ec.relationship === 'doctor');
      
      updates['healthInfo'] = {
        allergies: child.profile.allergies || [],
        medicalConditions: child.profile.medicalConditions || [],
        specialNeeds: child.profile.specialNeeds?.join(', ') || '',
        medications: [],
        pediatrician: {
          name: doctorContact?.name || '',
          phone: doctorContact?.phone || '',
          clinic: ''
        }
      };
    }

    // 4. SYNC PARENT INFO from child.parents
    if (child.parents && child.parents.length > 0) {
      const parentInfoArray = [];
      
      for (const parent of child.parents) {
        const populatedParent = await User.findById(parent.userId);
        if (populatedParent) {
          parentInfoArray.push({
            userId: parent.userId,
            firstName: populatedParent.profile?.firstName || '',
            lastName: populatedParent.profile?.lastName || '',
            email: populatedParent.email || '',
            phone: populatedParent.profile?.phone || '',
            relationship: parent.relationship || 'guardian',
            isPrimary: parent.isPrimary || false
          });
        }
      }
      
      if (parentInfoArray.length > 0) {
        updates['parentInfo'] = parentInfoArray;
      }
    }

    // 5. SYNC EMERGENCY CONTACTS
    if (child.emergencyContacts && child.emergencyContacts.length > 0) {
      updates['emergencyContacts'] = child.emergencyContacts.map((ec, index) => ({
        name: ec.name,
        phone: ec.phone,
        relationship: ec.relationship,
        priority: ec.priority || index + 1
      }));
    }

    // 6. SYNC AUTHORIZED PICKUP
    if (child.authorizedPickup && child.authorizedPickup.length > 0) {
      updates['authorizedPickup'] = child.authorizedPickup.map(ap => ({
        name: ap.name,
        relationship: ap.relationship,
        phone: ap.phone,
        idVerified: ap.idVerified || false
      }));
    }

    // 7. SYNC DOCUMENTS
    if (child.documents && child.documents.length > 0) {
      updates['documents'] = child.documents.map(doc => ({
        type: doc.type,
        name: doc.name,
        url: doc.url,
        uploadedAt: doc.uploadedAt,
        expiryDate: doc.expiryDate
      }));
    }

    // Apply updates if any exist
    if (Object.keys(updates).length > 0) {
      await EnrollmentApplication.findByIdAndUpdate(
        enrollmentId,
        { $set: updates },
        { new: true }
      );

      // Recalculate progress and update status
      const updatedEnrollment = await EnrollmentApplication.findById(enrollmentId);
      updatedEnrollment.calculateProgress();
      updatedEnrollment.updateStatus();
      await updatedEnrollment.save();
    }
  } catch (error) {
    console.error('Error syncing enrollment completion:', error);
  }
};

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
 * POST /parent/children
 * Parent adds a new child (linked to themselves) + auto-create enrollment
 */
exports.createMyChild = async (req, res, next) => {
  try {
    const parentId = req.user._id;
    const tenantId = req.user.tenantId;

    const { name, age, joiningDate, contact, medical } = req.body; // 👈 add medical

    if (!name || !joiningDate) {
      return next(new ApiError(400, 'Missing required fields: name or joiningDate'));
    }

    const [firstName, ...rest] = name.trim().split(' ');
    const lastName = rest.join(' ') || ' ';
    const dateOfBirth = age
      ? new Date(new Date().setFullYear(new Date().getFullYear() - Number(age)))
      : null;

    // ── Upload documents to Cloudinary if provided ──────────────────────────
    let uploadedDocuments = [];
    if (medical?.documents?.length) {
      uploadedDocuments = await uploadDocumentsToCloudinary(medical.documents);
    }
    // ────────────────────────────────────────────────────────────────────────

    const enrollmentApplication = await EnrollmentApplication.create({
      tenantId,
      childId: new mongoose.Types.ObjectId(),
      createdBy: parentId,
      status: 'draft',
      parentInfo: [
        {
          firstName: req.user.profile.firstName || '',
          lastName: req.user.profile.lastName || '',
          email: req.user.email,
          phone: req.user.phone || contact || '',
          relationship: 'guardian',
        },
      ],
    });

    const enrollment = {
      enrollmentId: enrollmentApplication._id,
      enrollmentDate: new Date(joiningDate),
      status: 'pending',
    };

    const profile = {
      firstName,
      lastName,
      dateOfBirth,
      gender: 'other',
      avatar: '',
      bloodGroup: '',
      allergies: [],
      medicalConditions: [],
      specialNeeds: [],
    };

    const parents = [
      {
        userId: parentId,
        relationship: 'guardian',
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
      documents: uploadedDocuments, // 👈 save uploaded docs
    };

    const child = await Child.create(childData);

    enrollmentApplication.childId = child._id;
    await enrollmentApplication.save();

    await syncEnrollmentCompletion(child, enrollmentApplication._id);
    await Tenant.findByIdAndUpdate(tenantId, { $inc: { 'currentCounts.children': 1 } });

    const populatedChild = await Child.findById(child._id).populate(
      'enrollment.enrollmentId',
      'completionStatus overallProgress status applicationNumber'
    );

    res.status(201).json({
      success: true,
      message: 'Child added successfully',
      data: populatedChild,
    });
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

    const emergencyContact = child.emergencyContacts.find(ec => ec.relationship === 'emergency');
    const doctorContact = child.emergencyContacts.find(ec => ec.relationship === 'doctor');
    const medicineMatch = child.notes?.match(/Emergency Medicine: (.+)/);
    const medicine = medicineMatch ? medicineMatch[1] : '';

    const guardians = [];
    const primaryParent = child.parents.find(p => p.isPrimary);
    if (primaryParent && primaryParent.userId) {
      guardians.push({
        id: 'primary',
        name: primaryParent.userId.profile ? 
          `${primaryParent.userId.profile.firstName || ''} ${primaryParent.userId.profile.lastName || ''}`.trim() : '',
        relationship: primaryParent.relationship || '',
        phone: primaryParent.userId.profile?.phone || '',
        email: primaryParent.userId.email || '',
        isPrimary: true,
      });
    }

    child.authorizedPickup?.forEach(pickup => {
      guardians.push({
        id: pickup._id.toString(),
        name: pickup.name || '',
        relationship: pickup.relationship || '',
        phone: pickup.phone || '',
        email: '',
        isPrimary: false,
      });
    });

    res.json({
      success: true,
      data: {
        basic: {
          name: child.fullName,
          age: child.age,
          dob: child.profile.dateOfBirth,
          gender: child.profile.gender,
          avatar: child.profile.avatar,
          address: child.profile.address || '',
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
          emergencyContact: emergencyContact?.phone || '',
          medicine: medicine,
          doctorName: doctorContact?.name || '',
          doctorContact: doctorContact?.phone || '',
        },
        parents: child.parents,
        guardians: guardians,
        emergencyContacts: child.emergencyContacts,
        authorizedPickup: child.authorizedPickup,
        documents: child.documents.map(doc => ({
          _id: doc._id,
          type: doc.type,
          name: doc.name,
          uploadedAt: doc.uploadedAt,
          expiryDate: doc.expiryDate,
        })),
        notes: child.notes,
      },
    });
  } catch (err) {
    console.error('Get child profile error:', err);
    next(err);
  }
};

/**
 * PUT /parent/children/:id
 * Update child info and sync enrollment completion
 */
exports.updateMyChild = async (req, res, next) => {
  try {
    const parentId = req.user._id;
    const tenantId = req.user.tenantId;
    const childId = req.params.id;

    const child = await Child.findOne({
      _id: childId,
      tenantId,
      'parents.userId': parentId,
    });

    if (!child) {
      return next(new ApiError(404, 'Child not found or you do not have access'));
    }

    const { basic, enrollment, medical, guardians } = req.body;
    const updateData = {};

    // 1. Basic Information
    if (basic) {
      if (basic.name) {
        const [firstName, ...rest] = basic.name.trim().split(' ');
        updateData['profile.firstName'] = firstName;
        updateData['profile.lastName'] = rest.join(' ') || '';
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

      const emergencyContacts = [];
      if (medical.emergencyContact) {
        emergencyContacts.push({
          name: medical.emergencyContact,
          relationship: 'emergency',
          phone: medical.emergencyContact,
          priority: 1,
        });
      }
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

      // ── Upload documents to Cloudinary ──────────────────────────────────
      if (medical.documents !== undefined) {
        if (Array.isArray(medical.documents) && medical.documents.length > 0) {
          updateData['documents'] = await uploadDocumentsToCloudinary(medical.documents);
        } else {
          updateData['documents'] = [];
        }
      }
      // ────────────────────────────────────────────────────────────────────

      if (medical.medicine !== undefined) {
        updateData['notes'] = medical.medicine
          ? `Emergency Medicine: ${medical.medicine}`
          : '';
      }
    }

    // 4. Guardians / Authorized Pickup Persons
    if (guardians && Array.isArray(guardians)) {
      const primaryGuardian = guardians.find(g => g.id === 'primary' || g.isPrimary);
      const otherGuardians = guardians.filter(g => g.id !== 'primary' && !g.isPrimary);

      if (primaryGuardian) {
        const parentIndex = child.parents.findIndex(p => p.isPrimary);

        if (parentIndex !== -1 && primaryGuardian.relationship) {
          updateData[`parents.${parentIndex}.relationship`] = primaryGuardian.relationship;
        }

        if (primaryGuardian.name || primaryGuardian.phone || primaryGuardian.email) {
          const primaryParent = child.parents.find(p => p.isPrimary);
          if (primaryParent) {
            const userUpdateData = {};

            if (primaryGuardian.name) {
              const [firstName, ...lastName] = primaryGuardian.name.trim().split(' ');
              userUpdateData['profile.firstName'] = firstName;
              userUpdateData['profile.lastName'] = lastName.join(' ') || '';
            }
            if (primaryGuardian.phone) {
              userUpdateData['profile.phone'] = primaryGuardian.phone;
            }
            if (primaryGuardian.email) {
              userUpdateData['email'] = primaryGuardian.email;
            }

            await User.findByIdAndUpdate(primaryParent.userId, { $set: userUpdateData });
          }
        }
      }

      const authorizedPickupPersons = otherGuardians.map(guardian => ({
        name: guardian.name || '',
        relationship: guardian.relationship || '',
        phone: guardian.phone || '',
        idVerified: false,
        photo: '',
      }));

      updateData['authorizedPickup'] = authorizedPickupPersons;
    }

    // Perform the update
    const updatedChild = await Child.findByIdAndUpdate(
      childId,
      { $set: updateData },
      { new: true, runValidators: true }
    )
      .populate('enrollment.enrollmentId', 'completionStatus overallProgress status applicationNumber')
      .populate('parents.userId', 'email profile');

    // Sync enrollment completion status
    await syncEnrollmentCompletion(updatedChild, updatedChild.enrollment.enrollmentId);

    // Fetch final child with refreshed enrollment data
    const finalChild = await Child.findById(childId)
      .populate('enrollment.enrollmentId', 'completionStatus overallProgress status applicationNumber')
      .populate('parents.userId', 'email profile');

    res.status(200).json({
      success: true,
      message: 'Child profile updated successfully',
      data: finalChild,
    });
  } catch (err) {
    console.error('Update child error:', err);
    next(err);
  }
};

exports.deleteChild = async (req, res, next) => {
  try {
    const parentId = req.user._id;
    const tenantId = req.user.tenantId;
    const childId = req.params.id;

    // Check child exists AND belongs to this parent
    const child = await Child.findOne({
      _id: childId,
      tenantId,
      'parents.userId': parentId,
    });

    if (!child) {
      return next(
        new ApiError(404, 'Child not found or you do not have access')
      );
    }

    // Delete child
    await Child.deleteOne({ _id: childId });

    // Update tenant children count
    await Tenant.findByIdAndUpdate(tenantId, {
      $inc: { 'currentCounts.children': -1 },
    });

    res.status(200).json({
      success: true,
      message: 'Child deleted successfully',
    });
  } catch (error) {
    next(error);
  }
};
