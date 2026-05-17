import { useState, useRef, useMemo, type KeyboardEvent, type ChangeEvent } from 'react';
import { useChat } from '../../store/chatStore';
import { VoiceInput } from '../VoiceInput/VoiceInput';
import { SceneSelector } from './SceneSelector';
import type { CharacterInfo } from '../CharacterSelect/CharacterSelect';
import './ChatInput.css';

interface Props {
  characters: CharacterInfo[];
  currentScene: string;
}

export function ChatInput({ characters, currentScene }: Props) {
  const [text, setText] = useState('');
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const { state, sendMessage, stopAudio, setCallMode, onAudioEnded, wsClient } = useChat();

  // textarea 自动增高
  const adjustHeight = () => {
    const el = textareaRef.current;
    if (!el) return;
    el.style.height = 'auto';
    el.style.height = Math.min(el.scrollHeight, 120) + 'px';
  };

  const handleChange = (e: ChangeEvent<HTMLTextAreaElement>) => {
    setText(e.target.value);
    adjustHeight();
  };

  const handleSend = () => {
    if (!text.trim() || state.isStreaming) return;
    stopAudio();
    sendMessage(text);
    setText('');
    // 重置高度
    if (textareaRef.current) {
      textareaRef.current.style.height = 'auto';
    }
  };

  const handleKeyDown = (e: KeyboardEvent) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      handleSend();
    }
  };

  const currentChar = characters.find(c => c.id === state.characterId);
  const currentName = currentChar?.name || 'AI';

  const availableScenes = useMemo(() => {
    try {
      const raw = currentChar?.scenes || '[]';
      const parsed = JSON.parse(raw);
      return Array.isArray(parsed) ? parsed : [];
    } catch { return []; }
  }, [currentChar?.scenes]);

  return (
    <div className="chat-input-wrapper">
      {availableScenes.length > 0 && (
        <SceneSelector scenes={availableScenes} currentScene={currentScene} />
      )}
      <textarea
        ref={textareaRef}
        className="chat-input"
        value={text}
        onChange={handleChange}
        onKeyDown={handleKeyDown}
        placeholder={state.isStreaming ? `${currentName}正在回复...` : `和${currentName}开始聊天吧~`}
        disabled={state.isStreaming}
        rows={1}
      />
      <VoiceInput
        wsClient={wsClient}
        characterId={state.characterId}
        sessionId={state.sessionId}
        disabled={state.isStreaming}
        callMode={state.callMode}
        onAudioEnded={onAudioEnded}
      />
      <button
        className={`call-mode-btn ${state.callMode ? 'call-mode-active' : ''}`}
        onClick={() => setCallMode(!state.callMode)}
        title={state.callMode ? '结束通话' : '语音通话'}
      >
        {state.callMode ? (
          <svg viewBox="0 0 24 24" width="20" height="20" fill="currentColor">
            <path d="M12 9c-1.6 0-3.15.25-4.6.72v3.1c0 .39-.23.74-.56.9-.98.49-1.87 1.12-2.66 1.85-.18.18-.43.28-.7.28-.28 0-.53-.11-.71-.29L.29 13.08c-.18-.17-.29-.42-.29-.7 0-.28.11-.53.29-.71C3.34 8.78 7.46 7 12 7s8.66 1.78 11.71 4.67c.18.18.29.43.29.71 0 .28-.11.53-.29.71l-2.48 2.48c-.18.18-.43.29-.71.29-.27 0-.52-.11-.7-.28-.79-.73-1.68-1.36-2.66-1.85-.33-.16-.56-.5-.56-.9v-3.1C15.15 9.25 13.6 9 12 9z" />
          </svg>
        ) : (
          <svg viewBox="0 0 24 24" width="20" height="20" fill="currentColor">
            <path d="M20.01 15.38c-1.23 0-2.42-.2-3.53-.56-.35-.12-.74-.03-1.01.24l-1.57 1.97c-2.83-1.35-5.48-3.9-6.89-6.83l1.95-1.66c.27-.28.35-.67.24-1.02-.37-1.11-.56-2.3-.56-3.53 0-.54-.45-.99-.99-.99H4.19C3.65 3 3 3.24 3 3.99 3 13.28 10.73 21 20.01 21c.71 0 .99-.63.99-1.18v-3.45c0-.54-.45-.99-.99-.99z" />
          </svg>
        )}
      </button>
      <button
        className="chat-send-btn"
        onClick={handleSend}
        disabled={!text.trim() || state.isStreaming}
      >
        发送
      </button>
    </div>
  );
}
