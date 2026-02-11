const cloudinary = require('cloudinary').v2;
const { CloudinaryStorage } = require('multer-storage-cloudinary');
const multer = require('multer');
const sharp = require('sharp');

// Configure Cloudinary
cloudinary.config({
  cloud_name: process.env.CLOUDINARY_CLOUD_NAME,
  api_key: process.env.CLOUDINARY_API_KEY,
  api_secret: process.env.CLOUDINARY_API_SECRET,
});

// Configure multer storage for Cloudinary
const storage = new CloudinaryStorage({
  cloudinary: cloudinary,
  params: {
    folder: 'mechaspare',
    allowed_formats: ['jpg', 'jpeg', 'png', 'gif', 'webp'],
    transformation: [{ width: 1000, height: 1000, crop: 'limit' }]
  }
});

const upload = multer({ 
  storage: storage,
  limits: {
    fileSize: 5 * 1024 * 1024, // 5MB limit
  },
  fileFilter: (req, file, cb) => {
    if (file.mimetype.startsWith('image/')) {
      cb(null, true);
    } else {
      cb(new Error('Only image files are allowed'), false);
    }
  }
});

// Upload single image
const uploadSingleImage = async (file, folder = 'general') => {
  try {
    const result = await cloudinary.uploader.upload(file.path, {
      folder: `mechaspare/${folder}`,
      transformation: [
        { width: 1000, height: 1000, crop: 'limit' },
        { quality: 'auto' },
        { fetch_format: 'auto' }
      ]
    });
    
    return {
      url: result.secure_url,
      publicId: result.public_id,
      width: result.width,
      height: result.height
    };
  } catch (error) {
    console.error('Cloudinary upload error:', error);
    throw new Error('Failed to upload image');
  }
};

// Upload multiple images
const uploadMultipleImages = async (files, folder = 'general') => {
  try {
    const uploadPromises = files.map(file => uploadSingleImage(file, folder));
    const results = await Promise.all(uploadPromises);
    return results;
  } catch (error) {
    console.error('Multiple image upload error:', error);
    throw new Error('Failed to upload images');
  }
};

// Delete image
const deleteImage = async (publicId) => {
  try {
    const result = await cloudinary.uploader.destroy(publicId);
    return result;
  } catch (error) {
    console.error('Cloudinary delete error:', error);
    throw new Error('Failed to delete image');
  }
};

// Generate optimized image URL
const getOptimizedImageUrl = (publicId, options = {}) => {
  const {
    width = 500,
    height = 500,
    crop = 'fill',
    quality = 'auto',
    format = 'auto'
  } = options;

  return cloudinary.url(publicId, {
    width,
    height,
    crop,
    quality,
    fetch_format: format
  });
};

// Generate thumbnail URL
const getThumbnailUrl = (publicId) => {
  return cloudinary.url(publicId, {
    width: 200,
    height: 200,
    crop: 'fill',
    quality: 'auto'
  });
};

// Generate avatar URL
const getAvatarUrl = (publicId) => {
  return cloudinary.url(publicId, {
    width: 150,
    height: 150,
    crop: 'fill',
    quality: 'auto',
    radius: 'max'
  });
};

// Upload user avatar
const uploadUserAvatar = async (file, userId) => {
  try {
    const result = await cloudinary.uploader.upload(file.path, {
      folder: `mechaspare/avatars`,
      public_id: `avatar_${userId}`,
      transformation: [
        { width: 150, height: 150, crop: 'fill' },
        { radius: 'max' },
        { quality: 'auto' }
      ]
    });
    
    return {
      url: result.secure_url,
      publicId: result.public_id
    };
  } catch (error) {
    console.error('Avatar upload error:', error);
    throw new Error('Failed to upload avatar');
  }
};

// Upload spare part images
const uploadSparePartImages = async (files, partId) => {
  try {
    const uploadPromises = files.map((file, index) => 
      cloudinary.uploader.upload(file.path, {
        folder: `mechaspare/spare-parts/${partId}`,
        public_id: `part_${partId}_${index}`,
        transformation: [
          { width: 800, height: 800, crop: 'limit' },
          { quality: 'auto' }
        ]
      })
    );
    
    const results = await Promise.all(uploadPromises);
    return results.map(result => ({
      url: result.secure_url,
      publicId: result.public_id,
      width: result.width,
      height: result.height
    }));
  } catch (error) {
    console.error('Spare part images upload error:', error);
    throw new Error('Failed to upload spare part images');
  }
};

// Upload service photos
const uploadServicePhotos = async (files, serviceId) => {
  try {
    const uploadPromises = files.map((file, index) => 
      cloudinary.uploader.upload(file.path, {
        folder: `mechaspare/services/${serviceId}`,
        public_id: `service_${serviceId}_${index}`,
        transformation: [
          { width: 1000, height: 1000, crop: 'limit' },
          { quality: 'auto' }
        ]
      })
    );
    
    const results = await Promise.all(uploadPromises);
    return results.map(result => ({
      url: result.secure_url,
      publicId: result.public_id,
      width: result.width,
      height: result.height
    }));
  } catch (error) {
    console.error('Service photos upload error:', error);
    throw new Error('Failed to upload service photos');
  }
};

// Upload mechanic documents
const uploadMechanicDocuments = async (files, mechanicId) => {
  try {
    const documentTypes = ['cnic', 'license', 'vehicleRegistration', 'insurance'];
    const uploadPromises = files.map((file, index) => 
      cloudinary.uploader.upload(file.path, {
        folder: `mechaspare/mechanic-documents/${mechanicId}`,
        public_id: `${documentTypes[index]}_${mechanicId}`,
        resource_type: 'raw'
      })
    );
    
    const results = await Promise.all(uploadPromises);
    return results.map((result, index) => ({
      type: documentTypes[index],
      url: result.secure_url,
      publicId: result.public_id
    }));
  } catch (error) {
    console.error('Mechanic documents upload error:', error);
    throw new Error('Failed to upload mechanic documents');
  }
};

// Process and optimize image
const processImage = async (filePath, options = {}) => {
  try {
    const {
      width = 800,
      height = 800,
      quality = 80,
      format = 'jpeg'
    } = options;

    const processedImage = await sharp(filePath)
      .resize(width, height, { fit: 'inside', withoutEnlargement: true })
      .jpeg({ quality })
      .toBuffer();

    return processedImage;
  } catch (error) {
    console.error('Image processing error:', error);
    throw new Error('Failed to process image');
  }
};

module.exports = {
  upload,
  uploadSingleImage,
  uploadMultipleImages,
  deleteImage,
  getOptimizedImageUrl,
  getThumbnailUrl,
  getAvatarUrl,
  uploadUserAvatar,
  uploadSparePartImages,
  uploadServicePhotos,
  uploadMechanicDocuments,
  processImage,
  cloudinary
};

