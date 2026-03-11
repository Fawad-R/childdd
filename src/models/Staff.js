const mongoose = require('mongoose');

const staffProfileSchema = new mongoose.Schema({
  userId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
    required: true,
    unique: true
  },
  tenantId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Tenant',
    required: true
  },

  role: {
    type: String,
    enum: ['Teacher', 'Assistant', 'Admin','staff'],
    required: true
  },

  // classroom: {
  //   type: mongoose.Schema.Types.ObjectId,
  //   ref: 'Classroom',
  //   default: null
  // },
  classroom: {
  type: [mongoose.Schema.Types.ObjectId],
  ref: 'Classroom',
  default: []
},

  hireDate: Date,

  status: {
    type: String,
    enum: ['active', 'leave', 'terminated'],
    default: 'active'
  }
}, {
  timestamps: true
});
module.exports = mongoose.model('StaffProfile', staffProfileSchema);
