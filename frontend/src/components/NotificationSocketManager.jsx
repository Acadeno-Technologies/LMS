import { useEffect, useRef } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { useAuth } from '../context/AuthContext';
import { getWsUrl } from '../api';

export default function NotificationSocketManager() {
  const { user } = useAuth();
  const queryClient = useQueryClient();
  const wsRef = useRef(null);
  const reconnectTimerRef = useRef(null);

  useEffect(() => {
    const token = localStorage.getItem('access_token');
    if (!user || !token) return;

    let unmounted = false;
    let consecutiveRejects = 0;

    const emitWsStatus = (connected) => {
      window.dispatchEvent(new CustomEvent('acadeno:ws-status', { detail: connected }));
    };

    const connectWebSocket = () => {
      const currentToken = localStorage.getItem('access_token');
      if (!currentToken || unmounted) return;

      // Pass JWT via WebSocket subprotocol header so it never appears in the URL, browser console, or access logs
      const wsUrl = getWsUrl('/ws/notifications/');
      const ws = new WebSocket(wsUrl, ['acadeno-jwt', currentToken]);
      let opened = false;
      wsRef.current = ws;

      ws.onopen = () => {
        opened = true;
        consecutiveRejects = 0;
        if (!unmounted) emitWsStatus(true);
      };

      ws.onmessage = (event) => {
        try {
          const data = JSON.parse(event.data);
          if (data.type === 'connection_established' || data.type === 'unread_count') {
            if (typeof data.unread_count === 'number') {
              queryClient.setQueryData(['notifications'], (prev) =>
                prev ? { ...prev, unread_count: data.unread_count } : prev
              );
            }
          } else if (data.type === 'notification' && data.notification) {
            const incoming = data.notification;
            queryClient.setQueryData(['notifications'], (prev) => {
              const prevResults = Array.isArray(prev?.results) ? prev.results : [];
              const nextResults = [incoming, ...prevResults.filter((n) => n.id !== incoming.id)].slice(0, 40);
              const nextUnread =
                typeof data.unread_count === 'number'
                  ? data.unread_count
                  : (prev?.unread_count || 0) + 1;
              return { ...(prev || {}), results: nextResults, unread_count: nextUnread };
            });
            if (incoming.category === 'student_verification') {
              queryClient.invalidateQueries({ queryKey: ['students'] });
              queryClient.invalidateQueries({ queryKey: ['mentor-dashboard'] });
              queryClient.invalidateQueries({ queryKey: ['trainer-attendance'] });
              queryClient.invalidateQueries({ queryKey: ['admin-dashboard'] });
              queryClient.invalidateQueries({ queryKey: ['admin-trainers'] });
            }
            window.dispatchEvent(new CustomEvent('acadeno:notification', { detail: incoming }));
          }
        } catch {
          // Ignore malformed frame
        }
      };

      ws.onclose = async (event) => {
        if (unmounted) return;
        emitWsStatus(false);
        if (event?.code === 4001 || event?.code === 1000) return;

        if (!opened) {
          consecutiveRejects += 1;
          if (consecutiveRejects === 1) {
            await queryClient.refetchQueries({ queryKey: ['notifications'] });
            if (!unmounted && localStorage.getItem('access_token')) {
              reconnectTimerRef.current = setTimeout(connectWebSocket, 1000);
            }
            return;
          }
          if (consecutiveRejects >= 2) return;
        }

        reconnectTimerRef.current = setTimeout(connectWebSocket, 5000);
      };

      ws.onerror = () => {
        ws.close();
      };
    };

    const connectTimer = setTimeout(connectWebSocket, 0);

    return () => {
      unmounted = true;
      clearTimeout(connectTimer);
      if (reconnectTimerRef.current) clearTimeout(reconnectTimerRef.current);
      if (wsRef.current) wsRef.current.close();
      emitWsStatus(false);
    };
  }, [user, queryClient]);

  return null;
}
