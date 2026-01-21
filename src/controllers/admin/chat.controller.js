// ============================================================================
// src/controllers/chat.controller.js
// ============================================================================

const Conversation = require('../../models/Conversation');
const ChatMessage = require('../../models/Chat');
const User = require('../../models/User');
const ApiError = require('../../utils/ApiError');
const { broadcastMessage, sendToUser } = require('../../config/socket');

/**
 * Get all conversations for current user
 */
exports.getConversations = async (req, res) => {
  try {
    console.log('get conversions called here',req.user)
    const { userId, role, tenantId } = req.user;
    const { type, search, page = 1, limit = 20 } = req.query;

    const query = {
      'participants.userId': userId,
      'participants.isActive': true,
      isActive: true
    };

    // Filter by conversation type
    if (type) {
      query.type = type;
    }

    // Role-based filtering
    if (role !== 'superadmin') {
      query.tenantId = tenantId;
    }

    // Search by name or description
    if (search) {
      query.$or = [
        { name: { $regex: search, $options: 'i' } },
        { description: { $regex: search, $options: 'i' } }
      ];
    }

    const conversations = await Conversation.find(query)
      .populate('participants.userId', 'profile.firstName profile.lastName profile.avatar email role')
      .populate('lastMessage.senderId', 'profile.firstName profile.lastName')
      .populate('classroomId', 'name')
      .sort({ 'lastMessage.timestamp': -1 })
      .skip((page - 1) * limit)
      .limit(limit)
      .lean();

    // Add unread count for current user
    const conversationsWithUnread = conversations.map(conv => {
      const participant = conv.participants.find(p => p.userId._id.toString() === userId);
      return {
        ...conv,
        unreadCount: participant?.unreadCount || 0,
        isMuted: participant?.isMuted || false
      };
    });

    const total = await Conversation.countDocuments(query);

    res.json({
      success: true,
      data: {
        conversations: conversationsWithUnread,
        pagination: {
          page: parseInt(page),
          limit: parseInt(limit),
          total,
          pages: Math.ceil(total / limit)
        }
      }
    });
  } catch (error) {
    throw new ApiError(500, 'Failed to fetch conversations', error);
  }
};

/**
 * Create new conversation
 */
exports.createConversation = async (req, res) => {
  try {
    const { userId, role, tenantId } = req.user;
    const { type, participantIds, name, description, classroomId } = req.body;

    // Validate participants based on role
    await validateParticipants(userId, role, tenantId, participantIds);

    // Check if direct conversation already exists
    if (type === 'direct' && participantIds.length === 1) {
      const existing = await Conversation.findOne({
        type: 'direct',
        'participants.userId': { $all: [userId, participantIds[0]] },
        isActive: true
      });

      if (existing) {
        return res.json({
          success: true,
          data: { conversation: existing },
          message: 'Conversation already exists'
        });
      }
    }

    // Create participants array
    const participants = await Promise.all(
      [userId, ...participantIds].map(async (id) => {
        const user = await User.findById(id).select('role');
        return {
          userId: id,
          role: user.role,
          joinedAt: new Date(),
          lastRead: new Date(),
          unreadCount: 0,
          isActive: true
        };
      })
    );

    // Create conversation
    const conversation = await Conversation.create({
      tenantId: role === 'superadmin' ? null : tenantId,
      type,
      participants,
      name: type === 'group' ? name : undefined,
      description: type === 'group' ? description : undefined,
      classroomId: type === 'classroom' ? classroomId : undefined,
      createdBy: userId,
      isActive: true
    });

    await conversation.populate('participants.userId', 'profile.firstName profile.lastName profile.avatar email role');

    // Notify participants via socket
    participantIds.forEach(participantId => {
      sendToUser(participantId, 'conversation:new', {
        conversation
      });
    });

    res.status(201).json({
      success: true,
      data: { conversation },
      message: 'Conversation created successfully'
    });
  } catch (error) {
    throw new ApiError(500, 'Failed to create conversation', error);
  }
};

