// ============================================================================
// src/config/socket.js - Socket.IO Configuration
// ============================================================================

const socketIO = require('socket.io');
const jwt = require('jsonwebtoken');
const logger = require('../utils/logger');
const User = require('../models/User');

let io;

// Active users map: userId -> socketId
const activeUsers = new Map();

// Rooms map: conversationId -> Set of socketIds
const conversationRooms = new Map();

/**
 * Initialize Socket.IO
 */
const initSocket = (server) => {
  io = socketIO(server, {
    cors: {
      origin: process.env.FRONTEND_URL || 'http://localhost:5174' || 'http://localhost:5173',
      credentials: true,
      methods: ['GET', 'POST']
    },
    pingTimeout: 60000,
    pingInterval: 25000
  });

  // Authentication middleware
  io.use(async (socket, next) => {
    try {
      const token = socket.handshake.auth.token || socket.handshake.headers.authorization?.split(' ')[1];
      
      if (!token) {
        return next(new Error('Authentication token required'));
      }

      // Verify JWT
      const decoded = jwt.verify(token, process.env.JWT_SECRET);
      
      // Get user details
      const user = await User.findById(decoded.userId).select('-password');
      
      if (!user || !user.isActive) {
        return next(new Error('User not found or inactive'));
      }

      // Attach user to socket
      socket.user = {
        userId: user._id.toString(),
        email: user.email,
        role: user.role,
        tenantId: user.tenantId?.toString() || null,
        fullName: user.fullName
      };

      next();
    } catch (error) {
      logger.error('Socket authentication error:', error);
      next(new Error('Authentication failed'));
    }
  });

  // Connection handler
  io.on('connection', (socket) => {
    const userId = socket.user.userId;
    
    logger.info(`User connected: ${userId} (${socket.user.email})`);

    // Store active user
    activeUsers.set(userId, {
      socketId: socket.id,
      user: socket.user,
      connectedAt: new Date()
    });

    // Emit user online status to their contacts
    emitUserStatus(userId, 'online');

    // Join user to their personal room
    socket.join(`user:${userId}`);

    // Handle join conversation
    socket.on('join:conversation', async (data) => {
      await handleJoinConversation(socket, data);
    });

    // Handle leave conversation
    socket.on('leave:conversation', (data) => {
      handleLeaveConversation(socket, data);
    });

    // Handle send message
    socket.on('message:send', async (data) => {
      await handleSendMessage(socket, data);
    });

    // Handle typing indicator
    socket.on('typing:start', (data) => {
      handleTypingStart(socket, data);
    });

    socket.on('typing:stop', (data) => {
      handleTypingStop(socket, data);
    });

    // Handle message read
    socket.on('message:read', async (data) => {
      await handleMessageRead(socket, data);
    });

    // Handle message delete
    socket.on('message:delete', async (data) => {
      await handleMessageDelete(socket, data);
    });

    // Handle message edit
    socket.on('message:edit', async (data) => {
      await handleMessageEdit(socket, data);
    });

    // Handle disconnect
    socket.on('disconnect', () => {
      handleDisconnect(socket);
    });

    // Error handling
    socket.on('error', (error) => {
      logger.error('Socket error:', error);
      socket.emit('error', { message: 'An error occurred' });
    });
  });

  logger.info('Socket.IO initialized successfully');
  return io;
};

/**
 * Get Socket.IO instance
 */
const getIO = () => {
  if (!io) {
    throw new Error('Socket.IO not initialized');
  }
  return io;
};

/**
 * Get active users
 */
const getActiveUsers = () => {
  return Array.from(activeUsers.entries()).map(([userId, data]) => ({
    userId,
    ...data
  }));
};

/**
 * Check if user is online
 */
const isUserOnline = (userId) => {
  return activeUsers.has(userId);
};

/**
 * Emit user status to contacts
 */
const emitUserStatus = (userId, status) => {
  io.emit('user:status', {
    userId,
    status,
    timestamp: new Date()
  });
};

/**
 * Handle join conversation
 */
