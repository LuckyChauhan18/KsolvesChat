# Phase 2 — Project Structure (One-to-One Real-Time Chat & Paginated History)

## Overview
Phase 2 adds **bidirectional one-to-one real-time messaging**, **offline message persistence**, **cursor-based message pagination**, **latest-message conversation previews**, and **live online/typing indicators** using Socket.IO and PostgreSQL.

---

## Files Added & Updated in Phase 2

```text
KsolvesChat/
├── backend/
│   └── src/
│       ├── app.js                            # Mounted /api/conversations & /api/messages
│       ├── server.js                         # Attached Socket.IO server to HTTP server
│       ├── config/
│       │   └── schema.sql                    # Added conversations, conversation_participants, messages tables + indexes
│       ├── services/
│       │   └── chatService.js                # Shared message persistence, membership check, and Socket.IO broadcast
│       ├── controllers/
│       │   ├── conversationController.js     # listMyConversations (with LATERAL latest message) & startOrGetDirectConversation
│       │   └── messageController.js          # Cursor-paginated getMessages & REST sendMessage fallback
│       ├── routes/
│       │   ├── conversationRoutes.js         # GET /api/conversations, POST /api/conversations/direct
│       │   └── messageRoutes.js              # GET /api/messages/:conversationId, POST /api/messages/:conversationId
│       └── socket/
│           └── socketManager.js              # JWT-authenticated Socket.IO server, presence tracking, typing & send_message
├── frontend/
│   ├── package.json                          # Added socket.io-client
│   └── src/
│       ├── App.jsx                           # Wrapped authenticated app in SocketProvider
│       ├── index.css                         # Added 2-pane workspace, conversation list, and message bubble styles
│       ├── context/
│       │   └── SocketContext.jsx             # Manages authenticated Socket.IO client lifecycle
│       ├── utils/
│       │   └── formatTime.js                 # Timestamp formatters for messages and conversation previews
│       ├── components/
│       │   ├── Sidebar.jsx                   # Chats list with latest message preview + Find Users tab
│       │   └── ChatWindow.jsx                # Real-time messages, typing indicator, and Load Older pagination
│       └── pages/
│           └── DashboardPage.jsx             # Coordinates Sidebar, ChatWindow, and live Socket.IO events
└── docs/
    └── phase-2/
        ├── structure.md                      # This file
        └── explanation.md                    # Technical explanation & review talking points for Phase 2
```

---

## Database Schema Additions (Phase 2)

1. **`conversations`**
   - `id`, `type` (`'direct' | 'group'`), `name`, `description`, `created_by`, `direct_key` (`UNIQUE`, stores `"minId:maxId"` for 1-to-1 chats), `created_at`, `updated_at`.
2. **`conversation_participants`**
   - `id`, `conversation_id` (FK -> `conversations`), `user_id` (FK -> `users`), `role` (`'admin' | 'member'`), `joined_at`, `UNIQUE(conversation_id, user_id)`.
3. **`messages`**
   - `id`, `conversation_id` (FK -> `conversations`), `sender_id` (FK -> `users`), `content`, `message_type` (`'text' | 'system'`), `created_at`.
   - Indexed on `(conversation_id, id DESC)` for fast cursor pagination and latest-message lookup.

---

## Socket.IO Events (Phase 2)

| Event | Direction | Payload | Purpose |
|---|---|---|---|
| `send_message` | Client -> Server | `{ conversationId, content }, ack` | Persist message to PostgreSQL & broadcast to participants |
| `new_message` | Server -> Client | Enriched message object | Real-time delivery to active conversation & sidebar preview |
| `conversation_created` | Server -> Client | Conversation summary | Immediately shows new incoming 1-to-1 chat in recipient sidebar |
| `typing` / `stop_typing` | Client -> Server | `{ conversationId }` | Broadcasts typing state to other participants |
| `user_typing` / `user_stop_typing` | Server -> Client | `{ conversationId, userId, userName }` | Displays live typing indicator in chat header |
| `user_status_changed` | Server -> Client | `{ userId, is_online, last_seen }` | Updates online status dots in real time |
