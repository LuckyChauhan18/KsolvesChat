# Phase 3 — Project Structure (Group Chat, Admin Permissions & Socket.IO Rooms)

## Overview
Phase 3 completes **KsolvesChat** by adding **multi-user Group Chats**, **Socket.IO room-based broadcasting**, **group administrator role-based permissions (RBAC)**, **member management (add/remove/promote/demote)**, **group details inspection**, and **safe leave-group behavior**.

---

## Files Added & Updated in Phase 3

```text
KsolvesChat/
├── docker-compose.yml                        # PostgreSQL 16 container config for Docker Desktop
├── README.md                                 # Full setup, architecture, and run guide
├── scripts/
│   ├── start-postgres.ps1                    # Helper script to start Docker PostgreSQL container
│   └── stop-postgres.ps1                     # Helper script to stop Docker PostgreSQL container
├── backend/
│   ├── src/
│   │   ├── app.js                            # Mounted /api/groups routes
│   │   ├── controllers/
│   │   │   └── groupController.js            # Group CRUD, member add/remove, role updates, leave logic
│   │   ├── routes/
│   │   │   └── groupRoutes.js                # /api/groups/*
│   │   ├── services/
│   │   │   └── chatService.js                # Routes group messages to io.to('group:<id>') rooms
│   │   └── socket/
│   │       └── socketManager.js              # Joins all user's group:<id> rooms on connect & room typing
│   └── tests/
│       └── phase3.test.js                    # Integration test for group chat, RBAC, rooms, and leave
├── frontend/
│   └── src/
│       ├── index.css                         # Added group modals, member picker, admin badges
│       ├── components/
│       │   ├── CreateGroupModal.jsx          # Multi-user picker + group name/description form
│       │   ├── GroupInfoModal.jsx            # View group info/members, admin controls, Leave Group
│       │   ├── Sidebar.jsx                   # Added "New Group Chat" button & Group badge
│       │   └── ChatWindow.jsx                # Added Group Info trigger & role subtitle in header
│       └── pages/
│           └── DashboardPage.jsx             # Live listeners for group_created, group_updated, group_removed
└── docs/
    └── phase-3/
        ├── structure.md                      # This file
        ├── explanation.md                    # Technical explanation & review guide for Phase 3
        └── questionAnswering.md              # 25 small & large interview/assessment Q&As
```

---

## REST API Endpoints (Phase 3)

| Method | Endpoint | Permission | Description |
|---|---|---|---|
| `POST` | `/api/groups` | Authenticated | Create group; creator becomes `admin`, selected users become `member` |
| `GET` | `/api/groups/:groupId` | Group Member | View group metadata and sorted member list with roles & online state |
| `PATCH` | `/api/groups/:groupId` | Group Admin | Update group `name` or `description` |
| `POST` | `/api/groups/:groupId/members` | Group Admin | Add a registered user to the group and join their sockets to `group:<id>` |
| `DELETE` | `/api/groups/:groupId/members/:userId` | Group Admin | Remove a member and evict their sockets from `group:<id>` |
| `PATCH` | `/api/groups/:groupId/members/:userId/role` | Group Admin | Promote/demote member (`admin` / `member`) with last-admin guard |
| `POST` | `/api/groups/:groupId/leave` | Group Member | Leave group; auto-promotes earliest member if last admin exits |

---

## Socket.IO Room Architecture (Phase 3)

- **On Socket Connect**: Backend queries `conversation_participants` for all `type = 'group'` conversations the user belongs to and calls `socket.join('group:' + groupId)`.
- **On Group Create / Add Member**: Backend runs `io.in('user:' + uid).socketsJoin('group:' + groupId)` so even already-open browser tabs immediately join the room without reconnecting.
- **On Member Remove / Leave**: Backend runs `io.in('user:' + uid).socketsLeave('group:' + groupId)` so the removed user stops receiving future group events immediately.
- **On Group Message / Typing**: Backend emits `new_message` to `io.to('group:' + conversationId)` and typing events via `socket.to('group:' + conversationId)`.

