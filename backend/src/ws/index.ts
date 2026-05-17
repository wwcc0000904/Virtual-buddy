import { WebSocketServer, WebSocket } from 'ws';
import type { Server } from 'http';
import { streamChat } from '../services/llm.js';
import {
  getSessionMessages,
  addUserMessage,
  addAssistantMessage,
} from '../services/chat.js';
import { synthesizeSpeech, TTSResult } from '../services/tts.js';
import { transcribeSpeech } from '../services/stt.js';
import {
  saveMemory,
  retrieveRelevantMemories,
  formatMemoriesForPrompt,
} from '../services/memory.js';
import { getCharacter, getDefaultCharacter } from '../services/characters.js';
import { getCharacterById, getRecentExperiences, getLatestMood } from '../services/characterDb.js';

interface ClientFrame {
  type: string;
  message?: string;
  sessionId?: string;
  characterId?: string;
  mimeType?: string;
  scene?: string;
}

interface ServerTextFrame {
  type: 'text';
  content: string;
  done: boolean;
  chunkId: number;
  characterId: string;
  scene?: string;
}

interface ServerUserTextFrame {
  type: 'user-text';
  content: string;
  characterId: string;
}

interface ServerStatusFrame {
  type: 'status';
  code: 'thinking' | 'speaking' | 'listening';
  characterId: string;
}

interface ServerAudioFrame {
  type: 'audio';
  data: string;
  format: 'wav' | 'mp3';
  characterId: string;
}

interface ServerErrorFrame {
  type: 'error';
  message: string;
}

type ServerFrame = ServerTextFrame | ServerUserTextFrame | ServerStatusFrame | ServerAudioFrame | ServerErrorFrame;

let chunkCounter = 0;

// ── 情绪标签解析 ──

const EMOTION_STYLES = ['开心', '悲伤', '生气', '悄悄话', '夹子音'] as const;

// ── 场景标签解析 ──

const SCENES = ['校园', '咖啡厅', '商城', '图书馆', '球场看台'] as const;
const SCENE_MAP: Record<string, string> = {
  '校园': 'campus',
  '咖啡厅': 'cafe',
  '商城': 'mall',
  '图书馆': 'library',
  '球场看台': 'stadium',
};

const EMOTION_INSTRUCTION = `

【语音情绪指令】每次回复时，在最开头输出一个情绪标记，格式为 [emotion:XX]，然后换行再写正文。
可选情绪值：${EMOTION_STYLES.join('、')}。
根据对话内容和你的情绪选择最合适的语气。例如：
- 高兴时用 [emotion:开心]
- 难过时用 [emotion:悲伤]
- 生气时用 [emotion:生气]
- 想撒娇时用 [emotion:夹子音]
- 说悄悄话时用 [emotion:悄悄话]
- 正常语气时不需要输出情绪标记
注意：情绪标记只用于语音合成，用户不会看到它。`;

const SCENE_INSTRUCTION = `

【场景指令】每次回复时，在情绪标记之后、正文之前，输出一个场景标记，格式为 [scene:XX]。
可选场景值：${SCENES.join('、')}。
根据对话内容判断当前最合适的场景。例如：
- 聊学习、上课、社团 → [scene:校园]
- 聊喝咖啡、约会、休闲 → [scene:咖啡厅]
- 聊逛街、购物、美食 → [scene:商城]
- 聊看书、自习、安静 → [scene:图书馆]
- 聊运动、比赛、打球 → [scene:球场看台]
- 无法判断时保持当前场景不变，不输出场景标记
注意：场景标记只用于界面背景切换，用户不会看到它。`;

/** 从 LLM 回复中解析并移除情绪标记，返回清理后的文本和情绪值 */
function parseEmotionTag(text: string): { cleanText: string; emotion: string } {
  const match = text.match(/^\[emotion:(开心|悲伤|生气|悄悄话|夹子音)\]\s*\n?/);
  if (match) {
    return { cleanText: text.slice(match[0].length).trimStart(), emotion: match[1] };
  }
  return { cleanText: text, emotion: '' };
}

