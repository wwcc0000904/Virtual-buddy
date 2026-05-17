/**
 * P3 记忆系统
 *
 * 策略：TF-IDF + 余弦相似度的轻量语义检索
 * 不依赖 Python 或大模型，纯 Node.js，启动即用
 *
 * 数据库：better-sqlite3（SQLite）
 * 存储路径：backend/data/memory.db
 */

import Database from 'better-sqlite3';
import path from 'path';
import fs from 'fs';

// 数据目录放在后端项目根目录下的 data/
const DATA_DIR = path.resolve(process.cwd(), 'data');
const DB_PATH = path.join(DATA_DIR, 'memory.db');

// 确保 data 目录存在
if (!fs.existsSync(DATA_DIR)) {
  fs.mkdirSync(DATA_DIR, { recursive: true });
}

// ── 初始化数据库 ─────────────────────────────────────────────
const db = new Database(DB_PATH);

// 迁移：为旧表补 character_id 列（必须在建索引之前）
const colInfo = db.prepare("PRAGMA table_info(memories)").all() as any[];
const hasCharId = colInfo.some(c => c.name === 'character_id');
if (!hasCharId) {
  db.exec("ALTER TABLE memories ADD COLUMN character_id TEXT NOT NULL DEFAULT 'xiaoluo'");
  console.log('[Memory] 迁移：添加 character_id 列');
}

db.exec(`
  CREATE TABLE IF NOT EXISTS memories (
    id           INTEGER PRIMARY KEY AUTOINCREMENT,
    session_id   TEXT NOT NULL,
    character_id TEXT NOT NULL DEFAULT 'xiaoluo',
    role         TEXT NOT NULL,           -- 'user' | 'assistant'
    content      TEXT NOT NULL,
    summary      TEXT,                    -- 可选，后续由 LLM 生成摘要
    created_at   INTEGER NOT NULL,        -- Unix timestamp (ms)
    importance   INTEGER DEFAULT 1        -- 重要性评分 1-5，未来用
  );

  CREATE INDEX IF NOT EXISTS idx_session ON memories(session_id);
  CREATE INDEX IF NOT EXISTS idx_character ON memories(character_id);
  CREATE INDEX IF NOT EXISTS idx_created ON memories(created_at);

  -- 用户画像表（键值对）
  CREATE TABLE IF NOT EXISTS user_profile (
    key        TEXT PRIMARY KEY,
    value      TEXT NOT NULL,
    updated_at INTEGER NOT NULL
  );
`);

// ── 类型定义 ─────────────────────────────────────────────────
export interface MemoryEntry {
  id: number;
  sessionId: string;
  characterId: string;
  role: 'user' | 'assistant';
  content: string;
  summary?: string;
  createdAt: number;
  importance: number;
}

// ── 写入记忆（含去重） ───────────────────────────────────────

const insertStmt = db.prepare(`
  INSERT INTO memories (session_id, character_id, role, content, summary, created_at, importance)
  VALUES (@sessionId, @characterId, @role, @content, @summary, @createdAt, @importance)
`);

/**
 * 保存记忆，自动跳过与最近 10 条高度重复的消息（sim > 0.85）
 * 这样用户反复问"我让你记住的数字是"不会产生大量重复记忆
 */
export function saveMemory(
  sessionId: string,
  role: 'user' | 'assistant',
  content: string,
  options: { summary?: string; importance?: number; characterId?: string } = {},
): void {
  const characterId = options.characterId || 'xiaoluo';

  // 去重检查：与同角色最近 10 条记忆比较
  const recent = db.prepare(`
    SELECT content FROM memories WHERE character_id = ? ORDER BY created_at DESC LIMIT 10
  `).all(characterId) as { content: string }[];

  const contentTokens = tokenize(content);
  const contentFreq = termFreq(contentTokens);

  for (const r of recent) {
    const rTokens = tokenize(r.content);
    const rFreq = termFreq(rTokens);
    if (contentTokens.length > 0 && cosineSimilarity(contentFreq, rFreq) > 0.85) {
      console.log(`[Memory] 跳过重复记忆: "${content.slice(0, 30)}..."`);
      return;
    }
  }

  insertStmt.run({
    sessionId,
    characterId,
    role,
    content,
    summary: options.summary ?? null,
    createdAt: Date.now(),
    importance: options.importance ?? 1,
  });
}

// ── TF-IDF 相似度检索 ────────────────────────────────────────

