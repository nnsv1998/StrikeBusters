import React, { useState, useEffect, useCallback } from 'react';
import {
  LayoutDashboard,
  IndianRupee,
  Trophy,
  Calendar,
  MessageSquare,
  Users,
  Wifi,
  WifiOff,
  Compass,
  Grid2x2,
  X,
  Download,
  Dumbbell,
} from 'lucide-react';
import { App as CapApp } from '@capacitor/app';
import { apiRequest, getToken, setToken, isNativeApp } from './lib/api.js';
import { createTeamSocket } from './lib/ws.js';
import { initials } from './lib/format.js';
import AuthScreen from './components/AuthScreen.jsx';
import Dashboard from './components/Dashboard.jsx';
import MoneyHub from './components/MoneyHub.jsx';
import StatsHub from './components/StatsHub.jsx';
import PlanningHub from './components/PlanningHub.jsx';
import DiscussionsHub from './components/DiscussionsHub.jsx';
import SquadProfile from './components/SquadProfile.jsx';
import PitchFieldPage from './components/PitchFieldPage.jsx';
import CoachPage from './components/CoachPage.jsx';

const SIDEBAR_GROUPS = [
  {
    title: 'Club Hub',
    items: [{ id: 'overview', label: 'Overview', icon: LayoutDashboard }],
  },
  {
    title: 'Match & Prep',
    items: [
      { id: 'field', label: 'Pitch & Field', icon: Compass },
      { id: 'planning', label: 'Match Planning', icon: Calendar },
      { id: 'stats', label: 'Cricket Stats', icon: Trophy },
      { id: 'coach', label: 'Skills & Fitness', icon: Dumbbell },
    ],
  },
  {
    title: 'Money & Squad',
    items: [
      { id: 'money', label: 'Money & Splits', icon: IndianRupee },
      { id: 'discussions', label: 'Discussions', icon: MessageSquare },
      { id: 'squad', label: 'Squad & Profile', icon: Users },
    ],
  },
];

const MOBILE_PRIMARY = [
  { id: 'overview', label: 'Home', icon: LayoutDashboard },
  { id: 'field', label: 'Field', icon: Compass },
  { id: 'money', label: 'Money', icon: IndianRupee },
  { id: 'stats', label: 'Stats', icon: Trophy },
];

const MOBILE_MORE = [
  { id: 'coach', label: 'Coaching Skills & Daily Fitness', icon: Dumbbell },
  { id: 'planning', label: 'Match Planning, XI & Polls', icon: Calendar },
  { id: 'discussions', label: 'Live Discussions', icon: MessageSquare },
  { id: 'squad', label: 'Squad, Invites & Profile', icon: Users },
];

