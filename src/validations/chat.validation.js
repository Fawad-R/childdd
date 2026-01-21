// ============================================================================
// src/validations/chat.validation.js
// ============================================================================

const Joi = require('joi');

exports.createConversation = {
  body: Joi.object({
    type: Joi.string().valid('direct', 'group', 'classroom').required(),
    participantIds: Joi.array().items(Joi.string().hex().length(24)).min(1).required(),
    name: Joi.string().when('type', {
      is: 'group',
      then: Joi.required(),
      otherwise: Joi.optional()
    }),
    description: Joi.string().optional(),
    classroomId: Joi.string().hex().length(24).when('type', {
      is: 'classroom',
      then: Joi.required(),
      otherwise: Joi.optional()
    })
  })
};

exports.sendMessage = {
  body: Joi.object({
    content: Joi.string().max(5000).when('messageType', {
      is: 'text',
      then: Joi.required(),
      otherwise: Joi.optional()
    }),
    messageType: Joi.string().valid('text', 'image', 'file', 'voice', 'video').default('text'),
    attachments: Joi.array().items(
      Joi.object({
        name: Joi.string().required(),
        url: Joi.string().uri().required(),
        type: Joi.string().required(),
        size: Joi.number().required(),
        mimeType: Joi.string().optional(),
        thumbnail: Joi.string().uri().optional()
      })
    ).optional(),
    replyTo: Joi.string().hex().length(24).optional()
  })
};

exports.editMessage = {
  body: Joi.object({
    content: Joi.string().max(5000).required()
  })
};