/**
 * 中文分词：bigram（双字切分）+ 单字切分 + trigram
 * 中文没有空格分隔，需要按字/双字/三字拆分才能匹配
 * 例如："记住数字" → ["记","住","数","字","记住","住数","字数","记住数","住数字"]
 */
function tokenize(text: string): string[] {
  const cleaned = text.toLowerCase().replace(/[^\u4e00-\u9fa5a-z0-9]/g, '');
  if (!cleaned) return [];

  const tokens: string[] = [];

  // 英文/数字部分按连续字符拆分
  const alphaNumParts = text.toLowerCase().match(/[a-z0-9]+/g) || [];
  tokens.push(...alphaNumParts);

  // 中文部分：单字 + bigram + trigram
  const chineseChars = cleaned.replace(/[a-z0-9]/g, '');
  if (chineseChars.length > 0) {
    for (const ch of chineseChars) {
      tokens.push(ch);
    }
    for (let i = 0; i < chineseChars.length - 1; i++) {
      tokens.push(chineseChars[i] + chineseChars[i + 1]);
    }
    // trigram：提高连续三字匹配的精确度
    for (let i = 0; i < chineseChars.length - 2; i++) {
      tokens.push(chineseChars[i] + chineseChars[i + 1] + chineseChars[i + 2]);
    }
  }

  return tokens;
}

/** 统计词频 */
function termFreq(tokens: string[]): Map<string, number> {
  const freq = new Map<string, number>();
  for (const t of tokens) {
    freq.set(t, (freq.get(t) ?? 0) + 1);
  }
  if (freq.size === 0) return freq;
  // 归一化
  const maxFreq = Math.max(...freq.values());
  for (const [k, v] of freq) {
    freq.set(k, v / maxFreq);
  }
  return freq;
}

/** 余弦相似度（基于词频向量） */
function cosineSimilarity(a: Map<string, number>, b: Map<string, number>): number {
  let dot = 0;
  let normA = 0;
  let normB = 0;

  for (const [term, freqA] of a) {
    const freqB = b.get(term) ?? 0;
    dot += freqA * freqB;
    normA += freqA * freqA;
  }
  for (const [, freqB] of b) {
    normB += freqB * freqB;
  }

  if (normA === 0 || normB === 0) return 0;
  return dot / (Math.sqrt(normA) * Math.sqrt(normB));
}

// ── 检索相关记忆 ─────────────────────────────────────────────

const MAX_MEMORIES_TO_SCAN = 500; // 最多扫描最近 500 条
const TOP_K = 5;                   // 返回最相关的 5 条
const MIN_SIMILARITY = 0.05;       // 最低相似度阈值
const SELF_EXCLUDE_WINDOW = 10000; // 10秒内自身的消息排除（防自我匹配）

const recentMemoriesStmt = db.prepare(`
  SELECT id, session_id, character_id, role, content, summary, created_at, importance
  FROM memories
  WHERE character_id = ?
  ORDER BY created_at DESC
  LIMIT ?
`);

/**
 * 提取文本中的关键实体（数字、英文专有名词等）
 * 这些是"硬事实"，匹配到时应该大幅加权
 */
function extractEntities(text: string): string[] {
  // 匹配连续数字（如 2090、0088、7.3）
  const numbers = text.match(/\d+\.?\d*/g) || [];
  // 匹配英文词
  const english = text.toLowerCase().match(/[a-z]{2,}/g) || [];
  return [...numbers, ...english];
}

