import React, { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import Layout from '../components/Layout';
import LoadingSpinner from '../components/LoadingSpinner';
import { fetchWithAuth } from '../api';
import { useDialog } from '../context/DialogContext';
import { getDisplayName, matchesNameQuery } from '../utils/search';
import {
  Users,
  User,
  Clock,
  BookOpen,
  Calendar,
  FileText,
  Send,
  AlertCircle,
  Plus,
  Mail,
  Phone,
  CheckCheck,
  UserX,
  Trash2,
  CheckCircle2,
  Hourglass,
  XCircle,
  MinusCircle,
  Save,
  ChevronLeft,
  ChevronRight,
  UserCheck,
  Pencil,
} from 'lucide-react';

function Art() {
  return (
    <svg className="art" viewBox="0 0 330 170" aria-hidden="true">
      <defs>
        <linearGradient id="gBag" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#FFC863" />
          <stop offset="1" stopColor="#F28F2B" />
        </linearGradient>
        <linearGradient id="gTeal" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#3ED9C8" />
          <stop offset="1" stopColor="#1FA99B" />
        </linearGradient>
        <linearGradient id="gPink" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#FF93BA" />
          <stop offset="1" stopColor="#F0558A" />
        </linearGradient>
        <linearGradient id="gYel" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#FFDE74" />
          <stop offset="1" stopColor="#FFB62E" />
        </linearGradient>
      </defs>
      <ellipse cx="165" cy="166" rx="146" ry="5" fill="#2A1466" opacity=".18" />
      <circle cx="58" cy="40" r="5" fill="#FF7BAC" />
      <circle cx="26" cy="104" r="4" fill="#FFC857" />
      <circle cx="312" cy="30" r="4" fill="#34D3C5" />
      <circle cx="132" cy="22" r="3" fill="#fff" opacity=".7" />
      <circle cx="236" cy="14" r="4" fill="#FF7BAC" />
      <path d="M110 46l3 9 9 3-9 3-3 9-3-9-9-3 9-3z" fill="#fff" opacity=".92" />
      <path d="M286 52l2 6 6 2-6 2-2 6-2-6-6-2 6-2z" fill="#fff" opacity=".85" />
      
      {/* Backpack */}
      <path d="M276 72c0-17 28-17 28 0" fill="none" stroke="#E9892B" strokeWidth="6" strokeLinecap="round" />
      <rect x="256" y="70" width="64" height="96" rx="22" fill="url(#gBag)" />
      <rect x="266" y="118" width="44" height="40" rx="12" fill="#FFD488" />
      <path d="M272 132h32" stroke="#E9892B" strokeWidth="3" strokeLinecap="round" />
      <path d="M256 96c10 6 14 12 14 24" fill="none" stroke="#E9892B" strokeWidth="4" strokeLinecap="round" opacity=".6" />
      <circle cx="288" cy="98" r="4" fill="#FFF3D6" />

      {/* Books */}
      <rect x="148" y="134" width="104" height="32" rx="8" fill="url(#gTeal)" />
      <rect x="148" y="134" width="12" height="32" rx="6" fill="#178C80" />
      <rect x="236" y="140" width="12" height="20" rx="4" fill="#FFF3D6" />

      <rect x="158" y="104" width="88" height="30" rx="8" fill="url(#gPink)" />
      <rect x="158" y="104" width="12" height="30" rx="6" fill="#C93A6E" />
      <rect x="232" y="110" width="11" height="18" rx="4" fill="#FFF3D6" />

      <rect x="166" y="78" width="72" height="26" rx="8" fill="url(#gYel)" />
      <rect x="166" y="78" width="11" height="26" rx="5.5" fill="#D9921A" />
      <rect x="226" y="83" width="10" height="16" rx="4" fill="#FFF3D6" />

      {/* Mortarboard */}
      <path d="M172 52V70C172 78 186 83 202 83S232 78 232 70V52z" fill="#2A2052" />
      <path d="M142 48l60 22 60-22v6l-60 22-60-22z" fill="#231A47" />
      <path d="M202 26l60 22-60 22-60-22z" fill="#3E3280" />
      <path d="M202 26l60 22-60 6-60-6z" fill="#4C3F9A" opacity=".7" />
      <circle cx="202" cy="48" r="4" fill="#FFC857" />
      <path d="M202 48l48 8V86" fill="none" stroke="#FFC857" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" />
      <rect x="245" y="84" width="10" height="15" rx="3" fill="#FFC857" />

      {/* Diploma */}
      <g transform="rotate(-10 96 152)">
        <rect x="40" y="138" width="110" height="26" rx="13" fill="#FFF3D6" />
        <rect x="40" y="138" width="26" height="26" rx="13" fill="#EBD39A" />
        <rect x="92" y="138" width="12" height="26" fill="#E5484D" />
        <circle cx="98" cy="151" r="6" fill="#E5484D" />
      </g>
    </svg>
  );
}

export default function MentorDashboard() {
  const queryClient = useQueryClient();
  const dialog = useDialog();
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const navigate = useNavigate();

  // Interactive Form States
  const [sessionSummary, setSessionSummary] = useState('');
  const [sessionHomework, setSessionHomework] = useState('');
  const [savingSession, setSavingSession] = useState(false);

  // Assignment Modal
  const [showAssignModal, setShowAssignModal] = useState(false);
  const [assignData, setAssignData] = useState({ title: '', description: '', due_date: '', max_score: 10, batch_id: '' });

  // Expected Daily Task Modal & Filters
  const [showTaskModal, setShowTaskModal] = useState(false);
  const [taskData, setTaskData] = useState({
    title: '',
    topic: '',
    student_id: '',
    description: '',
    deadline: new Date().toISOString().split('T')[0],
    status: 'in_progress',
    remarks: '',
  });
  const [taskEntries, setTaskEntries] = useState([{ student_id: '', topic: '' }]);
  const [editingTaskId, setEditingTaskId] = useState(null);
  const [taskFilter, setTaskFilter] = useState('all');
  const [savingTask, setSavingTask] = useState(false);

  // Day-to-Day Attendance Marking State
  const [selectedAttDate, setSelectedAttDate] = useState(new Date().toISOString().split('T')[0]);
  const [attDayData, setAttDayData] = useState(null);
  const [loadingAttDay, setLoadingAttDay] = useState(false);
  const [pendingAttChanges, setPendingAttChanges] = useState({});
  const [submittingAtt, setSubmittingAtt] = useState(false);
  const [attSuccessMsg, setAttSuccessMsg] = useState('');
  const [attSearch, setAttSearch] = useState('');
  const [attPage, setAttPage] = useState(1);
  const ATT_PAGE_SIZE = 8;
  const [hoveredTaskId, setHoveredTaskId] = useState(null);
  const [expandedTaskId, setExpandedTaskId] = useState(null);
  const hoverCloseTimer = React.useRef(null);

  const handleTaskMouseEnter = (taskId) => {
    if (hoverCloseTimer.current) {
      clearTimeout(hoverCloseTimer.current);
      hoverCloseTimer.current = null;
    }
    setHoveredTaskId(taskId);
  };

  const handleTaskMouseLeave = () => {
    if (hoverCloseTimer.current) clearTimeout(hoverCloseTimer.current);
    hoverCloseTimer.current = setTimeout(() => {
      setHoveredTaskId(null);
    }, 120);
  };

  // Leave Modal
  const [showLeaveModal, setShowLeaveModal] = useState(false);
  const [leaveData, setLeaveData] = useState({ leave_type: 'casual', from_date: '', to_date: '', reason: '' });
  const [submittingLeave, setSubmittingLeave] = useState(false);

  // Complaint Modal
  const [showComplaintModal, setShowComplaintModal] = useState(false);
  const [complaintData, setComplaintData] = useState({ category: 'infrastructure', subject: '', description: '' });

  const {
    data: queriedDash,
    isLoading: dashLoading,
    error: dashError,
  } = useQuery({
    queryKey: ['mentor-dashboard'],
    queryFn: ({ signal }) => fetchWithAuth('/api/dashboard/mentor/', { signal }),
    staleTime: 0,
    refetchOnWindowFocus: true,
  });

  useEffect(() => {
    if (!queriedDash) return;
    setData(queriedDash);
    setLoading(false);
    if (queriedDash.today_session) {
      setSessionSummary(queriedDash.today_session.summary || '');
      setSessionHomework(queriedDash.today_session.homework || '');
    }
  }, [queriedDash]);

  useEffect(() => {
    if (dashError && !data) {
      setError(dashError.message || 'Failed to load trainer workspace');
      setLoading(false);
    } else if (dashLoading && !queriedDash) {
      setLoading(true);
    }
  }, [dashLoading, dashError, queriedDash, data]);

  const loadDashboard = async () => {
    await queryClient.invalidateQueries({ queryKey: ['mentor-dashboard'] });
  };

  const handleSaveSession = async (e) => {
    e.preventDefault();
    setSavingSession(true);
    try {
      await fetchWithAuth('/api/trainer/session/', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          batch_id: data?.batches?.[0]?.id,
          summary: sessionSummary,
          homework: sessionHomework,
        }),
      });
      alert('Class session saved successfully!');
      loadDashboard();
    } catch (err) {
      alert(err.message || 'Failed to save session');
    } finally {
      setSavingSession(false);
    }
  };

  const { data: queriedAttDay, isFetching: attDayFetching } = useQuery({
    queryKey: ['trainer-attendance', selectedAttDate],
    queryFn: ({ signal }) => fetchWithAuth(`/api/trainer/attendance/?date=${selectedAttDate}`, { signal }),
    enabled: Boolean(selectedAttDate),
    staleTime: 0,
    refetchOnWindowFocus: true,
  });

  useEffect(() => {
    if (queriedAttDay) {
      setAttDayData(queriedAttDay);
      setLoadingAttDay(false);
    } else if (attDayFetching) {
      setLoadingAttDay(true);
    }
  }, [queriedAttDay, attDayFetching]);

  const loadDayAttendance = async (date) => {
    await queryClient.invalidateQueries({ queryKey: ['trainer-attendance', date || selectedAttDate] });
  };

  const handleAttDateChange = async (newDate) => {
    const pendingCount = Object.keys(pendingAttChanges).length;
    if (pendingCount > 0) {
      const ok = await dialog.confirm({
        title: 'Discard Unsaved Changes?',
        message: `You have ${pendingCount} unsaved attendance changes for ${selectedAttDate}. Discard them and switch date?`,
        confirmText: 'Discard & Switch',
        danger: true,
      });
      if (!ok) return;
    }
    setPendingAttChanges({});
    setSelectedAttDate(newDate);
  };

  const shiftAttDate = (offsetDays) => {
    const d = new Date(selectedAttDate);
    d.setDate(d.getDate() + offsetDays);
    const newDate = d.toISOString().split('T')[0];
    handleAttDateChange(newDate);
  };

  const handleMarkAttendance = (studentId, newStatus) => {
    setPendingAttChanges((prev) => ({
      ...prev,
      [studentId]: { student_id: studentId, status: newStatus },
    }));

    setAttDayData((prev) => {
      const records = (prev?.records || data?.students || []).map((s) => {
        const id = s.student_id || s.id;
        return id === studentId ? { ...s, status: newStatus } : s;
      });
      const present_count = records.filter((r) => r.status === 'present' || r.status === 'P').length;
      const late_count = records.filter((r) => r.status === 'late' || r.status === 'L').length;
      const absent_count = records.filter((r) => r.status === 'absent' || r.status === 'A').length;
      const halfday_count = records.filter((r) => r.status === 'halfday' || r.status === 'HD' || r.status === 'half_day').length;
      return {
        ...prev,
        records,
        present_count,
        late_count,
        absent_count,
        halfday_count,
      };
    });
  };

  const handleMarkAllStudents = (status) => {
    const newPending = {};
    const records = (attDayData?.records || data?.students || []).map((s) => {
      const id = s.student_id || s.id;
      newPending[id] = { student_id: id, status };
      return { ...s, status };
    });
    setPendingAttChanges((prev) => ({ ...prev, ...newPending }));

    const present_count = records.filter((r) => r.status === 'present' || r.status === 'P').length;
    const late_count = records.filter((r) => r.status === 'late' || r.status === 'L').length;
    const absent_count = records.filter((r) => r.status === 'absent' || r.status === 'A').length;
    const halfday_count = records.filter((r) => r.status === 'halfday' || r.status === 'HD' || r.status === 'half_day').length;

    setAttDayData((prev) => ({
      ...prev,
      records,
      present_count,
      late_count,
      absent_count,
      halfday_count,
    }));
  };

  const handleSubmitAttendance = async () => {
    const recordsToSubmit = Object.values(pendingAttChanges);
    if (recordsToSubmit.length === 0) {
      alert('No attendance changes pending submission.');
      return;
    }

    const previousPending = pendingAttChanges;
    const count = recordsToSubmit.length;
    setPendingAttChanges({});
    setAttSuccessMsg(`Attendance updated for ${count} student(s) on ${selectedAttDate}!`);
    setTimeout(() => setAttSuccessMsg(''), 5000);

    try {
      await fetchWithAuth('/api/trainer/attendance/', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          date: selectedAttDate,
          records: recordsToSubmit,
        }),
      });
      loadDayAttendance(selectedAttDate, true);
      loadDashboard(true);
    } catch (err) {
      setPendingAttChanges(previousPending);
      setAttSuccessMsg('');
      alert(err.message || 'Error submitting attendance');
    }
  };

  const handleUpdateStudentCourseStatus = async (studentId, newStatus) => {
    const prevDash = queryClient.getQueryData(['mentor-dashboard']);
    const patchStudents = (old) =>
      old
        ? {
            ...old,
            students: (old.students || []).map((s) =>
              s.id === studentId ? { ...s, status: newStatus } : s
            ),
          }
        : old;
    setData((prev) => patchStudents(prev));
    queryClient.setQueryData(['mentor-dashboard'], (old) => patchStudents(old));
    try {
      await fetchWithAuth(`/api/students/${studentId}/status/`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ status: newStatus }),
      });
      queryClient.invalidateQueries({ queryKey: ['students'] });
    } catch (err) {
      setData(prevDash);
      queryClient.setQueryData(['mentor-dashboard'], prevDash);
      alert(err.message || 'Failed to update student course status');
    }
  };

  const [togglingTaskIds, setTogglingTaskIds] = useState({});

  const handleToggleTask = async (taskId, currentStatus) => {
    if (togglingTaskIds[taskId]) return;
    const nextStatus = currentStatus === 'completed' ? 'in_progress' : 'completed';
    const todayStr = new Date().toISOString().split('T')[0];
    const previousData = data;

    setTogglingTaskIds((prev) => ({ ...prev, [taskId]: true }));
    setData((prev) => {
      if (!prev) return prev;
      return {
        ...prev,
        tasks: (prev.tasks || []).map((t) =>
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
        ),
      };
    });

    try {
      const res = await fetchWithAuth(`/api/trainer/tasks/${taskId}/status/`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ status: nextStatus }),
      });
      setData((prev) => {
        if (!prev) return prev;
        return {
          ...prev,
          tasks: (prev.tasks || []).map((t) =>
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

  const handleToggleTopicItem = async (taskId, itemId) => {
    const todayStr = new Date().toISOString().split('T')[0];
    const previousData = data;

    setData((prev) => {
      if (!prev) return prev;
      return {
        ...prev,
        tasks: (prev.tasks || []).map((t) => {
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
        }),
      };
    });

    try {
      const res = await fetchWithAuth(`/api/trainer/tasks/${taskId}/status/`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ item_id: itemId }),
      });
      setData((prev) => {
        if (!prev) return prev;
        return {
          ...prev,
          tasks: (prev.tasks || []).map((t) =>
            t.id === taskId
              ? {
                  ...t,
                  status: res.status || t.status,
                  student_topics: res.student_topics || t.student_topics,
                  completed_on: res.completed_on || '',
                }
              : t
          ),
        };
      });
    } catch (err) {
      setData(previousData);
      alert(err.message || 'Error updating student topic');
    }
  };

  const openCreateTaskModal = () => {
    setEditingTaskId(null);
    setTaskData({
      title: '',
      topic: '',
      student_id: '',
      description: '',
      deadline: new Date().toISOString().split('T')[0],
      status: 'in_progress',
      remarks: '',
    });
    setTaskEntries([{ student_id: '', topic: '' }]);
    setShowTaskModal(true);
  };

  const openEditTaskModal = (t) => {
    setEditingTaskId(t.id);
    setTaskData({
      title: t.title || '',
      topic: t.topic || '',
      student_id: t.student_id ? String(t.student_id) : '',
      description: t.description || '',
      deadline: t.deadline || new Date().toISOString().split('T')[0],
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
      setTaskEntries([
        {
          student_id: t.student_id ? String(t.student_id) : '',
          topic: t.topic || '',
        },
      ]);
    }
    setShowTaskModal(true);
  };

  const handleCreateTask = async (e) => {
    e.preventDefault();
    const validEntries = taskEntries.filter((entry) => entry.topic.trim() || taskData.title.trim());
    if (validEntries.length === 0) {
      alert('Please enter at least one student topic or task title.');
      return;
    }
    setSavingTask(true);
    try {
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
      setShowTaskModal(false);
      setEditingTaskId(null);
      setTaskData({
        title: '',
        topic: '',
        student_id: '',
        description: '',
        deadline: new Date().toISOString().split('T')[0],
        status: 'in_progress',
        remarks: '',
      });
      setTaskEntries([{ student_id: '', topic: '' }]);
      loadDashboard(true);
    } catch (err) {
      alert(err.message || 'Failed to save task');
    } finally {
      setSavingTask(false);
    }
  };

  const handleDeleteTask = async (taskId) => {
    const ok = await dialog.confirm({
      title: 'Delete Task',
      message: 'Are you sure you want to delete this expected task?',
      confirmText: 'Delete',
      danger: true,
    });
    if (!ok) return;
    const prevDash = queryClient.getQueryData(['mentor-dashboard']);
    const patch = (old) =>
      old
        ? {
            ...old,
            daily_tasks: (old.daily_tasks || []).filter((t) => t.id !== taskId),
          }
        : old;
    setData((prev) => patch(prev));
    queryClient.setQueryData(['mentor-dashboard'], (old) => patch(old));
    try {
      await fetchWithAuth(`/api/trainer/tasks/${taskId}/status/`, {
        method: 'DELETE',
      });
    } catch (err) {
      setData(prevDash);
      queryClient.setQueryData(['mentor-dashboard'], prevDash);
      dialog.alert({ title: 'Delete Failed', message: err.message || 'Error deleting task', tone: 'error' });
    }
  };

  const handleCreateAssignment = async (e) => {
    e.preventDefault();
    try {
      await fetchWithAuth('/api/trainer/assignments/', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          ...assignData,
          batch_id: assignData.batch_id || data?.batches?.[0]?.id,
        }),
      });
      alert('Assignment created successfully!');
      setShowAssignModal(false);
      setAssignData({ title: '', description: '', due_date: '', max_score: 10, batch_id: '' });
      loadDashboard();
    } catch (err) {
      alert(err.message || 'Failed to create assignment');
    }
  };

  const handleApplyLeave = async (e) => {
    e.preventDefault();
    if (submittingLeave) return;
    setSubmittingLeave(true);
    try {
      await fetchWithAuth('/api/trainer/leave/', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(leaveData),
      });
      alert('Leave application submitted to administration.');
      setShowLeaveModal(false);
      setLeaveData({ leave_type: 'casual', from_date: '', to_date: '', reason: '' });
      loadDashboard();
    } catch (err) {
      alert(err.message || 'Failed to apply for leave');
    } finally {
      setSubmittingLeave(false);
    }
  };

  const handleFileComplaint = async (e) => {
    e.preventDefault();
    try {
      await fetchWithAuth('/api/trainer/complaints/', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(complaintData),
      });
      alert('Feedback/Complaint submitted to administration.');
      setShowComplaintModal(false);
      setComplaintData({ category: 'infrastructure', subject: '', description: '' });
      loadDashboard();
    } catch (err) {
      alert(err.message || 'Failed to submit complaint');
    }
  };

  const todayFormatted = new Date().toLocaleDateString('en-US', {
    weekday: 'long',
    month: 'long',
    day: 'numeric',
    year: 'numeric',
  });

  if (loading) {
    return (
      <Layout activeTab="dashboard">
        <LoadingSpinner label="Loading Trainer Workspace..." />
      </Layout>
    );
  }

  if (error) {
    return (
      <Layout activeTab="dashboard">
        <div className="card empty" style={{ margin: '40px auto', maxWidth: 400, color: 'var(--bad)' }}>
          {error}
        </div>
      </Layout>
    );
  }

  const trainer = data?.trainer || {};
  const metrics = data?.metrics || {};
  const batches = data?.batches || [];
  const students = data?.students || [];
  const tasks = data?.tasks || [];
  const assignments = data?.assignments || [];
  const leaves = data?.leave_requests || [];
  const complaints = data?.complaints || [];

  const todayStr = new Date().toISOString().split('T')[0];
  const filteredTasks = tasks.filter((t) => {
    if (taskFilter === 'today') return t.deadline === todayStr;
    if (taskFilter === 'pending') return t.status !== 'completed';
    if (taskFilter === 'completed') return t.status === 'completed';
    return true;
  });

  const rosterRecords = attDayData?.records || students;
  const filteredAttendance = rosterRecords.filter((s) =>
    matchesNameQuery(attSearch, getDisplayName(s))
  );

  const totalAttPages = Math.max(1, Math.ceil(filteredAttendance.length / ATT_PAGE_SIZE));
  const safeAttPage = Math.min(attPage, totalAttPages);
  const attStartIdx = (safeAttPage - 1) * ATT_PAGE_SIZE;
  const paginatedAttendance = filteredAttendance.slice(attStartIdx, attStartIdx + ATT_PAGE_SIZE);

  return (
    <Layout activeTab="dashboard">
      {/* Top Banner - Exactly matches Admin Dashboard */}
      <section className="banner">
        <div className="txt">
          <div className="date">{todayFormatted}</div>
          <h1>Welcome back, {trainer.name || 'Trainer'}!</h1>
          <p>{trainer.designation ? `${trainer.designation} · ${trainer.course_name || 'Faculty'}` : 'Always stay updated in your trainer portal'}</p>
        </div>
        <Art />
      </section>

      {/* Section: Students Day Attendance (Live Marking) - Full width before Overview */}
      <div className="sec" id="student-attendance" style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 10 }}>
        <h2>Students Day Attendance (Live Marking)</h2>
        <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
          <Link to="/students" className="seeall" style={{ fontWeight: 600 }}>+ Add / Enroll Student</Link>
          <span style={{ color: 'var(--line)' }}>|</span>
          <Link to="/attendance" className="seeall" style={{ fontWeight: 600 }}>Full Attendance Graph →</Link>
        </div>
      </div>

      <div className="card" style={{ padding: '20px', borderLeft: '4px solid #4f46e5', marginBottom: '24px' }}>
            {/* Success Message Banner */}
            {attSuccessMsg && (
              <div style={{
                marginBottom: 14,
                padding: '10px 16px',
                background: '#f0fdf4',
                border: '1px solid #bbf7d0',
                color: '#15803d',
                borderRadius: 8,
                fontSize: 13,
                fontWeight: 600,
              }}>
                {attSuccessMsg}
              </div>
            )}

            {/* Date Picker Bar & Action Controls */}
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 10, background: 'var(--surface-2)', padding: '12px 14px', borderRadius: 10, marginBottom: 14 }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                <span style={{ fontSize: 13, fontWeight: 700, color: 'var(--ink)', display: 'inline-flex', alignItems: 'center', gap: 6 }}>
                  <Calendar size={14} /> Date:
                </span>
                <input
                  type="date"
                  className="inp"
                  style={{ width: 'auto', height: 34, padding: '4px 8px', fontSize: 13, fontWeight: 600 }}
                  value={selectedAttDate}
                  onChange={(e) => handleAttDateChange(e.target.value)}
                />
                <button type="button" className="btn sm ghost" onClick={() => shiftAttDate(-1)} title="Previous Day" style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}>
                  <ChevronLeft size={14} /> Prev Day
                </button>
                <button
                  type="button"
                  className={`btn sm ${selectedAttDate === todayStr ? '' : 'ghost'}`}
                  onClick={() => handleAttDateChange(todayStr)}
                >
                  Today
                </button>
              </div>

              {/* Batch Actions */}
              <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                <button
                  type="button"
                  className="btn sm"
                  style={{ background: '#10b981', color: '#fff', border: 'none', display: 'inline-flex', alignItems: 'center', gap: 5 }}
                  onClick={() => handleMarkAllStudents('present')}
                >
                  <CheckCheck size={14} /> Mark All Present
                </button>
                <button
                  type="button"
                  className="btn sm ghost"
                  style={{ color: '#ef4444', display: 'inline-flex', alignItems: 'center', gap: 5 }}
                  onClick={() => handleMarkAllStudents('absent')}
                >
                  <UserX size={14} /> Mark All Absent
                </button>
                <button
                  type="button"
                  className="btn sm"
                  disabled={submittingAtt || Object.keys(pendingAttChanges).length === 0}
                  onClick={handleSubmitAttendance}
                  style={{
                    background: Object.keys(pendingAttChanges).length > 0 ? '#4f46e5' : '#cbd5e1',
                    color: Object.keys(pendingAttChanges).length > 0 ? '#fff' : '#64748b',
                    border: 'none',
                    fontWeight: 700,
                    display: 'flex',
                    alignItems: 'center',
                    gap: 6,
                    cursor: Object.keys(pendingAttChanges).length > 0 ? 'pointer' : 'not-allowed',
                    padding: '6px 14px',
                  }}
                >
                  <Save size={14} />
                  {submittingAtt
                    ? 'Submitting...'
                    : `Submit Attendance ${Object.keys(pendingAttChanges).length > 0 ? `(${Object.keys(pendingAttChanges).length})` : ''}`}
                </button>
              </div>
            </div>

            {/* Quick Metrics Bar & Search */}
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 10, marginBottom: 14 }}>
              <div
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: 12,
                  flexWrap: 'wrap',
                  background: 'var(--surface-2)',
                  padding: '7px 14px',
                  borderRadius: 8,
                  border: '1px solid var(--line)',
                  fontSize: 13,
                  color: 'var(--muted)',
                }}
              >
                <span>Present: <b style={{ color: 'var(--ink)', fontWeight: 700 }}>{attDayData?.present_count ?? metrics.present_today ?? 0}</b></span>
                <span style={{ color: 'var(--line)' }}>|</span>
                <span>Late: <b style={{ color: 'var(--ink)', fontWeight: 700 }}>{attDayData?.late_count ?? 0}</b></span>
                <span style={{ color: 'var(--line)' }}>|</span>
                <span>Half Day: <b style={{ color: 'var(--ink)', fontWeight: 700 }}>{attDayData?.halfday_count ?? 0}</b></span>
                <span style={{ color: 'var(--line)' }}>|</span>
                <span>Absent: <b style={{ color: 'var(--ink)', fontWeight: 700 }}>{attDayData?.absent_count ?? metrics.absent_today ?? 0}</b></span>
              </div>

              <input
                type="text"
                className="inp"
                placeholder="Search student by name..."
                style={{ width: '240px', padding: '6px 12px', fontSize: 13 }}
                value={attSearch}
                onChange={(e) => {
                  setAttSearch(e.target.value);
                  setAttPage(1);
                }}
              />
            </div>

            {/* Attendance Roster Table */}
            {loadingAttDay ? (
              <div style={{ padding: 24, textAlign: 'center', color: 'var(--muted)', fontSize: 13 }}>
                Loading attendance records...
              </div>
            ) : (
              <>
              <div style={{ overflowX: 'auto', border: '1px solid var(--line)', borderRadius: 10, minHeight: totalAttPages > 1 ? 560 : 'auto' }}>
                <table style={{ width: '100%', borderCollapse: 'collapse', textAlign: 'left', fontSize: 13.5 }}>
                  <thead>
                    <tr style={{ background: 'var(--surface-2)', borderBottom: '1px solid var(--line)', color: 'var(--muted)' }}>
                      <th style={{ padding: '11px 14px', fontSize: 12, fontWeight: 700, letterSpacing: '0.03em', textTransform: 'uppercase' }}>Student</th>
                      <th style={{ padding: '11px 14px', fontSize: 12, fontWeight: 700, letterSpacing: '0.03em', textTransform: 'uppercase' }}>Course / Track</th>
                      <th style={{ padding: '11px 14px', fontSize: 12, fontWeight: 700, letterSpacing: '0.03em', textTransform: 'uppercase', textAlign: 'center', width: 135 }}>Status</th>
                      <th style={{ padding: '11px 14px', fontSize: 12, fontWeight: 700, letterSpacing: '0.03em', textTransform: 'uppercase', textAlign: 'right' }}>Marking Action</th>
                    </tr>
                  </thead>
                  <tbody>
                    {paginatedAttendance.length === 0 ? (
                      <tr>
                        <td colSpan={4} style={{ padding: 24, textAlign: 'center', color: 'var(--muted)', fontSize: 14, fontWeight: 600 }}>
                          No students found.
                        </td>
                      </tr>
                    ) : (
                      paginatedAttendance.map((s) => {
                        const sId = s.student_id || s.id;
                        const st = (s.status || '').toLowerCase();
                        const isPresent = st === 'present' || st === 'p';
                        const isLate = st === 'late' || st === 'l';
                        const isHalfDay = st === 'halfday' || st === 'hd' || st === 'half_day';
                        const isAbsent = st === 'absent' || st === 'a';

                        return (
                          <tr key={sId} style={{ borderBottom: '1px solid var(--line)', background: pendingAttChanges[sId] ? '#ede9fe' : 'var(--surface)' }}>
                            <td style={{ padding: '11px 14px' }}>
                              <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                                <span className="av sm" style={{ '--h': 210, fontWeight: 700, flexShrink: 0 }}>
                                  {(s.name || 'S').slice(0, 2).toUpperCase()}
                                </span>
                                <div style={{ minWidth: 0 }}>
                                  <b style={{ color: 'var(--ink)', fontSize: 14, fontWeight: 700, display: 'block', whiteSpace: 'nowrap' }}>{s.name}</b>
                                  <div style={{ fontSize: 12, fontWeight: 600, color: 'var(--muted)' }}>{s.reg_no || `STU-${sId}`}</div>
                                </div>
                              </div>
                            </td>
                            <td style={{ padding: '11px 14px', color: 'var(--ink)', fontSize: 13.5, fontWeight: 600, whiteSpace: 'nowrap' }}>
                              {s.track || s.course_name || 'General'}
                            </td>
                            <td style={{ padding: '11px 14px', textAlign: 'center', verticalAlign: 'middle', whiteSpace: 'nowrap' }}>
                              <div style={{ display: 'inline-flex', alignItems: 'center', justifyContent: 'center', gap: 6 }}>
                                {isPresent && (
                                  <span style={{ minWidth: 108, height: 28, padding: '0 10px', borderRadius: 999, fontSize: 13, fontWeight: 700, display: 'inline-flex', alignItems: 'center', justifyContent: 'center', gap: 5, background: '#dcfce7', border: '1px solid #bbf7d0', color: '#15803d', whiteSpace: 'nowrap' }}>
                                    <CheckCircle2 size={14} /> Present
                                  </span>
                                )}
                                {isLate && (
                                  <span style={{ minWidth: 108, height: 28, padding: '0 10px', borderRadius: 999, fontSize: 13, fontWeight: 700, display: 'inline-flex', alignItems: 'center', justifyContent: 'center', gap: 5, background: '#fefce8', border: '1px solid #fde047', color: '#a16207', whiteSpace: 'nowrap' }}>
                                    <Clock size={14} /> Late
                                  </span>
                                )}
                                {isHalfDay && (
                                  <span style={{ minWidth: 108, height: 28, padding: '0 10px', borderRadius: 999, fontSize: 13, fontWeight: 700, display: 'inline-flex', alignItems: 'center', justifyContent: 'center', gap: 5, background: '#fff7ed', border: '1px solid #fed7aa', color: '#c2410c', whiteSpace: 'nowrap' }}>
                                    <Hourglass size={14} /> Half Day
                                  </span>
                                )}
                                {isAbsent && (
                                  <span style={{ minWidth: 108, height: 28, padding: '0 10px', borderRadius: 999, fontSize: 13, fontWeight: 700, display: 'inline-flex', alignItems: 'center', justifyContent: 'center', gap: 5, background: '#fef2f2', border: '1px solid #fecaca', color: '#b91c1c', whiteSpace: 'nowrap' }}>
                                    <XCircle size={14} /> Absent
                                  </span>
                                )}
                                {!isPresent && !isLate && !isHalfDay && !isAbsent && (
                                  <span style={{ minWidth: 108, height: 28, padding: '0 10px', borderRadius: 999, fontSize: 13, fontWeight: 600, display: 'inline-flex', alignItems: 'center', justifyContent: 'center', gap: 5, background: '#f1f5f9', border: '1px solid #cbd5e1', color: '#475569', whiteSpace: 'nowrap' }}>
                                    <MinusCircle size={14} /> Unmarked
                                  </span>
                                )}
                              </div>
                            </td>
                            <td style={{ padding: '11px 14px', textAlign: 'right', whiteSpace: 'nowrap' }}>
                              <div style={{ display: 'inline-flex', gap: 6, flexWrap: 'nowrap', justifyContent: 'flex-end' }}>
                                <button
                                  type="button"
                                  className={`btn sm ${isPresent ? '' : 'ghost'}`}
                                  style={{ padding: '6px 12px', fontSize: 12.5, fontWeight: 700, whiteSpace: 'nowrap', background: isPresent ? '#10b981' : 'transparent', borderColor: '#10b981', color: isPresent ? '#fff' : '#10b981' }}
                                  onClick={() => handleMarkAttendance(sId, 'present')}
                                >
                                  Present
                                </button>
                                <button
                                  type="button"
                                  className={`btn sm ${isLate ? 'warn' : 'ghost'}`}
                                  style={{ padding: '6px 12px', fontSize: 12.5, fontWeight: 700, whiteSpace: 'nowrap', background: isLate ? '#f59e0b' : 'transparent', borderColor: '#f59e0b', color: isLate ? '#fff' : '#b45309' }}
                                  onClick={() => handleMarkAttendance(sId, 'late')}
                                >
                                  Late
                                </button>
                                <button
                                  type="button"
                                  className={`btn sm ${isHalfDay ? '' : 'ghost'}`}
                                  style={{ padding: '6px 12px', fontSize: 12.5, fontWeight: 700, whiteSpace: 'nowrap', background: isHalfDay ? '#ea580c' : 'transparent', borderColor: '#ea580c', color: isHalfDay ? '#fff' : '#ea580c' }}
                                  onClick={() => handleMarkAttendance(sId, 'halfday')}
                                >
                                  Half Day
                                </button>
                                <button
                                  type="button"
                                  className={`btn sm ${isAbsent ? 'bad' : 'ghost'}`}
                                  style={{ padding: '6px 12px', fontSize: 12.5, fontWeight: 700, whiteSpace: 'nowrap', background: isAbsent ? '#ef4444' : 'transparent', borderColor: '#ef4444', color: isAbsent ? '#fff' : '#dc2626' }}
                                  onClick={() => handleMarkAttendance(sId, 'absent')}
                                >
                                  Absent
                                </button>
                              </div>
                            </td>
                          </tr>
                        );
                      })
                    )}
                  </tbody>
                </table>
              </div>
              {filteredAttendance.length > 0 && (
                <div
                  style={{
                    marginTop: 14,
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    flexWrap: 'wrap',
                    gap: 10,
                  }}
                >
                  <div style={{ fontSize: 14, color: 'var(--muted)', fontWeight: 600 }}>
                    Showing <b style={{ color: 'var(--ink)' }}>{attStartIdx + 1}</b>–
                    <b style={{ color: 'var(--ink)' }}>{Math.min(attStartIdx + ATT_PAGE_SIZE, filteredAttendance.length)}</b> of{' '}
                    <b style={{ color: 'var(--ink)' }}>{filteredAttendance.length}</b> students
                  </div>

                  {totalAttPages > 1 && (
                    <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
                      <button
                        type="button"
                        className="btn sm ghost"
                        disabled={safeAttPage <= 1}
                        onClick={() => setAttPage((p) => Math.max(1, p - 1))}
                      >
                        Prev
                      </button>
                      {Array.from({ length: totalAttPages }, (_, idx) => idx + 1).map((pg) => (
                        <button
                          key={pg}
                          type="button"
                          className={`btn sm ${pg === safeAttPage ? '' : 'ghost'}`}
                          onClick={() => setAttPage(pg)}
                          style={{ minWidth: 36 }}
                        >
                          {pg}
                        </button>
                      ))}
                      <button
                        type="button"
                        className="btn sm ghost"
                        disabled={safeAttPage >= totalAttPages}
                        onClick={() => setAttPage((p) => Math.min(totalAttPages, p + 1))}
                      >
                        Next
                      </button>
                    </div>
                  )}
                </div>
              )}
              </>
            )}
          </div>

      {/* Main Dashboard Grid */}
      <div className="dash" style={{ gridTemplateColumns: 'minmax(0, 1fr)' }}>
        {/* Left Column (Primary Content) */}
        <div className="dcol">
          {/* Overview Section */}
          <div className="sec">
            <h2>Overview</h2>
          </div>
          <div className="stats">
            <Link className="stat feat" to="/students">
              <span className="ic">
                <svg className="i" viewBox="0 0 24 24" aria-hidden="true">
                  <path d="M12 4L2 9l10 5 10-5-10-5z" />
                  <path d="M6 11.5V16c0 1.5 2.7 3 6 3s6-1.5 6-3v-4.5" />
                  <path d="M22 9v6" />
                </svg>
              </span>
              <b>{metrics.students_count || 0}</b>
              <span className="l">Assigned students</span>
            </Link>

            <div className="stat">
              <span className="ic">
                <svg className="i" viewBox="0 0 24 24" aria-hidden="true">
                  <path d="M12 3l9 5-9 5-9-5 9-5z" />
                  <path d="M3 12.5l9 5 9-5" />
                  <path d="M3 17l9 5 9-5" />
                </svg>
              </span>
              <b>{metrics.batches_count || 0}</b>
              <span className="l">Active batches</span>
            </div>

            <Link className="stat" to="/attendance">
              <span className="ic">
                <svg className="i" viewBox="0 0 24 24" aria-hidden="true">
                  <rect x="3" y="4.5" width="18" height="16.5" rx="3" />
                  <path d="M8 2.5v4M16 2.5v4M3 10h18" />
                  <path d="M8.5 15.2l2.3 2.3 4.7-4.7" />
                </svg>
              </span>
              <b>{metrics.present_today || 0}</b>
              <span className="l">Attendance today ({metrics.attendance_rate || 0}%)</span>
            </Link>

            <a className="stat" href="#daily-tasks">
              <span className="ic">
                <svg className="i" viewBox="0 0 24 24" aria-hidden="true">
                  <path d="M9 11l3 3L22 4" />
                  <path d="M21 12v7a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11" />
                </svg>
              </span>
              <b>{metrics.open_tasks_count || 0}</b>
              <span className="l">Open tasks</span>
            </a>
          </div>

          {/* Section: Day-to-Day Expected Tasks */}
          <div className="sec" id="daily-tasks" style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 10 }}>
            <h2>Day-to-Day Expected Tasks & Completion</h2>
            <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
              <Link to="/daily-tasks" className="seeall" style={{ fontWeight: 600 }}>Open Task Manager →</Link>
              <button className="btn sm" onClick={openCreateTaskModal} style={{ whiteSpace: 'nowrap' }}>
                + Add Expected Task
              </button>
            </div>
          </div>

          <div className="card" style={{ padding: '20px' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 12, marginBottom: '14px' }}>
              <div className="tabs" style={{ marginBottom: 0 }}>
                {[
                  ['all', 'All Tasks', tasks.length],
                  ['today', "Today's Target", tasks.filter((t) => t.deadline === todayStr).length],
                  ['pending', 'Pending / In Progress', tasks.filter((t) => t.status !== 'completed').length],
                  ['completed', 'Completed', tasks.filter((t) => t.status === 'completed').length],
                ].map(([key, label, count]) => (
                  <button
                    key={key}
                    role="tab"
                    aria-selected={taskFilter === key}
                    onClick={() => setTaskFilter(key)}
                  >
                    {label} ({count})
                  </button>
                ))}
              </div>
            </div>

            {filteredTasks.length > 0 ? (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                {filteredTasks.map((t) => {
                  const isToday = t.deadline === todayStr;
                  const isDone = t.status === 'completed';
                  return (
                    <div
                      className={`trow ${isDone ? 'done' : ''}`}
                      key={t.id}
                      style={{
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'space-between',
                        flexWrap: 'wrap',
                        gap: 10,
                        padding: '12px 16px',
                        borderLeft: isDone ? '4px solid #10b981' : isToday ? '4px solid #6366f1' : '4px solid transparent',
                        marginBottom: 0,
                      }}
                    >
                      {/* Left: Task Title + Metadata (Click to Expand Checklist) */}
                      <div
                        className="tx"
                        style={{ flex: '1 1 260px', minWidth: 0, maxWidth: '100%', position: 'relative' }}
                      >
                        <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                          <b
                            onClick={() => {
                              if (Array.isArray(t.student_topics) && t.student_topics.length > 0) {
                                setExpandedTaskId((cur) => (cur === t.id ? null : t.id));
                              }
                            }}
                            style={{
                              fontSize: '15px',
                              fontWeight: 700,
                              color: isDone ? '#475569' : 'var(--ink)',
                              display: 'inline-block',
                              lineHeight: 1.35,
                              cursor: 'pointer',
                            }}
                          >
                            {t.title}
                          </b>
                          <span className={`pill ${isDone ? 'ok' : t.status === 'in_progress' ? '' : 'warn'}`} style={{ fontSize: 11.5, fontWeight: 700 }}>
                            {isDone ? 'Completed' : t.status === 'in_progress' ? 'In Progress' : 'Pending'}
                          </span>
                          {Array.isArray(t.student_topics) && t.student_topics.length > 0 && (() => {
                            const totalItems = t.student_topics.length;
                            const doneItems = t.student_topics.filter((st) => st.completed).length;
                            const allDone = doneItems === totalItems;
                            return (
                              <button
                                type="button"
                                onClick={() => setExpandedTaskId((cur) => (cur === t.id ? null : t.id))}
                                className={`pill ${allDone ? 'ok' : ''}`}
                                style={{
                                  fontSize: 11.5,
                                  fontWeight: 700,
                                  cursor: 'pointer',
                                  border: allDone ? '1px solid #86efac' : '1px solid #c7d2fe',
                                  background: allDone ? '#dcfce7' : '#eef2ff',
                                  color: allDone ? '#15803d' : '#4338ca',
                                }}
                                title="Click to view & check off each student's topic"
                              >
                                {totalItems} student{totalItems === 1 ? '' : 's'} · {doneItems}/{totalItems} done
                              </button>
                            );
                          })()}
                        </div>

                        <div style={{ display: 'flex', alignItems: 'center', gap: 12, flexWrap: 'wrap', marginTop: 6, fontSize: 12.5, fontWeight: 600, color: 'var(--muted)' }}>
                          <span style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}>
                            <Calendar size={12} /> Expected Completion: <b style={{ color: 'var(--ink)', fontWeight: 700 }}>{t.deadline || 'Today'}</b>
                          </span>
                        </div>

                        {expandedTaskId === t.id && Array.isArray(t.student_topics) && t.student_topics.length > 0 && (
                          <div
                            style={{
                              marginTop: 10,
                              padding: '10px 12px',
                              borderRadius: 10,
                              background: 'var(--surface-2)',
                              border: '1px solid var(--line)',
                              display: 'flex',
                              flexDirection: 'column',
                              gap: 8,
                            }}
                          >
                            {t.student_topics.map((item) => (
                              <label
                                key={item.id}
                                style={{
                                  display: 'flex',
                                  alignItems: 'center',
                                  justifyContent: 'space-between',
                                  gap: 10,
                                  padding: '6px 8px',
                                  borderRadius: 8,
                                  background: 'var(--surface)',
                                  border: '1px solid var(--line)',
                                  cursor: 'pointer',
                                  fontSize: 13.5,
                                }}
                              >
                                <span style={{ display: 'inline-flex', alignItems: 'center', gap: 8 }}>
                                  <input
                                    type="checkbox"
                                    checked={!!item.completed}
                                    onChange={() => handleToggleTopicItem(t.id, item.id)}
                                    style={{ width: 16, height: 16, accentColor: '#10b981', cursor: 'pointer' }}
                                  />
                                  <b style={{ color: 'var(--ink)', textDecoration: item.completed ? 'line-through' : 'none' }}>
                                    {item.student_name || 'All Students'}
                                  </b>
                                  <span style={{ color: 'var(--muted)' }}>— {item.topic}</span>
                                </span>
                                <span className={`pill ${item.completed ? 'ok' : 'warn'}`} style={{ fontSize: 11, fontWeight: 700 }}>
                                  {item.completed ? 'Done' : 'Pending'}
                                </span>
                              </label>
                            ))}
                          </div>
                        )}

                      </div>

                      {/* Right: Actions */}
                      <div className="task-actions">
                        <button
                          type="button"
                          className={`btn ${isDone ? 'ghost' : 'sm'} task-status-btn`}
                          onClick={() => handleToggleTask(t.id, t.status)}
                        >
                          {isDone ? 'Reopen' : 'Mark Completed'}
                        </button>
                        <button
                          type="button"
                          className="btn ghost sm task-icon-btn"
                          title="Edit task"
                          onClick={() => openEditTaskModal(t)}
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
                          <Trash2 size={14} />
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            ) : (
              <div className="empty" style={{ padding: '20px' }}>
                No tasks logged for this filter.
              </div>
            )}
          </div>
        </div>

      </div>

      {/* CREATE ASSIGNMENT MODAL */}
      {showAssignModal && (
        <div className="overlay" onClick={() => setShowAssignModal(false)}>
          <div className="sheet" onClick={(e) => e.stopPropagation()}>
            <h2>Create New Assignment</h2>
            <form onSubmit={handleCreateAssignment}>
              <div className="fld">
                <label>Assignment Title *</label>
                <input
                  className="inp"
                  required
                  placeholder="e.g. Week 3: React Router & Context Lab"
                  value={assignData.title}
                  onChange={(e) => setAssignData({ ...assignData, title: e.target.value })}
                />
              </div>
              <div className="fld">
                <label>Target Batch *</label>
                <select
                  className="inp"
                  value={assignData.batch_id}
                  onChange={(e) => setAssignData({ ...assignData, batch_id: e.target.value })}
                  required
                >
                  <option value="">Select Batch</option>
                  {batches.map((b) => (
                    <option key={b.id} value={b.id}>
                      {b.name} ({b.course_name})
                    </option>
                  ))}
                </select>
              </div>
              <div className="fld">
                <label>Due Date *</label>
                <input
                  className="inp"
                  type="date"
                  required
                  value={assignData.due_date}
                  onChange={(e) => setAssignData({ ...assignData, due_date: e.target.value })}
                />
              </div>
              <div className="fld">
                <label>Max Score</label>
                <input
                  className="inp"
                  type="number"
                  min="1"
                  value={assignData.max_score}
                  onChange={(e) => setAssignData({ ...assignData, max_score: parseInt(e.target.value) || 10 })}
                />
              </div>
              <div className="fld">
                <label>Instructions & Description</label>
                <textarea
                  className="inp"
                  rows={3}
                  placeholder="Detailed guidelines and submission requirements..."
                  value={assignData.description}
                  onChange={(e) => setAssignData({ ...assignData, description: e.target.value })}
                />
              </div>
              <div className="actions">
                <button type="button" className="btn ghost" onClick={() => setShowAssignModal(false)}>
                  Cancel
                </button>
                <button type="submit" className="btn">
                  Publish Assignment
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* APPLY LEAVE MODAL */}
      {showLeaveModal && (
        <div className="overlay" onClick={() => setShowLeaveModal(false)}>
          <div className="sheet" onClick={(e) => e.stopPropagation()}>
            <h2>Apply for Leave</h2>
            <form onSubmit={handleApplyLeave}>
              <div className="fld">
                <label>Leave Type</label>
                <select
                  className="inp"
                  value={leaveData.leave_type}
                  onChange={(e) => setLeaveData({ ...leaveData, leave_type: e.target.value })}
                >
                  <option value="casual">Casual Leave</option>
                  <option value="sick">Sick Leave</option>
                  <option value="emergency">Emergency Leave</option>
                  <option value="other">Other</option>
                </select>
              </div>
              <div className="fld">
                <label>From Date</label>
                <input
                  className="inp"
                  type="date"
                  required
                  value={leaveData.from_date}
                  onChange={(e) => setLeaveData({ ...leaveData, from_date: e.target.value })}
                />
              </div>
              <div className="fld">
                <label>To Date</label>
                <input
                  className="inp"
                  type="date"
                  required
                  value={leaveData.to_date}
                  onChange={(e) => setLeaveData({ ...leaveData, to_date: e.target.value })}
                />
              </div>
              <div className="fld">
                <label>Description / Reason *</label>
                <textarea
                  className="inp"
                  rows={3}
                  required
                  placeholder="Describe the reason for your leave request..."
                  value={leaveData.reason}
                  onChange={(e) => setLeaveData({ ...leaveData, reason: e.target.value })}
                />
              </div>
              <div className="actions">
                <button type="button" className="btn ghost" onClick={() => setShowLeaveModal(false)}>
                  Cancel
                </button>
                <button type="submit" className="btn" disabled={submittingLeave}>
                  {submittingLeave ? 'Submitting...' : 'Submit Application'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* REPORT ISSUE / COMPLAINT MODAL */}
      {showComplaintModal && (
        <div className="overlay" onClick={() => setShowComplaintModal(false)}>
          <div className="sheet" onClick={(e) => e.stopPropagation()}>
            <h2>Report Issue / Complaint</h2>
            <form onSubmit={handleFileComplaint}>
              <div className="fld">
                <label>Category</label>
                <select
                  className="inp"
                  value={complaintData.category}
                  onChange={(e) => setComplaintData({ ...complaintData, category: e.target.value })}
                >
                  <option value="infrastructure">Lab / Infrastructure</option>
                  <option value="student_issue">Student Behavior / Attendance</option>
                  <option value="schedule">Schedule Conflict</option>
                  <option value="admin_support">Administration Support</option>
                  <option value="other">Other</option>
                </select>
              </div>
              <div className="fld">
                <label>Subject</label>
                <input
                  className="inp"
                  required
                  placeholder="e.g. Projector in Lab 2 not functioning"
                  value={complaintData.subject}
                  onChange={(e) => setComplaintData({ ...complaintData, subject: e.target.value })}
                />
              </div>
              <div className="fld">
                <label>Detailed Description</label>
                <textarea
                  className="inp"
                  rows={3}
                  required
                  placeholder="Explain the issue in detail..."
                  value={complaintData.description}
                  onChange={(e) => setComplaintData({ ...complaintData, description: e.target.value })}
                />
              </div>
              <div className="actions">
                <button type="button" className="btn ghost" onClick={() => setShowComplaintModal(false)}>
                  Cancel
                </button>
                <button type="submit" className="btn">
                  Submit to Admin
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ADD / EDIT EXPECTED DAILY TASK MODAL */}
      {showTaskModal && (
        <div className="overlay" onClick={() => { setShowTaskModal(false); setEditingTaskId(null); }}>
          <div className="sheet" onClick={(e) => e.stopPropagation()}>
            <h2>{editingTaskId ? 'Edit Expected Day Task' : 'Add Expected Task Completion'}</h2>
            <p className="small muted" style={{ marginBottom: '14px' }}>
              Set your day-to-day expected task target. This will automatically settle into the administration system so the admin can monitor progress.
            </p>
            <form onSubmit={handleCreateTask}>
              <div className="fld">
                <label>Day Plan / Task Title (Optional if topics filled)</label>
                <input
                  className="inp"
                  placeholder="e.g. Daily Topic Coverage (or leave blank to use each topic)"
                  value={taskData.title}
                  onChange={(e) => setTaskData({ ...taskData, title: e.target.value })}
                />
              </div>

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
                        Fill All My Students ({students.length})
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

              <div className="fld">
                <label>Daily Remarks / Notes for Admin (Optional)</label>
                <textarea
                  className="inp"
                  rows={2}
                  placeholder="e.g. Batch A practical lab scheduled for 2:00 PM"
                  value={taskData.remarks}
                  onChange={(e) => setTaskData({ ...taskData, remarks: e.target.value })}
                />
              </div>

              <div className="actions">
                <button type="button" className="btn ghost" onClick={() => { setShowTaskModal(false); setEditingTaskId(null); }} disabled={savingTask}>
                  Cancel
                </button>
                <button type="submit" className="btn" disabled={savingTask}>
                  {savingTask ? 'Saving & Syncing...' : (editingTaskId ? 'Save Changes' : 'Add Task & Settle with Admin')}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </Layout>
  );
}
