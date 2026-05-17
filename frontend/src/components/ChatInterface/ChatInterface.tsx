import { useState, useEffect, useRef, useCallback } from 'react';
import { useChat } from '../../store/chatStore';
import { MessageList } from './MessageList';
import { ChatInput } from './ChatInput';
import type { CharacterInfo } from '../CharacterSelect/CharacterSelect';
import './ChatInterface.css';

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
    return localStorage.getItem('showCharName') !== 'false';
  });
  const [userAvatar, setUserAvatar] = useState(() => localStorage.getItem('userAvatar') || '');

  // 侧边栏 & 设置菜单
  const [showSidebar, setShowSidebar] = useState(false);
  const [showSettings, setShowSettings] = useState(false);
  const settingsRef = useRef<HTMLDivElement>(null);
  const sidebarRef = useRef<HTMLDivElement>(null);
  const overlayRef = useRef<HTMLDivElement>(null);

  // 头像编辑
  const [avatarUrl, setAvatarUrl] = useState('');
  const fileInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    fetch('/api/characters/visible')
      .then(res => res.json())
      .then(setCharacters)
      .catch(err => console.error('Failed to fetch characters:', err));
  }, [charactersRefreshKey]);

  // 点击外部关闭设置菜单
  useEffect(() => {
    if (!showSettings) return;
    const handler = (e: MouseEvent) => {
      if (settingsRef.current && !settingsRef.current.contains(e.target as Node)) {
        setShowSettings(false);
      }
    };
    document.addEventListener('mousedown', handler);
    return () => document.removeEventListener('mousedown', handler);
  }, [showSettings]);

  const currentChar = characters.find(c => c.id === state.characterId);
  const currentName = currentChar?.name || 'AI';
  const currentStandee = currentChar?.standee || '';
  const hasStandee = currentStandee !== '' && isImageUrl(currentStandee);
  const hasScene = state.scene !== 'default';
  const sceneClass = hasScene ? `scene-${state.scene}` : '';

  const toggleCharName = useCallback(() => {
    const next = !showCharName;
    setShowCharName(next);
    localStorage.setItem('showCharName', String(next));
  }, [showCharName]);

  const saveUserAvatar = useCallback((url: string) => {
    if (!url.trim()) {
      localStorage.removeItem('userAvatar');
      setUserAvatar('');
    } else {
      localStorage.setItem('userAvatar', url.trim());
      setUserAvatar(url.trim());
    }
  }, []);

  const handleAvatarUpload = useCallback(async (e: React.ChangeEvent<HTMLInputElement>) => {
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
      }
    } catch { /* ignore */ }
    e.target.value = '';
  }, [saveUserAvatar]);

  const handleSelectCharacter = useCallback((id: string) => {
    switchCharacter(id);
    setShowSidebar(false);
  }, [switchCharacter]);

  return (
    <div className={`chat-container ${sceneClass} ${hasStandee && !hasScene ? 'chat-container-with-standee' : ''}`}>
      {hasStandee && !hasScene && (
        <div className="chat-standee-bg" style={{ backgroundImage: `url(${currentStandee})` }} />
      )}

      {/* 侧边栏遮罩 */}
      {showSidebar && (
        <div className="sidebar-overlay" ref={overlayRef} onClick={() => setShowSidebar(false)} />
      )}

      {/* 联系人侧边栏 */}
      <aside className={`sidebar ${showSidebar ? 'sidebar-open' : ''}`} ref={sidebarRef}>
        <div className="sidebar-header">
          <span className="sidebar-title">联系人</span>
        </div>
        <div className="sidebar-list">
          {characters.map(c => (
            <button
              key={c.id}
              className={`sidebar-item ${c.id === state.characterId ? 'sidebar-item-active' : ''}`}
              onClick={() => handleSelectCharacter(c.id)}
            >
              <span className="sidebar-item-avatar">
                {isImageUrl(c.avatar) ? (
                  <img src={c.avatar} alt={c.name} className="sidebar-item-avatar-img" />
                ) : (
                  c.avatar || '🤖'
                )}
              </span>
              <span className="sidebar-item-info">
                <span className="sidebar-item-name">{c.name}</span>
                <span className="sidebar-item-desc">{c.description}</span>
              </span>
            </button>
          ))}
          {characters.length === 0 && (
            <div className="sidebar-empty">暂无联系人</div>
          )}
        </div>
      </aside>

      <div className="chat-main">
        {/* 顶栏：左侧菜单按钮，中间标题+状态，右侧设置 */}
        <header className="chat-header">
          <div className="chat-header-left">
            <div className="chat-header-settings-wrap" ref={settingsRef}>
              <button className="chat-header-side-btn" onClick={() => setShowSettings(!showSettings)} title="设置">
                <svg viewBox="0 0 24 24" width="22" height="22" fill="currentColor">
                  <path d="M12 8c1.1 0 2-.9 2-2s-.9-2-2-2-2 .9-2 2 .9 2 2 2zm0 2c-1.1 0-2 .9-2 2s.9 2 2 2 2-.9 2-2-.9-2-2-2zm0 6c-1.1 0-2 .9-2 2s.9 2 2 2 2-.9 2-2-.9-2-2-2z"/>
                </svg>
              </button>
              {showSettings && (
                <div className="settings-menu">
                  {/* 用户头像区 */}
                  <div className="settings-avatar-section">
                    <div className="settings-avatar-preview">
                      {userAvatar ? (
                        <img src={userAvatar} alt="" className="settings-avatar-img" />
                      ) : (
                        <img src="/assets/user-avatar.svg" alt="" className="settings-avatar-img" />
                      )}
                    </div>
                    <div className="settings-avatar-actions">
                      <input
                        className="settings-avatar-url-input"
                        value={avatarUrl}
                        onChange={e => setAvatarUrl(e.target.value)}
                        placeholder="粘贴头像链接"
                      />
                      <div className="settings-avatar-btns">
                        <button className="settings-avatar-save-btn" onClick={() => { saveUserAvatar(avatarUrl); setAvatarUrl(''); }}>
                          保存
                        </button>
                        <label className="settings-avatar-upload-btn">
                          上传
                          <input
                            ref={fileInputRef}
                            type="file"
                            accept="image/png,image/jpeg,image/gif,image/webp,image/svg+xml"
                            className="chat-avatar-upload-hidden"
                            onChange={handleAvatarUpload}
                          />
                        </label>
                        {userAvatar && (
                          <button className="settings-avatar-reset-btn" onClick={() => { saveUserAvatar(''); setAvatarUrl(''); }}>
                            默认
                          </button>
                        )}
                      </div>
                    </div>
                  </div>
                  <div className="settings-divider" />
                  {/* 功能开关 */}
                  <button className="settings-item" onClick={toggleCharName}>
                    <span>显示角色名</span>
                    <span className={`settings-toggle ${showCharName ? 'settings-toggle-on' : ''}`}>
                      {showCharName ? 'ON' : 'OFF'}
                    </span>
                  </button>
                  <button className="settings-item" onClick={() => { onManageCharacters(); setShowSettings(false); }}>
                    <span>角色管理</span>
                    <span className="settings-item-arrow">›</span>
                  </button>
                </div>
              )}
            </div>
            <button className="chat-header-side-btn" onClick={() => setShowSidebar(!showSidebar)} title="联系人">
              <svg viewBox="0 0 24 24" width="22" height="22" fill="currentColor">
                <path d="M3 18h18v-2H3v2zm0-5h18v-2H3v2zm0-7v2h18V6H3z"/>
              </svg>
            </button>
          </div>
          <div className="chat-header-center">
            <span className="chat-title">{currentName}</span>
          </div>
          <div className="chat-header-right" />
        </header>

        <MessageList characterName={currentName} showCharName={showCharName} characterAvatar={currentChar?.avatar || ''} userAvatar={userAvatar || undefined} />
        <ChatInput characters={characters} currentScene={state.scene} />
      </div>
    </div>
  );
}
