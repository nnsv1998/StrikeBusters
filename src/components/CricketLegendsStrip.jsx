import React, { useEffect, useState } from 'react';
import { Flame, Shield, Sparkles, Target, Trophy } from 'lucide-react';

const CRICKET_LEGENDS = [
  {
    id: 'rohit',
    shortName: 'Rohit',
    fullName: 'Rohit Sharma',
    jersey: '45',
    tag: 'The Hitman',
    role: 'Opener & Captain',
    motto: 'Pull shot in the gap — lead from the front.',
    gradient: 'from-sky-500/25 via-blue-600/20 to-slate-900',
    border: 'border-sky-400/50',
    accent: 'text-sky-300',
    badgeBg: 'bg-sky-500/20 text-sky-300 border-sky-400/30',
    icon: Flame,
    pose: 'pull',
  },
  {
    id: 'kohli',
    shortName: 'Kohli',
    fullName: 'Virat Kohli',
    jersey: '18',
    tag: 'Chase Master',
    role: 'Top-Order Batter',
    motto: 'Every ball is a contest. Never leave the chase unfinished.',
    gradient: 'from-blue-500/25 via-indigo-600/20 to-slate-900',
    border: 'border-blue-400/50',
    accent: 'text-blue-300',
    badgeBg: 'bg-blue-500/20 text-blue-300 border-blue-400/30',
    icon: Target,
    pose: 'drive',
  },
  {
    id: 'dhoni',
    shortName: 'Dhoni',
    fullName: 'MS Dhoni',
    jersey: '07',
    tag: 'Captain Cool',
    role: 'Finisher & Keeper',
    motto: 'Stay calm till the final over — finish it in style.',
    gradient: 'from-amber-400/25 via-emerald-600/20 to-slate-900',
    border: 'border-amber-400/50',
    accent: 'text-amber-300',
    badgeBg: 'bg-amber-500/20 text-amber-300 border-amber-400/30',
    icon: Shield,
    pose: 'helicopter',
  },
  {
    id: 'bumrah',
    shortName: 'Bumrah',
    fullName: 'Jasprit Bumrah',
    jersey: '93',
    tag: 'Boom Boom',
    role: 'Death-Overs Pace',
    motto: 'Hit the base of off stump when the game is on the line.',
    gradient: 'from-cyan-500/25 via-teal-600/20 to-slate-900',
    border: 'border-cyan-400/50',
    accent: 'text-cyan-300',
    badgeBg: 'bg-cyan-500/20 text-cyan-300 border-cyan-400/30',
    icon: Sparkles,
    pose: 'yorker',
  },
  {
    id: 'sachin',
    shortName: 'Sachin',
    fullName: 'Sachin Tendulkar',
    jersey: '10',
    tag: 'Master Blaster',
    role: 'Cricket Legend',
    motto: 'Respect the pitch, play straight, and chase greatness.',
    gradient: 'from-emerald-500/25 via-amber-500/15 to-slate-900',
    border: 'border-emerald-400/50',
    accent: 'text-emerald-300',
    badgeBg: 'bg-emerald-500/20 text-emerald-300 border-emerald-400/30',
    icon: Trophy,
    pose: 'straight',
  },
];

