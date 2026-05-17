// WebSocket 帧类型定义

export interface ChatFrame {
  type: 'chat';
  message: string;
  sessionId: string;
  characterId?: string;
}

export interface InterruptFrame {
  type: 'interrupt';
}

export interface VoiceStartFrame {
  type: 'voice-start';
  mimeType: string;
  characterId: string;
  sessionId: string;
}

export type ClientFrame = ChatFrame | InterruptFrame | VoiceStartFrame;

export interface TextFrame {
  type: 'text';
  content: string;
  done: boolean;
  chunkId: number;
  characterId: string;
}

export interface UserTextFrame {
  type: 'user-text';
  content: string;
  characterId: string;
}

export interface StatusFrame {
  type: 'status';
  code: 'thinking' | 'speaking' | 'listening';
  characterId: string;
}

export interface ErrorFrame {
  type: 'error';
  message: string;
}

export interface AudioFrame {
  type: 'audio';
  data: string;  // base64 编码的音频
  format: 'wav' | 'mp3';
  characterId: string;
}

export type ServerFrame = TextFrame | UserTextFrame | StatusFrame | ErrorFrame | AudioFrame;

export interface Message {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  timestamp: number;
}

export type ConnectionStatus = 'connecting' | 'connected' | 'disconnected';
