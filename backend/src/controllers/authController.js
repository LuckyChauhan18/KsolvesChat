const bcrypt = require('bcryptjs');
const db = require('../config/db');
const { signToken } = require('../utils/jwt');

const SALT_ROUNDS = 10;

async function register(req, res, next) {
  try {
    const { name, email, password, bio } = req.body;

    if (!name || !name.trim() || !email || !email.trim() || !password) {
      return res.status(400).json({ error: 'Name, email, and password are required.' });
    }

    if (password.length < 6) {
      return res.status(400).json({ error: 'Password must be at least 6 characters long.' });
    }

    const normalizedEmail = email.trim().toLowerCase();
    const existing = await db.query('SELECT id FROM users WHERE email = $1', [normalizedEmail]);
    if (existing.rows.length > 0) {
      return res.status(409).json({ error: 'An account with this email already exists.' });
    }

    const passwordHash = await bcrypt.hash(password, SALT_ROUNDS);
    const { rows } = await db.query(
      `INSERT INTO users (name, email, password_hash, bio, is_online, last_seen)
       VALUES ($1, $2, $3, $4, TRUE, NOW())
       RETURNING id, name, email, bio, avatar_url, is_online, last_seen, created_at`,
      [name.trim(), normalizedEmail, passwordHash, (bio || '').trim() || 'Hey there! I am using KsolvesChat.']
    );

    const user = rows[0];
    const token = signToken({ userId: user.id, email: user.email });

    return res.status(201).json({
      message: 'User registered successfully.',
      token,
      user,
    });
  } catch (err) {
    next(err);
  }
}

async function login(req, res, next) {
  try {
    const { email, password } = req.body;

    if (!email || !password) {
      return res.status(400).json({ error: 'Email and password are required.' });
    }

    const normalizedEmail = email.trim().toLowerCase();
    const { rows } = await db.query(
      'SELECT id, name, email, password_hash, bio, avatar_url, is_online, last_seen, created_at FROM users WHERE email = $1',
      [normalizedEmail]
    );

    if (rows.length === 0) {
      return res.status(401).json({ error: 'Invalid email or password.' });
    }

    const userRecord = rows[0];
    const isPasswordValid = await bcrypt.compare(password, userRecord.password_hash);
    if (!isPasswordValid) {
      return res.status(401).json({ error: 'Invalid email or password.' });
    }

    const updated = await db.query(
      `UPDATE users
       SET is_online = TRUE, last_seen = NOW(), updated_at = NOW()
       WHERE id = $1
       RETURNING id, name, email, bio, avatar_url, is_online, last_seen, created_at`,
      [userRecord.id]
    );

    const user = updated.rows[0];
    const token = signToken({ userId: user.id, email: user.email });

    return res.json({
      message: 'Login successful.',
      token,
      user,
    });
  } catch (err) {
    next(err);
  }
}

async function logout(req, res, next) {
  try {
    await db.query(
      'UPDATE users SET is_online = FALSE, last_seen = NOW(), updated_at = NOW() WHERE id = $1',
      [req.user.id]
    );
    return res.json({ message: 'Logged out successfully.' });
  } catch (err) {
    next(err);
  }
}

module.exports = { register, login, logout };

