/**
 * Edge TTS 服务 — 微软免费语音合成，提供男声/女声等多种音色
 *
 * 使用 edge-tts-universal 包，调用微软 Edge 在线 TTS 服务
 * 输出格式: mp3
 */

import { EdgeTTS } from 'edge-tts-universal';

/** Edge TTS 音色选项 */
export interface EdgeVoiceOption {
  id: string;       // 带 edge- 前缀的标识，如 edge-yunxi
  edgeId: string;   // Edge TTS 实际 voice ID，如 zh-CN-YunxiNeural
  name: string;
  desc: string;
}

export const EDGE_VOICES: EdgeVoiceOption[] = [
  { id: 'edge-yunxi',   edgeId: 'zh-CN-YunxiNeural',   name: '云希（男声·活泼）',   desc: '年轻男声，语调活泼' },
  { id: 'edge-yunjian', edgeId: 'zh-CN-YunjianNeural',  name: '云健（男声·成熟）',   desc: '成熟男声，沉稳有力' },
  { id: 'edge-yunyang', edgeId: 'zh-CN-YunyangNeural',  name: '云扬（男声·播报）',   desc: '男声新闻播报风格' },
  { id: 'edge-yunfeng', edgeId: 'zh-CN-YunfengNeural',  name: '云枫（男声·故事）',   desc: '男声，适合讲故事' },
  { id: 'edge-xiaoyi',  edgeId: 'zh-CN-XiaoyiNeural',   name: '晓伊（女声·温柔）',   desc: '温柔女声，亲切自然' },
  { id: 'edge-xiaoxuan',edgeId: 'zh-CN-XiaoxuanNeural', name: '晓萱（女声·自然）',   desc: '自然女声，日常对话' },
];

/** edgeId → edge-tts voice name 映射 */
const EDGE_ID_MAP: Record<string, string> = {};
for (const v of EDGE_VOICES) {
  EDGE_ID_MAP[v.id] = v.edgeId;
}

/**
 * 使用 Edge TTS 合成语音，返回 mp3 Buffer
 */
export async function synthesizeEdgeSpeech(
  voiceId: string,  // 带 edge- 前缀的 ID，如 edge-yunxi
  text: string
): Promise<Buffer> {
  const edgeVoiceId = EDGE_ID_MAP[voiceId];
  if (!edgeVoiceId) {
    throw new Error(`Unknown Edge TTS voice ID: ${voiceId}`);
  }

  // 截断过长文本
  const input = text.length > 4000 ? text.slice(0, 4000) + '...' : text;

  console.log(`[EdgeTTS] voice=${voiceId} (${edgeVoiceId}), text=${input.slice(0, 50)}...`);

  const tts = new EdgeTTS(input, edgeVoiceId);
  const result = await tts.synthesize();

  // result.audio 是 Blob，需要转 ArrayBuffer 再转 Buffer
  const arrayBuffer = await result.audio.arrayBuffer();
  const buffer = Buffer.from(arrayBuffer);

  console.log(`[EdgeTTS] Generated ${buffer.length} bytes of mp3 audio`);
  return buffer;
}