/**
 * Get messages in a conversation
 */
exports.getMessages = async (req, res) => {
  try {
    const { userId, role, tenantId } = req.user;
    const { conversationId } = req.params;
    const { page = 1, limit = 50, before } = req.query;

    // Verify user is participant
    const conversation = await Conversation.findOne({
      _id: conversationId,
      'participants.userId': userId,
      isActive: true
    });

    if (!conversation) {
      throw new ApiError(404, 'Conversation not found');
    }

    // Build query
    const query = {
      conversationId,
      isDeleted: false
    };

    // For pagination with infinite scroll
    if (before) {
      query.createdAt = { $lt: new Date(before) };
    }

    const messages = await ChatMessage.find(query)
      .populate('sender', 'profile.firstName profile.lastName profile.avatar email role')
      .populate('replyTo', 'content sender')
      .populate('readBy.userId', 'profile.firstName profile.lastName')
      .sort({ createdAt: -1 })
      .limit(parseInt(limit))
      .lean();

    // Mark messages as read
    await markMessagesAsRead(conversationId, userId);

    res.json({
      success: true,
      data: {
        messages: messages.reverse(), // Return in chronological order
        hasMore: messages.length === parseInt(limit)
      }
    });
  } catch (error) {
    throw new ApiError(500, 'Failed to fetch messages', error);
  }
};

/**
 * Send message
 */
exports.sendMessage = async (req, res) => {
  try {
    const { userId, role, tenantId } = req.user;
    const { conversationId } = req.params;
    const { content, messageType = 'text', attachments, replyTo } = req.body;

    // Verify user is participant
    const conversation = await Conversation.findOne({
      _id: conversationId,
      'participants.userId': userId,
      'participants.isActive': true,
      isActive: true
    });

    if (!conversation) {
      throw new ApiError(404, 'Conversation not found');
    }

    // Create message
    const message = await ChatMessage.create({
      conversationId,
      sender: userId,
      content,
      messageType,
      attachments: attachments || [],
      replyTo: replyTo || undefined,
      deliveryStatus: 'sent'
    });

    await message.populate('sender', 'profile.firstName profile.lastName profile.avatar email role');

    // Update unread count for other participants
    await Conversation.updateOne(
      { _id: conversationId },
      {
        $inc: {
          'participants.$[elem].unreadCount': 1
        }
      },
      {
        arrayFilters: [{ 'elem.userId': { $ne: userId } }]
      }
    );

    // Broadcast via socket
    broadcastMessage(conversationId, message, userId);

    // Send push notifications to offline users
    // TODO: Implement push notification logic

    res.status(201).json({
      success: true,
      data: { message },
      message: 'Message sent successfully'
    });
  } catch (error) {
    throw new ApiError(500, 'Failed to send message', error);
  }
};

/**
 * Mark messages as read
 */
exports.markAsRead = async (req, res) => {
  try {
    const { userId } = req.user;
    const { conversationId } = req.params;
    const { messageIds } = req.body;

    // Update messages
    await ChatMessage.updateMany(
      {
        _id: { $in: messageIds },
        conversationId,
        sender: { $ne: userId },
        'readBy.userId': { $ne: userId }
      },
      {
        $push: {
          readBy: {
            userId,
            readAt: new Date()
          }
        },
        $set: { deliveryStatus: 'read' }
      }
    );

    // Reset unread count
    await Conversation.updateOne(
      {
        _id: conversationId,
        'participants.userId': userId
      },
      {
        $set: {
          'participants.$.unreadCount': 0,
          'participants.$.lastRead': new Date()
        }
      }
    );

    res.json({
      success: true,
      message: 'Messages marked as read'
    });
  } catch (error) {
    throw new ApiError(500, 'Failed to mark messages as read', error);
  }
};

/**
 * Delete message
 */
