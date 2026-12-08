import React, { useState } from 'react';
import {
  Trophy,
  Plus,
  Award,
  Trash2,
  ChevronDown,
  ChevronUp,
  X,
  Pencil,
  AlertTriangle,
  Target,
  Link2,
  Sparkles,
  ExternalLink,
  FileText,
} from 'lucide-react';
import { apiRequest } from '../lib/api.js';
import { formatShortDate } from '../lib/format.js';
import { extractTextFromScorecardPdf } from '../lib/scorecardPdf.js';

export default function StatsHub({ user, members, stats, onRefresh }) {
  const [subTab, setSubTab] = useState('leaderboard'); // 'leaderboard' | 'matches'
  const [boardFilter, setBoardFilter] = useState('mvp'); // 'mvp' | 'batting' | 'bowling' | 'fielding' | 'prep'
  const [expandedMatchId, setExpandedMatchId] = useState(stats?.matches?.[0]?.id || null);
  const [showMatchModal, setShowMatchModal] = useState(false);
  const [editingMatchId, setEditingMatchId] = useState(null);
  const [showImportModal, setShowImportModal] = useState(false);
  const [chUrl, setChUrl] = useState('');
  const [chText, setChText] = useState('');
  const [chLoading, setChLoading] = useState(false);
  const [chWarning, setChWarning] = useState('');
  const [chPreview, setChPreview] = useState(null);
  const [pdfProgress, setPdfProgress] = useState(0);
  const [pdfBusy, setPdfBusy] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  // Match form state
  const [opponent, setOpponent] = useState('');
  const [ground, setGround] = useState('');
  const [matchDate, setMatchDate] = useState(new Date().toISOString().slice(0, 10));
  const [format, setFormat] = useState('T20');
  const [teamScore, setTeamScore] = useState('');
  const [opponentScore, setOpponentScore] = useState('');
  const [result, setResult] = useState('won');
  const [margin, setMargin] = useState('');
  const [potmUserId, setPotmUserId] = useState('');
  const [notes, setNotes] = useState('');
  const [playerRows, setPlayerRows] = useState([]);

  const isLead = ['captain', 'admin'].includes(user.role);
  const record = stats?.team_record || { played: 0, won: 0, lost: 0, tied: 0, win_pct: 0 };
  const prep = stats?.team_prep || {
    wides: 0,
    no_balls: 0,
    misfields: 0,
    catches_dropped: 0,
    stump_misses: 0,
    batting_chances: 0,
  };

  const sortedBoard = [...(stats?.leaderboard || [])].sort((a, b) => {
    if (boardFilter === 'batting') return b.runs - a.runs || b.strike_rate - a.strike_rate;
    if (boardFilter === 'bowling') return b.wickets - a.wickets || a.economy - b.economy;
    if (boardFilter === 'fielding') {
      return b.catches + b.run_outs + b.stumpings - (a.catches + a.run_outs + a.stumpings);
    }
    if (boardFilter === 'prep') {
      return (
        b.extras_conceded +
        b.fielding_errors +
        b.batting_chances -
        (a.extras_conceded + a.fielding_errors + a.batting_chances)
      );
    }
    return b.mvp_points - a.mvp_points || b.runs - a.runs;
  });

  function openLogMatchModal() {
    setError('');
    setEditingMatchId(null);
    setOpponent('');
    setGround('');
    setMatchDate(new Date().toISOString().slice(0, 10));
    setFormat('T20');
    setTeamScore('');
    setOpponentScore('');
    setResult('won');
    setMargin('');
    setPotmUserId('');
    setNotes('');
    setPlayerRows(
      members.map((m) => ({
        user_id: m.id,
        name: m.name,
        included: true,
        runs: '',
        balls_faced: '',
        fours: '',
        sixes: '',
        not_out: false,
        batting_chances: '',
        batting_chances_notes: '',
        overs_bowled: '',
        runs_conceded: '',
        wickets: '',
        wides: '',
        no_balls: '',
        catches: '',
        run_outs: '',
        stumpings: '',
        misfields: '',
        catches_dropped: '',
        stump_misses: '',
      }))
    );
    setShowMatchModal(true);
  }

  function openEditMatchModal(match) {
    setError('');
    setEditingMatchId(match.id);
    setOpponent(match.opponent || '');
    setGround(match.ground || '');
    setMatchDate(match.match_date || new Date().toISOString().slice(0, 10));
    setFormat(match.format || 'T20');
    setTeamScore(match.team_score || '');
    setOpponentScore(match.opponent_score || '');
    setResult(match.result || 'won');
    setMargin(match.margin || '');
    setPotmUserId(match.potm_user_id || '');
    setNotes(match.notes || '');

    const existingMap = new Map((match.player_stats || []).map((ps) => [ps.user_id, ps]));
    setPlayerRows(
      members.map((m) => {
        const ps = existingMap.get(m.id);
        return {
          user_id: m.id,
          name: m.name,
          included: Boolean(ps),
          runs: ps ? ps.runs || '' : '',
          balls_faced: ps ? ps.balls_faced || '' : '',
          fours: ps ? ps.fours || '' : '',
          sixes: ps ? ps.sixes || '' : '',
          not_out: ps ? Boolean(ps.not_out) : false,
          batting_chances: ps ? ps.batting_chances || '' : '',
          batting_chances_notes: ps ? ps.batting_chances_notes || '' : '',
          overs_bowled: ps && ps.balls_bowled > 0 ? ps.overs_display : '',
          runs_conceded: ps ? ps.runs_conceded || '' : '',
          wickets: ps ? ps.wickets || '' : '',
          wides: ps ? ps.wides || '' : '',
          no_balls: ps ? ps.no_balls || '' : '',
          catches: ps ? ps.catches || '' : '',
          run_outs: ps ? ps.run_outs || '' : '',
          stumpings: ps ? ps.stumpings || '' : '',
          misfields: ps ? ps.misfields || '' : '',
          catches_dropped: ps ? ps.catches_dropped || '' : '',
          stump_misses: ps ? ps.stump_misses || '' : '',
        };
      })
    );
    setShowMatchModal(true);
  }

  function updateRow(idx, field, value) {
    setPlayerRows((prev) =>
      prev.map((row, i) => (i === idx ? { ...row, [field]: value } : row))
    );
  }

  async function handleSaveMatch(e) {
    e.preventDefault();
    setError('');
    setBusy(true);
    try {
      const includedStats = playerRows
        .filter((r) => r.included)
        .map((r) => ({
          user_id: r.user_id,
          runs: Number(r.runs) || 0,
          balls_faced: Number(r.balls_faced) || 0,
          fours: Number(r.fours) || 0,
          sixes: Number(r.sixes) || 0,
          not_out: Boolean(r.not_out),
          batting_chances: Number(r.batting_chances) || 0,
          batting_chances_notes: r.batting_chances_notes || '',
          overs_bowled: r.overs_bowled || '0',
          runs_conceded: Number(r.runs_conceded) || 0,
          wickets: Number(r.wickets) || 0,
          wides: Number(r.wides) || 0,
          no_balls: Number(r.no_balls) || 0,
          catches: Number(r.catches) || 0,
          run_outs: Number(r.run_outs) || 0,
          stumpings: Number(r.stumpings) || 0,
          misfields: Number(r.misfields) || 0,
          catches_dropped: Number(r.catches_dropped) || 0,
          stump_misses: Number(r.stump_misses) || 0,
        }));

      const endpoint = editingMatchId
        ? `/api/stats/matches/${editingMatchId}`
        : '/api/stats/matches';
      const method = editingMatchId ? 'PATCH' : 'POST';

      await apiRequest(endpoint, {
        method,
        body: {
          opponent,
          ground,
          match_date: matchDate,
          format,
          team_score: teamScore,
          opponent_score: opponentScore,
          result,
          margin,
          potm_user_id: potmUserId || null,
          notes,
          player_stats: includedStats,
        },
      });

      setShowMatchModal(false);
      await onRefresh();
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  async function handleDeleteMatch(id) {
    try {
      await apiRequest(`/api/stats/matches/${id}`, { method: 'DELETE' });
      await onRefresh();
    } catch (err) {
      alert(err.message);
    }
  }

  function openImportModal() {
    setError('');
    setChWarning('');
    setChPreview(null);
    setShowImportModal(true);
  }

  async function handleExtractCricHeroes(e) {
    e.preventDefault();
    setError('');
    setChWarning('');
    setChLoading(true);
    try {
      const res = await apiRequest('/api/stats/parse-cricheroes', {
        method: 'POST',
        body: { url: chUrl, raw_text: chText },
      });
      setChWarning(res.warning || '');
      setChPreview(res);
    } catch (err) {
      setError(err.message);
    } finally {
      setChLoading(false);
    }
  }

  async function handleScorecardPdf(e) {
    const file = e.target.files?.[0];
    if (!file) return;
    setError('');
    setChWarning('');
    setPdfBusy(true);
    setPdfProgress(10);
    try {
      const pdfText = await extractTextFromScorecardPdf(file, (pct) => setPdfProgress(pct));
      if (!pdfText.trim()) {
        setError('This PDF does not contain readable scorecard text. Try copying & pasting the text below.');
        return;
      }
      setChText(pdfText);
      setChLoading(true);
      const res = await apiRequest('/api/stats/parse-cricheroes', {
        method: 'POST',
        body: { url: chUrl, raw_text: pdfText },
      });
      setChWarning(res.warning || '');
      setChPreview(res);
    } catch (err) {
      setError(err.message || 'Could not read PDF scorecard.');
    } finally {
      setPdfBusy(false);
      setChLoading(false);
      setPdfProgress(0);
      e.target.value = '';
    }
  }

  function updatePreviewMapping(idx, userId) {
    setChPreview((prev) => ({
      ...prev,
      extracted_players: prev.extracted_players.map((p, i) =>
        i === idx ? { ...p, matched_user_id: userId || null } : p
      ),
    }));
  }

  function updatePreviewMatchField(field, value) {
    setChPreview((prev) => ({
      ...prev,
      match: { ...(prev?.match || {}), [field]: value },
    }));
  }

  function buildMergedPreviewData() {
    const m = chPreview?.match || {};
    const matchedMap = new Map();
    for (const ep of chPreview?.extracted_players || []) {
      if (ep.matched_user_id) {
        const prev = matchedMap.get(ep.matched_user_id);
        if (!prev) {
          matchedMap.set(ep.matched_user_id, { ...ep });
        } else {
          matchedMap.set(ep.matched_user_id, {
            ...prev,
            runs: (Number(prev.runs) || 0) + (Number(ep.runs) || 0),
            balls_faced: (Number(prev.balls_faced) || 0) + (Number(ep.balls_faced) || 0),
            fours: (Number(prev.fours) || 0) + (Number(ep.fours) || 0),
            sixes: (Number(prev.sixes) || 0) + (Number(ep.sixes) || 0),
            not_out: Boolean(prev.not_out || ep.not_out),
            overs_bowled:
              ep.overs_bowled && ep.overs_bowled !== '0.0'
                ? ep.overs_bowled
                : prev.overs_bowled,
            runs_conceded: (Number(prev.runs_conceded) || 0) + (Number(ep.runs_conceded) || 0),
            wickets: (Number(prev.wickets) || 0) + (Number(ep.wickets) || 0),
            wides: (Number(prev.wides) || 0) + (Number(ep.wides) || 0),
            no_balls: (Number(prev.no_balls) || 0) + (Number(ep.no_balls) || 0),
            catches: (Number(prev.catches) || 0) + (Number(ep.catches) || 0),
            run_outs: (Number(prev.run_outs) || 0) + (Number(ep.run_outs) || 0),
            stumpings: (Number(prev.stumpings) || 0) + (Number(ep.stumpings) || 0),
          });
        }
      }
    }

    const unmatchedNotes = (chPreview?.extracted_players || [])
      .filter((ep) => !ep.matched_user_id)
      .map((ep) => `${ep.player_name}: ${ep.runs}(${ep.balls_faced}), ${ep.wickets}/${ep.runs_conceded}`)
      .join(' | ');

    const combinedNotes = [m.notes, unmatchedNotes ? `Other players: ${unmatchedNotes}` : '']
      .filter(Boolean)
      .join(' — ');

    const rows = members.map((mem) => {
      const ep = matchedMap.get(mem.id);
      return {
        user_id: mem.id,
        name: mem.name,
        included: Boolean(ep) || matchedMap.size === 0,
        runs: ep ? ep.runs || '' : '',
        balls_faced: ep ? ep.balls_faced || '' : '',
        fours: ep ? ep.fours || '' : '',
        sixes: ep ? ep.sixes || '' : '',
        not_out: ep ? Boolean(ep.not_out) : false,
        batting_chances: '',
        batting_chances_notes: '',
        overs_bowled: ep && ep.overs_bowled && ep.overs_bowled !== '0.0' ? ep.overs_bowled : '',
        runs_conceded: ep ? ep.runs_conceded || '' : '',
        wickets: ep ? ep.wickets || '' : '',
        wides: ep ? ep.wides || '' : '',
        no_balls: ep ? ep.no_balls || '' : '',
        catches: ep ? ep.catches || '' : '',
        run_outs: ep ? ep.run_outs || '' : '',
        stumpings: ep ? ep.stumpings || '' : '',
        misfields: '',
        catches_dropped: '',
        stump_misses: '',
      };
    });

    return { m, matchedMap, combinedNotes, rows };
  }

  function applyCricHeroesToMatchModal() {
    if (!chPreview) return;
    const { m, combinedNotes, rows } = buildMergedPreviewData();

    setEditingMatchId(null);
    setOpponent(m.opponent || '');
    setGround(m.ground || '');
    setMatchDate(m.match_date || new Date().toISOString().slice(0, 10));
    setFormat(m.format || 'T20');
    setTeamScore(m.team_score || '');
    setOpponentScore(m.opponent_score || '');
    setResult(m.result || 'won');
    setMargin(m.margin || '');
    setPotmUserId('');
    setNotes(combinedNotes);
    setPlayerRows(rows);

    setShowImportModal(false);
    setShowMatchModal(true);
  }

  async function handleSaveCricHeroesDirect() {
    if (!chPreview) return;
    setError('');
    const { m, matchedMap, combinedNotes, rows } = buildMergedPreviewData();
    const opp = String(m.opponent || '').trim();
    const grd = String(m.ground || '').trim() || 'Match Ground';
    if (!opp) {
      setError('Please enter Opponent name before saving.');
      return;
    }

    setBusy(true);
    try {
      const playerStatsPayload = rows
        .filter((r) => matchedMap.has(r.user_id))
        .map((r) => ({
          user_id: r.user_id,
          runs: Number(r.runs) || 0,
          balls_faced: Number(r.balls_faced) || 0,
          fours: Number(r.fours) || 0,
          sixes: Number(r.sixes) || 0,
          not_out: Boolean(r.not_out),
          overs_bowled: r.overs_bowled || '0.0',
          runs_conceded: Number(r.runs_conceded) || 0,
          wickets: Number(r.wickets) || 0,
          wides: Number(r.wides) || 0,
          no_balls: Number(r.no_balls) || 0,
          catches: Number(r.catches) || 0,
          run_outs: Number(r.run_outs) || 0,
          stumpings: Number(r.stumpings) || 0,
        }));

      await apiRequest('/api/stats/matches', {
        method: 'POST',
        body: {
          opponent: opp,
          ground: grd,
          match_date: m.match_date || new Date().toISOString().slice(0, 10),
          format: m.format || 'T20',
          team_score: m.team_score || '',
          opponent_score: m.opponent_score || '',
          result: m.result || 'won',
          margin: m.margin || '',
          notes: combinedNotes,
          player_stats: playerStatsPayload,
        },
      });
      setShowImportModal(false);
      setChPreview(null);
      setChText('');
      await onRefresh();
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h2 className="text-xl font-bold text-white flex items-center gap-2">
            <Trophy className="w-5 h-5 text-amber-400" />
            Cricket Stats, Discipline &amp; Scorecards
          </h2>
          <p className="text-xs sm:text-sm text-slate-400">
            Track runs, wickets, wides, no-balls, misfields, catch drops &amp; batsman lucky chances.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={openImportModal}
            className="inline-flex items-center justify-center gap-1.5 bg-slate-800 hover:bg-slate-700 border border-slate-700 text-sky-300 text-xs sm:text-sm font-semibold px-3.5 py-2.5 rounded-xl transition cursor-pointer"
          >
            <Link2 className="w-4 h-4" />
            Import CricHeroes
          </button>
          <button
            type="button"
            onClick={openLogMatchModal}
            className="inline-flex items-center justify-center gap-1.5 bg-emerald-500 hover:bg-emerald-400 text-slate-950 text-xs sm:text-sm font-semibold px-4 py-2.5 rounded-xl transition cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            Log Match &amp; Scorecard
          </button>
        </div>
      </div>

      {/* Team Record + Prep Summary */}
      <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-6 gap-3">
        <div className="rounded-2xl bg-slate-900 border border-slate-800 p-3.5">
          <div className="text-xs text-slate-400">Matches</div>
          <div className="text-xl sm:text-2xl font-bold text-white mt-0.5">
            {record.won}W - {record.lost}L
          </div>
          <div className="text-[11px] text-emerald-400">{record.win_pct}% win rate</div>
        </div>
        <div className="rounded-2xl bg-slate-900 border border-slate-800 p-3.5">
          <div className="text-xs text-slate-400">Wides Bowled</div>
          <div className="text-xl sm:text-2xl font-bold text-amber-300 mt-0.5">{prep.wides}</div>
          <div className="text-[11px] text-slate-400">Line discipline</div>
        </div>
        <div className="rounded-2xl bg-slate-900 border border-slate-800 p-3.5">
          <div className="text-xs text-slate-400">No-Balls</div>
          <div className="text-xl sm:text-2xl font-bold text-rose-400 mt-0.5">{prep.no_balls}</div>
          <div className="text-[11px] text-slate-400">Free-hit risk</div>
        </div>
        <div className="rounded-2xl bg-slate-900 border border-slate-800 p-3.5">
          <div className="text-xs text-slate-400">Misfields</div>
          <div className="text-xl sm:text-2xl font-bold text-orange-300 mt-0.5">
            {prep.misfields}
          </div>
          <div className="text-[11px] text-slate-400">Ground fielding</div>
        </div>
        <div className="rounded-2xl bg-slate-900 border border-slate-800 p-3.5">
          <div className="text-xs text-slate-400">Drops / St Miss</div>
          <div className="text-xl sm:text-2xl font-bold text-rose-300 mt-0.5">
            {prep.catches_dropped} / {prep.stump_misses}
          </div>
          <div className="text-[11px] text-slate-400">Missed chances</div>
        </div>
        <div className="rounded-2xl bg-slate-900 border border-slate-800 p-3.5">
          <div className="text-xs text-slate-400">Bat Chances</div>
          <div className="text-xl sm:text-2xl font-bold text-sky-300 mt-0.5">
            {prep.batting_chances}
          </div>
          <div className="text-[11px] text-slate-400">Lucky lives survived</div>
        </div>
      </div>

      {/* Main Switch */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex gap-1.5 bg-slate-900 p-1 rounded-xl border border-slate-800">
          {[
            { id: 'leaderboard', label: 'Career Leaderboards' },
            { id: 'matches', label: `Match Scorecards (${stats?.matches?.length || 0})` },
          ].map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => setSubTab(item.id)}
              className={`px-3.5 py-2 rounded-lg text-xs sm:text-sm font-medium transition cursor-pointer ${
                subTab === item.id
                  ? 'bg-emerald-500 text-slate-950 font-semibold'
                  : 'text-slate-400 hover:text-white'
              }`}
            >
              {item.label}
            </button>
          ))}
        </div>

        {subTab === 'leaderboard' && (
          <div className="flex gap-1.5 flex-wrap">
            {[
              { id: 'mvp', label: 'MVP' },
              { id: 'batting', label: 'Batting & Chances' },
              { id: 'bowling', label: 'Bowling & Extras' },
              { id: 'fielding', label: 'Fielding & Misfields' },
              { id: 'prep', label: 'Prep Focus' },
            ].map((f) => (
              <button
                key={f.id}
                type="button"
                onClick={() => setBoardFilter(f.id)}
                className={`px-3 py-1.5 rounded-lg text-xs font-medium border transition cursor-pointer ${
                  boardFilter === f.id
                    ? 'bg-amber-400/15 border-amber-400/40 text-amber-300'
                    : 'bg-slate-900 border-slate-800 text-slate-400 hover:text-white'
                }`}
              >
                {f.label}
              </button>
            ))}
          </div>
        )}
      </div>

      {subTab === 'leaderboard' && (
        <div className="rounded-2xl bg-slate-900 border border-slate-800 overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs sm:text-sm">
              <thead className="bg-slate-950/80 text-slate-400 border-b border-slate-800">
                <tr>
                  <th className="py-3 px-4">#</th>
                  <th className="py-3 px-4">Player</th>
                  <th className="py-3 px-3 text-right">Mat</th>

                  {boardFilter === 'mvp' && (
                    <>
                      <th className="py-3 px-3 text-right">Runs</th>
                      <th className="py-3 px-3 text-right">SR</th>
                      <th className="py-3 px-3 text-right">Wkts</th>
                      <th className="py-3 px-3 text-right">Econ</th>
                      <th className="py-3 px-3 text-right">Extras</th>
                      <th className="py-3 px-3 text-right">Errors</th>
                      <th className="py-3 px-3 text-right">Chances</th>
                    </>
                  )}

                  {boardFilter === 'batting' && (
                    <>
                      <th className="py-3 px-3 text-right">Inn</th>
                      <th className="py-3 px-3 text-right">Runs</th>
                      <th className="py-3 px-3 text-right">HS</th>
                      <th className="py-3 px-3 text-right">Avg</th>
                      <th className="py-3 px-3 text-right">SR</th>
                      <th className="py-3 px-3 text-right">4s/6s</th>
                      <th className="py-3 px-3 text-right text-amber-300">Chances</th>
                      <th className="py-3 px-3 text-right text-emerald-300">Clean Inn</th>
                    </>
                  )}

                  {boardFilter === 'bowling' && (
                    <>
                      <th className="py-3 px-3 text-right">Ov</th>
                      <th className="py-3 px-3 text-right">Wkts</th>
                      <th className="py-3 px-3 text-right">Econ</th>
                      <th className="py-3 px-3 text-right">Best</th>
                      <th className="py-3 px-3 text-right text-amber-300">Wides</th>
                      <th className="py-3 px-3 text-right text-rose-300">No-Balls</th>
                    </>
                  )}

                  {boardFilter === 'fielding' && (
                    <>
                      <th className="py-3 px-3 text-right">Catches</th>
                      <th className="py-3 px-3 text-right">RO</th>
                      <th className="py-3 px-3 text-right">St</th>
                      <th className="py-3 px-3 text-right text-orange-300">Misfields</th>
                      <th className="py-3 px-3 text-right text-rose-300">Drops</th>
                      <th className="py-3 px-3 text-right text-rose-300">St Miss</th>
                    </>
                  )}

                  {boardFilter === 'prep' && (
                    <>
                      <th className="py-3 px-3 text-right text-sky-300">Bat Chances</th>
                      <th className="py-3 px-3 text-right text-amber-300">Wides</th>
                      <th className="py-3 px-3 text-right text-rose-300">No-Balls</th>
                      <th className="py-3 px-3 text-right text-orange-300">Misfields</th>
                      <th className="py-3 px-3 text-right text-rose-300">Catch Drops</th>
                      <th className="py-3 px-3 text-right text-rose-300">Stump Miss</th>
                    </>
                  )}

                  <th className="py-3 px-4 text-right">MVP</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800/70">
                {sortedBoard.map((p, idx) => (
                  <tr key={p.user_id} className="hover:bg-slate-800/30">
                    <td className="py-3 px-4 text-slate-400 font-semibold">{idx + 1}</td>
                    <td className="py-3 px-4">
                      <div className="font-semibold text-white flex items-center gap-2">
                        <span
                          className="w-2.5 h-2.5 rounded-full shrink-0"
                          style={{ backgroundColor: p.avatar_color }}
                        />
                        <span>{p.name}</span>
                      </div>
                      <div className="text-[11px] text-slate-400">{p.player_role}</div>
                      {Array.isArray(p.badges) && p.badges.length > 0 && (
                        <div className="flex flex-wrap gap-1 mt-1">
                          {p.badges.slice(0, 3).map((b) => (
                            <span
                              key={b}
                              className="inline-flex items-center gap-0.5 text-[10px] font-semibold px-1.5 py-0.5 rounded bg-amber-400/10 text-amber-300 border border-amber-400/20"
                            >
                              <Sparkles className="w-2.5 h-2.5" />
                              {b}
                            </span>
                          ))}
                        </div>
                      )}
                    </td>
                    <td className="py-3 px-3 text-right text-slate-300">{p.matches}</td>

                    {boardFilter === 'mvp' && (
                      <>
                        <td className="py-3 px-3 text-right font-bold text-white">{p.runs}</td>
                        <td className="py-3 px-3 text-right text-emerald-400">{p.strike_rate}</td>
                        <td className="py-3 px-3 text-right font-bold text-violet-300">
                          {p.wickets}
                        </td>
                        <td className="py-3 px-3 text-right text-slate-300">{p.economy}</td>
                        <td className="py-3 px-3 text-right text-amber-300">
                          {p.extras_conceded}
                        </td>
                        <td className="py-3 px-3 text-right text-rose-300">
                          {p.fielding_errors}
                        </td>
                        <td className="py-3 px-3 text-right text-sky-300">
                          {p.batting_chances}
                        </td>
                      </>
                    )}

                    {boardFilter === 'batting' && (
                      <>
                        <td className="py-3 px-3 text-right text-slate-300">{p.innings}</td>
                        <td className="py-3 px-3 text-right font-bold text-white">{p.runs}</td>
                        <td className="py-3 px-3 text-right text-slate-300">
                          {p.high_score}
                          {p.high_score_not_out ? '*' : ''}
                        </td>
                        <td className="py-3 px-3 text-right text-slate-300">{p.batting_avg}</td>
                        <td className="py-3 px-3 text-right text-emerald-400">{p.strike_rate}</td>
                        <td className="py-3 px-3 text-right text-slate-400">
                          {p.fours}/{p.sixes}
                        </td>
                        <td className="py-3 px-3 text-right font-semibold text-amber-300">
                          {p.batting_chances}
                        </td>
                        <td className="py-3 px-3 text-right font-semibold text-emerald-300">
                          {p.clean_innings}
                        </td>
                      </>
                    )}

                    {boardFilter === 'bowling' && (
                      <>
                        <td className="py-3 px-3 text-right text-slate-300">{p.overs_bowled}</td>
                        <td className="py-3 px-3 text-right font-bold text-violet-300">
                          {p.wickets}
                        </td>
                        <td className="py-3 px-3 text-right text-slate-300">{p.economy}</td>
                        <td className="py-3 px-3 text-right text-slate-400">{p.best_bowling}</td>
                        <td className="py-3 px-3 text-right font-semibold text-amber-300">
                          {p.wides}
                        </td>
                        <td className="py-3 px-3 text-right font-semibold text-rose-300">
                          {p.no_balls}
                        </td>
                      </>
                    )}

                    {boardFilter === 'fielding' && (
                      <>
                        <td className="py-3 px-3 text-right font-semibold text-white">
                          {p.catches}
                        </td>
                        <td className="py-3 px-3 text-right text-slate-300">{p.run_outs}</td>
                        <td className="py-3 px-3 text-right text-slate-300">{p.stumpings}</td>
                        <td className="py-3 px-3 text-right font-semibold text-orange-300">
                          {p.misfields}
                        </td>
                        <td className="py-3 px-3 text-right font-semibold text-rose-300">
                          {p.catches_dropped}
                        </td>
                        <td className="py-3 px-3 text-right font-semibold text-rose-300">
                          {p.stump_misses}
                        </td>
                      </>
                    )}

                    {boardFilter === 'prep' && (
                      <>
                        <td className="py-3 px-3 text-right font-semibold text-sky-300">
                          {p.batting_chances}
                        </td>
                        <td className="py-3 px-3 text-right font-semibold text-amber-300">
                          {p.wides}
                        </td>
                        <td className="py-3 px-3 text-right font-semibold text-rose-300">
                          {p.no_balls}
                        </td>
                        <td className="py-3 px-3 text-right font-semibold text-orange-300">
                          {p.misfields}
                        </td>
                        <td className="py-3 px-3 text-right font-semibold text-rose-300">
                          {p.catches_dropped}
                        </td>
                        <td className="py-3 px-3 text-right font-semibold text-rose-300">
                          {p.stump_misses}
                        </td>
                      </>
                    )}

                    <td className="py-3 px-4 text-right font-bold text-amber-300">
                      {p.mvp_points}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {subTab === 'matches' && (
        <div className="space-y-3">
          {(stats?.matches || []).map((m) => {
            const isOpen = expandedMatchId === m.id;
            const canDelete = isLead || m.created_by === user.id;
            return (
              <div key={m.id} className="rounded-2xl bg-slate-900 border border-slate-800 p-4">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                  <button
                    type="button"
                    onClick={() => setExpandedMatchId(isOpen ? null : m.id)}
                    className="text-left flex-1 cursor-pointer"
                  >
                    <div className="flex flex-wrap items-center gap-2">
                      <span
                        className={`text-[11px] font-bold uppercase px-2 py-0.5 rounded-full ${
                          m.result === 'won'
                            ? 'bg-emerald-500/15 text-emerald-300 border border-emerald-500/30'
                            : m.result === 'lost'
                            ? 'bg-rose-500/15 text-rose-300 border border-rose-500/30'
                            : 'bg-slate-800 text-slate-300'
                        }`}
                      >
                        {m.margin || m.result}
                      </span>
                      <span className="text-xs text-slate-400">
                        {m.format} &middot; {formatShortDate(m.match_date)} &middot; {m.ground}
                      </span>
                    </div>
                    <h4 className="text-base font-bold text-white mt-1.5">{m.title}</h4>
                    <div className="text-xs sm:text-sm text-slate-300 mt-0.5">
                      Us: <strong className="text-white">{m.team_score || '-'}</strong> &nbsp;|&nbsp;
                      Opponent: <strong className="text-white">{m.opponent_score || '-'}</strong>
                    </div>
                  </button>

                  <div className="flex items-center gap-1.5 self-end sm:self-center">
                    {m.potm_name && (
                      <span className="inline-flex items-center gap-1 text-xs bg-amber-400/10 text-amber-300 border border-amber-400/25 px-2.5 py-1 rounded-lg">
                        <Award className="w-3.5 h-3.5" /> POTM: {m.potm_name}
                      </span>
                    )}
                    <button
                      type="button"
                      onClick={() => openEditMatchModal(m)}
                      className="p-2 text-slate-400 hover:text-emerald-400 cursor-pointer"
                      title="Edit match scorecard"
                    >
                      <Pencil className="w-4 h-4" />
                    </button>
                    {canDelete && (
                      <button
                        type="button"
                        onClick={() => handleDeleteMatch(m.id)}
                        className="p-2 text-slate-500 hover:text-rose-400 cursor-pointer"
                        title="Delete match"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => setExpandedMatchId(isOpen ? null : m.id)}
                      className="p-2 text-slate-400 hover:text-white cursor-pointer"
                    >
                      {isOpen ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
                    </button>
                  </div>
                </div>

                {isOpen && (
                  <div className="mt-4 pt-3 border-t border-slate-800 space-y-3">
                    {m.notes && <p className="text-xs text-slate-300">{m.notes}</p>}
                    <div className="overflow-x-auto">
                      <table className="w-full text-left text-xs">
                        <thead className="text-slate-400 border-b border-slate-800">
                          <tr>
                            <th className="py-2 pr-3">Player</th>
                            <th className="py-2 px-2 text-right">Batting</th>
                            <th className="py-2 px-2 text-right">Chances</th>
                            <th className="py-2 px-2 text-right">Bowling (Extras)</th>
                            <th className="py-2 pl-2 text-right">Fielding &amp; Mistakes</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-800/60">
                          {m.player_stats.map((ps) => {
                            const errParts = [];
                            if (ps.misfields > 0) errParts.push(`${ps.misfields} misfield`);
                            if (ps.catches_dropped > 0) errParts.push(`${ps.catches_dropped} drop`);
                            if (ps.stump_misses > 0) errParts.push(`${ps.stump_misses} st-miss`);

                            const extraParts = [];
                            if (ps.wides > 0) extraParts.push(`${ps.wides}wd`);
                            if (ps.no_balls > 0) extraParts.push(`${ps.no_balls}nb`);

                            return (
                              <tr key={ps.id}>
                                <td className="py-2.5 pr-3">
                                  <div className="font-medium text-white">{ps.player_name}</div>
                                  {ps.batting_chances_notes && (
                                    <div className="text-[11px] text-amber-300/90 mt-0.5">
                                      Lucky note: {ps.batting_chances_notes}
                                    </div>
                                  )}
                                </td>
                                <td className="py-2.5 px-2 text-right text-slate-200 whitespace-nowrap">
                                  {ps.balls_faced > 0 || ps.runs > 0
                                    ? `${ps.runs}${ps.not_out ? '*' : ''} (${ps.balls_faced}) · ${ps.fours}×4 ${ps.sixes}×6`
                                    : '-'}
                                </td>
                                <td className="py-2.5 px-2 text-right whitespace-nowrap">
                                  {ps.batting_chances > 0 ? (
                                    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-amber-400/15 text-amber-300 font-semibold">
                                      {ps.batting_chances} lucky
                                    </span>
                                  ) : ps.balls_faced > 0 || ps.runs > 0 ? (
                                    <span className="text-emerald-400">Clean</span>
                                  ) : (
                                    '-'
                                  )}
                                </td>
                                <td className="py-2.5 px-2 text-right text-violet-300 whitespace-nowrap">
                                  {ps.balls_bowled > 0 ? (
                                    <div>
                                      <span>
                                        {ps.overs_display}-{ps.maidens}-{ps.runs_conceded}-{ps.wickets}
                                      </span>
                                      {extraParts.length > 0 && (
                                        <span className="ml-1.5 text-[11px] text-amber-300">
                                          ({extraParts.join(' ')})
                                        </span>
                                      )}
                                    </div>
                                  ) : (
                                    '-'
                                  )}
                                </td>
                                <td className="py-2.5 pl-2 text-right whitespace-nowrap">
                                  <div className="text-slate-300">
                                    {ps.catches + ps.run_outs + ps.stumpings > 0
                                      ? `${ps.catches}c ${ps.stumpings}st ${ps.run_outs}ro`
                                      : '-'}
                                  </div>
                                  {errParts.length > 0 && (
                                    <div className="text-[11px] text-rose-300">
                                      {errParts.join(' · ')}
                                    </div>
                                  )}
                                </td>
                              </tr>
                            );
                          })}
                        </tbody>
                      </table>
                    </div>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}

      {/* Log / Edit Match Modal */}
      {showMatchModal && (
        <div className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-end sm:items-center justify-center p-0 sm:p-4">
          <div className="bg-slate-900 border border-slate-700 w-full sm:max-w-4xl rounded-t-2xl sm:rounded-2xl max-h-[92dvh] overflow-y-auto p-5">
            <div className="flex items-center justify-between mb-4">
              <h3 className="text-lg font-bold text-white">
                {editingMatchId ? 'Edit Match & Scorecard' : 'Log Match & Detailed Prep Scorecard'}
              </h3>
              <button
                type="button"
                onClick={() => setShowMatchModal(false)}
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

            <form onSubmit={handleSaveMatch} className="space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block text-xs text-slate-300 mb-1">Opponent</label>
                  <input
                    type="text"
                    required
                    value={opponent}
                    onChange={(e) => setOpponent(e.target.value)}
                    placeholder="e.g. Whitefield Warriors"
                    className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3 py-2 text-sm text-white"
                  />
                </div>
                <div>
                  <label className="block text-xs text-slate-300 mb-1">Ground</label>
                  <input
                    type="text"
                    required
                    value={ground}
                    onChange={(e) => setGround(e.target.value)}
                    placeholder="e.g. HSR Turf Arena"
                    className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3 py-2 text-sm text-white"
                  />
                </div>
                <div>
                  <label className="block text-xs text-slate-300 mb-1">Match Date</label>
                  <input
                    type="date"
                    value={matchDate}
                    onChange={(e) => setMatchDate(e.target.value)}
                    className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3 py-2 text-sm text-white"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                <div>
                  <label className="block text-xs text-slate-300 mb-1">Format</label>
                  <select
                    value={format}
                    onChange={(e) => setFormat(e.target.value)}
                    className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3 py-2 text-sm text-white"
                  >
                    <option>T20</option>
                    <option>T10</option>
                    <option>ODI</option>
                    <option>Box Cricket</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs text-slate-300 mb-1">Our Score</label>
                  <input
                    type="text"
                    value={teamScore}
                    onChange={(e) => setTeamScore(e.target.value)}
                    placeholder="172/6 (20.0 ov)"
                    className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3 py-2 text-sm text-white"
                  />
                </div>
                <div>
                  <label className="block text-xs text-slate-300 mb-1">Opponent Score</label>
                  <input
                    type="text"
                    value={opponentScore}
                    onChange={(e) => setOpponentScore(e.target.value)}
                    placeholder="160/9 (20.0 ov)"
                    className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3 py-2 text-sm text-white"
                  />
                </div>
                <div>
                  <label className="block text-xs text-slate-300 mb-1">Result</label>
                  <select
                    value={result}
                    onChange={(e) => setResult(e.target.value)}
                    className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3 py-2 text-sm text-white"
                  >
                    <option value="won">Won</option>
                    <option value="lost">Lost</option>
                    <option value="tied">Tied</option>
                    <option value="no_result">No Result</option>
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs text-slate-300 mb-1">Result Summary</label>
                  <input
                    type="text"
                    value={margin}
                    onChange={(e) => setMargin(e.target.value)}
                    placeholder="e.g. Won by 12 runs"
                    className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3 py-2 text-sm text-white"
                  />
                </div>
                <div>
                  <label className="block text-xs text-slate-300 mb-1">Player of the Match</label>
                  <select
                    value={potmUserId}
                    onChange={(e) => setPotmUserId(e.target.value)}
                    className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3 py-2 text-sm text-white"
                  >
                    <option value="">-- Select POTM --</option>
                    {members.map((m) => (
                      <option key={m.id} value={m.id}>
                        {m.name}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              {/* Player Scorecard Cards */}
              <div className="space-y-2.5">
                <div className="flex items-center justify-between text-xs font-semibold text-slate-300">
                  <span className="flex items-center gap-1.5">
                    <Target className="w-3.5 h-3.5 text-emerald-400" />
                    Player Stats, Extras, Misfields &amp; Batsman Lucky Chances
                  </span>
                  <span className="text-[11px] text-slate-400">Overs format e.g. 3.4</span>
                </div>

                <div className="space-y-2.5 max-h-[42vh] overflow-y-auto pr-1">
                  {playerRows.map((row, idx) => (
                    <div
                      key={row.user_id}
                      className={`rounded-xl border p-3 space-y-2.5 ${
                        row.included
                          ? 'bg-slate-950/80 border-slate-800'
                          : 'bg-slate-950/30 border-slate-900 opacity-50'
                      }`}
                    >
                      <div className="flex items-center justify-between">
                        <label className="flex items-center gap-2 text-sm font-semibold text-white cursor-pointer">
                          <input
                            type="checkbox"
                            checked={row.included}
                            onChange={(e) => updateRow(idx, 'included', e.target.checked)}
                            className="accent-emerald-500"
                          />
                          {row.name}
                        </label>
                        <label className="flex items-center gap-1.5 text-xs text-slate-300 cursor-pointer">
                          <input
                            type="checkbox"
                            checked={row.not_out}
                            onChange={(e) => updateRow(idx, 'not_out', e.target.checked)}
                            className="accent-emerald-500"
                          />
                          Not Out
                        </label>
                      </div>

                      {row.included && (
                        <div className="space-y-2">
                          {/* Batting + Chances */}
                          <div className="grid grid-cols-3 sm:grid-cols-6 gap-2 text-[11px]">
                            <div>
                              <span className="text-slate-400 block mb-0.5">Runs</span>
                              <input
                                type="number"
                                min="0"
                                value={row.runs}
                                onChange={(e) => updateRow(idx, 'runs', e.target.value)}
                                className="w-full bg-slate-900 border border-slate-800 rounded px-2 py-1 text-white"
                              />
                            </div>
                            <div>
                              <span className="text-slate-400 block mb-0.5">Balls</span>
                              <input
                                type="number"
                                min="0"
                                value={row.balls_faced}
                                onChange={(e) => updateRow(idx, 'balls_faced', e.target.value)}
                                className="w-full bg-slate-900 border border-slate-800 rounded px-2 py-1 text-white"
                              />
                            </div>
                            <div>
                              <span className="text-slate-400 block mb-0.5">4s</span>
                              <input
                                type="number"
                                min="0"
                                value={row.fours}
                                onChange={(e) => updateRow(idx, 'fours', e.target.value)}
                                className="w-full bg-slate-900 border border-slate-800 rounded px-2 py-1 text-white"
                              />
                            </div>
                            <div>
                              <span className="text-slate-400 block mb-0.5">6s</span>
                              <input
                                type="number"
                                min="0"
                                value={row.sixes}
                                onChange={(e) => updateRow(idx, 'sixes', e.target.value)}
                                className="w-full bg-slate-900 border border-slate-800 rounded px-2 py-1 text-white"
                              />
                            </div>
                            <div>
                              <span className="text-amber-300 block mb-0.5">Bat Chances</span>
                              <input
                                type="number"
                                min="0"
                                placeholder="0"
                                value={row.batting_chances}
                                onChange={(e) => updateRow(idx, 'batting_chances', e.target.value)}
                                className="w-full bg-slate-900 border border-amber-500/30 rounded px-2 py-1 text-amber-200"
                              />
                            </div>
                            <div>
                              <span className="text-slate-400 block mb-0.5">Overs</span>
                              <input
                                type="text"
                                placeholder="0.0"
                                value={row.overs_bowled}
                                onChange={(e) => updateRow(idx, 'overs_bowled', e.target.value)}
                                className="w-full bg-slate-900 border border-slate-800 rounded px-2 py-1 text-white"
                              />
                            </div>
                          </div>

                          {/* Bowling Extras + Fielding Errors */}
                          <div className="grid grid-cols-3 sm:grid-cols-6 gap-2 text-[11px]">
                            <div>
                              <span className="text-slate-400 block mb-0.5">Runs Conc.</span>
                              <input
                                type="number"
                                min="0"
                                value={row.runs_conceded}
                                onChange={(e) => updateRow(idx, 'runs_conceded', e.target.value)}
                                className="w-full bg-slate-900 border border-slate-800 rounded px-2 py-1 text-white"
                              />
                            </div>
                            <div>
                              <span className="text-slate-400 block mb-0.5">Wickets</span>
                              <input
                                type="number"
                                min="0"
                                value={row.wickets}
                                onChange={(e) => updateRow(idx, 'wickets', e.target.value)}
                                className="w-full bg-slate-900 border border-slate-800 rounded px-2 py-1 text-white"
                              />
                            </div>
                            <div>
                              <span className="text-amber-300 block mb-0.5">Wides</span>
                              <input
                                type="number"
                                min="0"
                                value={row.wides}
                                onChange={(e) => updateRow(idx, 'wides', e.target.value)}
                                className="w-full bg-slate-900 border border-amber-500/30 rounded px-2 py-1 text-amber-200"
                              />
                            </div>
                            <div>
                              <span className="text-rose-300 block mb-0.5">No-Balls</span>
                              <input
                                type="number"
                                min="0"
                                value={row.no_balls}
                                onChange={(e) => updateRow(idx, 'no_balls', e.target.value)}
                                className="w-full bg-slate-900 border border-rose-500/30 rounded px-2 py-1 text-rose-200"
                              />
                            </div>
                            <div>
                              <span className="text-slate-400 block mb-0.5">Catches</span>
                              <input
                                type="number"
                                min="0"
                                value={row.catches}
                                onChange={(e) => updateRow(idx, 'catches', e.target.value)}
                                className="w-full bg-slate-900 border border-slate-800 rounded px-2 py-1 text-white"
                              />
                            </div>
                            <div>
                              <span className="text-orange-300 block mb-0.5">Misfields</span>
                              <input
                                type="number"
                                min="0"
                                value={row.misfields}
                                onChange={(e) => updateRow(idx, 'misfields', e.target.value)}
                                className="w-full bg-slate-900 border border-orange-500/30 rounded px-2 py-1 text-orange-200"
                              />
                            </div>
                          </div>

                          <div className="grid grid-cols-2 sm:grid-cols-6 gap-2 text-[11px]">
                            <div>
                              <span className="text-slate-400 block mb-0.5">Run Outs</span>
                              <input
                                type="number"
                                min="0"
                                value={row.run_outs}
                                onChange={(e) => updateRow(idx, 'run_outs', e.target.value)}
                                className="w-full bg-slate-900 border border-slate-800 rounded px-2 py-1 text-white"
                              />
                            </div>
                            <div>
                              <span className="text-slate-400 block mb-0.5">Stumpings</span>
                              <input
                                type="number"
                                min="0"
                                value={row.stumpings}
                                onChange={(e) => updateRow(idx, 'stumpings', e.target.value)}
                                className="w-full bg-slate-900 border border-slate-800 rounded px-2 py-1 text-white"
                              />
                            </div>
                            <div>
                              <span className="text-rose-300 block mb-0.5">Catch Drops</span>
                              <input
                                type="number"
                                min="0"
                                value={row.catches_dropped}
                                onChange={(e) => updateRow(idx, 'catches_dropped', e.target.value)}
                                className="w-full bg-slate-900 border border-rose-500/30 rounded px-2 py-1 text-rose-200"
                              />
                            </div>
                            <div>
                              <span className="text-rose-300 block mb-0.5">Stump Misses</span>
                              <input
                                type="number"
                                min="0"
                                value={row.stump_misses}
                                onChange={(e) => updateRow(idx, 'stump_misses', e.target.value)}
                                className="w-full bg-slate-900 border border-rose-500/30 rounded px-2 py-1 text-rose-200"
                              />
                            </div>
                            <div className="col-span-2">
                              <span className="text-amber-300 block mb-0.5">
                                Bat Chance Notes (drops / stump misses)
                              </span>
                              <input
                                type="text"
                                placeholder="e.g. Dropped at slip on 14, stumping missed on 39"
                                value={row.batting_chances_notes}
                                onChange={(e) =>
                                  updateRow(idx, 'batting_chances_notes', e.target.value)
                                }
                                className="w-full bg-slate-900 border border-slate-800 rounded px-2 py-1 text-white"
                              />
                            </div>
                          </div>
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              </div>

              <div>
                <label className="block text-xs text-slate-300 mb-1">Match Summary Notes</label>
                <input
                  type="text"
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  placeholder="Key moments, areas to work on in nets..."
                  className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3 py-2 text-sm text-white"
                />
              </div>

              <button
                type="submit"
                disabled={busy}
                className="w-full bg-emerald-500 hover:bg-emerald-400 disabled:opacity-60 text-slate-950 font-semibold py-2.5 rounded-xl transition cursor-pointer"
              >
                {busy
                  ? 'Saving Scorecard...'
                  : editingMatchId
                  ? 'Update Match Scorecard'
                  : 'Save Match & Update Career Stats'}
              </button>
            </form>
          </div>
        </div>
      )}

      {/* Import from CricHeroes Modal */}
      {showImportModal && (
        <div className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-end sm:items-center justify-center p-0 sm:p-4">
          <div className="bg-slate-900 border border-slate-700 w-full sm:max-w-2xl rounded-t-2xl sm:rounded-2xl max-h-[90dvh] overflow-y-auto p-5 space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="text-lg font-bold text-white flex items-center gap-2">
                <Link2 className="w-5 h-5 text-sky-400" />
                Import Scorecard from CricHeroes
              </h3>
              <button
                type="button"
                onClick={() => setShowImportModal(false)}
                className="p-1.5 text-slate-400 hover:text-white cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {error && (
              <div className="rounded-xl bg-rose-500/10 border border-rose-500/30 p-3 text-xs text-rose-300">
                {error}
              </div>
            )}
            {chWarning && (
              <div className="rounded-xl bg-amber-500/10 border border-amber-500/30 p-3 text-xs text-amber-200 space-y-2">
                <div>{chWarning}</div>
                {(chPreview?.resolved_url || chUrl.trim()) && (
                  <a
                    href={chPreview?.resolved_url || chUrl.trim()}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1.5 bg-amber-500/20 hover:bg-amber-500/30 border border-amber-400/40 text-amber-100 font-semibold px-3 py-1.5 rounded-lg"
                  >
                    Open Match in CricHeroes to Copy Scorecard
                    <ExternalLink className="w-3.5 h-3.5" />
                  </a>
                )}
              </div>
            )}

            {!chPreview ? (
              <form onSubmit={handleExtractCricHeroes} className="space-y-3">
                <div className="rounded-xl bg-slate-950 border border-dashed border-sky-500/40 p-3 space-y-2">
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                    <div>
                      <div className="text-xs font-semibold text-sky-300 flex items-center gap-1.5">
                        <FileText className="w-4 h-4" />
                        Upload CricHeroes Scorecard PDF (Recommended!)
                      </div>
                      <p className="text-[11px] text-slate-400 mt-0.5">
                        Download the scorecard PDF from CricHeroes &amp; upload it here — extracts exact stats &amp; matches squad names.
                      </p>
                    </div>
                    <label className="shrink-0 inline-flex items-center justify-center gap-1.5 bg-sky-500/20 hover:bg-sky-500/30 border border-sky-400/40 text-sky-200 text-xs font-semibold px-3 py-2 rounded-xl cursor-pointer">
                      <FileText className="w-3.5 h-3.5" />
                      {pdfBusy ? `Reading PDF ${pdfProgress}%` : 'Choose PDF'}
                      <input
                        type="file"
                        accept=".pdf,application/pdf"
                        disabled={pdfBusy}
                        onChange={handleScorecardPdf}
                        className="hidden"
                      />
                    </label>
                  </div>
                  {pdfBusy && (
                    <div className="w-full h-1.5 rounded-full bg-slate-800 overflow-hidden">
                      <div
                        className="h-full bg-sky-400 transition-all duration-200"
                        style={{ width: `${pdfProgress}%` }}
                      />
                    </div>
                  )}
                </div>

                <div>
                  <label className="block text-xs text-slate-300 mb-1">
                    CricHeroes Match / Scorecard Link (or shared WhatsApp message)
                  </label>
                  <input
                    type="text"
                    value={chUrl}
                    onChange={(e) => setChUrl(e.target.value)}
                    placeholder="https://chshare.link/... or https://cricheroes.in/scorecard/..."
                    className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3 py-2.5 text-sm text-white placeholder:text-slate-600 focus:outline-none focus:border-sky-500"
                  />
                </div>

                <div>
                  <label className="block text-xs text-slate-300 mb-1">
                    Or Paste Scorecard Text (Recommended if CricHeroes hides player tables behind login)
                  </label>
                  <textarea
                    rows={4}
                    value={chText}
                    onChange={(e) => setChText(e.target.value)}
                    placeholder={
                      'Paste copied batting & bowling scorecard from CricHeroes app/web, e.g.:\nGopi guduru  c Ravi b Kiran  45  28  5  2  160.71\nRohit Nair* 71 (46) 8 3\nVikram Rao 4.0 0 30 3'
                    }
                    className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3 py-2 text-xs text-white placeholder:text-slate-600 focus:outline-none focus:border-sky-500"
                  />
                </div>

                <button
                  type="submit"
                  disabled={chLoading || (!chUrl.trim() && !chText.trim())}
                  className="w-full bg-sky-500 hover:bg-sky-400 disabled:opacity-50 text-slate-950 font-semibold py-2.5 rounded-xl text-sm cursor-pointer"
                >
                  {chLoading ? 'Extracting Scorecard...' : 'Next: Extract Match & Players'}
                </button>
              </form>
            ) : (
              <div className="space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-semibold text-emerald-300">
                    Step 2 of 2: Verify Extracted Match &amp; Squad Mapping
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      setChPreview(null);
                      setError('');
                    }}
                    className="text-xs text-sky-400 hover:text-sky-300 cursor-pointer"
                  >
                    &larr; Back / Upload Another
                  </button>
                </div>

                <div className="rounded-xl bg-slate-950 border border-slate-800 p-3 text-xs space-y-2">
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    <div>
                      <label className="block text-[10px] text-slate-400 mb-0.5">Opponent</label>
                      <input
                        type="text"
                        value={chPreview.match?.opponent || ''}
                        onChange={(e) => updatePreviewMatchField('opponent', e.target.value)}
                        placeholder="Opponent Team"
                        className="w-full bg-slate-900 border border-slate-800 rounded-lg px-2.5 py-1.5 text-xs text-white"
                      />
                    </div>
                    <div>
                      <label className="block text-[10px] text-slate-400 mb-0.5">Ground</label>
                      <input
                        type="text"
                        value={chPreview.match?.ground || ''}
                        onChange={(e) => updatePreviewMatchField('ground', e.target.value)}
                        placeholder="Ground Name"
                        className="w-full bg-slate-900 border border-slate-800 rounded-lg px-2.5 py-1.5 text-xs text-white"
                      />
                    </div>
                  </div>
                  <div className="flex flex-wrap items-center justify-between gap-2 text-slate-400 pt-1">
                    <span>
                      Scores: <strong className="text-white">{chPreview.match?.team_score || '-'}</strong> vs{' '}
                      <strong className="text-white">{chPreview.match?.opponent_score || '-'}</strong>
                    </span>
                    <span className="uppercase font-semibold text-emerald-300">
                      {chPreview.match?.result || 'won'}
                      {chPreview.match?.margin ? ` · ${chPreview.match.margin}` : ''}
                    </span>
                  </div>
                </div>

                {chPreview.extracted_players?.length > 0 ? (
                  <div className="space-y-2 max-h-60 overflow-y-auto pr-1">
                    <div className="text-xs font-semibold text-slate-300">
                      Extracted Players ({chPreview.extracted_players.length}) — Matched to Squad:
                    </div>
                    {chPreview.extracted_players.map((ep, idx) => (
                      <div
                        key={ep.player_name + idx}
                        className={`flex flex-col sm:flex-row sm:items-center justify-between gap-2 bg-slate-950 border rounded-xl p-2.5 text-xs ${
                          ep.matched_user_id ? 'border-emerald-500/35' : 'border-slate-800'
                        }`}
                      >
                        <div>
                          <div className="font-semibold text-white">{ep.player_name}</div>
                          <div className="text-[11px] text-slate-400">
                            Bat: {ep.runs}
                            {ep.not_out ? '*' : ''} ({ep.balls_faced}), {ep.fours}x4, {ep.sixes}x6 &middot; Bowl:{' '}
                            {ep.overs_bowled} ov, {ep.wickets}/{ep.runs_conceded}
                            {ep.wides || ep.no_balls ? ` (wd ${ep.wides || 0}, nb ${ep.no_balls || 0})` : ''}
                          </div>
                        </div>
                        <select
                          value={ep.matched_user_id || ''}
                          onChange={(e) => updatePreviewMapping(idx, e.target.value)}
                          className={`bg-slate-900 border rounded-lg px-2.5 py-1.5 text-xs ${
                            ep.matched_user_id
                              ? 'border-emerald-500/40 text-emerald-300'
                              : 'border-slate-700 text-slate-400'
                          }`}
                        >
                          <option value="">-- Skip / Notes Only --</option>
                          {members.map((m) => (
                            <option key={m.id} value={m.id}>
                              {m.name}
                            </option>
                          ))}
                        </select>
                      </div>
                    ))}
                  </div>
                ) : (
                  <p className="text-xs text-slate-400">
                    No player rows detected—tap Back to paste scorecard text, or continue to the Scorecard Editor to enter manually.
                  </p>
                )}

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 pt-1">
                  <button
                    type="button"
                    onClick={applyCricHeroesToMatchModal}
                    className="w-full bg-slate-800 hover:bg-slate-700 border border-slate-700 text-white font-semibold py-2.5 rounded-xl text-xs sm:text-sm cursor-pointer"
                  >
                    Next: Edit Full Scorecard
                  </button>
                  <button
                    type="button"
                    disabled={busy}
                    onClick={handleSaveCricHeroesDirect}
                    className="w-full bg-emerald-500 hover:bg-emerald-400 disabled:opacity-60 text-slate-950 font-semibold py-2.5 rounded-xl text-xs sm:text-sm cursor-pointer"
                  >
                    {busy ? 'Saving Match...' : 'Save Match & Career Stats'}
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
