// ============================================================================
// TYPING INDICATOR MODEL (Optional - can use Redis instead)
// ============================================================================

const typingIndicatorSchema = new mongoose.Schema({
  conversationId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Conversation',
    required: true
  },
  userId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
    required: true
  },
  isTyping: {
    type: Boolean,
    default: true
  },
  lastTypingAt: {
    type: Date,
    default: Date.now,
    expires: 10 // Auto-delete after 10 seconds
  }
});

typingIndicatorSchema.index({ conversationId: 1, userId: 1 }, { unique: true });

module.exports.TypingIndicator = mongoose.model('TypingIndicator', typingIndicatorSchema);