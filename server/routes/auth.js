import express from 'express';
import crypto from 'node:crypto';
import { getDb } from '../db.js';
import { hashPassword, verifyPassword, signToken, sanitizeUser, requireAuth } from '../auth.js';
import { broadcastToTeam, getOnlineUserIds } from '../ws.js';

const router = express.Router();

const AVATAR_COLORS = ['#10b981', '#3b82f6', '#f59e0b', '#8b5cf6', '#ec4899', '#06b6d4', '#ef4444'];

function makeInviteCode(teamName) {
  const prefix =
    (teamName || 'CLUB')
      .replace(/[^a-zA-Z0-9]/g, '')
      .toUpperCase()
      .slice(0, 6) || 'CLUB';
  const suffix = crypto.randomBytes(2).toString('hex').toUpperCase();
  return `${prefix}-${suffix}`;
}

function makeSlug(name) {
  const base =
    (name || 'club')
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-|-$/g, '') || 'club';
  return `${base}-${crypto.randomBytes(2).toString('hex')}`;
}

router.post('/login', async (req, res) => {
  const { email, password } = req.body || {};
  if (!email || !password) {
    return res.status(400).json({ error: 'Email and password are required.' });
  }

  const db = getDb();
  const normalizedEmail = String(email).trim().toLowerCase();
  const user = await db.get(
    'SELECT * FROM users WHERE lower(email) = ? AND is_active = 1',
    normalizedEmail
  );

  if (!user || !verifyPassword(String(password), user.password_hash)) {
    return res.status(401).json({ error: 'Invalid email or password.' });
  }

  const team = await db.get('SELECT * FROM teams WHERE id = ?', user.team_id);
  const token = signToken({ userId: user.id, teamId: user.team_id, role: user.role });

  res.json({
    token,
    user: sanitizeUser(user),
    team,
  });
});

router.post('/join', async (req, res) => {
  const {
    invite_code,
    name,
    email,
    password,
    player_role,
    batting_style,
    bowling_style,
    upi_id,
    phone,
  } = req.body || {};

  if (!invite_code || !name || !email || !password) {
    return res.status(400).json({ error: 'Invite code, name, email, and password are required.' });
  }
  if (String(password).length < 6) {
    return res.status(400).json({ error: 'Password must be at least 6 characters.' });
  }

  const db = getDb();
  const code = String(invite_code).trim().toUpperCase();
  const team = await db.get('SELECT * FROM teams WHERE upper(invite_code) = ?', code);

  if (!team) {
    return res.status(404).json({ error: 'Invalid team invite code. Check with your captain.' });
  }

  const normalizedEmail = String(email).trim().toLowerCase();
  const existing = await db.get('SELECT id FROM users WHERE lower(email) = ?', normalizedEmail);
  if (existing) {
    return res.status(409).json({ error: 'An account with this email already exists.' });
  }

  const userId = `usr_${crypto.randomUUID().slice(0, 8)}`;
  const now = new Date().toISOString();
  const color = AVATAR_COLORS[Math.floor(Math.random() * AVATAR_COLORS.length)];

  await db.run(
    `INSERT INTO users (id, team_id, name, email, password_hash, role, batting_style, bowling_style, player_role, upi_id, phone, avatar_color, created_at)
     VALUES (?, ?, ?, ?, ?, 'player', ?, ?, ?, ?, ?, ?, ?)`,
    userId,
    team.id,
    String(name).trim(),
    normalizedEmail,
    hashPassword(String(password)),
    batting_style || 'Right-hand bat',
    bowling_style || 'Right-arm medium',
    player_role || 'All-rounder',
    String(upi_id || '').trim(),
    String(phone || '').trim(),
    color,
    now
  );

  const user = sanitizeUser(await db.get('SELECT * FROM users WHERE id = ?', userId));
  const token = signToken({ userId: user.id, teamId: team.id, role: user.role });

  broadcastToTeam(team.id, 'squad_updated', { user });

  res.status(201).json({ token, user, team });
});

