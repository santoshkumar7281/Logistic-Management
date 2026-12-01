import { useEffect, useRef, useState } from 'react';
import { Client } from '@stomp/stompjs';
import SockJS from 'sockjs-client';
import { TOKEN_KEYS } from '../services/api';

const WS_URL = import.meta.env.VITE_WS_BASE_URL || '/ws';

/**
 * Connects to Spring Boot STOMP WebSocket broker (`destinations`: [{ topic, onMessage }])
 * and automatically runs `onPollFallback` every `pollIntervalMs` whenever the live
 * socket is unavailable or disconnected.
 */
export function useRealtimeSocket({
  enabled = true,
  destinations = [],
  onPollFallback = null,
  pollIntervalMs = 12000,
}) {
  const [connected, setConnected] = useState(false);
  const subsRef = useRef(destinations);
  subsRef.current = destinations;

  const pollRef = useRef(onPollFallback);
  pollRef.current = onPollFallback;

  useEffect(() => {
    if (!enabled) {
      setConnected(false);
      return undefined;
    }

    const token = localStorage.getItem(TOKEN_KEYS.ACCESS);
    const client = new Client({
      webSocketFactory: () => new SockJS(WS_URL),
      connectHeaders: token ? { Authorization: `Bearer ${token}` } : {},
      reconnectDelay: 6000,
      debug: () => {},
      onConnect: () => {
        setConnected(true);
        subsRef.current.forEach(({ topic, onMessage }) => {
          if (!topic || !onMessage) return;
          client.subscribe(topic, (frame) => {
            try {
              onMessage(JSON.parse(frame.body));
            } catch {
              onMessage(frame.body);
            }
          });
        });
      },
      onDisconnect: () => setConnected(false),
      onStompError: () => setConnected(false),
      onWebSocketClose: () => setConnected(false),
    });

    try {
      client.activate();
    } catch {
      setConnected(false);
    }

    return () => {
      setConnected(false);
      try {
        client.deactivate();
      } catch {
        // Ignore teardown errors in test environments
      }
    };
  }, [enabled, JSON.stringify(destinations.map((d) => d.topic))]);

  // Reliable HTTP polling fallback when WebSocket is disconnected
  useEffect(() => {
    if (!enabled || connected || !pollRef.current) return undefined;
    const timer = setInterval(() => {
      if (pollRef.current) {
        pollRef.current();
      }
    }, pollIntervalMs);
    return () => clearInterval(timer);
  }, [enabled, connected, pollIntervalMs]);

  return { connected };
}

