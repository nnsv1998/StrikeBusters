import express from 'express';
import crypto from 'node:crypto';
import { getDb } from '../db.js';
import { requireAuth, requireLead, sanitizeUser } from '../auth.js';
import { broadcastToTeam, getOnlineUserIds } from '../ws.js';

const router = express.Router();
router.use(requireAuth);

router.get('/', (req, res) => {
  const db = getDb();
  const team = db.prepare('SELECT * FROM teams WHERE id = ?').get(req.user.team_id);
  const members = db
    .prepare(
      `SELECT id, team_id, name, email, role, batting_style, bowling_style, player_role, jersey_number, upi_id, phone, avatar_color, is_active, created_at
       FROM users WHERE team_id = ? AND is_active = 1
       ORDER BY CASE role WHEN 'captain' THEN 0 WHEN 'admin' THEN 1 ELSE 2 END, name ASC`
    )
    .all(req.user.team_id);

  res.json({
    team,
    members,
    online_user_ids: getOnlineUserIds(req.user.team_id),
  });
});

router.patch('/', requireLead, (req, res) => {
  const { name, home_ground, description } = req.body || {};
  const db = getDb();
  const current = db.prepare('SELECT * FROM teams WHERE id = ?').get(req.user.team_id);

  db.prepare(`UPDATE teams SET name = ?, home_ground = ?, description = ? WHERE id = ?`).run(
    name !== undefined ? String(name).trim() || current.name : current.name,
    home_ground !== undefined ? String(home_ground).trim() : current.home_ground,
    description !== undefined ? String(description).trim() : current.description,
    req.user.team_id
  );

  const team = db.prepare('SELECT * FROM teams WHERE id = ?').get(req.user.team_id);
  broadcastToTeam(req.user.team_id, 'team_updated', { team });
  res.json({ team });
});

router.post('/rotate-invite', requireLead, (req, res) => {
  const db = getDb();
  const team = db.prepare('SELECT * FROM teams WHERE id = ?').get(req.user.team_id);
  const prefix = (team.name || 'CLUB')
    .replace(/[^a-zA-Z0-9]/g, '')
    .toUpperCase()
    .slice(0, 6) || 'CLUB';
  const newCode = `${prefix}-${crypto.randomBytes(2).toString('hex').toUpperCase()}`;

  db.prepare('UPDATE teams SET invite_code = ? WHERE id = ?').run(newCode, req.user.team_id);
  const updated = db.prepare('SELECT * FROM teams WHERE id = ?').get(req.user.team_id);
  broadcastToTeam(req.user.team_id, 'team_updated', { team: updated });
  res.json({ team: updated });
});

router.patch('/members/:memberId/role', requireLead, (req, res) => {
  const { role } = req.body || {};
  if (!['captain', 'admin', 'player'].includes(role)) {
    return res.status(400).json({ error: 'Invalid role. Use captain, admin, or player.' });
  }

  const db = getDb();
  const target = db
    .prepare('SELECT * FROM users WHERE id = ? AND team_id = ?')
    .get(req.params.memberId, req.user.team_id);

  if (!target) {
    return res.status(404).json({ error: 'Player not found in this team.' });
  }

  db.prepare('UPDATE users SET role = ? WHERE id = ?').run(role, target.id);
  const updated = sanitizeUser(db.prepare('SELECT * FROM users WHERE id = ?').get(target.id));
  broadcastToTeam(req.user.team_id, 'squad_updated', { user: updated });
  res.json({ member: updated });
});

export default router;
