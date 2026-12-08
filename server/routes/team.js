import express from 'express';
import crypto from 'node:crypto';
import { getDb } from '../db.js';
import {
  hashPassword,
  requireAuth,
  requireLead,
  requireCaptain,
  sanitizeUser,
} from '../auth.js';
import { broadcastToTeam, disconnectUserFromTeam, getOnlineUserIds } from '../ws.js';

const router = express.Router();
router.use(requireAuth);

router.get('/', async (req, res) => {
  const db = getDb();
  const team = await db.get('SELECT * FROM teams WHERE id = ?', req.user.team_id);
  const members = await db.all(
    `SELECT id, team_id, name, email, role, batting_style, bowling_style, player_role, jersey_number, upi_id, phone, avatar_color, is_active, created_at
     FROM users WHERE team_id = ? AND is_active = 1
     ORDER BY CASE role WHEN 'captain' THEN 0 WHEN 'admin' THEN 1 ELSE 2 END, name ASC`,
    req.user.team_id
  );

  const isLead = ['captain', 'admin'].includes(req.user.role);
  const now = new Date().toISOString();
  const pending_resets = isLead
    ? await db.all(
        `SELECT user_id, status, created_at, expires_at
         FROM password_resets
         WHERE team_id = ? AND status IN ('requested', 'issued') AND expires_at > ?
         ORDER BY created_at DESC`,
        req.user.team_id,
        now
      )
    : [];

  res.json({
    team,
    members,
    online_user_ids: getOnlineUserIds(req.user.team_id),
    pending_resets,
  });
});

router.patch('/', requireLead, async (req, res) => {
  const { name, home_ground, description } = req.body || {};
  const db = getDb();
  const current = await db.get('SELECT * FROM teams WHERE id = ?', req.user.team_id);

  await db.run(
    `UPDATE teams SET name = ?, home_ground = ?, description = ? WHERE id = ?`,
    name !== undefined ? String(name).trim() || current.name : current.name,
    home_ground !== undefined ? String(home_ground).trim() : current.home_ground,
    description !== undefined ? String(description).trim() : current.description,
    req.user.team_id
  );

  const team = await db.get('SELECT * FROM teams WHERE id = ?', req.user.team_id);
  broadcastToTeam(req.user.team_id, 'team_updated', { team });
  res.json({ team });
});

router.post('/rotate-invite', requireLead, async (req, res) => {
  const db = getDb();
  const team = await db.get('SELECT * FROM teams WHERE id = ?', req.user.team_id);
  const prefix =
    (team.name || 'CLUB')
      .replace(/[^a-zA-Z0-9]/g, '')
      .toUpperCase()
      .slice(0, 6) || 'CLUB';
  const newCode = `${prefix}-${crypto.randomBytes(2).toString('hex').toUpperCase()}`;

  await db.run('UPDATE teams SET invite_code = ? WHERE id = ?', newCode, req.user.team_id);
  const updated = await db.get('SELECT * FROM teams WHERE id = ?', req.user.team_id);
  broadcastToTeam(req.user.team_id, 'team_updated', { team: updated });
  res.json({ team: updated });
});

router.patch('/members/:memberId/role', requireLead, async (req, res) => {
  const { role } = req.body || {};
  if (!['captain', 'admin', 'player'].includes(role)) {
    return res.status(400).json({ error: 'Invalid role. Use captain, admin, or player.' });
  }

  const db = getDb();
  const target = await db.get(
    'SELECT * FROM users WHERE id = ? AND team_id = ? AND is_active = 1',
    req.params.memberId,
    req.user.team_id
  );

  if (!target) {
    return res.status(404).json({ error: 'Player not found in this team.' });
  }

  await db.run('UPDATE users SET role = ? WHERE id = ?', role, target.id);
  const updated = sanitizeUser(await db.get('SELECT * FROM users WHERE id = ?', target.id));
  broadcastToTeam(req.user.team_id, 'squad_updated', { user: updated });
  res.json({ member: updated });
});

function generateResetCode() {
  const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let out = '';
  for (let i = 0; i < 6; i += 1) {
    out += alphabet[crypto.randomInt(0, alphabet.length)];
  }
  return out;
}

router.post('/members/:memberId/reset-code', requireLead, async (req, res) => {
  const db = getDb();
  const target = await db.get(
    'SELECT * FROM users WHERE id = ? AND team_id = ? AND is_active = 1',
    req.params.memberId,
    req.user.team_id
  );

  if (!target) {
    return res.status(404).json({ error: 'Player not found in this team.' });
  }
  if (target.id === req.user.id) {
    return res.status(400).json({ error: 'Use Change Password in your profile instead.' });
  }
  if (target.role === 'captain' && req.user.role !== 'captain') {
    return res.status(403).json({ error: 'Only a Captain can issue a reset code for a Captain.' });
  }

  const code = generateResetCode();
  const now = new Date().toISOString();
  const expiresAt = new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString();

  await db.transaction(async (tx) => {
    await tx.run(
      "DELETE FROM password_resets WHERE user_id = ? AND status != 'used'",
      target.id
    );
    await tx.run(
      `INSERT INTO password_resets (id, user_id, team_id, code_hash, status, expires_at, created_at)
       VALUES (?, ?, ?, ?, 'issued', ?, ?)`,
      `rst_${crypto.randomUUID().slice(0, 8)}`,
      target.id,
      req.user.team_id,
      hashPassword(code),
      expiresAt,
      now
    );
  });

  broadcastToTeam(req.user.team_id, 'squad_updated', { reset_issued_user_id: target.id });
  res.json({
    member_id: target.id,
    member_name: target.name,
    member_email: target.email,
    reset_code: code,
    expires_at: expiresAt,
  });
});

router.delete('/members/:memberId', requireCaptain, async (req, res) => {
  const db = getDb();
  const target = await db.get(
    'SELECT * FROM users WHERE id = ? AND team_id = ? AND is_active = 1',
    req.params.memberId,
    req.user.team_id
  );

  if (!target) {
    return res.status(404).json({ error: 'Player not found in this team.' });
  }
  if (target.id === req.user.id) {
    return res.status(400).json({ error: 'Captain cannot remove themselves from the squad.' });
  }

  await db.transaction(async (tx) => {
    await tx.run(
      'UPDATE users SET is_active = 0 WHERE id = ? AND team_id = ?',
      target.id,
      req.user.team_id
    );
    await tx.run(
      "DELETE FROM password_resets WHERE user_id = ? AND status != 'used'",
      target.id
    );
  });

  disconnectUserFromTeam(req.user.team_id, target.id, 'Removed from team by captain');
  broadcastToTeam(req.user.team_id, 'squad_updated', { removed_user_id: target.id });
  res.json({ ok: true, removed_member_id: target.id });
});

export default router;
