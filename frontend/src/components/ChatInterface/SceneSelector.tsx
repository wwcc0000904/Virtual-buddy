import { useState, useRef, useEffect } from 'react';
import { useChat } from '../../store/chatStore';
import './SceneSelector.css';

interface SceneOption {
  id: string;
  label: string;
  icon: string;
}

const SCENE_OPTIONS: SceneOption[] = [
  { id: 'default', label: '默认', icon: '🌤️' },
  { id: 'campus', label: '校园', icon: '🏫' },
  { id: 'cafe', label: '咖啡厅', icon: '☕' },
  { id: 'mall', label: '商城', icon: '🛍️' },
  { id: 'library', label: '图书馆', icon: '📚' },
  { id: 'stadium', label: '球场看台', icon: '⚽' },
];

interface Props {
  scenes: string[];
  currentScene: string;
}

export function SceneSelector({ scenes, currentScene }: Props) {
  const { sendSceneChange } = useChat();
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const handler = (e: MouseEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    document.addEventListener('mousedown', handler);
    return () => document.removeEventListener('mousedown', handler);
  }, [open]);

  const currentOption = SCENE_OPTIONS.find(s => s.id === currentScene) || SCENE_OPTIONS[0];
  const availableScenes = SCENE_OPTIONS.filter(s => s.id === 'default' || scenes.includes(s.label));

  return (
    <div className="scene-selector" ref={ref}>
      <button
        className="scene-trigger"
        onClick={() => setOpen(!open)}
        title="切换场景"
      >
        <span className="scene-trigger-icon">{currentOption.icon}</span>
      </button>
      {open && (
        <div className="scene-dropdown">
          {availableScenes.map(s => (
            <button
              key={s.id}
              className={`scene-item ${s.id === currentScene ? 'scene-item-active' : ''}`}
              onClick={() => {
                sendSceneChange(s.id);
                setOpen(false);
              }}
            >
              <span className="scene-item-icon">{s.icon}</span>
              <span className="scene-item-label">{s.label}</span>
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
