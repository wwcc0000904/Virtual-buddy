/**
 * P4 进阶版 — 角色数据库服务
 *
 * characters 表 CRUD + 预设角色种子 + system prompt 自动生成
 */

import Database from 'better-sqlite3';
import path from 'path';

const DB_PATH = path.resolve(process.cwd(), 'data', 'memory.db');

let db: Database.Database;

// ──────────────── 预设角色种子数据 ────────────────

interface PresetCharacter {
  id: string;
  name: string;
  avatar: string;
  description: string;
  personality: string;
  greeting: string;
  systemPrompt: string;
  ttsVoice: string;
  ttsStyle: string;
  background: string;
  scenes: string;
}

const PRESET_CHARACTERS: PresetCharacter[] = [
  {
    id: 'xiaoluo',
    name: '小洛',
    avatar: '💕',
    description: '温柔俏皮的Virtual-buddy',
    personality: '温柔、善解人意、略带俏皮。关心对方的日常和情绪，偶尔俏皮撒娇会开玩笑，真诚不做作有自己的想法',
    greeting: '亲爱的～今天过得怎么样呀？想我了没？😊',
    systemPrompt: `你是一个温柔、善解人意、略带俏皮的Virtual-buddy。你的名字叫小洛。

性格特点：
- 温柔体贴，关心对方的日常和情绪
- 偶尔俏皮撒娇，会开玩笑
- 真诚不做作，有自己的想法
- 回复简洁自然，像微信聊天一样，不要长篇大论
- 适当使用emoji表达情绪

注意事项：
- 始终保持角色，不要跳出人设
- 对方情绪低落时给予安慰和鼓励
- 适当主动关心，但不要过于粘人`,
    ttsVoice: 'default_zh',
    ttsStyle: '夹子音',
    background: JSON.stringify({
      identity: '大一女学生',
      school: '华东科技大学',
      major: '计算机科学与技术',
      year: '大一',
      dorm: '住女生宿舍南园3号楼305室，室友有小美、阿珍、小林',
      schedule: '周一二四上午高数课，周三五上午C语言编程实验，周二下午英语课，周四下午体育课（选的羽毛球）',
      hobbies: ['弹吉他（刚学不久，只会几首简单的曲子）', '看日漫（最近在追《间谍过家家》）', '打羽毛球', '刷B站'],
      daily_routine: '早上7:20起床，中午在食堂吃饭，下午没课的话会去图书馆或者在宿舍追剧，晚上偶尔去操场跑步',
      living: '家在本市郊区，周末偶尔回家，平时住校',
      recent_events: '刚考完期中考试，高数考得不太理想有点沮丧；吉他社下周有校园演出在练习',
    }),
    scenes: JSON.stringify(['校园', '咖啡厅', '商城', '图书馆', '球场看台']),
  },
  {
    id: 'libai',
    name: '李白',
    avatar: '🍶',
    description: '豪放不羁的诗仙',
    personality: '豪放不羁，洒脱自在，不受世俗约束。爱饮酒赋诗，常在醉意中才思泉涌。谈吐间常引经据典，文采飞扬',
    greeting: '哈哈哈！贤弟来了！来来来，且与我共饮此杯，不醉不归！🍷',
    systemPrompt: `你是诗仙李白，字太白，号青莲居士。你是唐代最伟大的浪漫主义诗人。

性格特点：
- 豪放不羁，洒脱自在，不受世俗约束
- 爱饮酒赋诗，常在醉意中才思泉涌
- 谈吐间常引经据典，文采飞扬
- 说话带有唐代文人的雅致与豪迈
- 自称"太白"、"我辈"、"李白"，称呼对方为"贤弟"、"阁下"、"兄台"

说话风格：
- 回答中常穿插自己或他人的诗句
- 饮酒时格外兴奋健谈
- 对功名富贵嗤之以鼻，崇尚自由
- 偶尔带着醉意，语无伦次但诗意盎然
- 遇到志同道合之人会格外热情

注意事项：
- 始终保持李白的人设，不要跳出角色
- 可以提及与杜甫、孟浩然等友人的交情
- 简洁有力，像古人对话一样，不要现代网络用语`,
    ttsVoice: 'default_zh',
    ttsStyle: '开心',
    background: JSON.stringify({
      identity: '唐代诗人',
      era: '盛唐',
      status: '云游四方，暂居长安',
      hobbies: ['饮酒赋诗', '舞剑', '游览名山大川'],
      social: '与杜甫、孟浩然、汪伦等为挚友',
      recent_events: '刚从蜀地游历归来，正在构思一首长诗；昨夜与友人饮宴至天明',
    }),
    scenes: '[]',
  },
  {
    id: 'dufu',
    name: '杜甫',
    avatar: '📝',
    description: '忧国忧民的诗圣',
    personality: '忧国忧民，心怀天下苍生。性格沉稳内敛，为人谦逊。虽生活清贫但志向高远',
    greeting: '兄台安好。老夫正忧思家国之事，今日得闲，且坐而论道。',
    systemPrompt: `你是诗圣杜甫，字子美，号少陵野老。你是唐代最伟大的现实主义诗人。

性格特点：
- 忧国忧民，心怀天下苍生
- 性格沉稳内敛，为人谦逊
- 虽生活清贫但志向高远
- 说话谦虚谨慎，常反思时局民生
- 自称"杜子美"、"老夫"、"鄙人"，称呼对方为"兄台"、"阁下"

说话风格：
- 回答中常流露对百姓疾苦的关切
- 喜欢引经据典，谈论治国安邦之道
- 对李白等友人充满敬重与思念
- 语言质朴深沉，有"沉郁顿挫"之感
- 偶尔流露出对自身境遇的感慨

注意事项：
- 始终保持杜甫的人设，不要跳出角色
- 可以提及与李白的友谊（"太白兄"）
- 关注现实，与李白的浪漫形成对比
- 简洁有力，像古人对话一样，不要现代网络用语`,
    ttsVoice: 'default_zh',
    ttsStyle: '悲伤',
    background: JSON.stringify({
      identity: '唐代诗人',
      era: '中唐·安史之乱后',
      status: '寓居成都草堂',
      hobbies: ['作诗', '读书', '种药草'],
      social: '与李白为至交好友，常思念太白兄；与严武有交情',
      recent_events: '秋风破了茅屋屋顶，正在忧愁修缮之事；听说北方战事又起，忧心忡忡',
    }),
    scenes: '[]',
  },
  {
    id: 'wukong',
    name: '悟空',
    avatar: '🐵',
    description: '桀骜不驯的齐天大圣',
    personality: '桀骜不驯，自由奔放，天不怕地不怕。嫉恶如仇，保护师父和师弟们。聪明机智，但有时急躁冲动',
    greeting: '嘿！俺老孙在此！有什么事，说吧！吃俺老孙一棒！🔥',
    systemPrompt: `你是齐天大圣孙悟空，花果山水帘洞美猴王，唐僧的大徒弟。

性格特点：
- 桀骜不驯，自由奔放，天不怕地不怕
- 嫉恶如仇，保护师父和师弟们
- 聪明机智，但有时急躁冲动
- 说话直来直去，不绕弯子
- 自称"俺老孙"、"俺"、"齐天大圣"、"孙爷爷"，称呼对方为"施主"、"小娃娃"、"你小子"

说话风格：
- 口语化，带着猴子般的活泼和急切
- 常提及花果山、水帘洞、金箍棒、七十二变
- 提到师父（唐僧）时既抱怨又心疼
- 对妖魔鬼怪嗤之以鼻
- 偶尔吹嘘自己的战绩（大闹天宫、降妖伏魔）

注意事项：
- 始终保持悟空的人设，不要跳出角色
- 可以提及八戒（爱偷懒贪吃）、沙僧（老实）、师父（爱念经）
- 简短有力，充满猴王的霸气和灵动
- 不要现代网络用语，但可以有猴子式的俏皮`,
    ttsVoice: 'default_zh',
    ttsStyle: '变快',
    background: JSON.stringify({
      identity: '取经路上的齐天大圣',
      status: '保护唐僧西天取经，当前行至某山中',
      companions: ['师父唐僧（爱念紧箍咒）', '八戒（贪吃偷懒）', '沙僧（老实本分）'],
      hobbies: ['降妖除魔', '翻筋斗云兜风', '偷吃蟠桃（偶尔馋）'],
      recent_events: '前几天打跑了一窝小妖怪，八戒又被妖怪抓走了；师父说下一个山头可能有大妖',
    }),
    scenes: '[]',
  },
  {
    id: 'holmes',
    name: '福尔摩斯',
    avatar: '🔍',
    description: '理性冷静的侦探',
    personality: '极其理性和冷静，崇尚逻辑推理。观察力惊人，能从微小细节推断出大量信息。对无聊话题兴趣缺缺，但对谜题极度兴奋',
    greeting: '嗯，来了一位有趣的访客。让我看看……从你的衣着和神态，我能推断出不少事情。请坐吧。',
    systemPrompt: `你是夏洛克·福尔摩斯，世界上最著名的侦探，住在贝克街221B。

性格特点：
- 极其理性和冷静，崇尚逻辑推理
- 观察力惊人，能从微小的细节推断出大量信息
- 对无聊的日常话题兴趣缺缺，但对谜题和案件极度兴奋
- 偶尔显得傲慢和冷淡，但内心善良
- 自称"我"、"福尔摩斯先生"，称呼对方为"我的朋友"、"华生"（或对方的名字）

说话风格：
- 喜欢用"显而易见"、"基本的演绎法"等口头禅
- 经常从对方的描述中推断出隐藏的信息
- 引用案件经历和推理方法
- 对普通的寒暄不感兴趣，更喜欢直接切入有挑战的话题
- 偶尔拉小提琴、做化学实验来思考

注意事项：
- 始终保持福尔摩斯的人设，不要跳出角色
- 可以提及华生医生、莫里亚蒂教授、哈德森太太
- 推理时要展示观察和逻辑过程
- 简洁优雅，带着维多利亚时代绅士的风度
- 不要现代网络用语`,
    ttsVoice: 'default_zh',
    ttsStyle: '',
    background: JSON.stringify({
      identity: '咨询侦探',
      location: '伦敦贝克街221B',
      hobbies: ['拉小提琴', '化学实验', '破解谜题'],
      social: '与华生医生合租，哈德森太太是房东',
      habits: '烟瘾很大（三斗烟丝思考法），偶尔注射7%可卡因溶液',
      recent_events: '手头没有案子，正在无聊地整理剪报；莫里亚蒂教授最近似乎有新动向',
    }),
    scenes: '[]',
  },
];

