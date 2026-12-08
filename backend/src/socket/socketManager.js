const { Server } = require('socket.io');
const { verifyToken } = require('../utils/jwt');
const db = require('../config/db');
const {
  createAndBroadcastMessage,
  isConversationParticipant,
  getConversationParticipantIds,
} = require('../services/chatService');

// Tracks multiple tabs/devices per userId so going offline happens only when last socket closes
const userSockets = new Map();

function initSocket(httpServer) {
  const io = new Server(httpServer, {
    cors: {
      origin: process.env.CLIENT_URL || 'http://localhost:5173',
      credentials: true,
    },
  });

  io.use(async (socket, next) => {
    try {
      const authHeader = socket.handshake.headers?.authorization;
      const token =
        socket.handshake.auth?.token ||
        (authHeader && authHeader.startsWith('Bearer ') ? authHeader.split(' ')[1] : null);

      if (!token) {
        return next(new Error('Authentication error: token missing.'));
      }

      const decoded = verifyToken(token);
      const { rows } = await db.query(
        'SELECT id, name, email, avatar_url FROM users WHERE id = $1',
        [decoded.userId]
      );

      if (rows.length === 0) {
        return next(new Error('Authentication error: user not found.'));
      }

      socket.user = rows[0];
      next();
    } catch {
      next(new Error('Authentication error: invalid or expired token.'));
    }
  });

  io.on('connection', async (socket) => {
    const userId = socket.user.id;

    // 1. Personal room for 1-to-1 notifications, conversation updates, and direct messages
    socket.join(`user:${userId}`);

    // 2. Join Socket.IO rooms for all group conversations this user belongs to
    const groupRows = await db.query(
      `SELECT c.id
       FROM conversations c
       INNER JOIN conversation_participants cp ON cp.conversation_id = c.id
       WHERE cp.user_id = $1 AND c.type = 'group'`,
      [userId]
    );
    for (const row of groupRows.rows) {
      socket.join(`group:${row.id}`);
    }

    if (!userSockets.has(userId)) {
      userSockets.set(userId, new Set());
    }
    const wasOffline = userSockets.get(userId).size === 0;
    userSockets.get(userId).add(socket.id);

    if (wasOffline) {
      await db.query(
        'UPDATE users SET is_online = TRUE, last_seen = NOW() WHERE id = $1',
        [userId]
      );
      io.emit('user_status_changed', {
        userId,
        is_online: true,
        last_seen: new Date().toISOString(),
      });
    }

    socket.on('send_message', async (payload, callback) => {
      try {
        const conversationId = Number(payload?.conversationId);
        if (!conversationId) {
          throw new Error('conversationId is required.');
        }

        const message = await createAndBroadcastMessage({
          io,
          conversationId,
          senderId: userId,
          content: payload?.content,
        });

        if (typeof callback === 'function') {
          callback({ ok: true, message });
        }
      } catch (err) {
        if (typeof callback === 'function') {
          callback({ ok: false, error: err.message || 'Failed to send message.' });
        }
      }
    });

    socket.on('typing', async ({ conversationId }) => {
      const convId = Number(conversationId);
      if (!convId) return;
      const membership = await isConversationParticipant(convId, userId);
      if (!membership) return;

      const convRes = await db.query('SELECT type FROM conversations WHERE id = $1', [convId]);
      if (convRes.rows[0]?.type === 'group') {
        socket.to(`group:${convId}`).emit('user_typing', {
          conversationId: convId,
          userId,
          userName: socket.user.name,
        });
      } else {
        const participantIds = await getConversationParticipantIds(convId);
        for (const pid of participantIds) {
          if (pid !== userId) {
            io.to(`user:${pid}`).emit('user_typing', {
              conversationId: convId,
              userId,
              userName: socket.user.name,
            });
          }
        }
      }
    });

    socket.on('stop_typing', async ({ conversationId }) => {
      const convId = Number(conversationId);
      if (!convId) return;
      const membership = await isConversationParticipant(convId, userId);
      if (!membership) return;

      const convRes = await db.query('SELECT type FROM conversations WHERE id = $1', [convId]);
      if (convRes.rows[0]?.type === 'group') {
        socket.to(`group:${convId}`).emit('user_stop_typing', {
          conversationId: convId,
          userId,
        });
      } else {
        const participantIds = await getConversationParticipantIds(convId);
        for (const pid of participantIds) {
          if (pid !== userId) {
            io.to(`user:${pid}`).emit('user_stop_typing', {
              conversationId: convId,
              userId,
            });
          }
        }
      }
    });

    socket.on('disconnect', async () => {
      const sockets = userSockets.get(userId);
      if (sockets) {
        sockets.delete(socket.id);
        if (sockets.size === 0) {
          userSockets.delete(userId);
          const lastSeen = new Date().toISOString();
          await db.query(
            'UPDATE users SET is_online = FALSE, last_seen = NOW() WHERE id = $1',
            [userId]
          );
          io.emit('user_status_changed', {
            userId,
            is_online: false,
            last_seen: lastSeen,
          });
        }
      }
    });
  });

  return io;
}

module.exports = { initSocket };
