import express from 'express';
import crypto from 'node:crypto';
import { getDb } from '../db.js';
import { requireAuth } from '../auth.js';
import { computeEqualSplits } from '../money.js';
import { broadcastToTeam } from '../ws.js';

const router = express.Router();
router.use(requireAuth);

const VALID_CHANNELS = new Set(['general', 'match-day', 'strategy', 'money-talk']);

router.get('/', async (req, res) => {
  const db = getDb();
  const teamId = req.user.team_id;

  const plans = await db.all(
    `SELECT mp.*, u.name AS creator_name
     FROM match_plans mp
     JOIN users u ON u.id = mp.created_by
     WHERE mp.team_id = ?
     ORDER BY mp.match_datetime ASC`,
    teamId
  );

  const rsvps = await db.all(
    `SELECT r.*, u.name AS user_name, u.player_role, u.avatar_color
     FROM match_rsvps r
     JOIN match_plans mp ON mp.id = r.plan_id
     JOIN users u ON u.id = r.user_id
     WHERE mp.team_id = ?
     ORDER BY r.updated_at ASC`,
    teamId
  );

  const planExpenses = await db.all(
    `SELECT id, match_id, title, amount_paise, created_at
     FROM expenses
     WHERE team_id = ? AND match_id IS NOT NULL
     ORDER BY created_at DESC`,
    teamId
  );
  const expenseByPlan = new Map();
  for (const exp of planExpenses) {
    if (!expenseByPlan.has(exp.match_id)) {
      expenseByPlan.set(exp.match_id, exp);
    }
  }

  const rsvpByPlan = new Map();
  for (const r of rsvps) {
    if (!rsvpByPlan.has(r.plan_id)) rsvpByPlan.set(r.plan_id, []);
    rsvpByPlan.get(r.plan_id).push(r);
  }

  const kitItems = await db.all(
    `SELECT k.*, u.name AS assigned_to_name
     FROM kit_checklist k
     LEFT JOIN users u ON u.id = k.assigned_to
     WHERE k.team_id = ?
     ORDER BY k.is_ready ASC, k.created_at ASC`,
    teamId
  );

  const kitsByPlan = new Map();
  for (const k of kitItems) {
    const key = k.plan_id || '__general__';
    if (!kitsByPlan.has(key)) kitsByPlan.set(key, []);
    kitsByPlan.get(key).push(k);
  }

  const enrichedPlans = plans.map((p) => {
    let playing_xi = [];
    try {
      playing_xi = JSON.parse(p.playing_xi_json || '[]');
    } catch {
      playing_xi = [];
    }
    const maxCap = Number(p.max_players ?? 11);
    let inIdx = 0;
    const rawRsvps = rsvpByPlan.get(p.id) || [];
    const annotatedRsvps = rawRsvps.map((r) => {
      if (r.status !== 'in') {
        return { ...r, is_waitlisted: false, waitlist_rank: null };
      }
      inIdx += 1;
      const waitlisted = maxCap > 0 && inIdx > maxCap;
      return {
        ...r,
        is_waitlisted: waitlisted,
        waitlist_rank: waitlisted ? inIdx - maxCap : null,
      };
    });
    return {
      ...p,
      max_players: maxCap,
      playing_xi,
      rsvps: annotatedRsvps,
      kit_items: kitsByPlan.get(p.id) || [],
      split_expense: expenseByPlan.get(p.id) || null,
    };
  });

  const polls = await db.all(
    `SELECT p.*, u.name AS creator_name
     FROM polls p
     JOIN users u ON u.id = p.created_by
     WHERE p.team_id = ?
     ORDER BY p.is_closed ASC, p.created_at DESC`,
    teamId
  );

  const votes = await db.all(
    `SELECT pv.*, u.name AS user_name
     FROM poll_votes pv
     JOIN polls p ON p.id = pv.poll_id
     JOIN users u ON u.id = pv.user_id
     WHERE p.team_id = ?`,
    teamId
  );

  const votesByPoll = new Map();
  for (const v of votes) {
    if (!votesByPoll.has(v.poll_id)) votesByPoll.set(v.poll_id, []);
    votesByPoll.get(v.poll_id).push(v);
  }

  const enrichedPolls = polls.map((p) => {
    let options = [];
    try {
      options = JSON.parse(p.options_json || '[]');
    } catch {
      options = [];
    }
    const pollVotes = votesByPoll.get(p.id) || [];
    const counts = options.map((_, idx) => pollVotes.filter((v) => v.option_index === idx).length);
    const myVote = pollVotes.find((v) => v.user_id === req.user.id);
    return {
      ...p,
      options,
      counts,
      total_votes: pollVotes.length,
      my_vote_index: myVote ? myVote.option_index : null,
      voters: pollVotes,
    };
  });

  const notes = await db.all(
    `SELECT n.*, u.name AS updated_by_name
     FROM team_notes n
     JOIN users u ON u.id = n.updated_by
     WHERE n.team_id = ?
     ORDER BY n.updated_at DESC`,
    teamId
  );

  res.json({
    plans: enrichedPlans,
    general_kits: kitsByPlan.get('__general__') || [],
    polls: enrichedPolls,
    notes,
  });
});

