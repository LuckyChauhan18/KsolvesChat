# Phase 1 — Project Structure (Auth, Profile & User Directory)

## Overview
Phase 1 establishes the full-stack foundation for **KsolvesChat**:
- **PostgreSQL** connection pool and automatic database/table initialization (`users` table).
- **Express.js** REST API with JWT authentication and `bcryptjs` password hashing.
- **React.js (Vite)** frontend with `AuthContext` session persistence, Sign In / Create Account screens, Profile modal, and searchable User Directory.

---

## Directory & File Structure

```text
KsolvesChat/
├── .gitignore
├── backend/
│   ├── .env.example
│   ├── package.json
│   └── src/
│       ├── app.js                        # Express app, CORS, JSON parser, route mounting, error handler
│       ├── server.js                     # Initializes DB schema then starts HTTP server
│       ├── config/
│       │   ├── db.js                     # PostgreSQL pg.Pool singleton & query helper
│       │   ├── initDb.js                 # Creates database if missing & executes schema.sql
│       │   └── schema.sql                # Phase 1 DDL: users table + search index
│       ├── controllers/
│       │   ├── authController.js         # register, login, logout handlers
│       │   └── userController.js         # getMyProfile, updateMyProfile, listUsers (?search=)
│       ├── middleware/
│       │   └── authMiddleware.js         # Verifies Bearer JWT and attaches req.user
│       ├── routes/
│       │   ├── authRoutes.js             # /api/auth/*
│       │   └── userRoutes.js             # /api/users/*
│       └── utils/
│           └── jwt.js                    # signToken() and verifyToken() helpers
├── frontend/
│   ├── .env.example
│   ├── index.html
│   ├── package.json
│   ├── vite.config.js
│   └── src/
│       ├── App.jsx                       # Auth gate (AuthPage vs DashboardPage)
│       ├── main.jsx                      # React root mount
│       ├── index.css                     # Global dark-theme design tokens and layout styles
│       ├── api/
│       │   └── apiClient.js              # Fetch wrapper attaching JWT Authorization header
│       ├── context/
│       │   └── AuthContext.jsx           # Auth state, token persistence, login/register/logout/profile
│       ├── components/
│       │   ├── Avatar.jsx                # Initials/image avatar + online status dot
│       │   ├── ProfileModal.jsx          # View & update name, bio, and avatar URL
│       │   └── UserDirectory.jsx         # Debounced live search & list of registered users
│       └── pages/
│           ├── AuthPage.jsx              # Sign In & Create Account tabs
│           └── DashboardPage.jsx         # Phase 1 workspace header + UserDirectory
└── docs/
    └── phase-1/
        ├── structure.md                  # This file
        └── explanation.md                # Architecture & presentation guide for Phase 1
```

---

## Database Schema (Phase 1)

### `users` Table
| Column | Type | Constraints | Purpose |
|---|---|---|---|
| `id` | `SERIAL` | `PRIMARY KEY` | Unique user identifier |
| `name` | `VARCHAR(100)` | `NOT NULL` | Display name |
| `email` | `VARCHAR(255)` | `UNIQUE NOT NULL` | Normalized lowercase login identifier |
| `password_hash` | `TEXT` | `NOT NULL` | `bcryptjs` salted password hash |
| `bio` | `VARCHAR(255)` | `DEFAULT '...'` | Short user status/bio |
| `avatar_url` | `TEXT` | `DEFAULT ''` | Optional profile image URL |
| `is_online` | `BOOLEAN` | `DEFAULT FALSE` | Online presence indicator |
| `last_seen` | `TIMESTAMPTZ` | `DEFAULT NOW()` | Last active timestamp |
| `created_at` | `TIMESTAMPTZ` | `DEFAULT NOW()` | Account creation time |
| `updated_at` | `TIMESTAMPTZ` | `DEFAULT NOW()` | Last profile/status update |

---

## REST API Endpoints (Phase 1)

| Method | Endpoint | Auth | Description |
|---|---|---|---|
| `GET` | `/api/health` | Public | Health check for backend service |
| `POST` | `/api/auth/register` | Public | Register user, hash password, issue JWT |
| `POST` | `/api/auth/login` | Public | Verify password, set `is_online = TRUE`, issue JWT |
| `POST` | `/api/auth/logout` | Bearer JWT | Set `is_online = FALSE`, update `last_seen` |
| `GET` | `/api/users/me` | Bearer JWT | Return current authenticated user profile |
| `PUT` | `/api/users/me` | Bearer JWT | Update `name`, `bio`, `avatar_url` |
| `GET` | `/api/users?search=` | Bearer JWT | List/search registered users excluding self |