export default function App() {
  const [token, setAuthToken] = useState(() => getToken());
  const [booting, setBooting] = useState(Boolean(getToken()));
  const [activeTab, setActiveTab] = useState('overview');
  const [moreOpen, setMoreOpen] = useState(false);
  const [wsStatus, setWsStatus] = useState('connecting');
  const [isTyping, setIsTyping] = useState(false);
  const [apkUpdate, setApkUpdate] = useState(null);

  useEffect(() => {
    if (!isNativeApp()) return;
    const platform = window.Capacitor?.getPlatform?.();
    if (platform !== 'android') return;

    (async () => {
      let currentBuild = 2; // Older APKs before @capacitor/app plugin was added
      try {
        const info = await CapApp.getInfo();
        const parsed = Number(info?.build);
        if (Number.isFinite(parsed) && parsed > 0) {
          currentBuild = parsed;
        }
      } catch {
        currentBuild = 2;
      }

      try {
        const res = await apiRequest('/api/app-version', { token: '' });
        if (res?.android && res.android.latest_version_code > currentBuild) {
          setApkUpdate(res.android);
        }
      } catch {
        // Ignore version check failures offline
      }
    })();
  }, []);

  useEffect(() => {
    function onFocusIn(e) {
      const tag = e.target?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') {
        setIsTyping(true);
      }
    }
    function onFocusOut() {
      setTimeout(() => {
        const tag = document.activeElement?.tagName;
        if (tag !== 'INPUT' && tag !== 'TEXTAREA' && tag !== 'SELECT') {
          setIsTyping(false);
        }
      }, 120);
    }
    window.addEventListener('focusin', onFocusIn);
    window.addEventListener('focusout', onFocusOut);
    return () => {
      window.removeEventListener('focusin', onFocusIn);
      window.removeEventListener('focusout', onFocusOut);
    };
  }, []);

  const [user, setUser] = useState(null);
  const [team, setTeam] = useState(null);
  const [members, setMembers] = useState([]);
  const [pendingResets, setPendingResets] = useState([]);
  const [onlineUserIds, setOnlineUserIds] = useState([]);
  const [money, setMoney] = useState(null);
  const [stats, setStats] = useState(null);
  const [planning, setPlanning] = useState(null);
  const [fieldData, setFieldData] = useState(null);
  const [messages, setMessages] = useState([]);

  const fetchAllData = useCallback(async (tok) => {
    const t = tok || getToken();
    if (!t) return;
    const [meRes, teamRes, moneyRes, statsRes, planRes, fieldRes, msgRes] = await Promise.all([
      apiRequest('/api/auth/me', { token: t }),
      apiRequest('/api/team', { token: t }),
      apiRequest('/api/money', { token: t }),
      apiRequest('/api/stats', { token: t }),
      apiRequest('/api/planning', { token: t }),
      apiRequest('/api/field', { token: t }),
      apiRequest('/api/planning/messages', { token: t }),
    ]);

    setUser(meRes.user);
    setTeam(teamRes.team);
    setMembers(teamRes.members || []);
    setPendingResets(teamRes.pending_resets || []);
    setOnlineUserIds(teamRes.online_user_ids || []);
    setMoney(moneyRes);
    setStats(statsRes);
    setPlanning(planRes);
    setFieldData(fieldRes);
    setMessages(msgRes.messages || []);
  }, []);

  const refreshMoney = useCallback(async () => {
    const res = await apiRequest('/api/money');
    setMoney(res);
  }, []);

  const refreshStats = useCallback(async () => {
    const res = await apiRequest('/api/stats');
    setStats(res);
  }, []);

  const refreshPlanning = useCallback(async () => {
    const res = await apiRequest('/api/planning');
    setPlanning(res);
  }, []);

  const refreshField = useCallback(async () => {
    const res = await apiRequest('/api/field');
    setFieldData(res);
  }, []);

  const refreshMessages = useCallback(async () => {
    const res = await apiRequest('/api/planning/messages');
    setMessages(res.messages || []);
  }, []);

  useEffect(() => {
    if (!token) {
      setBooting(false);
      return;
    }
    let cancelled = false;
    fetchAllData(token)
      .catch(() => {
        if (!cancelled) {
          setToken('');
          setAuthToken('');
          setUser(null);
        }
      })
      .finally(() => {
        if (!cancelled) setBooting(false);
      });
    return () => {
      cancelled = true;
    };
  }, [token, fetchAllData]);

  useEffect(() => {
    if (!token || !user) return;
    const disconnect = createTeamSocket({
      token,
      onStatusChange: setWsStatus,
      onEvent: (evt) => {
        if (!evt || !evt.type) return;
        switch (evt.type) {
          case 'presence':
            setOnlineUserIds(evt.payload?.online_user_ids || []);
            break;
          case 'chat_message':
            if (evt.payload?.message) {
              setMessages((prev) => {
                if (prev.some((m) => m.id === evt.payload.message.id)) return prev;
                return [...prev, evt.payload.message];
              });
            }
            break;
          case 'chat_updated':
            refreshMessages().catch(() => {});
            break;
          case 'money_updated':
            refreshMoney().catch(() => {});
            break;
          case 'stats_updated':
            refreshStats().catch(() => {});
            break;
          case 'planning_updated':
            refreshPlanning().catch(() => {});
            break;
          case 'field_updated':
            refreshField().catch(() => {});
            break;
          case 'squad_updated':
          case 'team_updated':
            fetchAllData(token).catch((err) => {
              if (String(err?.message || '').toLowerCase().includes('unauthorized')) {
                setToken('');
                setAuthToken('');
                setUser(null);
                setTeam(null);
              }
            });
            break;
          default:
            break;
        }
      },
    });
    return disconnect;
  }, [
    token,
    user,
    fetchAllData,
    refreshMoney,
    refreshStats,
    refreshPlanning,
    refreshField,
    refreshMessages,
  ]);

  function handleAuthenticated({ token: newToken, user: newUser, team: newTeam }) {
    setToken(newToken);
    setAuthToken(newToken);
    setUser(newUser);
    setTeam(newTeam);
    setBooting(true);
  }

  function handleLogout() {
    setToken('');
    setAuthToken('');
    setUser(null);
    setTeam(null);
  }

  function navigateTo(tabId) {
    setActiveTab(tabId);
    setMoreOpen(false);
  }

  async function handleQuickRsvp(planId, status) {
    try {
      await apiRequest(`/api/planning/plans/${planId}/rsvp`, {
        method: 'POST',
        body: { status },
      });
      await refreshPlanning();
    } catch (err) {
      alert(err.message);
    }
  }

  if (booting) {
    return (
      <div className="min-h-screen bg-slate-950 flex flex-col items-center justify-center text-slate-300 gap-3">
        <div className="w-10 h-10 rounded-full border-2 border-emerald-500 border-t-transparent animate-spin" />
        <span className="text-sm">Connecting to StrikeBusters Hub...</span>
      </div>
    );
  }

  if (!token || !user) {
    return (
      <div className="min-h-[100dvh] bg-slate-950 relative">
        {apkUpdate && (
          <div className="relative z-20 bg-amber-500/15 border-b border-amber-500/30 px-4 py-2.5 flex items-center justify-between gap-2 text-xs text-amber-200">
            <span className="font-medium">
              App update v{apkUpdate.latest_version_name} available (fixes keyboard &amp; adds updater)
            </span>
            <div className="flex items-center gap-2 shrink-0">
              <a
                href={apkUpdate.download_url}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1 bg-amber-400 text-slate-950 font-bold px-2.5 py-1 rounded-lg"
              >
                <Download className="w-3.5 h-3.5" /> Update
              </a>
              <button
                type="button"
                onClick={() => setApkUpdate(null)}
                className="p-1 text-amber-300 hover:text-white"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          </div>
        )}
        <AuthScreen onAuthenticated={handleAuthenticated} />
      </div>
    );
  }

  const isMoreActive = MOBILE_MORE.some((item) => item.id === activeTab);

  return (
    <div className="min-h-[100dvh] bg-[#070b14] text-slate-100 flex flex-col md:flex-row relative">
      <div className="pointer-events-none fixed inset-x-0 top-0 h-72 bg-[radial-gradient(ellipse_at_top,_rgba(16,185,129,0.09),_transparent_70%)]" />
      {/* Desktop Grouped Sidebar */}
      <aside className="hidden md:flex md:w-64 md:flex-col md:fixed md:inset-y-0 z-20 bg-slate-900 border-r border-slate-800/90 p-4 justify-between">
        <div className="space-y-5 overflow-y-auto pr-1">
          <div className="flex items-center gap-3 px-2">
            <div className="w-10 h-10 rounded-xl bg-emerald-500/15 border border-emerald-500/30 flex items-center justify-center text-emerald-400 shrink-0">
              <Trophy className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <div className="font-bold text-white truncate">{team?.name || 'StrikeBusters'}</div>
              <div className="flex items-center gap-1.5 text-[11px] text-slate-400">
                {wsStatus === 'live' ? (
                  <>
                    <Wifi className="w-3 h-3 text-emerald-400" />
                    <span className="text-emerald-400">Live Sync</span>
                  </>
                ) : (
                  <>
                    <WifiOff className="w-3 h-3 text-amber-400" />
                    <span className="text-amber-400 capitalize">{wsStatus}</span>
                  </>
                )}
              </div>
            </div>
          </div>

          <nav className="space-y-4">
            {SIDEBAR_GROUPS.map((group) => (
              <div key={group.title} className="space-y-1">
                <div className="px-3 text-[10px] font-bold uppercase tracking-wider text-slate-500">
                  {group.title}
                </div>
                {group.items.map((item) => {
                  const Icon = item.icon;
                  const active = activeTab === item.id;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => navigateTo(item.id)}
                      className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-xl text-sm font-medium transition cursor-pointer ${
                        active
                          ? 'bg-emerald-500 text-slate-950 font-semibold shadow-lg shadow-emerald-950/40'
                          : 'text-slate-300 hover:bg-slate-800/70 hover:text-white'
                      }`}
                    >
                      <Icon className="w-4 h-4 shrink-0" />
                      <span>{item.label}</span>
                    </button>
                  );
                })}
              </div>
            ))}
          </nav>
        </div>

        <button
          type="button"
          onClick={() => navigateTo('squad')}
          className="flex items-center gap-3 p-2.5 rounded-xl bg-slate-950/70 border border-slate-800 hover:border-slate-700 text-left transition cursor-pointer"
        >
          <div
            className="w-9 h-9 rounded-lg flex items-center justify-center text-xs font-bold text-slate-950 shrink-0"
            style={{ backgroundColor: user.avatar_color || '#10b981' }}
          >
            {initials(user.name)}
          </div>
          <div className="min-w-0">
            <div className="text-sm font-semibold text-white truncate">{user.name}</div>
            <div className="text-[11px] text-slate-400 capitalize">
              {user.role} &middot; {user.player_role}
            </div>
          </div>
        </button>
      </aside>

      {/* Mobile Header */}
      <header className="md:hidden sticky top-0 z-30 bg-slate-900/95 backdrop-blur border-b border-slate-800 px-4 pb-3 pt-safe flex items-center justify-between">
        <div className="flex items-center gap-2.5 min-w-0">
          <div className="w-8 h-8 rounded-lg bg-emerald-500/15 border border-emerald-500/30 flex items-center justify-center text-emerald-400 shrink-0">
            <Trophy className="w-4 h-4" />
          </div>
          <div className="min-w-0">
            <div className="text-sm font-bold text-white truncate">{team?.name}</div>
            <div className="text-[10px] flex items-center gap-1 text-slate-400">
              <span
                className={`w-1.5 h-1.5 rounded-full ${
                  wsStatus === 'live' ? 'bg-emerald-400' : 'bg-amber-400'
                }`}
              />
              {wsStatus === 'live' ? `${onlineUserIds.length} online · Live` : wsStatus}
            </div>
          </div>
        </div>

        <button
          type="button"
          onClick={() => navigateTo('squad')}
          className="flex items-center gap-2 bg-slate-800/80 border border-slate-700 rounded-full pl-1.5 pr-2.5 py-1 text-xs text-white"
        >
          <span
            className="w-6 h-6 rounded-full flex items-center justify-center text-[10px] font-bold text-slate-950"
            style={{ backgroundColor: user.avatar_color || '#10b981' }}
          >
            {initials(user.name)}
          </span>
          <span className="max-w-20 truncate">{user.name.split(' ')[0]}</span>
        </button>
      </header>

      {/* Main Content */}
      <main className={`flex-1 relative z-10 md:pl-64 md:pb-8 ${isTyping ? 'pb-4' : 'pb-24'}`}>
        <div className="max-w-6xl mx-auto px-4 sm:px-6 py-5 sm:py-6">
          {apkUpdate && (
            <div className="mb-4 rounded-2xl bg-amber-500/15 border border-amber-500/35 p-3.5 flex flex-wrap items-center justify-between gap-3">
              <div>
                <div className="text-sm font-bold text-amber-300">
                  StrikeBusters v{apkUpdate.latest_version_name} App Update Available
                </div>
                <div className="text-xs text-slate-300">
                  Includes Android keyboard fix &amp; 1-tap future update notifications.
                </div>
              </div>
              <div className="flex items-center gap-2">
                <a
                  href={apkUpdate.download_url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 bg-amber-400 hover:bg-amber-300 text-slate-950 font-bold text-xs px-3.5 py-2 rounded-xl"
                >
                  <Download className="w-4 h-4" />
                  Update Now
                </a>
                <button
                  type="button"
                  onClick={() => setApkUpdate(null)}
                  className="p-1.5 text-slate-400 hover:text-white cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>
          )}
          {activeTab === 'overview' && (
            <Dashboard
              user={user}
              team={team}
              members={members}
              onlineUserIds={onlineUserIds}
              money={money}
              stats={stats}
              planning={planning}
              fieldData={fieldData}
              messages={messages}
              onNavigate={navigateTo}
              onRsvp={handleQuickRsvp}
            />
          )}

          {activeTab === 'field' && (
            <PitchFieldPage
              user={user}
              members={members}
              fieldData={fieldData}
              onRefresh={refreshField}
            />
          )}

          {activeTab === 'money' && (
            <MoneyHub user={user} members={members} money={money} onRefresh={refreshMoney} />
          )}

          {activeTab === 'stats' && (
            <StatsHub user={user} members={members} stats={stats} onRefresh={refreshStats} />
          )}

          {activeTab === 'planning' && (
            <PlanningHub
              user={user}
              members={members}
              planning={planning}
              onRefresh={refreshPlanning}
            />
          )}

          {activeTab === 'discussions' && (
            <DiscussionsHub
              user={user}
              onlineUserIds={onlineUserIds}
              messages={messages}
              onRefresh={refreshMessages}
            />
          )}

          {activeTab === 'squad' && (
            <SquadProfile
              user={user}
              team={team}
              members={members}
              pendingResets={pendingResets}
              onlineUserIds={onlineUserIds}
              onRefreshAll={() => fetchAllData(token)}
              onLogout={handleLogout}
            />
          )}

          {activeTab === 'coach' && (
            <CoachPage
              user={user}
              stats={stats}
              onRefreshAll={() => fetchAllData(token)}
            />
          )}
        </div>
      </main>

      {/* Mobile More Drawer */}
      {moreOpen && (
        <div className="md:hidden fixed inset-0 z-50 bg-black/70 backdrop-blur-sm flex items-end">
          <div className="w-full bg-slate-900 border-t border-slate-700 rounded-t-2xl p-4 pb-safe space-y-2">
            <div className="flex items-center justify-between px-1 pb-2 border-b border-slate-800">
              <span className="text-sm font-bold text-white">Club Menu</span>
              <button
                type="button"
                onClick={() => setMoreOpen(false)}
                className="p-1.5 text-slate-400 hover:text-white"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            {MOBILE_MORE.map((item) => {
              const Icon = item.icon;
              const active = activeTab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => navigateTo(item.id)}
                  className={`w-full flex items-center gap-3 px-3.5 py-3 rounded-xl text-sm font-medium ${
                    active
                      ? 'bg-emerald-500 text-slate-950 font-semibold'
                      : 'bg-slate-950/70 border border-slate-800 text-slate-200'
                  }`}
                >
                  <Icon className="w-4 h-4 shrink-0" />
                  <span>{item.label}</span>
                </button>
              );
            })}
          </div>
        </div>
      )}

      {/* Clean 5-Slot Mobile Bottom Nav (auto-hides while typing so keyboard has full room) */}
      {!isTyping && (
        <nav className="md:hidden fixed bottom-0 inset-x-0 z-40 bg-slate-900/95 backdrop-blur border-t border-slate-800 grid grid-cols-5 px-1 pt-1.5 pb-safe">
          {MOBILE_PRIMARY.map((item) => {
            const Icon = item.icon;
            const active = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => navigateTo(item.id)}
                className={`flex flex-col items-center justify-center py-1 rounded-lg text-[10px] font-medium transition ${
                  active ? 'text-emerald-400' : 'text-slate-400'
                }`}
              >
                <Icon className={`w-5 h-5 mb-0.5 ${active ? 'text-emerald-400' : 'text-slate-400'}`} />
                <span>{item.label}</span>
              </button>
            );
          })}
          <button
            type="button"
            onClick={() => setMoreOpen(true)}
            className={`flex flex-col items-center justify-center py-1 rounded-lg text-[10px] font-medium transition ${
              isMoreActive || moreOpen ? 'text-emerald-400' : 'text-slate-400'
            }`}
          >
            <Grid2x2
              className={`w-5 h-5 mb-0.5 ${
                isMoreActive || moreOpen ? 'text-emerald-400' : 'text-slate-400'
              }`}
            />
            <span>More</span>
          </button>
        </nav>
      )}
    </div>
  );
}