router.post('/plans', async (req, res) => {
  const {
    title,
    opponent = '',
    ground,
    match_datetime,
    format = 'T20',
    estimated_cost_rupees = 0,
    fee_per_player_rupees = 0,
    max_players = 11,
    strategy_notes = '',
  } = req.body || {};

  if (!title || !ground || !match_datetime) {
    return res.status(400).json({ error: 'Title, ground, and match date/time are required.' });
  }

  const parsedCap = Number.parseInt(max_players, 10);
  const safeMaxPlayers = Number.isFinite(parsedCap) && parsedCap >= 0 ? parsedCap : 11;

  const db = getDb();
  const planId = `plan_${crypto.randomUUID().slice(0, 8)}`;
  const now = new Date().toISOString();

  await db.transaction(async (tx) => {
    await tx.run(
      `INSERT INTO match_plans (id, team_id, title, opponent, ground, match_datetime, format, estimated_cost_paise, fee_per_player_paise, max_players, strategy_notes, playing_xi_json, status, created_by, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, '[]', 'upcoming', ?, ?)`,
      planId,
      req.user.team_id,
      String(title).trim(),
      String(opponent || '').trim(),
      String(ground).trim(),
      String(match_datetime).trim(),
      String(format).trim(),
      Math.max(0, Math.round((Number(estimated_cost_rupees) || 0) * 100)),
      Math.max(0, Math.round((Number(fee_per_player_rupees) || 0) * 100)),
      safeMaxPlayers,
      String(strategy_notes || '').trim(),
      req.user.id,
      now
    );

    await tx.run(
      `INSERT INTO match_rsvps (id, plan_id, user_id, status, note, updated_at)
       VALUES (?, ?, ?, 'in', '', ?)`,
      crypto.randomUUID(),
      planId,
      req.user.id,
      now
    );
  });

  broadcastToTeam(req.user.team_id, 'planning_updated', { plan_id: planId });
  res.status(201).json({ id: planId });
});

