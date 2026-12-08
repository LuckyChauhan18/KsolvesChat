# Assessment Review — Questions & Answers (`questionAnswering.md`)

A curated set of **25 small (conceptual/quick) and large (architectural/deep-dive) questions** your senior reviewer may ask during the assessment walkthrough, along with clear answers grounded directly in this codebase.

---

## Part A: Quick & Conceptual Questions (Small Q&As)

### 1. Why did you use PostgreSQL instead of MongoDB or an in-memory store?
**Answer:** Chat data is highly relational: users belong to conversations/groups through `conversation_participants` (many-to-many with a `role` attribute), and messages reference both `conversations` and `users`. PostgreSQL gives us foreign keys (`ON DELETE CASCADE`), ACID transactions (for atomic conversation/group creation and safe leave-group admin promotion), and `UNIQUE` constraints like `direct_key`.

### 2. Why do we use `pg.Pool` instead of `pg.Client` for every API request?
**Answer:** Creating a new TCP + PostgreSQL handshake for every HTTP request adds latency and exhausts database connections under load. `pg.Pool` (`backend/src/config/db.js`) maintains a reusable pool of open connections and safely checks them out/returns them automatically.

### 3. How are passwords stored securely? Why `bcryptjs`?
**Answer:** Passwords are never stored in plaintext. During registration (`authController.js`), we hash passwords with `bcryptjs` using 10 salt rounds (`bcrypt.hash(password, 10)`). Bcrypt automatically generates a unique per-user random salt and uses a deliberately slow key-derivation function that resists brute-force/rainbow-table attacks. On login, `bcrypt.compare()` verifies the password in constant time.

### 4. What happens when a user registers with uppercase letters in their email (e.g., `Lucky@Email.com`)?
**Answer:** Both `register` and `login` normalize the email using `email.trim().toLowerCase()` before querying or inserting into PostgreSQL, preventing duplicate accounts caused by case differences.

### 5. How is JWT authentication handled for REST endpoints vs. Socket.IO?
**Answer:**
- **REST API (`authMiddleware.js`)**: Reads `Authorization: Bearer <token>`, verifies it with `jsonwebtoken.verify()`, queries the user from PostgreSQL, and attaches `req.user`.
- **Socket.IO (`socketManager.js`)**: The client passes `{ auth: { token } }` in the handshake. `io.use(...)` middleware validates the JWT *before* accepting the WebSocket connection and attaches `socket.user`.

### 6. Why does `logout` call an API endpoint (`POST /api/auth/logout`) if JWT is stateless?
**Answer:** Even though deleting the token from `localStorage` logs the client out immediately, the server still needs to update `is_online = FALSE` and `last_seen = NOW()` in PostgreSQL so other users see accurate presence status.

### 7. How do you prevent SQL injection in your backend?
**Answer:** Every SQL query uses PostgreSQL parameterized placeholders (`$1`, `$2`, ...) passed as a separate parameter array to `pool.query(sql, params)`. User input is never concatenated into SQL strings.

### 8. What is the difference between `401 Unauthorized` and `403 Forbidden` in your API?
**Answer:**
- `401 Unauthorized`: Missing, malformed, or expired JWT (`authMiddleware.js`).
- `403 Forbidden`: The user *is* authenticated, but lacks permission for the resource — for example, trying to read messages of a conversation they aren't a member of, or a regular group `'member'` calling an admin-only endpoint (`requireAdmin` in `groupController.js`).

### 9. How does user search avoid spamming the backend on every keystroke?
**Answer:** In `UserDirectory.jsx` (and `CreateGroupModal.jsx`), the search input triggers a `250ms` `setTimeout` debounce inside `useEffect` with cleanup (`clearTimeout`), so the API call (`GET /api/users?search=...`) only fires after the user pauses typing.

### 10. How do you keep the user logged in after refreshing the browser?
**Answer:** On mount, `AuthContext.jsx` reads `ksolves_token` from `localStorage` and calls `GET /api/users/me`. If valid, it restores `user` state; if expired or invalid, it clears `localStorage` and shows `AuthPage`.

### 11. What happens when a user sends a message to an offline user?
**Answer:** In `chatService.js`, the message is inserted into the PostgreSQL `messages` table **first**, before Socket.IO emission. If the recipient has no active sockets, the message remains safely persisted in PostgreSQL and loads automatically as soon as the recipient logs in or opens the conversation.

### 12. Why did you add a `message_type` column (`'text' | 'system'`)?
**Answer:** Group actions like `"Alice created group"`, `"Alice added Bob"`, or `"Bob left"` are stored in the same chronological `messages` table with `message_type = 'system'`, allowing the UI to render centered audit pills without mixing them up with user chat bubbles.

### 13. How does the typing indicator work without flooding the server?
**Answer:** On input change (`ChatWindow.jsx`), the client emits `typing` and sets a `1.2s` inactivity timeout to emit `stop_typing`. On the backend (`socketManager.js`), `socket.to('group:<id>')` (or `io.to('user:<pid>')` for direct chats) broadcasts the indicator only to the *other* participants, never back to the sender.

