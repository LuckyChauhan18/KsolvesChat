const db = require('../config/db');

async function isConversationParticipant(conversationId, userId) {
  const { rows } = await db.query(
    'SELECT role FROM conversation_participants WHERE conversation_id = $1 AND user_id = $2',
    [conversationId, userId]
  );
  return rows[0] || null;
}

async function getConversationParticipantIds(conversationId) {
  const { rows } = await db.query(
    'SELECT user_id FROM conversation_participants WHERE conversation_id = $1',
    [conversationId]
  );
  return rows.map((r) => r.user_id);
}

async function getConversationSummaryForUser(conversationId, userId) {
  const { rows } = await db.query(
    `SELECT
      c.id,
      c.type,
      c.name,
      c.description,
      c.created_by,
      c.created_at,
      c.updated_at,
      cp.role AS my_role,
      (SELECT COUNT(*)::int FROM conversation_participants WHERE conversation_id = c.id) AS member_count,
      lm.id AS last_message_id,
      lm.content AS last_message_content,
      lm.message_type AS last_message_type,
      lm.created_at AS last_message_at,
      lm.sender_id AS last_message_sender_id,
      lmu.name AS last_message_sender_name,
      other.id AS other_user_id,
      other.name AS other_user_name,
      other.email AS other_user_email,
      other.bio AS other_user_bio,
      other.avatar_url AS other_user_avatar_url,
      other.is_online AS other_user_is_online,
      other.last_seen AS other_user_last_seen
    FROM conversations c
    INNER JOIN conversation_participants cp
      ON cp.conversation_id = c.id AND cp.user_id = $2
    LEFT JOIN LATERAL (
      SELECT m.id, m.content, m.message_type, m.created_at, m.sender_id
      FROM messages m
      WHERE m.conversation_id = c.id
      ORDER BY m.id DESC
      LIMIT 1
    ) lm ON TRUE
    LEFT JOIN users lmu ON lmu.id = lm.sender_id
    LEFT JOIN LATERAL (
      SELECT u.id, u.name, u.email, u.bio, u.avatar_url, u.is_online, u.last_seen
      FROM conversation_participants cp2
      INNER JOIN users u ON u.id = cp2.user_id
      WHERE cp2.conversation_id = c.id
        AND c.type = 'direct'
        AND cp2.user_id != $2
      LIMIT 1
    ) other ON TRUE
    WHERE c.id = $1`,
    [conversationId, userId]
  );
  return rows[0] || null;
}

async function createAndBroadcastMessage({
  io,
  conversationId,
  senderId,
  content,
  messageType = 'text',
}) {
  const trimmed = (content || '').trim();
  if (!trimmed) {
    throw Object.assign(new Error('Message content cannot be empty.'), { status: 400 });
  }

  const convRes = await db.query('SELECT id, type FROM conversations WHERE id = $1', [
    conversationId,
  ]);
  if (convRes.rows.length === 0) {
    throw Object.assign(new Error('Conversation not found.'), { status: 404 });
  }
  const convType = convRes.rows[0].type;

  if (messageType !== 'system') {
    const membership = await isConversationParticipant(conversationId, senderId);
    if (!membership) {
      throw Object.assign(new Error('You are not a participant in this conversation.'), {
        status: 403,
      });
    }
  }

  const inserted = await db.query(
    `INSERT INTO messages (conversation_id, sender_id, content, message_type)
     VALUES ($1, $2, $3, $4)
     RETURNING id, conversation_id, sender_id, content, message_type, created_at`,
    [conversationId, senderId, trimmed, messageType]
  );

  await db.query('UPDATE conversations SET updated_at = NOW() WHERE id = $1', [conversationId]);

  const msgRow = inserted.rows[0];
  let senderInfo = { sender_name: 'System', sender_email: null, sender_avatar_url: '' };
  if (senderId) {
    const userRes = await db.query(
      'SELECT name, email, avatar_url FROM users WHERE id = $1',
      [senderId]
    );
    if (userRes.rows[0]) {
      senderInfo = {
        sender_name: userRes.rows[0].name,
        sender_email: userRes.rows[0].email,
        sender_avatar_url: userRes.rows[0].avatar_url,
      };
    }
  }

  const enrichedMessage = {
    ...msgRow,
    ...senderInfo,
  };

  if (io) {
    if (convType === 'group') {
      // Broadcast to everyone currently joined to this group's Socket.IO room
      io.to(`group:${conversationId}`).emit('new_message', enrichedMessage);
    } else {
      const participantIds = await getConversationParticipantIds(conversationId);
      for (const participantId of participantIds) {
        io.to(`user:${participantId}`).emit('new_message', enrichedMessage);
      }
    }
  }

  return enrichedMessage;
}

module.exports = {
  isConversationParticipant,
  getConversationParticipantIds,
  getConversationSummaryForUser,
  createAndBroadcastMessage,
};
