import React, { useEffect, useState } from 'react';

export const INDIAN_LEGEND_BACKDROPS = [
  { id: 'sachin', name: 'Sachin Tendulkar', jersey: '10', title: 'Master Blaster', src: '/legends/sachin.jpg' },
  { id: 'dhoni', name: 'MS Dhoni', jersey: '07', title: 'Captain Cool', src: '/legends/dhoni.jpg' },
  { id: 'kohli', name: 'Virat Kohli', jersey: '18', title: 'Chase Master', src: '/legends/kohli.jpg' },
  { id: 'rohit', name: 'Rohit Sharma', jersey: '45', title: 'The Hitman', src: '/legends/rohit.jpg' },
  { id: 'bumrah', name: 'Jasprit Bumrah', jersey: '93', title: 'Boom Boom', src: '/legends/bumrah.jpg' },
  { id: 'kapil', name: 'Kapil Dev', jersey: '83', title: '1983 World Cup Icon', src: '/legends/kapil.jpg' },
  { id: 'yuvraj', name: 'Yuvraj Singh', jersey: '12', title: 'Sixer King', src: '/legends/yuvraj.jpg' },
  { id: 'dravid', name: 'Rahul Dravid', jersey: '19', title: 'The Wall', src: '/legends/dravid.jpg' },
  { id: 'kumble', name: 'Anil Kumble', jersey: '37', title: 'Jumbo', src: '/legends/kumble.jpg' },
];

export default function LegendsBackdrop({ variant = 'app' }) {
  const [activeIdx, setActiveIdx] = useState(0);

  useEffect(() => {
    const timer = setInterval(() => {
      setActiveIdx((prev) => (prev + 1) % INDIAN_LEGEND_BACKDROPS.length);
    }, 10000);
    return () => clearInterval(timer);
  }, []);

  const current = INDIAN_LEGEND_BACKDROPS[activeIdx];
  const imgOpacityClass = variant === 'login' ? 'opacity-50 md:opacity-60' : 'opacity-30 md:opacity-35';

  return (
    <div
      aria-hidden="true"
      className="pointer-events-none fixed inset-0 z-0 overflow-hidden bg-slate-950 select-none"
    >
      {INDIAN_LEGEND_BACKDROPS.map((legend, idx) => {
        const isCurrent = idx === activeIdx;
        return (
          <img
            key={legend.id}
            src={legend.src}
            alt=""
            className={`absolute inset-y-0 right-0 w-full md:w-[58vw] md:max-w-[780px] h-full object-cover object-[center_15%] md:object-contain md:object-right transition-all duration-[1500ms] ease-in-out [mask-image:linear-gradient(to_bottom,rgba(0,0,0,0.95)_55%,transparent_100%)] md:[mask-image:linear-gradient(to_right,transparent_0%,rgba(0,0,0,0.95)_32%,rgba(0,0,0,0.95)_90%,transparent_100%)] ${
              isCurrent ? `${imgOpacityClass} scale-100` : 'opacity-0 scale-105'
            }`}
          />
        );
      })}

      {/* Eye-friendly balanced scrim: keeps faces clearly visible while text stays razor-sharp */}
      <div className="absolute inset-0 bg-gradient-to-b from-slate-950/35 via-slate-950/25 to-slate-950/75" />
      <div className="absolute inset-0 bg-[radial-gradient(ellipse_at_top_left,_rgba(16,185,129,0.12),_transparent_55%)]" />

      {/* Subtle watermark spotlight */}
      <div className="flex items-center gap-2 fixed bottom-3 right-4 text-[11px] text-slate-300/85 bg-slate-950/60 backdrop-blur-sm border border-slate-800/70 px-2.5 py-1 rounded-full font-medium tracking-wide">
        <span className="w-1.5 h-1.5 rounded-full bg-emerald-400" />
        <span>
          {current.name} &middot; #{current.jersey} &middot; {current.title}
        </span>
      </div>
    </div>
  );
}
