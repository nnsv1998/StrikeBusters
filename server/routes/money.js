import express from 'express';
import crypto from 'node:crypto';
import { getDb } from '../db.js';
import { requireAuth } from '../auth.js';
import { calculateTeamMoneySummary, computeEqualSplits } from '../money.js';
import { broadcastToTeam } from '../ws.js';

const router = express.Router();
router.use(requireAuth);

function toPaise(rupees) {
  const num = Number(rupees);
  if (!Number.isFinite(num) || num <= 0) return null;
  return Math.round(num * 100);
}

router.get('/', (req, res) => {
  const db = getDb();
  const teamId = req.user.team_id;

  const summary = calculateTeamMoneySummary(db, teamId);

  const expenses = db
    .prepare(
      `SELECT e.*, u.name AS paid_by_name, u.upi_id AS paid_by_upi
       FROM expenses e
       JOIN users u ON u.id = e.paid_by
       WHERE e.team_id = ?
       ORDER BY e.expense_date DESC, e.created_at DESC`
    )
    .all(teamId);

  const splitRows = db
    .prepare(
      `SELECT es.*, u.name AS user_name
       FROM expense_splits es
       JOIN expenses e ON e.id = es.expense_id
       JOIN users u ON u.id = es.user_id
       WHERE e.team_id = ?`
    )
    .all(teamId);

  const splitsByExpense = new Map();
  for (const row of splitRows) {
    if (!splitsByExpense.has(row.expense_id)) {
      splitsByExpense.set(row.expense_id, []);
    }
    splitsByExpense.get(row.expense_id).push(row);
  }

  const enrichedExpenses = expenses.map((e) => ({
    ...e,
    splits: splitsByExpense.get(e.id) || [],
  }));

  const settlements = db
    .prepare(
      `SELECT s.*, uf.name AS from_name, ut.name AS to_name, ut.upi_id AS to_upi_id
       FROM settlements s
       JOIN users uf ON uf.id = s.from_user_id
       JOIN users ut ON ut.id = s.to_user_id
       WHERE s.team_id = ?
       ORDER BY s.created_at DESC`
    )
    .all(teamId);

  res.json({
    summary,
    expenses: enrichedExpenses,
    settlements,
  });
});

router.post('/expenses', (req, res) => {
  const {
    title,
    category = 'ground',
    amount_rupees,
    paid_by,
    split_type = 'equal',
    participant_ids,
    custom_splits,
    match_id = null,
    expense_date,
    notes = '',
  } = req.body || {};

  const amountPaise = toPaise(amount_rupees);
  if (!title || !String(title).trim()) {
    return res.status(400).json({ error: 'Expense title is required.' });
  }
  if (!amountPaise) {
    return res.status(400).json({ error: 'Amount must be greater than ₹0.' });
  }

  const db = getDb();
  const teamId = req.user.team_id;
  const teamMembers = db
    .prepare('SELECT id FROM users WHERE team_id = ? AND is_active = 1')
    .all(teamId);
  const validUserIds = new Set(teamMembers.map((m) => m.id));

  const payerId = paid_by || req.user.id;
  if (!validUserIds.has(payerId)) {
    return res.status(400).json({ error: 'Payer must belong to your team.' });
  }

  let computedSplits = [];
  if (split_type === 'custom') {
    if (!Array.isArray(custom_splits) || custom_splits.length === 0) {
      return res.status(400).json({ error: 'Provide custom split amounts for participants.' });
    }
    let totalSplitPaise = 0;
    for (const item of custom_splits) {
      if (!validUserIds.has(item.user_id)) {
        return res.status(400).json({ error: 'Invalid participant in custom split.' });
      }
      const partPaise = Math.round(Number(item.amount_rupees) * 100);
      if (!Number.isFinite(partPaise) || partPaise < 0) {
        return res.status(400).json({ error: 'Custom split amounts must be non-negative numbers.' });
      }
      if (partPaise > 0) {
        computedSplits.push({ user_id: item.user_id, amount_paise: partPaise });
        totalSplitPaise += partPaise;
      }
    }
    if (totalSplitPaise !== amountPaise) {
      return res.status(400).json({
        error: `Custom splits total ₹${(totalSplitPaise / 100).toFixed(2)} must equal ₹${(amountPaise / 100).toFixed(2)}.`,
      });
    }
  } else {
    const selectedIds =
      Array.isArray(participant_ids) && participant_ids.length > 0
        ? participant_ids.filter((id) => validUserIds.has(id))
        : [...validUserIds];
    if (selectedIds.length === 0) {
      return res.status(400).json({ error: 'Select at least one player to split with.' });
    }
    computedSplits = computeEqualSplits(amountPaise, selectedIds);
  }

  const expenseId = `exp_${crypto.randomUUID().slice(0, 8)}`;
  const now = new Date().toISOString();
  const dateStr = expense_date || now.slice(0, 10);

  db.exec('BEGIN');
  try {
    db.prepare(`
      INSERT INTO expenses (id, team_id, title, category, amount_paise, paid_by, split_type, match_id, expense_date, notes, created_by, created_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `).run(
      expenseId,
      teamId,
      String(title).trim(),
      String(category).trim(),
      amountPaise,
      payerId,
      split_type === 'custom' ? 'custom' : 'equal',
      match_id || null,
      dateStr,
      String(notes || '').trim(),
      req.user.id,
      now
    );

    const insertSplit = db.prepare(`
      INSERT INTO expense_splits (id, expense_id, user_id, amount_paise)
      VALUES (?, ?, ?, ?)
    `);
    for (const sp of computedSplits) {
      insertSplit.run(crypto.randomUUID(), expenseId, sp.user_id, sp.amount_paise);
    }

    db.exec('COMMIT');
  } catch (err) {
    db.exec('ROLLBACK');
    throw err;
  }

  broadcastToTeam(teamId, 'money_updated', { expense_id: expenseId });
  res.status(201).json({ id: expenseId });
});

