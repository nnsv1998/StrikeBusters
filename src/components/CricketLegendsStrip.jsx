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
    avatar: '/legends/rohit.jpg',
    gradient: 'from-sky-500/25 via-blue-600/20 to-slate-900',
    border: 'border-sky-400/50',
    accent: 'text-sky-300',
    ring: 'ring-sky-400/60',
    badgeBg: 'bg-sky-500/20 text-sky-300 border-sky-400/30',
    icon: Flame,
  },
  {
    id: 'kohli',
    shortName: 'Kohli',
    fullName: 'Virat Kohli',
    jersey: '18',
    tag: 'Chase Master',
    role: 'Top-Order Batter',
    motto: 'Every ball is a contest. Never leave the chase unfinished.',
    avatar: '/legends/kohli.jpg',
    gradient: 'from-blue-500/25 via-indigo-600/20 to-slate-900',
    border: 'border-blue-400/50',
    accent: 'text-blue-300',
    ring: 'ring-blue-400/60',
    badgeBg: 'bg-blue-500/20 text-blue-300 border-blue-400/30',
    icon: Target,
  },
  {
    id: 'dhoni',
    shortName: 'Dhoni',
    fullName: 'MS Dhoni',
    jersey: '07',
    tag: 'Captain Cool',
    role: 'Finisher & Keeper',
    motto: 'Stay calm till the final over — finish it in style.',
    avatar: '/legends/dhoni.jpg',
    gradient: 'from-amber-400/25 via-emerald-600/20 to-slate-900',
    border: 'border-amber-400/50',
    accent: 'text-amber-300',
    ring: 'ring-amber-400/60',
    badgeBg: 'bg-amber-500/20 text-amber-300 border-amber-400/30',
    icon: Shield,
  },
  {
    id: 'bumrah',
    shortName: 'Bumrah',
    fullName: 'Jasprit Bumrah',
    jersey: '93',
    tag: 'Boom Boom',
    role: 'Death-Overs Pace',
    motto: 'Hit the base of off stump when the game is on the line.',
    avatar: '/legends/bumrah.jpg',
    gradient: 'from-cyan-500/25 via-teal-600/20 to-slate-900',
    border: 'border-cyan-400/50',
    accent: 'text-cyan-300',
    ring: 'ring-cyan-400/60',
    badgeBg: 'bg-cyan-500/20 text-cyan-300 border-cyan-400/30',
    icon: Sparkles,
  },
  {
    id: 'sachin',
    shortName: 'Sachin',
    fullName: 'Sachin Tendulkar',
    jersey: '10',
    tag: 'Master Blaster',
    role: 'Cricket Legend',
    motto: 'Respect the pitch, play straight, and chase greatness.',
    avatar: '/legends/sachin.jpg',
    gradient: 'from-emerald-500/25 via-amber-500/15 to-slate-900',
    border: 'border-emerald-400/50',
    accent: 'text-emerald-300',
    ring: 'ring-emerald-400/60',
    badgeBg: 'bg-emerald-500/20 text-emerald-300 border-emerald-400/30',
    icon: Trophy,
  },
];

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
              className={`relative rounded-xl p-1.5 text-center border transition cursor-pointer bg-gradient-to-b ${
                legend.gradient
              } ${
                isActive
                  ? `${legend.border} ring-1 ring-white/25 scale-[1.03] shadow-lg`
                  : 'border-slate-800/90 opacity-85 hover:opacity-100'
              }`}
            >
              <div className="relative mx-auto w-11 h-11 sm:w-12 sm:h-12 rounded-full overflow-hidden ring-2 ring-slate-800/90 bg-slate-900 mb-1">
                <img
                  src={legend.avatar}
                  alt={legend.fullName}
                  className="w-full h-full object-cover object-top"
                  loading="eager"
                />
                <span className="absolute bottom-0 right-0 bg-slate-950/90 text-[9px] font-mono font-bold text-emerald-300 px-1 rounded-tl">
                  {legend.jersey}
                </span>
              </div>
              <div className="text-[11px] font-bold text-white truncate">{legend.shortName}</div>
            </button>
          );
        })}
      </div>

      <div
        className={`rounded-xl bg-gradient-to-r ${active.gradient} border ${active.border} px-3 py-2 flex items-center justify-between gap-2.5`}
      >
        <div className="flex items-center gap-2.5 min-w-0">
          <img
            src={active.avatar}
            alt={active.fullName}
            className={`w-10 h-10 rounded-full object-cover object-top shrink-0 ring-2 ${active.ring}`}
          />
          <div className="min-w-0">
            <div className="flex items-center gap-1.5 flex-wrap">
              <span className="text-xs font-bold text-white">{active.fullName}</span>
              <span className={`text-[10px] font-semibold px-1.5 py-0.5 rounded border ${active.badgeBg}`}>
                #{active.jersey} &middot; {active.tag}
              </span>
            </div>
            <p className="text-[11px] text-slate-300 truncate mt-0.5">{active.motto}</p>
          </div>
        </div>
        <div className={`shrink-0 p-1.5 rounded-lg bg-slate-950/60 border border-slate-800 ${active.accent}`}>
          <ActiveIcon className="w-4 h-4" />
        </div>
      </div>
    </div>
  );
}
