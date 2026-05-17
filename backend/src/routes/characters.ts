/**
 * 角色列表 API — P4 进阶版 CRUD
 */
import { Router } from 'express';
import { getAllCharacters } from '../services/characters.js';
import {
  createCharacter,
  updateCharacter,
  deleteCharacter,
  getCharacterById,
  getVisibleCharacters,
  toggleCharacterVisible,
  getRecentExperiences,
  AVAILABLE_VOICES,
  AVAILABLE_STYLES,
} from '../services/characterDb.js';

const router = Router();

// GET /api/characters — 全量列表（管理页用，不含 system_prompt）
router.get('/characters', (_req, res) => {
  res.json(getAllCharacters());
});

// GET /api/characters/visible — 聊天界面可见角色列表
router.get('/characters/visible', (_req, res) => {
  res.json(getVisibleCharacters());
});

// GET /api/characters/:id — 单个角色详情（含 system_prompt）
router.get('/characters/:id', (req, res) => {
  const detail = getCharacterById(req.params.id);
  if (!detail) {
    res.status(404).json({ error: '角色不存在' });
    return;
  }
  res.json(detail);
});

// POST /api/characters — 创建自定义角色
router.post('/characters', (req, res) => {
  const { name, avatar, description, personality, greeting, tts_voice, tts_style, standee, background } = req.body;

  if (!name?.trim()) {
    res.status(400).json({ error: '角色名称不能为空' });
    return;
  }
  if (!personality?.trim()) {
    res.status(400).json({ error: '性格描述不能为空' });
    return;
  }

  const character = createCharacter({
    name: name.trim(),
    avatar: avatar?.trim() || '🤖',
    description: description?.trim() || '',
    personality: personality.trim(),
    greeting: greeting?.trim() || `你好呀，我是${name.trim()}～`,
    tts_voice: tts_voice || 'default_zh',
    tts_style: tts_style || '',
    standee: standee?.trim() || '',
    background: background || '{}',
  });

  res.status(201).json(character);
});

// PUT /api/characters/:id — 编辑自定义角色
router.put('/characters/:id', (req, res) => {
  const detail = getCharacterById(req.params.id);
  if (!detail) {
    res.status(404).json({ error: '角色不存在' });
    return;
  }
  if (detail.is_preset) {
    res.status(403).json({ error: '预设角色不可编辑' });
    return;
  }

  const { name, avatar, description, personality, greeting, tts_voice, tts_style, standee, background } = req.body;
  const updated = updateCharacter(req.params.id, {
    name: name?.trim(),
    avatar: avatar?.trim(),
    description: description?.trim(),
    personality: personality?.trim(),
    greeting: greeting?.trim(),
    tts_voice,
    tts_style,
    standee: standee?.trim(),
    background,
  });

  if (!updated) {
    res.status(500).json({ error: '更新失败' });
    return;
  }

  res.json(updated);
});

// DELETE /api/characters/:id — 删除自定义角色
router.delete('/characters/:id', (req, res) => {
  const detail = getCharacterById(req.params.id);
  if (!detail) {
    res.status(404).json({ error: '角色不存在' });
    return;
  }
  if (detail.is_preset) {
    res.status(403).json({ error: '预设角色不可删除' });
    return;
  }

  const ok = deleteCharacter(req.params.id);
  if (!ok) {
    res.status(500).json({ error: '删除失败' });
    return;
  }

  res.json({ success: true });
});

// PATCH /api/characters/:id/visible — 切换角色可见性
router.patch('/characters/:id/visible', (req, res) => {
  const result = toggleCharacterVisible(req.params.id);
  if (result === null) {
    res.status(404).json({ error: '角色不存在' });
    return;
  }
  res.json({ visible: result });
});

// GET /api/characters/:id/experiences — 获取角色最近经历
router.get('/characters/:id/experiences', (req, res) => {
  const limit = parseInt(req.query.limit as string) || 10;
  const experiences = getRecentExperiences(req.params.id, limit);
  res.json(experiences);
});

// GET /api/voices — 可用音色列表
router.get('/voices', (_req, res) => {
  res.json(AVAILABLE_VOICES);
});

// GET /api/styles — 可用风格标签列表
router.get('/styles', (_req, res) => {
  res.json(AVAILABLE_STYLES);
});

export default router;
