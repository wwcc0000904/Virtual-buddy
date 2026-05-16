import { Router } from 'express';
import multer from 'multer';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

const router = Router();

// ── multer 存储 ──
const storage = multer.diskStorage({
  destination(_req, _file, cb) {
    cb(null, path.join(__dirname, '../../public/uploads/avatars'));
  },
  filename(_req, file, cb) {
    const ext = path.extname(file.originalname) || '.png';
    const name = crypto.randomUUID().slice(0, 8) + '-' + Date.now() + ext;
    cb(null, name);
  },
});

const upload = multer({
  storage,
  limits: { fileSize: 2 * 1024 * 1024 }, // 2MB
  fileFilter(_req, file, cb) {
    const allowed = /\.(png|jpe?g|gif|webp|svg)$/i;
    if (allowed.test(path.extname(file.originalname))) {
      cb(null, true);
    } else {
      cb(new Error('仅支持 png/jpg/gif/webp/svg 格式'));
    }
  },
});

// ── 上传接口 ──
router.post('/avatars/upload', upload.single('file'), (req, res) => {
  if (!req.file) {
    res.status(400).json({ error: '未收到文件' });
    return;
  }
  const url = `/uploads/avatars/${req.file.filename}`;
  res.json({ url });
});

export default router;
