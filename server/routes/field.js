import express from 'express';
import crypto from 'node:crypto';
import { getDb } from '../db.js';
import { requireAuth, requireCaptain } from '../auth.js';
import { broadcastToTeam } from '../ws.js';

const router = express.Router();
router.use(requireAuth);

function sanitizePositions(positions, validUserIds) {
  if (!Array.isArray(positions)) return [];
  return positions.slice(0, 11).map((pos, idx) => ({
    id: String(pos.id || `p_${idx}`),
    role: ['wk', 'bowler', 'fielder'].includes(pos.role) ? pos.role : 'fielder',
    label: String(pos.label || 'Fielder').trim().slice(0, 32),
    x: Math.min(96, Math.max(4, Number(pos.x) || 50)),
    y: Math.min(96, Math.max(4, Number(pos.y) || 50)),
    player_id: pos.player_id && validUserIds.has(pos.player_id) ? pos.player_id : null,
    fixed: Boolean(pos.fixed),
  }));
}

function formatRow(row) {
  let positions = [];
  try {
    positions = JSON.parse(row.positions_json || '[]');
  } catch {
    positions = [];
  }
  return {
    ...row,
    is_active: Boolean(row.is_active),
    positions,
  };
}

const DEFAULT_POSITIONS = [
  { id: 'wk', role: 'wk', label: 'Keeper', x: 50, y: 27, player_id: null, fixed: true },
  { id: 'bwl', role: 'bowler', label: 'Bowler', x: 50, y: 69, player_id: null, fixed: true },
  { id: 'f1', role: 'fielder', label: '1st Slip', x: 43, y: 28, player_id: null },
  { id: 'f2', role: 'fielder', label: 'Gully', x: 35, y: 33, player_id: null },
  { id: 'f3', role: 'fielder', label: 'Backward Point', x: 27, y: 41, player_id: null },
  { id: 'f4', role: 'fielder', label: 'Cover', x: 28, y: 55, player_id: null },
  { id: 'f5', role: 'fielder', label: 'Mid-off', x: 39, y: 67, player_id: null },
  { id: 'f6', role: 'fielder', label: 'Mid-on', x: 61, y: 67, player_id: null },
  { id: 'f7', role: 'fielder', label: 'Mid-wicket', x: 70, y: 55, player_id: null },
  { id: 'f8', role: 'fielder', label: 'Third Man', x: 24, y: 18, player_id: null },
  { id: 'f9', role: 'fielder', label: 'Fine Leg', x: 74, y: 18, player_id: null },
];

router.get('/', (req, res) => {
  const db = getDb();
  let rows = db
    .prepare(
      `SELECT fs.*, u.name AS updated_by_name
       FROM field_setups fs
       LEFT JOIN users u ON u.id = fs.updated_by
       WHERE fs.team_id = ?
       ORDER BY fs.is_active DESC, fs.updated_at DESC`
    )
    .all(req.user.team_id);

  if (rows.length === 0) {
    const id = `field_${crypto.randomUUID().slice(0, 8)}`;
    const now = new Date().toISOString();
    db.prepare(`
      INSERT INTO field_setups (
        id, team_id, name, phase, bowler_type, batter_hand, pitch_condition,
        pitch_target_x, pitch_target_y, pitch_notes, positions_json, is_active, updated_by, updated_at
      )
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1, ?, ?)
    `).run(
      id,
      req.user.team_id,
      'Powerplay Attack (2 Outside)',
      'Powerplay (1-6)',
      'Right-Arm Fast',
      'RHB',
      'Turf / Good Bounce',
      46,
      42,
      'Hit top of off-stump on a 5-6m length. Keep slip & gully catching early.',
      JSON.stringify(DEFAULT_POSITIONS),
      req.user.id,
      now
    );

    rows = db
      .prepare(
        `SELECT fs.*, u.name AS updated_by_name
         FROM field_setups fs
         LEFT JOIN users u ON u.id = fs.updated_by
         WHERE fs.team_id = ?
         ORDER BY fs.is_active DESC, fs.updated_at DESC`
      )
      .all(req.user.team_id);
  }

  res.json({
    setups: rows.map(formatRow),
  });
});

router.post('/', requireCaptain, (req, res) => {
  const {
    name,
    phase = 'Powerplay (1-6)',
    bowler_type = 'Right-Arm Fast',
    batter_hand = 'RHB',
    pitch_condition = 'Turf / Balanced',
    pitch_target_x = 50,
    pitch_target_y = 36,
    pitch_notes = '',
    positions = [],
    is_active = true,
  } = req.body || {};

  if (!name || !String(name).trim()) {
    return res.status(400).json({ error: 'Field setup name is required.' });
  }

  const db = getDb();
  const teamId = req.user.team_id;
  const validUserIds = new Set(
    db.prepare('SELECT id FROM users WHERE team_id = ?').all(teamId).map((u) => u.id)
  );
  const cleanPositions = sanitizePositions(positions, validUserIds);
  const id = `field_${crypto.randomUUID().slice(0, 8)}`;
  const now = new Date().toISOString();

  db.exec('BEGIN');
  try {
    if (is_active) {
      db.prepare('UPDATE field_setups SET is_active = 0 WHERE team_id = ?').run(teamId);
    }

    db.prepare(`
      INSERT INTO field_setups (
        id, team_id, name, phase, bowler_type, batter_hand, pitch_condition,
        pitch_target_x, pitch_target_y, pitch_notes, positions_json, is_active, updated_by, updated_at
      )
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `).run(
      id,
      teamId,
      String(name).trim(),
      String(phase).trim(),
      String(bowler_type).trim(),
      batter_hand === 'LHB' ? 'LHB' : 'RHB',
      String(pitch_condition).trim(),
      Math.min(95, Math.max(5, Number(pitch_target_x) || 50)),
      Math.min(95, Math.max(5, Number(pitch_target_y) || 36)),
      String(pitch_notes || '').trim(),
      JSON.stringify(cleanPositions),
      is_active ? 1 : 0,
      req.user.id,
      now
    );

    db.exec('COMMIT');
  } catch (err) {
    db.exec('ROLLBACK');
    throw err;
  }

  broadcastToTeam(teamId, 'field_updated', { field_id: id });
  const created = db.prepare('SELECT * FROM field_setups WHERE id = ?').get(id);
  res.status(201).json({ setup: formatRow(created) });
});