/**
 * 流式剥离情绪和场景标记：缓冲开头的文本，直到确认是否有 [emotion:XX] 和 [scene:XX] 前缀。
 * 返回一个 async generator，yield 清理后的 chunks，最终通过 ref.emotion 和 ref.scene 获取值。
 */
async function* stripEmotionPrefix(
  chunks: AsyncIterable<string>,
  ref: { emotion: string; scene: string },
): AsyncGenerator<string> {
  let prefix = '';
  let phase: 'emotion' | 'scene' | 'done' = 'emotion';

  for await (const chunk of chunks) {
    if (phase === 'done') {
      yield chunk;
      continue;
    }

    prefix += chunk;

    if (phase === 'emotion') {
      // 检查是否匹配情绪标签前缀
      const emotionMatch = prefix.match(/^\[emotion:(开心|悲伤|生气|悄悄话|夹子音)\]\s*\n?/);
      if (emotionMatch) {
        ref.emotion = emotionMatch[1];
        prefix = prefix.slice(emotionMatch[0].length);
        phase = 'scene';
        // 如果 emotion 后没有剩余内容，继续等待下一个 chunk
        if (!prefix) continue;
      } else if (prefix.length > 20 || (prefix.length > 0 && prefix[0] !== '[')) {
        // 不是情绪标签，直接输出
        phase = 'done';
        yield prefix;
        prefix = '';
        continue;
      } else {
        // 还在缓冲，等待更多内容
        continue;
      }
    }

    if (phase === 'scene') {
      // 检查是否匹配场景标签
      const sceneMatch = prefix.match(/^\[scene:(校园|咖啡厅|商城|图书馆|球场看台)\]\s*\n?/);
      if (sceneMatch) {
        ref.scene = sceneMatch[1];
        prefix = prefix.slice(sceneMatch[0].length);
        phase = 'done';
        if (prefix) yield prefix;
        prefix = '';
        continue;
      }
      // 如果 prefix 不再可能是场景标签（超过最长可能长度或不是 [ 开头）
      if (prefix.length > 20 || (prefix.length > 0 && prefix[0] !== '[')) {
        phase = 'done';
        yield prefix;
        prefix = '';
        continue;
      }
      // 还在缓冲，等待更多内容
    }
  }

  // 如果流结束时还在缓冲（极短回复），输出剩余
  if (phase !== 'done' && prefix) {
    yield prefix;
  }
}

