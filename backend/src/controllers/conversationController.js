const db = require('../config/db');
const { getConversationSummaryForUser } = require('../services/chatService');

async function listMyConversations(req, res, next) {
  try {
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
        ON cp.conversation_id = c.id AND cp.user_id = $1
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
          AND cp2.user_id != $1
        LIMIT 1
      ) other ON TRUE
      ORDER BY COALESCE(lm.created_at, c.updated_at) DESC`,
      [req.user.id]
    );

    return res.json({ conversations: rows });
  } catch (err) {
    next(err);
  }
}

async function startOrGetDirectConversation(req, res, next) {
  const client = await db.pool.connect();
  try {
    const targetUserId = Number(req.body.targetUserId);
    if (!targetUserId || targetUserId === req.user.id) {
      return res.status(400).json({ error: 'A valid targetUserId different from yourself is required.' });
    }

    const targetRes = await client.query('SELECT id FROM users WHERE id = $1', [targetUserId]);
    if (targetRes.rows.length === 0) {
      return res.status(404).json({ error: 'Target user not found.' });
    }

    const minId = Math.min(req.user.id, targetUserId);
    const maxId = Math.max(req.user.id, targetUserId);
    const directKey = `${minId}:${maxId}`;

    await client.query('BEGIN');

    let convRes = await client.query(
      'SELECT id FROM conversations WHERE direct_key = $1',
      [directKey]
    );

    let conversationId;
    let isNew = false;

    if (convRes.rows.length > 0) {
      conversationId = convRes.rows[0].id;
    } else {
      const inserted = await client.query(
        `INSERT INTO conversations (type, created_by, direct_key)
         VALUES ('direct', $1, $2)
         ON CONFLICT (direct_key) DO UPDATE SET updated_at = conversations.updated_at
         RETURNING id`,
        [req.user.id, directKey]
      );
      conversationId = inserted.rows[0].id;
      isNew = true;

      await client.query(
        `INSERT INTO conversation_participants (conversation_id, user_id, role)
         VALUES ($1, $2, 'member'), ($1, $3, 'member')
         ON CONFLICT (conversation_id, user_id) DO NOTHING`,
        [conversationId, req.user.id, targetUserId]
      );
    }

    await client.query('COMMIT');

    const conversation = await getConversationSummaryForUser(conversationId, req.user.id);

    const io = req.app.get('io');
    if (isNew && io) {
      const targetSummary = await getConversationSummaryForUser(conversationId, targetUserId);
      io.to(`user:${targetUserId}`).emit('conversation_created', targetSummary);
    }

    return res.status(isNew ? 201 : 200).json({ conversation });
  } catch (err) {
    await client.query('ROLLBACK').catch(() => {});
    next(err);
  } finally {
    client.release();
  }
}

module.exports = {
  listMyConversations,
  startOrGetDirectConversation,
};
