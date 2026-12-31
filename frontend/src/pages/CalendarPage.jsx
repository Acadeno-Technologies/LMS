import React, { useState, useEffect, useMemo } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import {
  Calendar as CalendarIcon,
  ChevronLeft,
  ChevronRight,
  Clock,
  CheckSquare,
  FileText,
  Users,
  CalendarOff,
  Plus,
  X,
  Sparkles,
  Trash2,
} from 'lucide-react';
import Layout from '../components/Layout';
import { fetchWithAuth } from '../api';
import { useAuth } from '../context/AuthContext';
import { useTrainers } from '../hooks/useQueries';

const WEEKDAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const MONTH_NAMES = [
  'January', 'February', 'March', 'April', 'May', 'June',
  'July', 'August', 'September', 'October', 'November', 'December',
];

function formatYMD(d) {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

function getMonthGridDays(year, month) {
  const firstOfMonth = new Date(year, month, 1);
  const lastOfMonth = new Date(year, month + 1, 0);
  const startDayOfWeek = firstOfMonth.getDay(); // 0 (Sun) - 6 (Sat)
  const totalDaysInMonth = lastOfMonth.getDate();

  const cells = [];
  // Previous month trailing days
  const prevMonthLast = new Date(year, month, 0).getDate();
  for (let i = startDayOfWeek - 1; i >= 0; i--) {
    const d = new Date(year, month - 1, prevMonthLast - i);
    cells.push({ date: d, ymd: formatYMD(d), isCurrentMonth: false });
  }
  // Current month days
  for (let day = 1; day <= totalDaysInMonth; day++) {
    const d = new Date(year, month, day);
    cells.push({ date: d, ymd: formatYMD(d), isCurrentMonth: true });
  }
  // Next month leading days to complete full weeks (35 or 42 boxes)
  const remainder = cells.length % 7;
  if (remainder !== 0) {
    const needed = 7 - remainder;
    for (let i = 1; i <= needed; i++) {
      const d = new Date(year, month + 1, i);
      cells.push({ date: d, ymd: formatYMD(d), isCurrentMonth: false });
    }
  }
  return cells;
}

function getWeekGridDays(anchorDate) {
  const start = new Date(anchorDate);
  start.setDate(anchorDate.getDate() - anchorDate.getDay()); // Sunday
  const cells = [];
  for (let i = 0; i < 7; i++) {
    const d = new Date(start);
    d.setDate(start.getDate() + i);
    cells.push({ date: d, ymd: formatYMD(d), isCurrentMonth: d.getMonth() === anchorDate.getMonth() });
  }
  return cells;
}

export default function CalendarPage() {
  const { user } = useAuth();
  const queryClient = useQueryClient();
  const role = (user?.role || '').toUpperCase();
  const isAdmin = role === 'ADMIN' || user?.is_superuser || user?.is_staff;

  const today = new Date();
  const todayYMD = formatYMD(today);

  const [viewMode, setViewMode] = useState('month'); // 'month' | 'week'
  const [cursorDate, setCursorDate] = useState(() => new Date(today.getFullYear(), today.getMonth(), today.getDate()));
  const [events, setEvents] = useState([]);
  const [loading, setLoading] = useState(true);
  const [trainers, setTrainers] = useState([]);
  const [selectedTrainerId, setSelectedTrainerId] = useState('ALL');

  // Day Inspector Modal
  const [selectedDay, setSelectedDay] = useState(null); // { ymd, date }
  const [showAddTask, setShowAddTask] = useState(false);
  const [taskTitle, setTaskTitle] = useState('');
  const [taskTopic, setTaskTopic] = useState('');
  const [taskTrainerId, setTaskTrainerId] = useState('');
  const [savingTask, setSavingTask] = useState(false);

  // Leave Request Modal Form inside Day Inspector (Trainers)
  const [showRequestLeave, setShowRequestLeave] = useState(false);
  const [leaveType, setLeaveType] = useState('casual');
  const [leaveToDate, setLeaveToDate] = useState('');
  const [leaveReason, setLeaveReason] = useState('');
  const [savingLeave, setSavingLeave] = useState(false);

  // Admin Special Day Modal
  const [showSpecialDayModal, setShowSpecialDayModal] = useState(false);
  const [specialDayDate, setSpecialDayDate] = useState('');
  const [specialDayTitle, setSpecialDayTitle] = useState('');
  const [specialDayCategory, setSpecialDayCategory] = useState('holiday');
  const [specialDayDesc, setSpecialDayDesc] = useState('');
  const [savingSpecialDay, setSavingSpecialDay] = useState(false);
  const [deletingSpecialDayId, setDeletingSpecialDayId] = useState(null);

  const gridCells = useMemo(() => {
    if (viewMode === 'week') {
      return getWeekGridDays(cursorDate);
    }
    return getMonthGridDays(cursorDate.getFullYear(), cursorDate.getMonth());
  }, [viewMode, cursorDate]);

  const rangeStart = gridCells[0]?.ymd || todayYMD;
  const rangeEnd = gridCells[gridCells.length - 1]?.ymd || todayYMD;

  const { data: queriedTrainers } = useTrainers({ enabled: Boolean(isAdmin) });

  useEffect(() => {
    if (!queriedTrainers) return;
    setTrainers(queriedTrainers);
    if (queriedTrainers.length > 0 && !taskTrainerId) {
      setTaskTrainerId(String(queriedTrainers[0].id));
    }
  }, [queriedTrainers, taskTrainerId]);

  const calendarUrl =
    isAdmin && selectedTrainerId !== 'ALL'
      ? `/api/calendar/?start=${rangeStart}&end=${rangeEnd}&trainer_id=${selectedTrainerId}`
      : `/api/calendar/?start=${rangeStart}&end=${rangeEnd}`;

  const { data: queriedCalendar, isLoading: calendarLoading } = useQuery({
    queryKey: ['calendar', rangeStart, rangeEnd, isAdmin ? selectedTrainerId : 'SELF'],
    queryFn: ({ signal }) => fetchWithAuth(calendarUrl, { signal }),
  });

  useEffect(() => {
    if (queriedCalendar) {
      setEvents(queriedCalendar.events || []);
      setLoading(false);
    } else if (calendarLoading) {
      setLoading(true);
    }
  }, [queriedCalendar, calendarLoading]);

  const loadEvents = async () => {
    await queryClient.invalidateQueries({ queryKey: ['calendar'] });
  };

  const eventsByDate = useMemo(() => {
    const map = {};
    for (const ev of events) {
      if (!map[ev.date]) map[ev.date] = [];
      map[ev.date].push(ev);
    }
    return map;
  }, [events]);

  const handleNavigate = (dir) => {
    setCursorDate((prev) => {
      const next = new Date(prev);
      if (viewMode === 'week') {
        next.setDate(prev.getDate() + dir * 7);
      } else {
        next.setMonth(prev.getMonth() + dir);
      }
      return next;
    });
  };

  const handleToday = () => {
    setCursorDate(new Date(today.getFullYear(), today.getMonth(), today.getDate()));
  };

  const handleCreateQuickTask = async (e) => {
    e.preventDefault();
    if (!taskTitle.trim() || !selectedDay) return;
    setSavingTask(true);
    try {
      if (isAdmin) {
        if (!taskTrainerId) {
          alert('Please select a trainer');
          setSavingTask(false);
          return;
        }
        await fetchWithAuth('/api/admin/tasks/', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            trainer: parseInt(taskTrainerId, 10),
            title: taskTitle.trim(),
            topic: taskTopic.trim(),
            deadline: selectedDay.ymd,
            status: 'pending',
          }),
        });
      } else {
        await fetchWithAuth('/api/trainer/tasks/', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            title: taskTitle.trim(),
            topic: taskTopic.trim(),
            deadline: selectedDay.ymd,
          }),
        });
      }
      setTaskTitle('');
      setTaskTopic('');
      setShowAddTask(false);
      await loadEvents();
    } catch (err) {
      alert(err.message || 'Failed to create task');
    } finally {
      setSavingTask(false);
    }
  };

  const handleRequestLeaveFromCalendar = async (e) => {
    e.preventDefault();
    if (!leaveReason.trim() || !selectedDay) return;
    setSavingLeave(true);
    try {
      await fetchWithAuth('/api/trainer/leave/', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          leave_type: leaveType,
          from_date: selectedDay.ymd,
          to_date: leaveToDate || selectedDay.ymd,
          reason: leaveReason.trim(),
        }),
      });
      setLeaveReason('');
      setLeaveToDate('');
      setShowRequestLeave(false);
      await loadEvents();
      alert('Leave request submitted to Admin!');
    } catch (err) {
      alert(err.message || 'Failed to submit leave request');
    } finally {
      setSavingLeave(false);
    }
  };

  const openSpecialDayModal = (presetDate) => {
    setSpecialDayDate(presetDate || todayYMD);
    setSpecialDayTitle('');
    setSpecialDayCategory('holiday');
    setSpecialDayDesc('');
    setShowSpecialDayModal(true);
  };

  const handleCreateSpecialDay = async (e) => {
    e.preventDefault();
    if (!specialDayDate || !specialDayTitle.trim()) return;
    setSavingSpecialDay(true);
    try {
      await fetchWithAuth('/api/calendar/special-days/', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          date: specialDayDate,
          title: specialDayTitle.trim(),
          category: specialDayCategory,
          description: specialDayDesc.trim(),
        }),
      });
      setSpecialDayTitle('');
      setSpecialDayDesc('');
      setShowSpecialDayModal(false);
      await loadEvents();
    } catch (err) {
      alert(err.message || 'Failed to assign special day');
    } finally {
      setSavingSpecialDay(false);
    }
  };

  const handleDeleteSpecialDay = async (specialDayId) => {
    if (!specialDayId) return;
    setDeletingSpecialDayId(specialDayId);
    try {
      await fetchWithAuth(`/api/calendar/special-days/${specialDayId}/`, {
        method: 'DELETE',
      });
      await loadEvents();
    } catch (err) {
      alert(err.message || 'Failed to remove special day');
    } finally {
      setDeletingSpecialDayId(null);
    }
  };

  const headerTitle = useMemo(() => {
    if (viewMode === 'week' && gridCells.length === 7) {
      const first = gridCells[0].date;
      const last = gridCells[6].date;
      if (first.getMonth() === last.getMonth()) {
        return `${MONTH_NAMES[first.getMonth()]} ${first.getDate()} – ${last.getDate()}, ${first.getFullYear()}`;
      }
      return `${MONTH_NAMES[first.getMonth()].slice(0, 3)} ${first.getDate()} – ${MONTH_NAMES[last.getMonth()].slice(0, 3)} ${last.getDate()}, ${last.getFullYear()}`;
    }
    return `${MONTH_NAMES[cursorDate.getMonth()]} ${cursorDate.getFullYear()}`;
  }, [viewMode, cursorDate, gridCells]);

  const getEventIcon = (type) => {
    switch (type) {
      case 'session':
        return <Clock size={11} />;
      case 'task':
        return <CheckSquare size={11} />;
      case 'assignment':
        return <FileText size={11} />;
      case 'mock':
        return <Users size={11} />;
      case 'leave':
        return <CalendarOff size={11} />;
      case 'special':
        return <Sparkles size={11} />;
      default:
        return <CalendarIcon size={11} />;
    }
  };

  return (
    <Layout activeTab="calendar">
      <div style={{ display: 'flex', flexDirection: 'column', gap: 18, paddingBottom: 32 }}>
        {/* TOP PAGE HEADER */}
        <div
          style={{
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            flexWrap: 'wrap',
            gap: 14,
          }}
        >
          <div>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
              <span
                className="pill"
                style={{
                  background: '#ede9fe',
                  color: '#6d28d9',
                  fontWeight: 600,
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: 6,
                }}
              >
                <CalendarIcon size={13} /> {isAdmin ? 'Institute Master Calendar' : 'Trainer Schedule Calendar'}
              </span>
              <span className="pill ok">{events.length} Events</span>
            </div>
            <h1 style={{ fontSize: 24, color: 'var(--ink)', marginTop: 6, fontWeight: 700 }}>
              {headerTitle}
            </h1>
          </div>

          {/* NAVIGATION & VIEW MODE CONTROLS (MATCHING BOX CALENDAR TOOLBAR) */}
          <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
            {isAdmin && (
              <button
                type="button"
                onClick={() => openSpecialDayModal(todayYMD)}
                style={{
                  padding: '7px 14px',
                  borderRadius: 8,
                  border: '1px solid #f9a8d4',
                  background: '#fce7f3',
                  color: '#be185d',
                  fontSize: 13,
                  fontWeight: 700,
                  cursor: 'pointer',
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: 6,
                }}
              >
                <Sparkles size={14} /> Assign Special Day
              </button>
            )}

            {isAdmin && trainers.length > 0 && (
              <select
                value={selectedTrainerId}
                onChange={(e) => setSelectedTrainerId(e.target.value)}
                style={{
                  padding: '7px 12px',
                  borderRadius: 8,
                  border: '1px solid var(--line)',
                  background: 'var(--surface)',
                  color: 'var(--ink)',
                  fontSize: 13,
                  fontWeight: 600,
                  cursor: 'pointer',
                }}
              >
                <option value="ALL">All Trainers</option>
                {trainers.map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.full_name || t.name}
                  </option>
                ))}
              </select>
            )}

            {/* MONTH / WEEK SWITCHER */}
            <div
              style={{
                display: 'inline-flex',
                background: 'var(--surface-2)',
                border: '1px solid var(--line)',
                borderRadius: 8,
                padding: 3,
                gap: 2,
              }}
            >
              <button
                type="button"
                onClick={() => setViewMode('month')}
                style={{
                  padding: '6px 14px',
                  borderRadius: 6,
                  border: 'none',
                  background: viewMode === 'month' ? 'var(--accent)' : 'transparent',
                  color: viewMode === 'month' ? '#fff' : 'var(--ink)',
                  fontSize: 13,
                  fontWeight: 600,
                  cursor: 'pointer',
                }}
              >
                Month
              </button>
              <button
                type="button"
                onClick={() => setViewMode('week')}
                style={{
                  padding: '6px 14px',
                  borderRadius: 6,
                  border: 'none',
                  background: viewMode === 'week' ? 'var(--accent)' : 'transparent',
                  color: viewMode === 'week' ? '#fff' : 'var(--ink)',
                  fontSize: 13,
                  fontWeight: 600,
                  cursor: 'pointer',
                }}
              >
                Week
              </button>
            </div>

            <button
              type="button"
              onClick={handleToday}
              className="btn sm ghost"
              style={{ padding: '7px 14px', fontSize: 13, fontWeight: 600 }}
            >
              Today
            </button>

            <div style={{ display: 'inline-flex', gap: 4 }}>
              <button
                type="button"
                onClick={() => handleNavigate(-1)}
                title={viewMode === 'week' ? 'Previous Week' : 'Previous Month'}
                style={{
                  width: 34,
                  height: 34,
                  borderRadius: 8,
                  border: '1px solid var(--line)',
                  background: 'var(--surface)',
                  color: 'var(--ink)',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  cursor: 'pointer',
                }}
              >
                <ChevronLeft size={16} />
              </button>
              <button
                type="button"
                onClick={() => handleNavigate(1)}
                title={viewMode === 'week' ? 'Next Week' : 'Next Month'}
                style={{
                  width: 34,
                  height: 34,
                  borderRadius: 8,
                  border: '1px solid var(--line)',
                  background: 'var(--surface)',
                  color: 'var(--ink)',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  cursor: 'pointer',
                }}
              >
                <ChevronRight size={16} />
              </button>
            </div>
          </div>
        </div>

        {/* PERFECT BOX CALENDAR GRID (HORIZONTALLY SWIPEABLE ON MOBILE) */}
        <div style={{ overflowX: 'auto', WebkitOverflowScrolling: 'touch', padding: '4px 4px 12px' }}>
        <div
          style={{
            minWidth: 660,
            display: 'flex',
            flexDirection: 'column',
            gap: 10,
          }}
        >
          {/* 7-COLUMN DAY HEADER ROW */}
          <div
            style={{
              display: 'grid',
              gridTemplateColumns: 'repeat(7, minmax(0, 1fr))',
              gap: 10,
            }}
          >
            {WEEKDAYS.map((dayName, idx) => (
              <div
                key={dayName}
                style={{
                  padding: '10px 8px',
                  textAlign: 'center',
                  fontSize: 12,
                  fontWeight: 700,
                  color: idx === 0 ? '#B0304A' : 'var(--accent-2)',
                  background: 'var(--accent-soft)',
                  border: '1px solid var(--line)',
                  borderRadius: 12,
                  boxShadow: '0 3px 10px rgba(106, 60, 196, 0.08)',
                  letterSpacing: '0.04em',
                  textTransform: 'uppercase',
                }}
              >
                {dayName}
              </div>
            ))}
          </div>

          {/* CALENDAR BOXES */}
          <div
            style={{
              display: 'grid',
              gridTemplateColumns: 'repeat(7, minmax(0, 1fr))',
              gap: 10,
              opacity: loading ? 0.65 : 1,
              transition: 'opacity 0.15s ease',
            }}
          >
            {gridCells.map((cell) => {
              const dayEvents = eventsByDate[cell.ymd] || [];
              const isToday = cell.ymd === todayYMD;
              const hasSpecialDay = dayEvents.some((ev) => ev.type === 'special');
              const maxVisible = viewMode === 'week' ? 10 : 3;
              const visibleEvents = dayEvents.slice(0, maxVisible);
              const extraCount = dayEvents.length - visibleEvents.length;

              return (
                <div
                  key={cell.ymd}
                  onClick={() => {
                    setSelectedDay(cell);
                    setShowAddTask(false);
                    setShowRequestLeave(false);
                    setLeaveToDate(cell.ymd);
                  }}
                  style={{
                    minHeight: viewMode === 'week' ? 360 : 124,
                    padding: '10px 10px 12px',
                    borderRadius: 14,
                    border: isToday
                      ? '2px solid var(--accent)'
                      : hasSpecialDay
                      ? '1px solid #fbcfe8'
                      : '1px solid var(--line)',
                    background: isToday
                      ? 'var(--accent-soft)'
                      : hasSpecialDay
                      ? '#fdf2f8'
                      : cell.isCurrentMonth
                      ? 'var(--surface-2)'
                      : 'rgba(245, 241, 254, 0.45)',
                    boxShadow: isToday
                      ? '0 10px 24px rgba(124, 77, 214, 0.22), 0 3px 8px rgba(106, 60, 196, 0.10)'
                      : hasSpecialDay
                      ? '0 6px 16px rgba(219, 39, 119, 0.12), 0 2px 6px rgba(15, 23, 42, 0.06)'
                      : '0 6px 16px rgba(106, 60, 196, 0.09), 0 2px 6px rgba(15, 23, 42, 0.05)',
                    cursor: 'pointer',
                    display: 'flex',
                    flexDirection: 'column',
                    gap: 5,
                    transition: 'transform 0.15s ease, box-shadow 0.15s ease, background 0.15s ease',
                    overflow: 'hidden',
                    minWidth: 0,
                  }}
                >
                  {/* TOP ROW: DAY NUMBER IN TOP-RIGHT */}
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 2 }}>
                    {isToday ? (
                      <span
                        style={{
                          fontSize: 10,
                          fontWeight: 700,
                          color: 'var(--accent)',
                          textTransform: 'uppercase',
                          letterSpacing: '0.04em',
                        }}
                      >
                        Today
                      </span>
                    ) : (
                      <span />
                    )}
                    <span
                      style={{
                        fontSize: 13,
                        fontWeight: isToday ? 800 : 600,
                        color: isToday
                          ? '#fff'
                          : cell.isCurrentMonth
                          ? 'var(--ink)'
                          : '#9ca3af',
                        background: isToday ? 'var(--accent)' : 'transparent',
                        width: isToday ? 24 : 'auto',
                        height: isToday ? 24 : 'auto',
                        borderRadius: '50%',
                        display: 'inline-flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                      }}
                    >
                      {cell.date.getDate()}
                    </span>
                  </div>

                  {/* EVENT PILLS INSIDE THE BOX */}
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 4, minWidth: 0, width: '100%' }}>
                    {visibleEvents.map((ev) => (
                      <div
                        key={ev.id}
                        title={`${ev.title}${ev.subtitle ? ' — ' + ev.subtitle : ''}`}
                        style={{
                          background: ev.color || 'var(--accent)',
                          color: '#fff',
                          borderRadius: 5,
                          padding: viewMode === 'week' ? '5px 8px' : '3px 7px',
                          fontSize: 11,
                          fontWeight: 600,
                          whiteSpace: viewMode === 'week' ? 'normal' : 'nowrap',
                          overflow: 'hidden',
                          textOverflow: 'ellipsis',
                          display: 'flex',
                          alignItems: viewMode === 'week' ? 'flex-start' : 'center',
                          gap: 5,
                          lineHeight: 1.25,
                          maxWidth: '100%',
                          minWidth: 0,
                        }}
                      >
                        <span style={{ flexShrink: 0, display: 'inline-flex', marginTop: viewMode === 'week' ? 2 : 0 }}>
                          {getEventIcon(ev.type)}
                        </span>
                        <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', flex: 1, minWidth: 0 }}>
                          {ev.title}
                          {viewMode === 'week' && ev.subtitle && (
                            <span style={{ display: 'block', fontSize: 10, opacity: 0.9, fontWeight: 400, marginTop: 2 }}>
                              {ev.subtitle}
                            </span>
                          )}
                        </span>
                      </div>
                    ))}
                    {extraCount > 0 && (
                      <div
                        style={{
                          fontSize: 11,
                          fontWeight: 700,
                          color: 'var(--accent)',
                          paddingLeft: 4,
                        }}
                      >
                        +{extraCount} more
                      </div>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
        </div>

        {/* DAY INSPECTOR MODAL */}
        {selectedDay && (
          <div
            style={{
              position: 'fixed',
              inset: 0,
              background: 'rgba(15, 23, 42, 0.45)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              zIndex: 1000,
              padding: 20,
              backdropFilter: 'blur(2px)',
            }}
            onClick={() => setSelectedDay(null)}
          >
            <div
              style={{
                background: 'var(--surface)',
                borderRadius: 16,
                width: '100%',
                maxWidth: 540,
                maxHeight: '85vh',
                overflowY: 'auto',
                padding: 24,
                boxShadow: '0 20px 50px rgba(0,0,0,0.2)',
                border: '1px solid var(--line)',
              }}
              onClick={(e) => e.stopPropagation()}
            >
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 16 }}>
                <div>
                  <span style={{ fontSize: 12, fontWeight: 700, color: 'var(--accent)', textTransform: 'uppercase' }}>
                    Day Schedule
                  </span>
                  <h2 style={{ fontSize: 20, color: 'var(--ink)', marginTop: 2 }}>
                    {selectedDay.date.toLocaleDateString('en-US', {
                      weekday: 'long',
                      month: 'long',
                      day: 'numeric',
                      year: 'numeric',
                    })}
                  </h2>
                </div>
                <button
                  type="button"
                  onClick={() => setSelectedDay(null)}
                  style={{
                    background: 'var(--surface-2)',
                    border: '1px solid var(--line)',
                    borderRadius: 8,
                    width: 32,
                    height: 32,
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    cursor: 'pointer',
                    color: 'var(--ink)',
                  }}
                >
                  <X size={16} />
                </button>
              </div>

              {/* EVENTS LIST FOR THIS DAY */}
              {(eventsByDate[selectedDay.ymd] || []).length === 0 ? (
                <div
                  style={{
                    padding: 28,
                    textAlign: 'center',
                    background: 'var(--surface-2)',
                    borderRadius: 12,
                    color: 'var(--muted)',
                    fontSize: 14,
                    marginBottom: 16,
                  }}
                >
                  No sessions, tasks, or events scheduled for this date.
                </div>
              ) : (
                <div style={{ display: 'flex', flexDirection: 'column', gap: 10, marginBottom: 18 }}>
                  {(eventsByDate[selectedDay.ymd] || []).map((ev) => (
                    <div
                      key={ev.id}
                      style={{
                        padding: '12px 14px',
                        borderRadius: 10,
                        background: ev.bg || 'var(--surface-2)',
                        borderLeft: `4px solid ${ev.color || 'var(--accent)'}`,
                        display: 'flex',
                        flexDirection: 'column',
                        gap: 4,
                      }}
                    >
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
                        <span
                          style={{
                            fontSize: 11,
                            fontWeight: 700,
                            textTransform: 'uppercase',
                            color: ev.color,
                            display: 'inline-flex',
                            alignItems: 'center',
                            gap: 4,
                          }}
                        >
                          {getEventIcon(ev.type)} {ev.type}
                        </span>
                        <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                          {ev.status && (
                            <span
                              style={{
                                fontSize: 11,
                                fontWeight: 600,
                                padding: '2px 8px',
                                borderRadius: 10,
                                background: '#fff',
                                color: ev.color,
                                textTransform: 'capitalize',
                              }}
                            >
                              {ev.status}
                            </span>
                          )}
                          {isAdmin && ev.type === 'special' && ev.special_day_id && (
                            <button
                              type="button"
                              title="Remove Special Day"
                              disabled={deletingSpecialDayId === ev.special_day_id}
                              onClick={() => handleDeleteSpecialDay(ev.special_day_id)}
                              style={{
                                width: 24,
                                height: 24,
                                borderRadius: 6,
                                border: '1px solid #fbcfe8',
                                background: '#fff',
                                color: '#be185d',
                                display: 'inline-flex',
                                alignItems: 'center',
                                justifyContent: 'center',
                                cursor: 'pointer',
                              }}
                            >
                              <Trash2 size={12} />
                            </button>
                          )}
                        </div>
                      </div>
                      <div style={{ fontSize: 14, fontWeight: 700, color: 'var(--ink)' }}>{ev.title}</div>
                      {ev.subtitle && (
                        <div style={{ fontSize: 12, color: 'var(--muted)' }}>{ev.subtitle}</div>
                      )}
                      {(ev.trainer_name || ev.time) && (
                        <div style={{ fontSize: 11, color: 'var(--muted)', marginTop: 2 }}>
                          {ev.trainer_name ? `Trainer: ${ev.trainer_name}` : ''}
                          {ev.trainer_name && ev.time ? ' · ' : ''}
                          {ev.time ? `Time: ${ev.time}` : ''}
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              )}

              {/* QUICK ACTIONS: SCHEDULE TASK OR REQUEST LEAVE (TODAY OR FUTURE ONLY) */}
              {selectedDay.ymd < todayYMD ? (
                <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                  <div
                    style={{
                      padding: '10px 14px',
                      borderRadius: 10,
                      background: 'var(--surface-2)',
                      border: '1px solid var(--line)',
                      color: 'var(--muted)',
                      fontSize: 12,
                      fontWeight: 500,
                      textAlign: 'center',
                    }}
                  >
                    Past date — tasks and leave requests can only be added for today or upcoming dates.
                  </div>
                  {isAdmin && (
                    <button
                      type="button"
                      onClick={() => openSpecialDayModal(selectedDay.ymd)}
                      style={{
                        padding: '10px 16px',
                        borderRadius: 10,
                        border: '1px solid #f9a8d4',
                        background: '#fce7f3',
                        color: '#be185d',
                        fontWeight: 600,
                        fontSize: 13,
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        gap: 6,
                        cursor: 'pointer',
                      }}
                    >
                      <Sparkles size={15} /> Assign Special Day
                    </button>
                  )}
                </div>
              ) : !showAddTask && !showRequestLeave ? (
                <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
                  <button
                    type="button"
                    onClick={() => setShowAddTask(true)}
                    style={{
                      flex: 1,
                      minWidth: 160,
                      padding: '10px 16px',
                      borderRadius: 10,
                      border: 'none',
                      background: 'var(--accent)',
                      color: '#fff',
                      fontWeight: 600,
                      fontSize: 13,
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      gap: 6,
                      cursor: 'pointer',
                    }}
                  >
                    <Plus size={15} /> Schedule Task
                  </button>
                  {isAdmin && (
                    <button
                      type="button"
                      onClick={() => openSpecialDayModal(selectedDay.ymd)}
                      style={{
                        flex: 1,
                        minWidth: 160,
                        padding: '10px 16px',
                        borderRadius: 10,
                        border: '1px solid #f9a8d4',
                        background: '#fce7f3',
                        color: '#be185d',
                        fontWeight: 600,
                        fontSize: 13,
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        gap: 6,
                        cursor: 'pointer',
                      }}
                    >
                      <Sparkles size={15} /> Assign Special Day
                    </button>
                  )}
                  {!isAdmin && (
                    <button
                      type="button"
                      onClick={() => {
                        setLeaveToDate(selectedDay.ymd);
                        setShowRequestLeave(true);
                      }}
                      style={{
                        flex: 1,
                        minWidth: 160,
                        padding: '10px 16px',
                        borderRadius: 10,
                        border: '1.5px solid #dc2626',
                        background: '#fef2f2',
                        color: '#dc2626',
                        fontWeight: 600,
                        fontSize: 13,
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        gap: 6,
                        cursor: 'pointer',
                      }}
                    >
                      <CalendarOff size={15} /> Request Leave
                    </button>
                  )}
                </div>
              ) : showRequestLeave ? (
                <form
                  onSubmit={handleRequestLeaveFromCalendar}
                  style={{
                    background: '#fef2f2',
                    padding: 16,
                    borderRadius: 12,
                    border: '1px solid #fecaca',
                    display: 'flex',
                    flexDirection: 'column',
                    gap: 10,
                  }}
                >
                  <div style={{ fontSize: 13, fontWeight: 700, color: '#991b1b' }}>
                    Request Leave (Starting {selectedDay.ymd})
                  </div>
                  <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
                    <select
                      value={leaveType}
                      onChange={(e) => setLeaveType(e.target.value)}
                      style={{
                        padding: '8px 12px',
                        borderRadius: 8,
                        border: '1px solid var(--line)',
                        background: '#fff',
                        fontSize: 13,
                      }}
                    >
                      <option value="casual">Casual Leave</option>
                      <option value="sick">Sick Leave</option>
                      <option value="emergency">Emergency Leave</option>
                      <option value="other">Other</option>
                    </select>
                    <input
                      type="date"
                      required
                      min={selectedDay.ymd}
                      value={leaveToDate || selectedDay.ymd}
                      onChange={(e) => setLeaveToDate(e.target.value)}
                      title="To Date"
                      style={{
                        padding: '8px 12px',
                        borderRadius: 8,
                        border: '1px solid var(--line)',
                        background: '#fff',
                        fontSize: 13,
                      }}
                    />
                  </div>
                  <textarea
                    rows={3}
                    required
                    placeholder="Description / Reason for leave..."
                    value={leaveReason}
                    onChange={(e) => setLeaveReason(e.target.value)}
                    style={{
                      padding: '8px 12px',
                      borderRadius: 8,
                      border: '1px solid var(--line)',
                      background: '#fff',
                      fontSize: 13,
                      resize: 'vertical',
                    }}
                  />
                  <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8 }}>
                    <button
                      type="button"
                      className="btn sm ghost"
                      onClick={() => setShowRequestLeave(false)}
                    >
                      Cancel
                    </button>
                    <button
                      type="submit"
                      disabled={savingLeave}
                      className="btn sm"
                      style={{ background: '#dc2626', color: '#fff', border: 'none', fontWeight: 600 }}
                    >
                      {savingLeave ? 'Submitting...' : 'Submit Leave Request'}
                    </button>
                  </div>
                </form>
              ) : (
                <form
                  onSubmit={handleCreateQuickTask}
                  style={{
                    background: 'var(--surface-2)',
                    padding: 16,
                    borderRadius: 12,
                    border: '1px solid var(--line)',
                    display: 'flex',
                    flexDirection: 'column',
                    gap: 10,
                  }}
                >
                  <div style={{ fontSize: 13, fontWeight: 700, color: 'var(--ink)' }}>
                    New Task for {selectedDay.ymd}
                  </div>
                  {isAdmin && trainers.length > 0 && (
                    <select
                      value={taskTrainerId}
                      onChange={(e) => setTaskTrainerId(e.target.value)}
                      required
                      style={{
                        padding: '8px 12px',
                        borderRadius: 8,
                        border: '1px solid var(--line)',
                        background: '#fff',
                        fontSize: 13,
                      }}
                    >
                      {trainers.map((t) => (
                        <option key={t.id} value={t.id}>
                          Assign to: {t.full_name || t.name}
                        </option>
                      ))}
                    </select>
                  )}
                  <input
                    type="text"
                    required
                    placeholder="Task title (e.g. React Hooks Workshop)"
                    value={taskTitle}
                    onChange={(e) => setTaskTitle(e.target.value)}
                    style={{
                      padding: '8px 12px',
                      borderRadius: 8,
                      border: '1px solid var(--line)',
                      background: '#fff',
                      fontSize: 13,
                    }}
                  />
                  <input
                    type="text"
                    placeholder="Syllabus topic / notes (optional)"
                    value={taskTopic}
                    onChange={(e) => setTaskTopic(e.target.value)}
                    style={{
                      padding: '8px 12px',
                      borderRadius: 8,
                      border: '1px solid var(--line)',
                      background: '#fff',
                      fontSize: 13,
                    }}
                  />
                  <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8 }}>
                    <button
                      type="button"
                      className="btn sm ghost"
                      onClick={() => setShowAddTask(false)}
                    >
                      Cancel
                    </button>
                    <button
                      type="submit"
                      disabled={savingTask}
                      className="btn sm"
                      style={{ background: 'var(--accent)', color: '#fff', border: 'none', fontWeight: 600 }}
                    >
                      {savingTask ? 'Saving...' : 'Save Task'}
                    </button>
                  </div>
                </form>
              )}
            </div>
          </div>
        )}

        {/* ADMIN ASSIGN SPECIAL DAY MODAL */}
        {isAdmin && showSpecialDayModal && (
          <div
            style={{
              position: 'fixed',
              inset: 0,
              background: 'rgba(15, 23, 42, 0.45)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              zIndex: 60,
              padding: 16,
            }}
            onClick={() => setShowSpecialDayModal(false)}
          >
            <div
              onClick={(e) => e.stopPropagation()}
              style={{
                width: '100%',
                maxWidth: 460,
                background: 'var(--surface)',
                borderRadius: 16,
                border: '1px solid var(--line)',
                boxShadow: '0 20px 50px rgba(15, 23, 42, 0.18)',
                padding: 22,
                display: 'flex',
                flexDirection: 'column',
                gap: 14,
              }}
            >
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                  <span
                    style={{
                      width: 32,
                      height: 32,
                      borderRadius: 10,
                      background: '#fce7f3',
                      color: '#be185d',
                      display: 'inline-flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                    }}
                  >
                    <Sparkles size={16} />
                  </span>
                  <div>
                    <div style={{ fontSize: 16, fontWeight: 700, color: 'var(--ink)' }}>
                      Assign Special Day
                    </div>
                    <div style={{ fontSize: 12, color: 'var(--muted)' }}>
                      Holidays, festivals, or institute events visible to all trainers
                    </div>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setShowSpecialDayModal(false)}
                  style={{
                    width: 30,
                    height: 30,
                    borderRadius: 8,
                    border: '1px solid var(--line)',
                    background: 'var(--surface-2)',
                    color: 'var(--ink)',
                    display: 'inline-flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    cursor: 'pointer',
                  }}
                >
                  <X size={16} />
                </button>
              </div>

              <form onSubmit={handleCreateSpecialDay} style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
                <div>
                  <label style={{ display: 'block', fontSize: 12, fontWeight: 600, color: 'var(--ink)', marginBottom: 4 }}>
                    Date
                  </label>
                  <input
                    type="date"
                    required
                    value={specialDayDate}
                    onChange={(e) => setSpecialDayDate(e.target.value)}
                    style={{
                      width: '100%',
                      padding: '8px 12px',
                      borderRadius: 8,
                      border: '1px solid var(--line)',
                      background: '#fff',
                      fontSize: 13,
                    }}
                  />
                </div>

                <div>
                  <label style={{ display: 'block', fontSize: 12, fontWeight: 600, color: 'var(--ink)', marginBottom: 4 }}>
                    Special Day Title
                  </label>
                  <input
                    type="text"
                    required
                    placeholder="e.g. Christmas Day, Onam, Annual Tech Fest"
                    value={specialDayTitle}
                    onChange={(e) => setSpecialDayTitle(e.target.value)}
                    style={{
                      width: '100%',
                      padding: '8px 12px',
                      borderRadius: 8,
                      border: '1px solid var(--line)',
                      background: '#fff',
                      fontSize: 13,
                    }}
                  />
                </div>

                <div>
                  <label style={{ display: 'block', fontSize: 12, fontWeight: 600, color: 'var(--ink)', marginBottom: 4 }}>
                    Category
                  </label>
                  <select
                    value={specialDayCategory}
                    onChange={(e) => setSpecialDayCategory(e.target.value)}
                    style={{
                      width: '100%',
                      padding: '8px 12px',
                      borderRadius: 8,
                      border: '1px solid var(--line)',
                      background: '#fff',
                      fontSize: 13,
                    }}
                  >
                    <option value="holiday">Holiday</option>
                    <option value="festival">Festival</option>
                    <option value="event">Special Event</option>
                    <option value="exam">Exam / Assessment</option>
                  </select>
                </div>

                <div>
                  <label style={{ display: 'block', fontSize: 12, fontWeight: 600, color: 'var(--ink)', marginBottom: 4 }}>
                    Description (optional)
                  </label>
                  <textarea
                    rows={2}
                    placeholder="Optional note for trainers (e.g. Institute closed for Christmas)"
                    value={specialDayDesc}
                    onChange={(e) => setSpecialDayDesc(e.target.value)}
                    style={{
                      width: '100%',
                      padding: '8px 12px',
                      borderRadius: 8,
                      border: '1px solid var(--line)',
                      background: '#fff',
                      fontSize: 13,
                      resize: 'vertical',
                    }}
                  />
                </div>

                <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8, marginTop: 4 }}>
                  <button
                    type="button"
                    className="btn sm ghost"
                    onClick={() => setShowSpecialDayModal(false)}
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={savingSpecialDay}
                    className="btn sm"
                    style={{
                      background: '#db2777',
                      color: '#fff',
                      border: 'none',
                      fontWeight: 600,
                    }}
                  >
                    {savingSpecialDay ? 'Saving...' : 'Save Special Day'}
                  </button>
                </div>
              </form>
            </div>
          </div>
        )}
      </div>
    </Layout>
  );
}
