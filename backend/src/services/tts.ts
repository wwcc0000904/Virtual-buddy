import { synthesizeEdgeSpeech } from './edgeTts.js';

const MIMO_API_BASE = 'https://api.xiaomimimo.com/v1';

interface TTSOptions {
  text: string;
  voice?: string;   // MiMo voice ID 或 Edge TTS ID (edge-xxx)
  style?: string;   // MiMo style tag, e.g. '夹子音', '悄悄话'（仅 MiMo 生效）
}

interface TTSResponse {
  choices: Array<{
    message: {
      audio?: {
        data: string; // base64 encoded WAV
      };
    };
  }>;
}

/** Edge TTS voice ID 前缀 */
const EDGE_VOICE_PREFIX = 'edge-';

/** 是否为 Edge TTS 音色 */
function isEdgeVoice(voiceId: string): boolean {
  return voiceId.startsWith(EDGE_VOICE_PREFIX);
}

export const TTSResult = {
  /** 根据 voice ID 判断输出音频格式 */
  getFormat(voiceId: string): 'wav' | 'mp3' {
    return voiceId.startsWith('edge-') ? 'mp3' : 'wav';
  },
};

export async function synthesizeSpeech(options: TTSOptions): Promise<Buffer> {
  const { text, voice = 'default_zh', style } = options;

  // Edge TTS 路由
  if (isEdgeVoice(voice)) {
    // Edge TTS 不支持 MiMo 的 style 标签，忽略 style
    return synthesizeEdgeSpeech(voice, text);
  }

  // MiMo TTS 路由
  return synthesizeMiMo(text, voice, style);
}

async function synthesizeMiMo(text: string, voice: string, style?: string): Promise<Buffer> {
  // 截断过长文本
  let input = text.length > 4000 ? text.slice(0, 4000) + '...' : text;

  // 如果有风格标签，在文本前插入 <style> 标签
  if (style && style.trim()) {
    input = `<style>${style.trim()}</style>${input}`;
  }

  console.log(`[MiMo TTS] voice=${voice}, style=${style || 'none'}, text=${input.slice(0, 50)}...`);

  const response = await fetch(`${MIMO_API_BASE}/chat/completions`, {
    method: 'POST',
    headers: {
      'Authorization': `Bearer ${process.env.MIMO_API_KEY}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      model: 'mimo-v2-tts',
      messages: [
        { role: 'user', content: '请用语音回复' },
        { role: 'assistant', content: input },
      ],
      audio: {
        format: 'wav',
        voice,
      },
    }),
  });

  if (!response.ok) {
    const errorBody = await response.text();
    throw new Error(`TTS API error ${response.status}: ${errorBody}`);
  }

  const json: TTSResponse = await response.json();
  const audioData = json.choices?.[0]?.message?.audio?.data;

  if (!audioData) {
    throw new Error('TTS API returned no audio data');
  }

  return Buffer.from(audioData, 'base64');
}
