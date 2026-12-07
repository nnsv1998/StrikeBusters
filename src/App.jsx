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
  Menu,
} from 'lucide-react';
import { apiRequest, getToken, setToken } from './lib/api.js';
import { createTeamSocket } from './lib/ws.js';
import { initials } from './lib/format.js';
import AuthScreen from './components/AuthScreen.jsx';
import Dashboard from './components/Dashboard.jsx';
import MoneyHub from './components/MoneyHub.jsx';
import StatsHub from './components/StatsHub.jsx';
import PlanningHub from './components/PlanningHub.jsx';
import DiscussionsHub from './components/DiscussionsHub.jsx';
import SquadProfile from './components/SquadProfile.jsx';

const NAV_ITEMS = [
  { id: 'overview', label: 'Overview', short: 'Home', icon: LayoutDashboard },
  { id: 'money', label: 'Money & Splits', short: 'Money', icon: IndianRupee },
  { id: 'stats', label: 'Cricket Stats', short: 'Stats', icon: Trophy },
  { id: 'planning', label: 'Match Planning', short: 'Plan', icon: Calendar },
  { id: 'discussions', label: 'Discussions', short: 'Chat', icon: MessageSquare },
  { id: 'squad', label: 'Squad & Profile', short: 'Squad', icon: Users },
];

export default function App() {
  const [token, setAuthToken] = useState(() => getToken());
  const [booting, setBooting] = useState(Boolean(getToken()));
  const [activeTab, setActiveTab] = useState('overview');
  const [wsStatus, setWsStatus] = useState('connecting');

  const [user, setUser] = useState(null);
  const [team, setTeam] = useState(null);
  const [members, setMembers] = useState([]);
  const [onlineUserIds, setOnlineUserIds] = useState([]);
  const [money, setMoney] = useState(null);
  const [stats, setStats] = useState(null);
  const [planning, setPlanning] = useState(null);
  const [messages, setMessages] = useState([]);

  const fetchAllData = useCallback(async (tok) => {
    const t = tok || getToken();
    if (!t) return;
    const [meRes, teamRes, moneyRes, statsRes, planRes, msgRes] = await Promise.all([
      apiRequest('/api/auth/me', { token: t }),
      apiRequest('/api/team', { token: t }),
      apiRequest('/api/money', { token: t }),
      apiRequest('/api/stats', { token: t }),
      apiRequest('/api/planning', { token: t }),
      apiRequest('/api/planning/messages', { token: t }),
    ]);

    setUser(meRes.user);
    setTeam(teamRes.team);
    setMembers(teamRes.members || []);
    setOnlineUserIds(teamRes.online_user_ids || []);
    setMoney(moneyRes);
    setStats(statsRes);
    setPlanning(planRes);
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

  const refreshMessages = useCallback(async () => {
    const res = await apiRequest('/api/planning/messages');
    setMessages(res.messages || []);
  }, []);

  const refreshTeam = useCallback(async () => {
    const res = await apiRequest('/api/team');
    setTeam(res.team);
    setMembers(res.members || []);
    setOnlineUserIds(res.online_user_ids || []);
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
          case 'squad_updated':
          case 'team_updated':
            fetchAllData(token).catch(() => {});
            break;
          default:
            break;
        }
      },
    });
    return disconnect;
  }, [token, user, fetchAllData, refreshMoney, refreshStats, refreshPlanning, refreshMessages]);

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
    return <AuthScreen onAuthenticated={handleAuthenticated} />;
  }

  return (
    <div className="min-h-screen bg-slate-950 text-slate-100 flex flex-col md:flex-row">
      {/* Desktop Sidebar */}
      <aside className="hidden md:flex md:w-64 md:flex-col md:fixed md:inset-y-0 bg-slate-900/95 border-r border-slate-800 p-4 justify-between">
        <div className="space-y-6">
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

          <nav className="space-y-1">
            {NAV_ITEMS.map((item) => {
              const Icon = item.icon;
              const active = activeTab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setActiveTab(item.id)}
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
          </nav>
        </div>

        <button
          type="button"
          onClick={() => setActiveTab('squad')}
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
      <header className="md:hidden sticky top-0 z-30 bg-slate-900/95 backdrop-blur border-b border-slate-800 px-4 py-3 flex items-center justify-between">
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
          onClick={() => setActiveTab('squad')}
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
      <main className="flex-1 md:pl-64 pb-24 md:pb-8">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 py-5 sm:py-6">
          {activeTab === 'overview' && (
            <Dashboard
              user={user}
              team={team}
              members={members}
              onlineUserIds={onlineUserIds}
              money={money}
              stats={stats}
              planning={planning}
              messages={messages}
              onNavigate={setActiveTab}
              onRsvp={handleQuickRsvp}
            />
          )}

          {activeTab === 'money' && (
            <MoneyHub
              user={user}
              members={members}
              money={money}
              onRefresh={refreshMoney}
            />
          )}

          {activeTab === 'stats' && (
            <StatsHub
              user={user}
              members={members}
              stats={stats}
              onRefresh={refreshStats}
            />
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
              onlineUserIds={onlineUserIds}
              onRefreshAll={() => fetchAllData(token)}
              onLogout={handleLogout}
            />
          )}
        </div>
      </main>

      {/* Mobile Bottom Nav */}
      <nav className="md:hidden fixed bottom-0 inset-x-0 z-40 bg-slate-900/95 backdrop-blur border-t border-slate-800 grid grid-cols-6 px-1 pt-1.5 pb-safe">
        {NAV_ITEMS.map((item) => {
          const Icon = item.icon;
          const active = activeTab === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => setActiveTab(item.id)}
              className={`flex flex-col items-center justify-center py-1 rounded-lg text-[10px] font-medium transition ${
                active ? 'text-emerald-400' : 'text-slate-400'
              }`}
            >
              <Icon className={`w-5 h-5 mb-0.5 ${active ? 'text-emerald-400' : 'text-slate-400'}`} />
              <span>{item.short}</span>
            </button>
          );
        })}
      </nav>
    </div>
  );
}
