import React, { useState } from 'react';
import { Dumbbell, Save } from 'lucide-react';
import { apiRequest } from '../lib/api.js';
import {
  ROLE_OPTIONS,
  BATTING_STYLE_OPTIONS,
  BOWLING_STYLE_OPTIONS,
} from '../lib/cricketCoach.js';
import CoachPlanCard from './CoachPlanCard.jsx';

export default function CoachPage({ user, stats = null, onRefreshAll }) {
  const [playerRole, setPlayerRole] = useState(user.player_role || 'All-rounder');
  const [battingStyle, setBattingStyle] = useState(user.batting_style || 'Right-hand bat');
  const [bowlingStyle, setBowlingStyle] = useState(user.bowling_style || 'Right-arm medium-fast');
  const [saving, setSaving] = useState(false);
  const [savedMsg, setSavedMsg] = useState('');

  const myStats = stats?.leaderboard?.find((p) => p.user_id === user.id) || null;
  const isDirty =
    playerRole !== (user.player_role || '') ||
    battingStyle !== (user.batting_style || '') ||
    bowlingStyle !== (user.bowling_style || '');

  async function handleSaveStyle(e) {
    e.preventDefault();
    setSaving(true);
    setSavedMsg('');
    try {
      await apiRequest('/api/auth/profile', {
        method: 'PATCH',
        body: {
          player_role: playerRole,
          batting_style: battingStyle,
          bowling_style: bowlingStyle,
        },
      });
      setSavedMsg('Role & bowling specialty saved!');
      await onRefreshAll?.();
      setTimeout(() => setSavedMsg(''), 2500);
    } catch (err) {
      alert(err.message);
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="space-y-5">
      <div>
        <h2 className="text-xl font-bold text-white flex items-center gap-2">
          <Dumbbell className="w-5 h-5 text-emerald-400" />
          Coaching Skills &amp; Daily Fitness
        </h2>
        <p className="text-xs sm:text-sm text-slate-400">
          Tailored cricket skills, extras fixes, and daily fitness/accuracy drills based on your role and bowling style.
        </p>
      </div>

      {/* Role & Specialty Selector */}
      <form
        onSubmit={handleSaveStyle}
        className="rounded-2xl bg-slate-900 border border-slate-800 p-4 sm:p-5 space-y-3"
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="text-xs font-semibold uppercase tracking-wider text-slate-300">
            Your Cricket Profile Selection
          </span>
          {savedMsg && <span className="text-xs text-emerald-400 font-medium">{savedMsg}</span>}
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-4 gap-3 items-end">
          <div>
            <label className="block text-xs text-slate-400 mb-1">Playing Role</label>
            <select
              value={playerRole}
              onChange={(e) => setPlayerRole(e.target.value)}
              className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3 py-2 text-sm text-white"
            >
              {ROLE_OPTIONS.map((r) => (
                <option key={r} value={r}>
                  {r}
                </option>
              ))}
              {!ROLE_OPTIONS.includes(playerRole) && (
                <option value={playerRole}>{playerRole}</option>
              )}
            </select>
          </div>

          <div>
            <label className="block text-xs text-slate-400 mb-1">Batting Style</label>
            <select
              value={battingStyle}
              onChange={(e) => setBattingStyle(e.target.value)}
              className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3 py-2 text-sm text-white"
            >
              {BATTING_STYLE_OPTIONS.map((b) => (
                <option key={b} value={b}>
                  {b}
                </option>
              ))}
              {battingStyle && !BATTING_STYLE_OPTIONS.includes(battingStyle) && (
                <option value={battingStyle}>{battingStyle}</option>
              )}
            </select>
          </div>

          <div>
            <label className="block text-xs text-slate-400 mb-1">Bowling Specialty</label>
            <select
              value={bowlingStyle}
              onChange={(e) => setBowlingStyle(e.target.value)}
              className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3 py-2 text-sm text-white"
            >
              {BOWLING_STYLE_OPTIONS.map((bw) => (
                <option key={bw} value={bw}>
                  {bw}
                </option>
              ))}
              {bowlingStyle && !BOWLING_STYLE_OPTIONS.includes(bowlingStyle) && (
                <option value={bowlingStyle}>{bowlingStyle}</option>
              )}
            </select>
          </div>

          <button
            type="submit"
            disabled={saving || !isDirty}
            className="inline-flex items-center justify-center gap-1.5 bg-emerald-500 hover:bg-emerald-400 disabled:opacity-45 text-slate-950 font-semibold py-2 px-4 rounded-xl text-xs sm:text-sm cursor-pointer"
          >
            <Save className="w-4 h-4" />
            {saving ? 'Saving...' : 'Save to Profile'}
          </button>
        </div>
      </form>

      <CoachPlanCard
        playerRole={playerRole}
        battingStyle={battingStyle}
        bowlingStyle={bowlingStyle}
        myStats={myStats}
      />
    </div>
  );
}
