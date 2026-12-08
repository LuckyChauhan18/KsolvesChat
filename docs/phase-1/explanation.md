# Phase 1 — Technical Explanation & Review Presentation Guide

## 1. What We Built in Phase 1
Phase 1 delivers a complete **User Authentication, Profile Management, and Registered User Directory** system backed by local PostgreSQL, Express.js, JWT, and React.js.

---

## 2. How to Explain Phase 1 to Your Senior

### A. Architecture & Separation of Concerns
> "I structured the backend using a clean **Routes -> Middleware -> Controllers -> Database Pool** pattern so business logic is separated from HTTP routing, and database queries use parameterized SQL via `pg.Pool` to prevent SQL injection."

- **`src/config/db.js`**: Creates a reusable PostgreSQL connection pool (`pg.Pool`) instead of opening/closing a new TCP connection on every HTTP request.
- **`src/config/initDb.js`**: On startup, connects to the default `postgres` maintenance database, checks `pg_database`, creates `ksolves_chat` if missing, and runs `schema.sql` idempotently (`CREATE TABLE IF NOT EXISTS`).
- **`src/middleware/authMiddleware.js`**: Protects private routes by reading `Authorization: Bearer <token>`, verifying the signature with `jsonwebtoken`, and querying the latest user record from PostgreSQL into `req.user`.

### B. Password Security & JWT Flow
1. **Registration (`POST /api/auth/register`)**:
   - Normalizes email (`trim().toLowerCase()`) so `User@Mail.com` and `user@mail.com` cannot create duplicate accounts.
   - Hashes the password using `bcryptjs` with **10 salt rounds** (`bcrypt.hash(password, 10)`). Plaintext passwords are never stored or returned (`RETURNING` clause explicitly excludes `password_hash`).
   - Issues a signed JWT containing `{ userId, email }` with a 7-day expiration.
2. **Login (`POST /api/auth/login`)**:
   - Fetches the user by email and compares the candidate password against `password_hash` using `bcrypt.compare()` (constant-time comparison).
   - Updates `is_online = TRUE` and `last_seen = NOW()` in PostgreSQL, then returns the user object and JWT.
3. **Logout (`POST /api/auth/logout`)**:
   - Updates `is_online = FALSE` and `last_seen = NOW()` on the server, while the React client removes `ksolves_token` from `localStorage` and resets `AuthContext`.
   - *Key talking point*: JWTs are stateless, so deleting the token on the client ends the session immediately, while calling `/api/auth/logout` ensures presence (`is_online`) is accurately updated in PostgreSQL.

### C. Profile Management & User Search
- **Profile Update (`PUT /api/users/me`)**: Uses PostgreSQL `COALESCE($1, name)` so partial updates only overwrite fields explicitly provided by the client.
- **User Search (`GET /api/users?search=...`)**: Uses case-insensitive PostgreSQL `ILIKE` with parameterized `%search%` wildcards and excludes the currently logged-in user (`WHERE id != $1`).
- **Frontend Debouncing (`UserDirectory.jsx`)**: Uses a `250ms` `setTimeout` debounce inside `useEffect` so typing in the search bar does not fire an API call on every single keystroke.

### D. Session Persistence Across Page Refreshes (`AuthContext.jsx`)
- When React mounts, `AuthContext` checks `localStorage.getItem('ksolves_token')`.
- If a token exists, it calls `GET /api/users/me` to validate the token against PostgreSQL and hydrate the latest profile data.
- If the token is expired or invalid, it clears `localStorage` and falls back to `AuthPage`.

---

## 3. Demo Checklist for Phase 1
1. Register two users (`Alice` and `Bob`) via the Create Account tab.
2. Show `users` rows in PostgreSQL (passwords are `$2a$10$...` bcrypt hashes, never plaintext).
3. Refresh the browser — demonstrate the session stays logged in via `localStorage` JWT + `/api/users/me`.
4. Open the Profile modal, update `bio` or `name`, save, and refresh to confirm persistence.
5. Search for `Bob` in the User Directory and show live filtered results.
6. Logout and confirm `is_online` changes to `false`.