router.post('/register-team', async (req, res) => {
  const { team_name, home_ground, name, email, password, upi_id } = req.body || {};

  if (!team_name || !name || !email || !password) {
    return res.status(400).json({ error: 'Team name, your name, email, and password are required.' });
  }
  if (String(password).length < 6) {
    return res.status(400).json({ error: 'Password must be at least 6 characters.' });
  }

  const db = getDb();
  const normalizedEmail = String(email).trim().toLowerCase();
  const existing = await db.get('SELECT id FROM users WHERE lower(email) = ?', normalizedEmail);
  if (existing) {
    return res.status(409).json({ error: 'An account with this email already exists.' });
  }

  const teamId = `team_${crypto.randomUUID().slice(0, 8)}`;
  const userId = `usr_${crypto.randomUUID().slice(0, 8)}`;
  const now = new Date().toISOString();
  const inviteCode = makeInviteCode(team_name);

  await db.transaction(async (tx) => {
    await tx.run(
      `INSERT INTO teams (id, name, slug, invite_code, currency, home_ground, description, created_at)
       VALUES (?, ?, ?, ?, 'INR', ?, ?, ?)`,
      teamId,
      String(team_name).trim(),
      makeSlug(team_name),
      inviteCode,
      String(home_ground || '').trim(),
      'Cricket club hub for splits, stats, planning, and discussions.',
      now
    );

    await tx.run(
      `INSERT INTO users (id, team_id, name, email, password_hash, role, player_role, upi_id, avatar_color, created_at)
       VALUES (?, ?, ?, ?, ?, 'captain', 'All-rounder', ?, '#10b981', ?)`,
      userId,
      teamId,
      String(name).trim(),
      normalizedEmail,
      hashPassword(String(password)),
      String(upi_id || '').trim(),
      now
    );

    await tx.run(
      `INSERT INTO messages (id, team_id, channel, user_id, body, is_pinned, created_at)
       VALUES (?, ?, 'general', ?, ?, 1, ?)`,
      `msg_${crypto.randomUUID().slice(0, 8)}`,
      teamId,
      userId,
      `Welcome to ${String(team_name).trim()}! Share invite code ${inviteCode} with your squad to join.`,
      now
    );
  });

  const team = await db.get('SELECT * FROM teams WHERE id = ?', teamId);
  const user = sanitizeUser(await db.get('SELECT * FROM users WHERE id = ?', userId));
  const token = signToken({ userId: user.id, teamId: team.id, role: user.role });

  res.status(201).json({ token, user, team });
});

router.get('/me', requireAuth, async (req, res) => {
  const db = getDb();
  const team = await db.get('SELECT * FROM teams WHERE id = ?', req.user.team_id);
  res.json({
    user: req.user,
    team,
    online_user_ids: getOnlineUserIds(req.user.team_id),
  });
});

router.patch('/profile', requireAuth, async (req, res) => {
  const { name, batting_style, bowling_style, player_role, jersey_number, upi_id, phone, avatar_color } =
    req.body || {};

  const db = getDb();
  const current = await db.get('SELECT * FROM users WHERE id = ?', req.user.id);

  const parsedJersey =
    jersey_number === '' || jersey_number === null || jersey_number === undefined
      ? current.jersey_number
      : Number(jersey_number);

  await db.run(
    `UPDATE users
     SET name = ?, batting_style = ?, bowling_style = ?, player_role = ?, jersey_number = ?, upi_id = ?, phone = ?, avatar_color = ?
     WHERE id = ?`,
    name !== undefined ? String(name).trim() || current.name : current.name,
    batting_style !== undefined ? String(batting_style).trim() : current.batting_style,
    bowling_style !== undefined ? String(bowling_style).trim() : current.bowling_style,
    player_role !== undefined ? String(player_role).trim() : current.player_role,
    Number.isFinite(parsedJersey) ? parsedJersey : null,
    upi_id !== undefined ? String(upi_id).trim() : current.upi_id,
    phone !== undefined ? String(phone).trim() : current.phone,
    avatar_color !== undefined ? String(avatar_color).trim() : current.avatar_color,
    req.user.id
  );

  const updated = sanitizeUser(await db.get('SELECT * FROM users WHERE id = ?', req.user.id));
  broadcastToTeam(req.user.team_id, 'squad_updated', { user: updated });
  res.json({ user: updated });
});

