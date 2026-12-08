import React, { useState } from 'react';
import { Dumbbell, Flame, CheckCircle2, Circle, Sparkles } from 'lucide-react';
import {
  ROLE_OPTIONS,
  BATTING_STYLE_OPTIONS,
  BOWLING_STYLE_OPTIONS,
  getPersonalizedCoachPlan,
} from '../lib/cricketCoach.js';

export default function CoachPlanCard({
  playerRole,
  battingStyle,
  bowlingStyle,
  myStats = null,
}) {
  const [exploreMode, setExploreMode] = useState(false);
  const [simRole, setSimRole] = useState(playerRole || 'Batting All-rounder');
  const [simBat, setSimBat] = useState(battingStyle || 'Right-hand bat');
  const [simBowl, setSimBowl] = useState(bowlingStyle || 'Right-arm leg-spin');
  const [checkedDrills, setCheckedDrills] = useState({});

  const activeRole = exploreMode ? simRole : playerRole;
  const activeBat = exploreMode ? simBat : battingStyle;
  const activeBowl = exploreMode ? simBowl : bowlingStyle;

  const plan = getPersonalizedCoachPlan({
    playerRole: activeRole,
    battingStyle: activeBat,
    bowlingStyle: activeBowl,
    myStats: exploreMode ? null : myStats,
  });

  function toggleDrill(name) {
    setCheckedDrills((prev) => ({ ...prev, [name]: !prev[name] }));
  }

  const completedCount = plan.dailyExercises.filter((d) => checkedDrills[d.name]).length;

  return (
    <div className="rounded-2xl bg-slate-900 border border-slate-800 p-4 sm:p-5 space-y-4">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
        <div>
          <h3 className="font-bold text-white flex items-center gap-2">
            <Sparkles className="w-4 h-4 text-emerald-400" />
            Personalized Cricket Coach: Skills &amp; Daily Fitness
          </h3>
          <p className="text-xs text-slate-400 mt-0.5">
            Tailored to <span className="text-emerald-300 font-medium">{plan.headline}</span> ({plan.subheadline})
          </p>
        </div>

        <button
          type="button"
          onClick={() => setExploreMode((v) => !v)}
          className={`self-start sm:self-auto text-xs font-semibold px-3 py-1.5 rounded-xl border transition cursor-pointer ${
            exploreMode
              ? 'bg-emerald-500/15 border-emerald-500/40 text-emerald-300'
              : 'bg-slate-950 border-slate-800 text-slate-300 hover:border-slate-700'
          }`}
        >
          {exploreMode ? 'Using Preview Selector (Switch to My Profile)' : 'Explore Other Roles'}
        </button>
      </div>

      {exploreMode && (
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 bg-slate-950/70 border border-slate-800 rounded-xl p-3">
          <div>
            <label className="block text-[11px] text-slate-400 mb-1">Preview Role</label>
            <select
              value={simRole}
              onChange={(e) => setSimRole(e.target.value)}
              className="w-full bg-slate-900 border border-slate-700 rounded-lg px-2.5 py-1.5 text-xs text-white"
            >
              {ROLE_OPTIONS.map((r) => (
                <option key={r} value={r}>
                  {r}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="block text-[11px] text-slate-400 mb-1">Batting Hand</label>
            <select
              value={simBat}
              onChange={(e) => setSimBat(e.target.value)}
              className="w-full bg-slate-900 border border-slate-700 rounded-lg px-2.5 py-1.5 text-xs text-white"
            >
              {BATTING_STYLE_OPTIONS.map((b) => (
                <option key={b} value={b}>
                  {b}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="block text-[11px] text-slate-400 mb-1">Bowling Specialty</label>
            <select
              value={simBowl}
              onChange={(e) => setSimBowl(e.target.value)}
              className="w-full bg-slate-900 border border-slate-700 rounded-lg px-2.5 py-1.5 text-xs text-white"
            >
              {BOWLING_STYLE_OPTIONS.map((bw) => (
                <option key={bw} value={bw}>
                  {bw}
                </option>
              ))}
            </select>
          </div>
        </div>
      )}

      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {/* Skills to Learn */}
        <div className="space-y-2.5">
          <div className="text-xs font-bold uppercase tracking-wider text-amber-300 flex items-center gap-1.5">
            <Flame className="w-3.5 h-3.5" />
            Skills You Need to Learn
          </div>
          <div className="space-y-2">
            {plan.skills.map((sk) => (
              <div
                key={sk.title}
                className={`rounded-xl border p-3 ${
                  sk.tag === 'From Your Stats'
                    ? 'bg-rose-500/10 border-rose-500/30'
                    : 'bg-slate-950/75 border-slate-800'
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-semibold text-white">{sk.title}</span>
                  <span
                    className={`text-[10px] font-semibold px-1.5 py-0.5 rounded shrink-0 ${
                      sk.tag === 'From Your Stats'
                        ? 'bg-rose-500/20 text-rose-200'
                        : 'bg-amber-500/15 text-amber-300'
                    }`}
                  >
                    {sk.tag}
                  </span>
                </div>
                <p className="text-[11px] text-slate-300 mt-1 leading-relaxed">{sk.detail}</p>
              </div>
            ))}
          </div>
        </div>

        {/* Daily Fitness & Accuracy Exercises */}
        <div className="space-y-2.5">
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold uppercase tracking-wider text-emerald-400 flex items-center gap-1.5">
              <Dumbbell className="w-3.5 h-3.5" />
              Daily Fitness &amp; Accuracy Plan
            </span>
            <span className="text-[11px] text-slate-400">
              {completedCount}/{plan.dailyExercises.length} done today
            </span>
          </div>
          <div className="space-y-2">
            {plan.dailyExercises.map((ex) => {
              const done = Boolean(checkedDrills[ex.name]);
              return (
                <button
                  key={ex.name}
                  type="button"
                  onClick={() => toggleDrill(ex.name)}
                  className={`w-full text-left rounded-xl border p-3 transition cursor-pointer ${
                    done
                      ? 'bg-emerald-500/10 border-emerald-500/35'
                      : 'bg-slate-950/75 border-slate-800 hover:border-slate-700'
                  }`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex items-start gap-2 min-w-0">
                      {done ? (
                        <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />
                      ) : (
                        <Circle className="w-4 h-4 text-slate-500 shrink-0 mt-0.5" />
                      )}
                      <div>
                        <div
                          className={`text-xs font-semibold ${
                            done ? 'line-through text-slate-400' : 'text-white'
                          }`}
                        >
                          {ex.name}
                        </div>
                        <div className="text-[10px] text-emerald-300 mt-0.5">
                          {ex.schedule} &middot; {ex.goal}
                        </div>
                      </div>
                    </div>
                  </div>
                  <p className="text-[11px] text-slate-400 mt-1.5 pl-6 leading-relaxed">
                    {ex.detail}
                  </p>
                </button>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
}
