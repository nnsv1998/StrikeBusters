import express from 'express';
import crypto from 'node:crypto';
import { getDb } from '../db.js';
import { requireAuth, requireLead, sanitizeUser } from '../auth.js';
import { broadcastToTeam, getOnlineUserIds } from '../ws.js';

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

  res.json({
    team,
    members,
    online_user_ids: getOnlineUserIds(req.user.team_id),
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
    'SELECT * FROM users WHERE id = ? AND team_id = ?',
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

export default router;
