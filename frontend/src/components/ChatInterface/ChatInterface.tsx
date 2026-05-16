import { useState, useEffect, useRef } from 'react';
import { useChat } from '../../store/chatStore';
import { MessageList } from './MessageList';
import { ChatInput } from './ChatInput';
import CharacterSelect from '../CharacterSelect/CharacterSelect';
import type { CharacterInfo } from '../CharacterSelect/CharacterSelect';
import './ChatInterface.css';

const STATUS_TEXT: Record<string, string> = {
  connecting: '连接中...',
  connected: '已连接',
  disconnected: '已断开',
};

function isImageUrl(str: string): boolean {
  return /^https?:\/\/.+/i.test(str) || /^\/uploads\//.test(str);
}

interface Props {
  onManageCharacters: () => void;
  charactersRefreshKey?: number;
}

export function ChatInterface({ onManageCharacters, charactersRefreshKey }: Props) {
  const { state, switchCharacter } = useChat();
  const [characters, setCharacters] = useState<CharacterInfo[]>([]);
  const [showCharName, setShowCharName] = useState(() => {
    return localStorage.getItem('showCharName') !== 'false'; // 默认显示
  });
  const [userAvatar, setUserAvatar] = useState(() => localStorage.getItem('userAvatar') || '');
  const [showAvatarEditor, setShowAvatarEditor] = useState(false);
  const [avatarUrl, setAvatarUrl] = useState('');
  const fileInputRef = useRef<HTMLInputElement>(null);
  const popoverRef = useRef<HTMLDivElement>(null);

  // 启动时拉取可见角色列表
  useEffect(() => {
    fetch('/api/characters/visible')
      .then(res => res.json())
      .then(setCharacters)
      .catch(err => console.error('Failed to fetch characters:', err));
  }, [charactersRefreshKey]);

  // 点击外部关闭头像编辑
  useEffect(() => {
    if (!showAvatarEditor) return;
    const handler = (e: MouseEvent) => {
      if (popoverRef.current && !popoverRef.current.contains(e.target as Node)) {
        setShowAvatarEditor(false);
      }
    };
    document.addEventListener('mousedown', handler);
    return () => document.removeEventListener('mousedown', handler);
  }, [showAvatarEditor]);

  // 从角色列表中找当前角色名
  const currentChar = characters.find(c => c.id === state.characterId);
  const currentName = currentChar?.name || 'AI';
  const currentStandee = currentChar?.standee || '';
  const hasStandee = currentStandee !== '' && isImageUrl(currentStandee);

  const toggleCharName = () => {
    const next = !showCharName;
    setShowCharName(next);
    localStorage.setItem('showCharName', String(next));
  };

  const saveUserAvatar = (url: string) => {
    if (!url.trim()) {
      localStorage.removeItem('userAvatar');
      setUserAvatar('');
    } else {
      localStorage.setItem('userAvatar', url.trim());
      setUserAvatar(url.trim());
    }
  };

  const handleAvatarUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > 2 * 1024 * 1024) return;
    const fd = new FormData();
    fd.append('file', file);
    try {
      const res = await fetch('/api/avatars/upload', { method: 'POST', body: fd });
      const data = await res.json();
      if (data.url) {
        saveUserAvatar(data.url);
        setAvatarUrl('');
        setShowAvatarEditor(false);
      }
    } catch { /* ignore */ }
    e.target.value = '';
  };

  return (
    <div className={`chat-container ${hasStandee ? 'chat-container-with-standee' : ''}`}>
      {hasStandee && (
        <div className="chat-standee-bg" style={{ backgroundImage: `url(${currentStandee})` }} />
      )}
      <div className="chat-main">
        <header className="chat-header">
        <div className="chat-header-info">
          <span className="chat-title">{currentName}</span>
          <span className={`chat-status status-${state.connectionStatus}`}>
            {STATUS_TEXT[state.connectionStatus]}
          </span>
        </div>
        <div className="chat-header-actions">
          {/* 用户头像 */}
          <div className="chat-user-avatar-wrap" ref={popoverRef}>
            <button
              className="chat-user-avatar-btn"
              onClick={() => { setAvatarUrl(userAvatar); setShowAvatarEditor(!showAvatarEditor); }}
              title="设置我的头像"
            >
              {userAvatar ? (
                <img src={userAvatar} alt="" className="chat-user-avatar-img" />
              ) : (
                <img src="/assets/user-avatar.svg" alt="" className="chat-user-avatar-img" />
              )}
            </button>
            {showAvatarEditor && (
              <div className="chat-avatar-popover">
                <div className="chat-avatar-popover-row">
                  <input
                    className="chat-avatar-url-input"
                    value={avatarUrl}
                    onChange={e => setAvatarUrl(e.target.value)}
                    placeholder="粘贴图片链接"
                  />
                  <button className="chat-avatar-save-btn" onClick={() => { saveUserAvatar(avatarUrl); setShowAvatarEditor(false); }}>
                    保存
                  </button>
                </div>
                <div className="chat-avatar-popover-row">
                  <label className="chat-avatar-upload-btn">
                    上传图片
                    <input
                      ref={fileInputRef}
                      type="file"
                      accept="image/png,image/jpeg,image/gif,image/webp,image/svg+xml"
                      className="chat-avatar-upload-hidden"
                      onChange={handleAvatarUpload}
                    />
                  </label>
                  {userAvatar && (
                    <button className="chat-avatar-reset-btn" onClick={() => { saveUserAvatar(''); setAvatarUrl(''); setShowAvatarEditor(false); }}>
                      恢复默认
                    </button>
                  )}
                </div>
              </div>
            )}
          </div>
          <button
            className={`chat-header-btn ${!showCharName ? 'chat-header-btn-off' : ''}`}
            onClick={toggleCharName}
            title={showCharName ? '点击隐藏角色名' : '点击显示角色名'}
          >
            {showCharName ? '名 ON' : '名 OFF'}
          </button>
          <button
            className="chat-header-btn"
            onClick={onManageCharacters}
            title="角色管理"
          >
            管理
          </button>
        </div>
      </header>
      {characters.length > 0 && (
        <CharacterSelect
          characters={characters}
          selectedId={state.characterId}
          onSelect={switchCharacter}
        />
      )}
      <MessageList characterName={currentName} showCharName={showCharName} characterAvatar={currentChar?.avatar || ''} userAvatar={userAvatar || undefined} />
      <ChatInput characters={characters} />
      </div>
    </div>
  );
}
