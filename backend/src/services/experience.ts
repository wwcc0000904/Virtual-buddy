/**
 * 角色经历生成服务
 *
 * 定时为每个可见角色生成一段"经历"，让角色有自己的生活。
 */

import { chatCompletion } from './llm.js';
import {
  getVisibleCharacters,
  getRecentExperiences,
  addExperience,
  pruneOldExperiences,
  type CharacterVisibleItem,
} from './characterDb.js';

const EXPERIENCE_PROMPT = `你是一个角色经历生成器。你需要以第一人称为角色写一段最近的经历或正在做的事情。

要求：
- 只写 1-2 句话，简短自然
- 必须符合角色的性格和当前生活背景
- 内容要具体，基于角色的生活场景（课程、地点、人物等），不要泛泛而谈
- 不要和最近已经写过的经历重复
- 自然真实，像在和朋友分享日常

输出格式（严格遵守）：
[mood:开心/平静/难过/期待]
经历内容

示例：
[mood:开心] 今天下午在阳台上晒太阳，顺便看了一会儿书，感觉很惬意。
[mood:期待] 刚学了一道新菜，等你来了做给你尝尝～
[mood:平静] 早上起来泡了杯茶，坐在窗边看雨，发了一会儿呆。`;

function getTimeSinceLastExperience(characterId: string): string {
  const recent = getRecentExperiences(characterId, 1);
  if (recent.length === 0) return '很久没有和用户聊天了';

  const lastTime = recent[0].created_at;
  const diffMs = Date.now() - lastTime;
  const diffHours = Math.floor(diffMs / (1000 * 60 * 60));
  const diffMinutes = Math.floor(diffMs / (1000 * 60));

  if (diffMinutes < 60) return `${diffMinutes}分钟前`;
  if (diffHours < 24) return `${diffHours}小时前`;
  const diffDays = Math.floor(diffHours / 24);
  return `${diffDays}天前`;
}

function getCurrentTimeContext(): string {
  const now = new Date();
  const hour = now.getHours();
  const timeStr = now.toLocaleString('zh-CN', { month: 'long', day: 'numeric', weekday: 'long' });

  let period: string;
  if (hour < 6) period = '凌晨';
  else if (hour < 12) period = '上午';
  else if (hour < 14) period = '中午';
  else if (hour < 18) period = '下午';
  else if (hour < 22) period = '晚上';
  else period = '深夜';

  return `${timeStr} ${period}`;
}

/** 将角色背景 JSON 格式化为自然语言描述 */
function formatBackground(backgroundJson: string): string {
  try {
    const bg = JSON.parse(backgroundJson);
    if (!bg || Object.keys(bg).length === 0) return '';

    const lines: string[] = [];
    for (const [key, value] of Object.entries(bg)) {
      if (Array.isArray(value)) {
        lines.push(`${key}: ${value.join('、')}`);
      } else if (typeof value === 'string' && value.trim()) {
        lines.push(`${key}: ${value}`);
      }
    }
    return lines.join('\n');
  } catch {
    return '';
  }
}

function parseExperienceResponse(text: string): { content: string; mood: string } {
  const match = text.match(/^\[mood:(开心|平静|难过|期待)\]\s*\n?([\s\S]*)/);
  if (match) {
    return { mood: match[1], content: match[2].trim() };
  }
  // 解析失败，整个文本作为内容
  return { content: text.trim(), mood: '' };
}

/** 为单个角色生成一条经历 */
export async function generateExperience(character: CharacterVisibleItem): Promise<void> {
  const timeSince = getTimeSinceLastExperience(character.id);
  const timeContext = getCurrentTimeContext();

  // 格式化背景信息
  const backgroundDetails = formatBackground(character.background || '{}');

  // 获取最近经历用于避免重复
  const recentExps = getRecentExperiences(character.id, 3);
  const recentSummary = recentExps.length > 0
    ? recentExps.reverse().map(e => `- ${e.content}`).join('\n')
    : '暂无';

  const systemPrompt = EXPERIENCE_PROMPT;
  const userMessage = `角色名：${character.name}
角色性格：${character.description}
${backgroundDetails ? `【生活背景】\n${backgroundDetails}` : ''}
当前时间：${timeContext}
上次互动：${timeSince}
最近已经写过的经历（不要重复）：
${recentSummary}

请为这个角色生成一段最近的经历。`;

  try {
    const response = await chatCompletion(systemPrompt, userMessage);
    if (!response) return;

    const { content, mood } = parseExperienceResponse(response);
    if (!content) return;

    addExperience(character.id, content, mood, 'daily');
    console.log(`[Experience] ${character.name}: ${mood ? `[${mood}] ` : ''}${content}`);

    // 清理 7 天前的旧经历
    const pruned = pruneOldExperiences(character.id, 7);
    if (pruned > 0) {
      console.log(`[Experience] Pruned ${pruned} old experiences for ${character.name}`);
    }
  } catch (err) {
    console.error(`[Experience] Failed for ${character.name}:`, err instanceof Error ? err.message : err);
  }
}

/** 为所有可见角色生成经历 */
export async function generateAllExperiences(): Promise<void> {
  const characters = getVisibleCharacters();
  if (characters.length === 0) return;

  console.log(`[Experience] Generating experiences for ${characters.length} characters...`);

  for (const char of characters) {
    await generateExperience(char);
    // 角色间间隔，避免 API 限流
    await new Promise(r => setTimeout(r, 1000));
  }

  console.log('[Experience] Done');
}
