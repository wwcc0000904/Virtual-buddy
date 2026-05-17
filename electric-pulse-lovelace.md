# Virtual-buddy - 网页版技术方案

## 一、技术架构

```
┌─────────────────────────────────────────────────────────┐
│                     前端 (React + TS)                    │
│   角色形象 │ 对话界面 │ 语音输入 │ 用户设置              │
└──────────────────┬──────────────────────────────────────┘
                   │ 一路 WebSocket（SSE帧格式）
┌──────────────────▼──────────────────────────────────────┐
│                    后端 (Node.js)                       │
│   对话管理 │ 记忆存储 │ 角色人格 │ 音频处理              │
└────┬────────────┬────────────┬──────────────┬────────────┘
     │            │            │              │
┌────▼────┐  ┌─────▼─────┐ ┌───▼───┐  ┌──────▼──────┐
│DeepSeek │  │EdgeTTS(主)│ │MiMo-  │  │sqlite-vec  │
│   V4    │  │+MiMo-TTS  │ │ ASR   │  │ (记忆向量) │
│        │  │(增强,限时)│ │+Silero│  │ 零依赖纯C  │
└─────────┘  └───────────┘ └───────┘  └─────────────┘
```

## 二、技术选型

| 模块 | 技术选型 | 说明 |
|------|---------|------|
| 前端 | Vite + React + TypeScript | CRA 已弃用，Vite 为主流 |
| 后端 | Express / Fastify | 轻量 |
| 实时通信 | **一路 WebSocket** | 统一承载 SSE 流式帧 |
| **LLM** | **DeepSeek V4** | `deepseek-v4-flash`（速度）或 `deepseek-v4-pro`（性能） |
| **ASR** | **MiMo-V2.5-ASR** | 开源本地 + **Silero VAD**（打断） |
| **TTS** | **Edge TTS**（主） | 永久免费，稳定可靠 |
| **TTS增强** | **MiMo-T2.5-TTS API**（限时） | 免费期间启用，支持情绪控制 |
| 记忆 | **SQLite + sqlite-vec** | 零依赖纯 C，10 亿向量毫秒级 |
| 嵌入模型 | sentence-transformers | 本地计算向量 |

### DeepSeek V4 API 信息
- **Base URL**: `https://api.deepseek.com`
- **模型**: `deepseek-v4-flash`（速度优先）或 `deepseek-v4-pro`（性能优先+Thinking）
- **协议**: OpenAI SDK 兼容
- **上下文**: 1M tokens
- **Python 调用**:
  ```python
  client = OpenAI(api_key=os.environ["DEEPSEEK_API_KEY"], base_url="https://api.deepseek.com")
  client.chat.completions.create(model="deepseek-v4-flash", messages=[...])
  ```

## 三、开发阶段

### Phase 0：搭通最简链路（Day 1）⚡ **最重要**
**目标：30 分钟内跑通 Hello World，确认环境正常**

- [ ] 后端：`express` 起服务，`/health` 返回 `{ status: "ok" }`
- [ ] 前端：`npm create vite@latest frontend -- --template react-ts`，调 `/health`，显示结果
- [ ] 验证：Node.js 能跑、端口不冲突、前后端能通信
- [ ] **卡住立刻解决，不带问题上 Phase 1**

### Phase 1：对话核心（Week 1）
- [ ] 项目脚手架（React + Express + socket.io）
- [ ] WebSocket 一路打通（承载 SSE 帧）
- [ ] DeepSeek API 对接（先确认模型名和端点）
- [ ] 基础对话 UI + 流式输出
- [ ] 上下文窗口：固定 10 轮（后续优化）

### Phase 2：语音链路（Week 2）
- [ ] 麦克风录音（WebRTC MediaRecorder）
- [ ] MiMo-ASR 接入（Python FastAPI 服务）
- [ ] Silero VAD 接入（本地，打断检测）
- [ ] MiMo-TTS 接入（限时免费）
- [ ] 流式播放（边生成边播）
- [ ] 打断支持（VAD 检测 → 停止 TTS → 重新 ASR）

