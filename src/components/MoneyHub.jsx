import React, { useState } from 'react';
import {
  IndianRupee,
  Plus,
  ArrowRight,
  CheckCircle2,
  Trash2,
  Copy,
  Check,
  ExternalLink,
  X,
  Wallet,
  Receipt,
  History,
  PiggyBank,
  MessageCircle,
} from 'lucide-react';
import { apiRequest } from '../lib/api.js';
import { formatINR, formatSignedINR, buildUpiLink, formatShortDate } from '../lib/format.js';

const CATEGORIES = [
  { id: 'ground', label: 'Ground / Turf' },
  { id: 'equipment', label: 'Balls & Gear' },
  { id: 'match_fee', label: 'Match Fee' },
  { id: 'refreshments', label: 'Refreshments' },
  { id: 'jersey', label: 'Jerseys' },
  { id: 'tournament', label: 'Tournament' },
  { id: 'other', label: 'Other' },
];

export default function MoneyHub({ user, members, money, onRefresh }) {
  const [tab, setTab] = useState('balances'); // 'balances' | 'expenses' | 'settlements' | 'kitty'
  const [showExpenseModal, setShowExpenseModal] = useState(false);
  const [showSettleModal, setShowSettleModal] = useState(false);
  const [showKittyModal, setShowKittyModal] = useState(false);
  const [expandedExpenseId, setExpandedExpenseId] = useState(null);
  const [copiedUpi, setCopiedUpi] = useState('');
  const [copiedReminders, setCopiedReminders] = useState(false);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  // Expense form state
  const [expTitle, setExpTitle] = useState('');
  const [expCategory, setExpCategory] = useState('ground');
  const [expAmount, setExpAmount] = useState('');
  const [expPaidBy, setExpPaidBy] = useState(user.id);
  const [expDate, setExpDate] = useState(new Date().toISOString().slice(0, 10));
  const [expNotes, setExpNotes] = useState('');
  const [splitType, setSplitType] = useState('equal');
  const [selectedIds, setSelectedIds] = useState(() => members.map((m) => m.id));
  const [customAmounts, setCustomAmounts] = useState({});

  // Settlement form state
  const [settleFrom, setSettleFrom] = useState(user.id);
  const [settleTo, setSettleTo] = useState(members.find((m) => m.id !== user.id)?.id || user.id);
  const [settleAmount, setSettleAmount] = useState('');
  const [settleMethod, setSettleMethod] = useState('UPI');
  const [settleRef, setSettleRef] = useState('');
  const [settleNotes, setSettleNotes] = useState('');

  // Club Kitty form state
  const [kittyTxType, setKittyTxType] = useState('deposit');
  const [kittyUserId, setKittyUserId] = useState(user.id);
  const [kittyAmount, setKittyAmount] = useState('');
  const [kittyNote, setKittyNote] = useState('');
  const [kittyParticipantIds, setKittyParticipantIds] = useState(() => members.map((m) => m.id));

  const kitty = money?.kitty || {
    total_pool_paise: 0,
    total_deposited_paise: 0,
    total_deducted_paise: 0,
    member_balances: [],
    transactions: [],
  };

  const summary = money?.summary || {
    total_spend_paise: 0,
    total_settled_paise: 0,
    balances: [],
    suggested_transfers: [],
  };
  const myBalance = summary.balances.find((b) => b.user_id === user.id)?.net_paise || 0;
  const isLead = ['captain', 'admin'].includes(user.role);

  function openExpenseModal() {
    setError('');
    setExpPaidBy(user.id);
    setSelectedIds(members.map((m) => m.id));
    setCustomAmounts({});
    setShowExpenseModal(true);
  }

  function openSettleWithPrefill(transfer) {
    setError('');
    if (transfer) {
      setSettleFrom(transfer.from_user_id);
      setSettleTo(transfer.to_user_id);
      setSettleAmount((transfer.amount_paise / 100).toFixed(2).replace(/\.00$/, ''));
    } else {
      setSettleFrom(user.id);
      setSettleTo(members.find((m) => m.id !== user.id)?.id || user.id);
      setSettleAmount('');
    }
    setSettleMethod('UPI');
    setSettleRef('');
    setSettleNotes('');
    setShowSettleModal(true);
  }

  function toggleParticipant(id) {
    setSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    );
  }

  async function handleAddExpense(e) {
    e.preventDefault();
    setError('');
    setBusy(true);
    try {
      const payload = {
        title: expTitle,
        category: expCategory,
        amount_rupees: Number(expAmount),
        paid_by: expPaidBy,
        split_type: splitType,
        expense_date: expDate,
        notes: expNotes,
      };
      if (splitType === 'equal') {
        payload.participant_ids = selectedIds;
      } else {
        payload.custom_splits = members.map((m) => ({
          user_id: m.id,
          amount_rupees: Number(customAmounts[m.id] || 0),
        }));
      }

      await apiRequest('/api/money/expenses', { method: 'POST', body: payload });
      setExpTitle('');
      setExpAmount('');
      setExpNotes('');
      setShowExpenseModal(false);
      await onRefresh();
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  async function handleAddSettlement(e) {
    e.preventDefault();
    setError('');
    setBusy(true);
    try {
      await apiRequest('/api/money/settlements', {
        method: 'POST',
        body: {
          from_user_id: settleFrom,
          to_user_id: settleTo,
          amount_rupees: Number(settleAmount),
          method: settleMethod,
          upi_ref: settleRef,
          notes: settleNotes,
        },
      });
      setShowSettleModal(false);
      await onRefresh();
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  async function handleDeleteExpense(id) {
    try {
      await apiRequest(`/api/money/expenses/${id}`, { method: 'DELETE' });
      await onRefresh();
    } catch (err) {
      alert(err.message);
    }
  }

  async function handleDeleteSettlement(id) {
    try {
      await apiRequest(`/api/money/settlements/${id}`, { method: 'DELETE' });
      await onRefresh();
    } catch (err) {
      alert(err.message);
    }
  }

  function copyUpi(upi) {
    navigator.clipboard?.writeText(upi);
    setCopiedUpi(upi);
    setTimeout(() => setCopiedUpi(''), 2000);
  }

  function buildReminderMessage(transfers) {
    const lines = [
      '*StrikeBusters Settle-Up Reminder*',
      ...transfers.map((t, i) => {
        const amt = formatINR(t.amount_paise, { showDecimals: true });
        const upi = t.to_upi_id ? ` (UPI: ${t.to_upi_id})` : '';
        return `${i + 1}. ${t.from_name} → ${t.to_name}: ${amt}${upi}`;
      }),
      '',
      'Open StrikeBusters MoneyHub to pay via UPI & tap Mark Paid.',
    ];
    return lines.join('\n');
  }

  function copyReminders() {
    if (summary.suggested_transfers.length === 0) return;
    navigator.clipboard?.writeText(buildReminderMessage(summary.suggested_transfers));
    setCopiedReminders(true);
    setTimeout(() => setCopiedReminders(false), 2000);
  }

  function openKittyModal(txType) {
    setError('');
    setKittyTxType(txType);
    setKittyUserId(user.id);
    setKittyAmount('');
    setKittyNote(txType === 'deposit' ? 'Monthly turf advance' : 'Turf booking deduction');
    setKittyParticipantIds(members.map((m) => m.id));
    setShowKittyModal(true);
  }

  async function handleSaveKitty(e) {
    e.preventDefault();
    setError('');
    setBusy(true);
    try {
      await apiRequest('/api/money/kitty', {
        method: 'POST',
        body: {
          tx_type: kittyTxType,
          amount_rupees: Number(kittyAmount),
          user_id: kittyUserId,
          participant_ids: kittyParticipantIds,
          note: kittyNote,
        },
      });
      setShowKittyModal(false);
      await onRefresh();
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  async function handleDeleteKittyTx(id) {
    try {
      await apiRequest(`/api/money/kitty/${id}`, { method: 'DELETE' });
      await onRefresh();
    } catch (err) {
      alert(err.message);
    }
  }

  const customTotal = members.reduce((sum, m) => sum + (Number(customAmounts[m.id]) || 0), 0);
  const customDiff = (Number(expAmount) || 0) - customTotal;

  return (
    <div className="space-y-5">
      {/* Top Action Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h2 className="text-xl font-bold text-white flex items-center gap-2">
            <IndianRupee className="w-5 h-5 text-emerald-400" />
            Money, Splits &amp; UPI Settlements
          </h2>
          <p className="text-xs sm:text-sm text-slate-400">
            Track turf bookings, leather balls, match fees &amp; instant simplified settlements.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => openSettleWithPrefill(null)}
            className="flex-1 sm:flex-initial inline-flex items-center justify-center gap-1.5 bg-slate-800 hover:bg-slate-700 border border-slate-700 text-slate-100 text-xs sm:text-sm font-medium px-3.5 py-2.5 rounded-xl transition cursor-pointer"
          >
            <CheckCircle2 className="w-4 h-4 text-emerald-400" />
            Record Payment
          </button>
          <button
            type="button"
            onClick={openExpenseModal}
            className="flex-1 sm:flex-initial inline-flex items-center justify-center gap-1.5 bg-emerald-500 hover:bg-emerald-400 text-slate-950 text-xs sm:text-sm font-semibold px-3.5 py-2.5 rounded-xl transition cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            Add Split Expense
          </button>
        </div>
      </div>

      {/* Summary Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5">
        <div className="rounded-2xl bg-slate-900 border border-slate-800 p-4">
          <div className="text-xs text-slate-400">Your Net Position</div>
          <div
            className={`text-2xl font-bold mt-1 ${
              myBalance > 0
                ? 'text-emerald-400'
                : myBalance < 0
                ? 'text-rose-400'
                : 'text-slate-200'
            }`}
          >
            {formatSignedINR(myBalance)}
          </div>
          <div className="text-xs text-slate-400 mt-1">
            {myBalance > 0
              ? 'Net amount owed to you'
              : myBalance < 0
              ? 'Net amount you owe the group'
              : 'Zero balance — all settled'}
          </div>
        </div>

        <div className="rounded-2xl bg-slate-900 border border-slate-800 p-4">
          <div className="text-xs text-slate-400">Total Club Spend</div>
          <div className="text-2xl font-bold text-white mt-1">
            {formatINR(summary.total_spend_paise)}
          </div>
          <div className="text-xs text-slate-400 mt-1">
            Across {money?.expenses?.length || 0} shared expenses
          </div>
        </div>

        <div className="rounded-2xl bg-slate-900 border border-slate-800 p-4">
          <div className="text-xs text-slate-400">Total Settled</div>
          <div className="text-2xl font-bold text-sky-400 mt-1">
            {formatINR(summary.total_settled_paise)}
          </div>
          <div className="text-xs text-slate-400 mt-1">
            {summary.suggested_transfers.length} pending transfer(s) to clear all debts
          </div>
        </div>
      </div>

      {/* Sub-navigation tabs */}
      <div className="flex flex-wrap gap-1.5 bg-slate-900 p-1 rounded-xl border border-slate-800 w-full sm:w-fit">
        {[
          { id: 'balances', label: 'Balances & Pay', icon: Wallet },
          { id: 'expenses', label: `Expenses (${money?.expenses?.length || 0})`, icon: Receipt },
          { id: 'settlements', label: `Payments (${money?.settlements?.length || 0})`, icon: History },
          { id: 'kitty', label: `Club Kitty (${formatINR(kitty.total_pool_paise)})`, icon: PiggyBank },
        ].map((item) => {
          const Icon = item.icon;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => setTab(item.id)}
              className={`flex-1 sm:flex-initial inline-flex items-center justify-center gap-1.5 px-3.5 py-2 rounded-lg text-xs sm:text-sm font-medium transition cursor-pointer ${
                tab === item.id
                  ? 'bg-emerald-500 text-slate-950 font-semibold'
                  : 'text-slate-400 hover:text-white'
              }`}
            >
              <Icon className="w-3.5 h-3.5" />
              {item.label}
            </button>
          );
        })}
      </div>

      {tab === 'balances' && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          {/* Simplified Transfers */}
          <div className="rounded-2xl bg-slate-900 border border-slate-800 p-4 sm:p-5">
            <div className="flex flex-wrap items-start justify-between gap-2 mb-4">
              <div>
                <h3 className="font-semibold text-white mb-1">Simplified Settle-Up Plan</h3>
                <p className="text-xs text-slate-400">
                  Minimum UPI transfers needed for the entire squad to break even.
                </p>
              </div>
              {summary.suggested_transfers.length > 0 && (
                <div className="flex items-center gap-1.5 shrink-0">
                  <button
                    type="button"
                    onClick={copyReminders}
                    className="inline-flex items-center gap-1 text-[11px] font-semibold bg-slate-800 hover:bg-slate-700 border border-slate-700 text-slate-200 px-2.5 py-1.5 rounded-lg cursor-pointer"
                  >
                    {copiedReminders ? (
                      <Check className="w-3.5 h-3.5 text-emerald-400" />
                    ) : (
                      <Copy className="w-3.5 h-3.5" />
                    )}
                    {copiedReminders ? 'Copied!' : 'Copy'}
                  </button>
                  <a
                    href={`https://wa.me/?text=${encodeURIComponent(
                      buildReminderMessage(summary.suggested_transfers)
                    )}`}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1 text-[11px] font-semibold bg-emerald-500/15 hover:bg-emerald-500/25 border border-emerald-500/35 text-emerald-300 px-2.5 py-1.5 rounded-lg"
                  >
                    <MessageCircle className="w-3.5 h-3.5" />
                    WhatsApp
                  </a>
                </div>
              )}
            </div>

            {summary.suggested_transfers.length === 0 ? (
              <div className="rounded-xl bg-emerald-500/10 border border-emerald-500/20 p-4 text-sm text-emerald-300 text-center">
                Everyone in the squad is completely settled up!
              </div>
            ) : (
              <div className="space-y-3">
                {summary.suggested_transfers.map((t, idx) => {
                  const upiLink = buildUpiLink({
                    upiId: t.to_upi_id,
                    name: t.to_name,
                    amountPaise: t.amount_paise,
                    note: 'StrikeBusters Cricket Split',
                  });
                  return (
                    <div
                      key={`${t.from_user_id}-${t.to_user_id}-${idx}`}
                      className="rounded-xl bg-slate-950/80 border border-slate-800 p-3.5 space-y-2.5"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-2 text-sm min-w-0">
                          <span className="font-semibold text-rose-300 truncate">{t.from_name}</span>
                          <ArrowRight className="w-4 h-4 text-slate-500 shrink-0" />
                          <span className="font-semibold text-emerald-300 truncate">{t.to_name}</span>
                        </div>
                        <span className="text-base font-bold text-white shrink-0">
                          {formatINR(t.amount_paise, { showDecimals: true })}
                        </span>
                      </div>

                      <div className="flex flex-wrap items-center justify-between gap-2 pt-1 border-t border-slate-800/80">
                        {t.to_upi_id ? (
                          <div className="flex items-center gap-1.5 text-xs text-slate-400">
                            <span className="font-mono text-slate-300">{t.to_upi_id}</span>
                            <button
                              type="button"
                              onClick={() => copyUpi(t.to_upi_id)}
                              className="p-1 hover:text-white cursor-pointer"
                              title="Copy UPI ID"
                            >
                              {copiedUpi === t.to_upi_id ? (
                                <Check className="w-3.5 h-3.5 text-emerald-400" />
                              ) : (
                                <Copy className="w-3.5 h-3.5" />
                              )}
                            </button>
                          </div>
                        ) : (
                          <span className="text-xs text-slate-500">No UPI ID saved yet</span>
                        )}

                        <div className="flex items-center gap-2">
                          <a
                            href={`https://wa.me/?text=${encodeURIComponent(
                              `Hey ${t.from_name}, friendly cricket split reminder: please pay ${formatINR(
                                t.amount_paise,
                                { showDecimals: true }
                              )} to ${t.to_name}${t.to_upi_id ? ` (UPI: ${t.to_upi_id})` : ''}.`
                            )}`}
                            target="_blank"
                            rel="noopener noreferrer"
                            title="Send WhatsApp reminder"
                            className="inline-flex items-center gap-1 text-xs bg-slate-800 hover:bg-slate-700 text-slate-200 border border-slate-700 px-2 py-1 rounded-lg transition"
                          >
                            <MessageCircle className="w-3 h-3 text-emerald-400" />
                          </a>
                          {upiLink && (
                            <a
                              href={upiLink}
                              className="inline-flex items-center gap-1 text-xs bg-sky-500/15 hover:bg-sky-500/25 text-sky-300 border border-sky-500/30 px-2.5 py-1 rounded-lg transition"
                            >
                              Pay UPI <ExternalLink className="w-3 h-3" />
                            </a>
                          )}
                          <button
                            type="button"
                            onClick={() => openSettleWithPrefill(t)}
                            className="inline-flex items-center gap-1 text-xs bg-emerald-500/15 hover:bg-emerald-500/25 text-emerald-300 border border-emerald-500/30 px-2.5 py-1 rounded-lg transition cursor-pointer"
                          >
                            Mark Paid
                          </button>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          {/* Squad Ledger */}
          <div className="rounded-2xl bg-slate-900 border border-slate-800 p-4 sm:p-5">
            <h3 className="font-semibold text-white mb-1">Player Ledger</h3>
            <p className="text-xs text-slate-400 mb-4">
              Paid minus shared splits, adjusted for completed payments.
            </p>
            <div className="space-y-2.5">
              {summary.balances.map((b) => (
                <div
                  key={b.user_id}
                  className="flex items-center justify-between gap-3 rounded-xl bg-slate-950/70 border border-slate-800 px-3.5 py-3"
                >
                  <div className="min-w-0">
                    <div className="text-sm font-semibold text-white flex items-center gap-2">
                      <span
                        className="w-2.5 h-2.5 rounded-full shrink-0"
                        style={{ backgroundColor: b.avatar_color }}
                      />
                      <span className="truncate">{b.name}</span>
                      {b.user_id === user.id && (
                        <span className="text-[10px] bg-slate-800 text-slate-300 px-1.5 py-0.5 rounded">
                          You
                        </span>
                      )}
                    </div>
                    <div className="text-[11px] text-slate-400 mt-0.5">
                      Paid {formatINR(b.paid_paise)} &middot; Share {formatINR(b.owed_paise)}
                    </div>
                  </div>
                  <div
                    className={`text-sm font-bold shrink-0 ${
                      b.net_paise > 0
                        ? 'text-emerald-400'
                        : b.net_paise < 0
                        ? 'text-rose-400'
                        : 'text-slate-400'
                    }`}
                  >
                    {formatSignedINR(b.net_paise)}
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {tab === 'expenses' && (
        <div className="space-y-3">
          {(money?.expenses || []).length === 0 ? (
            <div className="rounded-2xl bg-slate-900 border border-slate-800 p-8 text-center text-sm text-slate-400">
              No expenses recorded yet. Click &ldquo;Add Split Expense&rdquo; to log turf or equipment costs.
            </div>
          ) : (
            money.expenses.map((exp) => {
              const isOpen = expandedExpenseId === exp.id;
              const canDelete = isLead || exp.created_by === user.id || exp.paid_by === user.id;
              return (
                <div
                  key={exp.id}
                  className="rounded-2xl bg-slate-900 border border-slate-800 p-4"
                >
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                    <button
                      type="button"
                      onClick={() => setExpandedExpenseId(isOpen ? null : exp.id)}
                      className="text-left flex-1 cursor-pointer"
                    >
                      <div className="flex items-center gap-2">
                        <span className="text-[11px] uppercase tracking-wider font-semibold px-2 py-0.5 rounded bg-slate-800 text-emerald-300">
                          {exp.category}
                        </span>
                        <span className="text-xs text-slate-400">
                          {formatShortDate(exp.expense_date)}
                        </span>
                      </div>
                      <h4 className="text-base font-semibold text-white mt-1">{exp.title}</h4>
                      <p className="text-xs text-slate-400 mt-0.5">
                        Paid by <span className="text-slate-200">{exp.paid_by_name}</span> &middot; Split{' '}
                        {exp.split_type} ({exp.splits.length} players)
                      </p>
                    </button>

                    <div className="flex items-center justify-between sm:justify-end gap-3">
                      <div className="text-lg font-bold text-white">
                        {formatINR(exp.amount_paise, { showDecimals: true })}
                      </div>
                      {canDelete && (
                        <button
                          type="button"
                          onClick={() => handleDeleteExpense(exp.id)}
                          className="p-2 text-slate-500 hover:text-rose-400 transition cursor-pointer"
                          title="Delete expense"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      )}
                    </div>
                  </div>

                  {isOpen && (
                    <div className="mt-3 pt-3 border-t border-slate-800 space-y-2">
                      {exp.notes && <p className="text-xs text-slate-300">{exp.notes}</p>}
                      <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                        {exp.splits.map((sp) => (
                          <div
                            key={sp.id}
                            className="flex items-center justify-between bg-slate-950/70 border border-slate-800 rounded-lg px-2.5 py-1.5 text-xs"
                          >
                            <span className="text-slate-300 truncate">{sp.user_name}</span>
                            <span className="font-semibold text-white ml-2">
                              {formatINR(sp.amount_paise, { showDecimals: true })}
                            </span>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}
                </div>
              );
            })
          )}
        </div>
      )}

      {tab === 'settlements' && (
        <div className="space-y-3">
          {(money?.settlements || []).length === 0 ? (
            <div className="rounded-2xl bg-slate-900 border border-slate-800 p-8 text-center text-sm text-slate-400">
              No settlements logged yet.
            </div>
          ) : (
            money.settlements.map((st) => {
              const canDelete =
                isLead ||
                st.created_by === user.id ||
                st.from_user_id === user.id ||
                st.to_user_id === user.id;
              return (
                <div
                  key={st.id}
                  className="rounded-2xl bg-slate-900 border border-slate-800 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-2"
                >
                  <div>
                    <div className="text-sm font-semibold text-white flex items-center gap-1.5">
                      <span className="text-emerald-300">{st.from_name}</span>
                      <ArrowRight className="w-3.5 h-3.5 text-slate-500" />
                      <span className="text-sky-300">{st.to_name}</span>
                    </div>
                    <div className="text-xs text-slate-400 mt-0.5">
                      {st.method}
                      {st.upi_ref ? ` · Ref: ${st.upi_ref}` : ''} · {formatShortDate(st.created_at)}
                    </div>
                    {st.notes && <div className="text-xs text-slate-300 mt-1">{st.notes}</div>}
                  </div>

                  <div className="flex items-center gap-3">
                    <span className="text-base font-bold text-emerald-400">
                      {formatINR(st.amount_paise, { showDecimals: true })}
                    </span>
                    {canDelete && (
                      <button
                        type="button"
                        onClick={() => handleDeleteSettlement(st.id)}
                        className="p-1.5 text-slate-500 hover:text-rose-400 cursor-pointer"
                        title="Remove payment"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    )}
                  </div>
                </div>
              );
            })
          )}
        </div>
      )}

      {tab === 'kitty' && (
        <div className="space-y-4">
          <div className="rounded-2xl bg-slate-900 border border-slate-800 p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div>
              <div className="text-xs text-slate-400 flex items-center gap-1.5">
                <PiggyBank className="w-4 h-4 text-emerald-400" />
                Club Kitty / Advance Turf Fund Pool
              </div>
              <div
                className={`text-2xl sm:text-3xl font-bold mt-1 ${
                  kitty.total_pool_paise >= 0 ? 'text-emerald-400' : 'text-rose-400'
                }`}
              >
                {formatINR(kitty.total_pool_paise)}
              </div>
              <p className="text-xs text-slate-400 mt-1">
                Deposited {formatINR(kitty.total_deposited_paise)} &middot; Used{' '}
                {formatINR(kitty.total_deducted_paise)}
              </p>
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => openKittyModal('deposit')}
                className="inline-flex items-center gap-1.5 bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-semibold text-xs sm:text-sm px-3.5 py-2 rounded-xl cursor-pointer"
              >
                <Plus className="w-4 h-4" /> Top Up Kitty
              </button>
              <button
                type="button"
                onClick={() => openKittyModal('deduction')}
                className="inline-flex items-center gap-1.5 bg-slate-800 hover:bg-slate-700 border border-slate-700 text-slate-100 font-medium text-xs sm:text-sm px-3.5 py-2 rounded-xl cursor-pointer"
              >
                Deduct Turf Fee
              </button>
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            <div className="rounded-2xl bg-slate-900 border border-slate-800 p-4 sm:p-5 space-y-2.5">
              <h3 className="font-semibold text-white text-sm">Player Advance Balances</h3>
              {kitty.member_balances.map((mb) => (
                <div
                  key={mb.user_id}
                  className="flex items-center justify-between rounded-xl bg-slate-950/70 border border-slate-800 px-3.5 py-2.5"
                >
                  <div>
                    <div className="text-sm font-semibold text-white">{mb.name}</div>
                    <div className="text-[11px] text-slate-400">
                      In {formatINR(mb.deposited_paise)} &middot; Used{' '}
                      {formatINR(mb.deducted_paise)}
                    </div>
                  </div>
                  <div
                    className={`text-sm font-bold ${
                      mb.balance_paise > 0
                        ? 'text-emerald-400'
                        : mb.balance_paise < 0
                        ? 'text-rose-400'
                        : 'text-slate-400'
                    }`}
                  >
                    {formatSignedINR(mb.balance_paise)}
                  </div>
                </div>
              ))}
            </div>

            <div className="rounded-2xl bg-slate-900 border border-slate-800 p-4 sm:p-5 space-y-2.5">
              <h3 className="font-semibold text-white text-sm">
                Kitty History ({kitty.transactions.length})
              </h3>
              {kitty.transactions.length === 0 ? (
                <p className="text-xs text-slate-400">
                  No kitty deposits yet. Collect monthly advances with Top Up Kitty!
                </p>
              ) : (
                <div className="space-y-2 max-h-80 overflow-y-auto">
                  {kitty.transactions.map((tx) => {
                    const canDel = isLead || tx.created_by === user.id;
                    return (
                      <div
                        key={tx.id}
                        className="flex items-center justify-between gap-2 rounded-xl bg-slate-950/70 border border-slate-800 px-3 py-2 text-xs"
                      >
                        <div className="min-w-0">
                          <div className="font-semibold text-white truncate">
                            {tx.user_name}{' '}
                            <span
                              className={
                                tx.tx_type === 'deposit' ? 'text-emerald-400' : 'text-amber-300'
                              }
                            >
                              ({tx.tx_type === 'deposit' ? 'Top-Up' : 'Turf Deduction'})
                            </span>
                          </div>
                          <div className="text-[11px] text-slate-400 truncate">
                            {tx.note} &middot; {formatShortDate(tx.created_at)}
                          </div>
                        </div>
                        <div className="flex items-center gap-2 shrink-0">
                          <span
                            className={`font-bold ${
                              tx.tx_type === 'deposit' ? 'text-emerald-400' : 'text-rose-300'
                            }`}
                          >
                            {tx.tx_type === 'deposit' ? '+' : '-'}
                            {formatINR(tx.amount_paise)}
                          </span>
                          {canDel && (
                            <button
                              type="button"
                              onClick={() => handleDeleteKittyTx(tx.id)}
                              className="p-1 text-slate-500 hover:text-rose-400 cursor-pointer"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Add Expense Modal */}
      {showExpenseModal && (
        <div className="fixed inset-0 z-50 bg-black/70 backdrop-blur-sm flex items-end sm:items-center justify-center p-0 sm:p-4">
          <div className="bg-slate-900 border border-slate-700 w-full sm:max-w-lg rounded-t-2xl sm:rounded-2xl max-h-[90dvh] overflow-y-auto p-5">
            <div className="flex items-center justify-between mb-4">
              <h3 className="text-lg font-bold text-white">Add Split Expense</h3>
              <button
                type="button"
                onClick={() => setShowExpenseModal(false)}
                className="p-1.5 text-slate-400 hover:text-white cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {error && (
              <div className="mb-3 rounded-xl bg-rose-500/10 border border-rose-500/30 p-3 text-xs text-rose-300">
                {error}
              </div>
            )}

            <form onSubmit={handleAddExpense} className="space-y-3.5">
              <div>
                <label className="block text-xs text-slate-300 mb-1">Expense Title</label>
                <input
                  type="text"
                  required
                  value={expTitle}
                  onChange={(e) => setExpTitle(e.target.value)}
                  placeholder="e.g. Sunday Turf Booking (7AM-10AM)"
                  className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3 py-2.5 text-sm text-white focus:outline-none focus:border-emerald-500"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs text-slate-300 mb-1">Amount (₹)</label>
                  <input
                    type="number"
                    required
                    min="1"
                    step="0.01"
                    value={expAmount}
                    onChange={(e) => setExpAmount(e.target.value)}
                    placeholder="4200"
                    className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3 py-2.5 text-sm text-white focus:outline-none focus:border-emerald-500"
                  />
                </div>
                <div>
                  <label className="block text-xs text-slate-300 mb-1">Category</label>
                  <select
                    value={expCategory}
                    onChange={(e) => setExpCategory(e.target.value)}
                    className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3 py-2.5 text-sm text-white focus:outline-none focus:border-emerald-500"
                  >
                    {CATEGORIES.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.label}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs text-slate-300 mb-1">Paid By</label>
                  <select
                    value={expPaidBy}
                    onChange={(e) => setExpPaidBy(e.target.value)}
                    className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3 py-2.5 text-sm text-white focus:outline-none focus:border-emerald-500"
                  >
                    {members.map((m) => (
                      <option key={m.id} value={m.id}>
                        {m.name}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs text-slate-300 mb-1">Date</label>
                  <input
                    type="date"
                    value={expDate}
                    onChange={(e) => setExpDate(e.target.value)}
                    className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3 py-2.5 text-sm text-white focus:outline-none focus:border-emerald-500"
                  />
                </div>
              </div>

              <div>
                <div className="flex items-center justify-between mb-1.5">
                  <label className="text-xs text-slate-300">Split Mode</label>
                  <div className="flex gap-1 bg-slate-950 p-0.5 rounded-lg border border-slate-800">
                    {['equal', 'custom'].map((mode) => (
                      <button
                        key={mode}
                        type="button"
                        onClick={() => setSplitType(mode)}
                        className={`px-2.5 py-1 rounded text-xs font-medium capitalize cursor-pointer ${
                          splitType === mode
                            ? 'bg-emerald-500 text-slate-950'
                            : 'text-slate-400'
                        }`}
                      >
                        {mode}
                      </button>
                    ))}
                  </div>
                </div>

                {splitType === 'equal' ? (
                  <div className="rounded-xl bg-slate-950 border border-slate-800 p-3 space-y-2">
                    <div className="flex items-center justify-between text-xs text-slate-400 mb-1">
                      <span>
                        {selectedIds.length} selected (
                        {selectedIds.length > 0 && expAmount
                          ? `₹${(Number(expAmount) / selectedIds.length).toFixed(2)} each`
                          : '₹0 each'}
                        )
                      </span>
                      <button
                        type="button"
                        onClick={() =>
                          setSelectedIds(
                            selectedIds.length === members.length ? [] : members.map((m) => m.id)
                          )
                        }
                        className="text-emerald-400 hover:underline cursor-pointer"
                      >
                        {selectedIds.length === members.length ? 'Clear all' : 'Select all'}
                      </button>
                    </div>
                    <div className="grid grid-cols-2 gap-1.5 max-h-40 overflow-y-auto">
                      {members.map((m) => (
                        <label
                          key={m.id}
                          className="flex items-center gap-2 text-xs text-slate-200 bg-slate-900 rounded-lg px-2.5 py-2 cursor-pointer"
                        >
                          <input
                            type="checkbox"
                            checked={selectedIds.includes(m.id)}
                            onChange={() => toggleParticipant(m.id)}
                            className="accent-emerald-500"
                          />
                          <span className="truncate">{m.name}</span>
                        </label>
                      ))}
                    </div>
                  </div>
                ) : (
                  <div className="rounded-xl bg-slate-950 border border-slate-800 p-3 space-y-2">
                    <div className="flex items-center justify-between text-xs">
                      <span className="text-slate-400">Enter exact ₹ per player</span>
                      <span
                        className={
                          Math.abs(customDiff) < 0.01 ? 'text-emerald-400' : 'text-amber-400'
                        }
                      >
                        Remaining: ₹{customDiff.toFixed(2)}
                      </span>
                    </div>
                    <div className="space-y-1.5 max-h-44 overflow-y-auto">
                      {members.map((m) => (
                        <div key={m.id} className="flex items-center justify-between gap-2 text-xs">
                          <span className="text-slate-200 truncate">{m.name}</span>
                          <input
                            type="number"
                            min="0"
                            step="0.01"
                            value={customAmounts[m.id] || ''}
                            onChange={(e) =>
                              setCustomAmounts((prev) => ({ ...prev, [m.id]: e.target.value }))
                            }
                            placeholder="0"
                            className="w-24 bg-slate-900 border border-slate-800 rounded-lg px-2.5 py-1.5 text-right text-white"
                          />
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </div>

              <div>
                <label className="block text-xs text-slate-300 mb-1">Notes (Optional)</label>
                <input
                  type="text"
                  value={expNotes}
                  onChange={(e) => setExpNotes(e.target.value)}
                  placeholder="Receipt details, match reference..."
                  className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3 py-2 text-sm text-white focus:outline-none focus:border-emerald-500"
                />
              </div>

              <button
                type="submit"
                disabled={busy}
                className="w-full bg-emerald-500 hover:bg-emerald-400 disabled:opacity-60 text-slate-950 font-semibold py-2.5 rounded-xl transition cursor-pointer"
              >
                {busy ? 'Saving...' : 'Save Split Expense'}
              </button>
            </form>
          </div>
        </div>
      )}

      {/* Settle Payment Modal */}
      {showSettleModal && (
        <div className="fixed inset-0 z-50 bg-black/70 backdrop-blur-sm flex items-end sm:items-center justify-center p-0 sm:p-4">
          <div className="bg-slate-900 border border-slate-700 w-full sm:max-w-md rounded-t-2xl sm:rounded-2xl p-5">
            <div className="flex items-center justify-between mb-4">
              <h3 className="text-lg font-bold text-white">Record Settlement Payment</h3>
              <button
                type="button"
                onClick={() => setShowSettleModal(false)}
                className="p-1.5 text-slate-400 hover:text-white cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {error && (
              <div className="mb-3 rounded-xl bg-rose-500/10 border border-rose-500/30 p-3 text-xs text-rose-300">
                {error}
              </div>
            )}

            <form onSubmit={handleAddSettlement} className="space-y-3.5">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs text-slate-300 mb-1">Paid By</label>
                  <select
                    value={settleFrom}
                    onChange={(e) => setSettleFrom(e.target.value)}
                    className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3 py-2.5 text-sm text-white"
                  >
                    {members.map((m) => (
                      <option key={m.id} value={m.id}>
                        {m.name}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs text-slate-300 mb-1">Paid To</label>
                  <select
                    value={settleTo}
                    onChange={(e) => setSettleTo(e.target.value)}
                    className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3 py-2.5 text-sm text-white"
                  >
                    {members.map((m) => (
                      <option key={m.id} value={m.id}>
                        {m.name}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs text-slate-300 mb-1">Amount (₹)</label>
                  <input
                    type="number"
                    required
                    min="1"
                    step="0.01"
                    value={settleAmount}
                    onChange={(e) => setSettleAmount(e.target.value)}
                    placeholder="700"
                    className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3 py-2.5 text-sm text-white"
                  />
                </div>
                <div>
                  <label className="block text-xs text-slate-300 mb-1">Method</label>
                  <select
                    value={settleMethod}
                    onChange={(e) => setSettleMethod(e.target.value)}
                    className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3 py-2.5 text-sm text-white"
                  >
                    <option value="UPI">UPI (GPay / PhonePe / Paytm)</option>
                    <option value="Cash">Cash</option>
                    <option value="Bank Transfer">Bank Transfer</option>
                    <option value="Other">Other</option>
                  </select>
                </div>
              </div>

              <div>
                <label className="block text-xs text-slate-300 mb-1">
                  UPI Reference / UTR (Optional)
                </label>
                <input
                  type="text"
                  value={settleRef}
                  onChange={(e) => setSettleRef(e.target.value)}
                  placeholder="e.g. UPI-43219876"
                  className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3 py-2 text-sm text-white"
                />
              </div>

              <div>
                <label className="block text-xs text-slate-300 mb-1">Notes (Optional)</label>
                <input
                  type="text"
                  value={settleNotes}
                  onChange={(e) => setSettleNotes(e.target.value)}
                  placeholder="Settled turf + ball split"
                  className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3 py-2 text-sm text-white"
                />
              </div>

              <button
                type="submit"
                disabled={busy}
                className="w-full bg-emerald-500 hover:bg-emerald-400 disabled:opacity-60 text-slate-950 font-semibold py-2.5 rounded-xl transition cursor-pointer"
              >
                {busy ? 'Recording...' : 'Confirm Payment'}
              </button>
            </form>
          </div>
        </div>
      )}

      {showKittyModal && (
        <div className="fixed inset-0 z-50 bg-black/70 backdrop-blur-sm flex items-end sm:items-center justify-center p-0 sm:p-4">
          <div className="bg-slate-900 border border-slate-700 w-full sm:max-w-md rounded-t-2xl sm:rounded-2xl max-h-[90dvh] overflow-y-auto p-5">
            <div className="flex items-center justify-between mb-4">
              <h3 className="text-lg font-bold text-white">
                {kittyTxType === 'deposit' ? 'Top Up Club Kitty' : 'Deduct Turf Cost from Kitty'}
              </h3>
              <button
                type="button"
                onClick={() => setShowKittyModal(false)}
                className="p-1.5 text-slate-400 hover:text-white cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            {error && (
              <div className="mb-3 rounded-xl bg-rose-500/10 border border-rose-500/30 p-3 text-xs text-rose-300">
                {error}
              </div>
            )}
            <form onSubmit={handleSaveKitty} className="space-y-3.5">
              {kittyTxType === 'deposit' ? (
                <div>
                  <label className="block text-xs text-slate-300 mb-1">Player</label>
                  <select
                    value={kittyUserId}
                    onChange={(e) => setKittyUserId(e.target.value)}
                    className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3 py-2.5 text-sm text-white"
                  >
                    {members.map((m) => (
                      <option key={m.id} value={m.id}>
                        {m.name}
                      </option>
                    ))}
                  </select>
                </div>
              ) : (
                <div>
                  <label className="block text-xs text-slate-300 mb-1">
                    Split Deduction Across ({kittyParticipantIds.length} players)
                  </label>
                  <div className="grid grid-cols-2 gap-1.5 max-h-36 overflow-y-auto bg-slate-950 border border-slate-800 rounded-xl p-2.5">
                    {members.map((m) => {
                      const checked = kittyParticipantIds.includes(m.id);
                      return (
                        <label
                          key={m.id}
                          className="flex items-center gap-2 text-xs text-slate-200 cursor-pointer"
                        >
                          <input
                            type="checkbox"
                            checked={checked}
                            onChange={() =>
                              setKittyParticipantIds((prev) =>
                                checked ? prev.filter((x) => x !== m.id) : [...prev, m.id]
                              )
                            }
                            className="accent-emerald-500"
                          />
                          <span className="truncate">{m.name}</span>
                        </label>
                      );
                    })}
                  </div>
                </div>
              )}

              <div>
                <label className="block text-xs text-slate-300 mb-1">
                  {kittyTxType === 'deposit' ? 'Deposit Amount (₹)' : 'Total Turf Amount (₹)'}
                </label>
                <input
                  type="number"
                  required
                  min="1"
                  step="0.01"
                  value={kittyAmount}
                  onChange={(e) => setKittyAmount(e.target.value)}
                  placeholder={kittyTxType === 'deposit' ? '1500' : '3300'}
                  className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3 py-2.5 text-sm text-white"
                />
              </div>

              <div>
                <label className="block text-xs text-slate-300 mb-1">Note</label>
                <input
                  type="text"
                  value={kittyNote}
                  onChange={(e) => setKittyNote(e.target.value)}
                  className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3 py-2 text-sm text-white"
                />
              </div>

              <button
                type="submit"
                disabled={busy}
                className="w-full bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-semibold py-2.5 rounded-xl cursor-pointer"
              >
                {busy
                  ? 'Saving...'
                  : kittyTxType === 'deposit'
                  ? 'Add Advance to Kitty'
                  : 'Deduct from Players Kitty'}
              </button>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