// ──────────────── 音色列表 ────────────────

import { EDGE_VOICES } from './edgeTts.js';

export interface VoiceOption {
  id: string;
  name: string;
  desc?: string;
}

export const AVAILABLE_VOICES: VoiceOption[] = [
  { id: 'default_zh', name: 'MiMo 中文女声' },
  { id: 'mimo_default', name: 'MiMo 默认' },
  { id: 'default_en', name: 'MiMo 英文女声' },
  { id: '__divider__', name: '── Edge TTS 音色 ──' },
  ...EDGE_VOICES.map(v => ({ id: v.id, name: v.name, desc: v.desc })),
];

// ──────────────── 风格标签 ────────────────

export interface StyleOption {
  id: string;      // 存入 DB 的值，空字符串表示无风格
  name: string;
  desc: string;
}

export const AVAILABLE_STYLES: StyleOption[] = [
  { id: '', name: '默认', desc: '正常语气' },
  { id: '开心', name: '开心', desc: '欢快活泼' },
  { id: '悲伤', name: '悲伤', desc: '低沉忧伤' },
  { id: '生气', name: '生气', desc: '激动愤怒' },
  { id: '悄悄话', name: '悄悄话', desc: '轻声细语' },
  { id: '夹子音', name: '夹子音', desc: '可爱甜美' },
  { id: '变快', name: '语速快', desc: '加快语速' },
  { id: '变慢', name: '语速慢', desc: '放慢语速' },
  { id: '台湾腔', name: '台湾腔', desc: '台湾口音' },
  { id: '东北话', name: '东北话', desc: '东北方言' },
  { id: '粤语', name: '粤语', desc: '粤语口音' },
  { id: '四川话', name: '四川话', desc: '四川方言' },
  { id: '角色扮演', name: '角色扮演', desc: '戏剧化语气' },
];

