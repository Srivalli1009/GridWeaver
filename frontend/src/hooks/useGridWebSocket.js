import { useEffect, useRef, useState } from 'react';

function resolveWebSocketUrl() {
  if (import.meta.env.VITE_WS_URL) {
    return import.meta.env.VITE_WS_URL;
  }
  const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
  return `${protocol}//${window.location.host}/ws/grid`;
}

export function useGridWebSocket(onMessage) {
  const [connected, setConnected] = useState(false);
  const [lastMessageAt, setLastMessageAt] = useState(null);
  const handlerRef = useRef(onMessage);

  useEffect(() => {
    handlerRef.current = onMessage;
  }, [onMessage]);

  useEffect(() => {
    let ws = null;
    let reconnectTimer = null;
    let unmounted = false;
    let attempt = 0;

    function connect() {
      if (unmounted) return;
      const url = resolveWebSocketUrl();
      try {
        ws = new WebSocket(url);
      } catch {
        scheduleReconnect();
        return;
      }

      ws.onopen = () => {
        if (unmounted) return;
        attempt = 0;
        setConnected(true);
      };

      ws.onmessage = (event) => {
        if (unmounted) return;
        try {
          const parsed = JSON.parse(event.data);
          setLastMessageAt(parsed.timestamp || new Date().toISOString());
          handlerRef.current?.(parsed);
        } catch {
          // Ignore malformed frame
        }
      };

      ws.onclose = () => {
        if (unmounted) return;
        setConnected(false);
        scheduleReconnect();
      };

      ws.onerror = () => {
        if (ws && ws.readyState === WebSocket.OPEN) {
          ws.close();
        }
      };
    }

    function scheduleReconnect() {
      if (unmounted) return;
      const delay = Math.min(5000, 1000 * Math.pow(1.5, attempt));
      attempt += 1;
      reconnectTimer = setTimeout(connect, delay);
    }

    connect();

    return () => {
      unmounted = true;
      if (reconnectTimer) clearTimeout(reconnectTimer);
      if (ws) ws.close();
    };
  }, []);

  return { connected, lastMessageAt };
}
