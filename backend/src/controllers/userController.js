const db = require('../config/db');

async function getMyProfile(req, res) {
  return res.json({ user: req.user });
}

async function updateMyProfile(req, res, next) {
  try {
    const { name, bio, avatar_url } = req.body;

    if (name !== undefined && !name.trim()) {
      return res.status(400).json({ error: 'Name cannot be empty.' });
    }

    const { rows } = await db.query(
      `UPDATE users
       SET name = COALESCE($1, name),
           bio = COALESCE($2, bio),
           avatar_url = COALESCE($3, avatar_url),
           updated_at = NOW()
       WHERE id = $4
       RETURNING id, name, email, bio, avatar_url, is_online, last_seen, created_at, updated_at`,
      [
        name !== undefined ? name.trim() : null,
        bio !== undefined ? bio.trim() : null,
        avatar_url !== undefined ? avatar_url.trim() : null,
        req.user.id,
      ]
    );

    return res.json({
      message: 'Profile updated successfully.',
      user: rows[0],
    });
  } catch (err) {
    next(err);
  }
}

async function listUsers(req, res, next) {
  try {
    const search = (req.query.search || '').trim();
    let queryText = `
      SELECT id, name, email, bio, avatar_url, is_online, last_seen, created_at
      FROM users
      WHERE id != $1
    `;
    const params = [req.user.id];

    if (search) {
      queryText += ' AND (name ILIKE $2 OR email ILIKE $2)';
      params.push(`%${search}%`);
    }

    queryText += ' ORDER BY is_online DESC, name ASC LIMIT 100';

    const { rows } = await db.query(queryText, params);
    return res.json({ users: rows });
  } catch (err) {
    next(err);
  }
}

module.exports = { getMyProfile, updateMyProfile, listUsers };

