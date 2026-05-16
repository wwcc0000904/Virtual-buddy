import { useState, useRef, type KeyboardEvent, type ChangeEvent } from 'react';
import { useChat } from '../../store/chatStore';
import { VoiceInput } from '../VoiceInput/VoiceInput';
import type { CharacterInfo } from '../CharacterSelect/CharacterSelect';
import './ChatInput.css';

interface Props {
  characters: CharacterInfo[];
}

export function ChatInput({ characters }: Props) {
  const [text, setText] = useState('');
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const { state, sendMessage, stopAudio, wsClient } = useChat();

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

  return (
    <div className="chat-input-wrapper">
      <textarea
        ref={textareaRef}
        className="chat-input"
        value={text}
        onChange={handleChange}
        onKeyDown={handleKeyDown}
        placeholder={state.isStreaming ? `${currentName}正在回复...` : '输入消息...'}
        disabled={state.isStreaming}
        rows={1}
      />
      <VoiceInput
        wsClient={wsClient}
        characterId={state.characterId}
        disabled={state.isStreaming}
      />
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
