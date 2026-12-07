import React, { useState, useEffect, useRef } from 'react';
import {
  Compass,
  Lock,
  Save,
  Plus,
  CheckCircle2,
  Trash2,
  ShieldCheck,
  Target,
  RotateCcw,
  Users,
} from 'lucide-react';
import { apiRequest } from '../lib/api.js';
import { initials } from '../lib/format.js';

const PRESET_TEMPLATES = {
  powerplay: {
    label: 'Powerplay Attack',
    phase: 'Powerplay (1-6)',
    positions: [
      { id: 'wk', role: 'wk', label: 'Keeper', x: 50, y: 27, fixed: true },
      { id: 'bwl', role: 'bowler', label: 'Bowler', x: 50, y: 69, fixed: true },
      { id: 'f1', role: 'fielder', label: '1st Slip', x: 43, y: 28 },
      { id: 'f2', role: 'fielder', label: 'Gully', x: 35, y: 33 },
      { id: 'f3', role: 'fielder', label: 'Backward Point', x: 27, y: 41 },
      { id: 'f4', role: 'fielder', label: 'Cover', x: 28, y: 55 },
      { id: 'f5', role: 'fielder', label: 'Mid-off', x: 39, y: 67 },
      { id: 'f6', role: 'fielder', label: 'Mid-on', x: 61, y: 67 },
      { id: 'f7', role: 'fielder', label: 'Mid-wicket', x: 70, y: 55 },
      { id: 'f8', role: 'fielder', label: 'Third Man', x: 24, y: 18 },
      { id: 'f9', role: 'fielder', label: 'Fine Leg', x: 74, y: 18 },
    ],
  },
  ring: {
    label: 'Balanced Ring',
    phase: 'Middle Overs (7-15)',
    positions: [
      { id: 'wk', role: 'wk', label: 'Keeper', x: 50, y: 27, fixed: true },
      { id: 'bwl', role: 'bowler', label: 'Bowler', x: 50, y: 69, fixed: true },
      { id: 'f1', role: 'fielder', label: 'Deep Point', x: 13, y: 40 },
      { id: 'f2', role: 'fielder', label: 'Extra Cover', x: 31, y: 55 },
      { id: 'f3', role: 'fielder', label: 'Long-off', x: 32, y: 84 },
      { id: 'f4', role: 'fielder', label: 'Mid-on', x: 60, y: 65 },
      { id: 'f5', role: 'fielder', label: 'Long-on', x: 68, y: 84 },
      { id: 'f6', role: 'fielder', label: 'Deep Mid-wicket', x: 84, y: 60 },
      { id: 'f7', role: 'fielder', label: 'Square Leg', x: 70, y: 40 },
      { id: 'f8', role: 'fielder', label: 'Short Third Man', x: 34, y: 25 },
      { id: 'f9', role: 'fielder', label: 'Deep Fine Leg', x: 78, y: 18 },
    ],
  },
  spin: {
    label: 'Spin Trap',
    phase: 'Middle Overs (7-15)',
    positions: [
      { id: 'wk', role: 'wk', label: 'Keeper', x: 50, y: 29, fixed: true },
      { id: 'bwl', role: 'bowler', label: 'Bowler', x: 50, y: 69, fixed: true },
      { id: 'f1', role: 'fielder', label: '1st Slip', x: 44, y: 29 },
      { id: 'f2', role: 'fielder', label: 'Point', x: 29, y: 40 },
      { id: 'f3', role: 'fielder', label: 'Deep Cover', x: 15, y: 58 },
      { id: 'f4', role: 'fielder', label: 'Long-off', x: 33, y: 84 },
      { id: 'f5', role: 'fielder', label: 'Long-on', x: 67, y: 84 },
      { id: 'f6', role: 'fielder', label: 'Deep Mid-wicket', x: 86, y: 58 },
      { id: 'f7', role: 'fielder', label: 'Short Mid-wicket', x: 64, y: 51 },
      { id: 'f8', role: 'fielder', label: 'Short Fine Leg', x: 63, y: 27 },
      { id: 'f9', role: 'fielder', label: 'Deep Square Leg', x: 88, y: 39 },
    ],
  },
  death: {
    label: 'Death Defensive',
    phase: 'Death Overs (16-20)',
    positions: [
      { id: 'wk', role: 'wk', label: 'Keeper', x: 50, y: 27, fixed: true },
      { id: 'bwl', role: 'bowler', label: 'Bowler', x: 50, y: 69, fixed: true },
      { id: 'f1', role: 'fielder', label: 'Third Man', x: 22, y: 16 },
      { id: 'f2', role: 'fielder', label: 'Deep Point', x: 12, y: 42 },
      { id: 'f3', role: 'fielder', label: 'Extra Cover', x: 32, y: 56 },
      { id: 'f4', role: 'fielder', label: 'Long-off', x: 31, y: 84 },
      { id: 'f5', role: 'fielder', label: 'Long-on', x: 69, y: 84 },
      { id: 'f6', role: 'fielder', label: 'Deep Mid-wicket', x: 86, y: 61 },
      { id: 'f7', role: 'fielder', label: 'Deep Square Leg', x: 88, y: 41 },
      { id: 'f8', role: 'fielder', label: 'Short Fine Leg', x: 65, y: 28 },
      { id: 'f9', role: 'fielder', label: 'Short Mid-wicket', x: 66, y: 54 },
    ],
  },
};

