const multer = require('multer');
const path = require('path');
const fs = require('fs');
const crypto = require('crypto');
const ApiError = require('../utils/ApiError');

const uploadRoot = path.join(process.cwd(), process.env.UPLOAD_DIR || 'uploads');
const subdirs = ['banners', 'gallery', 'videos', 'artists', 'sponsors', 'avatars'];
subdirs.forEach((dir) => {
  const fullPath = path.join(uploadRoot, dir);
  if (!fs.existsSync(fullPath)) fs.mkdirSync(fullPath, { recursive: true });
});

const allowedImageTypes = ['image/jpeg', 'image/png', 'image/webp', 'image/gif'];
const allowedVideoTypes = ['video/mp4', 'video/quicktime', 'video/webm'];

const storage = multer.diskStorage({
  destination: (req, file, cb) => {
    const folder = req.uploadFolder || 'gallery';
    cb(null, path.join(uploadRoot, folder));
  },
  filename: (req, file, cb) => {
    const unique = crypto.randomBytes(8).toString('hex');
    const ext = path.extname(file.originalname);
    cb(null, `${Date.now()}-${unique}${ext}`);
  },
});

const fileFilter = (req, file, cb) => {
  if (file.fieldname === 'promotionalVideos') {
    if (!allowedVideoTypes.includes(file.mimetype)) {
      return cb(ApiError.badRequest('Only mp4, mov, webm video formats are allowed'));
    }
  } else if (!allowedImageTypes.includes(file.mimetype)) {
    return cb(ApiError.badRequest('Only jpeg, png, webp, gif image formats are allowed'));
  }
  cb(null, true);
};

const maxSizeMb = Number(process.env.MAX_FILE_UPLOAD_MB) || 10;

const upload = multer({
  storage,
  fileFilter,
  limits: { fileSize: maxSizeMb * 1024 * 1024 },
});

/**
 * Middleware factory: sets the destination subfolder for the next upload call.
 */
const setUploadFolder = (folder) => (req, res, next) => {
  req.uploadFolder = folder;
  next();
};

module.exports = { upload, setUploadFolder, uploadRoot };
