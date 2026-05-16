import OpenAI from 'openai';

const SILICONFLOW_MODEL = 'FunAudioLLM/SenseVoiceSmall';

let openaiClient: OpenAI | null = null;

function getClient(): OpenAI {
  if (!openaiClient) {
    const apiKey = process.env.SILICONFLOW_API_KEY;
    if (!apiKey) {
      throw new Error('SILICONFLOW_API_KEY is not configured');
    }
    openaiClient = new OpenAI({
      apiKey,
      baseURL: 'https://api.siliconflow.cn/v1',
    });
  }
  return openaiClient;
}

export async function transcribeSpeech(
  audioBuffer: Buffer,
  mimeType: string = 'audio/webm'
): Promise<string> {
  const client = getClient();

  const ext = mimeType.includes('wav') ? 'wav'
    : mimeType.includes('mp4') ? 'mp4'
    : mimeType.includes('ogg') ? 'ogg'
    : 'webm';

  const response = await client.audio.transcriptions.create({
    model: SILICONFLOW_MODEL,
    file: new File([audioBuffer], `recording.${ext}`, { type: mimeType }),
  });

  // OpenAI SDK 返回的是 { text: string }
  const text = (response as unknown as { text: string }).text;

  if (!text?.trim()) {
    throw new Error('STT API returned empty text');
  }

  return text.trim();
}
