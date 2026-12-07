import React, { useState, useRef, useEffect } from 'react';
import { MessageSquare, Send, Pin, Trash2, Hash } from 'lucide-react';
import { apiRequest } from '../lib/api.js';
import { timeAgo, initials } from '../lib/format.js';

const CHANNELS = [
  { id: 'general', label: 'general', desc: 'Squad banter, announcements & updates' },
  { id: 'match-day', label: 'match-day', desc: 'Carpools, ground location & live updates' },
  { id: 'strategy', label: 'strategy', desc: 'Bowling matchups, batting order & tactics' },
  { id: 'money-talk', label: 'money-talk', desc: 'Turf bookings, UPI checks & expense notes' },
];

export default function DiscussionsHub({ user, onlineUserIds, messages, onRefresh }) {
  const [channel, setChannel] = useState('general');
  const [body, setBody] = useState('');
  const [sending, setSending] = useState(false);
  const bottomRef = useRef(null);

  const isLead = ['captain', 'admin'].includes(user.role);
  const channelMessages = (messages || []).filter((m) => m.channel === channel);
  const pinned = channelMessages.filter((m) => m.is_pinned);
  const currentChannelMeta = CHANNELS.find((c) => c.id === channel);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [channel, channelMessages.length]);

  async function handleSend(e) {
    e.preventDefault();
    if (!body.trim() || sending) return;
    setSending(true);
    try {
      await apiRequest('/api/planning/messages', {
        method: 'POST',
        body: { channel, body: body.trim() },
      });
      setBody('');
      await onRefresh();
    } catch (err) {
      alert(err.message);
    } finally {
      setSending(false);
    }
  }

  async function handlePin(msgId) {
    try {
      await apiRequest(`/api/planning/messages/${msgId}/pin`, { method: 'PATCH' });
      await onRefresh();
    } catch (err) {
      alert(err.message);
    }
  }

  async function handleDelete(msgId) {
    try {
      await apiRequest(`/api/planning/messages/${msgId}`, { method: 'DELETE' });
      await onRefresh();
    } catch (err) {
      alert(err.message);
    }
  }

  return (
    <div className="space-y-4">
      <div>
        <h2 className="text-xl font-bold text-white flex items-center gap-2">
          <MessageSquare className="w-5 h-5 text-emerald-400" />
          Live Cricket Discussions
        </h2>
        <p className="text-xs sm:text-sm text-slate-400">
          Real-time channels synced over the internet for match-day chat, tactics &amp; money talk.
        </p>
      </div>

      {/* Channel Picker */}
      <div className="flex gap-2 overflow-x-auto pb-1">
        {CHANNELS.map((c) => {
          const count = (messages || []).filter((m) => m.channel === c.id).length;
          return (
            <button
              key={c.id}
              type="button"
              onClick={() => setChannel(c.id)}
              className={`shrink-0 inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs sm:text-sm font-medium border transition cursor-pointer ${
                channel === c.id
                  ? 'bg-emerald-500 text-slate-950 border-emerald-400 font-semibold'
                  : 'bg-slate-900 border-slate-800 text-slate-300 hover:border-slate-700'
              }`}
            >
              <Hash className="w-3.5 h-3.5" />
              {c.label}
              <span
                className={`text-[11px] px-1.5 py-0.2 rounded-full ${
                  channel === c.id ? 'bg-slate-950/20 text-slate-950' : 'bg-slate-800 text-slate-400'
                }`}
              >
                {count}
              </span>
            </button>
          );
        })}
      </div>

      {/* Chat Container */}
      <div className="rounded-2xl bg-slate-900 border border-slate-800 flex flex-col h-[calc(100dvh-13.5rem)] min-h-[240px] sm:h-[65vh]">
        <div className="px-4 py-3 border-b border-slate-800 flex items-center justify-between">
          <div>
            <div className="text-sm font-semibold text-white">#{currentChannelMeta?.label}</div>
            <div className="text-xs text-slate-400">{currentChannelMeta?.desc}</div>
          </div>
          {pinned.length > 0 && (
            <span className="text-xs text-amber-300 bg-amber-400/10 border border-amber-400/25 px-2.5 py-1 rounded-full flex items-center gap-1">
              <Pin className="w-3 h-3" /> {pinned.length} pinned
            </span>
          )}
        </div>

        {/* Messages Feed */}
        <div className="flex-1 overflow-y-auto p-4 space-y-3">
          {channelMessages.length === 0 ? (
            <div className="h-full flex items-center justify-center text-sm text-slate-500">
              No messages in #{channel} yet. Start the discussion!
            </div>
          ) : (
            channelMessages.map((msg) => {
              const isMine = msg.user_id === user.id;
              const isOnline = onlineUserIds.includes(msg.user_id);
              const canDelete = isLead || isMine;

              return (
                <div
                  key={msg.id}
                  className={`flex gap-3 rounded-xl p-3 border ${
                    msg.is_pinned
                      ? 'bg-amber-500/5 border-amber-500/25'
                      : isMine
                      ? 'bg-emerald-950/35 border-emerald-500/20'
                      : 'bg-slate-950/60 border-slate-800/80'
                  }`}
                >
                  <div className="relative shrink-0">
                    <div
                      className="w-9 h-9 rounded-xl flex items-center justify-center text-xs font-bold text-slate-950"
                      style={{ backgroundColor: msg.avatar_color || '#10b981' }}
                    >
                      {initials(msg.user_name)}
                    </div>
                    {isOnline && (
                      <span className="absolute -bottom-0.5 -right-0.5 w-2.5 h-2.5 rounded-full bg-emerald-400 border-2 border-slate-900" />
                    )}
                  </div>

                  <div className="flex-1 min-w-0">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <span className="text-sm font-semibold text-white">{msg.user_name}</span>
                        {['captain', 'admin'].includes(msg.user_role) && (
                          <span className="text-[10px] uppercase font-bold px-1.5 py-0.5 rounded bg-emerald-500/15 text-emerald-300">
                            {msg.user_role}
                          </span>
                        )}
                        <span className="text-[11px] text-slate-500">{timeAgo(msg.created_at)}</span>
                      </div>

                      <div className="flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => handlePin(msg.id)}
                          title={msg.is_pinned ? 'Unpin' : 'Pin message'}
                          className={`p-1 rounded hover:bg-slate-800 cursor-pointer ${
                            msg.is_pinned ? 'text-amber-400' : 'text-slate-500 hover:text-slate-300'
                          }`}
                        >
                          <Pin className="w-3.5 h-3.5" />
                        </button>
                        {canDelete && (
                          <button
                            type="button"
                            onClick={() => handleDelete(msg.id)}
                            title="Delete message"
                            className="p-1 rounded text-slate-500 hover:text-rose-400 hover:bg-slate-800 cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>
                    </div>
                    <p className="text-sm text-slate-200 mt-1 whitespace-pre-wrap break-words">
                      {msg.body}
                    </p>
                  </div>
                </div>
              );
            })
          )}
          <div ref={bottomRef} />
        </div>

        {/* Composer */}
        <form
          onSubmit={handleSend}
          className="p-3 border-t border-slate-800 flex items-center gap-2"
        >
          <input
            type="text"
            value={body}
            onChange={(e) => setBody(e.target.value)}
            placeholder={`Message #${channel}...`}
            className="flex-1 bg-slate-950 border border-slate-800 rounded-xl px-3.5 py-2.5 text-sm text-white placeholder:text-slate-500 focus:outline-none focus:border-emerald-500"
          />
          <button
            type="submit"
            disabled={sending || !body.trim()}
            className="bg-emerald-500 hover:bg-emerald-400 disabled:opacity-50 text-slate-950 font-semibold px-4 py-2.5 rounded-xl flex items-center gap-1.5 text-sm transition cursor-pointer"
          >
            <Send className="w-4 h-4" />
            <span className="hidden sm:inline">Send</span>
          </button>
        </form>
      </div>
    </div>
  );
}
