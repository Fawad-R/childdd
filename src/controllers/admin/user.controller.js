// controllers/admin/user.controller.js

const User = require('../../models/User');
const Tenant = require('../../models/Tenant');
const bcrypt = require('bcryptjs');
const sendEmailService = require("../../services/send.email.service");
const crypto = require("crypto");

function generateTempPassword(length = 12) {
  return crypto.randomBytes(length).toString("base64").slice(0, length);
}

exports.createUser = async (req, res, next) => {
  try {
    console.log('>>>>>>>>>>>>> req',req.body)
    const { email, role, profile, password } = req.body;

    if (!email || !role || !profile?.firstName || !profile?.lastName) {
      return res.status(400).json({ message: 'Email, role and profile name required' });
    }

    // Only superadmin can create admin
    if (role === 'admin' && req.user.role !== 'superadmin') {
      return res.status(403).json({ message: 'Only superadmin can create admin users' });
    }

    const existing = await User.findOne({ email });
    console.log('>>>>>>>>>>>>> exisitng',existing)

    if (existing) {
      return res.status(409).json({ message: 'Email already exists' });
    }
    const p = generateTempPassword(8);
    console.log('p >>>>>>>>>>>',p)

    const hashedPassword = await bcrypt.hash(password || p, 10);

    const user = await User.create({
      email,
      role,
      profile,
      password: hashedPassword,
      tenantId: req.user.role === 'superadmin' ? null : req.tenantId,
      createdBy: req.user._id,
      approvalStatus: role === 'admin' ? 'pending' : 'approved'
    });
if(user.role=='parent'){
await Tenant.updateOne(
  { _id: req.tenantId },
  { $inc: { "currentCounts.staff": 1 } },
  // { session }
);
  // await sendEmailService.sendTempPasswordEmail({
  //     //  name:user.name,
  //      name: `${user.profile.firstName} ${user.profile.lastName}`,

  //      email:user.email,
  //      tempPassword: p,
  //      role: "parent",
  //    });

  sendEmailService
  .sendTempPasswordEmail({
    name: `${user.profile.firstName} ${user.profile.lastName}`,
    email: user.email,
    tempPassword: p,
    role: "parent",
  })
  .catch(err => {
    console.error("Email failed:", err);
  });

}


    res.status(201).json({ success: true, data: user });
  } catch (error) {
    console.log('>>>>>>>>>>>>> error creating user',error)

    next(error);
  }
};


exports.getUsers = async (req, res, next) => {
  try {
    const { role, status, search } = req.query;

    const query = {};

    // Tenant filtering
    if (req.user.role !== 'superadmin') {
      query.tenantId = req.tenantId;
    }

    if (role) query.role = role;
    if (status) query.status = status;

    if (search) {
      query.$or = [
        { email: { $regex: search, $options: 'i' } },
        { 'profile.firstName': { $regex: search, $options: 'i' } },
        { 'profile.lastName': { $regex: search, $options: 'i' } }
      ];
    }

    const users = await User.find(query)
      .select('-password')
      .sort({ createdAt: -1 });

    res.json({ success: true, data: users });
  } catch (error) {
    next(error);
  }
};


exports.getUserById = async (req, res, next) => {
  try {
    const query = { _id: req.params.id };

    if (req.user.role !== 'superadmin') {
      query.tenantId = req.tenantId;
    }

    const user = await User.findOne(query).select('-password');

    if (!user) return res.status(404).json({ message: 'User not found' });

    res.json({ success: true, data: user });
  } catch (error) {
    next(error);
  }
};


exports.updateUser = async (req, res, next) => {
  try {
    const { profile, status } = req.body;
    console.log('req.body >>',req.body)
    const query = { _id: req.params.id };

    if (req.user.role !== 'superadmin') {
      query.tenantId = req.tenantId;
    }

    const updateData = {};
    if (profile) updateData.profile = profile;
    if (status) updateData.status = status;

    const updated = await User.findOneAndUpdate(query, updateData, { new: true }).select('-password');

    if (!updated) return res.status(404).json({ message: 'User not found' });

    res.json({ success: true, data: updated });
  } catch (error) {
    next(error);
  }
};


exports.changeStatus = async (req, res, next) => {
  try {
    const { status } = req.body;

    const query = { _id: req.params.id };
    if (req.user.role !== 'superadmin') {
      query.tenantId = req.tenantId;
    }

    const user = await User.findOneAndUpdate(query, { status }, { new: true }).select('-password');

    res.json({ success: true, data: user });
  } catch (error) {
    next(error);
  }
};


exports.approveAdmin = async (req, res, next) => {
  try {
    const { status } = req.body; // approved | rejected

    const user = await User.findByIdAndUpdate(
      req.params.id,
      { approvalStatus: status },
      { new: true }
    ).select('-password');

    res.json({ success: true, data: user });
  } catch (error) {
    next(error);
  }
};


exports.deleteUser = async (req, res, next) => {
  try {
    const query = { _id: req.params.id };

    if (req.user.role !== 'superadmin') {
      query.tenantId = req.tenantId;
    }

    const deleted = await User.findOneAndDelete(query);

    if (!deleted) return res.status(404).json({ message: 'User not found' });

    res.json({ success: true, message: 'User deleted successfully' });
  } catch (error) {
    next(error);
  }
};

// controllers/auth/password.controller.js

// const User = require('../../models/User');
// const bcrypt = require('bcryptjs');