export function retrieveRelevantMemories(
  characterId: string,
  sessionId: string,
  query: string,
  topK: number = TOP_K,
): MemoryEntry[] {
  const now = Date.now();
  const rows = recentMemoriesStmt.all(characterId, MAX_MEMORIES_TO_SCAN) as any[];
  if (rows.length === 0) return [];

  const queryTokens = tokenize(query);
  const queryFreq = termFreq(queryTokens);
  const queryEntities = extractEntities(query);

  // 检索全部消息（user + assistant），但给予不同加权
  // user 消息是事实来源，assistant 回复包含确认/答案
  const scored = rows
    .map(row => {
      const text = row.summary || row.content;
      const tokens = tokenize(text);
      const freq = termFreq(tokens);
      let sim = cosineSimilarity(queryFreq, freq);

      // 助手回复加权：助手回复通常包含对用户信息的确认（如"我记住了0088"）
      if (row.role === 'assistant') {
        sim += 0.05;
      }

      // 硬事实加权：如果查询包含数字/英文实体，且记忆也包含相同实体，加 0.3 分
      if (queryEntities.length > 0) {
        const memEntities = extractEntities(text);
        const entityOverlap = queryEntities.filter(qe =>
          memEntities.some(me => me === qe || (qe.length >= 2 && me.includes(qe)))
        );
        if (entityOverlap.length > 0) {
          sim += 0.3;
        }
      }

      return { row, sim };
    })
    // 排除自身匹配：10秒内高相似度的消息就是刚存进去的
    .filter(x => !(x.sim > 0.8 && (now - x.row.created_at) < SELF_EXCLUDE_WINDOW))
    .filter(x => x.sim >= MIN_SIMILARITY)
    .sort((a, b) => b.sim - a.sim);

  // 内容去重分组：相似度 > 0.7 的只保留最高分的一条
  const deduped: typeof scored = [];
  for (const item of scored) {
    const isDuplicate = deduped.some(d => {
      const dTokens = tokenize(d.row.summary || d.row.content);
      const iTokens = tokenize(item.row.summary || item.row.content);
      if (dTokens.length === 0 || iTokens.length === 0) return false;
      return cosineSimilarity(termFreq(dTokens), termFreq(iTokens)) > 0.7;
    });
    if (!isDuplicate) {
      deduped.push(item);
    }
    if (deduped.length >= topK) break;
  }

  // 调试日志
  if (deduped.length > 0) {
    console.log(`[Memory] 检索到 ${deduped.length} 条相关记忆 (query: "${query.slice(0, 30)}")`);
    for (const s of deduped) {
      console.log(`  [sim=${s.sim.toFixed(3)}] [${s.row.role}] ${s.row.content.slice(0, 60)}`);
    }
  } else {
    console.log(`[Memory] 未检索到相关记忆 (query: "${query.slice(0, 30)}")`);
  }

  return deduped.map(x => ({
    id: x.row.id,
    sessionId: x.row.session_id,
    characterId: x.row.character_id,
    role: x.row.role as 'user' | 'assistant',
    content: x.row.content,
    summary: x.row.summary,
    createdAt: x.row.created_at,
    importance: x.row.importance,
  }));
}

// ── 格式化记忆注入 Prompt ─────────────────────────────────────

/**
 * 将检索到的记忆格式化成可注入 system prompt 的文本片段
 */
export function formatMemoriesForPrompt(memories: MemoryEntry[], characterName: string = '小洛'): string {
  if (memories.length === 0) return '';

  const lines = memories.map(m => {
    const who = m.role === 'user' ? '他（用户）' : `你（${characterName}）`;
    const time = new Date(m.createdAt).toLocaleDateString('zh-CN', {
      month: 'long',
      day: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    });
    const text = m.summary || m.content;
    return `- [${time}] ${who}说过："${text.slice(0, 120)}${text.length > 120 ? '…' : ''}"`;
  });

  return `\n\n【以下是你与用户之前真实的对话记忆。当用户问"记住的XX是什么""我之前说过什么"时，必须严格根据这些记忆回答。如果记忆中有明确答案（如数字、日期、喜好），必须准确说出，绝不允许猜测或编造其他答案！】\n${lines.join('\n')}`;
}

// ── 用户画像操作 ─────────────────────────────────────────────

export function setProfileItem(key: string, value: string): void {
  db.prepare(`
    INSERT INTO user_profile (key, value, updated_at)
    VALUES (?, ?, ?)
    ON CONFLICT(key) DO UPDATE SET value=excluded.value, updated_at=excluded.updated_at
  `).run(key, value, Date.now());
}

export function getProfileItem(key: string): string | null {
  const row = db.prepare('SELECT value FROM user_profile WHERE key = ?').get(key) as any;
  return row?.value ?? null;
}

export function getAllProfile(): Record<string, string> {
  const rows = db.prepare('SELECT key, value FROM user_profile').all() as any[];
  const result: Record<string, string> = {};
  for (const row of rows) {
    result[row.key] = row.value;
  }
  return result;
}

// ── 统计 ─────────────────────────────────────────────────────

export function getMemoryStats(sessionId: string): { total: number; oldest: string; newest: string } {
  const row = db.prepare(`
    SELECT COUNT(*) as total,
           MIN(created_at) as oldest,
           MAX(created_at) as newest
    FROM memories WHERE session_id = ?
  `).get(sessionId) as any;

  return {
    total: row.total,
    oldest: row.oldest ? new Date(row.oldest).toLocaleString('zh-CN') : '暂无',
    newest: row.newest ? new Date(row.newest).toLocaleString('zh-CN') : '暂无',
  };
}

console.log(`[Memory] SQLite 记忆系统已初始化，数据库路径: ${DB_PATH}`);
