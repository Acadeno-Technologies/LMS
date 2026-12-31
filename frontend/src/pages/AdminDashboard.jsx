import React, { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useQueryClient } from '@tanstack/react-query';
import Layout from '../components/Layout';
import { CheckCircle2, Clock, Hourglass, XCircle, MinusCircle, UserCheck, User, Users, BookOpen, Calendar, FileText, Trash2, Eye } from 'lucide-react';

import { fetchWithAuth } from '../api';
import { useDialog } from '../context/DialogContext';
import { useAdminDashboard, useDebounce, useStudents } from '../hooks/useQueries';
import { getDisplayName, matchesNameQuery } from '../utils/search';

export default function AdminDashboard() {
  const queryClient = useQueryClient();
  const dialog = useDialog();
  const { data: queriedDash, isLoading: queryLoading, error: queryError } = useAdminDashboard();
  const { data: allStudentsList = [] } = useStudents();
  const [data, setData] = useState(queriedDash || null);
  const [loading, setLoading] = useState(!queriedDash && queryLoading);
  const [error, setError] = useState('');
  const [taskFilter, setTaskFilter] = useState('all');
  const [trainerFilter, setTrainerFilter] = useState('all');
  const [studentAttFilter, setStudentAttFilter] = useState('all');
  const [studentAttTrainer, setStudentAttTrainer] = useState('all');
  const [studentAttSearch, setStudentAttSearch] = useState('');
  const debouncedStudentAttSearch = useDebounce(studentAttSearch, 200);
  const [showAdminTaskModal, setShowAdminTaskModal] = useState(false);
  const [adminTaskData, setAdminTaskData] = useState({
    trainer: '',
    title: '',
    topic: '',
    student: '',
    deadline: new Date().toISOString().split('T')[0],
    description: '',
    status: 'pending',
    remarks: '',
  });
  const [savingAdminTask, setSavingAdminTask] = useState(false);
  const navigate = useNavigate();

  useEffect(() => {
    if (queriedDash) {
      setData(queriedDash);
      setLoading(false);
    }
  }, [queriedDash]);

  useEffect(() => {
    if (queryError && !data) {
      setError(queryError.message || 'Failed to load dashboard');
      setLoading(false);
    }
  }, [queryError, data]);

  const loadData = () => {
    queryClient.invalidateQueries({ queryKey: ['admin-dashboard'] });
  };

  const [togglingTaskIds, setTogglingTaskIds] = useState({});

  const handleToggleAdminTask = async (taskId, currentStatus) => {
    if (togglingTaskIds[taskId]) return;
    const nextStatus = currentStatus === 'completed' ? 'in_progress' : 'completed';
    const todayStr = new Date().toISOString().split('T')[0];
    const previousData = data;

    setTogglingTaskIds((prev) => ({ ...prev, [taskId]: true }));
    setData((prev) => {
      if (!prev) return prev;
      return {
        ...prev,
        trainer_daily_tasks: (prev.trainer_daily_tasks || []).map((t) =>
          t.id === taskId
            ? {
                ...t,
                status: nextStatus,
                completed_on: nextStatus === 'completed' ? todayStr : '',
              }
            : t
        ),
      };
    });

    try {
      const res = await fetchWithAuth(`/api/admin/tasks/${taskId}/status/`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ status: nextStatus }),
      });
      setData((prev) => {
        if (!prev) return prev;
        return {
          ...prev,
          trainer_daily_tasks: (prev.trainer_daily_tasks || []).map((t) =>
            t.id === taskId
              ? {
                  ...t,
                  status: res?.status || nextStatus,
                  completed_on: res?.completed_on !== undefined ? (res.completed_on || '') : (nextStatus === 'completed' ? todayStr : ''),
                  student_topics: res?.student_topics || t.student_topics,
                }
              : t
          ),
        };
      });
    } catch (err) {
      setData(previousData);
      alert(err.message || 'Error updating task status');
    } finally {
      setTogglingTaskIds((prev) => {
        const next = { ...prev };
        delete next[taskId];
        return next;
      });
    }
  };

  const handleDeleteAdminTask = async (taskId) => {
    const ok = await dialog.confirm({
      title: 'Delete Task',
      message: 'Are you sure you want to delete this task?',
      confirmText: 'Delete',
      danger: true,
    });
    if (!ok) return;
    const prevData = data;
    const removeTask = (obj) =>
      obj
        ? {
            ...obj,
            trainer_daily_tasks: (obj.trainer_daily_tasks || []).filter((t) => t.id !== taskId),
          }
        : obj;
    setData((prev) => removeTask(prev));
    queryClient.setQueryData(['admin-dashboard'], (old) => removeTask(old));
    try {
      await fetchWithAuth(`/api/admin/tasks/${taskId}/`, {
        method: 'DELETE',
      });
    } catch (err) {
      setData(prevData);
      queryClient.setQueryData(['admin-dashboard'], prevData);
      alert(err.message || 'Error deleting task');
    }
  };

  const handleCreateAdminTask = async (e) => {
    e.preventDefault();
    if (!adminTaskData.trainer) {
      alert('Please select a trainer');
      return;
    }
    if (!adminTaskData.title.trim()) {
      alert('Task title is required');
      return;
    }
    setSavingAdminTask(true);
    try {
      await fetchWithAuth('/api/admin/tasks/', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          trainer: parseInt(adminTaskData.trainer),
          title: adminTaskData.title.trim(),
          topic: adminTaskData.topic.trim(),
          student: adminTaskData.student ? parseInt(adminTaskData.student) : null,
          deadline: adminTaskData.deadline,
          description: adminTaskData.description,
          status: adminTaskData.status,
          remarks: adminTaskData.remarks,
        }),
      });
      alert('Task assigned to trainer successfully!');
      setShowAdminTaskModal(false);
      setAdminTaskData({
        trainer: '',
        title: '',
        topic: '',
        student: '',
        deadline: new Date().toISOString().split('T')[0],
        description: '',
        status: 'pending',
        remarks: '',
      });
      loadData();
    } catch (err) {
      alert(err.message || 'Failed to assign task');
    } finally {
      setSavingAdminTask(false);
    }
  };

  const todayFormatted = data?.banner_date || new Date().toLocaleDateString('en-US', {
    month: 'long',
    day: 'numeric',
    year: 'numeric'
  });

  const chartData = data?.attendance_chart || [];
  const trainersList = data?.trainers_list || [];
  const alertsList = data?.alerts || [];
  const trainerDailyTasks = data?.trainer_daily_tasks || [];
  const studentsDailyAttendance = data?.students_daily_attendance || [];
  const nowDate = new Date();
  const todayLeaveStr = `${nowDate.getFullYear()}-${String(nowDate.getMonth() + 1).padStart(2, '0')}-${String(nowDate.getDate()).padStart(2, '0')}`;
  const leaveRequests = (data?.leave_requests || []).filter((lr) => {
    const from = lr.from_date || '';
    const to = lr.to_date || from;
    return from && from <= todayLeaveStr && to >= todayLeaveStr;
  });
  const pendingLeavesCount = leaveRequests.filter((l) => l.status === 'pending').length;

  const handleReviewLeave = async (leaveId, action) => {
    let note = '';
    if (action === 'reject') {
      const entered = await dialog.prompt({
        title: 'Reject Leave Request',
        message: 'Add an optional note explaining the rejection for the trainer.',
        inputLabel: 'Rejection Note (optional)',
        placeholder: 'e.g. Scheduled batch session on that date',
        required: false,
        confirmText: 'Reject Request',
        cancelText: 'Cancel',
      });
      if (entered === null) return;
      note = entered;
    }
    const nextStatus = action === 'approve' ? 'approved' : 'rejected';
    const prevData = data;
    const applyLeave = (obj) =>
      obj
        ? {
            ...obj,
            leave_requests: (obj.leave_requests || []).map((lr) =>
              lr.id === leaveId ? { ...lr, status: nextStatus, review_note: note } : lr
            ),
          }
        : obj;
    setData((prev) => applyLeave(prev));
    queryClient.setQueryData(['admin-dashboard'], (old) => applyLeave(old));
    try {
      await fetchWithAuth(`/api/admin/leaves/${leaveId}/review/`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action, review_note: note }),
      });
      queryClient.invalidateQueries({ queryKey: ['admin-leaves'] });
    } catch (err) {
      setData(prevData);
      queryClient.setQueryData(['admin-dashboard'], prevData);
      alert(err.message || 'Failed to update leave request');
    }
  };

  if (loading && !data) {
    return (
      <Layout activeTab="dashboard">
        <div className="dash-welcome">
          <div>
            <h1>Welcome back, Admin! 👋</h1>
            <p>Loading your institute overview...</p>
          </div>
        </div>
        <section className="kp" aria-busy="true" aria-label="Loading overview">
          {[1, 2, 3, 4].map((idx) => (
            <div key={idx} className="card k">
              <div className="sk-box" style={{ width: 56, height: 56, borderRadius: 16, flex: 'none' }} />
              <div style={{ flex: 1 }}>
                <div className="sk-box" style={{ width: '70%', height: 14, marginBottom: 10 }} />
                <div className="sk-box" style={{ width: '42%', height: 28 }} />
              </div>
            </div>
          ))}
        </section>
        <section className="r2" aria-hidden="true">
          <div className="card" style={{ height: 280 }}>
            <div className="sk-box" style={{ width: '45%', height: 20, marginBottom: 18 }} />
            <div className="sk-box" style={{ width: '100%', height: 190 }} />
          </div>
          <div className="col">
            <div className="card" style={{ height: 160 }}>
              <div className="sk-box" style={{ width: '40%', height: 18, marginBottom: 14 }} />
              <div className="sk-box" style={{ width: '100%', height: 80 }} />
            </div>
            <div className="card" style={{ height: 102 }}>
              <div className="sk-box" style={{ width: '60%', height: 18, marginBottom: 12 }} />
              <div className="sk-box" style={{ width: '100%', height: 34 }} />
            </div>
          </div>
        </section>
      </Layout>
    );
  }

  return (
    <Layout activeTab="dashboard">
      {/* Demo Welcome Header */}
      <div className="dash-welcome">
        <div>
          <h1>Welcome back, Admin! 👋</h1>
          <p>Always stay updated in your institute portal · {todayFormatted}</p>
        </div>
      </div>

      {/* 4-Card KPI Row (Demo Style) */}
      <section className="kp">
        <Link className="card k" to="/students" style={{ '--c': '#fcc9a3' }}>
          <i style={{ background: '#e8f0fd', color: 'var(--b)' }}>
            <svg className="i" viewBox="0 0 24 24" aria-hidden="true">
              <path d="M12 4L2 9l10 5 10-5-10-5z" />
              <path d="M6 11.5V16c0 1.5 2.7 3 6 3s6-1.5 6-3v-4.5" />
              <path d="M22 9v6" />
            </svg>
          </i>
          <div>
            <small>Total Students</small>
            <b>{data?.students_count ?? '...'}</b>
          </div>
        </Link>

        <Link className="card k" to="/trainers" style={{ '--c': '#c9b8fb' }}>
          <i style={{ background: '#efeafd', color: 'var(--accent-2)' }}>
            <svg className="i" viewBox="0 0 24 24" aria-hidden="true">
              <circle cx="9" cy="8" r="3.5" />
              <path d="M2.5 20c0-3.6 2.9-6 6.5-6s6.5 2.4 6.5 6" />
              <circle cx="17.5" cy="9" r="2.5" />
              <path d="M17 14.2c2.6.2 4.5 2 4.5 5.3" />
            </svg>
          </i>
          <div>
            <small>Active Trainers</small>
            <b>{data?.trainers_count ?? '...'}</b>
          </div>
        </Link>

        <Link className="card k" to="/course-studio" style={{ '--c': '#fcd3b8' }}>
          <i style={{ background: '#feeee3', color: 'var(--o)' }}>
            <svg className="i" viewBox="0 0 24 24" aria-hidden="true">
              <path d="M12 3l9 5-9 5-9-5 9-5z" />
              <path d="M3 12.5l9 5 9-5" />
              <path d="M3 17l9 5 9-5" />
            </svg>
          </i>
          <div>
            <small>Courses Offered</small>
            <b>{data?.domains_count ?? '...'}</b>
          </div>
        </Link>

        <Link className="card k" to="/attendance" style={{ '--c': '#e3c8f6' }}>
          <i style={{ background: '#feeee3', color: 'var(--o)' }}>
            <svg className="i" viewBox="0 0 24 24" aria-hidden="true">
              <rect x="3" y="4.5" width="18" height="16.5" rx="3" />
              <path d="M8 2.5v4M16 2.5v4M3 10h18" />
              <path d="M8.5 15.2l2.3 2.3 4.7-4.7" />
            </svg>
          </i>
          <div>
            <small>Total Attendance Today</small>
            <b>{data?.present_today ?? '—'}</b>
          </div>
        </Link>
      </section>

      {/* Main 2-Column Grid: Chart + Today's Snapshot | Trainers & Leave Requests */}
      <section className="r2">
        <div className="col">
          <div className="card cc">
            <div className="hd">
              <h3>
                {chartData.length
                  ? `Attendance, last ${chartData.length} ${chartData.length === 1 ? 'session' : 'sessions'}`
                  : 'Attendance'}
              </h3>
              <Link to="/attendance">Full report</Link>
            </div>
            {chartData.length > 0 ? (
              <div className="chartwrap">
                <div className="yl">
                  <span style={{ bottom: '100%' }}>100</span>
                  <span style={{ bottom: '50%' }}>50</span>
                  <span style={{ bottom: '0%' }}>0</span>
                </div>
                <div className="plot">
                  <div className="gl" style={{ top: 0 }}></div>
                  <div className="gl" style={{ top: '50%' }}></div>
                  <div className="gl" style={{ bottom: 0, top: 'auto' }}></div>
                  <div className="bars">
                    {chartData.map((s, idx) => (
                      <div
                        key={idx}
                        className={`b ${idx === chartData.length - 1 ? 'cur' : ''}`}
                        style={{ height: `${s.pct}%` }}
                        title={`${s.day} ${s.month}: ${s.pct}% present`}
                      ></div>
                    ))}
                  </div>
                </div>
                <div className="xl">
                  {chartData.map((s, idx) => (
                    <span key={idx}>
                      <b>{s.day}</b>
                      {s.month}
                    </span>
                  ))}
                </div>
              </div>
            ) : (
              <div className="em">No attendance saved yet.</div>
            )}
          </div>

          {(() => {
            const totalStudentsToday = studentsDailyAttendance.length;
            const todayPresent = studentsDailyAttendance.filter((s) => s.today_status === 'present').length;
            const todayLate = studentsDailyAttendance.filter((s) => s.today_status === 'late').length;
            const todayHalf = studentsDailyAttendance.filter((s) => s.today_status === 'half_day').length;
            const todayAbsent = studentsDailyAttendance.filter((s) => s.today_status === 'absent').length;
            const todayUnmarked = studentsDailyAttendance.filter((s) => !s.today_status || s.today_status === 'unmarked').length;
            const todayMarkedTotal = todayPresent + todayLate + todayHalf + todayAbsent;
            const todayAttPct = totalStudentsToday > 0 ? Math.round(((todayPresent + todayLate + todayHalf) / totalStudentsToday) * 100) : 0;

            const todayTaskStr = todayLeaveStr;
            const totalTasks = trainerDailyTasks.length;
            const todayExpectedTasks = trainerDailyTasks.filter((t) => t.deadline === todayTaskStr).length;
            const pendingTasks = trainerDailyTasks.filter((t) => t.status !== 'completed').length;
            const completedTasks = trainerDailyTasks.filter((t) => t.status === 'completed').length;
            const taskDonePct = totalTasks > 0 ? Math.round((completedTasks / totalTasks) * 100) : 0;

            return (
              <div className="dash-snap-grid">
                <a href="#student-attendance-roster" className="card dash-snap-card">
                  <div className="hd" style={{ marginBottom: 10 }}>
                    <h3 style={{ fontSize: 16 }}>Today's Total Attendance</h3>
                    <span className="pill" style={{ background: '#dcfce7', color: '#15803d', fontSize: 11.5, fontWeight: 700 }}>
                      {todayAttPct}%
                    </span>
                  </div>
                  <div className="dash-snap-metric">
                    <b>{todayMarkedTotal}</b>
                    <span>/ {totalStudentsToday} marked</span>
                  </div>
                  <div className="dash-snap-bar">
                    <div style={{ width: `${Math.min(100, todayAttPct)}%`, background: 'linear-gradient(90deg, #4a8de8, #5b3fe0)' }} />
                  </div>
                  <div className="dash-snap-pills">
                    <span style={{ background: '#f0fdf4', color: '#15803d' }}>Present {todayPresent}</span>
                    <span style={{ background: '#fefce8', color: '#a16207' }}>Late {todayLate}</span>
                    <span style={{ background: '#fff7ed', color: '#c2410c' }}>Half {todayHalf}</span>
                    <span style={{ background: '#fef2f2', color: '#b91c1c' }}>Absent {todayAbsent}</span>
                    <span style={{ background: '#f1f5f9', color: '#475569' }}>Unmarked {todayUnmarked}</span>
                  </div>
                </a>

                <a href="#daily-tasks" className="card dash-snap-card">
                  <div className="hd" style={{ marginBottom: 10 }}>
                    <h3 style={{ fontSize: 16 }}>Expected Tasks</h3>
                    <span className="pill" style={{ background: '#eeeafd', color: '#5b3fe0', fontSize: 11.5, fontWeight: 700 }}>
                      {taskDonePct}% Done
                    </span>
                  </div>
                  <div className="dash-snap-metric">
                    <b>{todayExpectedTasks}</b>
                    <span>expected today · {totalTasks} total</span>
                  </div>
                  <div className="dash-snap-bar">
                    <div style={{ width: `${Math.min(100, taskDonePct)}%`, background: 'linear-gradient(90deg, #8b5cf6, #f68b4c)' }} />
                  </div>
                  <div className="dash-snap-pills">
                    <span style={{ background: '#eeeafd', color: '#5b3fe0' }}>Today {todayExpectedTasks}</span>
                    <span style={{ background: '#fff7ed', color: '#c2410c' }}>Pending {pendingTasks}</span>
                    <span style={{ background: '#f0fdf4', color: '#15803d' }}>Completed {completedTasks}</span>
                  </div>
                </a>
              </div>
            );
          })()}
        </div>

        {/* Right Side Column */}
        <div className="col">
          <div className="card">
            <div className="hd">
              <h3>Trainers</h3>
              <Link to="/trainers">See all</Link>
            </div>
            <div className="list">
              {trainersList.length > 0 ? (
                trainersList.map((t) => (
                  <div
                    className="li clk"
                    key={t.id}
                    onClick={() => navigate(`/trainers?id=${t.id}`)}
                  >
                    <span className="av sm" style={{ '--h': t.hue }}>
                      {t.initials}
                    </span>
                    <div className="tx">
                      <b>{t.name}</b>
                      <span>{t.domain}</span>
                    </div>
                  </div>
                ))
              ) : (
                <div className="em">No trainers yet.</div>
              )}
            </div>
          </div>

          <div className="card">
            <div className="hd">
              <h3>
                Trainer Leave Requests{' '}
                {pendingLeavesCount > 0 && (
                  <span className="pill warn" style={{ fontSize: 11, marginLeft: 6 }}>
                    {pendingLeavesCount} Pending
                  </span>
                )}
              </h3>
              <Link to="/leave-requests">See all</Link>
            </div>
            {leaveRequests.length > 0 ? (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                {leaveRequests.slice(0, 8).map((lr) => (
                  <div
                    key={lr.id}
                    style={{
                      padding: '10px 12px',
                      borderRadius: 10,
                      background:
                        lr.status === 'approved'
                          ? '#f0fdf4'
                          : lr.status === 'rejected'
                          ? '#fef2f2'
                          : 'var(--surface-2)',
                      border:
                        lr.status === 'approved'
                          ? '1px solid #86efac'
                          : lr.status === 'rejected'
                          ? '1px solid #fecaca'
                          : '1px solid var(--line)',
                      display: 'flex',
                      flexDirection: 'column',
                      gap: 6,
                    }}
                  >
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
                      <div>
                        <b style={{ fontSize: 13, color: 'var(--ink)' }}>{lr.trainer_name}</b>
                        <div className="small muted">
                          {lr.leave_type_display || lr.leave_type} · {lr.from_date} to {lr.to_date}
                        </div>
                      </div>
                      <select
                        value={lr.status}
                        onChange={(e) => handleReviewLeave(lr.id, e.target.value)}
                        style={{
                          padding: '3px 8px',
                          borderRadius: 10,
                          fontSize: 11,
                          fontWeight: 700,
                          cursor: 'pointer',
                          border: '1px solid var(--line)',
                          background:
                            lr.status === 'approved'
                              ? '#dcfce7'
                              : lr.status === 'rejected'
                              ? '#fee2e2'
                              : '#fffbeb',
                          color:
                            lr.status === 'approved'
                              ? '#15803d'
                              : lr.status === 'rejected'
                              ? '#b91c1c'
                              : '#b45309',
                        }}
                      >
                        <option value="pending">Pending</option>
                        <option value="approved">Approved</option>
                        <option value="rejected">Rejected</option>
                      </select>
                    </div>

                    {lr.reason && (
                      <div
                        style={{
                          fontSize: 12,
                          color: 'var(--ink)',
                          background: '#fff',
                          padding: '6px 10px',
                          borderRadius: 8,
                          border: '1px solid var(--line)',
                          lineHeight: 1.4,
                        }}
                      >
                        {lr.reason}
                      </div>
                    )}

                    {lr.status === 'pending' && (
                      <div style={{ display: 'flex', gap: 8, justifyContent: 'flex-end', marginTop: 2 }}>
                        <button
                          type="button"
                          className="btn sm"
                          style={{ background: '#10b981', color: '#fff', border: 'none', fontWeight: 600, padding: '4px 12px' }}
                          onClick={() => handleReviewLeave(lr.id, 'approve')}
                        >
                          Accept
                        </button>
                        <button
                          type="button"
                          className="btn sm ghost"
                          style={{ color: '#ef4444', padding: '4px 10px' }}
                          onClick={() => handleReviewLeave(lr.id, 'reject')}
                        >
                          Reject
                        </button>
                      </div>
                    )}
                  </div>
                ))}
              </div>
            ) : (
              <div className="em">No trainer leave requests for today.</div>
            )}
          </div>
        </div>
      </section>

      {/* Students Day Attendance (Live Roster) */}
      <section className="card dash-section" id="student-attendance-roster">
        <div className="hd">
          <div>
            <h3>Students Day Attendance (Live Roster)</h3>
            <small className="mu">Live attendance status across all students for today, as recorded by trainers.</small>
          </div>
          <div className="bs">
            <Link to="/attendance" className="bt">Mark &amp; Manage Attendance</Link>
          </div>
        </div>
        {(() => {
          const studentMentorMap = new Map();
          allStudentsList.forEach((st) => {
            const mentorName = (st.mentor_name || st.trainer_name || '').trim();
            if (mentorName) studentMentorMap.set(String(st.id), mentorName);
          });

          const getRowTrainers = (s) => {
            const names = [];
            const assigned = studentMentorMap.get(String(s.id));
            const marked = (s.marked_by || '').trim();
            if (assigned) names.push(assigned);
            if (marked && !names.some((n) => n.toLowerCase() === marked.toLowerCase())) {
              names.push(marked);
            }
            return names;
          };

          const trainerOptionSet = new Map();
          const addTrainerOption = (raw) => {
            const name = (raw || '').trim();
            if (!name) return;
            const key = name.toLowerCase();
            if (!trainerOptionSet.has(key)) trainerOptionSet.set(key, name);
          };
          trainersList.forEach((t) => addTrainerOption(t.name));
          studentsDailyAttendance.forEach((s) => getRowTrainers(s).forEach(addTrainerOption));
          const attTrainerOptions = Array.from(trainerOptionSet.values()).sort((a, b) => a.localeCompare(b));

          const matchesSelectedTrainer = (s, selected) => {
            if (selected === 'all') return true;
            const target = selected.toLowerCase();
            return getRowTrainers(s).some((n) => n.toLowerCase() === target);
          };

          const trainerScopedList = studentsDailyAttendance.filter((s) =>
            matchesSelectedTrainer(s, studentAttTrainer)
          );

          const presentCount = trainerScopedList.filter(s => s.today_status === 'present').length;
          const lateCount = trainerScopedList.filter(s => s.today_status === 'late').length;
          const halfDayCount = trainerScopedList.filter(s => s.today_status === 'half_day').length;
          const absentCount = trainerScopedList.filter(s => s.today_status === 'absent').length;
          const unmarkedCount = trainerScopedList.filter(s => !s.today_status || s.today_status === 'unmarked').length;

          const filteredList = trainerScopedList.filter(s => {
            if (!matchesNameQuery(debouncedStudentAttSearch, getDisplayName(s))) return false;
            if (studentAttFilter === 'all') return true;
            if (studentAttFilter === 'unmarked') return !s.today_status || s.today_status === 'unmarked';
            return s.today_status === studentAttFilter;
          });

          return (
            <div>
              {/* Clean Filter Toolbar */}
              <div className="tb">
                <div className="seg">
                  {[
                    { key: 'all', label: `All (${trainerScopedList.length})` },
                    { key: 'present', label: `Present (${presentCount})` },
                    { key: 'late', label: `Late (${lateCount})` },
                    { key: 'half_day', label: `Half Day (${halfDayCount})` },
                    { key: 'absent', label: `Absent (${absentCount})` },
                    { key: 'unmarked', label: `Unmarked (${unmarkedCount})` },
                  ].map(tab => (
                    <button
                      key={tab.key}
                      type="button"
                      className={studentAttFilter === tab.key ? 'on' : ''}
                      onClick={() => setStudentAttFilter(tab.key)}
                    >
                      {tab.label}
                    </button>
                  ))}
                </div>

                <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap', marginLeft: 'auto' }}>
                  <label className="sel">
                    <span>Trainer:</span>
                    <select
                      value={studentAttTrainer}
                      onChange={(e) => setStudentAttTrainer(e.target.value)}
                    >
                      <option value="all">Every Trainer ({studentsDailyAttendance.length})</option>
                      {attTrainerOptions.map((name) => (
                        <option key={name} value={name}>
                          {name} ({studentsDailyAttendance.filter((s) => matchesSelectedTrainer(s, name)).length})
                        </option>
                      ))}
                    </select>
                  </label>

                  <label className="se" style={{ width: 240 }}>
                    <svg className="i" viewBox="0 0 24 24" aria-hidden="true">
                      <circle cx="11" cy="11" r="7" />
                      <path d="M20 20l-3.5-3.5" />
                    </svg>
                    <input
                      type="text"
                      placeholder="Search student by name..."
                      value={studentAttSearch}
                      onChange={(e) => setStudentAttSearch(e.target.value)}
                    />
                  </label>
                </div>
              </div>

              {/* Table of Students */}
              {filteredList.length > 0 ? (
                <div style={{ overflowX: 'auto' }}>
                  <table style={{ width: '100%', borderCollapse: 'collapse', textAlign: 'left', fontSize: '13px' }}>
                    <thead>
                      <tr style={{ borderBottom: '1px solid var(--border)', color: 'var(--muted)' }}>
                        <th style={{ padding: '10px 12px', verticalAlign: 'middle' }}>Student</th>
                        <th style={{ padding: '10px 12px', verticalAlign: 'middle' }}>Course</th>
                        <th style={{ padding: '10px 12px', textAlign: 'center', verticalAlign: 'middle', width: 140 }}>Today's Status</th>
                        <th style={{ padding: '10px 12px', verticalAlign: 'middle' }}>Marked By</th>
                        <th style={{ padding: '10px 12px', textAlign: 'right', verticalAlign: 'middle' }}>Actions</th>
                      </tr>
                    </thead>
                    <tbody>
                      {filteredList.map(st => {
                        const isPresent = st.today_status === 'present';
                        const isLate = st.today_status === 'late';
                        const isHalf = st.today_status === 'half_day';
                        const isAbsent = st.today_status === 'absent';

                        let pillColor = '#f1f5f9';
                        let pillBorder = '#cbd5e1';
                        let pillText = '#475569';
                        let statusIcon = <MinusCircle size={12} />;
                        let label = 'Not Marked';

                        if (isPresent) {
                          pillColor = '#f0fdf4';
                          pillBorder = '#bbf7d0';
                          pillText = '#15803d';
                          statusIcon = <CheckCircle2 size={12} />;
                          label = 'Present';
                        } else if (isLate) {
                          pillColor = '#fefce8';
                          pillBorder = '#fef08a';
                          pillText = '#a16207';
                          statusIcon = <Clock size={12} />;
                          label = 'Late';
                        } else if (isHalf) {
                          pillColor = '#fff7ed';
                          pillBorder = '#fed7aa';
                          pillText = '#c2410c';
                          statusIcon = <Hourglass size={12} />;
                          label = 'Half Day';
                        } else if (isAbsent) {
                          pillColor = '#fef2f2';
                          pillBorder = '#fecaca';
                          pillText = '#b91c1c';
                          statusIcon = <XCircle size={12} />;
                          label = 'Absent';
                        }

                        return (
                          <tr key={st.id} style={{ borderBottom: '1px solid #f1f5f9' }}>
                            <td style={{ padding: '10px 12px' }}>
                              <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                                <span className="av sm" style={{ '--h': 210 }}>
                                  {st.name?.slice(0, 2).toUpperCase() || 'ST'}
                                </span>
                                <div>
                                  <b>{st.name}</b>
                                  <div style={{ fontSize: '11px', color: 'var(--muted)' }}>{st.reg_no}</div>
                                </div>
                              </div>
                            </td>
                            <td style={{ padding: '10px 12px', color: 'var(--ink)', verticalAlign: 'middle' }}>
                              {st.course_name}
                            </td>
                            <td style={{ padding: '10px 12px', textAlign: 'center', verticalAlign: 'middle', whiteSpace: 'nowrap' }}>
                              <span style={{
                                display: 'inline-flex',
                                alignItems: 'center',
                                justifyContent: 'center',
                                gap: 5,
                                minWidth: 108,
                                height: 26,
                                padding: '0 10px',
                                borderRadius: 999,
                                fontSize: 11.5,
                                fontWeight: 700,
                                whiteSpace: 'nowrap',
                                background: pillColor,
                                border: `1px solid ${pillBorder}`,
                                color: pillText,
                              }}>
                                {statusIcon} {label}
                              </span>
                            </td>
                            <td style={{ padding: '10px 12px', color: 'var(--muted)', fontSize: '12px' }}>
                              {st.marked_by ? (<span style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}><UserCheck size={12} /> {st.marked_by}</span>) : '—'}
                            </td>
                            <td style={{ padding: '10px 12px', textAlign: 'right' }}>
                              <Link
                                to="/attendance"
                                className="btn ghost sm"
                                style={{ padding: '3px 8px', fontSize: '11px' }}
                              >
                                Update in Attendance ↗
                              </Link>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              ) : (
                <div className="empty" style={{ padding: '20px' }}>
                  No students match this attendance filter.
                </div>
              )}
            </div>
          );
        })()}
      </section>

      {/* Trainer Daily Expected Tasks & Settlements */}
      <section className="card dash-section" id="daily-tasks">
        <div className="hd">
          <div>
            <h3>Day-to-Day Expected Tasks (Every Trainer)</h3>
            <small className="mu">Direct visibility into daily syllabus topics, student assignments, and progress for every trainer.</small>
          </div>
          <div className="bs">
            <Link to="/daily-tasks" className="bt o">Open Full Task Manager</Link>
            <button type="button" className="bt" onClick={() => setShowAdminTaskModal(true)}>
              Assign Task to Trainer
            </button>
          </div>
        </div>
        {(() => {
          const todayStr = new Date().toISOString().split('T')[0];
          const uniqueTrainers = Array.from(new Set(trainerDailyTasks.map(t => t.trainer_name).filter(Boolean)));

          const filteredTasks = trainerDailyTasks.filter((t) => {
            if (trainerFilter !== 'all' && t.trainer_name !== trainerFilter) return false;
            if (taskFilter === 'today') return t.deadline === todayStr;
            if (taskFilter === 'pending') return t.status !== 'completed';
            if (taskFilter === 'completed') return t.status === 'completed';
            return true;
          });

          return (
            <div>
              <div className="tb">
                <div className="seg">
                  {[
                    ['all', 'All Tasks', trainerDailyTasks.length],
                    ['today', "Today's Target", trainerDailyTasks.filter((t) => t.deadline === todayStr).length],
                    ['pending', 'Pending / In Progress', trainerDailyTasks.filter((t) => t.status !== 'completed').length],
                    ['completed', 'Completed', trainerDailyTasks.filter((t) => t.status === 'completed').length],
                  ].map(([key, label, count]) => (
                    <button
                      key={key}
                      type="button"
                      role="tab"
                      aria-selected={taskFilter === key}
                      className={taskFilter === key ? 'on' : ''}
                      onClick={() => setTaskFilter(key)}
                    >
                      {label} ({count})
                    </button>
                  ))}
                </div>

                <label className="sel">
                  <span>Trainer:</span>
                  <select
                    value={trainerFilter}
                    onChange={(e) => setTrainerFilter(e.target.value)}
                  >
                    <option value="all">Every Trainer ({trainerDailyTasks.length})</option>
                    {uniqueTrainers.map(name => (
                      <option key={name} value={name}>
                        {name} ({trainerDailyTasks.filter(t => t.trainer_name === name).length})
                      </option>
                    ))}
                  </select>
                </label>
              </div>

              {filteredTasks.length > 0 ? (
                <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                  {filteredTasks.map((t) => {
                    const isToday = t.deadline === todayStr;
                    const isDone = t.status === 'completed';
                    return (
                      <div
                        className={`card ${isDone ? 'done' : ''}`}
                        key={t.id}
                        style={{
                          padding: '12px 16px',
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'space-between',
                          borderLeft: isDone ? '5px solid #10b981' : isToday ? '5px solid #6366f1' : '5px solid transparent',
                          flexWrap: 'wrap',
                          gap: 10,
                        }}
                      >
                        <div style={{ flex: '1 1 260px', minWidth: 0, maxWidth: '100%' }}>
                          <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                            <span
                              onClick={() => navigate('/daily-tasks')}
                              style={{ fontSize: 15.5, fontWeight: 700, color: isDone ? '#475569' : 'var(--ink)', cursor: 'pointer' }}
                            >
                              {t.title}
                            </span>
                            {t.trainer_name && (
                              <span className="pill" style={{ background: '#f3f4f6', color: '#1f2937', fontWeight: 600, fontSize: 12 }}>
                                <span style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}><UserCheck size={12} /> {t.trainer_name}</span>
                              </span>
                            )}
                            <span className={`pill ${isDone ? 'ok' : t.status === 'in_progress' ? '' : 'warn'}`} style={{ fontSize: 11.5, fontWeight: 700 }}>
                              {isDone ? 'Completed' : t.status === 'in_progress' ? 'In Progress' : 'Pending'}
                            </span>
                          </div>

                          <div style={{ display: 'flex', alignItems: 'center', gap: 12, flexWrap: 'wrap', marginTop: 6, fontSize: 12.5, color: 'var(--muted)', fontWeight: 600 }}>
                            <span style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}>
                              <Calendar size={12} /> Expected Completion: <strong style={{ color: 'var(--ink)' }}>{t.deadline || 'Today'}</strong>
                            </span>
                            {t.completed_on && (
                              <span style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}>
                                <CheckCircle2 size={12} /> Settled on: <strong style={{ color: 'var(--ink)' }}>{t.completed_on}</strong>
                              </span>
                            )}
                          </div>
                        </div>

                        <div className="task-actions">
                          <button
                            type="button"
                            className="btn ghost sm task-view-btn"
                            onClick={() => navigate('/daily-tasks')}
                          >
                            <Eye size={14} /> View
                          </button>
                          <button
                            type="button"
                            className={`btn ${isDone ? 'ghost' : 'sm'} task-status-btn`}
                            onClick={() => handleToggleAdminTask(t.id, t.status)}
                          >
                            {isDone ? 'Reopen' : 'Settle Task'}
                          </button>
                          <button
                            type="button"
                            className="btn ghost sm task-icon-btn"
                            style={{ color: '#ef4444' }}
                            title="Delete task"
                            onClick={() => handleDeleteAdminTask(t.id)}
                          >
                            <Trash2 size={15} />
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              ) : (
                <div className="empty" style={{ padding: '20px' }}>
                  No trainer tasks found for this filter.
                </div>
              )}
            </div>
          );
        })()}
      </section>

      {/* ADMIN ASSIGN EXPECTED TASK MODAL */}
      {showAdminTaskModal && (
        <div className="overlay" onClick={() => setShowAdminTaskModal(false)}>
          <div className="sheet" onClick={(e) => e.stopPropagation()}>
            <h2>Assign Expected Day-to-Day Task</h2>
            <p className="small muted" style={{ marginBottom: '14px' }}>
              Assign a day-to-day expected task directly to any trainer with syllabus topic and target date.
            </p>
            <form onSubmit={handleCreateAdminTask}>
              <div className="fld">
                <label>Select Trainer *</label>
                <select
                  className="inp"
                  required
                  value={adminTaskData.trainer}
                  onChange={(e) => setAdminTaskData({ ...adminTaskData, trainer: e.target.value })}
                >
                  <option value="">-- Choose Trainer --</option>
                  {trainersList.map((tr) => (
                    <option key={tr.id} value={tr.id}>
                      {tr.name} ({tr.domain})
                    </option>
                  ))}
                </select>
              </div>

              <div className="fld">
                <label>Task Title *</label>
                <input
                  className="inp"
                  required
                  placeholder="e.g. Conduct Mock Interview / Complete Component Architecture"
                  value={adminTaskData.title}
                  onChange={(e) => setAdminTaskData({ ...adminTaskData, title: e.target.value })}
                />
              </div>

              <div className="fld">
                <label>Topic (Syllabus Topic / Subject) *</label>
                <input
                  className="inp"
                  required
                  placeholder="e.g. Redux Toolkit, Next.js Routing, Database Indexing"
                  value={adminTaskData.topic}
                  onChange={(e) => setAdminTaskData({ ...adminTaskData, topic: e.target.value })}
                />
              </div>

              <div className="fld">
                <label>Expected Completion Date (Deadline) *</label>
                <input
                  type="date"
                  className="inp"
                  required
                  value={adminTaskData.deadline}
                  onChange={(e) => setAdminTaskData({ ...adminTaskData, deadline: e.target.value })}
                />
              </div>

              <div className="fld">
                <label>Description / Scope (Optional)</label>
                <textarea
                  className="inp"
                  rows={2}
                  placeholder="Detailed instructions or expected deliverables..."
                  value={adminTaskData.description}
                  onChange={(e) => setAdminTaskData({ ...adminTaskData, description: e.target.value })}
                />
              </div>

              <div className="actions">
                <button type="button" className="btn ghost" onClick={() => setShowAdminTaskModal(false)} disabled={savingAdminTask}>
                  Cancel
                </button>
                <button type="submit" className="btn" disabled={savingAdminTask}>
                  {savingAdminTask ? 'Assigning...' : 'Assign Task'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </Layout>
  );
}
