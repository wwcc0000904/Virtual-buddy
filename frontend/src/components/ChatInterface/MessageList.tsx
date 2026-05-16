import { useRef, useEffect } from 'react';
import { useChat } from '../../store/chatStore';
import { MessageBubble } from './MessageBubble';
import './MessageList.css';

export function MessageList({ characterName, showCharName, characterAvatar, userAvatar }: { characterName?: string; showCharName?: boolean; characterAvatar?: string; userAvatar?: string }) {
  const { state } = useChat();
  const listRef = useRef<HTMLDivElement>(null);
  const { messages, isStreaming } = state;

  useEffect(() => {
    const el = listRef.current;
    if (!el) return;
    // 流式输出时瞬间滚到底，避免 smooth 动画堆积抖动
    if (isStreaming) {
      el.scrollTop = el.scrollHeight;
    } else {
      el.scrollTo({ top: el.scrollHeight, behavior: 'smooth' });
    }
  }, [messages, isStreaming]);

  if (messages.length === 0) {
    return (
      <div className="msg-list msg-empty">
        <div className="msg-empty-text">和{characterName || 'AI'}开始聊天吧~</div>
      </div>
    );
  }

  return (
    <div className="msg-list" ref={listRef}>
      {messages.map((msg, idx) => {
        const isLastAssistant =
          isStreaming &&
          idx === messages.length - 1 &&
          msg.role === 'assistant';
        return (
          <MessageBubble
            key={msg.id}
            message={msg}
            isStreaming={isLastAssistant}
            characterName={showCharName ? characterName : undefined}
            characterAvatar={characterAvatar}
            userAvatar={userAvatar}
          />
        );
      })}
    </div>
  );
}
