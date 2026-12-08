import React, { useEffect, useState } from 'react';
import { Flame, Shield, Sparkles, Target, Trophy } from 'lucide-react';

const CRICKET_LEGENDS = [
  {
    id: 'rohit',
    shortName: 'Rohit',
    fullName: 'Rohit Sharma',
    jersey: '45',
    tag: 'The Hitman',
    motto: 'Pull shot in the gap — lead from the front.',
    avatar: '/legends/rohit.jpg',
    icon: Flame,
  },
  {
    id: 'kohli',
    shortName: 'Kohli',
    fullName: 'Virat Kohli',
    jersey: '18',
    tag: 'Chase Master',
    motto: 'Every ball is a contest. Never leave the chase unfinished.',
    avatar: '/legends/kohli.jpg',
    icon: Target,
  },
  {
    id: 'dhoni',
    shortName: 'Dhoni',
    fullName: 'MS Dhoni',
    jersey: '07',
    tag: 'Captain Cool',
    motto: 'Stay calm till the final over — finish it in style.',
    avatar: '/legends/dhoni.jpg',
    icon: Shield,
  },
  {
    id: 'bumrah',
    shortName: 'Bumrah',
    fullName: 'Jasprit Bumrah',
    jersey: '93',
    tag: 'Boom Boom',
    motto: 'Hit the base of off stump when the game is on the line.',
    avatar: '/legends/bumrah.jpg',
    icon: Sparkles,
  },
  {
    id: 'sachin',
    shortName: 'Sachin',
    fullName: 'Sachin Tendulkar',
    jersey: '10',
    tag: 'Master Blaster',
    motto: 'Respect the pitch, play straight, and chase greatness.',
    avatar: '/legends/sachin.jpg',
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
              className={`relative rounded-xl p-1.5 text-center border transition-all duration-200 cursor-pointer active:scale-95 ${
                isActive
                  ? 'bg-slate-900 border-emerald-500/70 shadow-md shadow-emerald-950/40 -translate-y-0.5'
                  : 'bg-slate-900/70 border-slate-800 hover:border-slate-700 hover:bg-slate-900'
              }`}
            >
              <div
                className={`relative mx-auto w-11 h-11 sm:w-12 sm:h-12 rounded-full overflow-hidden ring-2 bg-slate-950 mb-1 transition ${
                  isActive ? 'ring-emerald-400/80' : 'ring-slate-800'
                }`}
              >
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
              <div
                className={`text-[11px] font-semibold truncate ${
                  isActive ? 'text-white' : 'text-slate-300'
                }`}
              >
                {legend.shortName}
              </div>
            </button>
          );
        })}
      </div>

      <div className="rounded-xl bg-slate-900 border border-slate-800 px-3.5 py-2.5 flex items-center justify-between gap-2.5 shadow-sm">
        <div className="flex items-center gap-2.5 min-w-0">
          <img
            src={active.avatar}
            alt={active.fullName}
            className="w-9 h-9 rounded-full object-cover object-top shrink-0 ring-2 ring-emerald-500/50"
          />
          <div className="min-w-0">
            <div className="flex items-center gap-1.5 flex-wrap">
              <span className="text-xs font-bold text-white">{active.fullName}</span>
              <span className="text-[10px] font-semibold px-1.5 py-0.5 rounded bg-emerald-500/15 text-emerald-300 border border-emerald-500/30">
                #{active.jersey} &middot; {active.tag}
              </span>
            </div>
            <p className="text-[11px] text-slate-400 truncate mt-0.5">{active.motto}</p>
          </div>
        </div>
        <div className="shrink-0 p-1.5 rounded-lg bg-slate-950 border border-slate-800 text-emerald-400">
          <ActiveIcon className="w-4 h-4" />
        </div>
      </div>
    </div>
  );
}
