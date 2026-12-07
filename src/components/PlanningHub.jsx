import React, { useState } from 'react';
import {
  Calendar,
  Plus,
  CheckSquare,
  Square,
  Users,
  BarChart3,
  BookOpen,
  Trash2,
  X,
  ArrowUp,
  ArrowDown,
  Lock,
} from 'lucide-react';
import { apiRequest } from '../lib/api.js';
import { formatDateTime, formatINR } from '../lib/format.js';

export default function PlanningHub({ user, members, planning, onRefresh }) {
  const [subTab, setSubTab] = useState('matches'); // 'matches' | 'polls' | 'notes'
  const [showPlanModal, setShowPlanModal] = useState(false);
  const [showPollModal, setShowPollModal] = useState(false);
  const [showNoteModal, setShowNoteModal] = useState(false);
  const [xiPlanId, setXiPlanId] = useState(null);
  const [newKitByPlan, setNewKitByPlan] = useState({});
  const [kitAssigneeByPlan, setKitAssigneeByPlan] = useState({});
  const [rsvpNote, setRsvpNote] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  // Plan form
  const [planTitle, setPlanTitle] = useState('');
  const [planOpponent, setPlanOpponent] = useState('');
  const [planGround, setPlanGround] = useState('');
  const [planDateTime, setPlanDateTime] = useState('');
  const [planFormat, setPlanFormat] = useState('T20');
  const [planEstCost, setPlanEstCost] = useState('');
  const [planFeePerPlayer, setPlanFeePerPlayer] = useState('');
  const [planStrategy, setPlanStrategy] = useState('');

  // Poll form
  const [pollQuestion, setPollQuestion] = useState('');
  const [pollOptionsText, setPollOptionsText] = useState('');

  // Note form
  const [noteTitle, setNoteTitle] = useState('');
  const [noteCategory, setNoteCategory] = useState('strategy');
  const [noteContent, setNoteContent] = useState('');

  const isLead = ['captain', 'admin'].includes(user.role);
  const memberMap = new Map(members.map((m) => [m.id, m]));

  async function handleRsvp(planId, status) {
    try {
      await apiRequest(`/api/planning/plans/${planId}/rsvp`, {
        method: 'POST',
        body: { status, note: rsvpNote },
      });
      setRsvpNote('');
      await onRefresh();
    } catch (err) {
      alert(err.message);
    }
  }

  async function handleCreatePlan(e) {
    e.preventDefault();
    setError('');
    setBusy(true);
    try {
      await apiRequest('/api/planning/plans', {
        method: 'POST',
        body: {
          title: planTitle,
          opponent: planOpponent,
          ground: planGround,
          match_datetime: planDateTime,
          format: planFormat,
          estimated_cost_rupees: Number(planEstCost) || 0,
          fee_per_player_rupees: Number(planFeePerPlayer) || 0,
          strategy_notes: planStrategy,
        },
      });
      setPlanTitle('');
      setPlanOpponent('');
      setPlanGround('');
      setPlanDateTime('');
      setPlanEstCost('');
      setPlanFeePerPlayer('');
      setPlanStrategy('');
      setShowPlanModal(false);
      await onRefresh();
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  async function handleDeletePlan(id) {
    try {
      await apiRequest(`/api/planning/plans/${id}`, { method: 'DELETE' });
      await onRefresh();
    } catch (err) {
      alert(err.message);
    }
  }

  async function updatePlayingXi(plan, nextXi) {
    try {
      await apiRequest(`/api/planning/plans/${plan.id}`, {
        method: 'PATCH',
        body: { playing_xi: nextXi },
      });
      await onRefresh();
    } catch (err) {
      alert(err.message);
    }
  }

  function toggleXiMember(plan, memberId) {
    const current = plan.playing_xi || [];
    const next = current.includes(memberId)
      ? current.filter((id) => id !== memberId)
      : [...current, memberId];
    updatePlayingXi(plan, next);
  }

  function moveXiMember(plan, index, dir) {
    const arr = [...(plan.playing_xi || [])];
    const target = index + dir;
    if (target < 0 || target >= arr.length) return;
    [arr[index], arr[target]] = [arr[target], arr[index]];
    updatePlayingXi(plan, arr);
  }

  async function handleAddKit(planId) {
    const name = (newKitByPlan[planId] || '').trim();
    if (!name) return;
    try {
      await apiRequest('/api/planning/kits', {
        method: 'POST',
        body: {
          plan_id: planId,
          item_name: name,
          assigned_to: kitAssigneeByPlan[planId] || user.id,
        },
      });
      setNewKitByPlan((prev) => ({ ...prev, [planId]: '' }));
      await onRefresh();
    } catch (err) {
      alert(err.message);
    }
  }

  async function handleToggleKit(item) {
    try {
      await apiRequest(`/api/planning/kits/${item.id}`, {
        method: 'PATCH',
        body: { is_ready: !item.is_ready },
      });
      await onRefresh();
    } catch (err) {
      alert(err.message);
    }
  }

  async function handleDeleteKit(id) {
    try {
      await apiRequest(`/api/planning/kits/${id}`, { method: 'DELETE' });
      await onRefresh();
    } catch (err) {
      alert(err.message);
    }
  }

  async function handleCreatePoll(e) {
    e.preventDefault();
    setError('');
    setBusy(true);
    try {
      const options = pollOptionsText
        .split('\n')
        .map((s) => s.trim())
        .filter(Boolean);
      await apiRequest('/api/planning/polls', {
        method: 'POST',
        body: { question: pollQuestion, options },
      });
      setPollQuestion('');
      setPollOptionsText('');
      setShowPollModal(false);
      await onRefresh();
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  async function handleVote(pollId, optionIndex) {
    try {
      await apiRequest(`/api/planning/polls/${pollId}/vote`, {
        method: 'POST',
        body: { option_index: optionIndex },
      });
      await onRefresh();
    } catch (err) {
      alert(err.message);
    }
  }

  async function handleTogglePoll(pollId) {
    try {
      await apiRequest(`/api/planning/polls/${pollId}/toggle`, { method: 'PATCH' });
      await onRefresh();
    } catch (err) {
      alert(err.message);
    }
  }

  async function handleCreateNote(e) {
    e.preventDefault();
    setError('');
    setBusy(true);
    try {
      await apiRequest('/api/planning/notes', {
        method: 'POST',
        body: { title: noteTitle, category: noteCategory, content: noteContent },
      });
      setNoteTitle('');
      setNoteContent('');
      setShowNoteModal(false);
      await onRefresh();
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  async function handleDeleteNote(id) {
    try {
      await apiRequest(`/api/planning/notes/${id}`, { method: 'DELETE' });
      await onRefresh();
    } catch (err) {
      alert(err.message);
    }
  }

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h2 className="text-xl font-bold text-white flex items-center gap-2">
            <Calendar className="w-5 h-5 text-sky-400" />
            Match Planning, Playing XI &amp; Polls
          </h2>
          <p className="text-xs sm:text-sm text-slate-400">
            Coordinate availability RSVPs, batting order, kit bags, team polls &amp; strategy playbook.
          </p>
        </div>

        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => {
              setError('');
              setShowPollModal(true);
            }}
            className="inline-flex items-center gap-1.5 bg-slate-800 hover:bg-slate-700 border border-slate-700 text-slate-100 text-xs sm:text-sm font-medium px-3 py-2 rounded-xl transition cursor-pointer"
          >
            <BarChart3 className="w-4 h-4 text-amber-400" />
            New Poll
          </button>
          <button
            type="button"
            onClick={() => {
              setError('');
              setShowPlanModal(true);
            }}
            className="inline-flex items-center gap-1.5 bg-emerald-500 hover:bg-emerald-400 text-slate-950 text-xs sm:text-sm font-semibold px-3.5 py-2 rounded-xl transition cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            Plan Match
          </button>
        </div>
      </div>

      {/* Tabs */}
      <div className="flex gap-1.5 bg-slate-900 p-1 rounded-xl border border-slate-800 w-full sm:w-fit">
        {[
          { id: 'matches', label: `Matches (${planning?.plans?.length || 0})`, icon: Calendar },
          { id: 'polls', label: `Polls (${planning?.polls?.length || 0})`, icon: BarChart3 },
          { id: 'notes', label: `Playbook (${planning?.notes?.length || 0})`, icon: BookOpen },
        ].map((item) => {
          const Icon = item.icon;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => setSubTab(item.id)}
              className={`flex-1 sm:flex-initial inline-flex items-center justify-center gap-1.5 px-3.5 py-2 rounded-lg text-xs sm:text-sm font-medium transition cursor-pointer ${
                subTab === item.id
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

      {subTab === 'matches' && (
        <div className="space-y-4">
          {(planning?.plans || []).length === 0 ? (
            <div className="rounded-2xl bg-slate-900 border border-slate-800 p-8 text-center text-sm text-slate-400">
              No upcoming matches planned. Click &ldquo;Plan Match&rdquo; to schedule one!
            </div>
          ) : (
            planning.plans.map((plan) => {
              const inList = plan.rsvps.filter((r) => r.status === 'in');
              const maybeList = plan.rsvps.filter((r) => r.status === 'maybe');
              const outList = plan.rsvps.filter((r) => r.status === 'out');
              const myRsvp = plan.rsvps.find((r) => r.user_id === user.id)?.status || '';
              const showXiEditor = xiPlanId === plan.id;
              const canDelete = isLead || plan.created_by === user.id;

              return (
                <div
                  key={plan.id}
                  className="rounded-2xl bg-slate-900 border border-slate-800 p-4 sm:p-5 space-y-4"
                >
                  <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
                    <div>
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="text-[11px] font-bold uppercase px-2 py-0.5 rounded bg-sky-500/15 text-sky-300 border border-sky-500/30">
                          {plan.format}
                        </span>
                        <span className="text-xs text-emerald-400 font-medium">
                          {inList.length} IN &middot; {maybeList.length} MAYBE &middot; {outList.length} OUT
                        </span>
                      </div>
                      <h3 className="text-lg font-bold text-white mt-1.5">{plan.title}</h3>
                      <p className="text-xs sm:text-sm text-slate-400 mt-0.5">
                        {formatDateTime(plan.match_datetime)} &middot; {plan.ground}
                      </p>
                    </div>

                    <div className="flex items-center gap-3">
                      {plan.fee_per_player_paise > 0 && (
                        <div className="text-right">
                          <div className="text-[11px] text-slate-400">Est. Per Player</div>
                          <div className="text-sm font-bold text-amber-300">
                            {formatINR(plan.fee_per_player_paise)}
                          </div>
                        </div>
                      )}
                      {canDelete && (
                        <button
                          type="button"
                          onClick={() => handleDeletePlan(plan.id)}
                          className="p-2 text-slate-500 hover:text-rose-400 cursor-pointer"
                          title="Delete match plan"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      )}
                    </div>
                  </div>

                  {plan.strategy_notes && (
                    <div className="rounded-xl bg-slate-950/70 border border-slate-800 p-3 text-xs sm:text-sm text-slate-300">
                      <span className="font-semibold text-emerald-400">Strategy: </span>
                      {plan.strategy_notes}
                    </div>
                  )}

                  {/* RSVP Bar */}
                  <div className="rounded-xl bg-slate-950/70 border border-slate-800 p-3.5 space-y-3">
                    <div className="flex flex-col sm:flex-row sm:items-center gap-2.5">
                      <div className="flex items-center gap-2">
                        <span className="text-xs font-medium text-slate-300">Your RSVP:</span>
                        {['in', 'maybe', 'out'].map((st) => (
                          <button
                            key={st}
                            type="button"
                            onClick={() => handleRsvp(plan.id, st)}
                            className={`px-3 py-1.5 rounded-lg text-xs font-semibold uppercase border transition cursor-pointer ${
                              myRsvp === st
                                ? st === 'in'
                                  ? 'bg-emerald-500 text-slate-950 border-emerald-400'
                                  : st === 'maybe'
                                  ? 'bg-amber-400 text-slate-950 border-amber-300'
                                  : 'bg-rose-500 text-white border-rose-400'
                                : 'bg-slate-900 border-slate-700 text-slate-300 hover:border-slate-500'
                            }`}
                          >
                            {st}
                          </button>
                        ))}
                      </div>
                      <input
                        type="text"
                        value={rsvpNote}
                        onChange={(e) => setRsvpNote(e.target.value)}
                        placeholder="Optional RSVP note (e.g. reaching 10m late)..."
                        className="flex-1 bg-slate-900 border border-slate-800 rounded-lg px-3 py-1.5 text-xs text-white placeholder:text-slate-600"
                      />
                    </div>

                    <div className="flex flex-wrap gap-1.5">
                      {plan.rsvps.map((r) => (
                        <span
                          key={r.id}
                          className={`inline-flex items-center gap-1.5 text-xs px-2.5 py-1 rounded-full border ${
                            r.status === 'in'
                              ? 'bg-emerald-500/10 border-emerald-500/30 text-emerald-300'
                              : r.status === 'maybe'
                              ? 'bg-amber-500/10 border-amber-500/30 text-amber-300'
                              : 'bg-rose-500/10 border-rose-500/30 text-rose-300'
                          }`}
                        >
                          <span className="font-medium">{r.user_name}</span>
                          {r.note && <span className="text-[10px] opacity-80">({r.note})</span>}
                        </span>
                      ))}
                    </div>
                  </div>

                  {/* Playing XI & Kit Checklist Two-Column */}
                  <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                    {/* Playing XI */}
                    <div className="rounded-xl bg-slate-950/70 border border-slate-800 p-3.5 space-y-2.5">
                      <div className="flex items-center justify-between">
                        <h4 className="text-xs font-semibold uppercase tracking-wider text-slate-300 flex items-center gap-1.5">
                          <Users className="w-3.5 h-3.5 text-emerald-400" />
                          Batting Order / Playing XI ({plan.playing_xi.length})
                        </h4>
                        <button
                          type="button"
                          onClick={() => setXiPlanId(showXiEditor ? null : plan.id)}
                          className="text-xs text-emerald-400 hover:underline cursor-pointer"
                        >
                          {showXiEditor ? 'Done Editing' : 'Edit XI'}
                        </button>
                      </div>

                      {plan.playing_xi.length === 0 ? (
                        <p className="text-xs text-slate-500">No Playing XI picked yet.</p>
                      ) : (
                        <div className="space-y-1.5">
                          {plan.playing_xi.map((uid, idx) => {
                            const m = memberMap.get(uid);
                            if (!m) return null;
                            return (
                              <div
                                key={uid}
                                className="flex items-center justify-between bg-slate-900 border border-slate-800 rounded-lg px-2.5 py-1.5 text-xs"
                              >
                                <div className="flex items-center gap-2">
                                  <span className="w-5 h-5 rounded bg-emerald-500/15 text-emerald-300 font-bold flex items-center justify-center">
                                    {idx + 1}
                                  </span>
                                  <span className="text-white font-medium">{m.name}</span>
                                  <span className="text-[11px] text-slate-400">{m.player_role}</span>
                                </div>
                                {showXiEditor && (
                                  <div className="flex items-center gap-1">
                                    <button
                                      type="button"
                                      onClick={() => moveXiMember(plan, idx, -1)}
                                      className="p-1 text-slate-400 hover:text-white cursor-pointer"
                                    >
                                      <ArrowUp className="w-3.5 h-3.5" />
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() => moveXiMember(plan, idx, 1)}
                                      className="p-1 text-slate-400 hover:text-white cursor-pointer"
                                    >
                                      <ArrowDown className="w-3.5 h-3.5" />
                                    </button>
                                  </div>
                                )}
                              </div>
                            );
                          })}
                        </div>
                      )}

                      {showXiEditor && (
                        <div className="pt-2 border-t border-slate-800">
                          <div className="text-[11px] text-slate-400 mb-1.5">
                            Tap players to add/remove from Playing XI:
                          </div>
                          <div className="flex flex-wrap gap-1.5">
                            {members.map((m) => {
                              const picked = plan.playing_xi.includes(m.id);
                              return (
                                <button
                                  key={m.id}
                                  type="button"
                                  onClick={() => toggleXiMember(plan, m.id)}
                                  className={`px-2 py-1 rounded-lg text-xs border transition cursor-pointer ${
                                    picked
                                      ? 'bg-emerald-500/20 border-emerald-500/40 text-emerald-300'
                                      : 'bg-slate-900 border-slate-800 text-slate-400 hover:text-white'
                                  }`}
                                >
                                  {picked ? '✓ ' : '+ '}
                                  {m.name}
                                </button>
                              );
                            })}
                          </div>
                        </div>
                      )}
                    </div>

                    {/* Kit & Gear Checklist */}
                    <div className="rounded-xl bg-slate-950/70 border border-slate-800 p-3.5 space-y-2.5">
                      <h4 className="text-xs font-semibold uppercase tracking-wider text-slate-300">
                        Kit &amp; Match Gear Checklist
                      </h4>
                      <div className="space-y-1.5">
                        {plan.kit_items.map((kit) => (
                          <div
                            key={kit.id}
                            className="flex items-center justify-between gap-2 bg-slate-900 border border-slate-800 rounded-lg px-2.5 py-1.5 text-xs"
                          >
                            <button
                              type="button"
                              onClick={() => handleToggleKit(kit)}
                              className="flex items-center gap-2 text-left flex-1 cursor-pointer"
                            >
                              {kit.is_ready ? (
                                <CheckSquare className="w-4 h-4 text-emerald-400 shrink-0" />
                              ) : (
                                <Square className="w-4 h-4 text-slate-500 shrink-0" />
                              )}
                              <span
                                className={
                                  kit.is_ready ? 'line-through text-slate-400' : 'text-slate-200'
                                }
                              >
                                {kit.item_name}
                              </span>
                            </button>
                            <div className="flex items-center gap-1.5 shrink-0">
                              {kit.assigned_to_name && (
                                <span className="text-[11px] text-sky-300 bg-sky-500/10 px-2 py-0.5 rounded">
                                  {kit.assigned_to_name.split(' ')[0]}
                                </span>
                              )}
                              <button
                                type="button"
                                onClick={() => handleDeleteKit(kit.id)}
                                className="text-slate-500 hover:text-rose-400 p-0.5 cursor-pointer"
                              >
                                <X className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          </div>
                        ))}
                      </div>

                      <div className="flex gap-1.5 pt-1">
                        <input
                          type="text"
                          value={newKitByPlan[plan.id] || ''}
                          onChange={(e) =>
                            setNewKitByPlan((prev) => ({ ...prev, [plan.id]: e.target.value }))
                          }
                          placeholder="Add gear item..."
                          className="flex-1 bg-slate-900 border border-slate-800 rounded-lg px-2.5 py-1.5 text-xs text-white"
                        />
                        <select
                          value={kitAssigneeByPlan[plan.id] || user.id}
                          onChange={(e) =>
                            setKitAssigneeByPlan((prev) => ({ ...prev, [plan.id]: e.target.value }))
                          }
                          className="bg-slate-900 border border-slate-800 rounded-lg px-2 py-1.5 text-xs text-slate-200 max-w-28"
                        >
                          {members.map((m) => (
                            <option key={m.id} value={m.id}>
                              {m.name.split(' ')[0]}
                            </option>
                          ))}
                        </select>
                        <button
                          type="button"
                          onClick={() => handleAddKit(plan.id)}
                          className="bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-semibold text-xs px-3 py-1.5 rounded-lg cursor-pointer"
                        >
                          Add
                        </button>
                      </div>
                    </div>
                  </div>
                </div>
              );
            })
          )}
        </div>
      )}

      {subTab === 'polls' && (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {(planning?.polls || []).map((poll) => {
            const canToggle = isLead || poll.created_by === user.id;
            return (
              <div
                key={poll.id}
                className="rounded-2xl bg-slate-900 border border-slate-800 p-4 sm:p-5 space-y-3"
              >
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <h4 className="font-semibold text-white">{poll.question}</h4>
                    <p className="text-xs text-slate-400 mt-0.5">
                      By {poll.creator_name} &middot; {poll.total_votes} vote(s)
                      {poll.is_closed ? ' · Closed' : ''}
                    </p>
                  </div>
                  {canToggle && (
                    <button
                      type="button"
                      onClick={() => handleTogglePoll(poll.id)}
                      className="text-xs text-slate-400 hover:text-white flex items-center gap-1 cursor-pointer"
                    >
                      <Lock className="w-3.5 h-3.5" />
                      {poll.is_closed ? 'Reopen' : 'Close'}
                    </button>
                  )}
                </div>

                <div className="space-y-2">
                  {poll.options.map((opt, idx) => {
                    const count = poll.counts[idx] || 0;
                    const pct =
                      poll.total_votes > 0 ? Math.round((count / poll.total_votes) * 100) : 0;
                    const isMine = poll.my_vote_index === idx;

                    return (
                      <button
                        key={idx}
                        type="button"
                        disabled={Boolean(poll.is_closed)}
                        onClick={() => handleVote(poll.id, idx)}
                        className={`w-full text-left relative overflow-hidden rounded-xl border p-3 transition cursor-pointer ${
                          isMine
                            ? 'border-emerald-500/60 bg-emerald-500/10'
                            : 'border-slate-800 bg-slate-950/70 hover:border-slate-700'
                        }`}
                      >
                        <div
                          className="absolute inset-y-0 left-0 bg-emerald-500/15 transition-all"
                          style={{ width: `${pct}%` }}
                        />
                        <div className="relative flex items-center justify-between gap-2 text-xs sm:text-sm">
                          <span className={isMine ? 'font-semibold text-emerald-300' : 'text-slate-200'}>
                            {isMine ? '✓ ' : ''}
                            {opt}
                          </span>
                          <span className="font-semibold text-slate-300 shrink-0">
                            {count} ({pct}%)
                          </span>
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {subTab === 'notes' && (
        <div className="space-y-4">
          <div className="flex justify-end">
            <button
              type="button"
              onClick={() => {
                setError('');
                setShowNoteModal(true);
              }}
              className="inline-flex items-center gap-1.5 bg-emerald-500 hover:bg-emerald-400 text-slate-950 text-xs sm:text-sm font-semibold px-3.5 py-2 rounded-xl cursor-pointer"
            >
              <Plus className="w-4 h-4" /> Add Playbook Note
            </button>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {(planning?.notes || []).map((note) => (
              <div
                key={note.id}
                className="rounded-2xl bg-slate-900 border border-slate-800 p-4 space-y-2"
              >
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <span className="text-[11px] uppercase tracking-wider font-semibold px-2 py-0.5 rounded bg-slate-800 text-amber-300">
                      {note.category}
                    </span>
                    <h4 className="font-bold text-white mt-1.5">{note.title}</h4>
                  </div>
                  <button
                    type="button"
                    onClick={() => handleDeleteNote(note.id)}
                    className="p-1.5 text-slate-500 hover:text-rose-400 cursor-pointer"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
                <p className="text-xs sm:text-sm text-slate-300 whitespace-pre-line">{note.content}</p>
                <div className="text-[11px] text-slate-500">Updated by {note.updated_by_name}</div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Create Match Plan Modal */}
      {showPlanModal && (
        <div className="fixed inset-0 z-50 bg-black/70 backdrop-blur-sm flex items-end sm:items-center justify-center p-0 sm:p-4">
          <div className="bg-slate-900 border border-slate-700 w-full sm:max-w-lg rounded-t-2xl sm:rounded-2xl max-h-[90dvh] overflow-y-auto p-5">
            <div className="flex items-center justify-between mb-4">
              <h3 className="text-lg font-bold text-white">Schedule Match / Practice</h3>
              <button
                type="button"
                onClick={() => setShowPlanModal(false)}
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
            <form onSubmit={handleCreatePlan} className="space-y-3">
              <div>
                <label className="block text-xs text-slate-300 mb-1">Match Title</label>
                <input
                  type="text"
                  required
                  value={planTitle}
                  onChange={(e) => setPlanTitle(e.target.value)}
                  placeholder="e.g. Sunday T20 vs Bangalore Blasters"
                  className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3 py-2 text-sm text-white"
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs text-slate-300 mb-1">Opponent</label>
                  <input
                    type="text"
                    value={planOpponent}
                    onChange={(e) => setPlanOpponent(e.target.value)}
                    placeholder="Bangalore Blasters"
                    className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3 py-2 text-sm text-white"
                  />
                </div>
                <div>
                  <label className="block text-xs text-slate-300 mb-1">Format</label>
                  <select
                    value={planFormat}
                    onChange={(e) => setPlanFormat(e.target.value)}
                    className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3 py-2 text-sm text-white"
                  >
                    <option>T20</option>
                    <option>T10</option>
                    <option>Practice Nets</option>
                    <option>Box Cricket</option>
                    <option>ODI</option>
                  </select>
                </div>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs text-slate-300 mb-1">Ground / Turf</label>
                  <input
                    type="text"
                    required
                    value={planGround}
                    onChange={(e) => setPlanGround(e.target.value)}
                    placeholder="HSR Turf Arena"
                    className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3 py-2 text-sm text-white"
                  />
                </div>
                <div>
                  <label className="block text-xs text-slate-300 mb-1">Date &amp; Time</label>
                  <input
                    type="datetime-local"
                    required
                    value={planDateTime}
                    onChange={(e) => setPlanDateTime(e.target.value)}
                    className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3 py-2 text-sm text-white"
                  />
                </div>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs text-slate-300 mb-1">Est. Ground Cost (₹)</label>
                  <input
                    type="number"
                    min="0"
                    value={planEstCost}
                    onChange={(e) => setPlanEstCost(e.target.value)}
                    placeholder="4500"
                    className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3 py-2 text-sm text-white"
                  />
                </div>
                <div>
                  <label className="block text-xs text-slate-300 mb-1">Est. Fee / Player (₹)</label>
                  <input
                    type="number"
                    min="0"
                    value={planFeePerPlayer}
                    onChange={(e) => setPlanFeePerPlayer(e.target.value)}
                    placeholder="450"
                    className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3 py-2 text-sm text-white"
                  />
                </div>
              </div>
              <div>
                <label className="block text-xs text-slate-300 mb-1">Strategy / Logistics Notes</label>
                <textarea
                  rows={3}
                  value={planStrategy}
                  onChange={(e) => setPlanStrategy(e.target.value)}
                  placeholder="Report by 6:45 AM, wear green jerseys..."
                  className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3 py-2 text-sm text-white"
                />
              </div>
              <button
                type="submit"
                disabled={busy}
                className="w-full bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-semibold py-2.5 rounded-xl cursor-pointer"
              >
                {busy ? 'Creating...' : 'Create Match Plan'}
              </button>
            </form>
          </div>
        </div>
      )}

      {/* Create Poll Modal */}
      {showPollModal && (
        <div className="fixed inset-0 z-50 bg-black/70 backdrop-blur-sm flex items-end sm:items-center justify-center p-0 sm:p-4">
          <div className="bg-slate-900 border border-slate-700 w-full sm:max-w-md rounded-t-2xl sm:rounded-2xl p-5">
            <div className="flex items-center justify-between mb-4">
              <h3 className="text-lg font-bold text-white">Create Team Poll</h3>
              <button
                type="button"
                onClick={() => setShowPollModal(false)}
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
            <form onSubmit={handleCreatePoll} className="space-y-3">
              <div>
                <label className="block text-xs text-slate-300 mb-1">Question</label>
                <input
                  type="text"
                  required
                  value={pollQuestion}
                  onChange={(e) => setPollQuestion(e.target.value)}
                  placeholder="Which jersey color for the tournament?"
                  className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3 py-2 text-sm text-white"
                />
              </div>
              <div>
                <label className="block text-xs text-slate-300 mb-1">
                  Options (one per line)
                </label>
                <textarea
                  rows={4}
                  required
                  value={pollOptionsText}
                  onChange={(e) => setPollOptionsText(e.target.value)}
                  placeholder={'Emerald & Gold\nMidnight Navy\nBlack & Neon'}
                  className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3 py-2 text-sm text-white"
                />
              </div>
              <button
                type="submit"
                disabled={busy}
                className="w-full bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-semibold py-2.5 rounded-xl cursor-pointer"
              >
                {busy ? 'Publishing...' : 'Publish Poll'}
              </button>
            </form>
          </div>
        </div>
      )}

      {/* Create Note Modal */}
      {showNoteModal && (
        <div className="fixed inset-0 z-50 bg-black/70 backdrop-blur-sm flex items-end sm:items-center justify-center p-0 sm:p-4">
          <div className="bg-slate-900 border border-slate-700 w-full sm:max-w-md rounded-t-2xl sm:rounded-2xl p-5">
            <div className="flex items-center justify-between mb-4">
              <h3 className="text-lg font-bold text-white">Add Team Playbook Note</h3>
              <button
                type="button"
                onClick={() => setShowNoteModal(false)}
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
            <form onSubmit={handleCreateNote} className="space-y-3">
              <div>
                <label className="block text-xs text-slate-300 mb-1">Title</label>
                <input
                  type="text"
                  required
                  value={noteTitle}
                  onChange={(e) => setNoteTitle(e.target.value)}
                  placeholder="Fielding Placements vs Left-Handers"
                  className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3 py-2 text-sm text-white"
                />
              </div>
              <div>
                <label className="block text-xs text-slate-300 mb-1">Category</label>
                <select
                  value={noteCategory}
                  onChange={(e) => setNoteCategory(e.target.value)}
                  className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3 py-2 text-sm text-white"
                >
                  <option value="strategy">Strategy</option>
                  <option value="rules">Club Rules</option>
                  <option value="venue">Venue &amp; Parking</option>
                  <option value="finance">Finance Policy</option>
                </select>
              </div>
              <div>
                <label className="block text-xs text-slate-300 mb-1">Content</label>
                <textarea
                  rows={4}
                  required
                  value={noteContent}
                  onChange={(e) => setNoteContent(e.target.value)}
                  placeholder="Write detailed notes for the team..."
                  className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3 py-2 text-sm text-white"
                />
              </div>
              <button
                type="submit"
                disabled={busy}
                className="w-full bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-semibold py-2.5 rounded-xl cursor-pointer"
              >
                {busy ? 'Saving...' : 'Save Note'}
              </button>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
