import React, { useState, useEffect, useRef } from 'react';
import { useNavigate } from 'react-router-dom';
import { useQueryClient } from '@tanstack/react-query';
import { Bell, CheckCheck, X, Volume2, VolumeX } from 'lucide-react';
import { fetchWithAuth } from '../api';
import { useNotifications } from '../hooks/useQueries';

export default function NotificationBell() {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const { data: queriedNotifs } = useNotifications();
  const [open, setOpen] = useState(false);
  const [notifications, setNotifications] = useState([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const [toast, setToast] = useState(null);
  const [alertModal, setAlertModal] = useState(null);
  const [wsConnected, setWsConnected] = useState(false);
  const [muted, setMuted] = useState(() => localStorage.getItem('notif_muted') === 'true');
  const mutedRef = useRef(muted);
  const audioCtxRef = useRef(null);
  const dropdownRef = useRef(null);
  const wsRef = useRef(null);
  const reconnectTimerRef = useRef(null);
  const notifInFlightRef = useRef(false);
  const lastNotifFetchRef = useRef(0);

  useEffect(() => {
    mutedRef.current = muted;
    localStorage.setItem('notif_muted', String(muted));
  }, [muted]);

  // Sync browser tab title & browser favicon badge with unreadCount
  useEffect(() => {
    document.title = unreadCount > 0 ? `(${unreadCount}) Acadeno LMS` : 'Acadeno LMS';

    try {
      const canvas = document.createElement('canvas');
      canvas.width = 64;
      canvas.height = 64;
      const ctx = canvas.getContext('2d');
      if (!ctx) return;

      // Base Acadeno violet rounded icon
      ctx.fillStyle = '#7C4DD6';
      ctx.beginPath();
      ctx.roundRect(4, 4, 56, 56, 14);
      ctx.fill();

      // White 'A' monogram
      ctx.fillStyle = '#FFFFFF';
      ctx.font = 'bold 34px sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('A', 32, 34);

      // Red unread badge on top-right of browser icon
      if (unreadCount > 0) {
        const label = unreadCount > 99 ? '99+' : String(unreadCount);
        ctx.fillStyle = '#DC2626';
        ctx.beginPath();
        ctx.arc(48, 16, 15, 0, Math.PI * 2);
        ctx.fill();
        ctx.lineWidth = 3;
        ctx.strokeStyle = '#FFFFFF';
        ctx.stroke();

        ctx.fillStyle = '#FFFFFF';
        ctx.font = label.length > 2 ? 'bold 12px sans-serif' : 'bold 16px sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(label, 48, 17);
      }

      let link = document.querySelector("link[rel~='icon']");
      if (!link) {
        link = document.createElement('link');
        link.rel = 'icon';
        document.head.appendChild(link);
      }
      link.type = 'image/png';
      link.href = canvas.toDataURL('image/png');
    } catch {
      // Fallback safely if canvas is unavailable
    }
  }, [unreadCount]);

  const playNotificationSound = () => {
    if (mutedRef.current) return;
    try {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (!AudioCtx) return;
      if (!audioCtxRef.current) {
        audioCtxRef.current = new AudioCtx();
      }
      const ctx = audioCtxRef.current;
      if (ctx.state === 'suspended') {
        ctx.resume().catch(() => {});
      }

      const now = ctx.currentTime;
      const playTone = (freq, startOffset, duration) => {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(freq, now + startOffset);
        gain.gain.setValueAtTime(0.001, now + startOffset);
        gain.gain.exponentialRampToValueAtTime(0.14, now + startOffset + 0.02);
        gain.gain.exponentialRampToValueAtTime(0.001, now + startOffset + duration);
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start(now + startOffset);
        osc.stop(now + startOffset + duration);
      };

      // Pleasant two-tone chime (A5 -> D6)
      playTone(880, 0, 0.16);
      playTone(1174.66, 0.12, 0.24);
    } catch {
      // Ignore if browser blocks audio before interaction
    }
  };

  // Unlock AudioContext on first user interaction
  useEffect(() => {
    const unlock = () => {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (AudioCtx && !audioCtxRef.current) {
        audioCtxRef.current = new AudioCtx();
      }
      if (audioCtxRef.current?.state === 'suspended') {
        audioCtxRef.current.resume().catch(() => {});
      }
    };
    window.addEventListener('pointerdown', unlock, { once: true });
    window.addEventListener('keydown', unlock, { once: true });
    return () => {
      window.removeEventListener('pointerdown', unlock);
      window.removeEventListener('keydown', unlock);
    };
  }, []);

  const loadNotifications = async (force = false) => {
    const now = Date.now();
    if (notifInFlightRef.current) return;
    if (!force && now - lastNotifFetchRef.current < 1500) return;

    notifInFlightRef.current = true;
    lastNotifFetchRef.current = now;
    try {
      if (force) {
        await queryClient.refetchQueries({ queryKey: ['notifications'] });
      } else {
        await queryClient.ensureQueryData({
          queryKey: ['notifications'],
          queryFn: ({ signal }) => fetchWithAuth('/api/notifications/', { signal }),
          staleTime: 60 * 1000,
        });
      }
    } catch {
      // Non-critical if user is logging out
    } finally {
      notifInFlightRef.current = false;
    }
  };

  useEffect(() => {
    if (queriedNotifs && Array.isArray(queriedNotifs.results)) {
      setNotifications(queriedNotifs.results);
      setUnreadCount(queriedNotifs.unread_count || 0);
    }
  }, [queriedNotifs]);

  useEffect(() => {
    const onNotif = (e) => {
      const incoming = e.detail;
      if (!incoming) return;
      setToast(incoming);
      playNotificationSound();
      if ('Notification' in window && window.Notification.permission === 'granted') {
        try {
          new window.Notification(incoming.title, { body: incoming.message });
        } catch {
          // Ignore if OS blocks notification
        }
      }
      setTimeout(() => {
        setToast((curr) => (curr?.id === incoming.id ? null : curr));
      }, 5000);
    };
    const onWsStatus = (e) => {
      setWsConnected(Boolean(e.detail));
    };
    window.addEventListener('acadeno:notification', onNotif);
    window.addEventListener('acadeno:ws-status', onWsStatus);
    return () => {
      window.removeEventListener('acadeno:notification', onNotif);
      window.removeEventListener('acadeno:ws-status', onWsStatus);
    };
  }, []);

  // Close dropdown on outside click
  useEffect(() => {
    const handleOutside = (e) => {
      if (dropdownRef.current && !dropdownRef.current.contains(e.target)) {
        setOpen(false);
      }
    };
    document.addEventListener('mousedown', handleOutside);
    return () => document.removeEventListener('mousedown', handleOutside);
  }, []);

  const markNotificationRead = async (notif) => {
    try {
      if (!notif.is_read) {
        const res = await fetchWithAuth(`/api/notifications/${notif.id}/read/`, { method: 'POST' });
        setNotifications((prev) => prev.map((n) => (n.id === notif.id ? { ...n, is_read: true } : n)));
        if (typeof res?.unread_count === 'number') {
          setUnreadCount(res.unread_count);
        } else {
          setUnreadCount((c) => Math.max(0, c - 1));
        }
        queryClient.invalidateQueries({ queryKey: ['notifications'] });
      }
    } catch {
      // Ignore
    }
  };

  const resolveNotificationLink = (notif) => {
    if (!notif) return null;
    const text = `${notif.title || ''} ${notif.message || ''}`.toLowerCase();
    if (
      notif.category === 'student_verification' ||
      text.includes('pending verification') ||
      text.includes('enrollment verification') ||
      (text.includes('enroll') && text.includes('student') && !text.includes('approved'))
    ) {
      if (notif.link && notif.link.includes('highlight=')) {
        return notif.link;
      }
      const match = (notif.message || '').match(/submitted\s+(.+?)\s+for enrollment/i);
      const studentName = match ? match[1].trim() : '';
      return studentName
        ? `/students?status=pending_verification&highlightName=${encodeURIComponent(studentName)}`
        : '/students?status=pending_verification';
    }
    return notif.link || null;
  };

  const handleMarkRead = async (notif) => {
    await markNotificationRead(notif);
    setOpen(false);
    const targetLink = resolveNotificationLink(notif);
    if (targetLink) {
      navigate(targetLink);
    } else {
      setAlertModal(notif);
    }
  };

  const handleMarkAllRead = async () => {
    try {
      await fetchWithAuth('/api/notifications/read-all/', { method: 'POST' });
      setNotifications((prev) => prev.map((n) => ({ ...n, is_read: true })));
      setUnreadCount(0);
      queryClient.invalidateQueries({ queryKey: ['notifications'] });
    } catch {
      // Ignore
    }
  };

  return (
    <>
      <div ref={dropdownRef} style={{ position: 'relative', display: 'flex', alignItems: 'center' }}>
        <button
          type="button"
          onClick={() => {
            setOpen((prev) => !prev);
            if (!open) loadNotifications();
            if ('Notification' in window && window.Notification.permission === 'default') {
              window.Notification.requestPermission().catch(() => {});
            }
          }}
          title={wsConnected ? 'Notifications (Live Connected)' : 'Notifications'}
          aria-label="Notifications"
          style={{
            position: 'relative',
            width: 40,
            height: 40,
            borderRadius: 12,
            border: '1px solid var(--line)',
            background: open ? 'var(--accent-soft)' : 'var(--surface-2)',
            color: open ? 'var(--accent)' : 'var(--ink)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            cursor: 'pointer',
            transition: 'all 0.15s ease',
          }}
        >
          <Bell size={18} />
          {unreadCount > 0 && (
            <span
              style={{
                position: 'absolute',
                top: -5,
                right: -5,
                minWidth: 18,
                height: 18,
                padding: '0 5px',
                borderRadius: 999,
                background: '#dc2626',
                color: '#fff',
                fontSize: 10,
                fontWeight: 800,
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                border: '2px solid #fff',
              }}
            >
              {unreadCount > 99 ? '99+' : unreadCount}
            </span>
          )}
          <span
            style={{
              position: 'absolute',
              bottom: 4,
              right: 4,
              width: 6,
              height: 6,
              borderRadius: '50%',
              background: wsConnected ? '#16a34a' : '#9ca3af',
            }}
          />
        </button>

        {open && (
          <div
            style={{
              position: 'absolute',
              top: 48,
              right: -40,
              width: 'min(340px, calc(100vw - 24px))',
              maxHeight: '75vh',
              background: 'var(--surface)',
              border: '1px solid var(--line)',
              borderRadius: 16,
              boxShadow: '0 16px 40px rgba(31, 26, 51, 0.16)',
              zIndex: 1200,
              display: 'flex',
              flexDirection: 'column',
              overflow: 'hidden',
            }}
          >
            <div
              style={{
                padding: '12px 16px',
                background: 'var(--surface-2)',
                borderBottom: '1px solid var(--line)',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
              }}
            >
              <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                <b style={{ fontSize: 14, color: 'var(--ink)' }}>Notifications</b>
                {unreadCount > 0 && (
                  <span
                    style={{
                      fontSize: 11,
                      fontWeight: 700,
                      padding: '2px 7px',
                      borderRadius: 10,
                      background: 'var(--accent-soft)',
                      color: 'var(--accent)',
                    }}
                  >
                    {unreadCount} new
                  </span>
                )}
              </div>
              <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                <button
                  type="button"
                  onClick={() => setMuted((m) => !m)}
                  title={muted ? 'Unmute notification sound' : 'Mute notification sound'}
                  style={{
                    background: 'none',
                    border: 'none',
                    color: muted ? 'var(--muted)' : 'var(--accent)',
                    cursor: 'pointer',
                    display: 'inline-flex',
                    alignItems: 'center',
                    padding: 2,
                  }}
                >
                  {muted ? <VolumeX size={15} /> : <Volume2 size={15} />}
                </button>
                {unreadCount > 0 && (
                  <button
                    type="button"
                    onClick={handleMarkAllRead}
                    style={{
                      background: 'none',
                      border: 'none',
                      color: 'var(--accent)',
                      fontSize: 12,
                      fontWeight: 600,
                      cursor: 'pointer',
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: 4,
                    }}
                  >
                    <CheckCheck size={13} /> Mark all read
                  </button>
                )}
              </div>
            </div>

            <div style={{ overflowY: 'auto', flex: 1 }}>
              {notifications.length === 0 ? (
                <div style={{ padding: 28, textAlign: 'center', color: 'var(--muted)', fontSize: 13 }}>
                  No notifications yet.
                </div>
              ) : (
                notifications.slice(0, 5).map((n) => (
                  <div
                    key={n.id}
                    onClick={() => handleMarkRead(n)}
                    style={{
                      padding: '12px 16px',
                      borderBottom: '1px solid var(--line)',
                      background: n.is_read ? 'var(--surface)' : 'var(--surface-2)',
                      cursor: 'pointer',
                      display: 'flex',
                      gap: 10,
                      alignItems: 'flex-start',
                    }}
                  >
                    <span
                      style={{
                        width: 8,
                        height: 8,
                        borderRadius: '50%',
                        marginTop: 5,
                        flexShrink: 0,
                        background: n.is_read ? 'transparent' : 'var(--accent)',
                      }}
                    />
                    <div style={{ flex: 1, minWidth: 0 }}>
                      <div style={{ fontSize: 13, fontWeight: n.is_read ? 600 : 700, color: 'var(--ink)' }}>
                        {n.title}
                      </div>
                      <div style={{ fontSize: 12, color: 'var(--muted)', marginTop: 2, lineHeight: 1.35 }}>
                        {n.message}
                      </div>
                      {n.created_at && (
                        <div style={{ fontSize: 10, color: 'var(--muted)', marginTop: 4 }}>
                          {new Date(n.created_at).toLocaleString()}
                        </div>
                      )}
                    </div>
                  </div>
                ))
              )}
            </div>
          </div>
        )}
      </div>

      {/* LIVE TOP NOTIFICATION BANNER WHEN REAL-TIME NOTIFICATION ARRIVES */}
      {toast && (
        <div
          onClick={() => {
            const target = toast;
            setToast(null);
            handleMarkRead(target);
          }}
          style={{
            position: 'fixed',
            top: 18,
            left: '50%',
            transform: 'translateX(-50%)',
            width: 400,
            maxWidth: '92vw',
            background: 'var(--surface)',
            border: '1.5px solid var(--accent)',
            borderRadius: 14,
            padding: '13px 16px',
            boxShadow: '0 14px 36px rgba(106, 60, 196, 0.24)',
            zIndex: 1350,
            cursor: 'pointer',
            display: 'flex',
            gap: 12,
            alignItems: 'center',
          }}
        >
          <div
            style={{
              width: 32,
              height: 32,
              borderRadius: 10,
              background: 'var(--accent-soft)',
              color: 'var(--accent)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              flexShrink: 0,
            }}
          >
            <Bell size={16} />
          </div>
          <div style={{ flex: 1, minWidth: 0 }}>
            <div style={{ fontSize: 13, fontWeight: 700, color: 'var(--ink)' }}>{toast.title}</div>
            <div style={{ fontSize: 12, color: 'var(--muted)', marginTop: 2 }}>{toast.message}</div>
          </div>
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              setToast(null);
            }}
            style={{
              background: 'none',
              border: 'none',
              color: 'var(--muted)',
              cursor: 'pointer',
              padding: 2,
            }}
          >
            <X size={14} />
          </button>
        </div>
      )}

      {/* NOTIFICATION MESSAGE MODAL ALERT */}
      {alertModal && (
        <div
          style={{
            position: 'fixed',
            inset: 0,
            background: 'rgba(15, 23, 42, 0.45)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            zIndex: 1400,
            padding: 20,
            backdropFilter: 'blur(3px)',
          }}
          onClick={() => {
            markNotificationRead(alertModal);
            setAlertModal(null);
          }}
        >
          <div
            style={{
              background: 'var(--surface)',
              borderRadius: 18,
              width: '100%',
              maxWidth: 440,
              border: '1.5px solid var(--accent)',
              boxShadow: '0 24px 56px rgba(106, 60, 196, 0.28)',
              overflow: 'hidden',
            }}
            onClick={(e) => e.stopPropagation()}
          >
            <div
              style={{
                padding: '16px 20px',
                background: 'var(--accent-soft)',
                borderBottom: '1px solid var(--line)',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                gap: 12,
              }}
            >
              <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                <div
                  style={{
                    width: 34,
                    height: 34,
                    borderRadius: 10,
                    background: 'var(--accent)',
                    color: '#fff',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                  }}
                >
                  <Bell size={17} />
                </div>
                <div>
                  <span
                    style={{
                      fontSize: 10,
                      fontWeight: 800,
                      textTransform: 'uppercase',
                      letterSpacing: '0.06em',
                      color: 'var(--accent)',
                      display: 'block',
                    }}
                  >
                    {(alertModal.category || 'Notification').replace(/_/g, ' ')}
                  </span>
                  <b style={{ fontSize: 15, color: 'var(--ink)' }}>{alertModal.title}</b>
                </div>
              </div>
              <button
                type="button"
                onClick={() => {
                  markNotificationRead(alertModal);
                  setAlertModal(null);
                }}
                style={{
                  background: '#fff',
                  border: '1px solid var(--line)',
                  borderRadius: 8,
                  width: 30,
                  height: 30,
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  cursor: 'pointer',
                  color: 'var(--ink)',
                }}
              >
                <X size={15} />
              </button>
            </div>

            <div style={{ padding: '20px 22px' }}>
              <p style={{ fontSize: 14, color: 'var(--ink)', lineHeight: 1.55, margin: 0 }}>
                {alertModal.message}
              </p>
              {alertModal.created_at && (
                <div style={{ fontSize: 11, color: 'var(--muted)', marginTop: 12 }}>
                  Received: {new Date(alertModal.created_at).toLocaleString()}
                </div>
              )}
            </div>

            <div
              style={{
                padding: '12px 20px',
                background: 'var(--surface-2)',
                borderTop: '1px solid var(--line)',
                display: 'flex',
                justifyContent: 'flex-end',
                gap: 10,
              }}
            >
              <button
                type="button"
                className="btn sm ghost"
                onClick={() => {
                  markNotificationRead(alertModal);
                  setAlertModal(null);
                }}
                style={{ padding: '8px 16px', fontSize: 13, fontWeight: 600 }}
              >
                Dismiss
              </button>
              {resolveNotificationLink(alertModal) && (
                <button
                  type="button"
                  className="btn sm"
                  onClick={() => {
                    const targetLink = resolveNotificationLink(alertModal);
                    markNotificationRead(alertModal);
                    setAlertModal(null);
                    navigate(targetLink);
                  }}
                  style={{ padding: '8px 16px', fontSize: 13, fontWeight: 600 }}
                >
                  Open Page →
                </button>
              )}
            </div>
          </div>
        </div>
      )}
    </>
  );
}
