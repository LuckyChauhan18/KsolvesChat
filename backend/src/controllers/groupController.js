const db = require('../config/db');
const {
  getConversationSummaryForUser,
  createAndBroadcastMessage,
} = require('../services/chatService');

async function getGroupOrFail(groupId) {
  const { rows } = await db.query(
    "SELECT id, type, name, description, created_by, created_at, updated_at FROM conversations WHERE id = $1 AND type = 'group'",
    [groupId]
  );
  if (rows.length === 0) {
    throw Object.assign(new Error('Group not found.'), { status: 404 });
  }
  return rows[0];
}

async function getMembershipOrFail(groupId, userId) {
  const { rows } = await db.query(
    'SELECT role FROM conversation_participants WHERE conversation_id = $1 AND user_id = $2',
    [groupId, userId]
  );
  if (rows.length === 0) {
    throw Object.assign(new Error('You are not a member of this group.'), { status: 403 });
  }
  return rows[0];
}

async function requireAdmin(groupId, userId) {
  const membership = await getMembershipOrFail(groupId, userId);
  if (membership.role !== 'admin') {
    throw Object.assign(new Error('Only group administrators can perform this action.'), {
      status: 403,
    });
  }
  return membership;
}

async function createGroup(req, res, next) {
  const client = await db.pool.connect();
  try {
    const { name, description, memberIds } = req.body;
    if (!name || !name.trim()) {
      return res.status(400).json({ error: 'Group name is required.' });
    }

    const uniqueMemberIds = Array.from(
      new Set(
        (Array.isArray(memberIds) ? memberIds : [])
          .map((id) => Number(id))
          .filter((id) => Number.isInteger(id) && id > 0 && id !== req.user.id)
      )
    );

    if (uniqueMemberIds.length === 0) {
      return res
        .status(400)
        .json({ error: 'Please select at least one other user to create a group.' });
    }

    // Verify all selected member IDs exist
    const validUsers = await client.query(
      'SELECT id FROM users WHERE id = ANY($1::int[])',
      [uniqueMemberIds]
    );
    if (validUsers.rows.length !== uniqueMemberIds.length) {
      return res.status(400).json({ error: 'One or more selected users do not exist.' });
    }

    await client.query('BEGIN');

    const groupRes = await client.query(
      `INSERT INTO conversations (type, name, description, created_by)
       VALUES ('group', $1, $2, $3)
       RETURNING id`,
      [name.trim(), (description || '').trim(), req.user.id]
    );
    const groupId = groupRes.rows[0].id;

    // Creator is admin
    await client.query(
      `INSERT INTO conversation_participants (conversation_id, user_id, role)
       VALUES ($1, $2, 'admin')`,
      [groupId, req.user.id]
    );

    // Other initial users are members
    for (const memberId of uniqueMemberIds) {
      await client.query(
        `INSERT INTO conversation_participants (conversation_id, user_id, role)
         VALUES ($1, $2, 'member')`,
        [groupId, memberId]
      );
    }

    await client.query('COMMIT');

    const io = req.app.get('io');
    const allParticipantIds = [req.user.id, ...uniqueMemberIds];
    if (io) {
      for (const uid of allParticipantIds) {
        io.in(`user:${uid}`).socketsJoin(`group:${groupId}`);
      }
    }

    await createAndBroadcastMessage({
      io,
      conversationId: groupId,
      senderId: null,
      content: `${req.user.name} created group "${name.trim()}"`,
      messageType: 'system',
    });

    if (io) {
      for (const uid of allParticipantIds) {
        const summary = await getConversationSummaryForUser(groupId, uid);
        io.to(`user:${uid}`).emit('group_created', summary);
      }
    }

    const groupSummary = await getConversationSummaryForUser(groupId, req.user.id);
    return res.status(201).json({ group: groupSummary });
  } catch (err) {
    await client.query('ROLLBACK').catch(() => {});
    next(err);
  } finally {
    client.release();
  }
}

