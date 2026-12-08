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
- **Database:** Local PostgreSQL 17 (`pg` connection pool)

---

## Local Setup & Run Instructions

### 1. Ensure Local PostgreSQL Is Running
Local PostgreSQL 17 is configured at `C:\Users\Lucky\PostgreSQL\data` on port `5432` (user: `postgres`, password: `postgres`).

```powershell
# Start local PostgreSQL if not already running:
.\scripts\start-postgres.ps1

# Stop local PostgreSQL when needed:
.\scripts\stop-postgres.ps1
```

### 2. Backend Setup & Run
```powershell
cd backend
copy .env.example .env   # Already configured for local PostgreSQL
npm install
npm run db:init          # Creates ksolves_chat DB & tables if not present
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
