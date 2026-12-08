import { WebSocketServer } from 'ws';
import { authenticateUserFromToken } from './auth.js';

const teamSockets = new Map(); // teamId -> Set<WebSocket>
let wss = null;

export function setupWebSocket(server) {
  wss = new WebSocketServer({ server, path: '/ws' });

  wss.on('connection', async (ws, req) => {
    try {
      const url = new URL(req.url, 'http://localhost');
      const token = url.searchParams.get('token') || '';
      const user = await authenticateUserFromToken(token);

      if (!user) {
        ws.close(4001, 'Unauthorized');
        return;
      }

      ws.user = user;
      if (!teamSockets.has(user.team_id)) {
        teamSockets.set(user.team_id, new Set());
      }
      teamSockets.get(user.team_id).add(ws);

      ws.send(
        JSON.stringify({
          type: 'connected',
          payload: {
            user_id: user.id,
            team_id: user.team_id,
            online_count: getOnlineUserIds(user.team_id).length,
          },
        })
      );

      broadcastToTeam(user.team_id, 'presence', {
        online_user_ids: getOnlineUserIds(user.team_id),
      });

      ws.on('message', (raw) => {
        try {
          const msg = JSON.parse(raw.toString());
          if (msg.type === 'ping') {
            ws.send(JSON.stringify({ type: 'pong', ts: Date.now() }));
          }
        } catch {
          // Ignore malformed client frames
        }
      });

      ws.on('close', () => {
        const set = teamSockets.get(user.team_id);
        if (set) {
          set.delete(ws);
          if (set.size === 0) {
            teamSockets.delete(user.team_id);
          }
        }
        broadcastToTeam(user.team_id, 'presence', {
          online_user_ids: getOnlineUserIds(user.team_id),
        });
      });
    } catch {
      ws.close(4000, 'Bad connection');
    }
  });

  return wss;
}

export function getOnlineUserIds(teamId) {
  const set = teamSockets.get(teamId);
  if (!set) return [];
  const ids = new Set();
  for (const client of set) {
    if (client.readyState === 1 && client.user) {
      ids.add(client.user.id);
    }
  }
  return [...ids];
}

export function broadcastToTeam(teamId, type, payload = {}) {
  const set = teamSockets.get(teamId);
  if (!set) return;
  const frame = JSON.stringify({ type, payload, ts: Date.now() });
  for (const client of set) {
    if (client.readyState === 1) {
      client.send(frame);
    }
  }
}

export function disconnectUserFromTeam(teamId, userId, reason = 'Account removed') {
  const set = teamSockets.get(teamId);
  if (!set) return;
  for (const client of [...set]) {
    if (client.user?.id === userId) {
      set.delete(client);
      try {
        client.close(4001, reason);
      } catch {
        // Ignore socket close error
      }
    }
  }
}