router.patch('/plans/:id', async (req, res) => {
  const db = getDb();
  const plan = await db.get(
    'SELECT * FROM match_plans WHERE id = ? AND team_id = ?',
    req.params.id,
    req.user.team_id
  );

  if (!plan) {
    return res.status(404).json({ error: 'Match plan not found.' });
  }

  const {
    title,
    opponent,
    ground,
    match_datetime,
    format,
    estimated_cost_rupees,
    fee_per_player_rupees,
    max_players,
    strategy_notes,
    playing_xi,
    status,
  } = req.body || {};

  const validUsers = new Set(
    (await db.all('SELECT id FROM users WHERE team_id = ?', req.user.team_id)).map((u) => u.id)
  );

  let nextXiJson = plan.playing_xi_json;
  if (Array.isArray(playing_xi)) {
    const cleanXi = playing_xi.filter((id) => validUsers.has(id)).slice(0, 15);
    nextXiJson = JSON.stringify([...new Set(cleanXi)]);
  }

  const parsedCapUpdate =
    max_players !== undefined ? Number.parseInt(max_players, 10) : Number(plan.max_players ?? 11);
  const nextMaxPlayers =
    Number.isFinite(parsedCapUpdate) && parsedCapUpdate >= 0
      ? parsedCapUpdate
      : Number(plan.max_players ?? 11);

  await db.run(
    `UPDATE match_plans
     SET title = ?, opponent = ?, ground = ?, match_datetime = ?, format = ?, estimated_cost_paise = ?, fee_per_player_paise = ?, max_players = ?, strategy_notes = ?, playing_xi_json = ?, status = ?
     WHERE id = ?`,
    title !== undefined ? String(title).trim() || plan.title : plan.title,
    opponent !== undefined ? String(opponent).trim() : plan.opponent,
    ground !== undefined ? String(ground).trim() || plan.ground : plan.ground,
    match_datetime !== undefined ? String(match_datetime).trim() : plan.match_datetime,
    format !== undefined ? String(format).trim() : plan.format,
    estimated_cost_rupees !== undefined
      ? Math.max(0, Math.round((Number(estimated_cost_rupees) || 0) * 100))
      : plan.estimated_cost_paise,
    fee_per_player_rupees !== undefined
      ? Math.max(0, Math.round((Number(fee_per_player_rupees) || 0) * 100))
      : plan.fee_per_player_paise,
    nextMaxPlayers,
    strategy_notes !== undefined ? String(strategy_notes).trim() : plan.strategy_notes,
    nextXiJson,
    status !== undefined && ['upcoming', 'confirmed', 'completed', 'cancelled'].includes(status)
      ? status
      : plan.status,
    plan.id
  );

  broadcastToTeam(req.user.team_id, 'planning_updated', { plan_id: plan.id });
  res.json({ ok: true });
});

router.post('/plans/:id/rsvp', async (req, res) => {
  const { status, note = '' } = req.body || {};
  if (!['in', 'maybe', 'out'].includes(status)) {
    return res.status(400).json({ error: 'RSVP status must be in, maybe, or out.' });
  }

  const db = getDb();
  const plan = await db.get(
    'SELECT id FROM match_plans WHERE id = ? AND team_id = ?',
    req.params.id,
    req.user.team_id
  );

  if (!plan) {
    return res.status(404).json({ error: 'Match plan not found.' });
  }

  const now = new Date().toISOString();
  await db.run(
    `INSERT INTO match_rsvps (id, plan_id, user_id, status, note, updated_at)
     VALUES (?, ?, ?, ?, ?, ?)
     ON CONFLICT(plan_id, user_id) DO UPDATE SET
       status = excluded.status,
       note = excluded.note,
       updated_at = excluded.updated_at`,
    crypto.randomUUID(),
    plan.id,
    req.user.id,
    status,
    String(note || '').trim(),
    now
  );

  broadcastToTeam(req.user.team_id, 'planning_updated', { plan_id: plan.id });
  res.json({ ok: true });
});

