import {
  createContext,
  useContext,
  useReducer,
  useEffect,
  useRef,
  useCallback,
  type ReactNode,
} from 'react';
import { WebSocketClient } from '../api/ws';
import type {
  Message,
  ConnectionStatus,
  ServerFrame,
} from '../api/types';

interface ChatState {
  messages: Message[];
  connectionStatus: ConnectionStatus;
  isStreaming: boolean;
  isPlaying: boolean;
  characterId: string;
}

type ChatAction =
  | { type: 'ADD_USER_MESSAGE'; content: string }
  | { type: 'APPEND_ASSISTANT_CHUNK'; content: string }
  | { type: 'FINISH_ASSISTANT_MESSAGE' }
  | { type: 'SET_CONNECTION_STATUS'; status: ConnectionStatus }
  | { type: 'SET_STREAMING'; streaming: boolean }
  | { type: 'SET_PLAYING'; playing: boolean }
  | { type: 'SWITCH_CHARACTER'; characterId: string; savedMessages: Message[] };

function chatReducer(state: ChatState, action: ChatAction): ChatState {
  switch (action.type) {
    case 'ADD_USER_MESSAGE':
      return {
        ...state,
        messages: [
          ...state.messages,
          {
            id: `user-${Date.now()}`,
            role: 'user',
            content: action.content,
            timestamp: Date.now(),
          },
        ],
      };

    case 'APPEND_ASSISTANT_CHUNK': {
      const msgs = [...state.messages];
      const last = msgs[msgs.length - 1];
      if (last && last.role === 'assistant' && !last.content.endsWith('\x00')) {
        msgs[msgs.length - 1] = {
          ...last,
          content: last.content + action.content,
        };
      } else {
        msgs.push({
          id: `asst-${Date.now()}`,
          role: 'assistant',
          content: action.content,
          timestamp: Date.now(),
        });
      }
      return { ...state, messages: msgs };
    }

    case 'FINISH_ASSISTANT_MESSAGE':
      return { ...state };

    case 'SET_CONNECTION_STATUS':
      return { ...state, connectionStatus: action.status };

    case 'SET_STREAMING':
      return { ...state, isStreaming: action.streaming };

    case 'SET_PLAYING':
      return { ...state, isPlaying: action.playing };

    case 'SWITCH_CHARACTER':
      return {
        ...state,
        characterId: action.characterId,
        messages: action.savedMessages,
        isStreaming: false,
        isPlaying: false,
      };

    default:
      return state;
  }
}

const initialState: ChatState = {
  messages: [],
  connectionStatus: 'disconnected',
  isStreaming: false,
  isPlaying: false,
  characterId: 'xiaoluo',
};

const ChatContext = createContext<{
  state: ChatState;
  sendMessage: (content: string) => void;
  switchCharacter: (id: string) => void;
  stopAudio: () => void;
  wsClient: WebSocketClient | null;
} | null>(null);

// 打字效果配置
const FLUSH_INTERVAL_MS = 50; // 定时器间隔，越短越平滑

