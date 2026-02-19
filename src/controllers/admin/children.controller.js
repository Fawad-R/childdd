
// controllers/admin/children.controller.js
const  Child  = require('../../models/Child');
const  Tenant  = require('../../models/Tenant');

exports.getAllChildren = async (req, res, next) => {
  try {
    // const { status, page = 1, limit = 10, search } = req.query;
    const { status,search} = req.query;
    const pageNumber = parseInt(req.query.page) || 1;
const limitNumber = parseInt(req.query.limit) || 10;

    const query = { tenantId: req.tenantId };
    if (status) query['enrollment.status'] = status;
    if (search) {
      query.$or = [
        { 'profile.firstName': { $regex: search, $options: 'i' } },
        { 'profile.lastName': { $regex: search, $options: 'i' } }
      ];
    }
    
    const children = await Child.find(query)
      .populate('parents.userId', 'profile email')
      .populate('classroom.current')
      .limit(limitNumber)
      .skip((pageNumber - 1) * limitNumber)
      .sort({ createdAt: -1 });
    
    const count = await Child.countDocuments(query);
    
    res.json({
      success: true,
      data: {
        children,
        totalPages: Math.ceil(count / limitNumber),
        currentPage: pageNumber,
        total: count
      }
    });
  } catch (error) {
    next(error);
  }
};

exports.getChildById = async (req, res, next) => {
  try {
    const child = await Child.findOne({
      _id: req.params.id,
      tenantId: req.tenantId
    })
      .populate('parents.userId')
      .populate('classroom.current');
    
    res.json({
      success: true,
      data: child
    });
  } catch (error) {
    next(error);
  }
};

exports.createChild = async (req, res, next) => {
  try {
    const childData = {
      ...req.body,
      tenantId: req.tenantId,
      createdBy: req.user._id
    };
    console.log('childData',childData)
    const child = await Child.create(childData);
    console.log('childData',)
    
    // Update tenant children count
    await Tenant.findByIdAndUpdate(req.tenantId, {
      $inc: { 'currentCounts.children': 1 }
    });
    
    res.status(201).json({
      success: true,
      message: 'Child created successfully',
      data: child
    });
  } catch (error) {
    next(error);
  }
};

exports.updateChild = async (req, res, next) => {
  try {
    const updates = req.body;
    
    const child = await Child.findOneAndUpdate(
      { _id: req.params.id, tenantId: req.tenantId },
      updates,
      { new: true, runValidators: true }
    );
    
    res.json({
      success: true,
      message: 'Child updated successfully',
      data: child
    });
  } catch (error) {
    next(error);
  }
};

exports.deleteChild = async (req, res, next) => {
  try {
    await Child.findOneAndDelete({
      _id: req.params.id,
      tenantId: req.tenantId
    });
    
    // Update tenant children count
    await Tenant.findByIdAndUpdate(req.tenantId, {
      $inc: { 'currentCounts.children': -1 }
    });
    
    res.json({
      success: true,
      message: 'Child deleted successfully'
    });
  } catch (error) {
    next(error);
  }
};

exports.getChildrenList = async (req, res, next) => {
  try {
    const { page = 1, limit = 20, search } = req.query;

    const query = { tenantId: req.tenantId };

    if (search) {
      query.$or = [
        { 'profile.firstName': { $regex: search, $options: 'i' } },
        { 'profile.lastName': { $regex: search, $options: 'i' } },
        { 'enrollment.enrollmentId': { $regex: search, $options: 'i' } }
      ];
    }

    const children = await Child.find(query)
      .populate('parents.userId', 'profile.firstName profile.lastName')
      .populate('classroom.current', 'title grade')
      .select('profile enrollment status parents classroom')
      .sort({ createdAt: -1 })
      .limit(Number(limit))
      .skip((page - 1) * limit);

    const total = await Child.countDocuments(query);

    return res.json({
      success: true,
      data: {
        children,
        pagination: {
          total,
          totalPages: Math.ceil(total / limit),
          currentPage: Number(page)
        }
      }
    });
  } catch (err) {
    console.log('err in get child >>>>>>>>>>>')
    next(err);
  }
};