function LegendSilhouette({ pose }) {
  if (pose === 'yorker') {
    return (
      <svg viewBox="0 0 40 40" className="w-6 h-6 opacity-90" fill="none" stroke="currentColor" strokeWidth="2.1" strokeLinecap="round" strokeLinejoin="round">
        <circle cx="22" cy="8" r="3" fill="currentColor" stroke="none" />
        <path d="M20 12l-4 9 5 5-2 8" />
        <path d="M16 21l-5 8" />
        <path d="M21 14l7-6" />
        <circle cx="31" cy="7" r="2" fill="#f59e0b" stroke="none" />
      </svg>
    );
  }
  if (pose === 'helicopter') {
    return (
      <svg viewBox="0 0 40 40" className="w-6 h-6 opacity-90" fill="none" stroke="currentColor" strokeWidth="2.1" strokeLinecap="round" strokeLinejoin="round">
        <circle cx="19" cy="8" r="3" fill="currentColor" stroke="none" />
        <path d="M19 12v10l-4 11M19 22l5 11" />
        <path d="M19 14l-7 3-6-5" />
        <path d="M7 10l12-4" stroke="#f59e0b" strokeWidth="2.4" />
      </svg>
    );
  }
  if (pose === 'pull') {
    return (
      <svg viewBox="0 0 40 40" className="w-6 h-6 opacity-90" fill="none" stroke="currentColor" strokeWidth="2.1" strokeLinecap="round" strokeLinejoin="round">
        <circle cx="18" cy="8" r="3" fill="currentColor" stroke="none" />
        <path d="M18 12l2 10-5 11M20 22l6 11" />
        <path d="M19 15l8-1 6-5" />
        <path d="M27 14l7-7" stroke="#38bdf8" strokeWidth="2.4" />
      </svg>
    );
  }
  return (
    <svg viewBox="0 0 40 40" className="w-6 h-6 opacity-90" fill="none" stroke="currentColor" strokeWidth="2.1" strokeLinecap="round" strokeLinejoin="round">
      <circle cx="20" cy="8" r="3" fill="currentColor" stroke="none" />
      <path d="M20 12l-1 10-5 11M19 22l6 11" />
      <path d="M19 15l7 5 4 9" />
      <path d="M26 20l6 12" stroke="#10b981" strokeWidth="2.4" />
    </svg>
  );
}

export default function CricketLegendsStrip() {
  const [selectedIdx, setSelectedIdx] = useState(0);
  const [paused, setPaused] = useState(false);

  useEffect(() => {
    if (paused) return undefined;
    const timer = setInterval(() => {
      setSelectedIdx((i) => (i + 1) % CRICKET_LEGENDS.length);
    }, 4500);
    return () => clearInterval(timer);
  }, [paused]);

  const active = CRICKET_LEGENDS[selectedIdx];
  const ActiveIcon = active.icon;

  return (
    <div
      className="mb-4 space-y-2"
      onMouseEnter={() => setPaused(true)}
      onMouseLeave={() => setPaused(false)}
    >
      <div className="grid grid-cols-5 gap-1.5">
        {CRICKET_LEGENDS.map((legend, idx) => {
          const isActive = idx === selectedIdx;
          return (
            <button
              key={legend.id}
              type="button"
              onClick={() => {
                setSelectedIdx(idx);
                setPaused(true);
              }}
              className={`relative rounded-xl p-2 text-center border transition cursor-pointer bg-gradient-to-b ${
                legend.gradient
              } ${
                isActive
                  ? `${legend.border} ring-1 ring-white/20 scale-[1.03] shadow-lg`
                  : 'border-slate-800/90 opacity-80 hover:opacity-100'
              }`}
            >
              <div className="flex items-center justify-between text-[10px] font-mono font-bold text-slate-300 mb-0.5">
                <span>#{legend.jersey}</span>
              </div>
              <div className={`flex justify-center my-0.5 ${legend.accent}`}>
                <LegendSilhouette pose={legend.pose} />
              </div>
              <div className="text-[11px] font-bold text-white truncate">{legend.shortName}</div>
            </button>
          );
        })}
      </div>

      <div
        className={`rounded-xl bg-gradient-to-r ${active.gradient} border ${active.border} px-3.5 py-2 flex items-center justify-between gap-2.5`}
      >
        <div className="min-w-0">
          <div className="flex items-center gap-1.5 flex-wrap">
            <span className="text-xs font-bold text-white">{active.fullName}</span>
            <span className={`text-[10px] font-semibold px-1.5 py-0.5 rounded border ${active.badgeBg}`}>
              #{active.jersey} &middot; {active.tag}
            </span>
          </div>
          <p className="text-[11px] text-slate-300 truncate mt-0.5">{active.motto}</p>
        </div>
        <div className={`shrink-0 p-1.5 rounded-lg bg-slate-950/60 border border-slate-800 ${active.accent}`}>
          <ActiveIcon className="w-4 h-4" />
        </div>
      </div>
    </div>
  );
}
