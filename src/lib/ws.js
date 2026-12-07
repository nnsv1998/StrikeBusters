import { getServerUrl } from './api.js';

export function createTeamSocket({ token, onEvent, onStatusChange }) {
  let ws = null;
  let closedByClient = false;
  let reconnectTimer = null;
  let pingTimer = null;

  function buildWsUrl() {
    const base = getServerUrl();
    if (base) {
      const wsBase = base.replace(/^https:\/\//i, 'wss://').replace(/^http:\/\//i, 'ws://');
      return `${wsBase}/ws?token=${encodeURIComponent(token)}`;
    }
    const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
    return `${protocol}//${window.location.host}/ws?token=${encodeURIComponent(token)}`;
  }

  function connect() {
    if (closedByClient || !token) return;
    const url = buildWsUrl();

    onStatusChange?.('connecting');
    ws = new WebSocket(url);

    ws.onopen = () => {
      onStatusChange?.('live');
      pingTimer = setInterval(() => {
        if (ws && ws.readyState === WebSocket.OPEN) {
          ws.send(JSON.stringify({ type: 'ping' }));
        }
      }, 25000);
    };

    ws.onmessage = (event) => {
      try {
        const parsed = JSON.parse(event.data);
        onEvent?.(parsed);
      } catch {
        // Ignore invalid frame
      }
    };

    ws.onclose = () => {
      clearInterval(pingTimer);
      if (!closedByClient) {
        onStatusChange?.('reconnecting');
        reconnectTimer = setTimeout(connect, 2500);
      } else {
        onStatusChange?.('offline');
      }
    };

    ws.onerror = () => {
      ws?.close();
    };
  }

  connect();

  return () => {
    closedByClient = true;
    clearTimeout(reconnectTimer);
    clearInterval(pingTimer);
    if (ws) ws.close();
  };
}
