/**
 * Computes exact equal splits in integer paise so sum(splits) === totalPaise.
 */
export function computeEqualSplits(totalPaise, userIds) {
  if (!Array.isArray(userIds) || userIds.length === 0) {
    throw new Error('At least one participant is required for a split.');
  }
  const uniqueIds = [...new Set(userIds)];
  const count = uniqueIds.length;
  const base = Math.floor(totalPaise / count);
  let remainder = totalPaise - base * count;

  return uniqueIds.map((userId) => {
    const extra = remainder > 0 ? 1 : 0;
    if (remainder > 0) remainder -= 1;
    return {
      user_id: userId,
      amount_paise: base + extra,
    };
  });
}

/**
 * Computes per-player financial summary and simplified settlement suggestions.
 */
export async function calculateTeamMoneySummary(db, teamId) {
  const members = await db.all(
    `SELECT id, name, role, player_role, upi_id, avatar_color, is_active
     FROM users WHERE team_id = ? ORDER BY name ASC`,
    teamId
  );

  const memberMap = new Map();
  for (const m of members) {
    memberMap.set(m.id, {
      user_id: m.id,
      name: m.name,
      role: m.role,
      upi_id: m.upi_id,
      avatar_color: m.avatar_color,
      paid_paise: 0,
      owed_paise: 0,
      settled_paid_paise: 0,
      settled_received_paise: 0,
      net_paise: 0,
    });
  }

  const expenses = await db.all(
    `SELECT id, paid_by, amount_paise FROM expenses WHERE team_id = ?`,
    teamId
  );

  let totalSpendPaise = 0;
  for (const exp of expenses) {
    totalSpendPaise += exp.amount_paise;
    const payer = memberMap.get(exp.paid_by);
    if (payer) payer.paid_paise += exp.amount_paise;
  }

  const splits = await db.all(
    `SELECT es.user_id, es.amount_paise
     FROM expense_splits es
     JOIN expenses e ON e.id = es.expense_id
     WHERE e.team_id = ?`,
    teamId
  );

  for (const sp of splits) {
    const participant = memberMap.get(sp.user_id);
    if (participant) participant.owed_paise += sp.amount_paise;
  }

  const settlements = await db.all(
    `SELECT from_user_id, to_user_id, amount_paise
     FROM settlements
     WHERE team_id = ? AND status = 'completed'`,
    teamId
  );

  let totalSettledPaise = 0;
  for (const st of settlements) {
    totalSettledPaise += st.amount_paise;
    const sender = memberMap.get(st.from_user_id);
    const receiver = memberMap.get(st.to_user_id);
    if (sender) sender.settled_paid_paise += st.amount_paise;
    if (receiver) receiver.settled_received_paise += st.amount_paise;
  }

  const balances = [];
  for (const entry of memberMap.values()) {
    entry.net_paise =
      entry.paid_paise -
      entry.owed_paise +
      entry.settled_paid_paise -
      entry.settled_received_paise;
    balances.push(entry);
  }

  const suggestedTransfers = simplifyDebts(balances);

  return {
    total_spend_paise: totalSpendPaise,
    total_settled_paise: totalSettledPaise,
    balances,
    suggested_transfers: suggestedTransfers,
  };
}

/**
 * Greedy min-cash-flow debt simplification across net balances.
 */
export function simplifyDebts(balances) {
  const creditors = [];
  const debtors = [];

  for (const b of balances) {
    if (b.net_paise > 0) {
      creditors.push({ ...b, remaining: b.net_paise });
    } else if (b.net_paise < 0) {
      debtors.push({ ...b, remaining: -b.net_paise });
    }
  }

  creditors.sort((a, b) => b.remaining - a.remaining);
  debtors.sort((a, b) => b.remaining - a.remaining);

  const transfers = [];
  let i = 0;
  let j = 0;

  while (i < debtors.length && j < creditors.length) {
    const debtor = debtors[i];
    const creditor = creditors[j];
    const amount = Math.min(debtor.remaining, creditor.remaining);

    if (amount > 0) {
      transfers.push({
        from_user_id: debtor.user_id,
        from_name: debtor.name,
        to_user_id: creditor.user_id,
        to_name: creditor.name,
        to_upi_id: creditor.upi_id || '',
        amount_paise: amount,
      });
    }

    debtor.remaining -= amount;
    creditor.remaining -= amount;
    if (debtor.remaining === 0) i += 1;
    if (creditor.remaining === 0) j += 1;
  }

  return transfers;
}

/**
 * Computes per-player Club Kitty (advance turf fund) balances and overall pool total.
 */
export async function calculateTeamKittySummary(db, teamId) {
  const members = await db.all(
    `SELECT id, name, avatar_color, is_active
     FROM users WHERE team_id = ? AND is_active = 1 ORDER BY name ASC`,
    teamId
  );

  const memberMap = new Map();
  for (const m of members) {
    memberMap.set(m.id, {
      user_id: m.id,
      name: m.name,
      avatar_color: m.avatar_color,
      deposited_paise: 0,
      deducted_paise: 0,
      balance_paise: 0,
    });
  }

  const transactions = await db.all(
    `SELECT kt.*, u.name AS user_name, uc.name AS created_by_name
     FROM kitty_transactions kt
     JOIN users u ON u.id = kt.user_id
     JOIN users uc ON uc.id = kt.created_by
     WHERE kt.team_id = ?
     ORDER BY kt.created_at DESC`,
    teamId
  );

  let totalDeposited = 0;
  let totalDeducted = 0;
  for (const tx of transactions) {
    let entry = memberMap.get(tx.user_id);
    if (!entry) {
      entry = {
        user_id: tx.user_id,
        name: tx.user_name,
        avatar_color: '#64748b',
        deposited_paise: 0,
        deducted_paise: 0,
        balance_paise: 0,
      };
      memberMap.set(tx.user_id, entry);
    }
    if (tx.tx_type === 'deduction') {
      totalDeducted += tx.amount_paise;
      entry.deducted_paise += tx.amount_paise;
    } else {
      totalDeposited += tx.amount_paise;
      entry.deposited_paise += tx.amount_paise;
    }
  }

  const member_balances = [];
  for (const entry of memberMap.values()) {
    entry.balance_paise = entry.deposited_paise - entry.deducted_paise;
    member_balances.push(entry);
  }

  return {
    total_pool_paise: totalDeposited - totalDeducted,
    total_deposited_paise: totalDeposited,
    total_deducted_paise: totalDeducted,
    member_balances,
    transactions,
  };
}