### 14. Why do you use `vite build` / `.env` variables like `VITE_API_URL`?
**Answer:** Hardcoding `http://localhost:5000` makes deployment harder. In Vite, environment variables prefixed with `VITE_` are exposed to the frontend bundle via `import.meta.env.VITE_API_URL`, allowing easy switching between local development and staging/production URLs.

### 15. How do you ensure database tables exist when someone clones the repo and runs the backend locally?
**Answer:** `backend/src/config/initDb.js` runs automatically on server startup (and via `npm run db:init`). It connects to PostgreSQL's `postgres` database, creates `ksolves_chat` if it doesn't exist yet, and executes `schema.sql` using idempotent `CREATE TABLE IF NOT EXISTS` and `CREATE INDEX IF NOT EXISTS` statements.

---

## Part B: Deep-Dive & Architectural Questions (Large Q&As)

### 16. Explain your complete database schema and why you combined 1-to-1 and group chats into `conversations`.
**Answer:**
Our schema has 4 tables:
1. `users`: Stores credentials (`password_hash`), profile (`name`, `bio`, `avatar_url`), and presence (`is_online`, `last_seen`).
2. `conversations`: Represents any chat thread with `type ('direct' | 'group')`, `name`, `description`, `created_by`, and `direct_key`.
3. `conversation_participants`: Join table linking `conversation_id` and `user_id` with `role ('admin' | 'member')` and `joined_at`, constrained by `UNIQUE(conversation_id, user_id)`.
4. `messages`: Stores `conversation_id`, `sender_id`, `content`, `message_type`, and `created_at`, indexed on `(conversation_id, id DESC)`.

**Why unify them?** Because 90% of chat operations — fetching conversation lists, rendering latest message previews, paginating message history, and sending messages — behave identically for both 1-to-1 and group chats. Separating them would duplicate message tables, pagination endpoints, and frontend rendering logic.

### 17. How do you prevent duplicate 1-to-1 conversations if two users message each other at the exact same time?
**Answer:**
If Alice and Bob click "Start Chat" simultaneously, a naive `SELECT` followed by `INSERT` has a race condition that creates two conversations.
We solve this at the database layer using a canonical `direct_key`:
```js
const directKey = `${Math.min(userA, userB)}:${Math.max(userA, userB)}`;
```
Because `conversations.direct_key` has a `UNIQUE` constraint and `startOrGetDirectConversation` wraps the lookup/insert inside a SQL transaction (`BEGIN` / `COMMIT`) using `ON CONFLICT (direct_key) DO UPDATE`, PostgreSQL guarantees at most one 1-to-1 conversation can ever exist between any pair of users.

### 18. Walk through the end-to-end lifecycle of sending and receiving a real-time message.
**Answer:**
1. **Client Emit**: In `ChatWindow.jsx`, submitting the form calls `socket.emit('send_message', { conversationId, content }, ack)`.
2. **Server Auth & Validation**: `socketManager.js` uses `socket.user.id` (verified during the JWT handshake — never trusting a client-sent `senderId`).
3. **Persistence (`chatService.js`)**: Checks that `socket.user.id` is in `conversation_participants`, inserts the row into `messages`, updates `conversations.updated_at`, and enriches the row with sender name/email/avatar.
4. **Targeted Broadcast**:
   - For `'group'` chats: `io.to('group:' + conversationId).emit('new_message', enrichedMessage)`.
   - For `'direct'` chats: emits to `user:${participantId}` for both participants.
