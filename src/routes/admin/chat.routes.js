// ============================================================================
// src/routes/chat.routes.js
// ============================================================================

const express = require('express');
const router = express.Router();
const chatController = require('../../controllers/admin/chat.controller');
// const { authenticate } = require('../../middlewares/auth.middleware');
// const { validate } = require('../../middlewares/validate.middleware');
// const chatValidation = require('../../validatiochat.validationns/chat.validation');

// All routes require authentication
// router.use(authenticate);

// Conversationsvalidate(chatValidation.createConversation),
router.get('/conversations', chatController.getConversations);
router.post('/conversations',  chatController.createConversation);

// Messages
router.get('/conversations/:conversationId/messages', chatController.getMessages);
router.post('/conversations/:conversationId/messages', chatController.sendMessage);
// , validate(chatValidation.sendMessage)
// Message actions
router.patch('/messages/:messageId/read', chatController.markAsRead);
router.delete('/messages/:messageId', chatController.deleteMessage);
router.patch('/messages/:messageId', chatController.editMessage);
//  validate(chatValidation.editMessage)

// Contacts
router.get('/contacts', chatController.getContacts);

module.exports = router;

