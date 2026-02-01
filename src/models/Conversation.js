// ============================================================================
// CHAT CONVERSATION MODEL
// ============================================================================
const mongoose = require('mongoose');

const conversationSchema = new mongoose.Schema({
  // Tenant isolation
  tenantId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Tenant',
    required: function() {
      return this.type !== 'superadmin-support';
    }
  },

  // Conversation type
  type: {
    type: String,
    enum: ['direct', 'group', 'classroom', 'superadmin-support'],
    required: true
  },

  // Participants
  participants: [{
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true
    },
    role: {
      type: String,
      enum: ['superadmin', 'admin', 'staff', 'parent']
    },
    joinedAt: {
      type: Date,
      default: Date.now
    },
    lastRead: {
      type: Date,
      default: Date.now
    },
    unreadCount: {
      type: Number,
      default: 0
    },
    isActive: {
      type: Boolean,
      default: true
    },
    // For notifications
    isMuted: {
      type: Boolean,
      default: false
    }
  }],

  // For group chats
  name: String,
  avatar: String,
  description: String,

  // For classroom-based chats
  classroomId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Classroom'
  },

  // Last message info for quick access
  lastMessage: {
    content: String,
    senderId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User'
    },
    timestamp: Date,
    type: mongoose.Schema.Types.Mixed,
  },

  // Created by
  createdBy: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
    required: true
  },

  // Status
  isActive: {
    type: Boolean,
    default: true
  },

  // Metadata
  metadata: {
    isPinned: Boolean,
    tags: [String],
    category: String
  }
}, {
  timestamps: true
});

// Indexes for performance
conversationSchema.index({ tenantId: 1, 'participants.userId': 1 });
conversationSchema.index({ type: 1, isActive: 1 });
conversationSchema.index({ 'participants.userId': 1, 'lastMessage.timestamp': -1 });
conversationSchema.index({ classroomId: 1 });

// Virtual for active participants count
conversationSchema.virtual('activeParticipantsCount').get(function() {
  return this.participants.filter(p => p.isActive).length;
});

module.exports = mongoose.model('Conversationn', conversationSchema);
