const db = require('../config/db');
const {
  isConversationParticipant,
  createAndBroadcastMessage,
} = require('../services/chatService');

async function getMessages(req, res, next) {
  try {
    const conversationId = Number(req.params.conversationId);
    if (!conversationId) {
      return res.status(400).json({ error: 'Invalid conversationId.' });
    }

    const membership = await isConversationParticipant(conversationId, req.user.id);
    if (!membership) {
      return res.status(403).json({ error: 'You are not a participant in this conversation.' });
    }

    const limit = Math.min(Math.max(Number(req.query.limit) || 30, 1), 100);
    const beforeId = req.query.beforeId ? Number(req.query.beforeId) : null;

    const params = [conversationId];
    let cursorClause = '';
    if (beforeId) {
      params.push(beforeId);
      cursorClause = `AND m.id < $${params.length}`;
    }
    params.push(limit + 1);

    const { rows } = await db.query(
      `SELECT
        m.id,
        m.conversation_id,
        m.sender_id,
        m.content,
        m.message_type,
        m.created_at,
        COALESCE(u.name, 'System') AS sender_name,
        u.email AS sender_email,
        COALESCE(u.avatar_url, '') AS sender_avatar_url
      FROM messages m
      LEFT JOIN users u ON u.id = m.sender_id
      WHERE m.conversation_id = $1 ${cursorClause}
      ORDER BY m.id DESC
      LIMIT $${params.length}`,
      params
    );

    const hasMore = rows.length > limit;
    const sliced = hasMore ? rows.slice(0, limit) : rows;
    const messages = sliced.reverse();
    const nextCursor = hasMore && messages.length > 0 ? messages[0].id : null;

    return res.json({
      messages,
      hasMore,
      nextCursor,
    });
  } catch (err) {
    next(err);
  }
}

async function sendMessage(req, res, next) {
  try {
    const conversationId = Number(req.params.conversationId);
    if (!conversationId) {
      return res.status(400).json({ error: 'Invalid conversationId.' });
    }

    const io = req.app.get('io');
    const message = await createAndBroadcastMessage({
      io,
      conversationId,
      senderId: req.user.id,
      content: req.body.content,
    });

    return res.status(201).json({ message });
  } catch (err) {
    next(err);
  }
}

module.exports = { getMessages, sendMessage };
