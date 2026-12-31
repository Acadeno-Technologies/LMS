import React, { useState, useEffect } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import Layout from '../components/Layout';
import { useAuth } from '../context/AuthContext';
import { useDialog } from '../context/DialogContext';
import { fetchWithAuth } from '../api';
import { useStudents, useTrainers } from '../hooks/useQueries';
import { Check, CheckCircle, CheckCircle2, Clock, Plus, Search, Filter, Trash2, Calendar, User, Users, UserCheck, BookOpen, AlertCircle, FileText, ClipboardList, Pencil, Eye, X } from 'lucide-react';

export default function DailyTasks() {
  const { user } = useAuth();
  const dialog = useDialog();
  const queryClient = useQueryClient();
  const role = (user?.role || '').toUpperCase();
  const isAdmin = role === 'ADMIN' || user?.is_superuser || user?.is_staff;
  const tasksEndpoint = isAdmin ? '/api/admin/tasks/' : '/api/trainer/tasks/';

  const [tasks, setTasks] = useState([]);
  const [trainers, setTrainers] = useState([]);
  const [students, setStudents] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  // Filters
  const [statusFilter, setStatusFilter] = useState('all');
  const [trainerFilter, setTrainerFilter] = useState('all');
  const [dateFilter, setDateFilter] = useState('all'); // all, today, upcoming, past
  const [searchQuery, setSearchQuery] = useState('');

  // Add Task Modal
  const [showModal, setShowModal] = useState(false);
  const [taskData, setTaskData] = useState({
    trainer: '',
    title: '',
    topic: '',
    student_id: '',
    deadline: new Date().toISOString().split('T')[0],
    description: '',
    status: 'in_progress',
    remarks: '',
  });
  const [taskEntries, setTaskEntries] = useState([{ student_id: '', topic: '' }]);
  const [expandedTaskId, setExpandedTaskId] = useState(null);
  const [viewTaskId, setViewTaskId] = useState(null);
  const [editingTaskId, setEditingTaskId] = useState(null);
  const [savingTask, setSavingTask] = useState(false);

  const viewTask = tasks.find((item) => item.id === viewTaskId) || null;

  const {
    data: queriedTasks,
    isLoading: tasksLoading,
    error: tasksQueryError,
  } = useQuery({
    queryKey: ['daily-tasks', isAdmin ? 'admin' : 'trainer'],
    queryFn: ({ signal }) => fetchWithAuth(tasksEndpoint, { signal }),
  });

  const { data: queriedTrainers } = useTrainers({ enabled: Boolean(isAdmin && showModal) });
  const { data: queriedStudents } = useStudents({ enabled: Boolean(showModal) });

  useEffect(() => {
    if (queriedTasks) {
      const list = Array.isArray(queriedTasks) ? queriedTasks : queriedTasks.results || [];
      setTasks(list);
      setLoading(false);
    }
  }, [queriedTasks]);

  useEffect(() => {
    if (tasksQueryError) {
      setError(tasksQueryError.message || 'Failed to load day-to-day tasks');
      setLoading(false);
    } else if (tasksLoading && !queriedTasks) {
      setLoading(true);
    }
  }, [tasksLoading, tasksQueryError, queriedTasks]);

  useEffect(() => {
    if (queriedTrainers) {
      setTrainers(
        queriedTrainers.map((t) => ({
          id: t.id,
          name: t.full_name || t.name,
          domain: t.domain_name || t.domain || 'General',
        }))
      );
    }
  }, [queriedTrainers]);

  useEffect(() => {
    if (queriedStudents) {
      setStudents(queriedStudents);
    }
  }, [queriedStudents]);

  const loadData = async () => {
    await queryClient.invalidateQueries({ queryKey: ['daily-tasks'] });
  };

  const [togglingIds, setTogglingIds] = useState({});

  const handleToggleTaskStatus = async (taskId, currentStatus) => {
    if (togglingIds[taskId]) return;
    const nextStatus = currentStatus === 'completed' ? 'in_progress' : 'completed';
    const todayStr = new Date().toISOString().split('T')[0];
    const previousTasks = tasks;

    setTogglingIds((prev) => ({ ...prev, [taskId]: true }));
    setTasks((prev) =>
      prev.map((t) =>
        t.id === taskId
          ? {
              ...t,
              status: nextStatus,
              completed_on: nextStatus === 'completed' ? todayStr : '',
              student_topics: Array.isArray(t.student_topics)
                ? t.student_topics.map((st) => ({ ...st, completed: nextStatus === 'completed' }))
                : t.student_topics,
            }
          : t
      )
    );

    try {
      const endpoint = isAdmin ? `/api/admin/tasks/${taskId}/status/` : `/api/trainer/tasks/${taskId}/status/`;
      const res = await fetchWithAuth(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ status: nextStatus }),
      });
      setTasks((prev) =>
        prev.map((t) =>
          t.id === taskId
            ? {
                ...t,
                status: res?.status || nextStatus,
                completed_on: res?.completed_on !== undefined ? (res.completed_on || '') : (nextStatus === 'completed' ? todayStr : ''),
                student_topics: res?.student_topics || t.student_topics,
              }
            : t
        )
      );
    } catch (err) {
      setTasks(previousTasks);
      alert(err.message || 'Error updating task status');
    } finally {
      setTogglingIds((prev) => {
        const next = { ...prev };
        delete next[taskId];
        return next;
      });
    }
  };

  const handleToggleTopicItem = async (taskId, itemId) => {
    const todayStr = new Date().toISOString().split('T')[0];
    const previousTasks = tasks;

    setTasks((prev) =>
      prev.map((t) => {
        if (t.id !== taskId || !Array.isArray(t.student_topics)) return t;
        const updatedTopics = t.student_topics.map((st) =>
          String(st.id) === String(itemId) ? { ...st, completed: !st.completed } : st
        );
        const doneCount = updatedTopics.filter((st) => st.completed).length;
        const derivedStatus =
          doneCount === updatedTopics.length ? 'completed' : doneCount > 0 ? 'in_progress' : 'pending';
        return {
          ...t,
          student_topics: updatedTopics,
          status: derivedStatus,
          completed_on: derivedStatus === 'completed' ? todayStr : '',
        };
      })
    );

    try {
      const endpoint = isAdmin ? `/api/admin/tasks/${taskId}/status/` : `/api/trainer/tasks/${taskId}/status/`;
      const res = await fetchWithAuth(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ item_id: itemId }),
      });
      setTasks((prev) =>
        prev.map((t) =>
          t.id === taskId
            ? {
                ...t,
                status: res.status || t.status,
                student_topics: res.student_topics || t.student_topics,
                completed_on: res.completed_on || '',
              }
            : t
        )
      );
    } catch (err) {
      setTasks(previousTasks);
      alert(err.message || 'Error updating student topic');
    }
  };

  const handleDeleteTask = async (taskId) => {
    const ok = await dialog.confirm({
      title: 'Delete Task',
      message: 'Are you sure you want to delete this task?',
      confirmText: 'Delete',
      danger: true,
    });
    if (!ok) return;
    const prevTasks = tasks;
    const cacheKey = ['daily-tasks', isAdmin ? 'admin' : 'trainer'];
    const prevCache = queryClient.getQueryData(cacheKey);
    setTasks((prev) => prev.filter((t) => t.id !== taskId));
    queryClient.setQueryData(cacheKey, (old) => {
      const list = Array.isArray(old) ? old : old?.results;
      if (!Array.isArray(list)) return old;
      const next = list.filter((t) => t.id !== taskId);
      return Array.isArray(old) ? next : { ...old, results: next };
    });
    try {
      if (isAdmin) {
        await fetchWithAuth(`/api/admin/tasks/${taskId}/`, { method: 'DELETE' });
      } else {
        await fetchWithAuth(`/api/trainer/tasks/${taskId}/status/`, { method: 'DELETE' });
      }
    } catch (err) {
      setTasks(prevTasks);
      queryClient.setQueryData(cacheKey, prevCache);
      alert(err.message || 'Error deleting task');
    }
  };

  const openCreateModal = () => {
    setEditingTaskId(null);
    setTaskData({
      trainer: '',
      title: '',
      topic: '',
      student_id: '',
      deadline: new Date().toISOString().split('T')[0],
      description: '',
      status: 'in_progress',
      remarks: '',
    });
    setTaskEntries([{ student_id: '', topic: '' }]);
    setShowModal(true);
  };

  const openEditModal = (t) => {
    setEditingTaskId(t.id);
    const matchedTrainer = trainers.find((tr) => tr.id === t.trainer || tr.id === t.trainer_id || tr.name === t.trainer_name);
    setTaskData({
      trainer: t.trainer ? String(t.trainer) : (t.trainer_id ? String(t.trainer_id) : (matchedTrainer ? String(matchedTrainer.id) : '')),
      title: t.title || '',
      topic: t.topic || '',
      student_id: t.student_id ? String(t.student_id) : (t.student ? String(t.student) : ''),
      deadline: t.deadline || new Date().toISOString().split('T')[0],
      description: t.description || '',
      status: t.status || 'in_progress',
      remarks: t.remarks || '',
    });
    if (Array.isArray(t.student_topics) && t.student_topics.length > 0) {
      setTaskEntries(
        t.student_topics.map((item) => ({
          id: item.id,
          student_id: item.student_id ? String(item.student_id) : '',
          topic: item.topic || '',
          completed: !!item.completed,
        }))
      );
    } else {
      const sid = t.student_id || t.student;
      setTaskEntries([
        {
          student_id: sid ? String(sid) : '',
          topic: t.topic || '',
        },
      ]);
    }
    setShowModal(true);
  };

  const handleCreateTask = async (e) => {
    e.preventDefault();
    const validEntries = taskEntries.filter((entry) => entry.topic.trim() || taskData.title.trim());
    if (validEntries.length === 0) {
      alert('Please enter at least one student topic or task title.');
      return;
    }
    if (isAdmin && !taskData.trainer) {
      alert('Please select a trainer');
      return;
    }

    setSavingTask(true);
    try {
      if (isAdmin) {
        const studentTopics = validEntries.map((entry, idx) => {
          const stu = entry.student_id ? students.find((s) => String(s.id) === String(entry.student_id)) : null;
          return {
            id: entry.id || idx + 1,
            student_id: stu ? stu.id : null,
            student_name: stu ? stu.name : 'All Students',
            student_reg_no: stu ? (stu.reg_no || `STU-${stu.id}`) : '',
            topic: entry.topic.trim() || taskData.title.trim() || 'Daily Topic',
            completed: typeof entry.completed === 'boolean' ? entry.completed : (taskData.status === 'completed'),
          };
        });
        const uniqueTopics = [...new Set(studentTopics.map((s) => s.topic).filter(Boolean))];
        const baseTitle = taskData.title.trim();
        const finalTitle = baseTitle || `Day Task (${studentTopics.length} student${studentTopics.length === 1 ? '' : 's'})`;
        const url = editingTaskId ? `/api/admin/tasks/${editingTaskId}/` : '/api/admin/tasks/';
        const method = editingTaskId ? 'PATCH' : 'POST';
        await fetchWithAuth(url, {
          method,
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            trainer: parseInt(taskData.trainer, 10),
            title: finalTitle,
            topic: uniqueTopics.join(', ').slice(0, 200),
            student: studentTopics.length === 1 ? studentTopics[0].student_id : null,
            student_topics: studentTopics,
            deadline: taskData.deadline,
            description: taskData.description,
            status: taskData.status,
            remarks: taskData.remarks,
          }),
        });
      } else {
        const url = editingTaskId ? `/api/trainer/tasks/${editingTaskId}/status/` : '/api/trainer/tasks/';
        const method = editingTaskId ? 'PATCH' : 'POST';
        await fetchWithAuth(url, {
          method,
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            title: taskData.title.trim(),
            deadline: taskData.deadline,
            description: taskData.description,
            status: taskData.status,
            remarks: taskData.remarks,
            items: validEntries.map((entry) => ({
              ...(entry.id ? { id: entry.id } : {}),
              ...(typeof entry.completed === 'boolean' ? { completed: entry.completed } : {}),
              student_id: entry.student_id ? parseInt(entry.student_id, 10) : null,
              topic: entry.topic.trim(),
            })),
          }),
        });
      }

      setShowModal(false);
      setEditingTaskId(null);
      setTaskData({
        trainer: '',
        title: '',
        topic: '',
        student_id: '',
        deadline: new Date().toISOString().split('T')[0],
        description: '',
        status: 'in_progress',
        remarks: '',
      });
      setTaskEntries([{ student_id: '', topic: '' }]);
      loadData();
    } catch (err) {
      alert(err.message || 'Failed to create task');
    } finally {
      setSavingTask(false);
    }
  };

  const todayStr = new Date().toISOString().split('T')[0];

  // Unique trainers for admin filter
  const uniqueTrainers = Array.from(new Set(tasks.map((t) => t.trainer_name).filter(Boolean)));

  // Filter tasks
  const filteredTasks = tasks.filter((t) => {
    // Status filter
    if (statusFilter === 'today' && t.deadline !== todayStr) return false;
    if (statusFilter === 'pending' && t.status === 'completed') return false;
    if (statusFilter === 'completed' && t.status !== 'completed') return false;

    // Trainer filter (for admin)
    if (isAdmin && trainerFilter !== 'all' && t.trainer_name !== trainerFilter) return false;

    // Date filter
    if (dateFilter === 'today' && t.deadline !== todayStr) return false;
    if (dateFilter === 'upcoming' && t.deadline < todayStr) return false;
    if (dateFilter === 'past' && t.deadline >= todayStr) return false;

    // Search query
    if (searchQuery.trim()) {
      const q = searchQuery.toLowerCase();
      const matchTitle = (t.title || '').toLowerCase().includes(q);
      const matchTopic = (t.topic || '').toLowerCase().includes(q);
      const matchStudent = (t.student_name || '').toLowerCase().includes(q);
      const matchTrainer = (t.trainer_name || '').toLowerCase().includes(q);
      const matchDesc = (t.description || '').toLowerCase().includes(q);
      if (!matchTitle && !matchTopic && !matchStudent && !matchTrainer && !matchDesc) return false;
    }

    return true;
  });

  const todayCount = tasks.filter((t) => t.deadline === todayStr).length;
  const pendingCount = tasks.filter((t) => t.status !== 'completed').length;
  const completedCount = tasks.filter((t) => t.status === 'completed').length;

  return (
    <Layout activeTab="daily-tasks">
      <div style={{ width: '100%', paddingBottom: '40px' }}>
        {/* Header Banner */}
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            flexWrap: 'wrap',
            gap: 16,
            marginBottom: '20px',
            background: 'var(--surface)',
            border: '1px solid var(--line)',
            borderRadius: '22px',
            padding: '22px 24px',
            boxShadow: 'var(--shadow)',
          }}
        >
          <div>
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginBottom: '4px' }}>
              <span className="pill" style={{ background: '#ede9fe', color: '#6d28d9', fontWeight: 600 }}>
                <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}><Calendar size={14} /> Day-to-Day Task Management</span>
              </span>
            </div>
            <h1 style={{ fontSize: '28px', fontWeight: 700, margin: '6px 0' }}>
              {isAdmin ? 'Day-to-Day Expected Tasks (Every Trainer)' : 'My Expected Day-to-Day Tasks'}
            </h1>
            <p className="small muted" style={{ fontSize: '15px' }}>
              {isAdmin
                ? 'Direct oversight of syllabus topics covered, student task assignments, and daily completion logs for every trainer.'
                : 'Log and track your expected syllabus topic tasks and student assignments day-to-day.'}
            </p>
          </div>

          <button className="btn" onClick={openCreateModal} style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
            <Plus size={16} />
            <span>{isAdmin ? 'Assign Task to Trainer' : 'Add Expected Task'}</span>
          </button>
        </div>

        {/* Quick KPI Stats Bar */}
        <div className="kp" style={{ marginBottom: '20px', gap: '16px' }}>
          <div className="card" style={{ padding: '16px 20px', display: 'flex', alignItems: 'center', gap: '14px' }}>
            <div style={{ width: 44, height: 44, borderRadius: 12, background: '#e0e7ff', display: 'flex', alignItems: 'center', justifyContent: 'center', color: '#4338ca', flexShrink: 0 }}>
              <Calendar size={22} />
            </div>
            <div style={{ minWidth: 0 }}>
              <div style={{ fontSize: '22px', fontWeight: 700, lineHeight: 1.15 }}>{tasks.length}</div>
              <div className="small muted">Total Tasks Logged</div>
            </div>
          </div>

          <div className="card" style={{ padding: '16px 20px', display: 'flex', alignItems: 'center', gap: '14px' }}>
            <div style={{ width: 44, height: 44, borderRadius: 12, background: '#fef3c7', display: 'flex', alignItems: 'center', justifyContent: 'center', color: '#b45309', flexShrink: 0 }}>
              <Clock size={22} />
            </div>
            <div style={{ minWidth: 0 }}>
              <div style={{ fontSize: '22px', fontWeight: 700, lineHeight: 1.15 }}>{todayCount}</div>
              <div className="small muted">Target Expected Today</div>
            </div>
          </div>

          <div className="card" style={{ padding: '16px 20px', display: 'flex', alignItems: 'center', gap: '14px' }}>
            <div style={{ width: 44, height: 44, borderRadius: 12, background: '#fee2e2', display: 'flex', alignItems: 'center', justifyContent: 'center', color: '#dc2626', flexShrink: 0 }}>
              <AlertCircle size={22} />
            </div>
            <div style={{ minWidth: 0 }}>
              <div style={{ fontSize: '22px', fontWeight: 700, lineHeight: 1.15 }}>{pendingCount}</div>
              <div className="small muted">Pending / In Progress</div>
            </div>
          </div>

          <div className="card" style={{ padding: '16px 20px', display: 'flex', alignItems: 'center', gap: '14px' }}>
            <div style={{ width: 44, height: 44, borderRadius: 12, background: '#dcfce7', display: 'flex', alignItems: 'center', justifyContent: 'center', color: '#15803d', flexShrink: 0 }}>
              <CheckCircle size={22} />
            </div>
            <div style={{ minWidth: 0 }}>
              <div style={{ fontSize: '22px', fontWeight: 700, lineHeight: 1.15 }}>{completedCount}</div>
              <div className="small muted">Settled & Completed</div>
            </div>
          </div>
        </div>

        {/* Filter Controls Bar */}
        <div className="card" style={{ padding: '18px 20px', marginBottom: '20px', display: 'flex', flexDirection: 'column', gap: 14 }}>
          {/* Status Tabs */}
          <div className="tabs" style={{ marginBottom: 0 }}>
            {[
              ['all', 'All Tasks', tasks.length],
              ['today', "Today's Target", todayCount],
              ['pending', 'Pending / In Progress', pendingCount],
              ['completed', 'Completed', completedCount],
            ].map(([key, label, count]) => (
              <button
                key={key}
                role="tab"
                aria-selected={statusFilter === key}
                onClick={() => setStatusFilter(key)}
              >
                {label} ({count})
              </button>
            ))}
          </div>

          {/* Filter Dropdowns and Search */}
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 12, paddingTop: 12, borderTop: '1px solid var(--line)' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 14, flexWrap: 'wrap' }}>
              {/* Trainer Filter (Admin only) */}
              {isAdmin && (
                <div style={{ display: 'inline-flex', alignItems: 'center', gap: 8 }}>
                  <span style={{ fontSize: '13px', fontWeight: 600, color: 'var(--muted)', whiteSpace: 'nowrap' }}>Trainer:</span>
                  <select
                    className="inp"
                    style={{ width: 'auto', minWidth: 165, padding: '0 12px', fontSize: '13px', height: '38px' }}
                    value={trainerFilter}
                    onChange={(e) => setTrainerFilter(e.target.value)}
                  >
                    <option value="all">Every Trainer ({tasks.length})</option>
                    {uniqueTrainers.map((name) => (
                      <option key={name} value={name}>
                        {name} ({tasks.filter((t) => t.trainer_name === name).length})
                      </option>
                    ))}
                  </select>
                </div>
              )}

              {/* Date Filter */}
              <div style={{ display: 'inline-flex', alignItems: 'center', gap: 8 }}>
                <span style={{ fontSize: '13px', fontWeight: 600, color: 'var(--muted)', display: 'inline-flex', alignItems: 'center', gap: 5, whiteSpace: 'nowrap' }}><Calendar size={13} /> Date:</span>
                <select
                  className="inp"
                  style={{ width: 'auto', minWidth: 150, padding: '0 12px', fontSize: '13px', height: '38px' }}
                  value={dateFilter}
                  onChange={(e) => setDateFilter(e.target.value)}
                >
                  <option value="all">All Dates</option>
                  <option value="today">Today Only</option>
                  <option value="upcoming">Upcoming Deadlines</option>
                  <option value="past">Past Target Dates</option>
                </select>
              </div>
            </div>

            {/* Search Bar */}
            <div style={{ position: 'relative', flex: '1 1 240px', maxWidth: 320, minWidth: 200 }}>
              <Search size={15} style={{ position: 'absolute', left: 12, top: '50%', transform: 'translateY(-50%)', color: 'var(--muted)', pointerEvents: 'none' }} />
              <input
                className="inp"
                placeholder="Search topic, student, title..."
                style={{ width: '100%', paddingLeft: '36px', height: '38px', fontSize: '13px' }}
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
              />
            </div>
          </div>
        </div>

        {/* Task Cards List */}
        {loading ? (
          <div className="card" style={{ padding: '40px', textAlign: 'center' }}>
            <div className="spinner" style={{ margin: '0 auto 12px' }} />
            <p className="muted">Loading day-to-day expected tasks...</p>
          </div>
        ) : filteredTasks.length > 0 ? (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
            {filteredTasks.map((t) => {
              const isToday = t.deadline === todayStr;
              const isDone = t.status === 'completed';

              return (
                <div
                  key={t.id}
                  className={`card ${isDone ? 'done' : ''}`}
                  style={{
                    padding: '14px 18px',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    borderLeft: isDone ? '5px solid #10b981' : isToday ? '5px solid #6366f1' : '5px solid transparent',
                    flexWrap: 'wrap',
                    gap: 10,
                  }}
                >
                  <div
                    style={{ flex: '1 1 260px', minWidth: 0, maxWidth: '100%' }}
                  >
                    <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                      <span
                        onClick={() => setViewTaskId(t.id)}
                        style={{ fontSize: '16px', fontWeight: 700, color: isDone ? '#475569' : 'var(--ink)', cursor: 'pointer' }}
                      >
                        {t.title}
                      </span>
                      {t.trainer_name && (
                        <span className="pill" style={{ background: '#f3f4f6', color: '#1f2937', fontWeight: 600, fontSize: '12px' }}>
                          <span style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}><UserCheck size={12} /> {t.trainer_name}</span>
                        </span>
                      )}
                    </div>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '12px', flexWrap: 'wrap', marginTop: 6, fontSize: '12.5px', color: 'var(--muted)', fontWeight: 600 }}>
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

                  {/* Actions */}
                  <div className="task-actions">
                    <button
                      type="button"
                      className="btn ghost sm task-view-btn"
                      onClick={() => setViewTaskId(t.id)}
                    >
                      <Eye size={14} /> View
                    </button>
                    <button
                      className={`btn ${isDone ? 'ghost' : 'sm'} task-status-btn`}
                      onClick={() => handleToggleTaskStatus(t.id, t.status)}
                    >
                      {isDone ? 'Reopen' : isAdmin ? 'Settle Task' : 'Mark Completed'}
                    </button>
                    <button
                      type="button"
                      className="btn ghost sm task-icon-btn"
                      title="Edit task"
                      onClick={() => openEditModal(t)}
                    >
                      <Pencil size={14} />
                    </button>
                    <button
                      type="button"
                      className="btn ghost sm task-icon-btn"
                      style={{ color: '#ef4444' }}
                      title="Delete task"
                      onClick={() => handleDeleteTask(t.id)}
                    >
                      <Trash2 size={15} />
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        ) : (
          <div className="card" style={{ padding: '40px', textAlign: 'center' }}>
            <div style={{ display: 'flex', justifyContent: 'center', marginBottom: '8px' }}><ClipboardList size={36} style={{ color: 'var(--muted)' }} /></div>
            <h3>No day-to-day tasks found</h3>
            <p className="muted" style={{ maxWidth: '420px', margin: '4px auto 16px' }}>
              No tasks matched your current filter criteria. Use the button below to add or assign an expected task.
            </p>
            <button className="btn sm" onClick={openCreateModal}>
              <Plus size={14} style={{ marginRight: 4 }} />
              {isAdmin ? 'Assign Task to Trainer' : 'Add Expected Task'}
            </button>
          </div>
        )}
      </div>

      {/* CREATE / EDIT / ASSIGN TASK MODAL */}
      {showModal && (
        <div className="overlay" onClick={() => { setShowModal(false); setEditingTaskId(null); }}>
          <div className="sheet" onClick={(e) => e.stopPropagation()}>
            <h2>{editingTaskId ? 'Edit Expected Day Task' : (isAdmin ? 'Assign Expected Task to Trainer' : 'Add Expected Task Completion')}</h2>
            <p className="small muted" style={{ marginBottom: '14px' }}>
              {isAdmin
                ? 'Assign a day-to-day syllabus topic and expected deliverables directly to a trainer.'
                : 'Set your day-to-day expected task target.'}
            </p>
            <form onSubmit={handleCreateTask}>
              {/* Trainer Selector for Admin */}
              {isAdmin && (
                <div className="fld">
                  <label>Select Trainer *</label>
                  <select
                    className="inp"
                    required
                    value={taskData.trainer}
                    onChange={(e) => setTaskData({ ...taskData, trainer: e.target.value })}
                  >
                    <option value="">-- Choose Trainer --</option>
                    {trainers.map((tr) => (
                      <option key={tr.id} value={tr.id}>
                        {tr.name} ({tr.domain})
                      </option>
                    ))}
                  </select>
                </div>
              )}

              {/* Task Title */}
              <div className="fld">
                <label>Day Plan / Task Title (Optional if topics filled)</label>
                <input
                  className="inp"
                  placeholder="e.g. Daily Topic Coverage (or leave blank to use each topic)"
                  value={taskData.title}
                  onChange={(e) => setTaskData({ ...taskData, title: e.target.value })}
                />
              </div>

              {/* Multi-Student & Topic Rows */}
              <div className="fld">
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 8, marginBottom: 8 }}>
                  <label style={{ margin: 0 }}>Students & Topics for this Day *</label>
                  <div style={{ display: 'flex', gap: 8 }}>
                    {students.length > 0 && (
                      <button
                        type="button"
                        className="btn sm ghost"
                        onClick={() => setTaskEntries(students.map((s) => ({ student_id: String(s.id), topic: '' })))}
                      >
                        Fill All Students ({students.length})
                      </button>
                    )}
                    <button
                      type="button"
                      className="btn sm"
                      onClick={() => setTaskEntries((prev) => [...prev, { student_id: '', topic: '' }])}
                    >
                      + Add Student
                    </button>
                  </div>
                </div>

                <div style={{ display: 'flex', flexDirection: 'column', gap: 8, maxHeight: 240, overflowY: 'auto', paddingRight: 4 }}>
                  {taskEntries.map((entry, idx) => (
                    <div key={idx} style={{ display: 'grid', gridTemplateColumns: 'minmax(150px, 1fr) minmax(170px, 1.3fr) auto', gap: 8, alignItems: 'center' }}>
                      <select
                        className="inp"
                        value={entry.student_id}
                        onChange={(e) => {
                          const val = e.target.value;
                          setTaskEntries((prev) => prev.map((r, i) => (i === idx ? { ...r, student_id: val } : r)));
                        }}
                      >
                        <option value="">All Students</option>
                        {students.map((s) => (
                          <option key={s.id} value={s.id}>
                            {s.name} ({s.reg_no || s.student_id || `STU-${s.id}`})
                          </option>
                        ))}
                      </select>
                      <input
                        className="inp"
                        required
                        placeholder="Topic for this student..."
                        value={entry.topic}
                        onChange={(e) => {
                          const val = e.target.value;
                          setTaskEntries((prev) => prev.map((r, i) => (i === idx ? { ...r, topic: val } : r)));
                        }}
                      />
                      {taskEntries.length > 1 && (
                        <button
                          type="button"
                          className="btn sm ghost"
                          style={{ color: '#ef4444', padding: '6px 10px' }}
                          onClick={() => setTaskEntries((prev) => prev.filter((_, i) => i !== idx))}
                          title="Remove row"
                        >
                          ×
                        </button>
                      )}
                    </div>
                  ))}
                </div>
              </div>

              {/* Deadline */}
              <div className="fld">
                <label>Expected Completion Date (Deadline) *</label>
                <input
                  type="date"
                  className="inp"
                  required
                  value={taskData.deadline}
                  onChange={(e) => setTaskData({ ...taskData, deadline: e.target.value })}
                />
              </div>

              {/* Initial Status */}
              <div className="fld">
                <label>Initial Status</label>
                <select
                  className="inp"
                  value={taskData.status}
                  onChange={(e) => setTaskData({ ...taskData, status: e.target.value })}
                >
                  <option value="in_progress">In Progress (Active Work Today)</option>
                  <option value="pending">Pending (Scheduled)</option>
                  <option value="completed">Completed (Already Finished)</option>
                </select>
              </div>

              {/* Description */}
              <div className="fld">
                <label>Description / Scope (Optional)</label>
                <textarea
                  className="inp"
                  rows={2}
                  placeholder="Details of what will be taught or completed..."
                  value={taskData.description}
                  onChange={(e) => setTaskData({ ...taskData, description: e.target.value })}
                />
              </div>

              {/* Remarks */}
              <div className="fld">
                <label>Daily Remarks / Notes for Admin (Optional)</label>
                <textarea
                  className="inp"
                  rows={2}
                  placeholder="e.g. Practical lab scheduled for afternoon session"
                  value={taskData.remarks}
                  onChange={(e) => setTaskData({ ...taskData, remarks: e.target.value })}
                />
              </div>

              <div className="actions">
                <button type="button" className="btn ghost" onClick={() => { setShowModal(false); setEditingTaskId(null); }} disabled={savingTask}>
                  Cancel
                </button>
                <button type="submit" className="btn" disabled={savingTask}>
                  {savingTask ? 'Saving & Syncing...' : (editingTaskId ? 'Save Changes' : (isAdmin ? 'Assign Task' : 'Add Task & Sync with Admin'))}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* VIEW TASK DETAILS MODAL */}
      {viewTask && (
        <div className="overlay" onClick={() => setViewTaskId(null)}>
          <div className="sheet" style={{ maxWidth: 460 }} onClick={(e) => e.stopPropagation()}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 12, marginBottom: 12 }}>
              <div style={{ minWidth: 0 }}>
                <h2 style={{ margin: 0, fontSize: 18, fontWeight: 700, color: 'var(--ink)' }}>{viewTask.title}</h2>
                <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap', marginTop: 8 }}>
                  {viewTask.trainer_name && (
                    <span className="pill" style={{ background: '#f3f4f6', color: '#1f2937', fontWeight: 600, fontSize: 12 }}>
                      <span style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}><UserCheck size={12} /> {viewTask.trainer_name}</span>
                    </span>
                  )}
                  {viewTask.topic && (
                    <span className="pill" style={{ background: '#ede9fe', color: '#5b21b6', fontWeight: 600, fontSize: 12 }}>
                      <span style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}><BookOpen size={12} /> Topic: {viewTask.topic}</span>
                    </span>
                  )}
                  {Array.isArray(viewTask.student_topics) && viewTask.student_topics.length > 0 && (() => {
                    const totalItems = viewTask.student_topics.length;
                    const doneItems = viewTask.student_topics.filter((st) => st.completed).length;
                    const allDone = doneItems === totalItems;
                    return (
                      <span
                        className={`pill ${allDone ? 'ok' : ''}`}
                        style={{
                          fontSize: 12,
                          fontWeight: 700,
                          border: allDone ? '1px solid #86efac' : '1px solid #c7d2fe',
                          background: allDone ? '#dcfce7' : '#eef2ff',
                          color: allDone ? '#15803d' : '#4338ca',
                        }}
                      >
                        {totalItems} student{totalItems === 1 ? '' : 's'} · {doneItems}/{totalItems} done
                      </span>
                    );
                  })()}
                </div>
              </div>
              <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexShrink: 0 }}>
                <span
                  className={`pill ${viewTask.status === 'completed' ? 'ok' : viewTask.status === 'in_progress' ? '' : 'warn'}`}
                  style={{ fontSize: 12, fontWeight: 700 }}
                >
                  {viewTask.status === 'completed' ? 'Completed' : viewTask.status === 'in_progress' ? 'In Progress' : 'Pending'}
                </span>
                <button
                  type="button"
                  onClick={() => setViewTaskId(null)}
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
                  <X size={15} />
                </button>
              </div>
            </div>

            {viewTask.description && (
              <p style={{ margin: '0 0 12px', fontSize: 13.5, color: 'var(--muted)', lineHeight: 1.5 }}>
                {viewTask.description}
              </p>
            )}

            {Array.isArray(viewTask.student_topics) && viewTask.student_topics.length > 0 ? (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 6, padding: '10px 0', borderTop: '1px solid var(--line)', borderBottom: '1px solid var(--line)', maxHeight: 240, overflowY: 'auto' }}>
                <div style={{ fontSize: 11.5, fontWeight: 700, color: 'var(--muted)', textTransform: 'uppercase', letterSpacing: '0.04em' }}>
                  Assigned Students & Topics
                </div>
                {viewTask.student_topics.map((item) => (
                  <div
                    key={item.id}
                    onClick={() => handleToggleTopicItem(viewTask.id, item.id)}
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      gap: 10,
                      padding: '8px 12px',
                      borderRadius: 10,
                      background: 'var(--surface-2)',
                      border: '1px solid var(--line)',
                      cursor: 'pointer',
                      fontSize: 13,
                    }}
                  >
                    <span style={{ display: 'inline-flex', alignItems: 'center', gap: 10, minWidth: 0 }}>
                      <button
                        type="button"
                        aria-label={item.completed ? 'Mark pending' : 'Mark done'}
                        onClick={(e) => {
                          e.stopPropagation();
                          handleToggleTopicItem(viewTask.id, item.id);
                        }}
                        style={{
                          width: 22,
                          height: 22,
                          borderRadius: 6,
                          border: item.completed ? '1.5px solid #10b981' : '1.5px solid #cbd5e1',
                          background: item.completed ? '#10b981' : '#ffffff',
                          color: '#ffffff',
                          display: 'inline-flex',
                          alignItems: 'center',
                          justifyContent: 'center',
                          flexShrink: 0,
                          cursor: 'pointer',
                          padding: 0,
                          transition: 'all 0.15s ease',
                        }}
                      >
                        {item.completed && <Check size={14} strokeWidth={3} />}
                      </button>
                      <b style={{ color: 'var(--ink)' }}>
                        {item.student_name || 'All Students'}
                      </b>
                      <span style={{ color: 'var(--muted)' }}>— {item.topic}</span>
                    </span>
                    <span className={`pill ${item.completed ? 'ok' : 'warn'}`} style={{ fontSize: 11, fontWeight: 700, flexShrink: 0 }}>
                      {item.completed ? 'Done' : 'Pending'}
                    </span>
                  </div>
                ))}
              </div>
            ) : (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 5, padding: '10px 0', borderTop: '1px solid var(--line)', borderBottom: '1px solid var(--line)', fontSize: 13 }}>
                <div>
                  Student: <b style={{ color: 'var(--ink)' }}>{viewTask.student_name || 'All Students'}</b>
                </div>
                {viewTask.topic && (
                  <div>
                    Assigned Topic: <b style={{ color: 'var(--ink)' }}>{viewTask.topic}</b>
                  </div>
                )}
              </div>
            )}

            {viewTask.remarks && (
              <div style={{ marginTop: 10, fontSize: 13, color: 'var(--muted)', fontStyle: 'italic', background: 'var(--surface-2)', padding: '7px 10px', borderRadius: 8 }}>
                Note: {viewTask.remarks}
              </div>
            )}

            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 12, marginTop: 14 }}>
              <div style={{ flex: 1, minWidth: 0, fontSize: 12.5, color: 'var(--muted)', fontWeight: 600, display: 'flex', flexDirection: 'column', gap: 2 }}>
                <div>
                  Expected Completion: <b style={{ color: 'var(--ink)' }}>{viewTask.deadline || 'Today'}</b>
                </div>
                {viewTask.completed_on && (
                  <div>
                    Settled on: <b style={{ color: 'var(--ink)' }}>{viewTask.completed_on}</b>
                  </div>
                )}
              </div>
              <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexShrink: 0 }}>
                <button
                  type="button"
                  className="btn ghost sm"
                  onClick={() => {
                    const taskToEdit = viewTask;
                    setViewTaskId(null);
                    openEditModal(taskToEdit);
                  }}
                >
                  Edit
                </button>
                <button type="button" className="btn sm" onClick={() => setViewTaskId(null)}>
                  Close
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </Layout>
  );
}