router.post('/plans/:id/split-fee', async (req, res) => {
  const {
    amount_rupees,
    paid_by,
    include_waitlist = false,
    guest_count = 0,
    guest_host_id,
    guest_names = '',
    deduct_from_kitty = false,
  } = req.body || {};

  const db = getDb();
  const teamId = req.user.team_id;
  const plan = await db.get(
    'SELECT * FROM match_plans WHERE id = ? AND team_id = ?',
    req.params.id,
    teamId
  );
  if (!plan) {
    return res.status(404).json({ error: 'Match plan not found.' });
  }

  const inRsvps = await db.all(
    `SELECT r.user_id
     FROM match_rsvps r
     JOIN users u ON u.id = r.user_id
     WHERE r.plan_id = ? AND r.status = 'in' AND u.is_active = 1
     ORDER BY r.updated_at ASC`,
    plan.id
  );
  const maxCap = Number(plan.max_players ?? 11);
  const eligible =
    !include_waitlist && maxCap > 0 ? inRsvps.slice(0, maxCap) : inRsvps;
  const participantIds = eligible.map((r) => r.user_id);

  if (participantIds.length === 0) {
    return res.status(400).json({ error: 'No players marked IN for this match plan yet.' });
  }

  const activeUsers = new Set(
    (await db.all('SELECT id FROM users WHERE team_id = ? AND is_active = 1', teamId)).map((u) => u.id)
  );
  const payerId = paid_by && activeUsers.has(paid_by) ? paid_by : req.user.id;
  const safeGuests = Math.max(0, Math.min(10, Number.parseInt(guest_count, 10) || 0));
  const totalSlots = participantIds.length + safeGuests;

  let amountPaise = Math.round((Number(amount_rupees) || 0) * 100);
  if (amountPaise <= 0) {
    amountPaise =
      plan.estimated_cost_paise > 0
        ? plan.estimated_cost_paise
        : plan.fee_per_player_paise * totalSlots;
  }
  if (amountPaise <= 0) {
    return res.status(400).json({ error: 'Provide a match fee total greater than ₹0.' });
  }

  // Build weighted shares so any temporary Guest shares are carried by guestHostId cleanly
  const hostId =
    guest_host_id && activeUsers.has(guest_host_id) ? guest_host_id : payerId;
  const weightedMap = new Map();
  const slotLabels = [...participantIds];
  for (let g = 0; g < safeGuests; g += 1) {
    slotLabels.push(`${hostId}::guest_${g}`);
  }
  const rawSlots = computeEqualSplits(amountPaise, slotLabels);
  for (const sl of rawSlots) {
    const uid = sl.user_id.includes('::guest_') ? hostId : sl.user_id;
    weightedMap.set(uid, (weightedMap.get(uid) || 0) + sl.amount_paise);
  }
  const finalSplits = [...weightedMap.entries()].map(([user_id, amount_paise]) => ({
    user_id,
    amount_paise,
  }));

  const now = new Date().toISOString();
  const expenseId = `exp_${crypto.randomUUID().slice(0, 8)}`;
  const guestNote =
    safeGuests > 0
      ? `Includes ${safeGuests} guest(s)${guest_names ? `: ${String(guest_names).trim()}` : ''}`
      : '';
  const notes = [
    `Auto-split from ${plan.title} (${participantIds.length} IN)`,
    guestNote,
    deduct_from_kitty ? 'Also deducted from Club Kitty' : '',
  ]
    .filter(Boolean)
    .join(' · ');

  await db.transaction(async (tx) => {
    await tx.run(
      `INSERT INTO expenses (id, team_id, title, category, amount_paise, paid_by, split_type, match_id, expense_date, notes, created_by, created_at)
       VALUES (?, ?, ?, 'match_fee', ?, ?, ?, ?, ?, ?, ?, ?)`,
      expenseId,
      teamId,
      `${plan.title} Match Fee`,
      amountPaise,
      payerId,
      safeGuests > 0 ? 'custom' : 'equal',
      plan.id,
      String(plan.match_datetime || now).slice(0, 10),
      notes,
      req.user.id,
      now
    );

    for (const sp of finalSplits) {
      await tx.run(
        `INSERT INTO expense_splits (id, expense_id, user_id, amount_paise)
         VALUES (?, ?, ?, ?)`,
        crypto.randomUUID(),
        expenseId,
        sp.user_id,
        sp.amount_paise
      );

      if (deduct_from_kitty) {
        await tx.run(
          `INSERT INTO kitty_transactions (id, team_id, user_id, tx_type, amount_paise, note, expense_id, created_by, created_at)
           VALUES (?, ?, ?, 'deduction', ?, ?, ?, ?, ?)`,
          `kit_tx_${crypto.randomUUID().slice(0, 8)}`,
          teamId,
          sp.user_id,
          sp.amount_paise,
          `${plan.title} turf fee`,
          expenseId,
          req.user.id,
          now
        );
      }
    }
  });

  broadcastToTeam(teamId, 'money_updated', { expense_id: expenseId });
  broadcastToTeam(teamId, 'planning_updated', { plan_id: plan.id, split_expense_id: expenseId });
  res.status(201).json({
    expense_id: expenseId,
    amount_paise: amountPaise,
    participant_count: participantIds.length,
    guest_count: safeGuests,
  });
});