async function getGroupDetails(req, res, next) {
  try {
    const groupId = Number(req.params.groupId);
    const group = await getGroupOrFail(groupId);
    const membership = await getMembershipOrFail(groupId, req.user.id);

    const membersRes = await db.query(
      `SELECT
        u.id,
        u.name,
        u.email,
        u.bio,
        u.avatar_url,
        u.is_online,
        u.last_seen,
        cp.role,
        cp.joined_at
      FROM conversation_participants cp
      INNER JOIN users u ON u.id = cp.user_id
      WHERE cp.conversation_id = $1
      ORDER BY (cp.role = 'admin') DESC, LOWER(u.name) ASC`,
      [groupId]
    );

    return res.json({
      group: {
        ...group,
        my_role: membership.role,
      },
      members: membersRes.rows,
    });
  } catch (err) {
    next(err);
  }
}

async function updateGroupInfo(req, res, next) {
  try {
    const groupId = Number(req.params.groupId);
    await getGroupOrFail(groupId);
    await requireAdmin(groupId, req.user.id);

    const { name, description } = req.body;
    if (name !== undefined && !name.trim()) {
      return res.status(400).json({ error: 'Group name cannot be empty.' });
    }

    const { rows } = await db.query(
      `UPDATE conversations
       SET name = COALESCE($1, name),
           description = COALESCE($2, description),
           updated_at = NOW()
       WHERE id = $3
       RETURNING id, type, name, description, created_by, created_at, updated_at`,
      [
        name !== undefined ? name.trim() : null,
        description !== undefined ? description.trim() : null,
        groupId,
      ]
    );

    const io = req.app.get('io');
    if (io) {
      io.to(`group:${groupId}`).emit('group_updated', {
        groupId,
        name: rows[0].name,
        description: rows[0].description,
      });
    }

    return res.json({ group: rows[0] });
  } catch (err) {
    next(err);
  }
}

async function addGroupMember(req, res, next) {
  try {
    const groupId = Number(req.params.groupId);
    const targetUserId = Number(req.body.userId);
    if (!targetUserId) {
      return res.status(400).json({ error: 'Valid userId is required.' });
    }

    await getGroupOrFail(groupId);
    await requireAdmin(groupId, req.user.id);

    const userRes = await db.query('SELECT id, name FROM users WHERE id = $1', [targetUserId]);
    if (userRes.rows.length === 0) {
      return res.status(404).json({ error: 'User not found.' });
    }

    const existing = await db.query(
      'SELECT 1 FROM conversation_participants WHERE conversation_id = $1 AND user_id = $2',
      [groupId, targetUserId]
    );
    if (existing.rows.length > 0) {
      return res.status(409).json({ error: 'User is already a member of this group.' });
    }

    await db.query(
      `INSERT INTO conversation_participants (conversation_id, user_id, role)
       VALUES ($1, $2, 'member')`,
      [groupId, targetUserId]
    );

    const io = req.app.get('io');
    if (io) {
      io.in(`user:${targetUserId}`).socketsJoin(`group:${groupId}`);
    }

    await createAndBroadcastMessage({
      io,
      conversationId: groupId,
      senderId: null,
      content: `${req.user.name} added ${userRes.rows[0].name}`,
      messageType: 'system',
    });

    if (io) {
      const targetSummary = await getConversationSummaryForUser(groupId, targetUserId);
      io.to(`user:${targetUserId}`).emit('group_created', targetSummary);
      io.to(`group:${groupId}`).emit('group_updated', { groupId });
    }

    return res.status(201).json({ message: 'Member added successfully.' });
  } catch (err) {
    next(err);
  }
}

async function removeGroupMember(req, res, next) {
  try {
    const groupId = Number(req.params.groupId);
    const targetUserId = Number(req.params.userId);

    await getGroupOrFail(groupId);
    await requireAdmin(groupId, req.user.id);

    if (targetUserId === req.user.id) {
      return res.status(400).json({ error: 'Use the leave group option to exit the group.' });
    }

    const targetRes = await db.query(
      `SELECT u.name
       FROM conversation_participants cp
       INNER JOIN users u ON u.id = cp.user_id
       WHERE cp.conversation_id = $1 AND cp.user_id = $2`,
      [groupId, targetUserId]
    );
    if (targetRes.rows.length === 0) {
      return res.status(404).json({ error: 'User is not a member of this group.' });
    }

    await db.query(
      'DELETE FROM conversation_participants WHERE conversation_id = $1 AND user_id = $2',
      [groupId, targetUserId]
    );

    const io = req.app.get('io');
    if (io) {
      io.in(`user:${targetUserId}`).socketsLeave(`group:${groupId}`);
      io.to(`user:${targetUserId}`).emit('group_removed', { groupId });
    }

    await createAndBroadcastMessage({
      io,
      conversationId: groupId,
      senderId: null,
      content: `${req.user.name} removed ${targetRes.rows[0].name}`,
      messageType: 'system',
    });

    if (io) {
      io.to(`group:${groupId}`).emit('group_updated', { groupId });
    }

    return res.json({ message: 'Member removed successfully.' });
  } catch (err) {
    next(err);
  }
}