### Phase 3：记忆系统（Week 3）
- [ ] SQLite + sqlite-vec 部署
- [ ] 对话向量入库（sentence-transformers）
- [ ] 记忆检索（相关性匹配）
- [ ] 用户画像存储（SQLite）
- [ ] 记忆注入 Prompt

> **TODO**: 长对话上下文管理策略（滑动窗口 / 总结压缩）— Phase 3 后期处理

### Phase 4：人格与体验（Week 4）
- [ ] System Prompt 人格模板
- [ ] 情绪状态管理
- [ ] 主动问候机制
- [ ] 关系阶段递进
- [ ] 角色形象 UI（Live2D / 静态立绘）

## 四、项目结构

```
electric-girlfriend/
├── frontend/                    # React 前端
│   ├── src/
│   │   ├── components/
│   │   │   ├── ChatInterface/  # 对话界面
│   │   │   ├── Avatar/        # 角色形象
│   │   │   ├── VoiceInput/    # 语音输入
│   │   │   └── Settings/      # 设置面板
│   │   ├── hooks/             # 业务逻辑
│   │   ├── store/             # 状态管理
│   │   ├── api/               # WebSocket 封装
│   │   └── App.tsx
│   └── package.json
│
├── backend/                    # Node.js 后端
│   ├── src/
│   │   ├── routes/            # 路由
│   │   ├── services/         # 核心服务
│   │   │   ├── llm.ts        # DeepSeek
│   │   │   ├── tts.ts        # MiMo-TTS + EdgeTTS备
│   │   │   └── memory.ts     # 记忆
│   │   ├── ws/               # WebSocket（含SSE帧）
│   │   └── index.ts
│   ├── asr/                   # MiMo-ASR Python 服务
│   ├── vad/                   # Silero VAD
│   ├── .env                  # API Keys
│   └── package.json
│
└── README.md
```

## 五、关键接口设计

### WebSocket 统一帧格式（一路连接）

```javascript
// 客户端 → 服务端：发送消息
{ "type": "chat", "message": "今天心情不好", "sessionId": "xxx" }
{ "type": "voice", "audio": "[base64]", "format": "webm" }
{ "type": "interrupt" }  // 用户打断

// 服务端 → 客户端：流式回复
{ "type": "text", "content": "怎", "done": false, "chunkId": 1 }
{ "type": "text", "content": "么", "done": false, "chunkId": 2 }
{ "type": "text", "content": "啦？", "done": true, "chunkId": 3 }
{ "type": "audio", "url": "/audio/xxx.mp3", "emotion": "happy" }
{ "type": "status", "code": "thinking" | "speaking" | "listening" }
{ "type": "error", "message": "连接超时，请重试" }
```

> 对话流式输出 + 语音播放 + 打断 + 状态同步，全走这一路 WebSocket，不开第二路连接。

## 六、成本估算（月）

| 项目 | 方案 | 月成本 |
|------|------|--------|
| DeepSeek V4 | ¥0.001/千tokens | ¥5-30（按量付费） |
| MiMo-TTS | 免费期已结束 | **主力已是 Edge TTS，MiMo-TTS 保留为情绪增强选项** |
| MiMo-ASR | 本地运行 | ¥0 |
| sqlite-vec | 本地运行 | ¥0 |
| 服务器 | **本地电脑** | ¥0 |
| **合计** | | **¥5-30/月** |

> ⚠️ 重度使用（每天几十轮长对话）可能接近 ¥30，建议加用量日志监控。

## 七、风险与备选

| 风险 | 应对 |
|------|------|
| DeepSeek V4 服务不稳定 | 降级 deepseek-chat（V3），或通义千问备选 |
| MiMo-TTS 免费期结束 | **主力已是 Edge TTS，MiMo-TTS 仅作情绪增强备选** |
| MiMo-ASR 本地部署复杂 | 降级 Whisper（pip install 一行） |
| 对话上下文超出 1M 限制 | 滑动窗口（Phase 3 后期处理） |
| Token 费用超支 | 用量日志 + 每月上限提醒 |

## 八、启动检查清单

- [ ] DeepSeek API Key 到位，确认模型名和端点
- [ ] Node.js 18+ 安装
- [ ] Python 3.10+ 安装
- [ ] MiMo 开放平台账号注册（拿 TTS API Key）
- [ ] 麦克风测试正常