function isInsideInnerRing(x, y) {
  // Approximate 30-yard oval around pitch center (50, 48)
  const dx = (x - 50) / 25;
  const dy = (y - 48) / 28;
  return dx * dx + dy * dy <= 1;
}

function detectFieldLabel(x, y, batterHand) {
  // Batter stands near (50, 34). For RHB, left (x < 50) is Off-side, right (x > 50) is Leg-side.
  const dxRaw = x - 50;
  const dx = batterHand === 'LHB' ? -dxRaw : dxRaw;
  const dy = y - 34; // positive = down toward bowler
  const dist = Math.sqrt(dx * dx + dy * dy);
  const deep = !isInsideInnerRing(x, y);

  // Behind batter (dy < -2)
  if (dy < -2) {
    if (dx < -4) return deep ? 'Third Man' : 'Slip';
    if (dx > 4) return deep ? 'Deep Fine Leg' : 'Fine Leg';
    return 'Long Stop';
  }

  // Close catching behind/square
  if (dist < 13 && dx < -3 && dy < 4) return 'Slip / Gully';
  if (dist < 13 && dx > 3 && dy < 4) return 'Leg Slip';

  const angle = Math.atan2(dy, Math.abs(dx)) * (180 / Math.PI); // 0 = square, 90 = straight down
  const isOff = dx <= 0;

  if (isOff) {
    if (angle < 16) return deep ? 'Deep Point' : 'Point';
    if (angle < 42) return deep ? 'Deep Cover' : 'Cover';
    if (angle < 66) return deep ? 'Deep Extra Cover' : 'Extra Cover';
    return deep ? 'Long-off' : 'Mid-off';
  } else {
    if (angle < 16) return deep ? 'Deep Square Leg' : 'Square Leg';
    if (angle < 50) return deep ? 'Deep Mid-wicket' : 'Mid-wicket';
    return deep ? 'Long-on' : 'Mid-on';
  }
}

