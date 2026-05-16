import 'dotenv/config';
import express from 'express';
import cors from 'cors';
import { createServer } from 'http';
import { initCharacterDB } from './services/characterDb.js';
import { setupWebSocket } from './ws/index.js';
import charactersRouter from './routes/characters.js';
import avatarsRouter from './routes/avatars.js';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

const app = express();
const server = createServer(app);
const PORT = 3001;

app.use(cors());
app.use(express.json());

// 静态文件（头像上传）
app.use('/uploads', express.static(path.join(__dirname, '../public/uploads')));

// 初始化角色数据库
try {
  initCharacterDB();
} catch (err) {
  console.error('[CharacterDB] Init failed:', err);
}

app.get('/health', (_req, res) => {
  res.json({ status: 'ok', timestamp: new Date().toISOString() });
});

app.use(charactersRouter);
app.use(avatarsRouter);

setupWebSocket(server);

server.listen(PORT, () => {
  console.log(`Backend running on http://localhost:${PORT}`);
  console.log(`WebSocket available at ws://localhost:${PORT}/ws`);
});
