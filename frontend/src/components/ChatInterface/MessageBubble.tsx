import type { Message } from '../../api/types';
import './MessageBubble.css';

interface Props {
  message: Message;
  isStreaming?: boolean;
  characterName?: string; // undefined = 隐藏角色名
  characterAvatar?: string; // emoji 或图片 URL
  userAvatar?: string; // 用户头像 URL
}

function isImageUrl(str: string): boolean {
  return /^https?:\/\/.+/i.test(str) || /^\/uploads\//.test(str) || /\.(png|jpe?g|gif|webp|svg|avif)(\?.*)?$/i.test(str);
}

function UserAvatar({ avatarUrl }: { avatarUrl?: string }) {
  if (avatarUrl) {
    return (
      <div className="msg-avatar msg-avatar-user">
        <img src={avatarUrl} alt="你" className="msg-avatar-img" />
      </div>
    );
  }
  return (
    <div className="msg-avatar msg-avatar-user">
      <img src="/assets/user-avatar.svg" alt="你" className="msg-avatar-img" />
    </div>
  );
}

function AssistantAvatar({ avatar, name }: { avatar?: string; name?: string }) {
  if (avatar && isImageUrl(avatar)) {
    return (
      <div className="msg-avatar msg-avatar-assistant">
        <img src={avatar} alt={name || ''} className="msg-avatar-img" />
      </div>
    );
  }
  // emoji 或默认
  return (
    <div className="msg-avatar msg-avatar-assistant">
      <span className="msg-avatar-emoji">{avatar || '🤖'}</span>
    </div>
  );
}

export function MessageBubble({ message, isStreaming, characterName, characterAvatar, userAvatar }: Props) {
  const isUser = message.role === 'user';

  return (
    <div className={`msg-bubble ${isUser ? 'msg-user' : 'msg-assistant'}`}>
      {characterName !== undefined ? (
        isUser ? <UserAvatar avatarUrl={userAvatar} /> : <AssistantAvatar avatar={characterAvatar} name={characterName} />
      ) : null}
      <div className={`msg-content ${isStreaming ? 'msg-streaming' : ''}`}>
        {message.content}
        {isStreaming && <span className="cursor-blink">|</span>}
      </div>
    </div>
  );
}
