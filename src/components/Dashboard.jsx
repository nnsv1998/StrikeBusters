import React, { useState } from 'react';
import {
  IndianRupee,
  Calendar,
  Trophy,
  MessageSquare,
  Copy,
  Check,
  ArrowUpRight,
  MapPin,
  Pin,
  Compass,
  Activity,
  Sparkles,
} from 'lucide-react';
import { formatINR, formatSignedINR, formatDateTime, timeAgo } from '../lib/format.js';
import { getPersonalizedCoachPlan } from '../lib/cricketCoach.js';

export default function Dashboard({
  user,
  team,
  members,
  onlineUserIds,
  money,
  stats,
  planning,
  fieldData,
  messages,
  onNavigate,
  onRsvp,
}) {
  const [copiedCode, setCopiedCode] = useState(false);

  const myStats = stats?.leaderboard?.find((p) => p.user_id === user.id) || {
    matches: 0,
    runs: 0,
    wickets: 0,
    high_score: 0,
    high_score_not_out: false,
    strike_rate: 0,
    economy: 0,
    overs_bowled: '0.0',
    best_bowling: '-',
    catches: 0,
  };

  const myBalance =
    money?.summary?.balances?.find((b) => b.user_id === user.id)?.net_paise || 0;

  const nextPlan = planning?.plans?.find(
    (p) => p.status !== 'completed' && p.status !== 'cancelled'
  );
  const myRsvp = nextPlan?.rsvps?.find((r) => r.user_id === user.id)?.status || '';
  const inCount = nextPlan?.rsvps?.filter((r) => r.status === 'in').length || 0;
  const maybeCount = nextPlan?.rsvps?.filter((r) => r.status === 'maybe').length || 0;

  const activeField = fieldData?.setups?.find((s) => s.is_active) || fieldData?.setups?.[0];
  const topBatter = [...(stats?.leaderboard || [])].sort((a, b) => b.runs - a.runs)[0];
  const topBowler = [...(stats?.leaderboard || [])].sort((a, b) => b.wickets - a.wickets)[0];
  const latestMatch = stats?.matches?.[0];
  const pinnedMessages = (messages || []).filter((m) => m.is_pinned).slice(0, 3);
  const coachPlan = getPersonalizedCoachPlan({
    playerRole: user.player_role,
    battingStyle: user.batting_style,
    bowlingStyle: user.bowling_style,
    myStats,
  });

  function copyInvite() {
    if (!team?.invite_code) return;
    navigator.clipboard?.writeText(team.invite_code);
    setCopiedCode(true);
    setTimeout(() => setCopiedCode(false), 2000);
  }

  return (
    <div className="space-y-6">
      {/* Club Header */}
      <div className="rounded-2xl bg-slate-900 border border-slate-800 p-5 sm:p-6 shadow-lg space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
          <div>
            <div className="flex flex-wrap items-center gap-2 mb-1.5">
              <span className="inline-flex items-center gap-1.5 text-xs font-medium px-2.5 py-0.5 rounded-full bg-emerald-500/15 text-emerald-300 border border-emerald-500/30">
                <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse" />
                {onlineUserIds.length} online now
              </span>
              <span className="text-xs text-slate-400">{members.length} squad members</span>
            </div>
            <h2 className="text-xl sm:text-2xl font-bold text-white">{team?.name}</h2>
            {team?.home_ground && (
              <p className="text-xs sm:text-sm text-slate-300 flex items-center gap-1.5 mt-1">
                <MapPin className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
                {team.home_ground}
              </p>
            )}
          </div>

          <button
            type="button"
            onClick={copyInvite}
            className="self-start sm:self-auto inline-flex items-center gap-2 bg-slate-950 hover:bg-slate-800 border border-slate-700 rounded-xl px-3.5 py-2 text-xs font-medium text-slate-200 transition active:scale-95 cursor-pointer"
          >
            <span className="text-slate-400">Invite:</span>
            <span className="font-mono font-bold text-emerald-300">{team?.invite_code}</span>
            {copiedCode ? (
              <Check className="w-3.5 h-3.5 text-emerald-400" />
            ) : (
              <Copy className="w-3.5 h-3.5 text-slate-400" />
            )}
          </button>
        </div>

        {/* Interactive Quick Jump Actions */}
        <div className="flex flex-wrap gap-2 pt-3 border-t border-slate-800/80">
          {[
            { id: 'stats', label: 'Scorecards & Stats', icon: Trophy },
            { id: 'money', label: 'Split & UPI', icon: IndianRupee },
            { id: 'field', label: 'Pitch & Field', icon: Compass },
            { id: 'planning', label: 'Match Planner', icon: Calendar },
            { id: 'discussions', label: 'Squad Chat', icon: MessageSquare },
          ].map((act) => {
            const Icon = act.icon;
            return (
              <button
                key={act.id}
                type="button"
                onClick={() => onNavigate(act.id)}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-slate-950 hover:bg-emerald-500/15 border border-slate-800 hover:border-emerald-500/40 text-xs font-medium text-slate-200 hover:text-emerald-300 transition active:scale-95 cursor-pointer"
              >
                <Icon className="w-3.5 h-3.5 text-emerald-400" />
                {act.label}
              </button>
            );
          })}
        </div>
      </div>

      {/* 1st: Matches, Runs, Wickets */}
      <section className="space-y-2.5">
        <div className="flex items-center justify-between px-1">
          <span className="text-xs font-bold uppercase tracking-wider text-slate-400 flex items-center gap-1.5">
            <Activity className="w-3.5 h-3.5 text-emerald-400" />
            1. Your Matches, Runs &amp; Wickets
          </span>
          <button
            type="button"
            onClick={() => onNavigate('stats')}
            className="text-xs text-emerald-400 hover:text-emerald-300 flex items-center gap-1 cursor-pointer"
          >
            Full Stats <ArrowUpRight className="w-3.5 h-3.5" />
          </button>
        </div>

        <div className="grid grid-cols-3 gap-3">
          <button
            type="button"
            onClick={() => onNavigate('stats')}
            className="text-left rounded-2xl bg-slate-900 hover:bg-slate-800/80 border border-slate-800 hover:border-emerald-500/40 p-4 transition-all duration-150 hover:-translate-y-0.5 active:scale-[0.99] cursor-pointer"
          >
            <div className="text-xs text-slate-400">Matches</div>
            <div className="text-2xl sm:text-3xl font-bold text-white mt-1">
              {myStats.matches}
            </div>
            <div className="text-[11px] text-slate-400 mt-1">{myStats.catches} catches</div>
          </button>

          <button
            type="button"
            onClick={() => onNavigate('stats')}
            className="text-left rounded-2xl bg-slate-900 hover:bg-slate-800/80 border border-slate-800 hover:border-amber-500/40 p-4 transition-all duration-150 hover:-translate-y-0.5 active:scale-[0.99] cursor-pointer"
          >
            <div className="text-xs text-amber-300/90">Runs</div>
            <div className="text-2xl sm:text-3xl font-bold text-amber-300 mt-1">
              {myStats.runs}
            </div>
            <div className="text-[11px] text-slate-400 mt-1">
              HS {myStats.high_score}
              {myStats.high_score_not_out ? '*' : ''} &middot; SR {myStats.strike_rate}
            </div>
          </button>

          <button
            type="button"
            onClick={() => onNavigate('stats')}
            className="text-left rounded-2xl bg-slate-900 hover:bg-slate-800/80 border border-slate-800 hover:border-violet-500/40 p-4 transition-all duration-150 hover:-translate-y-0.5 active:scale-[0.99] cursor-pointer"
          >
            <div className="text-xs text-violet-300/90">Wickets</div>
            <div className="text-2xl sm:text-3xl font-bold text-violet-300 mt-1">
              {myStats.wickets}
            </div>
            <div className="text-[11px] text-slate-400 mt-1">
              Best {myStats.best_bowling} &middot; Econ {myStats.economy}
            </div>
          </button>
        </div>
      </section>

      {/* 2nd: Next Match */}
      <section className="space-y-2.5">
        <div className="flex items-center justify-between px-1">
          <span className="text-xs font-bold uppercase tracking-wider text-slate-400 flex items-center gap-1.5">
            <Calendar className="w-3.5 h-3.5 text-sky-400" />
            2. Next Match
          </span>
          <button
            type="button"
            onClick={() => onNavigate('planning')}
            className="text-xs text-emerald-400 hover:text-emerald-300 flex items-center gap-1 cursor-pointer"
          >
            Open Planner <ArrowUpRight className="w-3.5 h-3.5" />
          </button>
        </div>

        <div className="rounded-2xl bg-slate-900/90 border border-slate-800 p-4 sm:p-5">
          {nextPlan ? (
            <div className="space-y-3.5">
              <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-2">
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-[11px] font-bold uppercase px-2 py-0.5 rounded bg-sky-500/15 text-sky-300 border border-sky-500/30">
                      {nextPlan.format}
                    </span>
                    <span className="text-xs font-medium text-emerald-400">
                      {inCount} IN &middot; {maybeCount} MAYBE
                    </span>
                  </div>
                  <h3 className="text-base sm:text-lg font-bold text-white mt-1.5">
                    {nextPlan.title}
                  </h3>
                  <p className="text-xs text-slate-400 mt-0.5">
                    {formatDateTime(nextPlan.match_datetime)} &middot; {nextPlan.ground}
                  </p>
                </div>

                {nextPlan.fee_per_player_paise > 0 && (
                  <div className="sm:text-right">
                    <span className="text-[11px] text-slate-400 block">Est. Fee / Player</span>
                    <span className="text-sm font-bold text-amber-300">
                      {formatINR(nextPlan.fee_per_player_paise)}
                    </span>
                  </div>
                )}
              </div>

              {nextPlan.strategy_notes && (
                <p className="text-xs text-slate-300 bg-slate-950/70 border border-slate-800 rounded-xl p-3">
                  {nextPlan.strategy_notes}
                </p>
              )}

              <div className="flex flex-wrap items-center gap-2">
                <span className="text-xs text-slate-400 mr-1">Your RSVP:</span>
                {[
                  {
                    id: 'in',
                    label: 'IN',
                    active: 'bg-emerald-500 text-slate-950 border-emerald-400',
                  },
                  {
                    id: 'maybe',
                    label: 'MAYBE',
                    active: 'bg-amber-400 text-slate-950 border-amber-300',
                  },
                  {
                    id: 'out',
                    label: 'OUT',
                    active: 'bg-rose-500 text-white border-rose-400',
                  },
                ].map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => onRsvp(nextPlan.id, opt.id)}
                    className={`px-3.5 py-1.5 rounded-lg text-xs font-semibold border transition cursor-pointer ${
                      myRsvp === opt.id
                        ? opt.active
                        : 'bg-slate-950 border-slate-700 text-slate-300 hover:border-slate-500'
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            </div>
          ) : (
            <div className="flex items-center justify-between text-sm text-slate-400">
              <span>No upcoming match scheduled yet.</span>
              <button
                type="button"
                onClick={() => onNavigate('planning')}
                className="text-xs font-semibold text-emerald-400 hover:underline cursor-pointer"
              >
                Schedule Match
              </button>
            </div>
          )}
        </div>
      </section>

      {/* 3rd: Season Record, 4th: Field Setup, 5th: Net Balance */}
      <section className="grid grid-cols-1 md:grid-cols-3 gap-3.5">
        {/* 3rd: Season Record */}
        <button
          type="button"
          onClick={() => onNavigate('stats')}
          className="text-left rounded-2xl bg-slate-900 hover:bg-slate-800/80 border border-slate-800 hover:border-amber-500/40 p-4 transition-all duration-150 hover:-translate-y-0.5 active:scale-[0.99] cursor-pointer"
        >
          <div className="flex items-center justify-between text-xs text-slate-400 mb-2">
            <span className="font-bold uppercase tracking-wider">3. Season Record</span>
            <Trophy className="w-4 h-4 text-amber-400" />
          </div>
          <div className="text-2xl font-bold text-white">
            {stats?.team_record?.won || 0}W - {stats?.team_record?.lost || 0}L
          </div>
          <p className="text-xs text-slate-400 mt-1">
            {stats?.team_record?.win_pct || 0}% win rate ({stats?.team_record?.played || 0}{' '}
            matches)
          </p>
        </button>

        {/* 4th: Field Setup */}
        <button
          type="button"
          onClick={() => onNavigate('field')}
          className="text-left rounded-2xl bg-slate-900 hover:bg-slate-800/80 border border-slate-800 hover:border-emerald-500/40 p-4 transition-all duration-150 hover:-translate-y-0.5 active:scale-[0.99] cursor-pointer"
        >
          <div className="flex items-center justify-between text-xs text-slate-400 mb-2">
            <span className="font-bold uppercase tracking-wider">4. Pitch &amp; Field Setup</span>
            <Compass className="w-4 h-4 text-emerald-400" />
          </div>
          <div className="text-lg font-bold text-white truncate">
            {activeField ? activeField.name : 'Default Field'}
          </div>
          <p className="text-xs text-slate-400 mt-1 truncate">
            {activeField
              ? `${activeField.phase} · ${activeField.pitch_condition}`
              : 'Tap to view pitch & field'}
          </p>
        </button>

        {/* 5th: Net Balance */}
        <button
          type="button"
          onClick={() => onNavigate('money')}
          className="text-left rounded-2xl bg-slate-900 hover:bg-slate-800/80 border border-slate-800 hover:border-emerald-500/40 p-4 transition-all duration-150 hover:-translate-y-0.5 active:scale-[0.99] cursor-pointer"
        >
          <div className="flex items-center justify-between text-xs text-slate-400 mb-2">
            <span className="font-bold uppercase tracking-wider">5. Net Balance</span>
            <IndianRupee className="w-4 h-4 text-emerald-400" />
          </div>
          <div
            className={`text-2xl font-bold ${
              myBalance > 0
                ? 'text-emerald-400'
                : myBalance < 0
                ? 'text-rose-400'
                : 'text-slate-200'
            }`}
          >
            {formatSignedINR(myBalance)}
          </div>
          <p className="text-xs text-slate-400 mt-1">
            {myBalance > 0
              ? 'Teammates owe you'
              : myBalance < 0
              ? 'Tap to settle via UPI'
              : 'All settled up!'}
          </p>
        </button>
      </section>

      {/* Continuation: Leaders, Latest Result & Pinned Discussions */}
      <section className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <div className="rounded-2xl bg-slate-900/90 border border-slate-800 p-4 space-y-3">
          <div className="flex items-center justify-between">
            <h3 className="font-semibold text-sm text-white">Season Leaders &amp; Latest Result</h3>
            <button
              type="button"
              onClick={() => onNavigate('stats')}
              className="text-xs text-emerald-400 hover:text-emerald-300 cursor-pointer"
            >
              Scorecards
            </button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            {topBatter && (
              <div className="flex items-center justify-between bg-slate-950/70 border border-slate-800 rounded-xl p-3">
                <div>
                  <span className="text-[11px] text-amber-400 font-medium">
                    Orange Cap (Runs)
                  </span>
                  <div className="text-sm font-semibold text-white">{topBatter.name}</div>
                </div>
                <div className="text-right">
                  <div className="text-base font-bold text-white">{topBatter.runs}</div>
                  <div className="text-[11px] text-slate-400">SR {topBatter.strike_rate}</div>
                </div>
              </div>
            )}
            {topBowler && (
              <div className="flex items-center justify-between bg-slate-950/70 border border-slate-800 rounded-xl p-3">
                <div>
                  <span className="text-[11px] text-violet-400 font-medium">
                    Purple Cap (Wickets)
                  </span>
                  <div className="text-sm font-semibold text-white">{topBowler.name}</div>
                </div>
                <div className="text-right">
                  <div className="text-base font-bold text-white">{topBowler.wickets} wkts</div>
                  <div className="text-[11px] text-slate-400">Econ {topBowler.economy}</div>
                </div>
              </div>
            )}
          </div>

          {latestMatch && (
            <div className="rounded-xl bg-slate-950/60 border border-slate-800 p-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <div>
                <span className="text-[11px] text-slate-400">Latest Match</span>
                <div className="text-sm font-semibold text-white">{latestMatch.title}</div>
                <div className="text-xs text-slate-400">
                  {latestMatch.team_score} vs {latestMatch.opponent_score}
                </div>
              </div>
              <span
                className={`self-start sm:self-center text-xs font-semibold px-2.5 py-1 rounded-full ${
                  latestMatch.result === 'won'
                    ? 'bg-emerald-500/15 text-emerald-300 border border-emerald-500/30'
                    : 'bg-rose-500/15 text-rose-300 border border-rose-500/30'
                }`}
              >
                {latestMatch.margin || latestMatch.result.toUpperCase()}
              </span>
            </div>
          )}
        </div>

        <div className="rounded-2xl bg-slate-900/90 border border-slate-800 p-4 space-y-3">
          <div className="flex items-center justify-between">
            <h3 className="font-semibold text-sm text-white flex items-center gap-1.5">
              <MessageSquare className="w-4 h-4 text-sky-400" />
              Pinned Discussions
            </h3>
            <button
              type="button"
              onClick={() => onNavigate('discussions')}
              className="text-xs text-emerald-400 hover:text-emerald-300 cursor-pointer"
            >
              Open Chat
            </button>
          </div>
          <div className="space-y-2.5">
            {pinnedMessages.length === 0 ? (
              <p className="text-xs text-slate-400">No pinned messages yet.</p>
            ) : (
              pinnedMessages.map((msg) => (
                <div
                  key={msg.id}
                  className="rounded-xl bg-slate-950/70 border border-slate-800 p-3"
                >
                  <div className="flex items-center justify-between text-[11px] text-slate-400 mb-1">
                    <span className="font-medium text-emerald-300 flex items-center gap-1">
                      <Pin className="w-3 h-3" /> #{msg.channel} &middot; {msg.user_name}
                    </span>
                    <span>{timeAgo(msg.created_at)}</span>
                  </div>
                  <p className="text-xs text-slate-200 line-clamp-3">{msg.body}</p>
                </div>
              ))
            )}
          </div>
        </div>
      </section>
      {/* Personal Cricket Coach Preview */}
      <section className="rounded-2xl bg-slate-900 border border-slate-800 p-4 sm:p-5 space-y-3">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div>
            <h3 className="font-semibold text-sm text-white flex items-center gap-1.5">
              <Sparkles className="w-4 h-4 text-emerald-400" />
              Your Personal Coach Plan ({coachPlan.headline})
            </h3>
            <p className="text-xs text-slate-400">
              Skills to learn &amp; daily exercises based on your role and bowling style.
            </p>
          </div>
          <button
            type="button"
            onClick={() => onNavigate('squad')}
            className="self-start sm:self-auto text-xs font-semibold text-emerald-400 hover:text-emerald-300 flex items-center gap-1 cursor-pointer"
          >
            Full Routine &amp; Checklist <ArrowUpRight className="w-3.5 h-3.5" />
          </button>
        </div>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          {coachPlan.skills[0] && (
            <div className="rounded-xl bg-slate-950/75 border border-slate-800 p-3">
              <div className="text-[10px] font-bold uppercase tracking-wider text-amber-300">
                Top Skill · {coachPlan.skills[0].tag}
              </div>
              <div className="text-xs font-semibold text-white mt-0.5">
                {coachPlan.skills[0].title}
              </div>
              <p className="text-[11px] text-slate-400 mt-1">{coachPlan.skills[0].detail}</p>
            </div>
          )}
          {coachPlan.dailyExercises[0] && (
            <div className="rounded-xl bg-slate-950/75 border border-slate-800 p-3">
              <div className="text-[10px] font-bold uppercase tracking-wider text-emerald-400">
                Daily Drill · {coachPlan.dailyExercises[0].schedule}
              </div>
              <div className="text-xs font-semibold text-white mt-0.5">
                {coachPlan.dailyExercises[0].name}
              </div>
              <p className="text-[11px] text-slate-400 mt-1">{coachPlan.dailyExercises[0].detail}</p>
            </div>
          )}
        </div>
      </section>
    </div>
  );
}