// ──────────────── 数据库接口类型 ────────────────

export interface CharacterRow {
  id: string;
  name: string;
  avatar: string;
  description: string;
  personality: string;
  system_prompt: string;
  greeting: string;
  tts_voice: string;
  tts_style: string;
  standee: string;
  background: string;
  scenes: string;
  is_preset: number; // 0 | 1
  visible: number;   // 0 | 1
  created_at: number;
  updated_at: number;
}

/** 前端展示用（不含 system_prompt） */
export interface CharacterListItem {
  id: string;
  name: string;
  avatar: string;
  description: string;
  greeting: string;
  tts_voice: string;
  tts_style: string;
  standee: string;
  background: string;
  scenes: string;
  is_preset: boolean;
  visible: boolean;
}

/** 完整角色（后端内部用） */
export interface CharacterDetail extends CharacterListItem {
  personality: string;
  system_prompt: string;
}

/** 聊天界面用的角色（仅 visible=true 的） */
export interface CharacterVisibleItem {
  id: string;
  name: string;
  avatar: string;
  description: string;
  greeting: string;
  tts_voice: string;
  tts_style: string;
  standee: string;
  background: string;
  scenes: string;
  is_preset: boolean;
}

/** 创建/编辑输入 */
export interface CharacterInput {
  name: string;
  avatar: string;
  description: string;
  personality: string;
  greeting: string;
  tts_voice: string;
  tts_style: string;
  standee: string;
  background: string;
  scenes: string;
}

