import { useState, useRef, useCallback, useEffect } from 'react';
import type { WebSocketClient } from '../../api/ws';

interface VoiceInputProps {
  wsClient: WebSocketClient | null;
  characterId: string;
  sessionId: string;
  onError?: (error: string) => void;
  disabled?: boolean;
  callMode?: boolean;
  onAudioEnded?: (cb: (() => void) | null) => void;
}

export function VoiceInput({ wsClient, characterId, sessionId, onError, disabled, callMode, onAudioEnded }: VoiceInputProps) {
  const [isListening, setIsListening] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const wsRef = useRef(wsClient);
  const onErrorRef = useRef(onError);
  const startRecordingRef = useRef<() => void>(() => {});
  useEffect(() => { wsRef.current = wsClient; }, [wsClient]);
  useEffect(() => { onErrorRef.current = onError; }, [onError]);

  // 通话模式：注册音频播放结束回调，自动开始录音
  useEffect(() => {
    if (!onAudioEnded) return;
    if (callMode) {
      onAudioEnded(() => {
        // 延迟一小段时间，避免音频切换时的杂音
        setTimeout(() => startRecordingRef.current(), 200);
      });
    } else {
      onAudioEnded(null);
    }
    return () => onAudioEnded(null);
  }, [callMode, onAudioEnded]);

  // 通话模式开启时自动开始第一次录音
  useEffect(() => {
    if (callMode && !isListening) {
      startRecordingRef.current();
    }
    if (!callMode && isListening) {
      stopRecording();
    }
  }, [callMode]); // eslint-disable-line react-hooks/exhaustive-deps

  const stopRecording = useCallback(() => {
    if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
      mediaRecorderRef.current.stop();
    }
    if (streamRef.current) {
      streamRef.current.getTracks().forEach(track => track.stop());
      streamRef.current = null;
    }
    setIsListening(false);
  }, []);

  const startRecording = useCallback(async () => {
    if (!wsRef.current) {
      setError('未连接到服务器');
      onErrorRef.current?.('未连接到服务器');
      return;
    }

    setError(null);

    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: {
          sampleRate: 16000,
          channelCount: 1,
          echoCancellation: true,
          noiseSuppression: true,
        },
      });
      streamRef.current = stream;

      // 选择浏览器支持的 MIME 类型
      const mimeType = MediaRecorder.isTypeSupported('audio/webm;codecs=opus')
        ? 'audio/webm;codecs=opus'
        : MediaRecorder.isTypeSupported('audio/webm')
          ? 'audio/webm'
          : 'audio/mp4';

      const mediaRecorder = new MediaRecorder(stream, { mimeType });
      mediaRecorderRef.current = mediaRecorder;

      const chunks: BlobPart[] = [];

      mediaRecorder.ondataavailable = (event) => {
        if (event.data.size > 0) {
          chunks.push(event.data);
        }
      };

      mediaRecorder.onstop = () => {
        setIsListening(false);
        if (chunks.length === 0) {
          setError('未录到音频');
          return;
        }

        const blob = new Blob(chunks, { type: mimeType });
        console.log(`[VoiceInput] Recorded ${blob.size} bytes, mime: ${mimeType}`);

        // 先发送 MIME 类型信息
        if (wsRef.current) {
          wsRef.current.send({ type: 'voice-start', mimeType, characterId, sessionId });
        }

        // 再发送二进制音频帧到后端
        blob.arrayBuffer().then(buffer => {
          if (wsRef.current) {
            wsRef.current.sendBinary(buffer);
            console.log('[VoiceInput] Audio sent to backend, waiting for transcription...');
          } else {
            setError('连接已断开');
          }
        });
      };

      mediaRecorder.onerror = (event) => {
        console.error('[VoiceInput] MediaRecorder error:', event);
        setError('录音出错');
        setIsListening(false);
      };

      mediaRecorder.start();
      setIsListening(true);
      console.log('[VoiceInput] Recording started, mime:', mimeType);
    } catch (err) {
      console.error('[VoiceInput] getUserMedia error:', err);
      const msg = err instanceof DOMException && err.name === 'NotAllowedError'
        ? '麦克风权限被拒绝，请在浏览器设置中允许'
        : '无法访问麦克风';
      setError(msg);
      onErrorRef.current?.(msg);
    }
  }, []);

  startRecordingRef.current = startRecording;

  const handleClick = () => {
    if (isListening) {
      stopRecording();
    } else {
      startRecording();
    }
  };

  // 组件卸载时清理
  useEffect(() => {
    return () => {
      stopRecording();
    };
  }, [stopRecording]);

  return (
    <>
      <button
        className={`voice-btn ${isListening ? 'voice-btn-active' : ''}`}
        onClick={handleClick}
        disabled={disabled}
        title={isListening ? '停止录音' : '按住说话'}
      >
        {isListening ? (
          <svg viewBox="0 0 24 24" width="20" height="20" fill="currentColor">
            <rect x="6" y="6" width="12" height="12" rx="2" />
          </svg>
        ) : (
          <svg viewBox="0 0 24 24" width="20" height="20" fill="currentColor">
            <path d="M12 14c1.66 0 3-1.34 3-3V5c0-1.66-1.34-3-3-3S9 3.34 9 5v6c0 1.66 1.34 3 3 3z" />
            <path d="M17 11c0 2.76-2.24 5-5 5s-5-2.24-5-5H5c0 3.53 2.61 6.43 6 6.92V21h2v-3.08c3.39-.49 6-3.39 6-6.92h-2z" />
          </svg>
        )}
      </button>
      {error && (
        <div className="voice-error">{error}</div>
      )}
    </>
  );
}
