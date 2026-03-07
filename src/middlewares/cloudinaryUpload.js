const multer = require('multer');
const { CloudinaryStorage } = require('multer-storage-cloudinary');
const cloudinary = require('../config/cloudinary');

const storage = new CloudinaryStorage({
  cloudinary,
  params: async (req, file) => {
    const isImage = file.mimetype.startsWith('image/');
    const isVideo = file.mimetype.startsWith('video/');
    const isAudio = file.mimetype.startsWith('audio/');

    return {
      folder: 'chat-attachments',
      resource_type: isImage ? 'image' : isVideo ? 'video' : isAudio ? 'video' : 'raw',
      public_id: `${Date.now()}-${file.originalname}`,
      type: 'upload',        // ← ensures public access
      access_mode: 'public', // ← explicitly public
    };
  },
});
const upload = multer({
  storage,
  limits: {
    fileSize: 10 * 1024 * 1024, // 10MB
  },
});

module.exports = upload;