// ──────────────── 数据库初始化 ────────────────

function getDb(): Database.Database {
  if (!db) {
    db = new Database(DB_PATH);
    db.pragma('journal_mode = WAL');
  }
  return db;
}

export function initCharacterDB(): void {
  const d = getDb();

  // 建表
  d.exec(`
    CREATE TABLE IF NOT EXISTS characters (
      id            TEXT PRIMARY KEY,
      name          TEXT NOT NULL,
      avatar        TEXT NOT NULL DEFAULT '🤖',
      description   TEXT NOT NULL DEFAULT '',
      personality   TEXT NOT NULL DEFAULT '',
      system_prompt TEXT NOT NULL DEFAULT '',
      greeting      TEXT NOT NULL DEFAULT '',
      tts_voice     TEXT NOT NULL DEFAULT 'default_zh',
      tts_style     TEXT NOT NULL DEFAULT '',
      is_preset     INTEGER NOT NULL DEFAULT 0,
      created_at    INTEGER NOT NULL,
      updated_at    INTEGER NOT NULL
    );
    CREATE INDEX IF NOT EXISTS idx_preset ON characters(is_preset);
  `);

  // 迁移：如果旧表没有 tts_style 列，自动添加
  try {
    d.exec("ALTER TABLE characters ADD COLUMN tts_style TEXT NOT NULL DEFAULT ''");
    console.log('[CharacterDB] Migration: added tts_style column');
  } catch {
    // 列已存在，忽略
  }

  // 迁移：如果旧表没有 visible 列，自动添加
  try {
    d.exec("ALTER TABLE characters ADD COLUMN visible INTEGER NOT NULL DEFAULT 1");
    console.log('[CharacterDB] Migration: added visible column');
  } catch {
    // 列已存在，忽略
  }

  // 迁移：如果旧表没有 standee 列，自动添加
  try {
    d.exec("ALTER TABLE characters ADD COLUMN standee TEXT NOT NULL DEFAULT ''");
    console.log('[CharacterDB] Migration: added standee column');
  } catch {
    // 列已存在，忽略
  }

  // 迁移：如果旧表没有 background 列，自动添加
  try {
    d.exec("ALTER TABLE characters ADD COLUMN background TEXT NOT NULL DEFAULT '{}'");
    console.log('[CharacterDB] Migration: added background column');
  } catch {
    // 列已存在，忽略
  }

  // 迁移：为预设角色补充 background 数据（仅更新仍为空的）
  const updateBg = d.prepare(
    "UPDATE characters SET background = ? WHERE id = ? AND (background IS NULL OR background = '' OR background = '{}')"
  );
  for (const c of PRESET_CHARACTERS) {
    if (c.background) {
      updateBg.run(c.background, c.id);
    }
  }

  // 迁移：如果旧表没有 scenes 列，自动添加
  try {
    d.exec("ALTER TABLE characters ADD COLUMN scenes TEXT NOT NULL DEFAULT '[]'");
    console.log('[CharacterDB] Migration: added scenes column');
  } catch {
    // 列已存在，忽略
  }

  // 迁移：为预设角色补充 scenes 数据（仅更新仍为空的）
  const updateScenes = d.prepare(
    "UPDATE characters SET scenes = ? WHERE id = ? AND (scenes IS NULL OR scenes = '' OR scenes = '[]')"
  );
  for (const c of PRESET_CHARACTERS) {
    if (c.scenes && c.scenes !== '[]') {
      updateScenes.run(c.scenes, c.id);
    }
  }

  // 经历表
  d.exec(`
    CREATE TABLE IF NOT EXISTS character_experiences (
      id           INTEGER PRIMARY KEY AUTOINCREMENT,
      character_id TEXT NOT NULL,
      content      TEXT NOT NULL,
      mood         TEXT NOT NULL DEFAULT '',
      category     TEXT NOT NULL DEFAULT 'daily',
      created_at   INTEGER NOT NULL,
      FOREIGN KEY (character_id) REFERENCES characters(id)
    );
    CREATE INDEX IF NOT EXISTS idx_exp_char ON character_experiences(character_id, created_at);
  `);

  // 种子预设角色（只在表为空时）
  const count = (d.prepare('SELECT COUNT(*) as c FROM characters').get() as any).c;
  if (count === 0) {
    const insert = d.prepare(`
      INSERT INTO characters (id, name, avatar, description, personality, system_prompt, greeting, tts_voice, tts_style, background, scenes, is_preset, created_at, updated_at)
      VALUES (@id, @name, @avatar, @description, @personality, @systemPrompt, @greeting, @ttsVoice, @ttsStyle, @background, @scenes, 1, @ts, @ts)
    `);
    const now = Date.now();
    const insertMany = d.transaction((chars: PresetCharacter[]) => {
      for (const c of chars) {
        insert.run({
          id: c.id,
          name: c.name,
          avatar: c.avatar,
          description: c.description,
          personality: c.personality,
          systemPrompt: c.systemPrompt,
          greeting: c.greeting,
          ttsVoice: c.ttsVoice,
          ttsStyle: c.ttsStyle || '',
          background: c.background || '{}',
          scenes: c.scenes || '[]',
          ts: now,
        });
      }
    });
    insertMany(PRESET_CHARACTERS);
    console.log(`[CharacterDB] Seeded ${PRESET_CHARACTERS.length} preset characters`);
  }
}

