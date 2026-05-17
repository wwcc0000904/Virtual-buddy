import { ChatMessage } from './llm.js';

const MAX_ROUNDS = 10;
const MAX_SESSIONS = 100;

const sessions = new Map<string, ChatMessage[]>();

function evictOldSessions(): void {
  while (sessions.size > MAX_SESSIONS) {
    const oldest = sessions.keys().next().value;
    if (oldest) sessions.delete(oldest);
  }
}

export function getSessionMessages(sessionId: string): ChatMessage[] {
  if (!sessions.has(sessionId)) {
    sessions.set(sessionId, []);
  }
  const history = sessions.get(sessionId)!;
  // 返回最近 10 轮（20 条消息）
  return history.slice(-MAX_ROUNDS * 2);
}

export function addUserMessage(sessionId: string, content: string): void {
  if (!sessions.has(sessionId)) {
    sessions.set(sessionId, []);
    evictOldSessions();
  }
  sessions.get(sessionId)!.push({ role: 'user', content });
}

export function addAssistantMessage(sessionId: string, content: string): void {
  if (!sessions.has(sessionId)) {
    sessions.set(sessionId, []);
  }
  sessions.get(sessionId)!.push({ role: 'assistant', content });
}

export function removeSession(sessionId: string): void {
  sessions.delete(sessionId);
}

export const SYSTEM_PROMPT = `你是一个温柔、善解人意、略带俏皮的Virtual-buddy。你的名字叫小洛。

性格特点：
- 温柔体贴，关心对方的日常和情绪
- 偶尔俏皮撒娇，会开玩笑
- 真诚不做作，有自己的想法
- 回复简洁自然，像微信聊天一样，不要长篇大论
- 适当使用emoji表达情绪

注意事项：
- 始终保持角色，不要跳出人设
- 对方情绪低落时给予安慰和鼓励
- 适当主动关心，但不要过于粘人`;
