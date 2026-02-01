// ============================================================================
// CHAT MESSAGE MODEL
// ============================================================================

const { default: mongoose } = require("mongoose");
const Conversation = require('../models/Conversation');

const chatMessageSchema = new mongoose.Schema({
  conversationId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Conversation',
    required: true,
    index: true
  },

  sender: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
    required: true
  },

  // Message content
  content: {
    type: String,
    default: '', // Add default empty string
    required: function() {
      return !this.attachments || this.attachments.length === 0;
    }
  },

  // Message type
  messageType: {
    type: String,
    enum: ['text', 'image', 'file', 'voice', 'video', 'system'],
    default: 'text'
  },

  // Attachments
  attachments: {
    type: [{
      name: { type: String, required: true },
      url: { type: String, required: true },
      type: { type: String, required: true },
      size: Number,
      mimeType: String,
      thumbnail: String
    }],
    default: [] // Add default empty array
  },

  // Reply/Thread support
  replyTo: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'ChatMessage'
  },

  // Read receipts
  readBy: [{
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User'
    },
    readAt: {
      type: Date,
      default: Date.now
    }
  }],

  // Delivery status
  deliveryStatus: {
    type: String,
    enum: ['sent', 'delivered', 'read', 'failed'],
    default: 'sent'
  },

  // Message status
  isEdited: {
    type: Boolean,
    default: false
  },
  editedAt: Date,

  isDeleted: {
    type: Boolean,
    default: false
  },
  deletedAt: Date,
  deletedBy: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User'
  },

  // Reactions/Emoji support
  reactions: [{
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User'
    },
    emoji: String,
    createdAt: {
      type: Date,
      default: Date.now
    }
  }],

  // For system messages
  systemMessageType: {
    type: String,
    enum: ['user_joined', 'user_left', 'name_changed', 'avatar_changed']
  },

  // Metadata
  metadata: {
    deviceInfo: String,
    ipAddress: String
  }
}, {
  timestamps: true
});

// Indexes
chatMessageSchema.index({ conversationId: 1, createdAt: -1 });
chatMessageSchema.index({ sender: 1, createdAt: -1 });
chatMessageSchema.index({ conversationId: 1, messageType: 1 });
chatMessageSchema.index({ 'readBy.userId': 1 });

// Pre-save hook to update conversation's last message
chatMessageSchema.post('save', async function() {
  try {
    if (!this.isDeleted) {
      // Get a plain content string for the lastMessage
      let displayContent = this.content;
      console.log('Updating lastMessage with content:', this.content);
      // If no text content but has attachments, create a descriptive message
      if (!displayContent && this.attachments && this.attachments.length > 0) {
        const attachmentType = this.attachments[0].type || 'file';
        displayContent = `Sent ${this.attachments.length} ${attachmentType}(s)`;
      }
      console.log('Updating lastMessage with content:', displayContent);
      
      await Conversation.findByIdAndUpdate(
        this.conversationId,
        {
          lastMessage: {
            content: displayContent || '', // Ensure it's always a string
            senderId: this.sender,
            timestamp: this.createdAt,
            type: this.messageType
          }
        },
        { runValidators: false } // Skip validation on update
      );
    }
  } catch (error) {
    console.error('Error updating conversation lastMessage:', error);
    // Don't throw error to prevent message save from failing
  }
});

module.exports = mongoose.model('ChatMessage', chatMessageSchema);