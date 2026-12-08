# Phase 2 — Technical Explanation & Review Presentation Guide

## 1. What We Built in Phase 2
Phase 2 turns KsolvesChat into a **live, persistent One-to-One Real-Time Chat application** using Socket.IO and PostgreSQL.

---

## 2. Key Design Decisions to Explain to Your Senior

### A. Preventing Duplicate One-to-One Conversations (`direct_key`)
> "If Alice clicks Bob and Bob clicks Alice at the exact same millisecond, a naive `SELECT` followed by `INSERT` could create two separate 1-to-1 chats. To prevent that race condition at the database level, I compute a canonical `direct_key = min(userA, userB) + ':' + max(userA, userB)` with a `UNIQUE` constraint."

- Inside `startOrGetDirectConversation` (`conversationController.js`), we wrap creation in a SQL transaction (`BEGIN` / `COMMIT`) and use `ON CONFLICT (direct_key) DO UPDATE` so it is 100% atomic and idempotent.

### B. How Real-Time Messaging Works & Why Offline Messaging Works Naturally
1. **Socket.IO JWT Handshake (`socketManager.js`)**:
   - The React client passes the JWT in `io(API_URL, { auth: { token } })`.
   - `io.use(...)` middleware verifies the JWT *before* allowing the WebSocket connection.
2. **Personal User Rooms (`user:${userId}`)**:
   - On connection, each socket joins `user:${userId}`.
   - Multi-tab safety: `userSockets` (`Map<userId, Set<socketId>>`) tracks every open tab. A user is marked offline in PostgreSQL only when their **last** socket disconnects.
3. **Persistence-First Broadcast (`chatService.js`)**:
   - When a client emits `send_message`, the server **first** validates participation and `INSERT`s the message into PostgreSQL `messages`, then emits `new_message` to every participant's `user:${id}` room, and invokes the Socket.IO acknowledgement callback (`ack({ ok: true, message })`).
   - **Offline Users**: Because the message is committed to PostgreSQL first, if the recipient is offline (zero sockets in `user:${recipientId}`), nothing is lost — as soon as they log in or refresh, `GET /api/conversations` and `GET /api/messages/:id` load every message from PostgreSQL.

### C. Why Cursor-Based Pagination (`beforeId`) Instead of `OFFSET`
> "With `OFFSET`, if 5 new messages arrive while a user is scrolling up, page 2 shifts by 5 rows and returns duplicate messages. Cursor pagination (`WHERE id < beforeId ORDER BY id DESC LIMIT limit + 1`) is immune to new incoming messages and uses our `(conversation_id, id DESC)` index in $O(\log N)$ time."

- Fetching `limit + 1` rows tells us `hasMore` without running an expensive `SELECT COUNT(*)`.
- In `ChatWindow.jsx`, before prepending older messages, we record `prevScrollHeightRef.current = listRef.current.scrollHeight` and restore `el.scrollTop = el.scrollHeight - prevScrollHeightRef.current` in `useLayoutEffect` so the user's reading position never jumps!

### D. Latest Message in the Conversation List (`LEFT JOIN LATERAL`)
- In `GET /api/conversations`, PostgreSQL `LEFT JOIN LATERAL (... ORDER BY m.id DESC LIMIT 1)` efficiently fetches the single latest message for each conversation in one SQL query, and sorts the sidebar by `COALESCE(lm.created_at, c.updated_at) DESC`.
- When a live `new_message` arrives via Socket.IO, `DashboardPage.jsx` updates that conversation's preview and re-sorts it to the top of the sidebar immediately without re-fetching.

---

## 3. Demo Checklist for Phase 2
1. Open two browsers (e.g., Chrome normal + Incognito) logged in as Alice and Bob.
2. Alice clicks **Find Users** -> clicks Bob -> sends `"Hi Bob!"` -> Bob sees the new conversation and message instantly without refreshing.
3. Close Bob's browser (offline), have Alice send 3 messages, then log Bob back in -> Bob sees all 3 missed messages and latest-message preview.
4. Refresh the page and restart the Node.js backend -> all chat history persists in PostgreSQL.
5. With >30 messages, click **Load older messages** to show cursor pagination preserving scroll position.
