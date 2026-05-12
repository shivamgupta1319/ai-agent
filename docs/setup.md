# 🚀 Getting Started — Setup & Run Guide

This guide will help you get the full autonomous agent system running on your local machine.

## 📋 Prerequisites

Ensure you have the following installed:
- **Node.js**: v20 or later
- **pnpm**: v9 or later (`npm install -g pnpm`)
- **Docker & Docker Compose**: For Redis and Qdrant
- **OpenRouter API Key**: Get a free key at [openrouter.ai](https://openrouter.ai)

---

## 🛠️ Step 1: Infrastructure Setup

The system relies on **Redis** (for task queues and working memory) and **Qdrant** (for long-term vector memory).

```bash
# Navigate to the project root and start the containers
docker compose -f docker/docker-compose.yml up -d
```

Verify they are running:
- **Redis**: `localhost:6379`
- **Qdrant**: `http://localhost:6333`

---

## 🔑 Step 2: Environment Configuration

Copy the example environment file and add your API keys.

```bash
cp .env.example .env
```

Open `.env` and configure:
- `OPENROUTER_API_KEY`: Your key for reasoning models.
- `USE_QUEUE`: Set to `true` for production-like background processing (requires `@agent-system/worker` to be running). Set to `false` for simpler inline execution.

---

## 🏃 Step 3: Running the Application

This is a monorepo. You need to run three main components. You can open three terminal tabs:

### 1. The API Gateway (Producer)
This handles REST requests, manages WebSocket logs, and enqueues jobs.
```bash
pnpm --filter @agent-system/api dev
```
- **URL**: `http://localhost:3001`
- **Queue Monitor**: `http://localhost:3001/admin/queues`

### 2. The Agent Worker (Consumer)
This process picks up jobs from the queue and executes the agents. Only needed if `USE_QUEUE=true`.
```bash
pnpm --filter @agent-system/worker dev
```

### 3. The Web Frontend (UI)
The dashboard where you input goals and watch logs.
```bash
pnpm --filter web dev
```
- **URL**: `http://localhost:3000`

---

## 📊 Monitoring & Health

- **System Health**: [http://localhost:3001/health](http://localhost:3001/health)
- **Background Jobs**: [http://localhost:3001/admin/queues](http://localhost:3001/admin/queues)
- **Vector DB Dashboard**: [http://localhost:6333/dashboard](http://localhost:6333/dashboard)

---

## 💡 Troubleshooting

- **Redis Connection**: If the API fails to start, ensure Docker is running and `REDIS_HOST` in `.env` matches your setup.
- **Module Not Found**: We use direct source resolution for dev. If you see errors about `dist/`, ensure your package entry points point to `src/index.ts` or run `pnpm build`.
- **Port Conflict**: If port 3000 or 3001 is taken, you can change them in `.env`.