/** 将角色背景 JSON 格式化为自然语言 */
function formatBackgroundForPrompt(backgroundJson: string): string {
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

/**
 * 构建注入了记忆的 system prompt（按角色切换）
 */
function buildSystemPromptWithMemory(characterId: string, sessionId: string, userMessage: string): { systemPrompt: string; voiceId: string; styleId: string } {
  const character = getCharacter(characterId) || getDefaultCharacter();
  const dbChar = getCharacterById(characterId);
  const voiceId = dbChar?.tts_voice || 'default_zh';
  const styleId = dbChar?.tts_style || '';
  const memories = retrieveRelevantMemories(characterId, sessionId, userMessage);
  const memoryBlock = formatMemoriesForPrompt(memories, character.name);
  if (memoryBlock) {
    console.log(`[Memory] 注入记忆块:\n${memoryBlock.slice(0, 200)}...`);
  }

  // 注入背景
  const backgroundDetails = formatBackgroundForPrompt(dbChar?.background || '{}');
  let backgroundBlock = '';
  if (backgroundDetails) {
    backgroundBlock = `\n\n【你的生活背景】\n${backgroundDetails}`;
  }

  // 注入场景指令（仅当角色配置了 scenes 时）
  let sceneInstruction = '';
  try {
    const scenes = JSON.parse(dbChar?.scenes || '[]');
    if (Array.isArray(scenes) && scenes.length > 0) {
      sceneInstruction = SCENE_INSTRUCTION;
    }
  } catch { /* ignore */ }

  // 注入经历
  const experiences = getRecentExperiences(characterId, 5);
  const mood = getLatestMood(characterId);
  let experienceBlock = '';
  if (experiences.length > 0) {
    const expLines = experiences.reverse().map(e => `- ${e.content}`).join('\n');
    experienceBlock = `\n\n【你最近的经历】\n${expLines}`;
    if (mood) {
      experienceBlock += `\n\n你当前的心情：${mood}`;
    }
  }

  return {
    systemPrompt: character.systemPrompt + EMOTION_INSTRUCTION + sceneInstruction + backgroundBlock + memoryBlock + experienceBlock,
    voiceId,
    styleId,
  };
}

export function setupWebSocket(server: Server): WebSocketServer {
  const wss = new WebSocketServer({ server, path: '/ws' });

  wss.on('connection', (ws: WebSocket) => {
    console.log('Client connected via WebSocket');
    let currentVoiceMimeType: string | null = null;
    let currentCharacterId = 'xiaoluo'; // 默认小洛
    let currentSessionId = 'default';

    // 消息队列：保证同一连接上的消息串行处理，防止并发流混在一起
    let messageQueue: Promise<void> = Promise.resolve();

    const sendFrame = (frame: ServerFrame) => {
      if (ws.readyState === WebSocket.OPEN) {
        ws.send(JSON.stringify(frame));
      }
    };

    ws.on('message', (raw: Buffer, isBinary: boolean) => {
      // 将消息处理排入队列，串行执行
      messageQueue = messageQueue.then(() => handleMessage(raw, isBinary)).catch(err => {
        const msg = err instanceof Error ? err.message : 'Unknown error';
        console.error('WS message error:', msg);
        sendFrame({ type: 'error', message: msg });
      });
    });

    async function handleMessage(raw: Buffer, isBinary: boolean) {
        // 二进制帧 = 音频数据（语音输入）
        if (isBinary) {
          const mimeType = currentVoiceMimeType || 'audio/webm';
          sendFrame({ type: 'status', code: 'thinking', characterId: currentCharacterId });
          try {
            const text = await transcribeSpeech(raw, mimeType);
            console.log('STT result:', text);
            // 先把转写结果发给前端显示（作为用户消息气泡）
            sendFrame({ type: 'user-text', content: text, characterId: currentCharacterId });
            // 将识别出的文字当作用户消息处理
            const sessionId = currentSessionId;

            // P3: 存储用户消息到记忆（按角色隔离）
            saveMemory(sessionId, 'user', text, { characterId: currentCharacterId });

            addUserMessage(sessionId, text);
            const history = getSessionMessages(sessionId);

            // P4: 检索相关记忆，按角色注入 system prompt
            const { systemPrompt: systemPromptWithMemory, voiceId, styleId } = buildSystemPromptWithMemory(currentCharacterId, sessionId, text);

            let fullContent = '';
            const emotionRef = { emotion: '', scene: '' };
            chunkCounter++;

            for await (const chunk of stripEmotionPrefix(streamChat(systemPromptWithMemory, history), emotionRef)) {
              fullContent += chunk;
              sendFrame({
                type: 'text',
                content: chunk,
                done: false,
                chunkId: chunkCounter,
                characterId: currentCharacterId,
              });
            }

            const ttsText = fullContent;
            const effectiveStyle = emotionRef.emotion || styleId;
            const effectiveScene = emotionRef.scene ? SCENE_MAP[emotionRef.scene] || '' : '';

            // P3: 存储助手回复到记忆（按角色隔离，存储清理后的文本）
            if (ttsText) saveMemory(sessionId, 'assistant', ttsText, { characterId: currentCharacterId });
            addAssistantMessage(sessionId, ttsText);
            sendFrame({
              type: 'text',
              content: '',
              done: true,
              chunkId: chunkCounter,
              characterId: currentCharacterId,
              scene: effectiveScene || undefined,
            });


            // TTS
            if (ttsText.trim()) {
              sendFrame({ type: 'status', code: 'speaking', characterId: currentCharacterId });
              try {
                const audioBuffer = await synthesizeSpeech({ text: ttsText, voice: voiceId, style: effectiveStyle });
                sendFrame({
                  type: 'audio',
                  data: audioBuffer.toString('base64'),
                  format: TTSResult.getFormat(voiceId),
                  characterId: currentCharacterId,
                });
              } catch (ttsErr) {
                console.error('TTS error:', ttsErr instanceof Error ? ttsErr.message : ttsErr);
              }
            }

            sendFrame({ type: 'status', code: 'listening', characterId: currentCharacterId });
          } catch (sttErr) {
            console.error('STT error:', sttErr instanceof Error ? sttErr.message : sttErr);
            sendFrame({ type: 'error', message: `语音识别失败: ${sttErr instanceof Error ? sttErr.message : '未知错误'}` });
            sendFrame({ type: 'status', code: 'listening', characterId: currentCharacterId });
          }
          currentVoiceMimeType = null;
          return;
        }

        const frame: ClientFrame = JSON.parse(raw.toString());

        if (frame.type === 'voice-start') {
          // 记录即将发送的音频的 MIME 类型和当前角色
          currentVoiceMimeType = frame.mimeType || 'audio/webm';
          if (frame.characterId) currentCharacterId = frame.characterId;
          if (frame.sessionId) currentSessionId = frame.sessionId;
          return;
        }

        if (frame.type === 'interrupt') {
          sendFrame({ type: 'status', code: 'listening', characterId: '' });
          return;
        }

        if (frame.type === 'scene-change' && frame.scene) {
          // 用户手动切换场景，直接通知前端
          sendFrame({ type: 'text', content: '', done: true, chunkId: 0, characterId: currentCharacterId, scene: frame.scene });
          return;
        }

        if (frame.type === 'chat' && frame.message) {
          const sessionId = frame.sessionId || 'default';
          const characterId = frame.characterId || 'xiaoluo';

          sendFrame({ type: 'status', code: 'thinking', characterId });

          // P3: 存储用户消息到记忆（按角色隔离）
          saveMemory(sessionId, 'user', frame.message, { characterId });

          addUserMessage(sessionId, frame.message);
          const history = getSessionMessages(sessionId);

          // P4: 检索相关记忆，按角色注入 system prompt
          const { systemPrompt: systemPromptWithMemory, voiceId: chatVoiceId, styleId: chatStyleId } = buildSystemPromptWithMemory(characterId, sessionId, frame.message);

          let fullContent = '';
          const emotionRef = { emotion: '', scene: '' };
          chunkCounter++;

          for await (const chunk of stripEmotionPrefix(streamChat(systemPromptWithMemory, history), emotionRef)) {
            fullContent += chunk;
            sendFrame({
              type: 'text',
              content: chunk,
              done: false,
              chunkId: chunkCounter,
              characterId,
            });
          }

          const ttsText = fullContent;
          const effectiveStyle = emotionRef.emotion || chatStyleId;
          const effectiveScene = emotionRef.scene ? SCENE_MAP[emotionRef.scene] || '' : '';

          // P3: 存储助手回复到记忆（按角色隔离，存储清理后的文本）
          if (ttsText) saveMemory(sessionId, 'assistant', ttsText, { characterId });
          addAssistantMessage(sessionId, ttsText);
          sendFrame({
            type: 'text',
            content: '',
            done: true,
            chunkId: chunkCounter,
            characterId,
            scene: effectiveScene || undefined,
          });

          // TTS: 生成语音并发送
          if (ttsText.trim()) {
            sendFrame({ type: 'status', code: 'speaking', characterId });
            try {
              const audioBuffer = await synthesizeSpeech({ text: ttsText, voice: chatVoiceId, style: effectiveStyle });
              sendFrame({
                type: 'audio',
                data: audioBuffer.toString('base64'),
                format: TTSResult.getFormat(chatVoiceId),
                characterId,
              });
            } catch (ttsErr) {
              console.error('TTS error:', ttsErr instanceof Error ? ttsErr.message : ttsErr);
            }
          }

          sendFrame({ type: 'status', code: 'listening', characterId });
        }
    }

    ws.on('close', () => {
      console.log('Client disconnected');
    });

    ws.on('error', (err) => {
      console.error('WS error:', err.message);
    });

    // 发送初始状态
    sendFrame({ type: 'status', code: 'listening', characterId: '' });
  });

  return wss;
}
