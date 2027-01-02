import React, { useState, useEffect } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { useQueryClient } from '@tanstack/react-query';
import Layout from '../components/Layout';
import { Users, Search, FileText, ShieldCheck, CheckCheck, Clock, Ban, Trash2, Award, MoreHorizontal, ChevronLeft, ChevronRight, Eye, AlertTriangle, CheckCircle2, Plus, Calendar } from 'lucide-react';

import { fetchWithAuth, getCachedData } from '../api';
import { useAuth } from '../context/AuthContext';
import { useCourses, useStudents, useTrainers } from '../hooks/useQueries';
import { getDisplayName, matchesNameQuery } from '../utils/search';
import { normalizeExternalUrl } from '../utils/url';

export default function Students() {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const queryClient = useQueryClient();
  const { user } = useAuth();
  const cachedStudents = getCachedData('/api/students/');
  const cachedStudentList = cachedStudents ? (Array.isArray(cachedStudents) ? cachedStudents : cachedStudents.results || []) : [];
  const [students, setStudents] = useState(cachedStudentList);
  const [trainers, setTrainers] = useState(() => {
    const ct = getCachedData('/api/trainers/');
    return ct ? (Array.isArray(ct) ? ct : ct.results || []) : [];
  });
  const [loading, setLoading] = useState(!cachedStudents);
  const [error, setError] = useState('');
  const [search, setSearch] = useState('');
  const [courseFilter, setCourseFilter] = useState('ALL');
  const [selectedTrainerId, setSelectedTrainerId] = useState('ALL');
  const [statusTabFilter, setStatusTabFilter] = useState(() => searchParams.get('status') || 'ALL');
  const highlightId = searchParams.get('highlight');
  const highlightName = searchParams.get('highlightName');

  useEffect(() => {
    const paramStatus = searchParams.get('status');
    if (paramStatus) {
      setStatusTabFilter(paramStatus);
      setCurrentPage(1);
    }
  }, [searchParams]);

  const isHighlightedStudent = (s) => {
    if (highlightId && String(s.id) === String(highlightId)) return true;
    if (highlightName) {
      const target = highlightName.trim().toLowerCase();
      const sName = (s.full_name || s.name || '').trim().toLowerCase();
      if (sName && sName === target) return true;
    }
    return false;
  };
  const [sortBy, setSortBy] = useState('name_asc');
  const [selectedStudent, setSelectedStudent] = useState(null);
  const [currentPage, setCurrentPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);
  const [openActionMenuId, setOpenActionMenuId] = useState(null);
  const [confirmDialog, setConfirmDialog] = useState(null);

  // New Student Modal
  const [showAddModal, setShowAddModal] = useState(false);
  const [courses, setCourses] = useState([]);
  const [formData, setFormData] = useState({
    name: '',
    username: '',
    email: '',
    phone: '',
    trainer_id: '',
    course_id: '',
    course_type: 'offline',
    joined_on: new Date().toISOString().split('T')[0],
    resume_url: '',
    resume_file: null,
    linkedin_url: '',
    github_url: '',
  });
  const [submitting, setSubmitting] = useState(false);

  const isTrainer = user?.role === 'MENTOR' || user?.role === 'TRAINER';

  const {
    data: queriedStudents,
    isLoading: studentsLoading,
    error: studentsQueryError,
  } = useStudents();

  const { data: queriedTrainers } = useTrainers();
  const { data: queriedCourses } = useCourses();

  useEffect(() => {
    if (queriedStudents) {
      setStudents(queriedStudents);
      setLoading(false);
    }
  }, [queriedStudents]);

  useEffect(() => {
    if (!studentsLoading && !queriedStudents && studentsQueryError) {
      setError(studentsQueryError.message || 'Failed to load students');
      setLoading(false);
    }
  }, [studentsLoading, queriedStudents, studentsQueryError]);

  useEffect(() => {
    if (!queriedTrainers) return;
    setTrainers(queriedTrainers);
    if (isTrainer && user) {
      const me = queriedTrainers.find(
        (t) =>
          (user.email && t.email && t.email.toLowerCase() === user.email.toLowerCase()) ||
          (user.username && t.username && t.username.toLowerCase() === user.username.toLowerCase())
      );
      const myCourseId = me?.domain_id || me?.course_id;
      setFormData((prev) => ({
        ...prev,
        trainer_id: me?.id || prev.trainer_id,
        course_id: myCourseId || prev.course_id,
      }));
    } else if (queriedTrainers.length > 0) {
      setFormData((prev) => ({
        ...prev,
        trainer_id: prev.trainer_id || queriedTrainers[0].id,
      }));
    }
  }, [queriedTrainers, isTrainer, user]);

  useEffect(() => {
    if (!queriedCourses) return;
    setCourses(queriedCourses);
    if (queriedCourses.length > 0) {
      setFormData((prev) => ({ ...prev, course_id: prev.course_id || queriedCourses[0].id }));
    }
  }, [queriedCourses]);

  const loadStudents = () => queryClient.invalidateQueries({ queryKey: ['students'] });

  const prefetchStudentDetail = (studentId) => {
    if (!studentId || String(studentId).startsWith('temp-')) return;
    queryClient.prefetchQuery({
      queryKey: ['student', String(studentId)],
      queryFn: ({ signal }) => fetchWithAuth(`/api/students/${studentId}/`, { signal }),
      staleTime: 60 * 1000,
    });
  };

  const handleEnrollStudent = async (e) => {
    e.preventDefault();
    if (!formData.name.trim()) {
      alert('Student name is required');
      return;
    }

    const trimmedName = formData.name.trim();
    const trimmedUsername = formData.username.trim() || trimmedName.toLowerCase().replace(/\s+/g, '.');
    const trimmedEmail = formData.email.trim();
    const trimmedPhone = formData.phone.trim();
    const selectedCourse = courses.find((c) => String(c.id) === String(formData.course_id));
    const selectedTrainer = trainers.find((t) => String(t.id) === String(formData.trainer_id));

    let normalizedResumeUrl = '';
    let normalizedLinkedinUrl = '';
    let normalizedGithubUrl = '';
    try {
      normalizedResumeUrl = normalizeExternalUrl(formData.resume_url);
      normalizedLinkedinUrl = normalizeExternalUrl(formData.linkedin_url);
      normalizedGithubUrl = normalizeExternalUrl(formData.github_url);
    } catch (urlErr) {
      alert(urlErr.message || 'Please enter valid URLs.');
      return;
    }

    const payload = new FormData();
    payload.append('name', trimmedName);
    payload.append('username', trimmedUsername);
    payload.append('email', trimmedEmail);
    payload.append('phone', trimmedPhone);
    if (formData.trainer_id) payload.append('trainer_id', formData.trainer_id);
    if (formData.course_id) payload.append('course', formData.course_id);
    payload.append('course_type', formData.course_type || 'offline');
    if (formData.joined_on) payload.append('joined_on', formData.joined_on);
    payload.append('resume_url', normalizedResumeUrl);
    payload.append('linkedin_url', normalizedLinkedinUrl);
    payload.append('github_url', normalizedGithubUrl);
    if (formData.resume_file) {
      payload.append('resume_file', formData.resume_file);
    }

    const myTrainerCourseId =
      isTrainer && user
        ? (
            trainers.find(
              (t) =>
                (user.email && t.email && t.email.toLowerCase() === user.email.toLowerCase()) ||
                (user.username && t.username && t.username.toLowerCase() === user.username.toLowerCase())
            )?.domain_id ||
            trainers.find(
              (t) =>
                (user.email && t.email && t.email.toLowerCase() === user.email.toLowerCase()) ||
                (user.username && t.username && t.username.toLowerCase() === user.username.toLowerCase())
            )?.course_id
          )
        : null;

    const tempId = `temp-${Date.now()}`;
    const optimisticStudent = {
      id: tempId,
      name: trimmedName,
      full_name: trimmedName,
      username: trimmedUsername,
      email: trimmedEmail,
      phone: trimmedPhone,
      course: formData.course_id ? Number(formData.course_id) : null,
      domain_name: selectedCourse?.name || 'Course',
      course_name: selectedCourse?.name || 'Course',
      course_type: formData.course_type || 'offline',
      joined_on: formData.joined_on || new Date().toISOString().split('T')[0],
      trainer_id: formData.trainer_id ? Number(formData.trainer_id) : null,
      trainer_name: selectedTrainer?.full_name || selectedTrainer?.name || 'Faculty',
      status: isTrainer ? 'pending_verification' : 'active',
      initials: trimmedName.slice(0, 2).toUpperCase(),
      attendance: { today_status: 'unmarked', percentage: 0.0, present_count: 0, total_sessions: 0 },
      progress_percent: 0,
      _optimistic: true,
    };

    const prevStudents = students;
    const prevCache = queryClient.getQueryData(['students']);
    const patchCacheList = (updater) => {
      queryClient.setQueryData(['students'], (old) => {
        const list = Array.isArray(old) ? old : old?.results;
        if (!Array.isArray(list)) return old;
        const next = updater(list);
        return Array.isArray(old) ? next : { ...old, results: next };
      });
    };

    // Close modal & update UI + cache immediately for instant UX
    setStudents((prev) => [optimisticStudent, ...prev]);
    patchCacheList((list) => [optimisticStudent, ...list]);
    setSearch('');
    setCourseFilter('ALL');
    setSelectedTrainerId('ALL');
    setStatusTabFilter(isTrainer ? 'pending_verification' : 'ALL');
    setCurrentPage(1);
    setShowAddModal(false);
    setFormData({
      name: '',
      username: '',
      email: '',
      phone: '',
      trainer_id: isTrainer ? formData.trainer_id : trainers[0]?.id || '',
      course_id: myTrainerCourseId || courses[0]?.id || '',
      course_type: 'offline',
      joined_on: new Date().toISOString().split('T')[0],
      resume_url: '',
      resume_file: null,
      linkedin_url: '',
      github_url: '',
    });

    try {
      const created = await fetchWithAuth('/api/students/', {
        method: 'POST',
        body: payload,
      });
      if (created && created.id) {
        setStudents((prev) => prev.map((s) => (s.id === tempId ? created : s)));
        patchCacheList((list) => list.map((s) => (s.id === tempId ? created : s)));
      }
      queryClient.invalidateQueries({ queryKey: ['mentor-dashboard'] });
      queryClient.invalidateQueries({ queryKey: ['trainer-attendance'] });
      queryClient.invalidateQueries({ queryKey: ['admin-dashboard'] });
      queryClient.invalidateQueries({ queryKey: ['admin-trainers'] });
      loadStudents();
    } catch (err) {
      setStudents(prevStudents);
      queryClient.setQueryData(['students'], prevCache);
      alert(err.message || 'Failed to enroll student');
    }
  };

  const handleVerifyStudent = (studentId, action = 'approve', studentName = '') => {
    const isReject = action === 'reject';
    setConfirmDialog({
      title: isReject ? 'Reject Student Enrollment' : 'Verify & Enroll Student',
      message: isReject
        ? `Are you sure you want to reject ${studentName || 'this student'}'s enrollment request?`
        : `Verify and officially enroll ${studentName || 'this student'} into the LMS?`,
      confirmLabel: isReject ? 'Reject Enrollment' : 'Verify & Enroll',
      tone: isReject ? 'danger' : 'success',
      onConfirm: async () => {
        const prevStudents = students;
        const prevCache = queryClient.getQueryData(['students']);
        const updateList = (list) =>
          isReject
            ? list.filter((s) => s.id !== studentId)
            : list.map((s) => (s.id === studentId ? { ...s, status: 'active' } : s));

        // Update UI & cache immediately without waiting for network
        const remainingPendingAfter = prevStudents.filter(
          (s) => s.id !== studentId && s.status === 'pending_verification'
        ).length;
        setConfirmDialog(null);
        setSelectedStudent((curr) => (curr && curr.id === studentId ? null : curr));
        setStudents((prev) => updateList(prev));
        if (statusTabFilter === 'pending_verification' && remainingPendingAfter === 0) {
          setStatusTabFilter('ALL');
          setCurrentPage(1);
        }
        queryClient.setQueryData(['students'], (old) => {
          const list = Array.isArray(old) ? old : old?.results;
          if (!Array.isArray(list)) return old;
          const next = updateList(list);
          return Array.isArray(old) ? next : { ...old, results: next };
        });

        try {
          await fetchWithAuth(`/api/students/${studentId}/verify/`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ action }),
          });
          queryClient.invalidateQueries({ queryKey: ['admin-dashboard'] });
          queryClient.invalidateQueries({ queryKey: ['mentor-dashboard'] });
          queryClient.invalidateQueries({ queryKey: ['trainer-attendance'] });
          loadStudents();
        } catch (err) {
          setStudents(prevStudents);
          queryClient.setQueryData(['students'], prevCache);
          alert(err.message || 'Failed to update student verification status');
        }
      },
    });
  };

  const handleBlacklistStudent = (studentId, studentName) => {
    setConfirmDialog({
      title: 'Close Student Course',
      message: `Are you sure you want to close the course for ${studentName || 'this student'}?`,
      confirmLabel: 'Close Course',
      tone: 'danger',
      onConfirm: async () => {
        const prevStudents = students;
        const prevCache = queryClient.getQueryData(['students']);
        const updateList = (list) =>
          list.map((s) => (s.id === studentId ? { ...s, status: 'blacklisted' } : s));

        setConfirmDialog(null);
        setStudents((prev) => updateList(prev));
        queryClient.setQueryData(['students'], (old) => {
          const list = Array.isArray(old) ? old : old?.results;
          if (!Array.isArray(list)) return old;
          const next = updateList(list);
          return Array.isArray(old) ? next : { ...old, results: next };
        });

        try {
          await fetchWithAuth(`/api/students/${studentId}/status/`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ status: 'blacklisted' }),
          });
          queryClient.invalidateQueries({ queryKey: ['admin-dashboard'] });
          queryClient.invalidateQueries({ queryKey: ['mentor-dashboard'] });
          queryClient.invalidateQueries({ queryKey: ['trainer-attendance'] });
          loadStudents();
        } catch (err) {
          setStudents(prevStudents);
          queryClient.setQueryData(['students'], prevCache);
          alert(err.message || 'Failed to blacklist student');
        }
      },
    });
  };

  const handleRemoveStudent = (studentId, studentName) => {
    setConfirmDialog({
      title: 'Remove Student Permanently',
      message: `This will permanently remove ${studentName || 'this student'} and their records from the LMS. This action cannot be undone.`,
      confirmLabel: 'Remove Student',
      tone: 'danger',
      onConfirm: async () => {
        const prevStudents = students;
        const prevCache = queryClient.getQueryData(['students']);
        const updateList = (list) => list.filter((s) => s.id !== studentId);

        setConfirmDialog(null);
        setStudents((prev) => updateList(prev));
        queryClient.setQueryData(['students'], (old) => {
          const list = Array.isArray(old) ? old : old?.results;
          if (!Array.isArray(list)) return old;
          const next = updateList(list);
          return Array.isArray(old) ? next : { ...old, results: next };
        });

        try {
          await fetchWithAuth(`/api/students/${studentId}/`, {
            method: 'DELETE',
          });
          queryClient.invalidateQueries({ queryKey: ['admin-dashboard'] });
          queryClient.invalidateQueries({ queryKey: ['mentor-dashboard'] });
          queryClient.invalidateQueries({ queryKey: ['trainer-attendance'] });
          loadStudents();
        } catch (err) {
          setStudents(prevStudents);
          queryClient.setQueryData(['students'], prevCache);
          alert(err.message || 'Failed to remove student');
        }
      },
    });
  };

  const selectedTrainerObj = trainers.find((t) => String(t.id) === String(selectedTrainerId));

  // Filter students (strict name-based search)
  const filteredStudents = students.filter((s) => {
    const matchesSearch = matchesNameQuery(
      search,
      getDisplayName(s),
      `${s.first_name || ''} ${s.last_name || ''}`.trim()
    );

    const matchesCourse =
      courseFilter === 'ALL' ||
      s.course_name === courseFilter ||
      s.domain_name === courseFilter ||
      String(s.course) === String(courseFilter);

    const matchesTrainer =
      selectedTrainerId === 'ALL' ||
      !selectedTrainerId ||
      String(s.trainer_id) === String(selectedTrainerId) ||
      (s.trainer_name && selectedTrainerObj && s.trainer_name.toLowerCase() === (selectedTrainerObj.full_name || selectedTrainerObj.name || '').toLowerCase());

    const matchesStatus =
      statusTabFilter === 'ALL' ||
      (statusTabFilter === 'active' && (s.status === 'active' || !s.status)) ||
      (statusTabFilter === 'pending_verification' && s.status === 'pending_verification') ||
      (statusTabFilter === 'completed' && s.status === 'completed') ||
      (statusTabFilter === 'blacklisted' && s.status === 'blacklisted');

    return matchesSearch && matchesCourse && matchesTrainer && matchesStatus;
  });

  // Sort students (pin the notified student at #1, then newest pending enrollments)
  const sortedStudents = [...filteredStudents].sort((a, b) => {
    const aHighlighted = isHighlightedStudent(a);
    const bHighlighted = isHighlightedStudent(b);
    if (aHighlighted !== bHighlighted) {
      return aHighlighted ? -1 : 1;
    }

    const aIsNew = a._optimistic || a.status === 'pending_verification' || a.status === 'pending';
    const bIsNew = b._optimistic || b.status === 'pending_verification' || b.status === 'pending';
    if (aIsNew !== bIsNew) {
      return aIsNew ? -1 : 1;
    }
    if (aIsNew && bIsNew) {
      if (a._optimistic !== b._optimistic) return a._optimistic ? -1 : 1;
      return (Number(b.id) || 0) - (Number(a.id) || 0);
    }

    const nameA = (a.full_name || a.name || a.username || '').toLowerCase();
    const nameB = (b.full_name || b.name || b.username || '').toLowerCase();
    if (sortBy === 'name_asc') {
      return nameA.localeCompare(nameB);
    }
    if (sortBy === 'name_desc') {
      return nameB.localeCompare(nameA);
    }
    if (sortBy === 'att_desc') {
      return (b.attendance?.percentage ?? 0) - (a.attendance?.percentage ?? 0);
    }
    if (sortBy === 'att_asc') {
      return (a.attendance?.percentage ?? 0) - (b.attendance?.percentage ?? 0);
    }
    if (sortBy === 'id_asc') {
      return (a.id || 0) - (b.id || 0);
    }
    if (sortBy === 'id_desc') {
      return (b.id || 0) - (a.id || 0);
    }
    if (sortBy === 'recent') {
      return new Date(b.joined_on || 0) - new Date(a.joined_on || 0);
    }
    return 0;
  });

  useEffect(() => {
    const statusParam = searchParams.get('status');
    if (statusParam) {
      setStatusTabFilter(statusParam);
    }
  }, [searchParams]);

  useEffect(() => {
    setCurrentPage(1);
  }, [search, courseFilter, selectedTrainerId, statusTabFilter, sortBy, pageSize]);

  useEffect(() => {
    if (!openActionMenuId) return undefined;
    const handleOutsideClick = () => setOpenActionMenuId(null);
    document.addEventListener('click', handleOutsideClick);
    return () => document.removeEventListener('click', handleOutsideClick);
  }, [openActionMenuId]);

  const totalPages = Math.max(1, Math.ceil(sortedStudents.length / pageSize));
  const safePage = Math.min(currentPage, totalPages);
  const startIndex = (safePage - 1) * pageSize;
  const paginatedStudents = sortedStudents.slice(startIndex, startIndex + pageSize);

  // Calculate metrics
  const totalCount = students.length;
  const pendingCount = students.filter((s) => s.status === 'pending_verification').length;
  const activeCount = students.filter((s) => s.status === 'active' || !s.status).length;
  const completedCount = students.filter((s) => s.status === 'completed').length;
  const blacklistedCount = students.filter((s) => s.status === 'blacklisted').length;
  const avgAttendance = totalCount > 0
    ? Math.round(students.reduce((acc, s) => acc + (s.attendance?.percentage || 0), 0) / totalCount)
    : 100;
  const presentToday = students.filter((s) => s.attendance?.today_status === 'present').length;

  const distinctCourses = Array.from(new Set(students.map((s) => s.course_name).filter(Boolean)));

  const getHue = (id) => {
    const hues = [262, 285, 310, 336, 215, 172];
    return hues[(id || 0) % hues.length];
  };

  // Helper to count students per trainer
  const getTrainerStudentCount = (trainer) => {
    return students.filter(
      (s) =>
        String(s.trainer_id) === String(trainer.id) ||
        (s.trainer_name && s.trainer_name.toLowerCase() === trainer.full_name.toLowerCase())
    ).length;
  };

  return (
    <Layout
      title={isTrainer ? 'My Students' : 'Students Directory'}
      subtitle={
        isTrainer
          ? 'Monitor and manage attendance for students assigned to you'
          : 'Complete student directory with trainer assignment and attendance tracking'
      }
    >
      <div style={{ display: 'flex', flexDirection: 'column', gap: 24 }}>
        {/* TOP SUMMARY KPI CARDS */}
        <div className="kpi-grid-4">
          <div
            className={`kpi-card ${statusTabFilter === 'ALL' ? 'is-selected' : ''}`}
            onClick={() => setStatusTabFilter('ALL')}
            role="button"
            tabIndex={0}
            onKeyDown={(e) => e.key === 'Enter' && setStatusTabFilter('ALL')}
          >
            <div className="kpi-card-top">
              <span className="kpi-label">{isTrainer ? 'Assigned Students' : 'Total Students'}</span>
              <span className="kpi-icon kpi-icon-purple">
                <Users size={17} />
              </span>
            </div>
            <div className="kpi-value">{loading ? '...' : totalCount}</div>
            <div className="kpi-meta">{avgAttendance}% avg attendance · {presentToday} present today</div>
          </div>

          <div
            className={`kpi-card ${statusTabFilter === 'active' ? 'is-selected' : ''}`}
            onClick={() => setStatusTabFilter('active')}
            role="button"
            tabIndex={0}
            onKeyDown={(e) => e.key === 'Enter' && setStatusTabFilter('active')}
          >
            <div className="kpi-card-top">
              <span className="kpi-label">Active Students</span>
              <span className="kpi-icon kpi-icon-emerald">
                <CheckCircle2 size={17} />
              </span>
            </div>
            <div className="kpi-value" style={{ color: '#059669' }}>{loading ? '...' : activeCount}</div>
            <div className="kpi-meta">Currently enrolled &amp; in training</div>
          </div>

          <div
            className={`kpi-card ${statusTabFilter === 'pending_verification' ? 'is-selected' : ''}`}
            onClick={() => setStatusTabFilter('pending_verification')}
            role="button"
            tabIndex={0}
            onKeyDown={(e) => e.key === 'Enter' && setStatusTabFilter('pending_verification')}
          >
            <div className="kpi-card-top">
              <span className="kpi-label">Pending Enrollments</span>
              <span className="kpi-icon kpi-icon-amber">
                <Clock size={17} />
              </span>
            </div>
            <div className="kpi-value" style={{ color: pendingCount > 0 ? '#d97706' : 'var(--ink)' }}>
              {loading ? '...' : pendingCount}
            </div>
            <div className="kpi-meta">
              {pendingCount > 0
                ? (isTrainer ? 'Awaiting admin verification' : 'Awaiting review & approval')
                : 'No pending approvals'}
            </div>
          </div>

          <div
            className={`kpi-card ${statusTabFilter === 'completed' ? 'is-selected' : ''}`}
            onClick={() => setStatusTabFilter('completed')}
            role="button"
            tabIndex={0}
            onKeyDown={(e) => e.key === 'Enter' && setStatusTabFilter('completed')}
          >
            <div className="kpi-card-top">
              <span className="kpi-label">Completed Students</span>
              <span className="kpi-icon kpi-icon-indigo">
                <Award size={17} />
              </span>
            </div>
            <div className="kpi-value" style={{ color: 'var(--accent-2)' }}>{loading ? '...' : completedCount}</div>
            <div className="kpi-meta">Graduated &amp; course completed</div>
          </div>
        </div>

        {/* TRAINER BOX OPTIONS STRIP */}
        {!isTrainer && trainers.length > 0 && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                <span style={{ fontSize: 13, fontWeight: 700, color: 'var(--ink)', textTransform: 'uppercase', letterSpacing: '0.5px' }}>
                  Filter by Trainer Box:
                </span>
                <span style={{ fontSize: 12, color: 'var(--muted)' }}>
                  Click a trainer to display their assigned students
                </span>
              </div>
              {selectedTrainerId !== 'ALL' && (
                <button
                  onClick={() => setSelectedTrainerId('ALL')}
                  style={{
                    background: 'none',
                    border: 'none',
                    color: 'var(--accent)',
                    fontSize: 13,
                    fontWeight: 600,
                    cursor: 'pointer',
                    display: 'flex',
                    alignItems: 'center',
                    gap: 4,
                  }}
                >
                  Clear Trainer Filter ✕
                </button>
              )}
            </div>

            <div
              style={{
                display: 'grid',
                gridTemplateColumns: 'repeat(auto-fit, minmax(230px, 1fr))',
                gap: 14,
              }}
            >
              {/* "ALL TRAINERS" BOX */}
              <div
                onClick={() => setSelectedTrainerId('ALL')}
                style={{
                  background: selectedTrainerId === 'ALL' ? 'var(--accent-soft)' : 'var(--surface)',
                  border: selectedTrainerId === 'ALL' ? '2px solid var(--accent)' : '1px solid var(--line)',
                  borderRadius: 14,
                  padding: '14px 18px',
                  cursor: 'pointer',
                  transition: 'all 0.2s cubic-bezier(0.4, 0, 0.2, 1)',
                  boxShadow: selectedTrainerId === 'ALL' ? '0 4px 16px rgba(124, 77, 214, 0.15)' : 'none',
                  display: 'flex',
                  alignItems: 'center',
                  gap: 14,
                }}
              >
                <div
                  style={{
                    width: 44,
                    height: 44,
                    borderRadius: 12,
                    background: selectedTrainerId === 'ALL' ? 'var(--accent)' : 'var(--surface-2)',
                    color: selectedTrainerId === 'ALL' ? '#fff' : 'var(--muted)',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    fontWeight: 700,
                    fontSize: 16,
                  }}
                >
                  <Users size={16} />
                </div>
                <div style={{ flex: 1, minWidth: 0 }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                    <b style={{ fontSize: 14, color: selectedTrainerId === 'ALL' ? 'var(--accent-2)' : 'var(--ink)' }}>
                      All Trainers
                    </b>
                    {selectedTrainerId === 'ALL' && (
                      <span style={{ fontSize: 11, background: 'var(--accent)', color: '#fff', padding: '2px 6px', borderRadius: 6, fontWeight: 600 }}>
                        Active
                      </span>
                    )}
                  </div>
                  <div style={{ fontSize: 12, color: 'var(--muted)', marginTop: 2 }}>
                    {totalCount} Total Students
                  </div>
                </div>
              </div>

              {/* INDIVIDUAL TRAINER BOXES */}
              {trainers.map((t) => {
                const isSelected = String(selectedTrainerId) === String(t.id);
                const count = getTrainerStudentCount(t);
                const hue = getHue(t.id);

                return (
                  <div
                    key={t.id}
                    onClick={() => setSelectedTrainerId(isSelected ? 'ALL' : t.id)}
                    style={{
                      background: isSelected ? 'var(--accent-soft)' : 'var(--surface)',
                      border: isSelected ? '2px solid var(--accent)' : '1px solid var(--line)',
                      borderRadius: 14,
                      padding: '14px 18px',
                      cursor: 'pointer',
                      transition: 'all 0.2s cubic-bezier(0.4, 0, 0.2, 1)',
                      boxShadow: isSelected ? '0 4px 16px rgba(124, 77, 214, 0.18)' : 'none',
                      display: 'flex',
                      alignItems: 'center',
                      gap: 14,
                    }}
                  >
                    <div
                      style={{
                        width: 44,
                        height: 44,
                        borderRadius: 12,
                        background: `hsl(${hue}, 80%, 90%)`,
                        color: `hsl(${hue}, 70%, 35%)`,
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        fontWeight: 700,
                        fontSize: 15,
                        flexShrink: 0,
                      }}
                    >
                      {t.initials || t.full_name?.substring(0, 2).toUpperCase() || 'TR'}
                    </div>

                    <div style={{ flex: 1, minWidth: 0 }}>
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                        <b
                          style={{
                            fontSize: 14,
                            color: isSelected ? 'var(--accent-2)' : 'var(--ink)',
                            whiteSpace: 'nowrap',
                            overflow: 'hidden',
                            textOverflow: 'ellipsis',
                          }}
                        >
                          {t.full_name}
                        </b>
                        {isSelected && (
                          <span style={{ fontSize: 11, background: 'var(--accent)', color: '#fff', padding: '2px 6px', borderRadius: 6, fontWeight: 600 }}>
                            Active
                          </span>
                        )}
                      </div>
                      <div
                        style={{
                          fontSize: 12,
                          color: 'var(--muted)',
                          marginTop: 2,
                          whiteSpace: 'nowrap',
                          overflow: 'hidden',
                          textOverflow: 'ellipsis',
                        }}
                      >
                        {t.domain_name || 'General Domain'}
                      </div>
                      <div style={{ marginTop: 4, display: 'flex', alignItems: 'center', gap: 6 }}>
                        <span
                          style={{
                            fontSize: 11,
                            fontWeight: 600,
                            padding: '1px 8px',
                            borderRadius: 10,
                            background: count > 0 ? 'var(--ok-bg)' : 'var(--surface-2)',
                            color: count > 0 ? 'var(--ok)' : 'var(--muted)',
                          }}
                        >
                          {count} {count === 1 ? 'Student' : 'Students'}
                        </span>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {/* CONTROLS HEADER (SEARCH + FILTER + SORT) */}
        <div
          style={{
            display: 'flex',
            flexWrap: 'wrap',
            justifyContent: 'space-between',
            alignItems: 'center',
            gap: 16,
            background: 'var(--surface)',
            padding: '16px 20px',
            borderRadius: 14,
            border: '1px solid var(--line)',
          }}
        >
          <div style={{ display: 'flex', gap: 12, flex: 1, minWidth: 0, flexWrap: 'wrap', alignItems: 'center' }}>
            {/* SEARCH INPUT */}
            <div style={{ position: 'relative', flex: '1 1 200px', minWidth: 0, display: 'flex', alignItems: 'center' }}>
              <span
                style={{
                  position: 'absolute',
                  left: 12,
                  fontSize: 14,
                  color: 'var(--muted)',
                  pointerEvents: 'none',
                }}
              >
                <Search size={14} />
              </span>
              <input
                type="text"
                placeholder="Search student by name..."
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                style={{
                  width: '100%',
                  padding: '10px 36px 10px 36px',
                  borderRadius: 10,
                  border: '1px solid var(--line)',
                  background: 'var(--surface-2)',
                  color: 'var(--ink)',
                  fontSize: 14,
                  outline: 'none',
                  transition: 'border-color 0.2s',
                }}
              />
              {search && (
                <button
                  type="button"
                  onClick={() => setSearch('')}
                  title="Clear search"
                  style={{
                    position: 'absolute',
                    right: 10,
                    background: 'transparent',
                    border: 'none',
                    color: 'var(--muted)',
                    cursor: 'pointer',
                    fontSize: 14,
                    padding: '4px',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                  }}
                >
                  ✕
                </button>
              )}
            </div>

            {/* COURSE FILTER DROPDOWN */}
            <select
              value={courseFilter}
              onChange={(e) => setCourseFilter(e.target.value)}
              style={{
                padding: '10px 14px',
                borderRadius: 10,
                border: '1px solid var(--line)',
                background: 'var(--surface-2)',
                outline: 'none',
              }}
            >
              <option value="ALL">All Courses</option>
              {distinctCourses.map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </select>

            {/* SORT BY DROPDOWN */}
            <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
              <span style={{ fontSize: 13, fontWeight: 500, color: 'var(--muted)' }}>Sort by:</span>
              <select
                value={sortBy}
                onChange={(e) => setSortBy(e.target.value)}
                style={{
                  padding: '10px 14px',
                  borderRadius: 10,
                  border: '1px solid var(--line)',
                  background: 'var(--surface-2)',
                  fontWeight: 500,
                  color: 'var(--ink)',
                  outline: 'none',
                  cursor: 'pointer',
                }}
              >
                <option value="name_asc">Name (A → Z)</option>
                <option value="name_desc">Name (Z → A)</option>
                <option value="att_desc">Attendance (High → Low)</option>
                <option value="att_asc">Attendance (Low → High)</option>
                <option value="id_asc">Student ID (Low → High)</option>
                <option value="id_desc">Student ID (High → Low)</option>
                <option value="recent">Recently Joined</option>
              </select>
            </div>
          </div>

          <button
            onClick={() => setShowAddModal(true)}
            style={{
              background: 'var(--accent)',
              color: '#fff',
              padding: '10px 20px',
              borderRadius: 10,
              border: 'none',
              fontWeight: 600,
              display: 'flex',
              alignItems: 'center',
              gap: 8,
              cursor: 'pointer',
            }}
          >
            <span style={{ fontSize: 18, lineHeight: 1 }}>+</span>
            <span>{isTrainer ? 'Add / Enroll Student' : 'Enroll Student'}</span>
          </button>
        </div>

        {/* STATUS FILTER PILLS & PENDING QUEUE */}
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 12 }}>
          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
            <button
              type="button"
              className={`btn sm ${statusTabFilter === 'ALL' ? '' : 'ghost'}`}
              onClick={() => setStatusTabFilter('ALL')}
              style={{ padding: '6px 14px', fontSize: 13, fontWeight: 600 }}
            >
              All Students ({students.length})
            </button>
            <button
              type="button"
              className={`btn sm ${statusTabFilter === 'active' ? '' : 'ghost'}`}
              onClick={() => setStatusTabFilter('active')}
              style={{ padding: '6px 14px', fontSize: 13, fontWeight: 600 }}
            >
              Active ({activeCount})
            </button>
            <button
              type="button"
              className={`btn sm ${statusTabFilter === 'pending_verification' ? '' : 'ghost'}`}
              onClick={() => setStatusTabFilter('pending_verification')}
              style={{
                padding: '6px 14px',
                fontSize: 13,
                fontWeight: 600,
                background: statusTabFilter === 'pending_verification' ? '#d97706' : 'transparent',
                color: statusTabFilter === 'pending_verification' ? '#fff' : (pendingCount > 0 ? '#b45309' : 'inherit'),
                borderColor: statusTabFilter === 'pending_verification' ? '#d97706' : (pendingCount > 0 ? '#fcd34d' : 'var(--line)'),
              }}
            >
              Pending Verification ({pendingCount})
            </button>
            <button
              type="button"
              className={`btn sm ${statusTabFilter === 'completed' ? '' : 'ghost'}`}
              onClick={() => setStatusTabFilter('completed')}
              style={{ padding: '6px 14px', fontSize: 13, fontWeight: 600 }}
            >
              Completed ({completedCount})
            </button>
            <button
              type="button"
              className={`btn sm ${statusTabFilter === 'blacklisted' ? '' : 'ghost'}`}
              onClick={() => setStatusTabFilter('blacklisted')}
              style={{
                padding: '6px 14px',
                fontSize: 13,
                fontWeight: 600,
                background: statusTabFilter === 'blacklisted' ? '#1f2937' : 'transparent',
                color: statusTabFilter === 'blacklisted' ? '#fff' : (blacklistedCount > 0 ? '#991b1b' : 'inherit'),
                borderColor: statusTabFilter === 'blacklisted' ? '#1f2937' : (blacklistedCount > 0 ? '#fecaca' : 'var(--line)'),
              }}
            >
              Closed Course ({blacklistedCount})
            </button>
          </div>

          {!isTrainer && pendingCount > 0 && statusTabFilter !== 'pending_verification' && (
            <button
              type="button"
              className="btn sm"
              style={{ background: '#fffbeb', color: '#b45309', border: '1px solid #fcd34d', fontWeight: 600, display: 'inline-flex', alignItems: 'center', gap: 6 }}
              onClick={() => setStatusTabFilter('pending_verification')}
            >
              <ShieldCheck size={14} /> Review {pendingCount} Pending Student(s) →
            </button>
          )}
        </div>

        {/* PENDING VERIFICATION INFO BANNER FOR ADMIN */}
        {!isTrainer && pendingCount > 0 && (
          <div
            style={{
              padding: '14px 18px',
              background: '#fffbeb',
              borderRadius: 12,
              border: '1px solid #fcd34d',
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center',
              flexWrap: 'wrap',
              gap: 12,
              color: '#92400e',
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
              <ShieldCheck size={20} style={{ color: '#d97706', flexShrink: 0 }} />
              <div>
                <div style={{ fontSize: 14, fontWeight: 700 }}>
                  {pendingCount} Student Enrollment(s) Awaiting Admin Verification
                </div>
                <div style={{ fontSize: 12, color: '#b45309', marginTop: 2 }}>
                  Students created or enrolled by trainers are queued here. Verify their profile data and click "Verify & Enroll" to activate them.
                </div>
              </div>
            </div>
            {statusTabFilter !== 'pending_verification' && (
              <button
                type="button"
                className="btn sm"
                style={{ background: '#d97706', color: '#fff', border: 'none', fontWeight: 600 }}
                onClick={() => setStatusTabFilter('pending_verification')}
              >
                Filter Pending Queue
              </button>
            )}
          </div>
        )}

        {/* ACTIVE FILTER NOTICE STRIP */}
        {selectedTrainerId !== 'ALL' && selectedTrainerObj && (
          <div
            style={{
              padding: '10px 16px',
              background: 'var(--accent-soft)',
              borderRadius: 10,
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center',
              fontSize: 13,
              color: 'var(--accent-2)',
              fontWeight: 500,
            }}
          >
            <span>
              Filtered: Showing <b>{sortedStudents.length} students</b> assigned to Trainer{' '}
              <b>{selectedTrainerObj.full_name}</b> ({selectedTrainerObj.domain_name || 'General'})
            </span>
            <button
              onClick={() => setSelectedTrainerId('ALL')}
              style={{
                background: '#fff',
                border: '1px solid var(--line)',
                color: 'var(--accent-2)',
                padding: '4px 10px',
                borderRadius: 6,
                fontWeight: 600,
                fontSize: 12,
                cursor: 'pointer',
              }}
            >
              Show All Students
            </button>
          </div>
        )}

        {/* ERROR STATE */}
        {error && (
          <div style={{ padding: 16, background: 'var(--bad-bg)', color: 'var(--bad)', borderRadius: 12, fontWeight: 500 }}>
            {error}
          </div>
        )}

        {/* LOADING STATE */}
        {loading && (
          <div style={{ padding: 48, textAlign: 'center', color: 'var(--muted)' }}>
            Loading students directory...
          </div>
        )}

        {/* STUDENTS TABLE */}
        {!loading && sortedStudents.length === 0 && (
          <div
            style={{
              padding: 48,
              textAlign: 'center',
              background: 'var(--surface)',
              borderRadius: 16,
              border: '1px solid var(--line)',
              color: 'var(--muted)',
            }}
          >
            <p style={{ fontSize: 16, fontWeight: 600, color: 'var(--ink)', marginBottom: 6 }}>
              No students found
            </p>
            <p style={{ fontSize: 13 }}>
              {selectedTrainerId !== 'ALL'
                ? `No students are currently assigned to this trainer.`
                : 'No students matching your search criteria.'}
            </p>
            {(selectedTrainerId !== 'ALL' || search || courseFilter !== 'ALL') && (
              <button
                onClick={() => {
                  setSelectedTrainerId('ALL');
                  setSearch('');
                  setCourseFilter('ALL');
                }}
                style={{
                  marginTop: 14,
                  padding: '8px 16px',
                  background: 'var(--accent)',
                  color: '#fff',
                  border: 'none',
                  borderRadius: 8,
                  fontWeight: 600,
                  fontSize: 13,
                  cursor: 'pointer',
                }}
              >
                Reset All Filters
              </button>
            )}
          </div>
        )}

        {!loading && sortedStudents.length > 0 && (
          <div
            style={{
              background: 'var(--surface)',
              borderRadius: 16,
              border: '1px solid var(--line)',
              overflow: 'hidden',
              boxShadow: 'var(--shadow)',
            }}
          >
            <div style={{ width: '100%', overflowX: 'auto' }}>
            <table style={{ width: '100%', borderCollapse: 'collapse', textAlign: 'left' }}>
              <thead>
                <tr style={{ background: 'var(--surface-2)', borderBottom: '1px solid var(--line)' }}>
                  <th
                    style={{ padding: '11px 12px 11px 16px', fontWeight: 700, color: 'var(--muted)', fontSize: 11.5, letterSpacing: '0.03em', cursor: 'pointer', verticalAlign: 'middle', minWidth: 185, whiteSpace: 'nowrap' }}
                    onClick={() => setSortBy(sortBy === 'name_asc' ? 'name_desc' : 'name_asc')}
                    title="Click to sort by Name"
                  >
                    STUDENT {sortBy === 'name_asc' ? '↑' : sortBy === 'name_desc' ? '↓' : ''}
                  </th>
                  <th style={{ padding: '11px 10px', fontWeight: 700, color: 'var(--muted)', fontSize: 11.5, letterSpacing: '0.03em', verticalAlign: 'middle', minWidth: 135, whiteSpace: 'nowrap' }}>COURSE</th>
                  <th style={{ padding: '11px 10px', fontWeight: 700, color: 'var(--muted)', fontSize: 11.5, letterSpacing: '0.03em', verticalAlign: 'middle', width: 140, textAlign: 'center', whiteSpace: 'nowrap' }}>STATUS</th>
                  {!isTrainer && (
                    <th style={{ padding: '11px 10px', fontWeight: 700, color: 'var(--muted)', fontSize: 11.5, letterSpacing: '0.03em', verticalAlign: 'middle', width: 85, whiteSpace: 'nowrap' }}>TRAINER</th>
                  )}
                  {!isTrainer && (
                    <th
                      style={{ padding: '11px 10px', fontWeight: 700, color: 'var(--accent)', fontSize: 11.5, letterSpacing: '0.03em', verticalAlign: 'middle', width: 120, whiteSpace: 'nowrap', cursor: 'pointer' }}
                      onClick={() => setSortBy('recent')}
                      title="Click to sort by Joining Date (most recent first)"
                    >
                      JOINED {sortBy === 'recent' ? '↓' : ''}
                    </th>
                  )}

                  <th style={{ padding: '11px 8px', fontWeight: 700, color: 'var(--muted)', fontSize: 11.5, letterSpacing: '0.03em', verticalAlign: 'middle', width: 115, textAlign: 'center', whiteSpace: 'nowrap' }}>TODAY</th>
                  <th style={{ padding: '11px 16px 11px 10px', fontWeight: 700, color: 'var(--muted)', fontSize: 11.5, letterSpacing: '0.03em', verticalAlign: 'middle', width: 225, textAlign: 'right', whiteSpace: 'nowrap' }}>ACTION</th>
                </tr>
              </thead>
              <tbody>
                {paginatedStudents.map((s) => {
                  const hue = getHue(s.id);
                  const att = s.attendance || {};
                  const pct = att.percentage !== undefined ? att.percentage : 100;
                  const today = att.today_status || 'unmarked';

                  const isRowHighlighted = isHighlightedStudent(s);

                  return (
                    <tr
                      key={s.id}
                      style={{
                        borderBottom: '1px solid var(--line)',
                        transition: 'background 0.2s',
                        cursor: 'pointer',
                        background: isRowHighlighted ? 'rgba(254, 243, 199, 0.55)' : undefined,
                        boxShadow: isRowHighlighted ? 'inset 3px 0 0 #d97706' : undefined,
                      }}
                      onMouseEnter={() => prefetchStudentDetail(s.id)}
                      onClick={() => {
                        if (!isTrainer && s.status === 'pending_verification') {
                          setSelectedStudent(s);
                        } else {
                          navigate(`/students/${s.id}`);
                        }
                      }}
                    >
                      {/* STUDENT INFO */}
                      <td style={{ padding: '12px 12px 12px 16px', verticalAlign: 'middle' }}>
                        <div style={{ display: 'flex', alignItems: 'center', gap: 10, minWidth: 0 }}>
                          {s.photo_url ? (
                            <img
                              src={s.photo_url}
                              alt={s.full_name}
                              style={{
                                width: 38,
                                height: 38,
                                borderRadius: '50%',
                                objectFit: 'cover',
                                border: '2px solid var(--surface-2)',
                                boxShadow: '0 2px 6px rgba(0,0,0,0.1)',
                                flexShrink: 0,
                              }}
                              onError={(e) => {
                                e.target.style.display = 'none';
                                e.target.nextSibling.style.display = 'flex';
                              }}
                            />
                          ) : null}
                          <div
                            style={{
                              display: s.photo_url ? 'none' : 'flex',
                              width: 38,
                              height: 38,
                              borderRadius: '50%',
                              background: `hsl(${hue}, 80%, 90%)`,
                              color: `hsl(${hue}, 70%, 35%)`,
                              alignItems: 'center',
                              justifyContent: 'center',
                              fontWeight: 700,
                              fontSize: 13,
                              flexShrink: 0,
                            }}
                          >
                            {s.initials || 'ST'}
                          </div>
                          <div style={{ minWidth: 0 }}>
                            <div style={{ fontWeight: 600, color: 'var(--ink)', fontSize: 13.5, lineHeight: 1.3 }}>{s.full_name}</div>
                            <div style={{ fontSize: 11.5, color: 'var(--muted)', marginTop: 2, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', maxWidth: 165 }}>
                              {s.email || 'No email'}
                            </div>
                          </div>
                        </div>
                      </td>

                      {/* COURSE */}
                      <td style={{ padding: '12px 10px', verticalAlign: 'middle' }}>
                        <div style={{ fontWeight: 600, color: 'var(--ink)', fontSize: 13, lineHeight: 1.3 }}>{s.course_name || 'General'}</div>
                        <span
                          style={{
                            display: 'inline-flex',
                            alignItems: 'center',
                            gap: 4,
                            marginTop: 4,
                            padding: '2px 8px',
                            borderRadius: 999,
                            fontSize: 10.5,
                            fontWeight: 700,
                            textTransform: 'capitalize',
                            background: (s.course_type || 'offline') === 'online' ? '#e0f2fe' : '#f3f4f6',
                            color: (s.course_type || 'offline') === 'online' ? '#0369a1' : '#374151',
                            border: (s.course_type || 'offline') === 'online' ? '1px solid #bae6fd' : '1px solid #e5e7eb',
                          }}
                        >
                          {(s.course_type || 'offline') === 'online' ? 'Online' : 'Offline'}
                        </span>
                      </td>

                      {/* COURSE STATUS BADGE */}
                      <td style={{ padding: '12px 10px', verticalAlign: 'middle', textAlign: 'center', whiteSpace: 'nowrap' }}>
                        <span
                          style={{
                            display: 'inline-flex',
                            alignItems: 'center',
                            justifyContent: 'center',
                            gap: 5,
                            minWidth: 116,
                            height: 26,
                            padding: '0 10px',
                            borderRadius: 999,
                            fontSize: 11.5,
                            fontWeight: 700,
                            textTransform: 'capitalize',
                            whiteSpace: 'nowrap',
                            background:
                              s.status === 'pending_verification'
                                ? '#fffbeb'
                                : s.status === 'blacklisted'
                                ? '#1f2937'
                                : s.status === 'completed'
                                ? '#dcfce7'
                                : s.status === 'dropped'
                                ? '#fee2e2'
                                : 'var(--accent-soft)',
                            color:
                              s.status === 'pending_verification'
                                ? '#b45309'
                                : s.status === 'blacklisted'
                                ? '#ffffff'
                                : s.status === 'completed'
                                ? '#15803d'
                                : s.status === 'dropped'
                                ? '#b91c1c'
                                : 'var(--accent-2)',
                            border: s.status === 'pending_verification' ? '1px solid #fcd34d' : '1px solid transparent',
                          }}
                        >
                          ● {s.status === 'pending_verification' ? 'Pending Review' : s.status === 'blacklisted' ? 'Closed Course' : (s.status === 'active' ? 'In Progress' : (s.status || 'In Progress'))}
                        </span>
                      </td>

                      {/* TRAINER (Admin Only) */}
                      {!isTrainer && (
                        <td style={{ padding: '12px 10px', verticalAlign: 'middle', whiteSpace: 'nowrap' }}>
                          <span style={{ fontWeight: 600, color: 'var(--accent)', fontSize: 13 }}>{s.trainer_name || 'Unassigned'}</span>
                        </td>
                      )}

                      {/* JOINING DATE (Admin Highlight) */}
                      {!isTrainer && (
                        <td style={{ padding: '12px 10px', verticalAlign: 'middle', whiteSpace: 'nowrap' }}>
                          {s.joined_on ? (
                            <span
                              style={{
                                display: 'inline-flex',
                                alignItems: 'center',
                                gap: 5,
                                padding: '4px 10px',
                                borderRadius: 8,
                                background: 'var(--accent-soft)',
                                color: 'var(--accent-2)',
                                border: '1px solid rgba(108, 71, 255, 0.2)',
                                fontSize: 12,
                                fontWeight: 700,
                              }}
                            >
                              <Calendar size={12} /> {s.joined_on}
                            </span>
                          ) : (
                            <span
                              style={{
                                display: 'inline-flex',
                                alignItems: 'center',
                                gap: 4,
                                padding: '4px 9px',
                                borderRadius: 8,
                                background: '#fffbeb',
                                color: '#b45309',
                                border: '1px dashed #fcd34d',
                                fontSize: 11.5,
                                fontWeight: 600,
                              }}
                            >
                              Not set
                            </span>
                          )}
                        </td>
                      )}

                      {/* TODAY'S STATUS */}
                      <td style={{ padding: '12px 8px', verticalAlign: 'middle', textAlign: 'center', whiteSpace: 'nowrap' }}>
                        {s.status === 'pending_verification' ? (
                          <span style={{ fontSize: 12, color: 'var(--muted)' }}>—</span>
                        ) : (
                          <span
                            style={{
                              display: 'inline-flex',
                              alignItems: 'center',
                              justifyContent: 'center',
                              minWidth: 92,
                              height: 24,
                              padding: '0 10px',
                              borderRadius: 999,
                              fontSize: 11.5,
                              fontWeight: 700,
                              textTransform: 'capitalize',
                              whiteSpace: 'nowrap',
                              background:
                                today === 'present'
                                  ? 'var(--ok-bg)'
                                  : today === 'late'
                                  ? 'var(--warn-bg)'
                                  : today === 'absent'
                                  ? 'var(--bad-bg)'
                                  : 'var(--surface-2)',
                              color:
                                today === 'present'
                                  ? 'var(--ok)'
                                  : today === 'late'
                                  ? 'var(--warn)'
                                  : today === 'absent'
                                  ? 'var(--bad)'
                                  : 'var(--muted)',
                              border:
                                today === 'present'
                                  ? '1px solid #bbf7d0'
                                  : today === 'late'
                                  ? '1px solid #fde047'
                                  : today === 'absent'
                                  ? '1px solid #fecaca'
                                  : '1px solid var(--line)',
                            }}
                          >
                            {today}
                          </span>
                        )}
                      </td>

                      {/* ACTION */}
                      <td style={{ padding: '12px 16px 12px 10px', verticalAlign: 'middle', textAlign: 'right', whiteSpace: 'nowrap', position: 'relative' }}>
                        {isTrainer && s.status === 'pending_verification' ? (
                          <span title="Awaiting Admin Verification" style={{ fontSize: 12, color: '#b45309', fontWeight: 600, whiteSpace: 'nowrap' }}>
                            Awaiting Review
                          </span>
                        ) : (
                          <div style={{ display: 'inline-flex', alignItems: 'center', justifyContent: 'flex-end', gap: 6, position: 'relative' }} onClick={(e) => e.stopPropagation()}>
                            {s.status === 'pending_verification' && !isTrainer ? (
                              <>
                                <button
                                  type="button"
                                  className="btn-action"
                                  style={{ background: 'var(--accent-soft)', color: 'var(--accent)', minWidth: 70 }}
                                  onClick={() => setSelectedStudent(s)}
                                  title="Open details modal to review before verifying"
                                >
                                  <Eye size={14} /> View
                                </button>
                                <button
                                  type="button"
                                  className="btn-action btn-action-success"
                                  style={{ minWidth: 78 }}
                                  onClick={() => handleVerifyStudent(s.id, 'approve', s.full_name || s.name || s.username)}
                                  title="Verify & Enroll this student"
                                >
                                  <CheckCheck size={14} /> Verify
                                </button>
                              </>
                            ) : (
                              <button
                                type="button"
                                className="btn-action btn-action-primary"
                                style={{ minWidth: 88 }}
                                onMouseEnter={() => prefetchStudentDetail(s.id)}
                                onClick={() => navigate(`/students/${s.id}`)}
                                title="View student profile"
                              >
                                Profile →
                              </button>
                            )}
                            {!isTrainer && (
                              <>
                                <button
                                  type="button"
                                  className="btn-action-icon"
                                  aria-label="More student actions"
                                  aria-expanded={openActionMenuId === s.id}
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    setOpenActionMenuId(openActionMenuId === s.id ? null : s.id);
                                  }}
                                >
                                  <MoreHorizontal size={15} />
                                </button>
                                {openActionMenuId === s.id && (
                                  <div className="action-dropdown" onClick={(e) => e.stopPropagation()}>
                                    <button
                                      type="button"
                                      className="action-dropdown-item"
                                      onClick={() => {
                                        setOpenActionMenuId(null);
                                        navigate(`/students/${s.id}`);
                                      }}
                                    >
                                      <Eye size={14} /> View Profile
                                    </button>
                                    {s.status !== 'blacklisted' && s.status !== 'pending_verification' && (
                                      <button
                                        type="button"
                                        className="action-dropdown-item"
                                        onClick={() => {
                                          setOpenActionMenuId(null);
                                          handleBlacklistStudent(s.id, s.full_name || s.name || s.username);
                                        }}
                                      >
                                        <Ban size={14} /> Close Course
                                      </button>
                                    )}
                                    <button
                                      type="button"
                                      className="action-dropdown-item is-danger"
                                      onClick={() => {
                                        setOpenActionMenuId(null);
                                        handleRemoveStudent(s.id, s.full_name || s.name || s.username);
                                      }}
                                    >
                                      <Trash2 size={14} /> Remove Student
                                    </button>
                                  </div>
                                )}
                              </>
                            )}
                          </div>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
            </div>

            {/* TABLE PAGINATION FOOTER */}
            <div className="table-pagination">
              <div className="table-pagination-info">
                Showing <strong>{startIndex + 1}</strong>–<strong>{Math.min(startIndex + pageSize, sortedStudents.length)}</strong> of <strong>{sortedStudents.length}</strong> students
              </div>
              <div className="table-pagination-controls">
                <label className="table-pagesize-label">
                  Rows:
                  <select
                    value={pageSize}
                    onChange={(e) => setPageSize(Number(e.target.value))}
                    className="table-pagesize-select"
                  >
                    <option value={10}>10</option>
                    <option value={25}>25</option>
                    <option value={50}>50</option>
                  </select>
                </label>
                <div className="table-page-buttons">
                  <button
                    type="button"
                    className="page-btn"
                    disabled={safePage <= 1}
                    onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
                    aria-label="Previous page"
                  >
                    <ChevronLeft size={15} />
                  </button>
                  {Array.from({ length: totalPages }, (_, idx) => idx + 1)
                    .filter((p) => p === 1 || p === totalPages || Math.abs(p - safePage) <= 1)
                    .map((p, idx, arr) => (
                      <React.Fragment key={p}>
                        {idx > 0 && p - arr[idx - 1] > 1 && <span className="page-ellipsis">…</span>}
                        <button
                          type="button"
                          className={`page-btn ${p === safePage ? 'is-active' : ''}`}
                          onClick={() => setCurrentPage(p)}
                        >
                          {p}
                        </button>
                      </React.Fragment>
                    ))}
                  <button
                    type="button"
                    className="page-btn"
                    disabled={safePage >= totalPages}
                    onClick={() => setCurrentPage((p) => Math.min(totalPages, p + 1))}
                    aria-label="Next page"
                  >
                    <ChevronRight size={15} />
                  </button>
                </div>
              </div>
            </div>
          </div>
        )}

        {/* STUDENT DETAILS / VERIFICATION MODAL */}
        {selectedStudent && (
          <div
            className="overlay"
            onClick={() => setSelectedStudent(null)}
            role="dialog"
            aria-modal="true"
            style={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              padding: 20,
            }}
          >
            <div
              style={{
                background: '#fff',
                borderRadius: 20,
                width: '100%',
                maxWidth: 600,
                maxHeight: '90vh',
                overflowY: 'auto',
                boxShadow: 'var(--shadow)',
                padding: 28,
              }}
              onClick={(e) => e.stopPropagation()}
            >
              {/* MODAL HEADER */}
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: 20 }}>
                <div style={{ display: 'flex', gap: 16, alignItems: 'center' }}>
                  <div
                    style={{
                      width: 52,
                      height: 52,
                      borderRadius: '50%',
                      background: `hsl(${getHue(selectedStudent.id)}, 80%, 90%)`,
                      color: `hsl(${getHue(selectedStudent.id)}, 70%, 35%)`,
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      fontWeight: 700,
                      fontSize: 18,
                    }}
                  >
                    {selectedStudent.initials || 'ST'}
                  </div>
                  <div>
                    <h2 style={{ fontSize: 20, color: 'var(--ink)' }}>{selectedStudent.full_name}</h2>
                    <span style={{ fontSize: 13, color: 'var(--muted)' }}>
                      {selectedStudent.intern_id} · Joined {selectedStudent.joined_on || 'Recently'}
                    </span>
                  </div>
                </div>

                <button
                  onClick={() => setSelectedStudent(null)}
                  style={{
                    background: 'var(--surface-2)',
                    border: 'none',
                    borderRadius: '50%',
                    width: 32,
                    height: 32,
                    fontSize: 16,
                    fontWeight: 700,
                    color: 'var(--muted)',
                  }}
                >
                  ✕
                </button>
              </div>

              {/* DETAILS GRID */}
              <div
                style={{
                  display: 'grid',
                  gridTemplateColumns: '1fr 1fr',
                  gap: 12,
                  padding: 16,
                  background: 'var(--surface-2)',
                  borderRadius: 14,
                  marginBottom: 24,
                  fontSize: 13,
                }}
              >
                <div>
                  <span style={{ color: 'var(--muted)', display: 'block' }}>Email</span>
                  <b>{selectedStudent.email || '—'}</b>
                </div>
                <div>
                  <span style={{ color: 'var(--muted)', display: 'block' }}>Phone</span>
                  <b>{selectedStudent.phone || '—'}</b>
                </div>
                <div>
                  <span style={{ color: 'var(--muted)', display: 'block' }}>Course</span>
                  <b>{selectedStudent.course_name || '—'}</b>
                </div>
                <div>
                  <span style={{ color: 'var(--muted)', display: 'block' }}>Course Type</span>
                  <span
                    style={{
                      display: 'inline-flex',
                      alignItems: 'center',
                      marginTop: 2,
                      padding: '2px 9px',
                      borderRadius: 999,
                      fontSize: 11.5,
                      fontWeight: 700,
                      background: (selectedStudent.course_type || 'offline') === 'online' ? '#e0f2fe' : '#f3f4f6',
                      color: (selectedStudent.course_type || 'offline') === 'online' ? '#0369a1' : '#374151',
                    }}
                  >
                    {(selectedStudent.course_type || 'offline') === 'online' ? 'Online' : 'Offline'}
                  </span>
                </div>
                <div>
                  <span style={{ color: 'var(--muted)', display: 'block' }}>Assigned Trainer</span>
                  <b style={{ color: 'var(--accent)' }}>{selectedStudent.trainer_name || 'Unassigned'}</b>
                </div>
                <div>
                  <span style={{ color: 'var(--muted)', display: 'block' }}>Status</span>
                  <b style={{ color: selectedStudent.status === 'pending_verification' ? '#b45309' : 'var(--ok)', textTransform: 'capitalize' }}>
                    {selectedStudent.status === 'pending_verification' ? 'Pending Verification' : (selectedStudent.status || 'Active')}
                  </b>
                </div>
                <div>
                  <span style={{ color: 'var(--muted)', display: 'block' }}>Joining Date</span>
                  <span
                    style={{
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: 5,
                      marginTop: 2,
                      padding: '3px 9px',
                      borderRadius: 7,
                      background: selectedStudent.joined_on ? 'var(--accent-soft)' : '#fffbeb',
                      color: selectedStudent.joined_on ? 'var(--accent-2)' : '#b45309',
                      fontWeight: 700,
                      fontSize: 12.5,
                    }}
                  >
                    <Calendar size={12} /> {selectedStudent.joined_on || 'Not set'}
                  </span>
                </div>
                {(selectedStudent.linkedin_url || selectedStudent.github_url || selectedStudent.resume_file || selectedStudent.resume_url || selectedStudent.resume) && (
                  <div style={{ gridColumn: '1 / -1', display: 'flex', gap: 10, flexWrap: 'wrap', paddingTop: 6, borderTop: '1px solid var(--line)' }}>
                    {selectedStudent.linkedin_url && (
                      <a href={selectedStudent.linkedin_url} target="_blank" rel="noreferrer" className="btn-action" style={{ background: '#e0f2fe', color: '#0369a1', textDecoration: 'none' }}>
                        LinkedIn ↗
                      </a>
                    )}
                    {selectedStudent.github_url && (
                      <a href={selectedStudent.github_url} target="_blank" rel="noreferrer" className="btn-action" style={{ background: '#f3f4f6', color: '#111827', textDecoration: 'none' }}>
                        GitHub ↗
                      </a>
                    )}
                    {(selectedStudent.resume_file || selectedStudent.resume_url || selectedStudent.resume) && (
                      <a
                        href={selectedStudent.resume || selectedStudent.resume_file || selectedStudent.resume_url}
                        target="_blank"
                        rel="noreferrer"
                        className="btn-action"
                        style={{ background: 'var(--accent-soft)', color: 'var(--accent)', textDecoration: 'none' }}
                      >
                        <FileText size={13} /> View Resume ↗
                      </a>
                    )}
                  </div>
                )}
              </div>

              {/* ATTENDANCE SUMMARY CARDS */}
              <h3 style={{ fontSize: 16, marginBottom: 12, color: 'var(--ink)' }}>Attendance Metrics</h3>
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: 10, marginBottom: 24 }}>
                <div style={{ background: 'var(--surface-2)', padding: '12px 10px', borderRadius: 10, textAlign: 'center' }}>
                  <span style={{ fontSize: 11, color: 'var(--muted)', display: 'block' }}>RATE</span>
                  <b style={{ fontSize: 18, color: 'var(--accent)' }}>
                    {selectedStudent.attendance?.percentage || 0}%
                  </b>
                </div>
                <div style={{ background: 'var(--ok-bg)', padding: '12px 10px', borderRadius: 10, textAlign: 'center' }}>
                  <span style={{ fontSize: 11, color: 'var(--ok)', display: 'block' }}>PRESENT</span>
                  <b style={{ fontSize: 18, color: 'var(--ok)' }}>
                    {selectedStudent.attendance?.present_count || 0}
                  </b>
                </div>
                <div style={{ background: 'var(--warn-bg)', padding: '12px 10px', borderRadius: 10, textAlign: 'center' }}>
                  <span style={{ fontSize: 11, color: 'var(--warn)', display: 'block' }}>LATE</span>
                  <b style={{ fontSize: 18, color: 'var(--warn)' }}>
                    {selectedStudent.attendance?.late_count || 0}
                  </b>
                </div>
                <div style={{ background: 'var(--bad-bg)', padding: '12px 10px', borderRadius: 10, textAlign: 'center' }}>
                  <span style={{ fontSize: 11, color: 'var(--bad)', display: 'block' }}>ABSENT</span>
                  <b style={{ fontSize: 18, color: 'var(--bad)' }}>
                    {selectedStudent.attendance?.absent_count || 0}
                  </b>
                </div>
              </div>

              {/* RECENT ATTENDANCE HISTORY */}
              <h3 style={{ fontSize: 16, marginBottom: 12, color: 'var(--ink)' }}>Recent Attendance Sessions</h3>
              {(!selectedStudent.attendance?.recent || selectedStudent.attendance.recent.length === 0) ? (
                <div style={{ padding: 16, textAlign: 'center', color: 'var(--muted)', background: 'var(--surface-2)', borderRadius: 10 }}>
                  No attendance records logged yet.
                </div>
              ) : (
                <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                  {selectedStudent.attendance.recent.map((rec) => (
                    <div
                      key={rec.id}
                      style={{
                        display: 'flex',
                        justifyContent: 'space-between',
                        alignItems: 'center',
                        padding: '10px 14px',
                        background: 'var(--surface-2)',
                        borderRadius: 10,
                        fontSize: 13,
                      }}
                    >
                      <div>
                        <b>{rec.date}</b>
                        {rec.note && <span style={{ marginLeft: 8, color: 'var(--muted)' }}>({rec.note})</span>}
                      </div>
                      <span
                        style={{
                          textTransform: 'capitalize',
                          fontWeight: 600,
                          padding: '2px 8px',
                          borderRadius: 6,
                          fontSize: 11,
                          background:
                            rec.status === 'present'
                              ? 'var(--ok-bg)'
                              : rec.status === 'late'
                              ? 'var(--warn-bg)'
                              : 'var(--bad-bg)',
                          color:
                            rec.status === 'present'
                              ? 'var(--ok)'
                              : rec.status === 'late'
                              ? 'var(--warn)'
                              : 'var(--bad)',
                        }}
                      >
                        {rec.status}
                      </span>
                    </div>
                  ))}
                </div>
              )}

              {/* MODAL FOOTER ACTIONS */}
              <div
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  flexWrap: 'wrap',
                  gap: 10,
                  marginTop: 22,
                  paddingTop: 16,
                  borderTop: '1px solid var(--line)',
                }}
              >
                <button
                  type="button"
                  className="btn ghost sm"
                  onClick={() => {
                    const targetId = selectedStudent.id;
                    setSelectedStudent(null);
                    navigate(`/students/${targetId}`);
                  }}
                >
                  Open Full Profile →
                </button>

                <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                  {!isTrainer && selectedStudent.status === 'pending_verification' ? (
                    <>
                      <button
                        type="button"
                        className="btn-action btn-action-danger-ghost"
                        style={{ height: 36, padding: '0 16px', borderRadius: 999 }}
                        onClick={() =>
                          handleVerifyStudent(
                            selectedStudent.id,
                            'reject',
                            selectedStudent.full_name || selectedStudent.name || selectedStudent.username
                          )
                        }
                      >
                        Reject
                      </button>
                      <button
                        type="button"
                        className="btn-action btn-action-success"
                        style={{ height: 36, padding: '0 18px', borderRadius: 999, fontWeight: 700 }}
                        onClick={() =>
                          handleVerifyStudent(
                            selectedStudent.id,
                            'approve',
                            selectedStudent.full_name || selectedStudent.name || selectedStudent.username
                          )
                        }
                      >
                        <CheckCheck size={15} /> Verify & Enroll
                      </button>
                    </>
                  ) : (
                    <button
                      type="button"
                      className="btn ghost sm"
                      onClick={() => setSelectedStudent(null)}
                    >
                      Close
                    </button>
                  )}
                </div>
              </div>
            </div>
          </div>
        )}

        {/* ENROLL STUDENT MODAL */}
        {showAddModal && (
          <div
            style={{
              position: 'fixed',
              top: 0,
              left: 0,
              right: 0,
              bottom: 0,
              background: 'rgba(31, 26, 51, 0.45)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              zIndex: 1000,
              backdropFilter: 'blur(3px)',
              padding: 20,
            }}
            onClick={() => setShowAddModal(false)}
          >
            <div
              style={{
                background: '#fff',
                borderRadius: 20,
                width: '100%',
                maxWidth: 520,
                maxHeight: 'calc(100vh - 40px)',
                overflowY: 'auto',
                padding: '22px 24px',
                boxShadow: 'var(--shadow)',
              }}
              onClick={(e) => e.stopPropagation()}
            >
              <h2 style={{ fontSize: 20, marginBottom: 12 }}>{isTrainer ? 'Submit Student for Enrollment' : 'Enroll New Student'}</h2>
              {isTrainer && (
                <div style={{ background: '#fffbeb', border: '1px solid #fcd34d', color: '#92400e', padding: '10px 14px', borderRadius: 8, fontSize: 13, marginBottom: 14 }}>
                  <b>Trainer Notice:</b> Student submissions will be queued for Institute Admin verification before final enrollment and activation.
                </div>
              )}
              <form onSubmit={handleEnrollStudent} style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
                <div>
                  <label style={{ fontSize: 13, fontWeight: 500, color: 'var(--muted)', display: 'block', marginBottom: 4 }}>
                    Full Name *
                  </label>
                  <input
                    type="text"
                    required
                    placeholder="Enter full name"
                    value={formData.name}
                    onChange={(e) => setFormData({ ...formData, name: e.target.value })}
                    style={{ width: '100%', padding: '10px 14px', borderRadius: 8, border: '1px solid var(--line)' }}
                  />
                </div>

                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12 }}>
                  <div>
                    <label style={{ fontSize: 13, fontWeight: 500, color: 'var(--muted)', display: 'block', marginBottom: 4 }}>
                      Username
                    </label>
                    <input
                      type="text"
                      placeholder="Enter username"
                      value={formData.username}
                      onChange={(e) => setFormData({ ...formData, username: e.target.value })}
                      style={{ width: '100%', padding: '10px 14px', borderRadius: 8, border: '1px solid var(--line)' }}
                    />
                  </div>
                  <div>
                    <label style={{ fontSize: 13, fontWeight: 500, color: 'var(--muted)', display: 'block', marginBottom: 4 }}>
                      Phone
                    </label>
                    <input
                      type="text"
                      placeholder="+91 98765 43210"
                      value={formData.phone}
                      onChange={(e) => setFormData({ ...formData, phone: e.target.value })}
                      style={{ width: '100%', padding: '10px 14px', borderRadius: 8, border: '1px solid var(--line)' }}
                    />
                  </div>
                </div>

                <div>
                  <label style={{ fontSize: 13, fontWeight: 500, color: 'var(--muted)', display: 'block', marginBottom: 4 }}>
                    Email
                  </label>
                  <input
                    type="email"
                    placeholder="Enter email address"
                    value={formData.email}
                    onChange={(e) => setFormData({ ...formData, email: e.target.value })}
                    style={{ width: '100%', padding: '10px 14px', borderRadius: 8, border: '1px solid var(--line)' }}
                  />
                </div>

                {!isTrainer && trainers.length > 0 && (
                  <div>
                    <label style={{ fontSize: 13, fontWeight: 500, color: 'var(--muted)', display: 'block', marginBottom: 4 }}>
                      Assigned Trainer
                    </label>
                    <select
                      value={formData.trainer_id}
                      onChange={(e) => setFormData({ ...formData, trainer_id: e.target.value })}
                      style={{ width: '100%', padding: '10px 14px', borderRadius: 8, border: '1px solid var(--line)', background: '#fff' }}
                    >
                      {trainers.map((t) => (
                        <option key={t.id} value={t.id}>
                          {t.full_name || t.name} {t.domain_name ? `(${t.domain_name})` : ''}
                        </option>
                      ))}
                    </select>
                  </div>
                )}

                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12 }}>
                  <div>
                    <label style={{ fontSize: 13, fontWeight: 500, color: 'var(--muted)', display: 'block', marginBottom: 4 }}>
                      Course / Domain
                    </label>
                    <select
                      value={formData.course_id}
                      onChange={(e) => setFormData({ ...formData, course_id: e.target.value })}
                      style={{ width: '100%', padding: '10px 14px', borderRadius: 8, border: '1px solid var(--line)', background: '#fff' }}
                    >
                      {courses.map((c) => (
                        <option key={c.id} value={c.id}>
                          {c.name}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label style={{ fontSize: 13, fontWeight: 600, color: 'var(--accent-2)', display: 'block', marginBottom: 4 }}>
                      Joining Date
                    </label>
                    <input
                      type="date"
                      value={formData.joined_on}
                      onChange={(e) => setFormData({ ...formData, joined_on: e.target.value })}
                      style={{ width: '100%', padding: '10px 14px', borderRadius: 8, border: '1.5px solid rgba(108, 71, 255, 0.35)', background: '#fff' }}
                    />
                  </div>
                </div>

                <div>
                  <label style={{ fontSize: 13, fontWeight: 600, color: 'var(--accent-2)', display: 'block', marginBottom: 6 }}>
                    Course Type
                  </label>
                  <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
                    {[
                      { value: 'offline', label: 'Offline (In-Person)' },
                      { value: 'online', label: 'Online' },
                    ].map((opt) => {
                      const active = (formData.course_type || 'offline') === opt.value;
                      return (
                        <button
                          key={opt.value}
                          type="button"
                          onClick={() => setFormData({ ...formData, course_type: opt.value })}
                          style={{
                            padding: '9px 12px',
                            borderRadius: 8,
                            border: active ? '1.5px solid var(--accent)' : '1px solid var(--line)',
                            background: active ? 'var(--accent-soft)' : '#fff',
                            color: active ? 'var(--accent-2)' : 'var(--ink)',
                            fontWeight: active ? 700 : 500,
                            fontSize: 13,
                            cursor: 'pointer',
                          }}
                        >
                          {opt.label}
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div>
                  <label style={{ fontSize: 13, fontWeight: 500, color: 'var(--muted)', display: 'block', marginBottom: 4 }}>
                    Upload Resume (PDF, DOC, DOCX)
                  </label>
                  <input
                    type="file"
                    accept=".pdf,.doc,.docx,application/pdf,application/msword,application/vnd.openxmlformats-officedocument.wordprocessingml.document"
                    onChange={(e) => setFormData({ ...formData, resume_file: e.target.files?.[0] || null })}
                    style={{
                      width: '100%',
                      padding: '8px 12px',
                      borderRadius: 8,
                      border: '1px dashed var(--accent)',
                      background: 'var(--surface-2)',
                      fontSize: 13,
                      cursor: 'pointer',
                    }}
                  />
                  {formData.resume_file && (
                    <span style={{ fontSize: 11, color: 'var(--ok)', fontWeight: 600, marginTop: 4, display: 'block' }}>
                      Selected: {formData.resume_file.name}
                    </span>
                  )}
                </div>

                <div>
                  <label style={{ fontSize: 13, fontWeight: 500, color: 'var(--muted)', display: 'block', marginBottom: 4 }}>
                    Resume URL (Optional)
                  </label>
                  <input
                    type="text"
                    placeholder="drive.google.com/... (optional if file uploaded)"
                    value={formData.resume_url}
                    onChange={(e) => setFormData({ ...formData, resume_url: e.target.value })}
                    style={{ width: '100%', padding: '10px 14px', borderRadius: 8, border: '1px solid var(--line)' }}
                  />
                </div>

                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12 }}>
                  <div>
                    <label style={{ fontSize: 13, fontWeight: 500, color: 'var(--muted)', display: 'block', marginBottom: 4 }}>
                      LinkedIn Profile Link
                    </label>
                    <input
                      type="text"
                      placeholder="linkedin.com/in/username"
                      value={formData.linkedin_url}
                      onChange={(e) => setFormData({ ...formData, linkedin_url: e.target.value })}
                      style={{ width: '100%', padding: '10px 14px', borderRadius: 8, border: '1px solid var(--line)' }}
                    />
                  </div>
                  <div>
                    <label style={{ fontSize: 13, fontWeight: 500, color: 'var(--muted)', display: 'block', marginBottom: 4 }}>
                      GitHub Profile Link
                    </label>
                    <input
                      type="text"
                      placeholder="github.com/username"
                      value={formData.github_url}
                      onChange={(e) => setFormData({ ...formData, github_url: e.target.value })}
                      style={{ width: '100%', padding: '10px 14px', borderRadius: 8, border: '1px solid var(--line)' }}
                    />
                  </div>
                </div>

                <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 12, marginTop: 12 }}>
                  <button
                    type="button"
                    onClick={() => setShowAddModal(false)}
                    style={{ padding: '10px 18px', borderRadius: 8, border: '1px solid var(--line)', background: 'var(--surface-2)' }}
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={submitting}
                    style={{ padding: '10px 22px', borderRadius: 8, border: 'none', background: 'var(--accent)', color: '#fff', fontWeight: 600, cursor: submitting ? 'not-allowed' : 'pointer' }}
                  >
                    {submitting ? 'Submitting...' : isTrainer ? 'Submit for Admin Verification' : 'Enroll Student'}
                  </button>
                </div>
              </form>
            </div>
          </div>
        )}

        {/* CONFIRMATION DIALOG */}
        {confirmDialog && (
          <div className="confirm-backdrop" onClick={() => setConfirmDialog(null)}>
            <div className="confirm-modal" onClick={(e) => e.stopPropagation()} role="dialog" aria-modal="true">
              <div className="confirm-header">
                <span className={`confirm-icon ${confirmDialog.tone === 'danger' ? 'is-danger' : 'is-success'}`}>
                  {confirmDialog.tone === 'danger' ? <AlertTriangle size={18} /> : <CheckCircle2 size={18} />}
                </span>
                <div>
                  <h3 className="confirm-title">{confirmDialog.title}</h3>
                  <p className="confirm-message">{confirmDialog.message}</p>
                </div>
              </div>
              <div className="confirm-actions">
                <button type="button" className="btn sm ghost" onClick={() => setConfirmDialog(null)}>
                  Cancel
                </button>
                <button
                  type="button"
                  className={`btn-action ${confirmDialog.tone === 'danger' ? 'btn-action-danger' : 'btn-action-success'}`}
                  style={{ height: 36, padding: '0 16px', fontSize: 13 }}
                  onClick={confirmDialog.onConfirm}
                >
                  {confirmDialog.confirmLabel}
                </button>
              </div>
            </div>
          </div>
        )}
      </div>
    </Layout>
  );
}
