// ============================================================================
// src/controllers/chat.controller.js - IMPROVED VERSION
// ============================================================================

const Conversation = require('../../models/Conversation');
const ChatMessage = require('../../models/Chat');
const User = require('../../models/User');
const ApiError = require('../../utils/ApiError');
const { broadcastMessage, sendToUser } = require('../../config/socket');
const catchAsync = require('../../utils/catchAsync'); // Assuming you have this utility

/**
 * Get all conversations for current user
 */
exports.getConversations = catchAsync(async (req, res) => {
  const userId = req.user.id || req.user._id.toString();
  const { role, tenantId } = req.user;
  const { type, search, page = 1, limit = 20 } = req.query;

  console.log('Get conversations called for user:', userId);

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
    const participant = conv.participants.find(p => 
      p.userId._id.toString() === userId
    );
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
});

/**
 * Create new conversation
 */
exports.createConversation = catchAsync(async (req, res) => {
  const userId = req.user.id || req.user._id.toString();
  const { role, tenantId } = req.user;
  const { type, participantIds, name, description, classroomId } = req.body;

  console.log('=== CREATE CONVERSATION DEBUG ===');
  console.log('Current user ID:', userId);
  console.log('Role:', role);
  console.log('Tenant ID:', tenantId);
  console.log('Participant IDs:', participantIds);
  console.log('Type:', type);

  // Validate input
  if (!participantIds || !Array.isArray(participantIds) || participantIds.length === 0) {
    throw new ApiError(400, 'Participant IDs are required and must be a non-empty array');
  }

  // Validate all participant IDs are valid MongoDB ObjectIds
  const mongoose = require('mongoose');
  const invalidIds = participantIds.filter(id => !mongoose.Types.ObjectId.isValid(id));
  if (invalidIds.length > 0) {
    throw new ApiError(400, `Invalid participant IDs: ${invalidIds.join(', ')}`);
  }

  // Validate participants based on role
  await validateParticipants(userId, role, tenantId, participantIds);

  // Check if direct conversation already exists
  if (type === 'direct' && participantIds.length === 1) {
    const existing = await Conversation.findOne({
      type: 'direct',
      'participants.userId': { $all: [userId, participantIds[0]] },
      isActive: true
    }).populate('participants.userId', 'profile.firstName profile.lastName profile.avatar email role');

    if (existing) {
      console.log('Conversation already exists:', existing._id);
      return res.json({
        success: true,
        data: { conversation: existing },
        message: 'Conversation already exists'
      });
    }
  }

  // Get all unique user IDs (current user + participants)
  const allUserIds = [...new Set([userId, ...participantIds])];
  console.log('All user IDs to fetch:', allUserIds);

  // Fetch all users at once with better error handling
  const users = await User.find({
    _id: { $in: allUserIds }
  }).select('_id role').lean();

  console.log('Found users:', users.map(u => ({ id: u._id.toString(), role: u.role })));

  // Check if all users were found
  if (users.length !== allUserIds.length) {
    const foundIds = users.map(u => u._id.toString());
    const missingIds = allUserIds.filter(id => !foundIds.includes(id));
    console.error('Missing users:', missingIds);
    throw new ApiError(404, `Users not found: ${missingIds.join(', ')}`);
  }

  // Create participants array with proper mapping
  const userMap = new Map(users.map(u => [u._id.toString(), u]));
  
  const participants = allUserIds.map(id => {
    const user = userMap.get(id);
    if (!user) {
      throw new ApiError(404, `User not found: ${id}`);
    }
    return {
      userId: id,
      role: user.role,
      joinedAt: new Date(),
      lastRead: new Date(),
      unreadCount: 0,
      isActive: true
    };
  });

  console.log('Participants array:', participants);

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

  console.log('Conversation created:', conversation._id);

  // Populate participants
  await conversation.populate('participants.userId', 'profile.firstName profile.lastName profile.avatar email role');

  // Notify participants via socket (only other participants, not creator)
  participantIds.forEach(participantId => {
    if (participantId !== userId) {
      sendToUser(participantId, 'conversation:new', {
        conversation
      });
    }
  });

  res.status(201).json({
    success: true,
    data: { conversation },
    message: 'Conversation created successfully'
  });
});

/**
 * Get messages in a conversation
 */
