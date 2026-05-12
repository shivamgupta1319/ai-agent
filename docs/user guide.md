# User Guide: AgentSystem

Welcome to **AgentSystem**, an autonomous developer agent platform built with a high-performance monorepo architecture.

## 🚀 Quick Start

### 1. Environment Setup

Create a `.env` file in the root directory (based on `.env.example`):

```env
OPENROUTER_API_KEY=your_key_here
REDIS_HOST=redis
QDRANT_URL=http://qdrant:6333
```

### 2. Launch with Docker

The entire system is containerized for stability and isolation.

```bash
docker-compose -f docker/docker-compose.yml up -d
```

### 3. Access the UI

- **Frontend Dashboard:** [http://localhost:3000](http://localhost:3000)
- **API Gateway:** [http://localhost:3001](http://localhost:3001)
- **Queue Monitor (Bull Board):** [http://localhost:3001/admin/queues](http://localhost:3001/admin/queues)

---

## 🏗️ System Architecture

- **Web (Next.js):** Real-time dashboard using Socket.io to stream agent logs.
- **API (Fastify):** Gateway that handles task enqueuing and event distribution.
- **Worker (Node.js):** The "brain" that executes agent logic and tool calls.
- **Redis:** Used for task queues (BullMQ) and real-time Pub/Sub communication.
- **Qdrant:** Vector database for the agent's long-term memory.

---

## 🛠️ Key Features & Troubleshooting

### Real-time Log Streaming

If the UI stays in a "pending" state:

1. Ensure the **Worker** is running (`docker logs docker_worker_1`).
2. Check the **API** logs (`docker logs docker_api_1`) to verify "Forwarding log to UI" messages.
3. Verify that your **OpenRouter API Key** is valid and has credits.

### Agent Failure: "No object generated"

If you see this in the logs, it means the LLM (DeepSeek) failed to return a valid structured plan. This can happen if the goal is too ambiguous or if there are provider-side timeouts.

- **Fix:** Try refining your goal or checking the [OpenRouter Status](https://openrouter.ai/status).

### Queue Management

Use the **Bull Board** at `http://localhost:3001/admin/queues` to:

- Monitor active/waiting tasks.
- Retry failed jobs.
- Clear the queue if the system becomes overloaded.

---

## 📂 Project Structure

- `apps/`: UI, API, and Worker applications.
- `packages/`: Shared logic for Agents, AI, Memory, Tools, and Shared utilities.
- `docker/`: Deployment configurations.
- `docs/`: Technical documentation and architectural deep-dives.