exports.deleteMessage = async (req, res) => {
  try {
    const { userId } = req.user;
    const { messageId } = req.params;

    const message = await ChatMessage.findOne({
      _id: messageId,
      sender: userId
    });

    if (!message) {
      throw new ApiError(404, 'Message not found or unauthorized');
    }

    message.isDeleted = true;
    message.deletedAt = new Date();
    message.deletedBy = userId;
    await message.save();

    res.json({
      success: true,
      message: 'Message deleted successfully'
    });
  } catch (error) {
    throw new ApiError(500, 'Failed to delete message', error);
  }
};

/**
 * Edit message
 */
exports.editMessage = async (req, res) => {
  try {
    const { userId } = req.user;
    const { messageId } = req.params;
    const { content } = req.body;

    const message = await ChatMessage.findOne({
      _id: messageId,
      sender: userId,
      isDeleted: false
    });

    if (!message) {
      throw new ApiError(404, 'Message not found or unauthorized');
    }

    message.content = content;
    message.isEdited = true;
    message.editedAt = new Date();
    await message.save();

    res.json({
      success: true,
      data: { message },
      message: 'Message edited successfully'
    });
  } catch (error) {
    throw new ApiError(500, 'Failed to edit message', error);
  }
};

/**
 * Get available contacts for chat
 */
exports.getContacts = async (req, res) => {
  try {
    const { userId, role, tenantId } = req.user;
    const { search } = req.query;

    let query = {
      _id: { $ne: userId },
      isActive: true
    };

    // Role-based contact filtering
    if (role === 'superadmin') {
      query.role = 'admin'; // Superadmin can chat with admins
    } else {
      query.tenantId = tenantId;
      
      if (role === 'admin') {
        query.role = { $in: ['staff', 'parent'] };
      } else if (role === 'staff') {
        query.role = { $in: ['admin', 'staff', 'parent'] };
      } else if (role === 'parent') {
        query.role = { $in: ['admin', 'staff'] };
      }
    }

    // Search filter
    if (search) {
      query.$or = [
        { 'profile.firstName': { $regex: search, $options: 'i' } },
        { 'profile.lastName': { $regex: search, $options: 'i' } },
        { email: { $regex: search, $options: 'i' } }
      ];
    }

    const contacts = await User.find(query)
      .select('profile.firstName profile.lastName profile.avatar email role status')
      .limit(50)
      .lean();

    res.json({
      success: true,
      data: { contacts }
    });
  } catch (error) {
    throw new ApiError(500, 'Failed to fetch contacts', error);
  }
};

// ============================================================================
// Helper Functions
// ============================================================================

/**
 * Validate participants based on role
 */
async function validateParticipants(userId, role, tenantId, participantIds) {
  const participants = await User.find({
    _id: { $in: participantIds }
  }).select('role tenantId');

  for (const participant of participants) {
    // Superadmin can only chat with admins
    if (role === 'superadmin' && participant.role !== 'admin') {
      throw new ApiError(403, 'Superadmin can only chat with admins');
    }

    // Tenant isolation (except for superadmin)
    if (role !== 'superadmin' && participant.tenantId?.toString() !== tenantId) {
      throw new ApiError(403, 'Cannot chat with users from different tenants');
    }

    // Role-based restrictions
    if (role === 'parent' && !['admin', 'staff'].includes(participant.role)) {
      throw new ApiError(403, 'Parents can only chat with admin and staff');
    }
  }

  return true;
}

/**
 * Mark messages as read
 */
async function markMessagesAsRead(conversationId, userId) {
  await ChatMessage.updateMany(
    {
      conversationId,
      sender: { $ne: userId },
      'readBy.userId': { $ne: userId },
      isDeleted: false
    },
    {
      $push: {
        readBy: {
          userId,
          readAt: new Date()
        }
      }
    }
  );

  await Conversation.updateOne(
    {
      _id: conversationId,
      'participants.userId': userId
    },
    {
      $set: {
        'participants.$.unreadCount': 0,
        'participants.$.lastRead': new Date()
      }
    }
  );
}