export function ChatProvider({ children }: { children: ReactNode }) {
  const [state, dispatch] = useReducer(chatReducer, initialState);
  const wsRef = useRef<WebSocketClient | null>(null);
  const sessionIdRef = useRef(`session-${Date.now()}`);
  const characterIdRef = useRef('xiaoluo');

  // 按角色隔离的聊天历史
  const historyRef = useRef<Map<string, Message[]>>(new Map());

  // 竞态缓冲：切角色后，原角色的响应帧到达时暂存于此
  // key = characterId, value = 完整文本（跳过打字效果直接显示）
  const pendingTextRef = useRef<Map<string, string>>(new Map());

  // 逐字打字效果
  const charQueueRef = useRef<string[]>([]);
  const flushTimerRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const streamDoneRef = useRef(false);

  // 音频播放
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const blobUrlRef = useRef<string | null>(null);
  const stopAudioRef = useRef<() => void>(() => {});
  // 音频时长，用于同步打字速度
  const audioDurationRef = useRef<number>(0);
  // 音频开始播放时队列中的字符总数（用于计算同步）
  const totalCharsAtPlayStartRef = useRef<number>(0);

  const startFlush = useCallback(() => {
    if (flushTimerRef.current) return;
    flushTimerRef.current = setInterval(() => {
      const queue = charQueueRef.current;

      if (queue.length === 0) {
        if (streamDoneRef.current) {
          clearInterval(flushTimerRef.current!);
          flushTimerRef.current = null;
          streamDoneRef.current = false;
          dispatch({ type: 'FINISH_ASSISTANT_MESSAGE' });
          dispatch({ type: 'SET_STREAMING', streaming: false });
        }
        return;
      }

      let count = 1;

      // 音频同步：根据音频剩余时长匀速分配剩余字符
      if (audioDurationRef.current > 0 && audioRef.current && !audioRef.current.paused) {
        const remaining = audioDurationRef.current - audioRef.current.currentTime;
        if (remaining > 0.1) {
          const remainingMs = remaining * 1000;
          const ticksLeft = remainingMs / FLUSH_INTERVAL_MS;
          count = Math.max(1, Math.ceil(queue.length / ticksLeft));
        } else {
          // 音频快结束了，加速显示剩余文字
          count = queue.length;
        }
      }

      const chars = queue.splice(0, Math.min(count, queue.length)).join('');
      dispatch({ type: 'APPEND_ASSISTANT_CHUNK', content: chars });
    }, FLUSH_INTERVAL_MS);
  }, []);

  const stopFlush = useCallback(() => {
    if (flushTimerRef.current) {
      clearInterval(flushTimerRef.current);
      flushTimerRef.current = null;
    }
    const remaining = charQueueRef.current.splice(0);
    if (remaining.length > 0) {
      dispatch({ type: 'APPEND_ASSISTANT_CHUNK', content: remaining.join('') });
    }
    charQueueRef.current = [];
    streamDoneRef.current = false;
  }, []);

  const finishStreaming = useCallback(() => {
    if (flushTimerRef.current) {
      clearInterval(flushTimerRef.current);
      flushTimerRef.current = null;
    }
    const remaining = charQueueRef.current.splice(0);
    if (remaining.length > 0) {
      dispatch({ type: 'APPEND_ASSISTANT_CHUNK', content: remaining.join('') });
    }
    charQueueRef.current = [];
    streamDoneRef.current = false;
    audioDurationRef.current = 0;
    totalCharsAtPlayStartRef.current = 0;
    dispatch({ type: 'FINISH_ASSISTANT_MESSAGE' });
    dispatch({ type: 'SET_STREAMING', streaming: false });
    dispatch({ type: 'SET_PLAYING', playing: false });
  }, []);

  useEffect(() => {
    const client = new WebSocketClient(
      (frame: ServerFrame) => {
        // 获取帧的角色ID，空字符串视为广播帧（interrupt/初始状态等）
        const frameCharId = (frame as any).characterId || '';
        const isCurrentChar = frameCharId === characterIdRef.current;

        if (frame.type === 'user-text') {
          if (!isCurrentChar && frameCharId) {
            // 语音STT结果属于别的角色，缓冲
            return;
          }
          console.log('[ChatStore] Received user-text:', JSON.stringify(frame.content));
          dispatch({ type: 'ADD_USER_MESSAGE', content: frame.content });
          dispatch({ type: 'SET_STREAMING', streaming: true });
        } else if (frame.type === 'text') {
          if (!isCurrentChar && frameCharId) {
            // 文本块属于别的角色，缓冲完整文本
            if (frame.content) {
              const pending = pendingTextRef.current.get(frameCharId) || '';
              pendingTextRef.current.set(frameCharId, pending + frame.content);
            }
            return;
          }
          if (frame.content) {
            // 只入队列，不启动打字（等音频播放时再启动）
            charQueueRef.current.push(...frame.content.split(''));
          }
          if (frame.done) {
            streamDoneRef.current = true;
            // 如果队列有内容但定时器还没启动（无音频场景），立即启动
            if (charQueueRef.current.length > 0 && !flushTimerRef.current) {
              startFlush();
            }
          }
        } else if (frame.type === 'status') {
          if (!isCurrentChar && frameCharId) {
            // 别的角色的状态变化，忽略
            return;
          }
          if (frame.code === 'thinking') {
            dispatch({ type: 'SET_STREAMING', streaming: true });
          } else if (frame.code === 'listening') {
            finishStreaming();
          }
        } else if (frame.type === 'audio') {
          if (!isCurrentChar && frameCharId) {
            // 别的角色的音频，丢弃
            return;
          }
          if (!audioRef.current) {
            audioRef.current = new Audio();
            audioRef.current.addEventListener('ended', () => {
              finishStreaming();
            });
            audioRef.current.addEventListener('loadedmetadata', () => {
              if (audioRef.current && audioRef.current.duration && isFinite(audioRef.current.duration)) {
                audioDurationRef.current = audioRef.current.duration;
                // 记录音频开始时队列里的字符总数
                totalCharsAtPlayStartRef.current = charQueueRef.current.length;
              }
            });
            audioRef.current.addEventListener('error', () => {
              audioDurationRef.current = 0;
              // 音频出错，直接匀速打出所有文字
              startFlush();
              dispatch({ type: 'SET_PLAYING', playing: false });
            });
          }

          // 解码并播放音频
          if (blobUrlRef.current) {
            URL.revokeObjectURL(blobUrlRef.current);
          }
          const byteChars = atob(frame.data);
          const byteNumbers = new Array(byteChars.length);
          for (let i = 0; i < byteChars.length; i++) {
            byteNumbers[i] = byteChars.charCodeAt(i);
          }
          const byteArray = new Uint8Array(byteNumbers);
          const blob = new Blob([byteArray], { type: frame.format === 'mp3' ? 'audio/mp3' : 'audio/wav' });
          const url = URL.createObjectURL(blob);
          blobUrlRef.current = url;
          audioRef.current.src = url;

          // 音频播放成功后启动打字
          audioRef.current.play().then(() => {
            dispatch({ type: 'SET_PLAYING', playing: true });
            startFlush();
          }).catch((e) => {
            console.error('Audio play error:', e);
            startFlush();
            dispatch({ type: 'SET_PLAYING', playing: false });
          });
        } else if (frame.type === 'error') {
          console.error('Server error:', frame.message);
          stopFlush();
          dispatch({ type: 'SET_STREAMING', streaming: false });
        }
      },
      (status: ConnectionStatus) => {
        dispatch({ type: 'SET_CONNECTION_STATUS', status });
      },
    );

    client.connect();
    wsRef.current = client;

    return () => {
      stopFlush();
      stopAudioRef.current();
      if (blobUrlRef.current) {
        URL.revokeObjectURL(blobUrlRef.current);
      }
      client.disconnect();
    };
  }, [startFlush, stopFlush, finishStreaming]);

  const sendMessage = useCallback((content: string) => {
    if (!content.trim()) return;
    dispatch({ type: 'ADD_USER_MESSAGE', content });
    dispatch({ type: 'SET_STREAMING', streaming: true });
    wsRef.current?.send({
      type: 'chat',
      message: content.trim(),
      sessionId: sessionIdRef.current,
      characterId: characterIdRef.current,
    });
  }, []);

  const switchCharacter = useCallback((id: string) => {
    // 保存当前角色的历史
    historyRef.current.set(characterIdRef.current, state.messages);

    // 加载目标角色的历史，没有则为空
    const saved = historyRef.current.get(id) || [];

    // 刷出目标角色的缓冲消息（切角色前有未完成的响应）
    const pending = pendingTextRef.current.get(id);
    if (pending) {
      saved.push({
        id: `asst-pending-${Date.now()}`,
        role: 'assistant',
        content: pending,
        timestamp: Date.now(),
      });
      pendingTextRef.current.delete(id);
    }

    dispatch({ type: 'SWITCH_CHARACTER', characterId: id, savedMessages: saved });
    characterIdRef.current = id;
    sessionIdRef.current = `session-${Date.now()}`;
    // 停止当前音频
    if (audioRef.current) {
      audioRef.current.pause();
      audioRef.current.currentTime = 0;
    }
    audioDurationRef.current = 0;
    charQueueRef.current = [];
    if (flushTimerRef.current) {
      clearInterval(flushTimerRef.current);
      flushTimerRef.current = null;
    }
  }, [state.messages]);

  const stopAudio = useCallback(() => {
    if (audioRef.current) {
      audioRef.current.pause();
      audioRef.current.currentTime = 0;
    }
    audioDurationRef.current = 0;
    dispatch({ type: 'SET_PLAYING', playing: false });
  }, []);

  stopAudioRef.current = stopAudio;

    return (
    <ChatContext.Provider value={{ state, sendMessage, switchCharacter, stopAudio, wsClient: wsRef.current }}>
      {children}
    </ChatContext.Provider>
  );
}

export function useChat() {
  const ctx = useContext(ChatContext);
  if (!ctx) throw new Error('useChat must be used within ChatProvider');
  return ctx;
}