5. **Acknowledgement & UI Sync**: Server invokes `ack({ ok: true, message })` back to the sender. Both `ChatWindow.jsx` (deduplicating by `msg.id`) and `DashboardPage.jsx` (updating the sidebar's `last_message_content` and re-sorting conversations to the top) react immediately without any page refresh.

### 19. Why did you implement cursor-based pagination (`beforeId`) instead of `LIMIT / OFFSET`?
**Answer:**
With `OFFSET` pagination (`OFFSET 30 LIMIT 30`), if 5 new messages arrive while a user is reading page 1, requesting page 2 shifts all row positions by 5 — causing 5 duplicate messages to appear.
Instead, we use **keyset/cursor pagination** (`GET /api/messages/:conversationId?limit=30&beforeId=<oldestLoadedId>`):
- SQL query: `WHERE m.conversation_id = $1 AND m.id < $2 ORDER BY m.id DESC LIMIT $3` (fetching `limit + 1` rows).
- Because `id` is monotonically increasing and indexed with `(conversation_id, id DESC)`, PostgreSQL performs an index range scan in $O(\log N)$ time regardless of how deep the history is, and new incoming messages never shift older cursors.
- Fetching `limit + 1` lets us determine `hasMore = rows.length > limit` without running a separate `COUNT(*)` query.
- On the frontend (`ChatWindow.jsx`), `useLayoutEffect` restores `el.scrollTop = el.scrollHeight - prevScrollHeightRef.current` so prepending older messages does not cause the scroll position to jump.

### 20. How do you handle a user who has multiple browser tabs open at the same time?
**Answer:**
In `socketManager.js`, we maintain `userSockets = new Map()` mapping `userId -> Set<socketId>`.
- When Tab 1 connects, `Set` goes from 0 -> 1 (`wasOffline = true`), so we set `is_online = TRUE` in PostgreSQL and broadcast `user_status_changed`.
- When Tab 2 connects, `Set` goes from 1 -> 2 (`wasOffline = false`), so we don't emit duplicate online events.
- Both tabs join `user:${userId}` and all `group:${groupId}` rooms, so messages stay in sync across tabs.
- Only when the **last** tab closes (`sockets.size === 0`) do we mark `is_online = FALSE` and broadcast offline status.

### 21. How do Socket.IO rooms work for Group Chat, especially when members are added or removed live?
**Answer:**
- **Initial Connect**: When a user connects, `socketManager.js` queries `conversation_participants` for their `'group'` conversations and joins `socket.join('group:' + groupId)`.
- **Live Member Addition**: When an admin adds a user via `POST /api/groups/:groupId/members`, the server calls `io.in('user:' + targetUserId).socketsJoin('group:' + groupId)` and emits `group_created` to `user:${targetUserId}`. All open tabs for that user immediately join the group room and see the group in their sidebar.
- **Live Member Removal / Leave**: When removed or leaving, the server calls `io.in('user:' + targetUserId).socketsLeave('group:' + groupId)` and emits `group_removed`. Their sockets immediately leave the room so they stop receiving future messages and the group disappears from their UI.

### 22. How are Group Administrator permissions enforced, and what happens if the admin leaves the group?
**Answer:**
- **RBAC Enforcement**: Permissions are never only hidden in React UI; every privileged backend endpoint (`PATCH /api/groups/:groupId`, `POST .../members`, `DELETE .../members/:userId`, `PATCH .../role`) runs `requireAdmin(groupId, req.user.id)`, querying `conversation_participants.role` in PostgreSQL and rejecting non-admins with `403 Forbidden`.
- **Last-Admin Guard**: `updateMemberRole` prevents demoting the sole remaining admin.
- **Safe `leaveGroup` Transaction**: Inside `BEGIN` / `COMMIT`, we delete the leaving user's row. If remaining members exist and none has `role = 'admin'`, we automatically promote the earliest-joined remaining member (`ORDER BY joined_at ASC LIMIT 1`) to `'admin'` and post a system message. If zero members remain, we delete the empty group conversation.

### 23. How do you efficiently fetch the latest message for every conversation in the sidebar?
**Answer:**
Instead of an $N+1$ query loop (fetching conversations and then firing 1 query per conversation for its latest message), `listMyConversations` uses PostgreSQL **`LEFT JOIN LATERAL`**:
```sql
LEFT JOIN LATERAL (
  SELECT m.id, m.content, m.message_type, m.created_at, m.sender_id
  FROM messages m
  WHERE m.conversation_id = c.id
  ORDER BY m.id DESC
  LIMIT 1
) lm ON TRUE
```
Combined with the `(conversation_id, id DESC)` index, PostgreSQL resolves the latest message for every conversation in a single query, and sorts the sidebar by `COALESCE(lm.created_at, c.updated_at) DESC`.

### 24. What happens if the Node.js server restarts or crashes mid-session?
**Answer:**
1. **Data & History**: All users, groups, memberships, and messages live in local PostgreSQL, so zero chat history or group memberships are lost on server restart.
2. **Client Reconnection**: `socket.io-client` automatically reconnects with exponential backoff when the Node server comes back up. During the reconnect handshake, `socketManager.js` re-verifies the JWT, re-joins `user:${id}` and all `group:${id}` rooms, and `ChatWindow` / `DashboardPage` remain synced.

### 25. If this application needed to scale to 100,000 concurrent users across multiple Node.js instances, what would you change?
**Answer:**
1. **Socket.IO Redis Adapter**: Add `@socket.io/redis-adapter` backed by Redis Pub/Sub so `io.to('group:123').emit(...)` on Server A reaches sockets connected to Server B.
2. **Externalize `userSockets` Presence**: Move the in-memory `userSockets` Map into Redis (`SADD` / `SCARD` per `userId`) so multi-tab presence is shared across all backend instances.
3. **Database Scaling**: Add connection pooling with PgBouncer, read replicas for heavy history reads, and consider partitioning `messages` by `created_at` or `conversation_id` as rows grow into the tens of millions.
4. **Refresh Tokens & Rate Limiting**: Add short-lived access tokens + refresh tokens, plus Express/Socket rate limiting to prevent message spam.