const handleJoinConversation = async (socket, data) => {
  try {
    const { conversationId } = data;
    const userId = socket.user.userId;

    // Join the conversation room
    socket.join(`conversation:${conversationId}`);

    // Track room membership
    if (!conversationRooms.has(conversationId)) {
      conversationRooms.set(conversationId, new Set());
    }
    conversationRooms.get(conversationId).add(socket.id);

    logger.info(`User ${userId} joined conversation ${conversationId}`);

    // Notify others in the conversation
    socket.to(`conversation:${conversationId}`).emit('user:joined', {
      conversationId,
      userId,
      user: socket.user
    });

    // Send acknowledgment
    socket.emit('conversation:joined', { conversationId });
  } catch (error) {
    logger.error('Error joining conversation:', error);
    socket.emit('error', { message: 'Failed to join conversation' });
  }
};

/**
 * Handle leave conversation
 */
const handleLeaveConversation = (socket, data) => {
  try {
    const { conversationId } = data;
    const userId = socket.user.userId;

    socket.leave(`conversation:${conversationId}`);

    // Update room membership
    if (conversationRooms.has(conversationId)) {
      conversationRooms.get(conversationId).delete(socket.id);
    }

    logger.info(`User ${userId} left conversation ${conversationId}`);

    // Notify others
    socket.to(`conversation:${conversationId}`).emit('user:left', {
      conversationId,
      userId
    });
  } catch (error) {
    logger.error('Error leaving conversation:', error);
  }
};

/**
 * Handle send message (actual message saving is done in controller)
 */
const handleSendMessage = async (socket, data) => {
  // This is just for real-time broadcasting
  // Actual message saving happens in the HTTP endpoint
  const { conversationId, tempId } = data;
  
  socket.emit('message:acknowledged', {
    tempId,
    conversationId,
    timestamp: new Date()
  });
};

/**
 * Broadcast new message to conversation
 */
const broadcastMessage = (conversationId, message, senderId) => {
  if (!io) return;

  io.to(`conversation:${conversationId}`).emit('message:new', {
    conversationId,
    message
  });
};

/**
 * Handle typing start
 */
const handleTypingStart = (socket, data) => {
  const { conversationId } = data;
  
  socket.to(`conversation:${conversationId}`).emit('typing:start', {
    conversationId,
    userId: socket.user.userId,
    user: socket.user
  });
};

/**
 * Handle typing stop
 */
const handleTypingStop = (socket, data) => {
  const { conversationId } = data;
  
  socket.to(`conversation:${conversationId}`).emit('typing:stop', {
    conversationId,
    userId: socket.user.userId
  });
};

/**
 * Handle message read
 */
const handleMessageRead = async (socket, data) => {
  const { conversationId, messageId } = data;
  
  // Broadcast read receipt
  socket.to(`conversation:${conversationId}`).emit('message:read', {
    conversationId,
    messageId,
    userId: socket.user.userId,
    readAt: new Date()
  });
};

/**
 * Handle message delete
 */
const handleMessageDelete = async (socket, data) => {
  const { conversationId, messageId } = data;
  
  io.to(`conversation:${conversationId}`).emit('message:deleted', {
    conversationId,
    messageId,
    deletedBy: socket.user.userId,
    deletedAt: new Date()
  });
};

/**
 * Handle message edit
 */
const handleMessageEdit = async (socket, data) => {
  const { conversationId, messageId, content } = data;
  
  socket.to(`conversation:${conversationId}`).emit('message:edited', {
    conversationId,
    messageId,
    content,
    editedBy: socket.user.userId,
    editedAt: new Date()
  });
};

/**
 * Handle disconnect
 */
const handleDisconnect = (socket) => {
  const userId = socket.user.userId;
  
  logger.info(`User disconnected: ${userId}`);

  // Remove from active users
  activeUsers.delete(userId);

  // Remove from all conversation rooms
  conversationRooms.forEach((sockets, conversationId) => {
    if (sockets.has(socket.id)) {
      sockets.delete(socket.id);
      
      // Notify others in conversation
      socket.to(`conversation:${conversationId}`).emit('user:left', {
        conversationId,
        userId
      });
    }
  });

  // Emit offline status
  emitUserStatus(userId, 'offline');
};

/**
 * Send notification to specific user
 */
const sendToUser = (userId, event, data) => {
  if (!io) return;
  
  io.to(`user:${userId}`).emit(event, data);
};

module.exports = {
  initSocket,
  getIO,
  getActiveUsers,
  isUserOnline,
  broadcastMessage,
  sendToUser,
  emitUserStatus
};