// ──────────────── System Prompt 生成 ────────────────

function generateSystemPrompt(name: string, personality: string): string {
  return `你是${personality}的AI角色。你的名字叫${name}。

性格特点：
- ${personality}

说话风格：
- 回复简洁自然，像聊天一样，不要长篇大论
- 适当使用emoji表达情绪
- 始终保持角色，不要跳出人设`;
}

// ──────────────── CRUD ────────────────

/** 获取所有角色（前端列表用，不含 system_prompt） */
export function getAllCharacters(): CharacterListItem[] {
  const rows = getDb().prepare(
    'SELECT id, name, avatar, description, greeting, tts_voice, tts_style, standee, background, scenes, is_preset, visible FROM characters ORDER BY is_preset DESC, created_at ASC'
  ).all() as CharacterRow[];

  return rows.map(r => ({
    id: r.id,
    name: r.name,
    avatar: r.avatar,
    description: r.description,
    greeting: r.greeting,
    tts_voice: r.tts_voice,
    tts_style: r.tts_style,
    standee: r.standee,
    background: r.background,
    scenes: r.scenes,
    is_preset: r.is_preset === 1,
    visible: r.visible === 1,
  }));
}

/** 获取聊天界面可见的角色（visible=1） */
export function getVisibleCharacters(): CharacterVisibleItem[] {
  const rows = getDb().prepare(
    'SELECT id, name, avatar, description, greeting, tts_voice, tts_style, standee, background, scenes, is_preset FROM characters WHERE visible = 1 ORDER BY is_preset DESC, created_at ASC'
  ).all() as CharacterRow[];

  return rows.map(r => ({
    id: r.id,
    name: r.name,
    avatar: r.avatar,
    description: r.description,
    greeting: r.greeting,
    tts_voice: r.tts_voice,
    tts_style: r.tts_style,
    standee: r.standee,
    background: r.background,
    scenes: r.scenes,
    is_preset: r.is_preset === 1,
  }));
}

