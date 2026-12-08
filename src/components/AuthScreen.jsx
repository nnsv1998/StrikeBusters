import React, { useState } from 'react';
import { Trophy, Users, ShieldCheck, ArrowRight, KeyRound, Sparkles, Server } from 'lucide-react';
import CricketLegendsStrip from './CricketLegendsStrip.jsx';
import { ROLE_OPTIONS, BOWLING_STYLE_OPTIONS } from '../lib/cricketCoach.js';
import {
  apiRequest,
  getServerUrl,
  setServerUrl,
  DEFAULT_CLOUD_SERVER_URL,
} from '../lib/api.js';

export default function AuthScreen({ onAuthenticated }) {
  const [mode, setMode] = useState('login'); // 'login' | 'join' | 'create' | 'forgot'
  const [forgotStep, setForgotStep] = useState('request'); // 'request' | 'reset'
  const [forgotMsg, setForgotMsg] = useState('');
  const [resetCode, setResetCode] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [showServerConfig, setShowServerConfig] = useState(false);
  const [serverInput, setServerInput] = useState(
    () => getServerUrl() || DEFAULT_CLOUD_SERVER_URL
  );
  const [serverSaved, setServerSaved] = useState('');

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [name, setName] = useState('');
  const [inviteCode, setInviteCode] = useState('');
  const [teamName, setTeamName] = useState('');
  const [homeGround, setHomeGround] = useState('');
  const [playerRole, setPlayerRole] = useState('All-rounder');
  const [bowlingStyle, setBowlingStyle] = useState('Right-arm medium-fast');
  const [upiId, setUpiId] = useState('');

  async function handleSubmit(e) {
    e.preventDefault();
    setError('');
    setForgotMsg('');
    setLoading(true);
    try {
      let data;
      if (mode === 'forgot') {
        if (forgotStep === 'request') {
          const res = await apiRequest('/api/auth/forgot-password', {
            method: 'POST',
            body: { email },
            token: '',
          });
          setForgotMsg(res.message);
          setForgotStep('reset');
          return;
        }
        data = await apiRequest('/api/auth/reset-password', {
          method: 'POST',
          body: { email, reset_code: resetCode, new_password: newPassword },
          token: '',
        });
        onAuthenticated(data);
        return;
      }

      if (mode === 'login') {
        data = await apiRequest('/api/auth/login', {
          method: 'POST',
          body: { email, password },
          token: '',
        });
      } else if (mode === 'join') {
        data = await apiRequest('/api/auth/join', {
          method: 'POST',
          body: {
            invite_code: inviteCode,
            name,
            email,
            password,
            player_role: playerRole,
            bowling_style: bowlingStyle,
            upi_id: upiId,
          },
          token: '',
        });
      } else {
        data = await apiRequest('/api/auth/register-team', {
          method: 'POST',
          body: {
            team_name: teamName,
            home_ground: homeGround,
            name,
            email,
            password,
            upi_id: upiId,
          },
          token: '',
        });
      }
      onAuthenticated(data);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }

  async function quickDemoLogin(demoEmail) {
    setError('');
    setLoading(true);
    try {
      const data = await apiRequest('/api/auth/login', {
        method: 'POST',
        body: { email: demoEmail, password: 'strike123' },
        token: '',
      });
      onAuthenticated(data);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="min-h-[100dvh] bg-[#070b14] text-slate-100 flex flex-col px-4 pb-8 pt-[max(2rem,env(safe-area-inset-top))] relative overflow-y-auto">
      <div className="pointer-events-none fixed inset-x-0 top-0 h-80 bg-[radial-gradient(ellipse_at_top,_rgba(16,185,129,0.12),_transparent_70%)]" />
      <div className="max-w-md w-full mx-auto my-auto relative z-10">
        <div className="text-center mb-6">
          <div className="inline-flex items-center justify-center w-14 h-14 rounded-2xl bg-emerald-500/15 border border-emerald-500/30 text-emerald-400 mb-3 shadow-lg shadow-emerald-950/50">
            <Trophy className="w-7 h-7" />
          </div>
          <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-white">
            StrikeBusters Cricket Hub
          </h1>
          <p className="text-sm text-slate-400 mt-1.5">
            Live splits &amp; UPI settlements, match stats, XI planning &amp; squad chat.
          </p>
        </div>

        <CricketLegendsStrip />

        <div className="bg-slate-900 border border-slate-800 rounded-2xl p-5 sm:p-6 shadow-2xl">
          <div className="grid grid-cols-3 gap-1.5 bg-slate-950 p-1 rounded-xl border border-slate-800 mb-5">
            {[
              { id: 'login', label: 'Sign In' },
              { id: 'join', label: 'Join Team' },
              { id: 'create', label: 'New Club' },
            ].map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => {
                  setMode(tab.id);
                  setError('');
                  setForgotMsg('');
                }}
                className={`py-2 px-2 rounded-lg text-xs sm:text-sm font-medium transition ${
                  mode === tab.id
                    ? 'bg-emerald-500 text-slate-950 shadow'
                    : 'text-slate-400 hover:text-white'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>

          {error && (
            <div className="mb-4 rounded-xl bg-rose-500/10 border border-rose-500/30 px-3.5 py-2.5 text-sm text-rose-300">
              {error}
            </div>
          )}

          {forgotMsg && (
            <div className="mb-4 rounded-xl bg-emerald-500/10 border border-emerald-500/30 px-3.5 py-2.5 text-xs text-emerald-300">
              {forgotMsg}
            </div>
          )}

          {mode === 'forgot' ? (
            <form onSubmit={handleSubmit} className="space-y-3.5">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold text-white">Reset Club Password</span>
                <button
                  type="button"
                  onClick={() => {
                    setMode('login');
                    setError('');
                    setForgotMsg('');
                  }}
                  className="text-xs text-emerald-400 hover:text-emerald-300 cursor-pointer"
                >
                  &larr; Back to Sign In
                </button>
              </div>

              <div className="grid grid-cols-2 gap-1.5 bg-slate-950 p-1 rounded-xl border border-slate-800">
                <button
                  type="button"
                  onClick={() => {
                    setForgotStep('request');
                    setError('');
                  }}
                  className={`py-1.5 px-2 rounded-lg text-xs font-medium cursor-pointer ${
                    forgotStep === 'request'
                      ? 'bg-slate-800 text-white'
                      : 'text-slate-400 hover:text-white'
                  }`}
                >
                  1. Request Code
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setForgotStep('reset');
                    setError('');
                  }}
                  className={`py-1.5 px-2 rounded-lg text-xs font-medium cursor-pointer ${
                    forgotStep === 'reset'
                      ? 'bg-slate-800 text-white'
                      : 'text-slate-400 hover:text-white'
                  }`}
                >
                  2. Enter Code
                </button>
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-300 mb-1">
                  Account Email
                </label>
                <input
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="player@strikebusters.in"
                  className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3.5 py-2.5 text-sm text-white placeholder:text-slate-600 focus:outline-none focus:border-emerald-500"
                />
              </div>

              {forgotStep === 'request' ? (
                <p className="text-xs text-slate-400 leading-relaxed">
                  Your Captain or Admin can generate a 1-time 6-character reset code for you in{' '}
                  <strong className="text-slate-200">Squad &amp; Profile</strong>. Submit your email
                  to notify them.
                </p>
              ) : (
                <>
                  <div>
                    <label className="block text-xs font-medium text-slate-300 mb-1">
                      6-Character Reset Code (from Captain)
                    </label>
                    <input
                      type="text"
                      required
                      value={resetCode}
                      onChange={(e) => setResetCode(e.target.value.toUpperCase())}
                      placeholder="e.g. 9K4P2M"
                      className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3.5 py-2.5 text-sm text-white placeholder:text-slate-600 focus:outline-none focus:border-emerald-500 uppercase tracking-widest font-mono"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-300 mb-1">
                      New Password
                    </label>
                    <input
                      type="password"
                      required
                      minLength={6}
                      value={newPassword}
                      onChange={(e) => setNewPassword(e.target.value)}
                      placeholder="Min 6 characters"
                      className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3.5 py-2.5 text-sm text-white placeholder:text-slate-600 focus:outline-none focus:border-emerald-500"
                    />
                  </div>
                </>
              )}

              <button
                type="submit"
                disabled={loading}
                className="w-full mt-2 bg-emerald-500 hover:bg-emerald-400 disabled:opacity-60 text-slate-950 font-semibold py-2.5 px-4 rounded-xl flex items-center justify-center gap-2 transition cursor-pointer"
              >
                {loading
                  ? 'Please wait...'
                  : forgotStep === 'request'
                  ? 'Notify Captain for Reset Code'
                  : 'Reset Password & Sign In'}
                <ArrowRight className="w-4 h-4" />
              </button>
            </form>
          ) : (
          <form onSubmit={handleSubmit} className="space-y-3.5">
            {mode === 'join' && (
              <div>
                <label className="block text-xs font-medium text-slate-300 mb-1">
                  Team Invite Code
                </label>
                <div className="relative">
                  <KeyRound className="w-4 h-4 text-slate-500 absolute left-3 top-3" />
                  <input
                    type="text"
                    required
                    value={inviteCode}
                    onChange={(e) => setInviteCode(e.target.value.toUpperCase())}
                    placeholder="e.g. STRIKE-2026"
                    className="w-full bg-slate-950 border border-slate-800 rounded-xl pl-9 pr-3 py-2.5 text-sm text-white placeholder:text-slate-600 focus:outline-none focus:border-emerald-500 uppercase tracking-wider"
                  />
                </div>
              </div>
            )}

            {mode === 'create' && (
              <>
                <div>
                  <label className="block text-xs font-medium text-slate-300 mb-1">
                    Club / Team Name
                  </label>
                  <input
                    type="text"
                    required
                    value={teamName}
                    onChange={(e) => setTeamName(e.target.value)}
                    placeholder="e.g. StrikeBusters XI"
                    className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3.5 py-2.5 text-sm text-white placeholder:text-slate-600 focus:outline-none focus:border-emerald-500"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-300 mb-1">
                    Home Ground (Optional)
                  </label>
                  <input
                    type="text"
                    value={homeGround}
                    onChange={(e) => setHomeGround(e.target.value)}
                    placeholder="e.g. HSR Turf Arena"
                    className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3.5 py-2.5 text-sm text-white placeholder:text-slate-600 focus:outline-none focus:border-emerald-500"
                  />
                </div>
              </>
            )}

            {mode !== 'login' && (
              <div>
                <label className="block text-xs font-medium text-slate-300 mb-1">
                  Your Full Name
                </label>
                <input
                  type="text"
                  required
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="e.g. Virat Kulkarni"
                  className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3.5 py-2.5 text-sm text-white placeholder:text-slate-600 focus:outline-none focus:border-emerald-500"
                />
              </div>
            )}

            <div>
              <label className="block text-xs font-medium text-slate-300 mb-1">Email</label>
              <input
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="player@strikebusters.in"
                className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3.5 py-2.5 text-sm text-white placeholder:text-slate-600 focus:outline-none focus:border-emerald-500"
              />
            </div>

            <div>
              <div className="flex items-center justify-between mb-1">
                <label className="block text-xs font-medium text-slate-300">Password</label>
                {mode === 'login' && (
                  <button
                    type="button"
                    onClick={() => {
                      setMode('forgot');
                      setForgotStep('request');
                      setError('');
                      setForgotMsg('');
                    }}
                    className="text-xs text-emerald-400 hover:text-emerald-300 cursor-pointer"
                  >
                    Forgot password?
                  </button>
                )}
              </div>
              <input
                type="password"
                required
                minLength={6}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Min 6 characters"
                className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3.5 py-2.5 text-sm text-white placeholder:text-slate-600 focus:outline-none focus:border-emerald-500"
              />
            </div>

            {mode === 'join' && (
              <div className="space-y-3">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-medium text-slate-300 mb-1">
                      Playing Role
                    </label>
                    <select
                      value={playerRole}
                      onChange={(e) => setPlayerRole(e.target.value)}
                      className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3 py-2.5 text-sm text-white focus:outline-none focus:border-emerald-500"
                    >
                      {ROLE_OPTIONS.map((r) => (
                        <option key={r} value={r}>
                          {r}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-300 mb-1">
                      Bowling Specialty
                    </label>
                    <select
                      value={bowlingStyle}
                      onChange={(e) => setBowlingStyle(e.target.value)}
                      className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3 py-2.5 text-sm text-white focus:outline-none focus:border-emerald-500"
                    >
                      {BOWLING_STYLE_OPTIONS.map((bw) => (
                        <option key={bw} value={bw}>
                          {bw}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-300 mb-1">
                    UPI ID (Optional)
                  </label>
                  <input
                    type="text"
                    value={upiId}
                    onChange={(e) => setUpiId(e.target.value)}
                    placeholder="name@okicici"
                    className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3 py-2.5 text-sm text-white placeholder:text-slate-600 focus:outline-none focus:border-emerald-500"
                  />
                </div>
              </div>
            )}

            {mode === 'create' && (
              <div>
                <label className="block text-xs font-medium text-slate-300 mb-1">
                  Your UPI ID for Receiving Splits (Optional)
                </label>
                <input
                  type="text"
                  value={upiId}
                  onChange={(e) => setUpiId(e.target.value)}
                  placeholder="captain@okicici"
                  className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3.5 py-2.5 text-sm text-white placeholder:text-slate-600 focus:outline-none focus:border-emerald-500"
                />
              </div>
            )}

            <button
              type="submit"
              disabled={loading}
              className="w-full mt-2 bg-emerald-500 hover:bg-emerald-400 disabled:opacity-60 text-slate-950 font-semibold py-2.5 px-4 rounded-xl flex items-center justify-center gap-2 transition cursor-pointer"
            >
              {loading
                ? 'Connecting...'
                : mode === 'login'
                ? 'Sign In to Club'
                : mode === 'join'
                ? 'Join Squad'
                : 'Create Club & Start'}
              <ArrowRight className="w-4 h-4" />
            </button>
          </form>
          )}

          <div className="mt-5 pt-4 border-t border-slate-800">
            <div className="flex items-center gap-1.5 text-xs text-slate-400 mb-2.5">
              <Sparkles className="w-3.5 h-3.5 text-amber-400" />
              <span>Instant Demo Squad (Invite Code: <strong className="text-slate-200">STRIKE-2026</strong>)</span>
            </div>
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                disabled={loading}
                onClick={() => quickDemoLogin('arjun@strikebusters.in')}
                className="flex items-center justify-center gap-1.5 text-xs bg-slate-800/80 hover:bg-slate-800 border border-slate-700 rounded-xl py-2 px-2.5 text-slate-200 transition cursor-pointer"
              >
                <ShieldCheck className="w-3.5 h-3.5 text-emerald-400" />
                Captain Arjun
              </button>
              <button
                type="button"
                disabled={loading}
                onClick={() => quickDemoLogin('vikram@strikebusters.in')}
                className="flex items-center justify-center gap-1.5 text-xs bg-slate-800/80 hover:bg-slate-800 border border-slate-700 rounded-xl py-2 px-2.5 text-slate-200 transition cursor-pointer"
              >
                <Users className="w-3.5 h-3.5 text-sky-400" />
                Player Vikram
              </button>
            </div>
          </div>

          <div className="mt-4 pt-3 border-t border-slate-800/80">
            <button
              type="button"
              onClick={() => setShowServerConfig((v) => !v)}
              className="w-full flex items-center justify-between text-xs text-slate-400 hover:text-slate-200 cursor-pointer"
            >
              <span className="flex items-center gap-1.5">
                <Server className="w-3.5 h-3.5 text-emerald-400" />
                Server: {getServerUrl() || (typeof window !== 'undefined' ? window.location.host : 'Auto')}
              </span>
              <span>{showServerConfig ? 'Hide' : 'Change'}</span>
            </button>

            {showServerConfig && (
              <div className="mt-2.5 space-y-2">
                <p className="text-[11px] text-slate-400">
                  Connected automatically to your StrikeBusters cloud server. Only change if hosting
                  somewhere else.
                </p>
                <div className="flex gap-2">
                  <input
                    type="url"
                    value={serverInput}
                    onChange={(e) => setServerInput(e.target.value)}
                    placeholder={DEFAULT_CLOUD_SERVER_URL}
                    className="flex-1 bg-slate-950 border border-slate-800 rounded-xl px-3 py-2 text-xs text-white placeholder:text-slate-600 focus:outline-none focus:border-emerald-500"
                  />
                  <button
                    type="button"
                    onClick={() => {
                      const saved = setServerUrl(serverInput);
                      setServerInput(saved || DEFAULT_CLOUD_SERVER_URL);
                      setServerSaved(saved ? 'Saved!' : 'Using default server');
                      setTimeout(() => setServerSaved(''), 2000);
                    }}
                    className="px-3 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-xs font-medium text-white cursor-pointer"
                  >
                    Save
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setServerUrl('');
                      setServerInput(DEFAULT_CLOUD_SERVER_URL);
                      setServerSaved('Reset to default');
                      setTimeout(() => setServerSaved(''), 2000);
                    }}
                    className="px-2.5 py-2 rounded-xl bg-slate-900 border border-slate-700 hover:bg-slate-800 text-xs text-slate-300 cursor-pointer"
                  >
                    Reset
                  </button>
                </div>
                {serverSaved && <div className="text-[11px] text-emerald-400">{serverSaved}</div>}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
