const router = require('express').Router();
const multer = require('multer');
const sharp = require('sharp');
const User = require('../models/User');
const { authenticate } = require('../middleware/auth');
const upload = multer({ storage: multer.memoryStorage(), limits: { fileSize: 3 * 1024 * 1024, files: 1 } });
router.use(authenticate);
router.get('/', async (req, res) => res.json({ avatarUrl: (await User.findById(req.user._id).select('+avatarUrl'))?.avatarUrl || null }));
router.post('/', (req, res, next) => upload.single('avatar')(req, res, err => err ? res.status(400).json({ message: 'Ảnh tối đa 3 MB, chỉ tải một ảnh.' }) : next()), async (req, res) => {
  try {
    if (!req.file) return res.status(400).json({ message: 'Vui lòng chọn ảnh.' });
    const image = sharp(req.file.buffer, { limitInputPixels: 16000000, animated: false });
    const meta = await image.metadata();
    if (!['jpeg', 'png', 'webp'].includes(meta.format) || (meta.pages || 1) > 1) return res.status(400).json({ message: 'Chỉ hỗ trợ JPG, JPEG, PNG hoặc WebP tĩnh.' });
    const bytes = await image.rotate().resize(256, 256, { fit: 'cover' }).webp({ quality: 80 }).toBuffer();
    const avatarUrl = `data:image/webp;base64,${bytes.toString('base64')}`;
    await User.updateOne({ _id: req.user._id }, { $set: { avatarUrl } });
    res.json({ avatarUrl });
  } catch { res.status(400).json({ message: 'Ảnh không hợp lệ hoặc vượt giới hạn kích thước.' }); }
});
router.delete('/', async (req, res) => { await User.updateOne({ _id: req.user._id }, { $unset: { avatarUrl: 1 } }); res.json({ avatarUrl: null }); });
module.exports = router;