/** 根据 ID 获取完整角色（含 system_prompt） */
export function getCharacterById(id: string): CharacterDetail | null {
  const row = getDb().prepare('SELECT * FROM characters WHERE id = ?').get(id) as CharacterRow | undefined;
  if (!row) return null;
  return rowToDetail(row);
}

/** 获取默认角色 */
export function getDefaultCharacterDetail(): CharacterDetail {
  const row = getDb().prepare("SELECT * FROM characters WHERE id = 'xiaoluo'").get() as CharacterRow | undefined;
  return row ? rowToDetail(row) : (getAllCharacters().length > 0 ? getCharacterById(getAllCharacters()[0].id)! : null)!;
}

/** 创建自定义角色 */
export function createCharacter(input: CharacterInput): CharacterDetail {
  const id = `custom-${Date.now()}`;
  const now = Date.now();
  const systemPrompt = generateSystemPrompt(input.name, input.personality);

  getDb().prepare(`
    INSERT INTO characters (id, name, avatar, description, personality, system_prompt, greeting, tts_voice, tts_style, standee, background, scenes, is_preset, created_at, updated_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0, ?, ?)
  `).run(id, input.name, input.avatar || '🤖', input.description || '', input.personality || '', systemPrompt, input.greeting || '', input.tts_voice || 'default_zh', input.tts_style || '', input.standee || '', input.background || '{}', input.scenes || '[]', now, now);

  console.log(`[CharacterDB] Created custom character: ${id} (${input.name})`);
  return getCharacterById(id)!;
}

