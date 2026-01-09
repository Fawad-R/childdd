
// controllers/admin/children.controller.js
const { Child } = require('../../models/Child');

exports.getAllChildren = async (req, res, next) => {
  try {
    const { status, page = 1, limit = 10, search } = req.query;
    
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
      .limit(limit * 1)
      .skip((page - 1) * limit)
      .sort({ createdAt: -1 });
    
    const count = await Child.countDocuments(query);
    
    res.json({
      success: true,
      data: {
        children,
        totalPages: Math.ceil(count / limit),
        currentPage: page,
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
    
    const child = await Child.create(childData);
    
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