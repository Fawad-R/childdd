exports.uploadToCloudinary = async (req, res) => {
  try {
    console.log('calling gile heere',req.file)
    if (!req.file) {
      return res.status(400).json({
        success: false,
        message: 'No file uploaded',
      });
    }

    const file = req.file;

    res.status(200).json({
      success: true,
      data: {
        url: file.path,          // Cloudinary secure URL
        name: file.originalname,
        size: file.size,
        mimeType: file.mimetype,
      },
    });
  } catch (error) {
    console.log('calling gile heere error',error)

    res.status(500).json({
      success: false,
      message: 'File upload failed',
    });
  }
};