exports.getMessages = catchAsync(async (req, res) => {
  const userId = req.user.id || req.user._id.toString();
  const { conversationId } = req.params;
  const { page = 1, limit = 50, before } = req.query;

  console.log('Get messages for conversation:', conversationId, 'user:', userId);

  // Verify user is participant
  const conversation = await Conversation.findOne({
    _id: conversationId,
    'participants.userId': userId,
    isActive: true
  });

  if (!conversation) {
    throw new ApiError(404, 'Conversation not found or you are not a participant');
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

  console.log(`Found ${messages.length} messages`);

  // Mark messages as read
  await markMessagesAsRead(conversationId, userId);

  res.json({
    success: true,
    data: {
      messages: messages.reverse(), // Return in chronological order
      hasMore: messages.length === parseInt(limit)
    }
  });
});

/**
 * Send message
 */
exports.sendMessage = catchAsync(async (req, res) => {
  const userId = req.user.id || req.user._id.toString();
  const { conversationId } = req.params;
  let { content, messageType = 'text', attachments, replyTo } = req.body;

  console.log('Send message to conversation:', conversationId, 'from user:', userId);
  console.log('Raw request body:', req.body);

  // Ensure attachments is an array
  if (attachments && !Array.isArray(attachments)) {
    attachments = [attachments];
  }

  // Filter out any invalid attachment objects
  if (attachments && Array.isArray(attachments)) {
    attachments = attachments.filter(att => att && att.url && att.name && att.type);
  }

  // Validate message content
  if (!content && (!attachments || attachments.length === 0)) {
    throw new ApiError(400, 'Message content or attachments are required');
  }

  // Verify user is participant
  const conversation = await Conversation.findOne({
    _id: conversationId,
    'participants.userId': userId,
    'participants.isActive': true,
    isActive: true
  });

  if (!conversation) {
    throw new ApiError(404, 'Conversation not found or you are not a participant');
  }

  console.log('Creating message with:', {
    conversationId,
    sender: userId,
    content: content || '',
    messageType,
    attachments: attachments || [],
    replyTo
  });

  // Create message with properly formatted data
  const messageData = {
    conversationId,
    sender: userId,
    content: content || '', // Always provide a string
    messageType,
    deliveryStatus: 'sent'
  };

  // Only add attachments if they exist and are valid
  if (attachments && attachments.length > 0) {
    messageData.attachments = attachments;
  }

  // Only add replyTo if it exists
  if (replyTo) {
    messageData.replyTo = replyTo;
  }

  // Create message
  const message = await ChatMessage.create(messageData);

  console.log('Message created successfully:', message._id);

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

  res.status(201).json({
    success: true,
    data: { message },
    message: 'Message sent successfully'
  });
});

/**
 * Mark messages as read
 */
exports.markAsRead = catchAsync(async (req, res) => {
  const userId = req.user.id || req.user._id.toString();
  const { conversationId } = req.params;
  const { messageIds } = req.body;

  console.log('Mark as read:', messageIds?.length, 'messages in conversation:', conversationId);

  if (!messageIds || messageIds.length === 0) {
    throw new ApiError(400, 'Message IDs are required');
  }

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
});

/**
 * Delete message
 */
exports.deleteMessage = catchAsync(async (req, res) => {
  const userId = req.user.id || req.user._id.toString();
  const { messageId } = req.params;

  console.log('Delete message:', messageId, 'by user:', userId);

  const message = await ChatMessage.findOne({
    _id: messageId,
    sender: userId
  });

  if (!message) {
    throw new ApiError(404, 'Message not found or you are not authorized to delete it');
  }

  message.isDeleted = true;
  message.deletedAt = new Date();
  message.deletedBy = userId;
  await message.save();

  res.json({
    success: true,
    message: 'Message deleted successfully'
  });
});

/**
 * Edit message
 */
exports.editMessage = catchAsync(async (req, res) => {
  const userId = req.user.id || req.user._id.toString();
  const { messageId } = req.params;
  const { content } = req.body;

  console.log('Edit message:', messageId, 'by user:', userId);

  if (!content || !content.trim()) {
    throw new ApiError(400, 'Message content is required');
  }

  const message = await ChatMessage.findOne({
    _id: messageId,
    sender: userId,
    isDeleted: false
  });

  if (!message) {
    throw new ApiError(404, 'Message not found or you are not authorized to edit it');
  }

  message.content = content;
  message.isEdited = true;
  message.editedAt = new Date();
  await message.save();

  await message.populate('sender', 'profile.firstName profile.lastName profile.avatar email role');

  res.json({
    success: true,
    data: { message },
    message: 'Message edited successfully'
  });
});

/**
 * Get available contacts for chat
 */
exports.getContacts = catchAsync( async (req, res) => {
  try {
    const userId = req.user.id || req.user._id.toString();
    const { role, tenantId } = req.user;
    const { search } = req.query;

    console.log('Get contacts for user:', userId, 'role:', role);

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

    console.log(`Found ${contacts.length} contacts`);

    res.json({
      success: true,
      data: { contacts }
    });
  } catch (error) {
    console.error('Error fetching contacts:', error);
    throw new ApiError(500, 'Failed to fetch contacts', error);
  }
});
// exports.getContacts = catchAsync(async (req, res) => {
//   const userId = req.user.id || req.user._id.toString();
//   const { role, tenantId } = req.user;
//   const { search } = req.query;

//   console.log('Get contacts for user:', userId, 'role:', role);

//   let query = {
//     _id: { $ne: userId },
//     isActive: true,
//     status: 'active' // Only active users
//   };

//   // Role-based contact filtering
//   if (role === 'superadmin') {
//     query.role = 'admin'; // Superadmin can chat with admins
//   } else {
//     query.tenantId = tenantId;
    
//     if (role === 'admin') {
//       query.role = { $in: ['staff', 'parent'] };
//     } else if (role === 'staff') {
//       query.role = { $in: ['admin', 'staff', 'parent'] };
//     } else if (role === 'parent') {
//       query.role = { $in: ['admin', 'staff'] };
//     }
//   }

//   // Search filter
//   if (search) {
//     query.$or = [
//       { 'profile.firstName': { $regex: search, $options: 'i' } },
//       { 'profile.lastName': { $regex: search, $options: 'i' } },
//       { email: { $regex: search, $options: 'i' } }
//     ];
//   }

//   const contacts = await User.find(query)
//     .select('profile.firstName profile.lastName profile.avatar email role status')
//     .limit(50)
//     .lean();

//   console.log(`Found ${contacts.length} contacts`);

//   res.json({
//     success: true,
//     data: { contacts }
//   });
// });

// ============================================================================
// Helper Functions
// ============================================================================

/**
 * Validate participants based on role
 */
async function validateParticipants(userId, role, tenantId, participantIds) {
  console.log('Validating participants:', participantIds);

  const participants = await User.find({
    _id: { $in: participantIds }
  }).select('_id role tenantId').lean();

  console.log('Found participants for validation:', participants.map(p => ({ 
    id: p._id.toString(), 
    role: p.role,
    tenantId: p.tenantId?.toString()
  })));

  // Check if all participants were found
  if (participants.length !== participantIds.length) {
    const foundIds = participants.map(p => p._id.toString());
    const missingIds = participantIds.filter(id => !foundIds.includes(id));
    throw new ApiError(404, `Participants not found: ${missingIds.join(', ')}`);
  }

  for (const participant of participants) {
    // Superadmin can only chat with admins
    if (role === 'superadmin' && participant.role !== 'admin') {
      throw new ApiError(403, 'Superadmin can only chat with admins');
    }

    // Tenant isolation (except for superadmin)
    if (role !== 'superadmin' && participant.tenantId?.toString() !== tenantId?.toString()) {
      throw new ApiError(403, 'Cannot chat with users from different tenants');
    }

    // Role-based restrictions
    if (role === 'parent' && !['admin', 'staff'].includes(participant.role)) {
      throw new ApiError(403, 'Parents can only chat with admin and staff');
    }

    if (role === 'staff' && !['admin', 'staff', 'parent'].includes(participant.role)) {
      throw new ApiError(403, 'Staff can only chat with admin, staff, and parents');
    }

    if (role === 'admin' && !['staff', 'parent'].includes(participant.role)) {
      throw new ApiError(403, 'Admin can only chat with staff and parents');
    }
  }

  console.log('Participants validation passed');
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