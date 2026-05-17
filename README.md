# Virtual-buddy

AI 驱动的虚拟角色对话系统。每个角色有自己的性格、背景、日常生活和情绪，能通过文字和语音与用户进行沉浸式交互。

## 功能特性

### 多角色系统
- 5 个预设角色：小洛（温柔女友）、李白（诗仙）、杜甫（诗圣）、悟空（齐天大圣）、福尔摩斯（侦探）
- 支持自定义角色创建、编辑、删除
- 每个角色独立的性格、系统提示词、TTS 音色和风格

### 实时对话
- WebSocket 流式对话，逐字打字效果
- DeepSeek LLM 驱动
- 上下文记忆系统，按角色隔离

### 语音交互
- STT：SiliconFlow SenseVoiceSmall 语音转文字
- TTS 双引擎：MiMo（支持风格标签）+ Edge TTS（多音色）
- 情绪 TTS：LLM 自动输出情绪标签，映射到语音风格（开心/悲伤/生气/悄悄话/夹子音）
- 连续通话模式：自动循环 录音→识别→回复→播放

### 角色经历系统
- 后台定时用 LLM 为每个角色生成日常经历
- 角色背景档案（学校、专业、课表、社交关系等）
- 经历自动注入对话上下文，角色会自然提及自己的生活

### 场景背景切换
- LLM 自动检测当前对话场景（校园/咖啡厅/商城/图书馆/球场看台）
- CSS 渐变背景平滑过渡
- 支持手动场景选择

### UI 设计
- WeChat 风格绿色主题
- 侧边栏联系人列表
- 响应式布局，适配移动端
- 暗色模式支持
- 角色立绘展示

## 技术栈

| 层级 | 技术 |
|------|------|
| 前端 | React + TypeScript + Vite |
| 后端 | Express + WebSocket + TypeScript |
| 数据库 | SQLite (better-sqlite3) |
| LLM | DeepSeek API |
| TTS | MiMo + Edge TTS |
| STT | SiliconFlow SenseVoiceSmall |

## 项目结构

```
Virtual-buddy/
├── backend/
│   └── src/
│       ├── index.ts              # 服务入口
│       ├── ws/index.ts           # WebSocket 核心逻辑
│       ├── routes/
│       │   ├── characters.ts     # 角色 CRUD API
│       │   └── avatars.ts        # 头像上传 API
│       └── services/
│           ├── characterDb.ts    # 角色数据库 + 预设种子
│           ├── chat.ts           # 聊天历史管理
│           ├── llm.ts            # DeepSeek LLM 调用
│           ├── memory.ts         # 记忆存储与检索
│           ├── tts.ts            # TTS 双引擎
│           ├── stt.ts            # 语音识别
│           ├── experience.ts     # 角色经历生成
│           ├── mimoTts.ts        # MiMo TTS
│           └── edgeTts.ts        # Edge TTS
├── frontend/
│   └── src/
│       ├── App.tsx
│       ├── store/chatStore.tsx   # 状态管理
│       ├── api/
│       │   ├── ws.ts             # WebSocket 客户端
│       │   └── types.ts          # 类型定义
│       └── components/
│           ├── ChatInterface/    # 聊天主界面
│           ├── CharacterSelect/  # 角色选择
│           ├── CharacterManager/ # 角色管理
│           └── VoiceInput/       # 语音输入
└── README.md
```

## 快速开始

### 环境要求

- Node.js >= 18
- npm 或 yarn

### 安装

```bash
# 克隆项目
git clone https://github.com/wwcc0000904/Virtual-buddy.git
cd Virtual-buddy

# 安装后端依赖
cd backend && npm install

# 安装前端依赖
cd ../frontend && npm install
```

### 配置

在 `backend/` 目录下创建 `.env` 文件：

```env
DEEPSEEK_API_KEY=your_deepseek_api_key
SILICONFLOW_API_KEY=your_siliconflow_api_key
MIMO_API_KEY=your_mimo_api_key
```

### 启动

```bash
# 启动后端（默认端口 3001）
cd backend && npx tsx src/index.ts

# 启动前端（默认端口 5173）
cd frontend && npx vite
```

访问 http://localhost:5173 即可。

## API 接口

| 方法 | 路径 | 说明 |
|------|------|------|
| GET | `/characters` | 全量角色列表 |
| GET | `/characters/visible` | 可见角色列表 |
| GET | `/characters/:id` | 角色详情 |
| POST | `/characters` | 创建角色 |
| PUT | `/characters/:id` | 编辑角色 |
| DELETE | `/characters/:id` | 删除角色 |
| PATCH | `/characters/:id/visible` | 切换可见性 |
| GET | `/characters/:id/experiences` | 角色经历列表 |
| GET | `/voices` | 可用音色列表 |
| GET | `/styles` | 可用风格列表 |
| POST | `/avatars/upload` | 上传头像 |

WebSocket 连接：`ws://localhost:3001/ws`

## License

MIT