export default function PitchFieldPage({ user, members, fieldData, onRefresh }) {
  const setups = fieldData?.setups || [];
  const activeSetup = setups.find((s) => s.is_active) || setups[0] || null;

  function makeFallbackDraft() {
    return {
      id: null,
      name: 'Powerplay Attack (2 Outside)',
      phase: 'Powerplay (1-6)',
      bowler_type: 'Right-Arm Fast',
      batter_hand: 'RHB',
      pitch_condition: 'Turf / Good Bounce',
      pitch_target_x: 46,
      pitch_target_y: 42,
      pitch_notes: 'Hit top of off-stump on a 5-6m length.',
      positions: PRESET_TEMPLATES.powerplay.positions.map((p) => ({ ...p, player_id: null })),
      is_active: true,
    };
  }

  const [selectedSetupId, setSelectedSetupId] = useState(activeSetup?.id || null);
  const [draft, setDraft] = useState(() =>
    activeSetup ? JSON.parse(JSON.stringify(activeSetup)) : makeFallbackDraft()
  );
  const [selectedPosId, setSelectedPosId] = useState('f1');
  const [draggingId, setDraggingId] = useState(null);
  const [saving, setSaving] = useState(false);
  const [statusMsg, setStatusMsg] = useState('');
  const [error, setError] = useState('');

  const svgRef = useRef(null);
  const pitchRef = useRef(null);

  const isCaptain = user.role === 'captain';
  const memberMap = new Map(members.map((m) => [m.id, m]));

  useEffect(() => {
    if (!fieldData) {
      onRefresh?.().catch(() => {});
      return;
    }
    if (!setups.length) {
      setDraft((prev) => prev || makeFallbackDraft());
      return;
    }
    const match =
      setups.find((s) => s.id === selectedSetupId) ||
      setups.find((s) => s.is_active) ||
      setups[0];
    if (match) {
      setSelectedSetupId(match.id);
      setDraft(JSON.parse(JSON.stringify(match)));
    }
  }, [fieldData]);

  function selectSetup(setup) {
    setSelectedSetupId(setup.id);
    setDraft(JSON.parse(JSON.stringify(setup)));
    setError('');
    setStatusMsg('');
  }

  function svgCoordsFromEvent(e) {
    const svg = svgRef.current;
    if (!svg) return null;
    const rect = svg.getBoundingClientRect();
    const x = ((e.clientX - rect.left) / rect.width) * 100;
    const y = ((e.clientY - rect.top) / rect.height) * 100;
    return {
      x: Math.min(94, Math.max(6, Number(x.toFixed(1)))),
      y: Math.min(94, Math.max(6, Number(y.toFixed(1)))),
    };
  }

  function handlePointerDown(e, pos) {
    setSelectedPosId(pos.id);
    if (!isCaptain || pos.fixed) return;
    e.stopPropagation();
    e.currentTarget.setPointerCapture?.(e.pointerId);
    setDraggingId(pos.id);
  }

  function handlePointerMove(e) {
    if (!isCaptain || !draggingId || !draft) return;
    const coords = svgCoordsFromEvent(e);
    if (!coords) return;

    // Keep fielders inside the circular boundary (r=44 around 50,50)
    const dx = coords.x - 50;
    const dy = coords.y - 50;
    const dist = Math.sqrt(dx * dx + dy * dy);
    let nx = coords.x;
    let ny = coords.y;
    if (dist > 43.5) {
      nx = Number((50 + (dx / dist) * 43.5).toFixed(1));
      ny = Number((50 + (dy / dist) * 43.5).toFixed(1));
    }

    const autoLabel = detectFieldLabel(nx, ny, draft.batter_hand);
    setDraft((prev) => ({
      ...prev,
      positions: prev.positions.map((p) =>
        p.id === draggingId ? { ...p, x: nx, y: ny, label: autoLabel } : p
      ),
    }));
  }

  function handlePointerUp() {
    setDraggingId(null);
  }

  function handlePitchClick(e) {
    if (!isCaptain || !pitchRef.current || !draft) return;
    const rect = pitchRef.current.getBoundingClientRect();
    const px = Math.min(92, Math.max(8, Math.round(((e.clientX - rect.left) / rect.width) * 100)));
    const py = Math.min(92, Math.max(8, Math.round(((e.clientY - rect.top) / rect.height) * 100)));
    setDraft((prev) => ({ ...prev, pitch_target_x: px, pitch_target_y: py }));
  }

  function applyTemplate(templateKey) {
    if (!isCaptain || !draft) return;
    const tpl = PRESET_TEMPLATES[templateKey];
    if (!tpl) return;
    const existingPlayers = new Map(draft.positions.map((p) => [p.id, p.player_id || null]));
    setDraft((prev) => ({
      ...prev,
      phase: tpl.phase,
      positions: tpl.positions.map((p) => ({
        ...p,
        player_id: existingPlayers.get(p.id) || null,
      })),
    }));
  }

  function updateSelectedFielder(updates) {
    if (!isCaptain || !draft) return;
    setDraft((prev) => ({
      ...prev,
      positions: prev.positions.map((p) =>
        p.id === selectedPosId ? { ...p, ...updates } : p
      ),
    }));
  }

  async function handleSaveSetup() {
    if (!isCaptain || !draft) return;
    setSaving(true);
    setError('');
    setStatusMsg('');
    try {
      const endpoint = draft.id ? `/api/field/${draft.id}` : '/api/field';
      const method = draft.id ? 'PATCH' : 'POST';
      await apiRequest(endpoint, {
        method,
        body: {
          name: draft.name,
          phase: draft.phase,
          bowler_type: draft.bowler_type,
          batter_hand: draft.batter_hand,
          pitch_condition: draft.pitch_condition,
          pitch_target_x: draft.pitch_target_x,
          pitch_target_y: draft.pitch_target_y,
          pitch_notes: draft.pitch_notes,
          positions: draft.positions,
          is_active: true,
        },
      });
      setStatusMsg('Field & pitch plan saved and synced live to squad!');
      await onRefresh();
      setTimeout(() => setStatusMsg(''), 3000);
    } catch (err) {
      setError(err.message);
    } finally {
      setSaving(false);
    }
  }

  async function handleCreateNewSetup() {
    if (!isCaptain) return;
    const baseName = `Custom Field ${setups.length + 1}`;
    setSaving(true);
    setError('');
    try {
      const tpl = PRESET_TEMPLATES.ring;
      const res = await apiRequest('/api/field', {
        method: 'POST',
        body: {
          name: baseName,
          phase: tpl.phase,
          bowler_type: draft?.bowler_type || 'Right-Arm Fast',
          batter_hand: draft?.batter_hand || 'RHB',
          pitch_condition: draft?.pitch_condition || 'Turf / Good Bounce',
          pitch_target_x: 50,
          pitch_target_y: 40,
          pitch_notes: '',
          positions: tpl.positions,
          is_active: true,
        },
      });
      await onRefresh();
      if (res.setup) selectSetup(res.setup);
    } catch (err) {
      setError(err.message);
    } finally {
      setSaving(false);
    }
  }

  async function handleDeleteSetup(id) {
    if (!isCaptain || setups.length <= 1) return;
    try {
      await apiRequest(`/api/field/${id}`, { method: 'DELETE' });
      await onRefresh();
    } catch (err) {
      setError(err.message);
    }
  }

  if (!draft) {
    return (
      <div className="rounded-2xl bg-slate-900 border border-slate-800 p-8 text-center text-sm text-slate-400">
        Loading pitch &amp; field setup...
      </div>
    );
  }

  const outfielders = draft.positions.filter((p) => p.role === 'fielder');
  const insideCount = outfielders.filter((p) => isInsideInnerRing(p.x, p.y)).length;
  const outsideCount = outfielders.length - insideCount;
  const isPowerplay = draft.phase.includes('Powerplay');
  const maxOutside = isPowerplay ? 2 : 5;
  const ringViolation = outsideCount > maxOutside;
  const selectedPos = draft.positions.find((p) => p.id === selectedPosId) || draft.positions[0];

  const pitchGradient = draft.pitch_condition.includes('Green')
    ? 'from-emerald-900/90 via-lime-900/70 to-emerald-900/90'
    : draft.pitch_condition.includes('Dry')
    ? 'from-amber-900/80 via-yellow-900/60 to-amber-900/80'
    : 'from-amber-800/75 via-amber-700/60 to-amber-800/75';

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h2 className="text-xl font-bold text-white flex items-center gap-2">
            <Compass className="w-5 h-5 text-emerald-400" />
            Interactive Pitch &amp; Field Settings
          </h2>
          <p className="text-xs sm:text-sm text-slate-400">
            {isCaptain
              ? 'Drag fielders on the ground, tap the 22-yard pitch for bowling targets & save live.'
              : 'Live tactical field & pitch setup set by your Team Captain.'}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {isCaptain ? (
            <>
              <button
                type="button"
                onClick={handleCreateNewSetup}
                disabled={saving}
                className="inline-flex items-center gap-1.5 bg-slate-800 hover:bg-slate-700 border border-slate-700 text-slate-100 text-xs sm:text-sm font-medium px-3 py-2 rounded-xl cursor-pointer"
              >
                <Plus className="w-4 h-4" /> New Plan
              </button>
              <button
                type="button"
                onClick={handleSaveSetup}
                disabled={saving}
                className="inline-flex items-center gap-1.5 bg-emerald-500 hover:bg-emerald-400 disabled:opacity-60 text-slate-950 text-xs sm:text-sm font-semibold px-4 py-2 rounded-xl cursor-pointer"
              >
                <Save className="w-4 h-4" />
                {saving ? 'Saving...' : 'Save & Set Active'}
              </button>
            </>
          ) : (
            <span className="inline-flex items-center gap-1.5 bg-amber-500/10 border border-amber-500/30 text-amber-300 text-xs font-semibold px-3 py-2 rounded-xl">
              <Lock className="w-3.5 h-3.5" />
              View Only &middot; Captain Sets Field
            </span>
          )}
        </div>
      </div>

      {statusMsg && (
        <div className="rounded-xl bg-emerald-500/15 border border-emerald-500/30 px-4 py-2.5 text-xs sm:text-sm text-emerald-300 flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 shrink-0" />
          {statusMsg}
        </div>
      )}
      {error && (
        <div className="rounded-xl bg-rose-500/10 border border-rose-500/30 px-4 py-2.5 text-xs sm:text-sm text-rose-300">
          {error}
        </div>
      )}

      {/* Saved Field Setups Switcher */}
      <div className="flex items-center gap-2 overflow-x-auto pb-1">
        {setups.map((s) => (
          <div
            key={s.id}
            className={`shrink-0 inline-flex items-center gap-2 rounded-xl border px-3 py-2 text-xs font-medium transition ${
              draft.id === s.id
                ? 'bg-emerald-500/15 border-emerald-500/50 text-emerald-300'
                : 'bg-slate-900 border-slate-800 text-slate-300 hover:border-slate-700'
            }`}
          >
            <button
              type="button"
              onClick={() => selectSetup(s)}
              className="flex items-center gap-1.5 cursor-pointer"
            >
              {s.is_active && (
                <span className="w-2 h-2 rounded-full bg-emerald-400" title="Active Match Field" />
              )}
              <span>{s.name}</span>
            </button>
            {isCaptain && setups.length > 1 && (
              <button
                type="button"
                onClick={() => handleDeleteSetup(s.id)}
                className="text-slate-500 hover:text-rose-400 cursor-pointer"
                title="Delete field plan"
              >
                <Trash2 className="w-3.5 h-3.5" />
              </button>
            )}
          </div>
        ))}
      </div>

      {/* Main Two-Column Interactive Workspace */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        {/* Left: Interactive Cricket Ground */}
        <div className="lg:col-span-7 rounded-2xl bg-slate-900 border border-slate-800 p-4 sm:p-5 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <span className="text-xs font-semibold px-2.5 py-1 rounded-lg bg-slate-950 border border-slate-800 text-slate-200">
                {draft.phase}
              </span>
              <span
                className={`text-xs font-semibold px-2.5 py-1 rounded-lg border ${
                  ringViolation
                    ? 'bg-rose-500/15 border-rose-500/40 text-rose-300'
                    : 'bg-emerald-500/15 border-emerald-500/30 text-emerald-300'
                }`}
              >
                Inside 30yd: {insideCount} &middot; Outside: {outsideCount}/{maxOutside}
              </span>
            </div>

            {isCaptain && (
              <div className="flex flex-wrap gap-1">
                {Object.entries(PRESET_TEMPLATES).map(([key, tpl]) => (
                  <button
                    key={key}
                    type="button"
                    onClick={() => applyTemplate(key)}
                    className="text-[11px] bg-slate-950 hover:bg-slate-800 border border-slate-800 text-slate-300 px-2 py-1 rounded-lg cursor-pointer"
                  >
                    {tpl.label}
                  </button>
                ))}
              </div>
            )}
          </div>

          {/* Interactive SVG Oval */}
          <div className="relative w-full max-w-[520px] mx-auto aspect-square select-none">
            <svg
              ref={svgRef}
              viewBox="0 0 100 100"
              onPointerMove={handlePointerMove}
              onPointerUp={handlePointerUp}
              onPointerCancel={handlePointerUp}
              className="w-full h-full touch-none rounded-2xl bg-slate-950 border border-slate-800 shadow-inner"
            >
              <defs>
                <radialGradient id="turfGrad" cx="50%" cy="50%" r="50%">
                  <stop offset="0%" stopColor="#166534" />
                  <stop offset="68%" stopColor="#14532d" />
                  <stop offset="100%" stopColor="#052e16" />
                </radialGradient>
              </defs>

              {/* Outfield */}
              <circle cx="50" cy="50" r="46" fill="url(#turfGrad)" />
              {/* Boundary Rope */}
              <circle
                cx="50"
                cy="50"
                r="44.5"
                fill="none"
                stroke="#e2e8f0"
                strokeWidth="0.6"
                strokeOpacity="0.7"
              />
              {/* 30-yard Inner Circle */}
              <ellipse
                cx="50"
                cy="48"
                rx="25"
                ry="28"
                fill="none"
                stroke="#fef08a"
                strokeWidth="0.45"
                strokeDasharray="1.6 1.2"
                strokeOpacity="0.7"
              />

              {/* Off / Leg Side Labels */}
              <text x="12" y="10" fill="#94a3b8" fontSize="2.8" fontWeight="600">
                {draft.batter_hand === 'RHB' ? 'OFF SIDE' : 'LEG SIDE'}
              </text>
              <text x="72" y="10" fill="#94a3b8" fontSize="2.8" fontWeight="600">
                {draft.batter_hand === 'RHB' ? 'LEG SIDE' : 'OFF SIDE'}
              </text>

              {/* 22-Yard Pitch Strip */}
              <rect
                x="46"
                y="30.5"
                width="8"
                height="35"
                rx="0.8"
                fill="#d97706"
                fillOpacity="0.65"
                stroke="#fde68a"
                strokeWidth="0.35"
                strokeOpacity="0.75"
              />
              {/* Bowling & Popping Creases */}
              <line x1="44.2" y1="32.5" x2="55.8" y2="32.5" stroke="#f8fafc" strokeWidth="0.3" />
              <line x1="44.2" y1="35" x2="55.8" y2="35" stroke="#f8fafc" strokeWidth="0.35" />
              <line x1="44.2" y1="61" x2="55.8" y2="61" stroke="#f8fafc" strokeWidth="0.35" />
              <line x1="44.2" y1="63.5" x2="55.8" y2="63.5" stroke="#f8fafc" strokeWidth="0.3" />
              {/* Stumps (3 wickets each end) */}
              <circle cx="49.2" cy="32.5" r="0.35" fill="#fef08a" />
              <circle cx="50" cy="32.5" r="0.35" fill="#fef08a" />
              <circle cx="50.8" cy="32.5" r="0.35" fill="#fef08a" />
              <circle cx="49.2" cy="63.5" r="0.35" fill="#fef08a" />
              <circle cx="50" cy="63.5" r="0.35" fill="#fef08a" />
              <circle cx="50.8" cy="63.5" r="0.35" fill="#fef08a" />

              {/* Batter Marker */}
              <circle
                cx={draft.batter_hand === 'RHB' ? 48.2 : 51.8}
                cy="34.2"
                r="1.3"
                fill="#38bdf8"
                stroke="#0f172a"
                strokeWidth="0.35"
              />

              {/* Fielder Markers */}
              {draft.positions.map((pos) => {
                const isSelected = selectedPosId === pos.id;
                const assignedPlayer = pos.player_id ? memberMap.get(pos.player_id) : null;
                const fill =
                  pos.role === 'wk'
                    ? '#f59e0b'
                    : pos.role === 'bowler'
                    ? '#a78bfa'
                    : isSelected
                    ? '#34d399'
                    : '#10b981';
                const shortText = assignedPlayer
                  ? initials(assignedPlayer.name)
                  : pos.role === 'wk'
                  ? 'WK'
                  : pos.role === 'bowler'
                  ? 'BW'
                  : pos.id.replace('f', '');

                return (
                  <g
                    key={pos.id}
                    onPointerDown={(e) => handlePointerDown(e, pos)}
                    className={
                      isCaptain && !pos.fixed ? 'cursor-grab active:cursor-grabbing' : 'cursor-pointer'
                    }
                  >
                    {isSelected && (
                      <circle
                        cx={pos.x}
                        cy={pos.y}
                        r="4.1"
                        fill="none"
                        stroke="#ffffff"
                        strokeWidth="0.45"
                        strokeDasharray="1 0.8"
                      />
                    )}
                    <circle
                      cx={pos.x}
                      cy={pos.y}
                      r="2.8"
                      fill={fill}
                      stroke="#020617"
                      strokeWidth="0.5"
                    />
                    <text
                      x={pos.x}
                      y={pos.y + 0.9}
                      textAnchor="middle"
                      fontSize="2.2"
                      fontWeight="700"
                      fill="#020617"
                    >
                      {shortText}
                    </text>
                    <text
                      x={pos.x}
                      y={pos.y + 5.2}
                      textAnchor="middle"
                      fontSize="2.1"
                      fontWeight="600"
                      fill="#f8fafc"
                    >
                      {assignedPlayer ? assignedPlayer.name.split(' ')[0] : pos.label}
                    </text>
                  </g>
                );
              })}
            </svg>
          </div>

          <div className="flex flex-wrap items-center justify-center gap-4 text-[11px] text-slate-400">
            <span className="flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 rounded-full bg-emerald-500" /> Fielders (9)
            </span>
            <span className="flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 rounded-full bg-amber-400" /> Wicketkeeper
            </span>
            <span className="flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 rounded-full bg-violet-400" /> Bowler
            </span>
            <span className="flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 rounded-full bg-sky-400" /> Batter ({draft.batter_hand})
            </span>
          </div>
        </div>

        {/* Right: Field Settings, Selected Fielder & Interactive 22-Yard Pitch */}
        <div className="lg:col-span-5 space-y-4">
          {/* Setup Metadata */}
          <div className="rounded-2xl bg-slate-900 border border-slate-800 p-4 space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="font-semibold text-sm text-white flex items-center gap-1.5">
                <ShieldCheck className="w-4 h-4 text-emerald-400" />
                Field Configuration
              </h3>
              {!isCaptain && (
                <span className="text-[11px] text-amber-300">Captain Only</span>
              )}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-xs">
              <div className="sm:col-span-2">
                <label className="block text-slate-400 mb-1">Field Setup Name</label>
                <input
                  type="text"
                  disabled={!isCaptain}
                  value={draft.name}
                  onChange={(e) => setDraft((p) => ({ ...p, name: e.target.value }))}
                  className="w-full bg-slate-950 border border-slate-800 disabled:opacity-70 rounded-xl px-3 py-2 text-white"
                />
              </div>
              <div>
                <label className="block text-slate-400 mb-1">Match Phase</label>
                <select
                  disabled={!isCaptain}
                  value={draft.phase}
                  onChange={(e) => setDraft((p) => ({ ...p, phase: e.target.value }))}
                  className="w-full bg-slate-950 border border-slate-800 disabled:opacity-70 rounded-xl px-2.5 py-2 text-white"
                >
                  <option>Powerplay (1-6)</option>
                  <option>Middle Overs (7-15)</option>
                  <option>Death Overs (16-20)</option>
                  <option>Custom</option>
                </select>
              </div>
              <div>
                <label className="block text-slate-400 mb-1">Batter Orientation</label>
                <div className="grid grid-cols-2 gap-1 bg-slate-950 p-1 rounded-xl border border-slate-800">
                  {['RHB', 'LHB'].map((hand) => (
                    <button
                      key={hand}
                      type="button"
                      disabled={!isCaptain}
                      onClick={() =>
                        setDraft((p) => ({
                          ...p,
                          batter_hand: hand,
                          positions: p.positions.map((pos) =>
                            pos.fixed
                              ? pos
                              : { ...pos, label: detectFieldLabel(pos.x, pos.y, hand) }
                          ),
                        }))
                      }
                      className={`py-1.5 rounded-lg text-xs font-semibold cursor-pointer ${
                        draft.batter_hand === hand
                          ? 'bg-emerald-500 text-slate-950'
                          : 'text-slate-400'
                      }`}
                    >
                      {hand}
                    </button>
                  ))}
                </div>
              </div>
              <div>
                <label className="block text-slate-400 mb-1">Bowler Type</label>
                <select
                  disabled={!isCaptain}
                  value={draft.bowler_type}
                  onChange={(e) => setDraft((p) => ({ ...p, bowler_type: e.target.value }))}
                  className="w-full bg-slate-950 border border-slate-800 disabled:opacity-70 rounded-xl px-2.5 py-2 text-white"
                >
                  <option>Right-Arm Fast</option>
                  <option>Left-Arm Fast</option>
                  <option>Off-Spin</option>
                  <option>Leg-Spin</option>
                  <option>Left-Arm Orthodox</option>
                </select>
              </div>
              <div>
                <label className="block text-slate-400 mb-1">Pitch Condition</label>
                <select
                  disabled={!isCaptain}
                  value={draft.pitch_condition}
                  onChange={(e) => setDraft((p) => ({ ...p, pitch_condition: e.target.value }))}
                  className="w-full bg-slate-950 border border-slate-800 disabled:opacity-70 rounded-xl px-2.5 py-2 text-white"
                >
                  <option>Turf / Good Bounce</option>
                  <option>Green / Seam Movement</option>
                  <option>Dry / Spin Grip</option>
                  <option>Flat / Batting Paradise</option>
                </select>
              </div>
            </div>
          </div>

          {/* Selected Position & Squad Assignment */}
          {selectedPos && (
            <div className="rounded-2xl bg-slate-900 border border-slate-800 p-4 space-y-2.5">
              <div className="flex items-center justify-between">
                <h3 className="font-semibold text-sm text-white flex items-center gap-1.5">
                  <Users className="w-4 h-4 text-sky-400" />
                  Position: <span className="text-emerald-300">{selectedPos.label}</span>
                </h3>
                {isCaptain && !selectedPos.fixed && (
                  <button
                    type="button"
                    onClick={() =>
                      updateSelectedFielder({
                        label: detectFieldLabel(selectedPos.x, selectedPos.y, draft.batter_hand),
                      })
                    }
                    className="text-[11px] text-slate-400 hover:text-white flex items-center gap-1 cursor-pointer"
                  >
                    <RotateCcw className="w-3 h-3" /> Auto-Name
                  </button>
                )}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-xs">
                <div>
                  <label className="block text-slate-400 mb-1">Position Label</label>
                  <input
                    type="text"
                    disabled={!isCaptain || selectedPos.fixed}
                    value={selectedPos.label}
                    onChange={(e) => updateSelectedFielder({ label: e.target.value })}
                    className="w-full bg-slate-950 border border-slate-800 disabled:opacity-70 rounded-xl px-3 py-2 text-white"
                  />
                </div>
                <div>
                  <label className="block text-slate-400 mb-1">Assign Squad Player</label>
                  <select
                    disabled={!isCaptain}
                    value={selectedPos.player_id || ''}
                    onChange={(e) =>
                      updateSelectedFielder({ player_id: e.target.value || null })
                    }
                    className="w-full bg-slate-950 border border-slate-800 disabled:opacity-70 rounded-xl px-2.5 py-2 text-white"
                  >
                    <option value="">-- Unassigned --</option>
                    {members.map((m) => (
                      <option key={m.id} value={m.id}>
                        {m.name} ({m.player_role})
                      </option>
                    ))}
                  </select>
                </div>
              </div>
            </div>
          )}

          {/* Interactive 22-Yard Pitch Strip & Bowling Target */}
          <div className="rounded-2xl bg-slate-900 border border-slate-800 p-4 space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="font-semibold text-sm text-white flex items-center gap-1.5">
                <Target className="w-4 h-4 text-rose-400" />
                22-Yard Pitch &amp; Line/Length Plan
              </h3>
              <span className="text-[11px] text-slate-400">
                {isCaptain ? 'Tap pitch to set target' : draft.pitch_condition}
              </span>
            </div>

            <div
              ref={pitchRef}
              onClick={handlePitchClick}
              className={`relative h-44 rounded-xl bg-gradient-to-b ${pitchGradient} border border-amber-500/30 overflow-hidden select-none ${
                isCaptain ? 'cursor-crosshair' : ''
              }`}
            >
              {/* Length Zone Guides */}
              <div className="absolute inset-x-0 top-[22%] border-t border-dashed border-white/25 px-2 pt-0.5 text-[10px] text-white/70">
                Yorker / Full
              </div>
              <div className="absolute inset-x-0 top-[46%] border-t border-dashed border-white/25 px-2 pt-0.5 text-[10px] text-white/70">
                Good Length
              </div>
              <div className="absolute inset-x-0 top-[70%] border-t border-dashed border-white/25 px-2 pt-0.5 text-[10px] text-white/70">
                Back of Length / Short
              </div>

              {/* Stump Lines */}
              <div className="absolute inset-y-0 left-1/2 w-px bg-white/15" />
              <div className="absolute top-2 left-1/2 -translate-x-1/2 flex gap-1.5">
                <span className="w-1 h-3 bg-amber-300 rounded-full" />
                <span className="w-1 h-3 bg-amber-300 rounded-full" />
                <span className="w-1 h-3 bg-amber-300 rounded-full" />
              </div>

              {/* Target Bowling Spot */}
              <div
                className="absolute -translate-x-1/2 -translate-y-1/2 pointer-events-none"
                style={{
                  left: `${draft.pitch_target_x}%`,
                  top: `${draft.pitch_target_y}%`,
                }}
              >
                <div className="w-6 h-6 rounded-full border-2 border-rose-400 bg-rose-500/30 flex items-center justify-center animate-pulse">
                  <div className="w-2 h-2 rounded-full bg-rose-300" />
                </div>
              </div>
            </div>

            <div>
              <label className="block text-xs text-slate-400 mb-1">
                Captain&apos;s Pitch &amp; Bowling Instructions
              </label>
              <textarea
                rows={2}
                disabled={!isCaptain}
                value={draft.pitch_notes}
                onChange={(e) => setDraft((p) => ({ ...p, pitch_notes: e.target.value }))}
                placeholder="e.g. Bowl back of a length into the pitch; protect deep square leg."
                className="w-full bg-slate-950 border border-slate-800 disabled:opacity-70 rounded-xl px-3 py-2 text-xs text-white"
              />
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