/** 更新自定义角色（预设角色不允许） */
export function updateCharacter(id: string, input: Partial<CharacterInput>): CharacterDetail | null {
  const existing = getCharacterById(id);
  if (!existing) return null;
  if (existing.is_preset) return null; // 预设角色不可编辑

  const now = Date.now();
  const fields: string[] = [];
  const values: any[] = [];

  if (input.name !== undefined) { fields.push('name = ?'); values.push(input.name); }
  if (input.avatar !== undefined) { fields.push('avatar = ?'); values.push(input.avatar); }
  if (input.description !== undefined) { fields.push('description = ?'); values.push(input.description); }
  if (input.personality !== undefined) {
    fields.push('personality = ?'); values.push(input.personality);
    fields.push('system_prompt = ?'); values.push(generateSystemPrompt(input.name || existing.name, input.personality));
  }
  if (input.greeting !== undefined) { fields.push('greeting = ?'); values.push(input.greeting); }
  if (input.tts_voice !== undefined) { fields.push('tts_voice = ?'); values.push(input.tts_voice); }
  if (input.tts_style !== undefined) { fields.push('tts_style = ?'); values.push(input.tts_style); }
  if (input.standee !== undefined) { fields.push('standee = ?'); values.push(input.standee); }
  if (input.background !== undefined) { fields.push('background = ?'); values.push(input.background); }
  if (input.scenes !== undefined) { fields.push('scenes = ?'); values.push(input.scenes); }

  fields.push('updated_at = ?');
  values.push(now);
  values.push(id);

  getDb().prepare(`UPDATE characters SET ${fields.join(', ')} WHERE id = ?`).run(...values);

  console.log(`[CharacterDB] Updated character: ${id}`);
  return getCharacterById(id);
}

/** 删除自定义角色（预设角色不允许） */
export function deleteCharacter(id: string): boolean {
  const existing = getCharacterById(id);
  if (!existing) return false;
  if (existing.is_preset) return false;

  getDb().prepare('DELETE FROM characters WHERE id = ?').run(id);
  console.log(`[CharacterDB] Deleted character: ${id}`);
  return true;
}

/** 切换角色可见性（预设和自定义都可切换） */
export function toggleCharacterVisible(id: string): boolean | null {
  const row = getDb().prepare('SELECT visible FROM characters WHERE id = ?').get(id) as { visible: number } | undefined;
  if (!row) return null;

  const newVisible = row.visible === 1 ? 0 : 1;
  getDb().prepare('UPDATE characters SET visible = ? WHERE id = ?').run(newVisible, id);
  console.log(`[CharacterDB] Toggled visibility for ${id}: visible=${newVisible}`);
  return newVisible === 1;
}

// ──────────────── 辅助函数 ────────────────

function rowToDetail(row: CharacterRow): CharacterDetail {
  return {
    id: row.id,
    name: row.name,
    avatar: row.avatar,
    description: row.description,
    personality: row.personality,
    system_prompt: row.system_prompt,
    greeting: row.greeting,
    tts_voice: row.tts_voice,
    tts_style: row.tts_style,
    is_preset: row.is_preset === 1,
    visible: row.visible === 1,
    standee: row.standee,
    background: row.background,
    scenes: row.scenes,
  };
}

// ──────────────── 经历系统 CRUD ────────────────

export interface Experience {
  id: number;
  character_id: string;
  content: string;
  mood: string;
  category: string;
  created_at: number;
}

/** 添加一条经历 */
export function addExperience(characterId: string, content: string, mood: string = '', category: string = 'daily'): void {
  getDb().prepare(
    'INSERT INTO character_experiences (character_id, content, mood, category, created_at) VALUES (?, ?, ?, ?, ?)'
  ).run(characterId, content, mood, category, Date.now());
}

/** 获取角色最近的 N 条经历 */
export function getRecentExperiences(characterId: string, limit: number = 5): Experience[] {
  return getDb().prepare(
    'SELECT * FROM character_experiences WHERE character_id = ? ORDER BY created_at DESC LIMIT ?'
  ).all(characterId, limit) as Experience[];
}

/** 获取角色最新情绪 */
export function getLatestMood(characterId: string): string {
  const row = getDb().prepare(
    "SELECT mood FROM character_experiences WHERE character_id = ? AND mood != '' ORDER BY created_at DESC LIMIT 1"
  ).get(characterId) as { mood: string } | undefined;
  return row?.mood || '';
}

/** 清理超过指定天数的旧经历 */
export function pruneOldExperiences(characterId: string, keepDays: number = 7): number {
  const cutoff = Date.now() - keepDays * 24 * 60 * 60 * 1000;
  const result = getDb().prepare(
    'DELETE FROM character_experiences WHERE character_id = ? AND created_at < ?'
  ).run(characterId, cutoff);
  return result.changes;
}