router.delete('/expenses/:id', (req, res) => {
  const db = getDb();
  const exp = db
    .prepare('SELECT * FROM expenses WHERE id = ? AND team_id = ?')
    .get(req.params.id, req.user.team_id);

  if (!exp) {
    return res.status(404).json({ error: 'Expense not found.' });
  }

  const isLead = ['captain', 'admin'].includes(req.user.role);
  if (!isLead && exp.created_by !== req.user.id && exp.paid_by !== req.user.id) {
    return res.status(403).json({ error: 'Only the creator, payer, or captain/admin can delete this expense.' });
  }

  db.prepare('DELETE FROM expenses WHERE id = ?').run(exp.id);
  broadcastToTeam(req.user.team_id, 'money_updated', { deleted_expense_id: exp.id });
  res.json({ ok: true });
});

router.post('/settlements', (req, res) => {
  const {
    from_user_id,
    to_user_id,
    amount_rupees,
    method = 'UPI',
    upi_ref = '',
    notes = '',
  } = req.body || {};

  const amountPaise = toPaise(amount_rupees);
  if (!from_user_id || !to_user_id || from_user_id === to_user_id) {
    return res.status(400).json({ error: 'Select two different players for settlement.' });
  }
  if (!amountPaise) {
    return res.status(400).json({ error: 'Settlement amount must be greater than ₹0.' });
  }

  const db = getDb();
  const teamId = req.user.team_id;
  const fromUser = db.prepare('SELECT id FROM users WHERE id = ? AND team_id = ?').get(from_user_id, teamId);
  const toUser = db.prepare('SELECT id FROM users WHERE id = ? AND team_id = ?').get(to_user_id, teamId);
  if (!fromUser || !toUser) {
    return res.status(400).json({ error: 'Both players must belong to your team.' });
  }

  const settlementId = `settle_${crypto.randomUUID().slice(0, 8)}`;
  const now = new Date().toISOString();

  db.prepare(`
    INSERT INTO settlements (id, team_id, from_user_id, to_user_id, amount_paise, method, upi_ref, notes, status, created_by, created_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'completed', ?, ?)
  `).run(
    settlementId,
    teamId,
    from_user_id,
    to_user_id,
    amountPaise,
    String(method).trim() || 'UPI',
    String(upi_ref || '').trim(),
    String(notes || '').trim(),
    req.user.id,
    now
  );

  broadcastToTeam(teamId, 'money_updated', { settlement_id: settlementId });
  res.status(201).json({ id: settlementId });
});

router.delete('/settlements/:id', (req, res) => {
  const db = getDb();
  const st = db
    .prepare('SELECT * FROM settlements WHERE id = ? AND team_id = ?')
    .get(req.params.id, req.user.team_id);

  if (!st) {
    return res.status(404).json({ error: 'Settlement record not found.' });
  }

  const isLead = ['captain', 'admin'].includes(req.user.role);
  if (!isLead && st.created_by !== req.user.id && st.from_user_id !== req.user.id && st.to_user_id !== req.user.id) {
    return res.status(403).json({ error: 'Not authorized to remove this settlement.' });
  }

  db.prepare('DELETE FROM settlements WHERE id = ?').run(st.id);
  broadcastToTeam(req.user.team_id, 'money_updated', { deleted_settlement_id: st.id });
  res.json({ ok: true });
});

export default router;
