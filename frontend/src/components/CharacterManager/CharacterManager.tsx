import { useState, useEffect } from 'react';
import './CharacterManager.css';

// ──────────────── 类型 ────────────────

interface CharacterInfo {
  id: string;
  name: string;
  avatar: string;
  description: string;
  greeting: string;
  tts_voice: string;
  tts_style: string;
  standee: string;
  is_preset: boolean;
  visible: boolean;
}

interface CharacterDetail extends CharacterInfo {
  personality: string;
  system_prompt: string;
}

interface VoiceOption {
  id: string;
  name: string;
  desc?: string;
}

interface StyleOption {
  id: string;
  name: string;
  desc: string;
}

interface FormData {
  name: string;
  avatar: string;
  standee: string;
  description: string;
  personality: string;
  greeting: string;
  tts_voice: string;
  tts_style: string;
}

const EMPTY_FORM: FormData = {
  name: '',
  avatar: '🤖',
  standee: '',
  description: '',
  personality: '',
  greeting: '',
  tts_voice: 'default_zh',
  tts_style: '',
};

function isImageUrl(str: string): boolean {
  return /^https?:\/\/.+/i.test(str) || /^\/uploads\//.test(str);
}

function AvatarDisplay({ avatar, className }: { avatar: string; className?: string }) {
  if (isImageUrl(avatar)) {
    return <img src={avatar} alt="" className={className} />;
  }
  return <span className={className}>{avatar}</span>;
}

// ──────────────── 常用 emoji 快选 ────────────────

const EMOJI_OPTIONS = ['🤖', '💕', '🌟', '🔥', '🐱', '🐶', '🦊', '🐰', '🎵', '🎮', '📚', '🎭', '👑', '🌸', '🌙', '⚡', '🎯', '💎', '🍀', '🎨'];

// ──────────────── 主组件 ────────────────

interface Props {
  onClose: () => void;
}

