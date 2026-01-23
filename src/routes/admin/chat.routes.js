// // ============================================================================
// // src/routes/chat.routes.js
// // ============================================================================

// const express = require('express');
// const router = express.Router();
// const chatController = require('../../controllers/admin/chat.controller');

// // const { authenticate } = require('../../middlewares/auth.middleware');
// // const { validate } = require('../../middlewares/validate.middleware');
// // const chatValidation = require('../../validations/chat.validation');

// // ---------------------------------------------------------------------------
// // All routes require authentication
// // ---------------------------------------------------------------------------
// // router.use(authenticate);

// // ---------------------------------------------------------------------------
// // Conversations
// // ---------------------------------------------------------------------------
// router.get('/conversations', chatController.getConversations);
// router.post('/conversations', chatController.createConversation);

// // ---------------------------------------------------------------------------
// // Messages
// // ---------------------------------------------------------------------------
// router.get(
//   '/conversations/:conversationId/messages',
//   chatController.getMessages
// );

// router.post(
//   '/conversations/:conversationId/messages',
//   chatController.sendMessage
// );

// // ---------------------------------------------------------------------------
// // Message actions
// // ---------------------------------------------------------------------------

// // Mark messages as read (expects messageIds[] in body)
// router.patch(
//   '/conversations/:conversationId/read',
//   chatController.markAsRead
// );

// // Edit message
// router.patch(
//   '/messages/:messageId',
//   chatController.editMessage
// );

// // Delete message (soft delete)
// router.delete(
//   '/messages/:messageId',
//   chatController.deleteMessage
// );

// // ---------------------------------------------------------------------------
// // Contacts
// // ---------------------------------------------------------------------------
// router.get('/contacts', chatController.getContacts);

// module.exports = router;

// ============================================================================
// src/routes/chat.routes.js
// ============================================================================

const express = require('express');
const router = express.Router();
const chatController = require('../../controllers/admin/chat.controller');

// const { authenticate } = require('../../middlewares/auth.middleware');
// const { validate } = require('../../middlewares/validate.middleware');
// const chatValidation = require('../../validations/chat.validation');


const { authenticate } = require("../../middlewares/auth");
const { authorize } = require("../../middlewares/roleCheck");
const { tenantIsolation } = require("../../middlewares/tenantIsolation");


router.use(authenticate);
router.use(authorize("admin", "staff", "parent"));
router.use(tenantIsolation);

// ---------------------------------------------------------------------------
// All routes require authentication
// ---------------------------------------------------------------------------
// router.use(authenticate);

// ---------------------------------------------------------------------------
// Conversations
// ---------------------------------------------------------------------------
router.get('/conversations', chatController.getConversations);
router.post('/conversations', chatController.createConversation);

// ---------------------------------------------------------------------------
// Messages
// ---------------------------------------------------------------------------
router.get(
  '/conversations/:conversationId/messages',
  chatController.getMessages
);

router.post(
  '/conversations/:conversationId/messages',
  chatController.sendMessage
);

// ---------------------------------------------------------------------------
// Message actions
// ---------------------------------------------------------------------------

// Mark messages as read (expects messageIds[] in body)
router.patch(
  '/conversations/:conversationId/read',
  chatController.markAsRead
);

// Edit message
router.patch(
  '/messages/:messageId',
  chatController.editMessage
);

// Delete message (soft delete)
router.delete(
  '/messages/:messageId',
  chatController.deleteMessage
);

// ---------------------------------------------------------------------------
// Contacts
// ---------------------------------------------------------------------------
router.get('/contacts', chatController.getContacts);

module.exports = router;
