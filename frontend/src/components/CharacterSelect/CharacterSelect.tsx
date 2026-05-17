import './CharacterSelect.css';

export interface CharacterInfo {
  id: string;
  name: string;
  avatar: string;
  description: string;
  greeting: string;
  standee: string;
  scenes?: string;
}

interface Props {
  characters: CharacterInfo[];
  selectedId: string;
  onSelect: (id: string) => void;
}

export default function CharacterSelect({ characters, selectedId, onSelect }: Props) {
  return (
    <div className="character-select">
      {characters.map(c => (
        <button
          key={c.id}
          className={`character-card ${c.id === selectedId ? 'selected' : ''}`}
          onClick={() => onSelect(c.id)}
          title={c.greeting}
        >
          <span className="character-avatar">
            {isImageUrl(c.avatar) ? <img src={c.avatar} alt={c.name} /> : c.avatar}
          </span>
          <span className="character-name">{c.name}</span>
          <span className="character-desc">{c.description}</span>
        </button>
      ))}
    </div>
  );
}

function isImageUrl(str: string): boolean {
  return /^https?:\/\/.+/i.test(str) || /^\/uploads\//.test(str) || /\.(png|jpe?g|gif|webp|svg|avif)(\?.*)?$/i.test(str);
}
