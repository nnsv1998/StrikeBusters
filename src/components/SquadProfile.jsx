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
} from 'lucide-react';
import { apiRequest } from '../lib/api.js';
import { initials } from '../lib/format.js';

const DIRECT_APK_URL =
  'https://github.com/nnsv1998/StrikeBusters/releases/latest/download/StrikeBusters.apk';

export default function SquadProfile({
  user,
  team,
  members,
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

  const isLead = ['captain', 'admin'].includes(user.role);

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
        {/* Squad Directory */}
        <div className="lg:col-span-2 rounded-2xl bg-slate-900 border border-slate-800 p-4 sm:p-5 space-y-3">
          <h3 className="font-semibold text-white">
            Squad Members ({members.length}) &middot;{' '}
            <span className="text-emerald-400 text-xs">{onlineUserIds.length} online</span>
          </h3>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            {members.map((m) => {
              const online = onlineUserIds.includes(m.id);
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
                  </div>

                  <div className="text-[11px] text-slate-400">
                    {m.batting_style} &middot; {m.bowling_style}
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
                  <option>Batsman</option>
                  <option>Bowler</option>
                  <option>All-rounder</option>
                  <option>Wicketkeeper</option>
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
              <input
                type="text"
                value={battingStyle}
                onChange={(e) => setBattingStyle(e.target.value)}
                className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3 py-2 text-sm text-white"
              />
            </div>
            <div>
              <label className="block text-xs text-slate-400 mb-1">Bowling Style</label>
              <input
                type="text"
                value={bowlingStyle}
                onChange={(e) => setBowlingStyle(e.target.value)}
                className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3 py-2 text-sm text-white"
              />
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
        </div>
      </div>
    </div>
  );
}