router.delete('/plans/:id', async (req, res) => {
  const db = getDb();
  const plan = await db.get(
    'SELECT * FROM match_plans WHERE id = ? AND team_id = ?',
    req.params.id,
    req.user.team_id
  );

  if (!plan) {
    return res.status(404).json({ error: 'Match plan not found.' });
  }
  const isLead = ['captain', 'admin'].includes(req.user.role);
  if (!isLead && plan.created_by !== req.user.id) {
    return res.status(403).json({ error: 'Only the creator or captain/admin can delete this plan.' });
  }

  await db.run('DELETE FROM match_plans WHERE id = ?', plan.id);
  broadcastToTeam(req.user.team_id, 'planning_updated', { deleted_plan_id: plan.id });
  res.json({ ok: true });
});

router.post('/kits', async (req, res) => {
  const { plan_id = null, item_name, assigned_to = null } = req.body || {};
  if (!item_name || !String(item_name).trim()) {
    return res.status(400).json({ error: 'Kit item name is required.' });
  }

  const db = getDb();
  const id = `kit_${crypto.randomUUID().slice(0, 8)}`;
  const now = new Date().toISOString();

  await db.run(
    `INSERT INTO kit_checklist (id, team_id, plan_id, item_name, assigned_to, is_ready, created_at)
     VALUES (?, ?, ?, ?, ?, 0, ?)`,
    id,
    req.user.team_id,
    plan_id || null,
    String(item_name).trim(),
    assigned_to || null,
    now
  );

  broadcastToTeam(req.user.team_id, 'planning_updated', { kit_id: id });
  res.status(201).json({ id });
});

router.patch('/kits/:id', async (req, res) => {
  const db = getDb();
  const item = await db.get(
    'SELECT * FROM kit_checklist WHERE id = ? AND team_id = ?',
    req.params.id,
    req.user.team_id
  );

  if (!item) {
    return res.status(404).json({ error: 'Kit item not found.' });
  }

  const { is_ready, assigned_to } = req.body || {};
  await db.run(
    `UPDATE kit_checklist SET is_ready = ?, assigned_to = ? WHERE id = ?`,
    is_ready !== undefined ? (is_ready ? 1 : 0) : item.is_ready,
    assigned_to !== undefined ? assigned_to || null : item.assigned_to,
    item.id
  );

  broadcastToTeam(req.user.team_id, 'planning_updated', { kit_id: item.id });
  res.json({ ok: true });
});

router.delete('/kits/:id', async (req, res) => {
  const db = getDb();
  const info = await db.run(
    'DELETE FROM kit_checklist WHERE id = ? AND team_id = ?',
    req.params.id,
    req.user.team_id
  );
  if (info.changes === 0) {
    return res.status(404).json({ error: 'Kit item not found.' });
  }
  broadcastToTeam(req.user.team_id, 'planning_updated', {});
  res.json({ ok: true });
});