exports.getChildProfile = async (req, res, next) => {
  try {
    const child = await Child.findOne({
      _id: req.params.id,
      tenantId: req.tenantId
    })
      .populate('parents.userId', 'profile email phone')
      .populate('classroom.current', 'title grade teacher')
      .populate('classroom.history.classroom', 'title grade teacher');

    if (!child) return next(new ApiError(404, 'Child not found'));

    return res.json({
      success: true,
      data: {
        basic: {
          name: child.fullName,
          age: child.age,
          dob: child.profile.dateOfBirth,
          gender: child.profile.gender,
          avatar: child.profile.avatar
        },
        enrollment: child.enrollment,
        classroom: {
          current: child.classroom.current,
          history: child.classroom.history
        },
        medical: {
          allergies: child.profile.allergies,
          medicalConditions: child.profile.medicalConditions,
          specialNeeds: child.profile.specialNeeds
        },
        parents: child.parents, // already populated
        emergencyContacts: child.emergencyContacts,
        documents: child.documents
      }
    });
  } catch (err) {
    next(err);
  }
};

exports.getMedicalAlerts = async (req, res, next) => {
  try {
    const children = await Child.find({
      tenantId: req.tenantId,
      'profile.allergies.0': { $exists: true }
    }).select('profile.firstName profile.lastName profile.allergies classroom.current');

    return res.json({
      success: true,
      data: children
    });
  } catch (err) {
    next(err);
  }
};

exports.getDocumentsByChild = async (req, res, next) => {
  try {
    const child = await Child.findOne({
      _id: req.params.id,
      tenantId: req.tenantId
    });

    if (!child) return next(new ApiError(404, 'Child not found'));

    return res.json({
      success: true,
      data: child.documents
    });
  } catch (err) {
    next(err);
  }
};

exports.getChildrenStats = async (req, res, next) => {
  try {
    const tenantId = req.tenantId;

    const total = await Child.countDocuments({ tenantId });
    const active = await Child.countDocuments({ tenantId, status: 'active' });

    const medicalAlerts = await Child.countDocuments({
      tenantId,
      'profile.allergies.0': { $exists: true }
    });

    const signedDocs = await Child.aggregate([
      { $match: { tenantId } },
      { $unwind: '$documents' },
      { $count: 'count' }
    ]);

    return res.json({
      success: true,
      data: {
        totalChildren: total,
        activeStudents: active,
        medicalAlerts,
        signedDocuments: signedDocs[0]?.count || 0
      }
    });
  } catch (err) {
    next(err);
  }
};

exports.getChildrenByClassroom = async (req, res, next) => {
  try {
    const mongoose = require("mongoose");

    console.log("Fetching children for classroom:", req.params.id);

    // Convert string to ObjectId
    const classroomId = new mongoose.Types.ObjectId(req.params.id);

    const { search = "", page = 1, limit = 50 } = req.query;

    const query = {
      tenantId: req.tenantId,
      "classroom.current": classroomId,
    };

    if (search) {
      query.$or = [
        { "profile.firstName": { $regex: search, $options: "i" } },
        { "profile.lastName": { $regex: search, $options: "i" } },
      ];
    }

    const children = await Child.find(query)
      .populate("classroom.current", "title grade teacher")
      .populate("parents.userId", "profile.firstName profile.lastName")
      .select("profile classroom enrollment parents")
      .limit(Number(limit))
      .skip((page - 1) * limit)
      .sort({ createdAt: -1 });

    console.log("Children found:", children.length);

    const total = await Child.countDocuments(query);

    res.json({
      success: true,
      data: {
        children,
        pagination: {
          total,
          totalPages: Math.ceil(total / limit),
          currentPage: Number(page),
        },
      },
    });
  } catch (err) {
    next(err);
  }
};