async function updateMemberRole(req, res, next) {
  try {
    const groupId = Number(req.params.groupId);
    const targetUserId = Number(req.params.userId);
    const { role } = req.body;

    if (!['admin', 'member'].includes(role)) {
      return res.status(400).json({ error: 'Role must be either "admin" or "member".' });
    }

    await getGroupOrFail(groupId);
    await requireAdmin(groupId, req.user.id);

    const targetCheck = await db.query(
      'SELECT role FROM conversation_participants WHERE conversation_id = $1 AND user_id = $2',
      [groupId, targetUserId]
    );
    if (targetCheck.rows.length === 0) {
      return res.status(404).json({ error: 'Member not found in this group.' });
    }

    if (role === 'member' && targetCheck.rows[0].role === 'admin') {
      const adminCountRes = await db.query(
        "SELECT COUNT(*)::int AS count FROM conversation_participants WHERE conversation_id = $1 AND role = 'admin'",
        [groupId]
      );
      if (adminCountRes.rows[0].count <= 1) {
        return res
          .status(400)
          .json({ error: 'Cannot demote the only remaining group administrator.' });
      }
    }

    await db.query(
      'UPDATE conversation_participants SET role = $1 WHERE conversation_id = $2 AND user_id = $3',
      [role, groupId, targetUserId]
    );

    const io = req.app.get('io');
    if (io) {
      io.to(`group:${groupId}`).emit('group_updated', { groupId });
    }

    return res.json({ message: `Member role updated to ${role}.` });
  } catch (err) {
    next(err);
  }
}

async function leaveGroup(req, res, next) {
  const client = await db.pool.connect();
  try {
    const groupId = Number(req.params.groupId);
    await getGroupOrFail(groupId);
    await getMembershipOrFail(groupId, req.user.id);

    await client.query('BEGIN');

    await client.query(
      'DELETE FROM conversation_participants WHERE conversation_id = $1 AND user_id = $2',
      [groupId, req.user.id]
    );

    const remainingRes = await client.query(
      `SELECT cp.user_id, cp.role, u.name
       FROM conversation_participants cp
       INNER JOIN users u ON u.id = cp.user_id
       WHERE cp.conversation_id = $1
       ORDER BY cp.joined_at ASC`,
      [groupId]
    );

    let promotedUser = null;
    if (remainingRes.rows.length === 0) {
      await client.query('DELETE FROM conversations WHERE id = $1', [groupId]);
    } else {
      const hasAdmin = remainingRes.rows.some((r) => r.role === 'admin');
      if (!hasAdmin) {
        promotedUser = remainingRes.rows[0];
        await client.query(
          "UPDATE conversation_participants SET role = 'admin' WHERE conversation_id = $1 AND user_id = $2",
          [groupId, promotedUser.user_id]
        );
      }
    }

    await client.query('COMMIT');

    const io = req.app.get('io');
    if (io) {
      io.in(`user:${req.user.id}`).socketsLeave(`group:${groupId}`);
      io.to(`user:${req.user.id}`).emit('group_removed', { groupId });
    }

    if (remainingRes.rows.length > 0) {
      await createAndBroadcastMessage({
        io,
        conversationId: groupId,
        senderId: null,
        content: promotedUser
          ? `${req.user.name} left the group. ${promotedUser.name} is now an admin.`
          : `${req.user.name} left the group.`,
        messageType: 'system',
      });

      if (io) {
        io.to(`group:${groupId}`).emit('group_updated', { groupId });
      }
    }

    return res.json({ message: 'You have left the group.' });
  } catch (err) {
    await client.query('ROLLBACK').catch(() => {});
    next(err);
  } finally {
    client.release();
  }
}

module.exports = {
  createGroup,
  getGroupDetails,
  updateGroupInfo,
  addGroupMember,
  removeGroupMember,
  updateMemberRole,
  leaveGroup,
};
