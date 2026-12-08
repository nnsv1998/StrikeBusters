import React, { useState } from 'react';
import {
  Users,
  Copy,
  Check,
  RefreshCw,
  ShieldCheck,
  Save,
  KeyRound,
  LogOut,
  Smartphone,
  ExternalLink,
  UserMinus,
  Lock,
  X,
} from 'lucide-react';
import { apiRequest } from '../lib/api.js';
import { initials } from '../lib/format.js';
import {
  ROLE_OPTIONS,
  BATTING_STYLE_OPTIONS,
  BOWLING_STYLE_OPTIONS,
} from '../lib/cricketCoach.js';
import CoachPlanCard from './CoachPlanCard.jsx';

const DIRECT_APK_URL =
  'https://github.com/nnsv1998/StrikeBusters/releases/latest/download/StrikeBusters.apk';

export default function SquadProfile({
  user,
  team,
  members,
  stats = null,
  pendingResets = [],
  onlineUserIds,
  onRefreshAll,
  onLogout,
}) {
  const [copiedCode, setCopiedCode] = useState(false);
  const [copiedApk, setCopiedApk] = useState(false);
  const [copiedUpi, setCopiedUpi] = useState('');
  const [savingProfile, setSavingProfile] = useState(false);
  const [profileSavedMsg, setProfileSavedMsg] = useState('');

  // My profile form
  const [name, setName] = useState(user.name || '');
  const [playerRole, setPlayerRole] = useState(user.player_role || 'All-rounder');
  const [battingStyle, setBattingStyle] = useState(user.batting_style || 'Right-hand bat');
  const [bowlingStyle, setBowlingStyle] = useState(user.bowling_style || 'Right-arm medium');
  const [jerseyNumber, setJerseyNumber] = useState(user.jersey_number ?? '');
  const [upiId, setUpiId] = useState(user.upi_id || '');
  const [phone, setPhone] = useState(user.phone || '');

  // Team settings
  const [teamName, setTeamName] = useState(team?.name || '');
  const [homeGround, setHomeGround] = useState(team?.home_ground || '');
  const [savingTeam, setSavingTeam] = useState(false);

  // Captain remove player + reset code + my password change
  const [confirmRemoveMember, setConfirmRemoveMember] = useState(null);
  const [removingId, setRemovingId] = useState('');
  const [issuedReset, setIssuedReset] = useState(null);
  const [copiedReset, setCopiedReset] = useState(false);
  const [currentPw, setCurrentPw] = useState('');
  const [newPw, setNewPw] = useState('');
  const [pwMsg, setPwMsg] = useState('');
  const [pwErr, setPwErr] = useState('');
  const [savingPw, setSavingPw] = useState(false);

  const isLead = ['captain', 'admin'].includes(user.role);
  const isCaptain = user.role === 'captain';
  const resetMap = new Map((pendingResets || []).map((r) => [r.user_id, r.status]));
  const myStats = stats?.leaderboard?.find((p) => p.user_id === user.id) || null;

  function copyInviteCode() {
    if (!team?.invite_code) return;
    navigator.clipboard?.writeText(team.invite_code);
    setCopiedCode(true);
    setTimeout(() => setCopiedCode(false), 2000);
  }

  function copyApkLink() {
    navigator.clipboard?.writeText(DIRECT_APK_URL);
    setCopiedApk(true);
    setTimeout(() => setCopiedApk(false), 2000);
  }

  function copyUpi(val) {
    navigator.clipboard?.writeText(val);
    setCopiedUpi(val);
    setTimeout(() => setCopiedUpi(''), 2000);
  }

  async function handleSaveProfile(e) {
    e.preventDefault();
    setSavingProfile(true);
    setProfileSavedMsg('');
    try {
      await apiRequest('/api/auth/profile', {
        method: 'PATCH',
        body: {
          name,
          player_role: playerRole,
          batting_style: battingStyle,
          bowling_style: bowlingStyle,
          jersey_number: jerseyNumber,
          upi_id: upiId,
          phone,
        },
      });
      setProfileSavedMsg('Profile & UPI saved!');
      await onRefreshAll();
      setTimeout(() => setProfileSavedMsg(''), 2500);
    } catch (err) {
      alert(err.message);
    } finally {
      setSavingProfile(false);
    }
  }

  async function handleRoleChange(memberId, nextRole) {
    try {
      await apiRequest(`/api/team/members/${memberId}/role`, {
        method: 'PATCH',
        body: { role: nextRole },
      });
      await onRefreshAll();
    } catch (err) {
      alert(err.message);
    }
  }

  async function handleRotateInvite() {
    try {
      await apiRequest('/api/team/rotate-invite', { method: 'POST' });
      await onRefreshAll();
    } catch (err) {
      alert(err.message);
    }
  }

  async function handleSaveTeam(e) {
    e.preventDefault();
    setSavingTeam(true);
    try {
      await apiRequest('/api/team', {
        method: 'PATCH',
        body: { name: teamName, home_ground: homeGround },
      });
      await onRefreshAll();
    } catch (err) {
      alert(err.message);
    } finally {
      setSavingTeam(false);
    }
  }

  async function handleGenerateResetCode(memberId) {
    try {
      const res = await apiRequest(`/api/team/members/${memberId}/reset-code`, {
        method: 'POST',
      });
      setIssuedReset(res);
      setCopiedReset(false);
      await onRefreshAll();
    } catch (err) {
      alert(err.message);
    }
  }

  async function handleRemoveMember(member) {
    setRemovingId(member.id);
    try {
      await apiRequest(`/api/team/members/${member.id}`, { method: 'DELETE' });
      setConfirmRemoveMember(null);
      if (issuedReset?.member_id === member.id) setIssuedReset(null);
      await onRefreshAll();
    } catch (err) {
      alert(err.message);
    } finally {
      setRemovingId('');
    }
  }

  async function handleChangePassword(e) {
    e.preventDefault();
    setPwErr('');
    setPwMsg('');
    setSavingPw(true);
    try {
      await apiRequest('/api/auth/change-password', {
        method: 'POST',
        body: { current_password: currentPw, new_password: newPw },
      });
      setCurrentPw('');
      setNewPw('');
      setPwMsg('Password updated!');
      setTimeout(() => setPwMsg(''), 3000);
    } catch (err) {
      setPwErr(err.message);
    } finally {
      setSavingPw(false);
    }
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h2 className="text-xl font-bold text-white flex items-center gap-2">
            <Users className="w-5 h-5 text-emerald-400" />
            Squad Roster, Invites &amp; Profile
          </h2>
          <p className="text-xs sm:text-sm text-slate-400">
            Invite teammates over the internet, manage captain/admin roles &amp; update your UPI ID.
          </p>
        </div>

        <button
          type="button"
          onClick={onLogout}
          className="self-start sm:self-auto inline-flex items-center gap-1.5 bg-rose-500/10 hover:bg-rose-500/20 text-rose-300 border border-rose-500/30 text-xs font-semibold px-3.5 py-2 rounded-xl transition cursor-pointer"
        >
          <LogOut className="w-4 h-4" />
          Sign Out
        </button>
      </div>

      {/* Invite Banner */}
      <div className="rounded-2xl bg-slate-900 border border-slate-800 p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <div className="text-xs text-slate-400 flex items-center gap-1.5">
            <KeyRound className="w-3.5 h-3.5 text-emerald-400" />
            Shareable Team Invite Code
          </div>
          <div className="text-2xl font-mono font-bold text-emerald-300 tracking-wider mt-1">
            {team?.invite_code}
          </div>
          <p className="text-xs text-slate-400 mt-1">
            Any teammate can open this app URL, select &ldquo;Join Team&rdquo;, and enter this code.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={copyInviteCode}
            className="inline-flex items-center gap-1.5 bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-semibold text-xs sm:text-sm px-4 py-2.5 rounded-xl cursor-pointer"
          >
            {copiedCode ? <Check className="w-4 h-4" /> : <Copy className="w-4 h-4" />}
            {copiedCode ? 'Copied!' : 'Copy Code'}
          </button>
          {isLead && (
            <button
              type="button"
              onClick={handleRotateInvite}
              title="Generate a new invite code"
              className="inline-flex items-center gap-1.5 bg-slate-800 hover:bg-slate-700 border border-slate-700 text-slate-200 text-xs sm:text-sm px-3 py-2.5 rounded-xl cursor-pointer"
            >
              <RefreshCw className="w-4 h-4" />
              Rotate
            </button>
          )}
        </div>
      </div>

      {/* Share Direct Android APK & iOS Link */}
      <div className="rounded-2xl bg-slate-900 border border-slate-800 p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="min-w-0">
          <div className="text-xs text-slate-400 flex items-center gap-1.5">
            <Smartphone className="w-3.5 h-3.5 text-sky-400" />
            Direct Android App Download (APK) &amp; iOS Share
          </div>
          <p className="text-xs text-slate-300 mt-1 break-all font-mono">
            {DIRECT_APK_URL}
          </p>
          <p className="text-[11px] text-slate-400 mt-1">
            Share this link directly on WhatsApp for Android friends. For iPhone, share{' '}
            <span className="text-emerald-300">https://strikebusters-cricket-app.onrender.com</span>{' '}
            (Safari → Add to Home Screen).
          </p>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={copyApkLink}
            className="inline-flex items-center gap-1.5 bg-slate-800 hover:bg-slate-700 border border-slate-700 text-white font-semibold text-xs px-3.5 py-2.5 rounded-xl cursor-pointer"
          >
            {copiedApk ? <Check className="w-4 h-4 text-emerald-400" /> : <Copy className="w-4 h-4" />}
            {copiedApk ? 'Copied!' : 'Copy APK Link'}
          </button>
          <a
            href={DIRECT_APK_URL}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1.5 bg-sky-500/20 hover:bg-sky-500/30 border border-sky-500/40 text-sky-300 font-semibold text-xs px-3.5 py-2.5 rounded-xl"
          >
            Download <ExternalLink className="w-3.5 h-3.5" />
          </a>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
        {/* Squad Directory + Coach Plan */}
        <div className="lg:col-span-2 space-y-5">
        <div className="rounded-2xl bg-slate-900 border border-slate-800 p-4 sm:p-5 space-y-3">
          <div className="flex items-center justify-between gap-2">
            <h3 className="font-semibold text-white">
              Squad Members ({members.length}) &middot;{' '}
              <span className="text-emerald-400 text-xs">{onlineUserIds.length} online</span>
            </h3>
          </div>

          {issuedReset && (
            <div className="rounded-xl bg-amber-500/10 border border-amber-500/30 p-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs">
              <div>
                <div className="font-semibold text-amber-200">
                  1-Time Reset Code for {issuedReset.member_name} ({issuedReset.member_email})
                </div>
                <div className="text-amber-100 mt-0.5">
                  Share this code via WhatsApp:{' '}
                  <span className="font-mono font-bold text-sm tracking-widest bg-slate-950 px-2 py-0.5 rounded text-emerald-300">
                    {issuedReset.reset_code}
                  </span>
                </div>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() => {
                    navigator.clipboard?.writeText(issuedReset.reset_code);
                    setCopiedReset(true);
                    setTimeout(() => setCopiedReset(false), 2000);
                  }}
                  className="inline-flex items-center gap-1 bg-amber-500 hover:bg-amber-400 text-slate-950 font-semibold px-3 py-1.5 rounded-lg cursor-pointer"
                >
                  {copiedReset ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                  {copiedReset ? 'Copied!' : 'Copy Code'}
                </button>
                <button
                  type="button"
                  onClick={() => setIssuedReset(null)}
                  className="p-1 text-slate-400 hover:text-white cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            {members.map((m) => {
              const online = onlineUserIds.includes(m.id);
              const resetStatus = resetMap.get(m.id);
              const canResetPw = isLead && m.id !== user.id && !(m.role === 'captain' && !isCaptain);
              return (
                <div
                  key={m.id}
                  className="rounded-xl bg-slate-950/70 border border-slate-800 p-3.5 space-y-2"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex items-center gap-2.5 min-w-0">
                      <div className="relative shrink-0">
                        <div
                          className="w-10 h-10 rounded-xl flex items-center justify-center text-xs font-bold text-slate-950"
                          style={{ backgroundColor: m.avatar_color || '#10b981' }}
                        >
                          {initials(m.name)}
                        </div>
                        {online && (
                          <span className="absolute -bottom-0.5 -right-0.5 w-3 h-3 rounded-full bg-emerald-400 border-2 border-slate-950" />
                        )}
                      </div>
                      <div className="min-w-0">
                        <div className="text-sm font-semibold text-white truncate flex items-center gap-1.5">
                          {m.name}
                          {m.jersey_number ? (
                            <span className="text-[11px] font-mono text-slate-400">
                              #{m.jersey_number}
                            </span>
                          ) : null}
                        </div>
                        <div className="text-xs text-slate-400">{m.player_role}</div>
                      </div>
                    </div>

                    <div className="flex items-center gap-1.5 shrink-0">
                      {isLead && m.id !== user.id ? (
                        <select
                          value={m.role}
                          onChange={(e) => handleRoleChange(m.id, e.target.value)}
                          className="bg-slate-900 border border-slate-700 rounded-lg px-2 py-1 text-[11px] text-emerald-300"
                        >
                          <option value="captain">Captain</option>
                          <option value="admin">Admin</option>
                          <option value="player">Player</option>
                        </select>
                      ) : (
                        <span className="inline-flex items-center gap-1 text-[11px] uppercase font-semibold px-2 py-0.5 rounded bg-slate-800 text-emerald-300">
                          {m.role === 'captain' && <ShieldCheck className="w-3 h-3" />}
                          {m.role}
                        </span>
                      )}

                      {isCaptain && m.id !== user.id && (
                        <button
                          type="button"
                          onClick={() => setConfirmRemoveMember(m)}
                          title={`Remove ${m.name} from squad`}
                          className="p-1.5 rounded-lg bg-rose-500/10 hover:bg-rose-500/20 text-rose-300 border border-rose-500/30 cursor-pointer"
                        >
                          <UserMinus className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>
                  </div>

                  <div className="flex items-center justify-between gap-2 text-[11px] text-slate-400">
                    <span>
                      {m.batting_style} &middot; {m.bowling_style}
                    </span>
                    {canResetPw && (
                      <button
                        type="button"
                        onClick={() => handleGenerateResetCode(m.id)}
                        className={`inline-flex items-center gap-1 px-2 py-0.5 rounded border text-[10px] font-semibold cursor-pointer ${
                          resetStatus === 'requested'
                            ? 'bg-amber-500/20 border-amber-500/40 text-amber-200 animate-pulse'
                            : 'bg-slate-900 hover:bg-slate-800 border-slate-700 text-slate-300'
                        }`}
                      >
                        <KeyRound className="w-3 h-3" />
                        {resetStatus === 'requested'
                          ? 'Reset Requested'
                          : resetStatus === 'issued'
                          ? 'New Code'
                          : 'Reset PW'}
                      </button>
                    )}
                  </div>

                  {m.upi_id && (
                    <div className="flex items-center justify-between bg-slate-900 border border-slate-800 rounded-lg px-2.5 py-1.5 text-xs">
                      <span className="font-mono text-slate-300 truncate">{m.upi_id}</span>
                      <button
                        type="button"
                        onClick={() => copyUpi(m.upi_id)}
                        className="text-slate-400 hover:text-white ml-2 cursor-pointer"
                      >
                        {copiedUpi === m.upi_id ? (
                          <Check className="w-3.5 h-3.5 text-emerald-400" />
                        ) : (
                          <Copy className="w-3.5 h-3.5" />
                        )}
                      </button>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </div>

        <CoachPlanCard
          playerRole={playerRole}
          battingStyle={battingStyle}
          bowlingStyle={bowlingStyle}
          myStats={myStats}
        />
        </div>

        {/* My Profile & Club Settings */}
        <div className="space-y-4">
          <form
            onSubmit={handleSaveProfile}
            className="rounded-2xl bg-slate-900 border border-slate-800 p-4 sm:p-5 space-y-3"
          >
            <h3 className="font-semibold text-white">My Player &amp; UPI Profile</h3>
            {profileSavedMsg && (
              <div className="rounded-xl bg-emerald-500/15 border border-emerald-500/30 px-3 py-2 text-xs text-emerald-300">
                {profileSavedMsg}
              </div>
            )}
            <div>
              <label className="block text-xs text-slate-400 mb-1">Full Name</label>
              <input
                type="text"
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
                className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3 py-2 text-sm text-white"
              />
            </div>
            <div className="grid grid-cols-2 gap-2.5">
              <div>
                <label className="block text-xs text-slate-400 mb-1">Role</label>
                <select
                  value={playerRole}
                  onChange={(e) => setPlayerRole(e.target.value)}
                  className="w-full bg-slate-950 border border-slate-800 rounded-xl px-2.5 py-2 text-sm text-white"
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
                <label className="block text-xs text-slate-400 mb-1">Jersey #</label>
                <input
                  type="number"
                  min="0"
                  max="999"
                  value={jerseyNumber}
                  onChange={(e) => setJerseyNumber(e.target.value)}
                  className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3 py-2 text-sm text-white"
                />
              </div>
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
              <label className="block text-xs text-slate-400 mb-1">Bowling Style</label>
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
            <div>
              <label className="block text-xs text-slate-400 mb-1">UPI ID (for splits)</label>
              <input
                type="text"
                value={upiId}
                onChange={(e) => setUpiId(e.target.value)}
                placeholder="yourname@okicici"
                className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3 py-2 text-sm text-white"
              />
            </div>
            <div>
              <label className="block text-xs text-slate-400 mb-1">Phone (Optional)</label>
              <input
                type="text"
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                placeholder="+91 98..."
                className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3 py-2 text-sm text-white"
              />
            </div>
            <button
              type="submit"
              disabled={savingProfile}
              className="w-full inline-flex items-center justify-center gap-1.5 bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-semibold py-2.5 rounded-xl text-sm cursor-pointer"
            >
              <Save className="w-4 h-4" />
              {savingProfile ? 'Saving...' : 'Save Profile'}
            </button>
          </form>

          {isLead && (
            <form
              onSubmit={handleSaveTeam}
              className="rounded-2xl bg-slate-900 border border-slate-800 p-4 sm:p-5 space-y-3"
            >
              <h3 className="font-semibold text-white">Club Settings (Captain / Admin)</h3>
              <div>
                <label className="block text-xs text-slate-400 mb-1">Club Name</label>
                <input
                  type="text"
                  required
                  value={teamName}
                  onChange={(e) => setTeamName(e.target.value)}
                  className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3 py-2 text-sm text-white"
                />
              </div>
              <div>
                <label className="block text-xs text-slate-400 mb-1">Home Ground</label>
                <input
                  type="text"
                  value={homeGround}
                  onChange={(e) => setHomeGround(e.target.value)}
                  className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3 py-2 text-sm text-white"
                />
              </div>
              <button
                type="submit"
                disabled={savingTeam}
                className="w-full bg-slate-800 hover:bg-slate-700 border border-slate-700 text-white font-semibold py-2 rounded-xl text-xs sm:text-sm cursor-pointer"
              >
                {savingTeam ? 'Updating...' : 'Update Club Info'}
              </button>
            </form>
          )}

          <form
            onSubmit={handleChangePassword}
            className="rounded-2xl bg-slate-900 border border-slate-800 p-4 sm:p-5 space-y-3"
          >
            <h3 className="font-semibold text-white flex items-center gap-1.5">
              <Lock className="w-4 h-4 text-emerald-400" />
              Change My Password
            </h3>
            {pwErr && (
              <div className="rounded-xl bg-rose-500/10 border border-rose-500/30 px-3 py-2 text-xs text-rose-300">
                {pwErr}
              </div>
            )}
            {pwMsg && (
              <div className="rounded-xl bg-emerald-500/15 border border-emerald-500/30 px-3 py-2 text-xs text-emerald-300">
                {pwMsg}
              </div>
            )}
            <div>
              <label className="block text-xs text-slate-400 mb-1">Current Password</label>
              <input
                type="password"
                required
                value={currentPw}
                onChange={(e) => setCurrentPw(e.target.value)}
                className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3 py-2 text-sm text-white"
              />
            </div>
            <div>
              <label className="block text-xs text-slate-400 mb-1">New Password</label>
              <input
                type="password"
                required
                minLength={6}
                value={newPw}
                onChange={(e) => setNewPw(e.target.value)}
                placeholder="Min 6 characters"
                className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3 py-2 text-sm text-white"
              />
            </div>
            <button
              type="submit"
              disabled={savingPw}
              className="w-full bg-slate-800 hover:bg-slate-700 border border-slate-700 text-white font-semibold py-2 rounded-xl text-xs sm:text-sm cursor-pointer"
            >
              {savingPw ? 'Updating...' : 'Update Password'}
            </button>
          </form>
        </div>
      </div>

      {confirmRemoveMember && (
        <div className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-end sm:items-center justify-center p-0 sm:p-4">
          <div className="bg-slate-900 border border-slate-700 w-full sm:max-w-md rounded-t-2xl sm:rounded-2xl p-5 space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="text-base font-bold text-white flex items-center gap-2">
                <UserMinus className="w-5 h-5 text-rose-400" />
                Remove {confirmRemoveMember.name}?
              </h3>
              <button
                type="button"
                onClick={() => setConfirmRemoveMember(null)}
                className="p-1 text-slate-400 hover:text-white cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <p className="text-xs text-slate-300 leading-relaxed">
              This will immediately sign out <strong className="text-white">{confirmRemoveMember.name}</strong> and
              remove them from the active squad roster. Past match scorecards and UPI expense settlements
              will stay intact.
            </p>
            <div className="flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => setConfirmRemoveMember(null)}
                className="px-4 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-xs font-semibold text-slate-200 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={removingId === confirmRemoveMember.id}
                onClick={() => handleRemoveMember(confirmRemoveMember)}
                className="px-4 py-2 rounded-xl bg-rose-500 hover:bg-rose-400 disabled:opacity-60 text-xs font-semibold text-slate-950 cursor-pointer"
              >
                {removingId === confirmRemoveMember.id ? 'Removing...' : 'Remove Player'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
