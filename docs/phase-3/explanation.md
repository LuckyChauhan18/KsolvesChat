# Phase 3 — Technical Explanation & Review Presentation Guide

## 1. What We Built in Phase 3
Phase 3 implements **Group Chat with Socket.IO Rooms and Role-Based Administrator Permissions (RBAC)**, completing all functional requirements of the KsolvesChat assignment.

---

## 2. How to Explain Phase 3 to Your Senior

### A. Unified Data Model (`conversations` + `conversation_participants`)
> "Instead of duplicating message tables for private vs. group chats (`private_messages` and `group_messages`), I modeled both using a unified `conversations` table (`type = 'direct' | 'group'`) and a `conversation_participants` join table with a `role` column (`'admin' | 'member'`). That lets message storage, cursor pagination, and latest-message sidebar queries work identically for both 1-to-1 and group chats."

### B. How Socket.IO Rooms Power Group Chat
1. **Room Naming Convention**: Each group maps to a dedicated room `group:${conversationId}`, while each user also has a personal room `user:${userId}`.
2. **Joining Rooms Automatically**: When a user connects via Socket.IO (`socketManager.js`), the server queries all groups the user belongs to and joins their socket into each `group:${id}` room.
3. **Dynamic Room Membership (`socketsJoin` / `socketsLeave`)**:
   - When an admin adds Bob to a group, we call `io.in('user:' + bobId).socketsJoin('group:' + groupId)`. Even if Bob has 2 browser tabs open, **all** of Bob's active sockets join the group room instantly without refreshing!
   - Similarly, when an admin removes Bob or Bob leaves, `io.in('user:' + bobId).socketsLeave('group:' + groupId)` revokes his room access immediately so he cannot receive subsequent group messages.
4. **Broadcasting**: Sending a message in a group calls `io.to('group:' + conversationId).emit('new_message', enrichedMessage)`.

### C. Group Administrator Permissions & Edge-Case Guards
Every admin endpoint (`PATCH /api/groups/:groupId`, `POST .../members`, `DELETE .../members/:userId`, `PATCH .../role`) calls `requireAdmin(groupId, req.user.id)`, which checks `conversation_participants.role === 'admin'` in PostgreSQL and returns `403 Forbidden` for regular members.

**Important Edge Cases Handled:**
1. **Preventing Orphaned Groups (`leaveGroup`)**:
   - Inside a SQL transaction (`BEGIN` / `COMMIT`), if the last remaining admin leaves the group while other members are still present, the backend automatically promotes the earliest-joined member (`ORDER BY joined_at ASC`) to `'admin'` and broadcasts a system message.
   - If the last person leaves the group (0 members left), the group conversation is cleaned up (`DELETE FROM conversations`).
2. **Last-Admin Demotion Guard (`updateMemberRole`)**:
   - An admin cannot demote the sole remaining admin of a group (`400 Bad Request`).
3. **System Audit Messages**:
   - Group creation, adding/removing members, leaving, and admin auto-promotion insert `message_type = 'system'` rows into PostgreSQL so every member sees a transparent timeline inside the chat.

---

## 3. Demo Checklist for Phase 3
1. Click **New Group Chat**, enter a name, select 2+ users (e.g., Bob and Charlie), and create the group.
2. Open Bob's browser -> the new group appears in real time with the system message.
3. Send messages in the group -> all connected members receive them immediately via `group:<id>` Socket.IO room.
4. Open **Group Info**:
   - Show that the creator has the **Admin** badge and sees **Add Member**, **Make Admin**, **Remove**, and **Update Group Info** controls.
   - Show that a regular member opening **Group Info** only sees the member list and **Leave Group** (and if they try hitting the API directly, backend returns `403 Forbidden`).
5. Remove a member and demonstrate they disappear from the group and stop receiving new messages.
6. Have the admin click **Leave Group** -> show the next member automatically becomes **Admin**.