export function CharacterManager({ onClose }: Props) {
  const [characters, setCharacters] = useState<CharacterInfo[]>([]);
  const [voices, setVoices] = useState<VoiceOption[]>([]);
  const [styles, setStyles] = useState<StyleOption[]>([]);
  const [loading, setLoading] = useState(true);
  const [editingChar, setEditingChar] = useState<CharacterDetail | null>(null);
  const [previewChar, setPreviewChar] = useState<CharacterDetail | null>(null);
  const [showCreate, setShowCreate] = useState(false);
  const [form, setForm] = useState<FormData>(EMPTY_FORM);
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);

  // 加载角色列表、音色列表、风格列表
  useEffect(() => {
    Promise.all([
      fetch('/api/characters').then(r => r.json()),
      fetch('/api/voices').then(r => r.json()),
      fetch('/api/styles').then(r => r.json()),
    ])
      .then(([chars, vcs, sts]) => {
        setCharacters(chars);
        setVoices(vcs);
        setStyles(sts);
      })
      .catch(err => console.error('Failed to load:', err))
      .finally(() => setLoading(false));
  }, []);

  const refresh = () => {
    fetch('/api/characters')
      .then(r => r.json())
      .then(setCharacters);
  };

  // ── 头像上传 ──
  const handleAvatarUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > 2 * 1024 * 1024) {
      setError('图片不能超过 2MB');
      return;
    }
    const fd = new FormData();
    fd.append('file', file);
    try {
      const res = await fetch('/api/avatars/upload', { method: 'POST', body: fd });
      const data = await res.json();
      if (data.url) {
        setForm({ ...form, avatar: data.url });
      } else {
        setError('上传失败');
      }
    } catch {
      setError('上传失败');
    }
    // 清空 file input 以便重复选同一文件
    e.target.value = '';
  };

  // ── 立绘上传 ──
  const handleStandeeUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > 5 * 1024 * 1024) {
      setError('立绘图不能超过 5MB');
      return;
    }
    const fd = new FormData();
    fd.append('file', file);
    try {
      const res = await fetch('/api/avatars/upload', { method: 'POST', body: fd });
      const data = await res.json();
      if (data.url) {
        setForm({ ...form, standee: data.url });
      } else {
        setError('上传失败');
      }
    } catch {
      setError('上传失败');
    }
    e.target.value = '';
  };

  // ── 创建 ──
  const handleCreate = async () => {
    if (!form.name.trim()) { setError('请输入角色名称'); return; }
    if (!form.personality.trim()) { setError('请输入性格描述'); return; }
    setError('');
    setSaving(true);
    try {
      await fetch('/api/characters', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(form),
      });
      setShowCreate(false);
      setForm(EMPTY_FORM);
      refresh();
    } catch (e) {
      setError('创建失败');
    } finally {
      setSaving(false);
    }
  };

  // ── 编辑 ──
  const handleEdit = async () => {
    if (!editingChar) return;
    setError('');
    setSaving(true);
    try {
      await fetch(`/api/characters/${editingChar.id}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(form),
      });
      setEditingChar(null);
      setForm(EMPTY_FORM);
      refresh();
    } catch (e) {
      setError('保存失败');
    } finally {
      setSaving(false);
    }
  };

  // ── 删除 ──
  const handleDelete = async (id: string) => {
    if (!confirm('确定删除这个角色吗？')) return;
    try {
      await fetch(`/api/characters/${id}`, { method: 'DELETE' });
      refresh();
    } catch (e) {
      setError('删除失败');
    }
  };

  // ── 切换可见性 ──
  const handleToggleVisible = async (id: string) => {
    try {
      await fetch(`/api/characters/${id}/visible`, { method: 'PATCH' });
      refresh();
    } catch (e) {
      setError('操作失败');
    }
  };

  // ── 打开编辑 ──
  const openEdit = async (id: string) => {
    try {
      const res = await fetch(`/api/characters/${id}`);
      const detail: CharacterDetail = await res.json();
      setEditingChar(detail);
      setForm({
        name: detail.name,
        avatar: detail.avatar,
        standee: detail.standee,
        description: detail.description,
        personality: detail.personality,
        greeting: detail.greeting,
        tts_voice: detail.tts_voice,
        tts_style: detail.tts_style,
      });
    } catch (e) {
      setError('加载角色信息失败');
    }
  };

  // ── 打开预览 ──
  const openPreview = async (id: string) => {
    try {
      const res = await fetch(`/api/characters/${id}`);
      const detail: CharacterDetail = await res.json();
      setPreviewChar(detail);
    } catch (e) {
      setError('加载角色信息失败');
    }
  };

  // ── 辅助：查找音色/风格名称 ──
  const voiceName = (id: string) => {
    const v = voices.find(x => x.id === id);
    return v ? (v.desc ? `${v.name} - ${v.desc}` : v.name) : id;
  };
  const styleName = (id: string) => {
    const s = styles.find(x => x.id === id);
    return s ? `${s.name} — ${s.desc}` : (id || '默认');
  };

  // ── 关闭弹窗 ──
  const closeModal = () => {
    setShowCreate(false);
    setEditingChar(null);
    setPreviewChar(null);
    setForm(EMPTY_FORM);
    setError('');
  };

  const isEditing = editingChar !== null;
  const presetChars = characters.filter(c => c.is_preset);
  const customChars = characters.filter(c => !c.is_preset);

  return (
    <div className="cm-overlay" onClick={onClose}>
      <div className="cm-page" onClick={e => e.stopPropagation()}>
        <header className="cm-header">
          <button className="cm-back-btn" onClick={onClose}>← 返回</button>
          <h1 className="cm-title">角色管理</h1>
          <button className="cm-create-btn" onClick={() => { setForm(EMPTY_FORM); setShowCreate(true); }}>
            + 创建角色
          </button>
        </header>

        {loading ? (
          <div className="cm-loading">加载中...</div>
        ) : (
          <>
            <div className="cm-section">
              <h2 className="cm-section-title">预设角色</h2>
              <div className="cm-grid">
                {presetChars.map(c => (
                  <div key={c.id} className="cm-card cm-card-preset">
                    <div className="cm-card-avatar-wrap">
                      <AvatarDisplay avatar={c.avatar} className="cm-card-avatar" />
                    </div>
                    <div className="cm-card-info">
                      <span className="cm-card-name">{c.name}</span>
                      <span className="cm-card-desc">{c.description}</span>
                    </div>
                    <button
                      className={`cm-toggle-btn ${c.visible ? 'cm-toggle-on' : 'cm-toggle-off'}`}
                      onClick={() => handleToggleVisible(c.id)}
                      title={c.visible ? '在聊天界面隐藏此角色' : '在聊天界面显示此角色'}
                    >
                      {c.visible ? '显示中' : '已隐藏'}
                    </button>
                    <button className="cm-action-btn cm-preview-btn" onClick={() => openPreview(c.id)}>预览</button>
                    <span className="cm-badge-preset">预设</span>
                  </div>
                ))}
              </div>
            </div>

            <div className="cm-section">
              <h2 className="cm-section-title">
                自定义角色
                {customChars.length === 0 && <span className="cm-empty-hint">（还没有，点击上方创建）</span>}
              </h2>
              <div className="cm-grid">
                {customChars.map(c => (
                  <div key={c.id} className="cm-card cm-card-custom">
                    <div className="cm-card-avatar-wrap">
                      <AvatarDisplay avatar={c.avatar} className="cm-card-avatar" />
                    </div>
                    <div className="cm-card-info">
                      <span className="cm-card-name">{c.name}</span>
                      <span className="cm-card-desc">{c.description || '未设置描述'}</span>
                    </div>
                    <div className="cm-card-actions">
                      <button
                        className={`cm-toggle-btn ${c.visible ? 'cm-toggle-on' : 'cm-toggle-off'}`}
                        onClick={() => handleToggleVisible(c.id)}
                        title={c.visible ? '在聊天界面隐藏此角色' : '在聊天界面显示此角色'}
                      >
                        {c.visible ? '显示中' : '已隐藏'}
                      </button>
                      <button className="cm-action-btn cm-edit-btn" onClick={() => openEdit(c.id)}>编辑</button>
                      <button className="cm-action-btn cm-delete-btn" onClick={() => handleDelete(c.id)}>删除</button>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </>
        )}

        {/* 创建/编辑弹窗 */}
        {(showCreate || isEditing) && (
          <div className="cm-modal-overlay" onClick={closeModal}>
            <div className="cm-modal" onClick={e => e.stopPropagation()}>
              <h3 className="cm-modal-title">{isEditing ? '编辑角色' : '创建角色'}</h3>

              <div className="cm-form-group">
                <label>角色名称 *</label>
                <input
                  className="cm-input"
                  value={form.name}
                  onChange={e => setForm({ ...form, name: e.target.value })}
                  placeholder="给角色起个名字"
                  maxLength={20}
                />
              </div>

              <div className="cm-form-group">
                <label>头像</label>
                <div className="cm-emoji-picker">
                  {EMOJI_OPTIONS.map(em => (
                    <button
                      key={em}
                      className={`cm-emoji-btn ${form.avatar === em ? 'active' : ''}`}
                      onClick={() => setForm({ ...form, avatar: em })}
                    >
                      {em}
                    </button>
                  ))}
                  <input
                    className="cm-emoji-input"
                    value={isImageUrl(form.avatar) ? '' : form.avatar}
                    onChange={e => setForm({ ...form, avatar: e.target.value.slice(0, 5) })}
                    placeholder="自定义"
                    maxLength={5}
                  />
                </div>
                <div className="cm-avatar-url-row">
                  <input
                    className="cm-input cm-avatar-url-input"
                    value={isImageUrl(form.avatar) ? form.avatar : ''}
                    onChange={e => setForm({ ...form, avatar: e.target.value })}
                    placeholder="或粘贴图片链接 (https://...)"
                  />
                  <label className="cm-upload-btn">
                    上传
                    <input
                      type="file"
                      accept="image/png,image/jpeg,image/gif,image/webp,image/svg+xml"
                      className="cm-upload-hidden"
                      onChange={handleAvatarUpload}
                    />
                  </label>
                </div>
                {isImageUrl(form.avatar) && (
                  <div className="cm-avatar-preview">
                    <img src={form.avatar} alt="头像预览" className="cm-avatar-preview-img" />
                  </div>
                )}
              </div>

              <div className="cm-form-group">
                <label>立绘图</label>
                <p className="cm-form-hint">设置后将在聊天界面左侧显示角色全身像</p>
                <div className="cm-avatar-url-row">
                  <input
                    className="cm-input cm-avatar-url-input"
                    value={form.standee}
                    onChange={e => setForm({ ...form, standee: e.target.value })}
                    placeholder="粘贴图片链接 (https://...)"
                  />
                  <label className="cm-upload-btn">
                    上传
                    <input
                      type="file"
                      accept="image/png,image/jpeg,image/gif,image/webp"
                      className="cm-upload-hidden"
                      onChange={handleStandeeUpload}
                    />
                  </label>
                </div>
                {form.standee && isImageUrl(form.standee) && (
                  <div className="cm-standee-preview">
                    <img src={form.standee} alt="立绘预览" className="cm-standee-preview-img" />
                    <button className="cm-standee-remove-btn" onClick={() => setForm({ ...form, standee: '' })}>移除</button>
                  </div>
                )}
              </div>

              <div className="cm-form-group">
                <label>一句话简介</label>
                <input
                  className="cm-input"
                  value={form.description}
                  onChange={e => setForm({ ...form, description: e.target.value })}
                  placeholder="用一句话描述这个角色"
                  maxLength={50}
                />
              </div>

              <div className="cm-form-group">
                <label>性格描述 *</label>
                <textarea
                  className="cm-textarea"
                  value={form.personality}
                  onChange={e => setForm({ ...form, personality: e.target.value })}
                  placeholder="描述角色的性格、说话风格、行为特点...&#10;这将被用来生成角色的 system prompt"
                  rows={4}
                  maxLength={500}
                />
              </div>

              <div className="cm-form-group">
                <label>问候语</label>
                <input
                  className="cm-input"
                  value={form.greeting}
                  onChange={e => setForm({ ...form, greeting: e.target.value })}
                  placeholder={form.name ? `你好呀，我是${form.name}～` : '首次进入时的问候语'}
                  maxLength={100}
                />
              </div>

              <div className="cm-form-row">
                <div className="cm-form-group cm-form-group-half">
                  <label>音色</label>
                  <select
                    className="cm-select"
                    value={form.tts_voice}
                    onChange={e => setForm({ ...form, tts_voice: e.target.value })}
                  >
                    {voices.map(v => (
                      v.id.startsWith('__divider__') ? (
                        <option key={v.id} disabled style={{ color: '#9ca3af', fontWeight: 'bold' }}>
                          {v.name}
                        </option>
                      ) : (
                        <option key={v.id} value={v.id}>
                          {v.desc ? `${v.name} - ${v.desc}` : v.name}
                        </option>
                      )
                    ))}
                  </select>
                </div>

                <div className="cm-form-group cm-form-group-half">
                  <label>语气风格</label>
                  <select
                    className="cm-select"
                    value={form.tts_style}
                    onChange={e => setForm({ ...form, tts_style: e.target.value })}
                  >
                    {styles.map(s => (
                      <option key={s.id} value={s.id}>{s.name} — {s.desc}</option>
                    ))}
                  </select>
                </div>
              </div>

              {error && <div className="cm-error">{error}</div>}

              <div className="cm-modal-actions">
                <button className="cm-btn cm-btn-cancel" onClick={closeModal}>取消</button>
                <button className="cm-btn cm-btn-save" onClick={isEditing ? handleEdit : handleCreate} disabled={saving}>
                  {saving ? '保存中...' : '保存'}
                </button>
              </div>
            </div>
          </div>
        )}

        {/* 预览弹窗 */}
        {previewChar && (
          <div className="cm-modal-overlay" onClick={() => setPreviewChar(null)}>
            <div className="cm-modal cm-preview-modal" onClick={e => e.stopPropagation()}>
              <div className="cm-preview-header">
                <div className="cm-preview-avatar-wrap">
                  <AvatarDisplay avatar={previewChar.avatar} className="cm-preview-avatar" />
                </div>
                <div>
                  <h3 className="cm-preview-name">{previewChar.name}</h3>
                  <p className="cm-preview-desc">{previewChar.description || '暂无描述'}</p>
                </div>
              </div>

              <div className="cm-preview-section">
                <div className="cm-preview-label">性格描述</div>
                <div className="cm-preview-value">{previewChar.personality || '暂无'}</div>
              </div>

              <div className="cm-preview-section">
                <div className="cm-preview-label">问候语</div>
                <div className="cm-preview-value">{previewChar.greeting || '暂无'}</div>
              </div>

              <div className="cm-preview-row">
                <div className="cm-preview-section">
                  <div className="cm-preview-label">音色</div>
                  <div className="cm-preview-value cm-preview-value-sm">{voiceName(previewChar.tts_voice)}</div>
                </div>
                <div className="cm-preview-section">
                  <div className="cm-preview-label">语气风格</div>
                  <div className="cm-preview-value cm-preview-value-sm">{styleName(previewChar.tts_style)}</div>
                </div>
              </div>

              {previewChar.system_prompt && (
                <div className="cm-preview-section">
                  <div className="cm-preview-label">System Prompt</div>
                  <pre className="cm-preview-prompt">{previewChar.system_prompt}</pre>
                </div>
              )}

              {previewChar.standee && isImageUrl(previewChar.standee) && (
                <div className="cm-preview-section">
                  <div className="cm-preview-label">立绘图</div>
                  <img src={previewChar.standee} alt="立绘" className="cm-preview-standee-img" />
                </div>
              )}

              <div className="cm-modal-actions">
                <button className="cm-btn cm-btn-cancel" onClick={() => setPreviewChar(null)}>关闭</button>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