router.post('/polls', async (req, res) => {
  const { question, options } = req.body || {};
  if (!question || !String(question).trim()) {
    return res.status(400).json({ error: 'Poll question is required.' });
  }
  const cleanOptions = Array.isArray(options)
    ? options.map((o) => String(o).trim()).filter(Boolean)
    : [];
  if (cleanOptions.length < 2) {
    return res.status(400).json({ error: 'Provide at least 2 poll options.' });
  }

  const db = getDb();
  const pollId = `poll_${crypto.randomUUID().slice(0, 8)}`;
  const now = new Date().toISOString();

  await db.run(
    `INSERT INTO polls (id, team_id, question, options_json, is_closed, created_by, created_at)
     VALUES (?, ?, ?, ?, 0, ?, ?)`,
    pollId,
    req.user.team_id,
    String(question).trim(),
    JSON.stringify(cleanOptions),
    req.user.id,
    now
  );

  broadcastToTeam(req.user.team_id, 'planning_updated', { poll_id: pollId });
  res.status(201).json({ id: pollId });
});

router.post('/polls/:id/vote', async (req, res) => {
  const { option_index } = req.body || {};
  const db = getDb();
  const poll = await db.get(
    'SELECT * FROM polls WHERE id = ? AND team_id = ?',
    req.params.id,
    req.user.team_id
  );

  if (!poll) {
    return res.status(404).json({ error: 'Poll not found.' });
  }
  if (poll.is_closed) {
    return res.status(400).json({ error: 'This poll is closed.' });
  }

  const options = JSON.parse(poll.options_json || '[]');
  const idx = Number(option_index);
  if (!Number.isInteger(idx) || idx < 0 || idx >= options.length) {
    return res.status(400).json({ error: 'Invalid option index.' });
  }

  const now = new Date().toISOString();
  await db.run(
    `INSERT INTO poll_votes (id, poll_id, user_id, option_index, created_at)
     VALUES (?, ?, ?, ?, ?)
     ON CONFLICT(poll_id, user_id) DO UPDATE SET
       option_index = excluded.option_index,
       created_at = excluded.created_at`,
    crypto.randomUUID(),
    poll.id,
    req.user.id,
    idx,
    now
  );

  broadcastToTeam(req.user.team_id, 'planning_updated', { poll_id: poll.id });
  res.json({ ok: true });
});

router.patch('/polls/:id/toggle', async (req, res) => {
  const db = getDb();
  const poll = await db.get(
    'SELECT * FROM polls WHERE id = ? AND team_id = ?',
    req.params.id,
    req.user.team_id
  );

  if (!poll) return res.status(404).json({ error: 'Poll not found.' });
  const isLead = ['captain', 'admin'].includes(req.user.role);
  if (!isLead && poll.created_by !== req.user.id) {
    return res.status(403).json({ error: 'Not authorized to close/reopen this poll.' });
  }

  await db.run('UPDATE polls SET is_closed = ? WHERE id = ?', poll.is_closed ? 0 : 1, poll.id);
  broadcastToTeam(req.user.team_id, 'planning_updated', { poll_id: poll.id });
  res.json({ ok: true });
});

router.post('/notes', async (req, res) => {
  const { title, category = 'strategy', content } = req.body || {};
  if (!title || !content) {
    return res.status(400).json({ error: 'Note title and content are required.' });
  }

  const db = getDb();
  const noteId = `note_${crypto.randomUUID().slice(0, 8)}`;
  const now = new Date().toISOString();

  await db.run(
    `INSERT INTO team_notes (id, team_id, title, category, content, updated_by, updated_at)
     VALUES (?, ?, ?, ?, ?, ?, ?)`,
    noteId,
    req.user.team_id,
    String(title).trim(),
    String(category).trim(),
    String(content).trim(),
    req.user.id,
    now
  );

  broadcastToTeam(req.user.team_id, 'planning_updated', { note_id: noteId });
  res.status(201).json({ id: noteId });
});