router.patch('/:id', requireCaptain, (req, res) => {
  const db = getDb();
  const teamId = req.user.team_id;
  const existing = db
    .prepare('SELECT * FROM field_setups WHERE id = ? AND team_id = ?')
    .get(req.params.id, teamId);

  if (!existing) {
    return res.status(404).json({ error: 'Field setup not found.' });
  }

  const {
    name,
    phase,
    bowler_type,
    batter_hand,
    pitch_condition,
    pitch_target_x,
    pitch_target_y,
    pitch_notes,
    positions,
    is_active,
  } = req.body || {};

  const validUserIds = new Set(
    db.prepare('SELECT id FROM users WHERE team_id = ?').all(teamId).map((u) => u.id)
  );
  const nextPositionsJson =
    positions !== undefined
      ? JSON.stringify(sanitizePositions(positions, validUserIds))
      : existing.positions_json;
  const now = new Date().toISOString();

  db.exec('BEGIN');
  try {
    if (is_active === true) {
      db.prepare('UPDATE field_setups SET is_active = 0 WHERE team_id = ?').run(teamId);
    }

    db.prepare(`
      UPDATE field_setups
      SET name = ?, phase = ?, bowler_type = ?, batter_hand = ?, pitch_condition = ?,
          pitch_target_x = ?, pitch_target_y = ?, pitch_notes = ?, positions_json = ?,
          is_active = ?, updated_by = ?, updated_at = ?
      WHERE id = ?
    `).run(
      name !== undefined ? String(name).trim() || existing.name : existing.name,
      phase !== undefined ? String(phase).trim() : existing.phase,
      bowler_type !== undefined ? String(bowler_type).trim() : existing.bowler_type,
      batter_hand !== undefined ? (batter_hand === 'LHB' ? 'LHB' : 'RHB') : existing.batter_hand,
      pitch_condition !== undefined ? String(pitch_condition).trim() : existing.pitch_condition,
      pitch_target_x !== undefined
        ? Math.min(95, Math.max(5, Number(pitch_target_x) || 50))
        : existing.pitch_target_x,
      pitch_target_y !== undefined
        ? Math.min(95, Math.max(5, Number(pitch_target_y) || 36))
        : existing.pitch_target_y,
      pitch_notes !== undefined ? String(pitch_notes).trim() : existing.pitch_notes,
      nextPositionsJson,
      is_active !== undefined ? (is_active ? 1 : 0) : existing.is_active,
      req.user.id,
      now,
      existing.id
    );

    db.exec('COMMIT');
  } catch (err) {
    db.exec('ROLLBACK');
    throw err;
  }

  broadcastToTeam(teamId, 'field_updated', { field_id: existing.id });
  const updated = db.prepare('SELECT * FROM field_setups WHERE id = ?').get(existing.id);
  res.json({ setup: formatRow(updated) });
});

router.post('/:id/activate', requireCaptain, (req, res) => {
  const db = getDb();
  const teamId = req.user.team_id;
  const existing = db
    .prepare('SELECT id FROM field_setups WHERE id = ? AND team_id = ?')
    .get(req.params.id, teamId);

  if (!existing) {
    return res.status(404).json({ error: 'Field setup not found.' });
  }

  const now = new Date().toISOString();
  db.exec('BEGIN');
  try {
    db.prepare('UPDATE field_setups SET is_active = 0 WHERE team_id = ?').run(teamId);
    db.prepare('UPDATE field_setups SET is_active = 1, updated_by = ?, updated_at = ? WHERE id = ?').run(
      req.user.id,
      now,
      existing.id
    );
    db.exec('COMMIT');
  } catch (err) {
    db.exec('ROLLBACK');
    throw err;
  }

  broadcastToTeam(teamId, 'field_updated', { field_id: existing.id });
  res.json({ ok: true });
});

router.delete('/:id', requireCaptain, (req, res) => {
  const db = getDb();
  const info = db
    .prepare('DELETE FROM field_setups WHERE id = ? AND team_id = ?')
    .run(req.params.id, req.user.team_id);

  if (info.changes === 0) {
    return res.status(404).json({ error: 'Field setup not found.' });
  }

  broadcastToTeam(req.user.team_id, 'field_updated', { deleted_field_id: req.params.id });
  res.json({ ok: true });
});

export default router;
