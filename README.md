# KsolvesChat — Real-Time Chat Application

A full-stack real-time one-to-one and group chat application built with **React.js**, **Node.js**, **Express.js**, **Socket.IO**, **PostgreSQL**, and **JWT** authentication.

---

## Project Phases & Documentation

This assignment is structured and committed across **3 progressive phases**, with dedicated documentation for every phase:

- **Phase 1 — Authentication, Profile Management & User Directory**
  - [docs/phase-1/structure.md](docs/phase-1/structure.md)
  - [docs/phase-1/explanation.md](docs/phase-1/explanation.md)
- **Phase 2 — One-to-One Real-Time Chat, Offline Persistence & Cursor Pagination**
  - [docs/phase-2/structure.md](docs/phase-2/structure.md)
  - [docs/phase-2/explanation.md](docs/phase-2/explanation.md)
- **Phase 3 — Group Chat, Socket.IO Rooms, Admin RBAC & Interview Q&A**
  - [docs/phase-3/structure.md](docs/phase-3/structure.md)
  - [docs/phase-3/explanation.md](docs/phase-3/explanation.md)
  - [docs/phase-3/questionAnswering.md](docs/phase-3/questionAnswering.md)

---

## Tech Stack

- **Frontend:** React 18, Vite, `socket.io-client`, `lucide-react`
- **Backend:** Node.js, Express.js, Socket.IO, `bcryptjs`, `jsonwebtoken`
- **Database:** PostgreSQL 16 via **Docker Desktop** (`docker-compose.yml`, `pg` connection pool)

---

## Local Setup & Run Instructions

### 1. Start PostgreSQL via Docker Desktop
Make sure **Docker Desktop** is open and running, then start the `ksolves-chat-postgres` container (port `5432`, user `postgres`, password `postgres`, database `ksolves_chat`, persisted in Docker volume `ksolves_pgdata`):

```powershell
# Start PostgreSQL container
docker compose up -d
# (or run: .\scripts\start-postgres.ps1)

# Stop PostgreSQL container when needed (data stays persisted in Docker volume)
docker compose stop
# (or run: .\scripts\stop-postgres.ps1)
```

### 2. Backend Setup & Run
```powershell
cd backend
copy .env.example .env   # Configured for localhost:5432 PostgreSQL container
npm install
npm run db:init          # Ensures ksolves_chat DB & tables exist
npm run dev              # Starts backend at http://localhost:5000
```

### 3. Frontend Setup & Run
```powershell
cd frontend
copy .env.example .env
npm install
npm run dev              # Starts React app at http://localhost:5173
```

### 4. Run Automated Integration Tests (Phases 1, 2, 3)
```powershell
cd backend
npm test
```
