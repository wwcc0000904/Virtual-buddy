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
import { getCharacterById } from '../services/characterDb.js';

interface ClientFrame {
  type: string;
  message?: string;
  sessionId?: string;
  characterId?: string;
  mimeType?: string;
}

interface ServerTextFrame {
  type: 'text';
  content: string;
  done: boolean;
  chunkId: number;
  characterId: string;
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

/**
 * 构建注入了记忆的 system prompt（按角色切换）
 */
function buildSystemPromptWithMemory(characterId: string, sessionId: string, userMessage: string): { systemPrompt: string; voiceId: string; styleId: string } {
  const character = getCharacter(characterId) || getDefaultCharacter();
  const dbChar = getCharacterById(characterId);
  const voiceId = dbChar?.tts_voice || 'default_zh';
  const styleId = dbChar?.tts_style || '';
  const memories = retrieveRelevantMemories(characterId, sessionId, userMessage);
  const memoryBlock = formatMemoriesForPrompt(memories);
  if (memoryBlock) {
    console.log(`[Memory] 注入记忆块:\n${memoryBlock.slice(0, 200)}...`);
  }
  return {
    systemPrompt: character.systemPrompt + memoryBlock,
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

    const sendFrame = (frame: ServerFrame) => {
      if (ws.readyState === WebSocket.OPEN) {
        ws.send(JSON.stringify(frame));
      }
    };

    ws.on('message', async (raw: Buffer, isBinary: boolean) => {
      try {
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
            const sessionId = `voice-${currentCharacterId}`;

            // P3: 存储用户消息到记忆（按角色隔离）
            saveMemory(sessionId, 'user', text, { characterId: currentCharacterId });

            addUserMessage(sessionId, text);
            const history = getSessionMessages(sessionId);

            // P4: 检索相关记忆，按角色注入 system prompt
            const { systemPrompt: systemPromptWithMemory, voiceId, styleId } = buildSystemPromptWithMemory(currentCharacterId, sessionId, text);

            let fullContent = '';
            chunkCounter++;

            for await (const chunk of streamChat(systemPromptWithMemory, history)) {
              fullContent += chunk;
              sendFrame({
                type: 'text',
                content: chunk,
                done: false,
                chunkId: chunkCounter,
                characterId: currentCharacterId,
              });
            }

            // P3: 存储助手回复到记忆（按角色隔离）
            if (fullContent) saveMemory(sessionId, 'assistant', fullContent, { characterId: currentCharacterId });
            addAssistantMessage(sessionId, fullContent);
            sendFrame({
              type: 'text',
              content: '',
              done: true,
              chunkId: chunkCounter,
              characterId: currentCharacterId,
            });

            // TTS
            if (fullContent.trim()) {
              sendFrame({ type: 'status', code: 'speaking', characterId: currentCharacterId });
              try {
                const audioBuffer = await synthesizeSpeech({ text: fullContent, voice: voiceId, style: styleId });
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
          return;
        }

        if (frame.type === 'interrupt') {
          sendFrame({ type: 'status', code: 'listening', characterId: '' });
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
          chunkCounter++;

          for await (const chunk of streamChat(systemPromptWithMemory, history)) {
            fullContent += chunk;
            sendFrame({
              type: 'text',
              content: chunk,
              done: false,
              chunkId: chunkCounter,
              characterId,
            });
          }

          // P3: 存储助手回复到记忆（按角色隔离）
          if (fullContent) saveMemory(sessionId, 'assistant', fullContent, { characterId });
          addAssistantMessage(sessionId, fullContent);
          sendFrame({
            type: 'text',
            content: '',
            done: true,
            chunkId: chunkCounter,
            characterId,
          });

          // TTS: 生成语音并发送
          if (fullContent.trim()) {
            sendFrame({ type: 'status', code: 'speaking', characterId });
            try {
              const audioBuffer = await synthesizeSpeech({ text: fullContent, voice: chatVoiceId, style: chatStyleId });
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
      } catch (err) {
        const msg = err instanceof Error ? err.message : 'Unknown error';
        console.error('WS message error:', msg);
        sendFrame({ type: 'error', message: msg });
      }
    });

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