router.delete('/notes/:id', async (req, res) => {
  const db = getDb();
  const note = await db.get(
    'SELECT * FROM team_notes WHERE id = ? AND team_id = ?',
    req.params.id,
    req.user.team_id
  );
  if (!note) return res.status(404).json({ error: 'Note not found.' });

  await db.run('DELETE FROM team_notes WHERE id = ?', note.id);
  broadcastToTeam(req.user.team_id, 'planning_updated', {});
  res.json({ ok: true });
});

router.get('/messages', async (req, res) => {
  const db = getDb();
  const channel = req.query.channel ? String(req.query.channel) : null;

  const messages =
    channel && VALID_CHANNELS.has(channel)
      ? await db.all(
          `SELECT m.*, u.name AS user_name, u.role AS user_role, u.avatar_color
           FROM messages m
           JOIN users u ON u.id = m.user_id
           WHERE m.team_id = ? AND m.channel = ?
           ORDER BY m.created_at ASC
           LIMIT 200`,
          req.user.team_id,
          channel
        )
      : await db.all(
          `SELECT m.*, u.name AS user_name, u.role AS user_role, u.avatar_color
           FROM messages m
           JOIN users u ON u.id = m.user_id
           WHERE m.team_id = ?
           ORDER BY m.created_at ASC
           LIMIT 250`,
          req.user.team_id
        );

  res.json({ messages });
});

router.post('/messages', async (req, res) => {
  const { channel = 'general', body, reply_to_id = null } = req.body || {};
  if (!body || !String(body).trim()) {
    return res.status(400).json({ error: 'Message cannot be empty.' });
  }

  const safeChannel = VALID_CHANNELS.has(channel) ? channel : 'general';
  const db = getDb();
  const id = `msg_${crypto.randomUUID().slice(0, 8)}`;
  const now = new Date().toISOString();

  await db.run(
    `INSERT INTO messages (id, team_id, channel, user_id, body, is_pinned, reply_to_id, created_at)
     VALUES (?, ?, ?, ?, ?, 0, ?, ?)`,
    id,
    req.user.team_id,
    safeChannel,
    req.user.id,
    String(body).trim(),
    reply_to_id || null,
    now
  );

  const message = await db.get(
    `SELECT m.*, u.name AS user_name, u.role AS user_role, u.avatar_color
     FROM messages m
     JOIN users u ON u.id = m.user_id
     WHERE m.id = ?`,
    id
  );

  broadcastToTeam(req.user.team_id, 'chat_message', { message });
  res.status(201).json({ message });
});

router.patch('/messages/:id/pin', async (req, res) => {
  const db = getDb();
  const msg = await db.get(
    'SELECT * FROM messages WHERE id = ? AND team_id = ?',
    req.params.id,
    req.user.team_id
  );
  if (!msg) return res.status(404).json({ error: 'Message not found.' });

  const nextPin = msg.is_pinned ? 0 : 1;
  await db.run('UPDATE messages SET is_pinned = ? WHERE id = ?', nextPin, msg.id);
  broadcastToTeam(req.user.team_id, 'chat_updated', { message_id: msg.id, is_pinned: nextPin });
  res.json({ is_pinned: Boolean(nextPin) });
});

router.delete('/messages/:id', async (req, res) => {
  const db = getDb();
  const msg = await db.get(
    'SELECT * FROM messages WHERE id = ? AND team_id = ?',
    req.params.id,
    req.user.team_id
  );
  if (!msg) return res.status(404).json({ error: 'Message not found.' });

  const isLead = ['captain', 'admin'].includes(req.user.role);
  if (!isLead && msg.user_id !== req.user.id) {
    return res.status(403).json({ error: 'Only the author or captain/admin can delete this message.' });
  }

  await db.run('DELETE FROM messages WHERE id = ?', msg.id);
  broadcastToTeam(req.user.team_id, 'chat_updated', { deleted_id: msg.id });
  res.json({ ok: true });
});

export default router;
