import express from 'express';
import crypto from 'node:crypto';
import { getDb } from '../db.js';
import { hashPassword, verifyPassword, signToken, sanitizeUser, requireAuth } from '../auth.js';
import { broadcastToTeam, getOnlineUserIds } from '../ws.js';

const router = express.Router();

const AVATAR_COLORS = ['#10b981', '#3b82f6', '#f59e0b', '#8b5cf6', '#ec4899', '#06b6d4', '#ef4444'];

function makeInviteCode(teamName) {
  const prefix = (teamName || 'CLUB')
    .replace(/[^a-zA-Z0-9]/g, '')
    .toUpperCase()
    .slice(0, 6) || 'CLUB';
  const suffix = crypto.randomBytes(2).toString('hex').toUpperCase();
  return `${prefix}-${suffix}`;
}

function makeSlug(name) {
  const base = (name || 'club')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '') || 'club';
  return `${base}-${crypto.randomBytes(2).toString('hex')}`;
}

router.post('/login', (req, res) => {
  const { email, password } = req.body || {};
  if (!email || !password) {
    return res.status(400).json({ error: 'Email and password are required.' });
  }

  const db = getDb();
  const normalizedEmail = String(email).trim().toLowerCase();
  const user = db.prepare('SELECT * FROM users WHERE lower(email) = ? AND is_active = 1').get(normalizedEmail);

  if (!user || !verifyPassword(String(password), user.password_hash)) {
    return res.status(401).json({ error: 'Invalid email or password.' });
  }

  const team = db.prepare('SELECT * FROM teams WHERE id = ?').get(user.team_id);
  const token = signToken({ userId: user.id, teamId: user.team_id, role: user.role });

  res.json({
    token,
    user: sanitizeUser(user),
    team,
  });
});

router.post('/join', (req, res) => {
  const { invite_code, name, email, password, player_role, batting_style, bowling_style, upi_id, phone } =
    req.body || {};

  if (!invite_code || !name || !email || !password) {
    return res.status(400).json({ error: 'Invite code, name, email, and password are required.' });
  }
  if (String(password).length < 6) {
    return res.status(400).json({ error: 'Password must be at least 6 characters.' });
  }

  const db = getDb();
  const code = String(invite_code).trim().toUpperCase();
  const team = db.prepare('SELECT * FROM teams WHERE upper(invite_code) = ?').get(code);

  if (!team) {
    return res.status(404).json({ error: 'Invalid team invite code. Check with your captain.' });
  }

  const normalizedEmail = String(email).trim().toLowerCase();
  const existing = db.prepare('SELECT id FROM users WHERE lower(email) = ?').get(normalizedEmail);
  if (existing) {
    return res.status(409).json({ error: 'An account with this email already exists.' });
  }

  const userId = `usr_${crypto.randomUUID().slice(0, 8)}`;
  const now = new Date().toISOString();
  const color = AVATAR_COLORS[Math.floor(Math.random() * AVATAR_COLORS.length)];

  db.prepare(`
    INSERT INTO users (id, team_id, name, email, password_hash, role, batting_style, bowling_style, player_role, upi_id, phone, avatar_color, created_at)
    VALUES (?, ?, ?, ?, ?, 'player', ?, ?, ?, ?, ?, ?, ?)
  `).run(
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

  const user = sanitizeUser(db.prepare('SELECT * FROM users WHERE id = ?').get(userId));
  const token = signToken({ userId: user.id, teamId: team.id, role: user.role });

  broadcastToTeam(team.id, 'squad_updated', { user });

  res.status(201).json({ token, user, team });
});

router.post('/register-team', (req, res) => {
  const { team_name, home_ground, name, email, password, upi_id } = req.body || {};

  if (!team_name || !name || !email || !password) {
    return res.status(400).json({ error: 'Team name, your name, email, and password are required.' });
  }
  if (String(password).length < 6) {
    return res.status(400).json({ error: 'Password must be at least 6 characters.' });
  }

  const db = getDb();
  const normalizedEmail = String(email).trim().toLowerCase();
  const existing = db.prepare('SELECT id FROM users WHERE lower(email) = ?').get(normalizedEmail);
  if (existing) {
    return res.status(409).json({ error: 'An account with this email already exists.' });
  }

  const teamId = `team_${crypto.randomUUID().slice(0, 8)}`;
  const userId = `usr_${crypto.randomUUID().slice(0, 8)}`;
  const now = new Date().toISOString();
  const inviteCode = makeInviteCode(team_name);

  db.exec('BEGIN');
  try {
    db.prepare(`
      INSERT INTO teams (id, name, slug, invite_code, currency, home_ground, description, created_at)
      VALUES (?, ?, ?, ?, 'INR', ?, ?, ?)
    `).run(
      teamId,
      String(team_name).trim(),
      makeSlug(team_name),
      inviteCode,
      String(home_ground || '').trim(),
      'Cricket club hub for splits, stats, planning, and discussions.',
      now
    );

    db.prepare(`
      INSERT INTO users (id, team_id, name, email, password_hash, role, player_role, upi_id, avatar_color, created_at)
      VALUES (?, ?, ?, ?, ?, 'captain', 'All-rounder', ?, '#10b981', ?)
    `).run(
      userId,
      teamId,
      String(name).trim(),
      normalizedEmail,
      hashPassword(String(password)),
      String(upi_id || '').trim(),
      now
    );

    db.prepare(`
      INSERT INTO messages (id, team_id, channel, user_id, body, is_pinned, created_at)
      VALUES (?, ?, 'general', ?, ?, 1, ?)
    `).run(
      `msg_${crypto.randomUUID().slice(0, 8)}`,
      teamId,
      userId,
      `Welcome to ${String(team_name).trim()}! Share invite code ${inviteCode} with your squad to join.`,
      now
    );

    db.exec('COMMIT');
  } catch (err) {
    db.exec('ROLLBACK');
    throw err;
  }

  const team = db.prepare('SELECT * FROM teams WHERE id = ?').get(teamId);
  const user = sanitizeUser(db.prepare('SELECT * FROM users WHERE id = ?').get(userId));
  const token = signToken({ userId: user.id, teamId: team.id, role: user.role });

  res.status(201).json({ token, user, team });
});

router.get('/me', requireAuth, (req, res) => {
  const db = getDb();
  const team = db.prepare('SELECT * FROM teams WHERE id = ?').get(req.user.team_id);
  res.json({
    user: req.user,
    team,
    online_user_ids: getOnlineUserIds(req.user.team_id),
  });
});

router.patch('/profile', requireAuth, (req, res) => {
  const { name, batting_style, bowling_style, player_role, jersey_number, upi_id, phone, avatar_color } =
    req.body || {};

  const db = getDb();
  const current = db.prepare('SELECT * FROM users WHERE id = ?').get(req.user.id);

  const parsedJersey =
    jersey_number === '' || jersey_number === null || jersey_number === undefined
      ? current.jersey_number
      : Number(jersey_number);

  db.prepare(`
    UPDATE users
    SET name = ?, batting_style = ?, bowling_style = ?, player_role = ?, jersey_number = ?, upi_id = ?, phone = ?, avatar_color = ?
    WHERE id = ?
  `).run(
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

  const updated = sanitizeUser(db.prepare('SELECT * FROM users WHERE id = ?').get(req.user.id));
  broadcastToTeam(req.user.team_id, 'squad_updated', { user: updated });
  res.json({ user: updated });
});

export default router;