router.post('/change-password', requireAuth, async (req, res) => {
  const { current_password, new_password } = req.body || {};
  if (!current_password || !new_password) {
    return res.status(400).json({ error: 'Current password and new password are required.' });
  }
  if (String(new_password).length < 6) {
    return res.status(400).json({ error: 'New password must be at least 6 characters.' });
  }

  const db = getDb();
  const user = await db.get('SELECT * FROM users WHERE id = ? AND is_active = 1', req.user.id);
  if (!user || !verifyPassword(String(current_password), user.password_hash)) {
    return res.status(401).json({ error: 'Current password is incorrect.' });
  }

  await db.run(
    'UPDATE users SET password_hash = ? WHERE id = ?',
    hashPassword(String(new_password)),
    req.user.id
  );
  res.json({ ok: true });
});

router.post('/forgot-password', async (req, res) => {
  const { email } = req.body || {};
  const normalizedEmail = String(email || '').trim().toLowerCase();
  if (!normalizedEmail) {
    return res.status(400).json({ error: 'Please enter your email address.' });
  }

  const db = getDb();
  const user = await db.get(
    'SELECT id, team_id FROM users WHERE lower(email) = ? AND is_active = 1',
    normalizedEmail
  );

  if (user) {
    const now = new Date().toISOString();
    const expiresAt = new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString();
    await db.transaction(async (tx) => {
      await tx.run(
        "DELETE FROM password_resets WHERE user_id = ? AND status = 'requested'",
        user.id
      );
      await tx.run(
        `INSERT INTO password_resets (id, user_id, team_id, code_hash, status, expires_at, created_at)
         VALUES (?, ?, ?, '', 'requested', ?, ?)`,
        `rst_${crypto.randomUUID().slice(0, 8)}`,
        user.id,
        user.team_id,
        expiresAt,
        now
      );
    });
    broadcastToTeam(user.team_id, 'squad_updated', { reset_requested_user_id: user.id });
  }

  res.json({
    ok: true,
    message:
      'If an active account exists for that email, your Captain or Admin will see your request in Squad and can share a 6-character reset code.',
  });
});

router.post('/reset-password', async (req, res) => {
  const { email, reset_code, new_password } = req.body || {};
  const normalizedEmail = String(email || '').trim().toLowerCase();
  const cleanCode = String(reset_code || '')
    .trim()
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, '');

  if (!normalizedEmail || !cleanCode || !new_password) {
    return res
      .status(400)
      .json({ error: 'Email, reset code, and new password are required.' });
  }
  if (String(new_password).length < 6) {
    return res.status(400).json({ error: 'New password must be at least 6 characters.' });
  }

  const db = getDb();
  const user = await db.get(
    'SELECT * FROM users WHERE lower(email) = ? AND is_active = 1',
    normalizedEmail
  );
  if (!user) {
    return res.status(400).json({ error: 'Invalid or expired reset code.' });
  }

  const now = new Date().toISOString();
  const resets = await db.all(
    `SELECT * FROM password_resets
     WHERE user_id = ? AND status = 'issued' AND expires_at > ?
     ORDER BY created_at DESC`,
    user.id,
    now
  );

  const matched = resets.find((r) => r.code_hash && verifyPassword(cleanCode, r.code_hash));
  if (!matched) {
    return res.status(400).json({ error: 'Invalid or expired reset code.' });
  }

  await db.transaction(async (tx) => {
    await tx.run(
      'UPDATE users SET password_hash = ? WHERE id = ?',
      hashPassword(String(new_password)),
      user.id
    );
    await tx.run("UPDATE password_resets SET status = 'used' WHERE id = ?", matched.id);
    await tx.run(
      "DELETE FROM password_resets WHERE user_id = ? AND id != ? AND status != 'used'",
      user.id,
      matched.id
    );
  });

  const team = await db.get('SELECT * FROM teams WHERE id = ?', user.team_id);
  const token = signToken({ userId: user.id, teamId: user.team_id, role: user.role });

  res.json({
    token,
    user: sanitizeUser(user),
    team,
  });
});

export default router;
