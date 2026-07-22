# 扫地机器人智能客服系统

这是一个基于 RAG + Agent 架构的智能客服系统，支持多用户对话和记忆存储。

## 技术栈

### 后端
- FastAPI - 现代化的 Python Web 框架
- SQLAlchemy - ORM 数据库操作
- SQLite - 轻量级数据库
- LangChain - Agent 框架
- JWT - 用户认证

### 前端
- React 18 + TypeScript
- Vite - 构建工具
- Axios - HTTP 客户端

## 项目结构

```
rag+agent/
├── agent/              # Agent 相关代码
├── rag/                # RAG 服务
├── backend/            # FastAPI 后端
│   ├── main.py        # API 主文件
│   ├── database.py    # 数据库模型
│   ├── schemas.py     # Pydantic 模型
│   ├── auth.py        # 认证逻辑
│   └── requirements.txt
├── frontend/           # React 前端
│   ├── src/
│   │   ├── App.tsx
│   │   ├── Chat.tsx
│   │   ├── Login.tsx
│   │   ├── AuthContext.tsx
│   │   └── api.ts
│   └── package.json
└── data/              # 知识库数据
```

## 安装和运行

### 后端

1. 安装依赖：
```bash
cd backend
pip install -r requirements.txt
```

2. 启动后端服务：
```bash
python main.py
```

后端将在 http://localhost:18010 运行

### 前端

1. 安装依赖：
```bash
cd frontend
npm install
```

2. 启动开发服务器：
```bash
npm run dev
```

前端将在 http://localhost:5173 运行

## 功能特性

- 用户注册和登录
- 多用户支持
- 对话历史管理
- 实时流式响应
- RAG 知识库检索
- Agent 工具调用
- 对话记忆存储

## API 文档

启动后端后，访问 http://localhost:18010/docs 查看自动生成的 API 文档。

## 数据库

系统使用 SQLite 数据库，包含以下表：
- users - 用户信息
- conversations - 对话记录
- messages - 消息记录
- user_memories - 用户长期记忆

数据库文件会自动创建在 `chroma_db/chatbot.db`，RAG 向量库文件统一保存在 `chroma_db/`。旧位置迁移出来的数据库会保留在 `chroma_db/legacy_databases/` 作为备份。
