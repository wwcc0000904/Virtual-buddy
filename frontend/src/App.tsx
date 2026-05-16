import { useState, useCallback } from 'react';
import { ChatProvider } from './store/chatStore';
import { ChatInterface } from './components/ChatInterface/ChatInterface';
import { CharacterManager } from './components/CharacterManager/CharacterManager';
import './App.css';

function App() {
  const [showManager, setShowManager] = useState(false);
  const [refreshKey, setRefreshKey] = useState(0);

  const openManager = useCallback(() => setShowManager(true), []);
  const closeManager = useCallback(() => {
    setShowManager(false);
    setRefreshKey(k => k + 1); // 触发角色列表刷新
  }, []);

  return (
    <ChatProvider>
      <ChatInterface
        onManageCharacters={openManager}
        charactersRefreshKey={refreshKey}
      />
      {showManager && <CharacterManager onClose={closeManager} />}
    </ChatProvider>
  );
}

export default App;
