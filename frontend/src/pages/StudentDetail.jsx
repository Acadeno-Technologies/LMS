import React, { useState, useEffect } from 'react';
import { useParams, useNavigate, Link } from 'react-router-dom';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import Layout from '../components/Layout';
import LoadingSpinner from '../components/LoadingSpinner';
import { Edit3, BookOpen, Mail, Phone, UserCheck, Calendar, Globe, Code2, FileText, Trash2, Plus, ShieldCheck, ClipboardList, Upload } from 'lucide-react';

import AttendanceDonutChart from '../components/AttendanceDonutChart';
import { fetchWithAuth, getCachedData } from '../api';
import { useAuth } from '../context/AuthContext';
import { useDialog } from '../context/DialogContext';
import { useCourses, useSyllabus } from '../hooks/useQueries';
import { normalizeExternalUrl } from '../utils/url';

export default function StudentDetail() {
  const { id } = useParams();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const { user } = useAuth();
  const dialog = useDialog();
  const isTrainer = (user?.role || '').toLowerCase() === 'trainer' || (user?.role || '').toLowerCase() === 'mentor';

  const cachedStudent = id ? getCachedData(`/api/students/${id}/`) : null;
  const cachedModules = id ? getCachedData(`/api/students/${id}/modules/`) : null;
  const cachedModulesList = cachedModules ? (Array.isArray(cachedModules) ? cachedModules : (cachedModules.results || [])) : [];

  const [student, setStudent] = useState(cachedStudent);
  const [loading, setLoading] = useState(!cachedStudent);
  const [error, setError] = useState('');
  const [activeTab, setActiveTab] = useState('attendance'); // 'attendance' | 'syllabus' | 'academic' | 'mocks'
  const [timeframe, setTimeframe] = useState('all'); // 'week' | 'month' | 'all' (default to all so complete data is shown)

  // Custom Syllabus & Drag-and-Drop Modules State
  const [modules, setModules] = useState(cachedModulesList);
  const [availableSyllabus, setAvailableSyllabus] = useState([]);
  const [modulesLoading, setModulesLoading] = useState(false);
  const [assigningDuration, setAssigningDuration] = useState(false);
  const [draggedIdx, setDraggedIdx] = useState(null);
  const [showAddModuleModal, setShowAddModuleModal] = useState(false);
  const [newModuleData, setNewModuleData] = useState({ title: '', weeks: 4, notes: '', topicsText: '' });
  const [editingModule, setEditingModule] = useState(null); // module obj being edited
  const [submittingModule, setSubmittingModule] = useState(false);

  const [updatingStatus, setUpdatingStatus] = useState(false);

  // Performance & Evaluation State (Mock Interviews, Placement Status, Soft Skills)
  const [showMockModal, setShowMockModal] = useState(false);
  const [mockForm, setMockForm] = useState({
    round: 'technical',
    interview_date: new Date().toISOString().split('T')[0],
    interviewer: '',
    score: '',
    feedback: '',
  });
  const [savingMock, setSavingMock] = useState(false);
  const [selectedPlacement, setSelectedPlacement] = useState('in_training');
  const [savingPlacement, setSavingPlacement] = useState(false);
  const [draftSkillRatings, setDraftSkillRatings] = useState(null);
  const [savingSkills, setSavingSkills] = useState(false);

  // Trainer Updates Course Status (instant optimistic + cache sync)
  const handleCourseStatusChange = async (newStatus) => {
    const prevStudent = student;
    const applyStatus = (s) => (s ? { ...s, status: newStatus } : s);
    setStudent((prev) => applyStatus(prev));
    queryClient.setQueryData(['student', String(id)], (old) => applyStatus(old));
    try {
      await fetchWithAuth(`/api/students/${id}/status/`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ status: newStatus }),
      });
      queryClient.invalidateQueries({ queryKey: ['students'] });
    } catch (err) {
      setStudent(prevStudent);
      queryClient.setQueryData(['student', String(id)], prevStudent);
      alert(err.message || 'Failed to update course status');
    }
  };

  const handleVerifyStudent = async (action) => {
    const label = action === 'approve' ? 'verify and enroll' : 'reject';
    const ok = await dialog.confirm({
      title: action === 'approve' ? 'Verify & Enroll Student' : 'Reject Enrollment',
      message: `Are you sure you want to ${label} ${student?.full_name || student?.name || 'this student'}?`,
      confirmText: action === 'approve' ? 'Verify & Enroll' : 'Reject',
      danger: action !== 'approve',
    });
    if (!ok) return;
    try {
      setUpdatingStatus(true);
      const res = await fetchWithAuth(`/api/students/${id}/verify/`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action }),
      });
      alert(res.message || 'Student verification updated.');
      loadStudentDetail();
    } catch (err) {
      alert(err.message || 'Failed to update verification status');
    } finally {
      setUpdatingStatus(false);
    }
  };

  // Edit Modal State
  const [showEditModal, setShowEditModal] = useState(false);
  const [editForm, setEditForm] = useState({
    name: '',
    email: '',
    phone: '',
    course: '',
    course_type: 'offline',
    joined_on: '',
    status: '',
    placement_status: '',
    photo_url: '',
    linkedin_url: '',
    github_url: '',
    portfolio_url: '',
    resume_url: '',
    resume_file: null,
  });
  const [saving, setSaving] = useState(false);

  // Attendance Edit / Add Modal State
  const [showAttendanceModal, setShowAttendanceModal] = useState(false);
  const [editingAttendance, setEditingAttendance] = useState(null);
  const [attendanceForm, setAttendanceForm] = useState({
    date: new Date().toISOString().split('T')[0],
    status: 'present',
    note: '',
  });
  const [savingAttendance, setSavingAttendance] = useState(false);

  const handleOpenAddAttendance = () => {
    setEditingAttendance(null);
    setAttendanceForm({
      date: new Date().toISOString().split('T')[0],
      status: 'present',
      note: '',
    });
    setShowAttendanceModal(true);
  };

  const handleOpenEditAttendance = (record) => {
    setEditingAttendance(record);
    setAttendanceForm({
      date: record.date || new Date().toISOString().split('T')[0],
      status: record.status || 'present',
      note: record.note || '',
    });
    setShowAttendanceModal(true);
  };

  const handleQuickChangeAttendanceStatus = async (recordId, newStatus) => {
    const prevStudent = student;
    const applyAtt = (s) =>
      s
        ? {
            ...s,
            all_attendances: (s.all_attendances || []).map((a) =>
              a.id === recordId ? { ...a, status: newStatus } : a
            ),
          }
        : s;
    setStudent((prev) => applyAtt(prev));
    queryClient.setQueryData(['student', String(id)], (old) => applyAtt(old));
    try {
      await fetchWithAuth(`/api/attendance/${recordId}/`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ status: newStatus }),
      });
      loadStudentDetail();
    } catch (err) {
      setStudent(prevStudent);
      queryClient.setQueryData(['student', String(id)], prevStudent);
      alert(err.message || 'Failed to update attendance status');
    }
  };

  const handleSaveAttendance = async (e) => {
    e.preventDefault();
    setSavingAttendance(true);
    try {
      if (editingAttendance) {
        await fetchWithAuth(`/api/attendance/${editingAttendance.id}/`, {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            date: attendanceForm.date,
            status: attendanceForm.status,
            note: attendanceForm.note.trim(),
          }),
        });
      } else {
        await fetchWithAuth(`/api/students/${id}/attendance/`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            date: attendanceForm.date,
            status: attendanceForm.status,
            note: attendanceForm.note.trim(),
          }),
        });
      }
      setShowAttendanceModal(false);
      setEditingAttendance(null);
      loadStudentDetail();
    } catch (err) {
      alert(err.message || 'Failed to save attendance record');
    } finally {
      setSavingAttendance(false);
    }
  };

  const handleDeleteAttendance = async (recordId, recordDate) => {
    const ok = await dialog.confirm({
      title: 'Delete Attendance Record',
      message: `Remove the attendance record for ${recordDate}? This action cannot be undone.`,
      confirmText: 'Delete',
      danger: true,
    });
    if (!ok) return;
    try {
      await fetchWithAuth(`/api/attendance/${recordId}/`, {
        method: 'DELETE',
      });
      loadStudentDetail();
    } catch (err) {
      alert(err.message || 'Failed to delete attendance record');
    }
  };

  const handleAddMockInterview = async (e) => {
    e.preventDefault();
    setSavingMock(true);
    try {
      const created = await fetchWithAuth(`/api/students/${id}/mock-interviews/`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          round: mockForm.round,
          interview_date: mockForm.interview_date,
          interviewer: mockForm.interviewer.trim(),
          score: mockForm.score === '' ? null : parseFloat(mockForm.score),
          feedback: mockForm.feedback.trim(),
        }),
      });
      setStudent((prev) =>
        prev ? { ...prev, mock_interviews: [created, ...(prev.mock_interviews || [])] } : prev
      );
      setShowMockModal(false);
      setMockForm({
        round: 'technical',
        interview_date: new Date().toISOString().split('T')[0],
        interviewer: '',
        score: '',
        feedback: '',
      });
    } catch (err) {
      alert(err.message || 'Failed to add mock interview');
    } finally {
      setSavingMock(false);
    }
  };

  const handleDeleteMockInterview = async (mockId) => {
    const ok = await dialog.confirm({
      title: 'Remove Mock Interview',
      message: 'Are you sure you want to remove this mock interview record?',
      confirmText: 'Remove',
      danger: true,
    });
    if (!ok) return;
    try {
      await fetchWithAuth(`/api/students/${id}/mock-interviews/${mockId}/`, {
        method: 'DELETE',
      });
      setStudent((prev) =>
        prev ? { ...prev, mock_interviews: (prev.mock_interviews || []).filter((m) => m.id !== mockId) } : prev
      );
    } catch (err) {
      alert(err.message || 'Failed to delete mock interview');
    }
  };

  const handleUpdatePlacementStatus = async () => {
    setSavingPlacement(true);
    try {
      const updated = await fetchWithAuth(`/api/students/${id}/`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ placement_status: selectedPlacement }),
      });
      setStudent((prev) => (prev ? { ...prev, placement_status: updated.placement_status || selectedPlacement } : prev));
      setEditForm((prev) => ({ ...prev, placement_status: updated.placement_status || selectedPlacement }));
    } catch (err) {
      alert(err.message || 'Failed to update placement status');
    } finally {
      setSavingPlacement(false);
    }
  };

  const handleSelectSoftSkillDot = (skillName, dotVal) => {
    const baseRatings = draftSkillRatings ?? (student?.soft_skills?.ratings || {});
    const nextRating = baseRatings[skillName] === dotVal ? 0 : dotVal;
    const nextMap = { ...baseRatings };
    if (nextRating === 0) {
      delete nextMap[skillName];
    } else {
      nextMap[skillName] = nextRating;
    }
    setDraftSkillRatings(nextMap);
  };

  const handleSaveSoftSkills = async () => {
    if (!draftSkillRatings) return;
    const savedRatings = student?.soft_skills?.ratings || {};
    const allSkillKeys = Array.from(new Set([...Object.keys(savedRatings), ...Object.keys(draftSkillRatings)]));
    const changedSkills = allSkillKeys.filter((k) => (draftSkillRatings[k] || 0) !== (savedRatings[k] || 0));
    if (changedSkills.length === 0) return;

    setSavingSkills(true);
    try {
      let latestSoftSkills = student?.soft_skills;
      for (const skillName of changedSkills) {
        const res = await fetchWithAuth(`/api/students/${id}/skills/`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ skill_name: skillName, rating: draftSkillRatings[skillName] || 0 }),
        });
        if (res && res.soft_skills) {
          latestSoftSkills = res.soft_skills;
        }
      }
      if (latestSoftSkills) {
        setStudent((prev) => (prev ? { ...prev, soft_skills: latestSoftSkills } : prev));
      }
      setDraftSkillRatings(null);
    } catch (err) {
      alert(err.message || 'Failed to update soft skill ratings');
    } finally {
      setSavingSkills(false);
    }
  };

  const {
    data: queriedStudent,
    error: studentQueryError,
  } = useQuery({
    queryKey: ['student', String(id)],
    queryFn: ({ signal }) => fetchWithAuth(`/api/students/${id}/`, { signal }),
    enabled: Boolean(id),
  });

  const { data: queriedModules } = useQuery({
    queryKey: ['student-modules', String(id)],
    queryFn: async ({ signal }) => {
      const res = await fetchWithAuth(`/api/students/${id}/modules/`, { signal });
      return Array.isArray(res) ? res : (res.results || []);
    },
    enabled: Boolean(id),
  });

  const { data: coursesList = [] } = useCourses({ enabled: activeTab === 'syllabus' || showEditModal });
  const { data: allCourseSyllabus } = useSyllabus(student?.course, '', { enabled: activeTab === 'syllabus' });

  const studentCourseObj = coursesList.find((c) => String(c.id) === String(student?.course));
  const availableDurations = Array.from(
    new Set([
      6,
      3,
      ...((studentCourseObj?.durations || []).map((d) => Number(d.months)).filter((n) => n > 0)),
      ...(Number(student?.duration_months) > 0 ? [Number(student.duration_months)] : []),
    ])
  ).sort((a, b) => a - b);

  useEffect(() => {
    const listAll = Array.isArray(allCourseSyllabus) ? allCourseSyllabus : [];
    if (listAll.length === 0) return;
    const deduped = [];
    listAll.forEach((item) => {
      if (!deduped.some((m) => m.title.toLowerCase() === item.title.toLowerCase())) {
        deduped.push(item);
      }
    });
    setAvailableSyllabus(deduped);
  }, [allCourseSyllabus]);

  const loadCourseSyllabusLibrary = (courseId) => {
    if (!courseId) return;
    queryClient.invalidateQueries({ queryKey: ['syllabus', String(courseId)] });
  };

  useEffect(() => {
    if (!queriedStudent) return;
    setStudent(queriedStudent);
    setLoading(false);
    setSelectedPlacement(queriedStudent.placement_status || 'in_training');
    setEditForm({
      name: queriedStudent.full_name || '',
      email: queriedStudent.email || '',
      phone: queriedStudent.phone || '',
      course: queriedStudent.course ? String(queriedStudent.course) : '',
      course_type: queriedStudent.course_type || 'offline',
      joined_on: queriedStudent.joined_on || '',
      status: queriedStudent.status || 'active',
      placement_status: queriedStudent.placement_status || 'in_training',
      photo_url: queriedStudent.photo_url || '',
      linkedin_url: queriedStudent.linkedin_url || '',
      github_url: queriedStudent.github_url || '',
      portfolio_url: queriedStudent.portfolio_url || '',
      resume_url: queriedStudent.resume_url || '',
      resume_file: null,
    });
  }, [queriedStudent]);

  useEffect(() => {
    if (studentQueryError && !student) {
      setError(studentQueryError.message || 'Failed to load student details');
      setLoading(false);
    }
  }, [studentQueryError, student]);

  useEffect(() => {
    if (queriedModules) {
      setModules(queriedModules);
      setModulesLoading(false);
    }
  }, [queriedModules]);

  const loadStudentDetail = () => queryClient.invalidateQueries({ queryKey: ['student', String(id)] });
  const loadStudentModules = () => queryClient.invalidateQueries({ queryKey: ['student-modules', String(id)] });

  // Trainer Assigns 3-Month or 6-Month Default Syllabus
  const handleAssignDuration = async (durationMonths) => {
    const ok = await dialog.confirm({
      title: `Assign ${durationMonths}-Month Syllabus`,
      message: `Assign the standard ${durationMonths}-month syllabus to ${student?.full_name || 'this student'}? This will initialize their custom modules plan.`,
      confirmText: 'Assign Syllabus',
    });
    if (!ok) return;
    setAssigningDuration(true);
    try {
      await fetchWithAuth(`/api/students/${id}/assign-syllabus/`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ duration: durationMonths, course_id: student?.course }),
      });
      alert(`Successfully assigned ${durationMonths}-month syllabus to student!`);
      loadStudentDetail();
      loadStudentModules();
    } catch (err) {
      alert(err.message || 'Failed to assign syllabus duration');
    } finally {
      setAssigningDuration(false);
    }
  };

  // Drag and Drop Handlers
  const handleDragStart = (e, index) => {
    setDraggedIdx(index);
    e.dataTransfer.setData('text/plain', index);
  };

  const handleDragOver = (e) => {
    e.preventDefault();
  };

  const handleDrop = async (e, targetIdx) => {
    e.preventDefault();
    if (draggedIdx === null || draggedIdx === targetIdx) return;

    const reordered = [...modules];
    const [movedItem] = reordered.splice(draggedIdx, 1);
    reordered.splice(targetIdx, 0, movedItem);

    setModules(reordered);
    setDraggedIdx(null);

    // Persist new order to backend
    try {
      const orderIds = reordered.map((m) => m.id);
      await fetchWithAuth(`/api/students/${id}/modules/reorder/`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ order: orderIds }),
      });
    } catch (err) {
      alert('Failed to save module order: ' + err.message);
      loadStudentModules();
    }
  };

  // Drag from Course Syllabus Library into Student Modules (optimistic)
  const handleDropLibraryModule = async (templateModule) => {
    const topics = (templateModule.topics || []).map((t) => t.title || t);
    const prevModules = modules;
    const tempMod = {
      id: `temp-${Date.now()}`,
      title: templateModule.title,
      weeks: templateModule.weeks || 4,
      sort_order: modules.length + 1,
      notes: 'Added from course curriculum syllabus',
      is_done: false,
      topics: topics.map((title, idx) => ({ id: `temp-topic-${idx}`, title, is_done: false })),
    };
    setModules((prev) => [...prev, tempMod]);
    try {
      await fetchWithAuth(`/api/students/${id}/modules/`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          title: templateModule.title,
          weeks: templateModule.weeks || 4,
          source_module_id: templateModule.id,
          sort_order: modules.length + 1,
          notes: 'Added from course curriculum syllabus',
          topics: topics,
        }),
      });
      loadStudentModules(true);
    } catch (err) {
      setModules(prevModules);
      alert(err.message || 'Failed to add syllabus module');
    }
  };

  // Toggle individual topic / syllabus part completion (instant optimistic + cache sync)
  const handleToggleTopic = async (moduleId, topicId) => {
    const applyToggle = (list, forcedCompleted, forcedModuleDone) =>
      (Array.isArray(list) ? list : []).map((m) => {
        if (m.id !== moduleId || !Array.isArray(m.topics)) return m;
        const updatedTopics = m.topics.map((tp) => {
          if (tp.id !== topicId) return tp;
          const nextCompleted =
            typeof forcedCompleted === 'boolean' ? forcedCompleted : !Boolean(tp.is_completed);
          return { ...tp, is_completed: nextCompleted };
        });
        const allDone =
          updatedTopics.length > 0 && updatedTopics.every((tp) => Boolean(tp.is_completed));
        const nextModDone =
          typeof forcedModuleDone === 'boolean' ? forcedModuleDone : allDone;
        return { ...m, topics: updatedTopics, is_done: nextModDone };
      });

    // Read previous state for rollback on error
    const prevSnapshot = modules;
    const targetMod = modules.find((m) => m.id === moduleId);
    const targetTopic = targetMod?.topics?.find((tp) => tp.id === topicId);
    const prevCompleted = Boolean(targetTopic?.is_completed);
    const prevModuleDone = Boolean(targetMod?.is_done);

    setModules((prev) => applyToggle(prev));
    queryClient.setQueryData(['student-modules', String(id)], (old) =>
      Array.isArray(old) ? applyToggle(old) : old
    );

    try {
      const res = await fetchWithAuth(
        `/api/students/${id}/modules/${moduleId}/topics/${topicId}/toggle/`,
        { method: 'POST' }
      );
      if (res && typeof res.is_completed === 'boolean') {
        setModules((prev) => applyToggle(prev, res.is_completed, res.module_is_done));
        queryClient.setQueryData(['student-modules', String(id)], (old) =>
          Array.isArray(old) ? applyToggle(old, res.is_completed, res.module_is_done) : old
        );
      }
      if (typeof res?.module_is_done === 'boolean' && res.module_is_done !== prevModuleDone) {
        loadStudentDetail();
      }
    } catch (err) {
      setModules((prev) => applyToggle(prev, prevCompleted, prevModuleDone));
      queryClient.setQueryData(['student-modules', String(id)], (old) =>
        Array.isArray(old) ? applyToggle(old, prevCompleted, prevModuleDone) : prevSnapshot
      );
      alert(err.message || 'Failed to update topic status');
    }
  };

  // Add a new topic / part to a module (optimistic)
  const handleAddTopic = async (moduleId) => {
    const title = await dialog.prompt({
      title: 'Add Syllabus Part',
      message: 'Enter a concise title for the new topic inside this module.',
      inputLabel: 'Part Title',
      placeholder: 'e.g. State Management',
      confirmText: 'Add Part',
    });
    if (!title || !title.trim()) return;
    const trimmed = title.trim();
    const prevModules = modules;
    setModules((prev) =>
      prev.map((m) =>
        m.id === moduleId
          ? { ...m, topics: [...(m.topics || []), { id: `temp-${Date.now()}`, title: trimmed, is_completed: false }] }
          : m
      )
    );
    try {
      await fetchWithAuth(`/api/students/${id}/modules/${moduleId}/topics/`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ title: trimmed }),
      });
      loadStudentModules(true);
    } catch (err) {
      setModules(prevModules);
      alert(err.message || 'Failed to add syllabus part');
    }
  };

  // Delete a topic / part from a module (optimistic)
  const handleDeleteTopic = async (e, moduleId, topicId, topicTitle) => {
    e.stopPropagation();
    const ok = await dialog.confirm({
      title: 'Delete Syllabus Part',
      message: `Remove "${topicTitle}" from this module?`,
      confirmText: 'Delete',
      danger: true,
    });
    if (!ok) return;
    const prevModules = modules;
    setModules((prev) =>
      prev.map((m) =>
        m.id === moduleId
          ? { ...m, topics: (m.topics || []).filter((tp) => tp.id !== topicId) }
          : m
      )
    );
    try {
      await fetchWithAuth(`/api/students/${id}/modules/${moduleId}/topics/${topicId}/`, {
        method: 'DELETE',
      });
      loadStudentModules(true);
    } catch (err) {
      setModules(prevModules);
      alert(err.message || 'Failed to delete part');
    }
  };

  // Toggle Module Done / Pending (instant optimistic + cache sync)
  const handleToggleModuleDone = async (mod) => {
    const prevDone = Boolean(mod.is_done);
    const nextDone = !prevDone;
    const applyModDone = (list, value) =>
      (Array.isArray(list) ? list : []).map((m) => (m.id === mod.id ? { ...m, is_done: value } : m));

    setModules((prev) => applyModDone(prev, nextDone));
    queryClient.setQueryData(['student-modules', String(id)], (old) =>
      Array.isArray(old) ? applyModDone(old, nextDone) : old
    );
    try {
      await fetchWithAuth(`/api/students/${id}/modules/${mod.id}/`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ is_done: nextDone }),
      });
      loadStudentDetail();
    } catch (err) {
      setModules((prev) => applyModDone(prev, prevDone));
      queryClient.setQueryData(['student-modules', String(id)], (old) =>
        Array.isArray(old) ? applyModDone(old, prevDone) : old
      );
      alert(err.message || 'Failed to update module status');
    }
  };

  // Delete Module (optimistic)
  const handleDeleteModule = async (modId) => {
    const ok = await dialog.confirm({
      title: 'Remove Module',
      message: 'Are you sure you want to remove this module from the student plan?',
      confirmText: 'Remove Module',
      danger: true,
    });
    if (!ok) return;
    const prevModules = modules;
    setModules((prev) => prev.filter((m) => m.id !== modId));
    try {
      await fetchWithAuth(`/api/students/${id}/modules/${modId}/`, {
        method: 'DELETE',
      });
      loadStudentModules(true);
    } catch (err) {
      setModules(prevModules);
      alert(err.message || 'Failed to delete module');
    }
  };

  // Create or Update Custom Module (optimistic + background sync)
  const handleSaveModule = async (e) => {
    e.preventDefault();
    if (!newModuleData.title.trim()) {
      alert('Module title is required');
      return;
    }
    const topics = newModuleData.topicsText
      ? newModuleData.topicsText.split(',').map((t) => t.trim()).filter(Boolean)
      : [];
    const trimmedTitle = newModuleData.title.trim();
    const parsedWeeks = parseInt(newModuleData.weeks) || 4;
    const trimmedNotes = newModuleData.notes.trim();
    const prevModules = modules;
    const wasEditing = editingModule;

    if (wasEditing) {
      setModules((prev) =>
        prev.map((m) =>
          m.id === wasEditing.id ? { ...m, title: trimmedTitle, weeks: parsedWeeks, notes: trimmedNotes } : m
        )
      );
    } else {
      setModules((prev) => [
        ...prev,
        {
          id: `temp-${Date.now()}`,
          title: trimmedTitle,
          weeks: parsedWeeks,
          sort_order: prev.length + 1,
          notes: trimmedNotes,
          is_done: false,
          topics: topics.map((t, idx) => ({ id: `temp-t-${idx}`, title: t, is_done: false })),
        },
      ]);
    }

    setShowAddModuleModal(false);
    setEditingModule(null);
    setNewModuleData({ title: '', weeks: 4, notes: '', topicsText: '' });
    setSubmittingModule(true);

    try {
      if (wasEditing) {
        await fetchWithAuth(`/api/students/${id}/modules/${wasEditing.id}/`, {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            title: trimmedTitle,
            weeks: parsedWeeks,
            notes: trimmedNotes,
          }),
        });
      } else {
        await fetchWithAuth(`/api/students/${id}/modules/`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            title: trimmedTitle,
            weeks: parsedWeeks,
            sort_order: prevModules.length + 1,
            notes: trimmedNotes,
            topics: topics,
          }),
        });
      }
      loadStudentModules(true);
    } catch (err) {
      setModules(prevModules);
      alert(err.message || 'Failed to save module');
    } finally {
      setSubmittingModule(false);
    }
  };


  const handleUpdateStudent = async (e) => {
    e.preventDefault();
    let photoUrl = '';
    let linkedinUrl = '';
    let githubUrl = '';
    let portfolioUrl = '';
    let resumeUrl = '';
    try {
      photoUrl = normalizeExternalUrl(editForm.photo_url);
      linkedinUrl = normalizeExternalUrl(editForm.linkedin_url);
      githubUrl = normalizeExternalUrl(editForm.github_url);
      portfolioUrl = normalizeExternalUrl(editForm.portfolio_url);
      resumeUrl = normalizeExternalUrl(editForm.resume_url);
    } catch (urlErr) {
      alert(urlErr.message || 'Please enter valid URLs.');
      return;
    }

    setSaving(true);
    try {
      const fields = {
        name: editForm.name.trim(),
        email: editForm.email.trim(),
        phone: editForm.phone.trim(),
        course: editForm.course ? Number(editForm.course) : null,
        course_type: editForm.course_type || 'offline',
        joined_on: editForm.joined_on || null,
        status: editForm.status,
        placement_status: editForm.placement_status,
        photo_url: photoUrl,
        linkedin_url: linkedinUrl,
        github_url: githubUrl,
        portfolio_url: portfolioUrl,
        resume_url: resumeUrl,
      };

      let updated;
      if (editForm.resume_file) {
        const formData = new FormData();
        Object.entries(fields).forEach(([key, val]) => {
          formData.append(key, val === null ? '' : val);
        });
        formData.append('resume_file', editForm.resume_file);
        updated = await fetchWithAuth(`/api/students/${id}/`, {
          method: 'PATCH',
          body: formData,
        });
      } else {
        updated = await fetchWithAuth(`/api/students/${id}/`, {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(fields),
        });
      }

      if (updated && updated.id) {
        setStudent(updated);
        queryClient.setQueryData(['student', String(id)], updated);
      }
      queryClient.invalidateQueries({ queryKey: ['students'] });
      queryClient.invalidateQueries({ queryKey: ['mentor-dashboard'] });
      queryClient.invalidateQueries({ queryKey: ['trainer-attendance'] });
      queryClient.invalidateQueries({ queryKey: ['admin-dashboard'] });
      queryClient.invalidateQueries({ queryKey: ['syllabus'] });
      setEditForm((prev) => ({ ...prev, resume_file: null }));
      alert('Student profile updated successfully!');
      setShowEditModal(false);
      loadStudentDetail();
    } catch (err) {
      alert(err.message || 'Failed to update student profile');
    } finally {
      setSaving(false);
    }
  };

  const getHue = (studentId) => {
    const hues = [262, 285, 310, 336, 215, 172];
    return hues[(studentId || 0) % hues.length];
  };

  if (loading) {
    return (
      <Layout title="Student Details" subtitle="Loading detailed profile...">
        <div style={{ padding: 60, textAlign: 'center', color: 'var(--muted)', background: 'var(--surface)', borderRadius: 16 }}>
          <div style={{ fontSize: 16, fontWeight: 500 }}>Loading student record...</div>
        </div>
      </Layout>
    );
  }

  if (error || !student) {
    return (
      <Layout title="Student Not Found" subtitle="Error loading profile">
        <div style={{ padding: 40, textAlign: 'center', background: 'var(--surface)', borderRadius: 16, border: '1px solid var(--line)' }}>
          <p style={{ color: 'var(--bad)', fontSize: 16, fontWeight: 600, marginBottom: 12 }}>
            {error || 'Student not found.'}
          </p>
          <button
            onClick={() => navigate('/students')}
            style={{
              padding: '10px 20px',
              borderRadius: 8,
              background: 'var(--accent)',
              color: '#fff',
              border: 'none',
              fontWeight: 600,
            }}
          >
            ← Back to Students Directory
          </button>
        </div>
      </Layout>
    );
  }

  const hue = getHue(student.id);
  const att = student.attendance || {};
  const allAtt = student.all_attendances || [];
  const logPresent = allAtt.filter(a => {
    const s = (a.status || '').toLowerCase();
    return s === 'present' || s === 'p';
  }).length;
  const logLate = allAtt.filter(a => {
    const s = (a.status || '').toLowerCase();
    return s === 'late' || s === 'l';
  }).length;
  const logHalfDay = allAtt.filter(a => {
    const s = (a.status || '').toLowerCase();
    return s === 'halfday' || s === 'hd' || s === 'half_day';
  }).length;
  const logLeave = allAtt.filter(a => {
    const s = (a.status || '').toLowerCase();
    return s === 'leave' || s === 'absent' || s === 'a';
  }).length;
  const pct = allAtt.length > 0
    ? Math.round(((logPresent + (logHalfDay * 0.5) + (logLate * 0.8)) / allAtt.length) * 100)
    : (att.all_time_percentage ?? (att.percentage !== undefined ? att.percentage : 100));
  const today = att.today_status || 'unmarked';
  const fee = student.fee || { total_amount: 45000, paid_amount: 45000, status: 'Paid' };
  const mocks = student.mock_interviews || [];

  return (
    <Layout
      title={student.full_name}
      subtitle={`Enrolled in ${student.course_name || 'General Course'} · Trainer ${student.trainer_name || 'Unassigned'}`}
    >
      <div style={{ display: 'flex', flexDirection: 'column', gap: 24 }}>
        {/* TOP ACTION BAR */}
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 12 }}>
          <Link
            to="/students"
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: 8,
              color: 'var(--accent)',
              fontWeight: 600,
              textDecoration: 'none',
              fontSize: 14,
            }}
          >
            ← Back to Students Directory
          </Link>

          {/* RIGHT TOP: ON NON-ATTENDANCE PAGES, SHOW SIMPLE NAME AND IMAGE */}
          {activeTab !== 'attendance' ? (
            <div
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: 12,
                background: 'var(--surface)',
                padding: '6px 14px',
                borderRadius: 14,
                border: '1px solid var(--line)',
                boxShadow: '0 2px 6px rgba(0,0,0,0.03)',
              }}
            >
              <div style={{ textAlign: 'right' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 6, justifyContent: 'flex-end' }}>
                  <b style={{ fontSize: 14, color: 'var(--ink)' }}>{student.full_name}</b>
                  <span
                    style={{
                      fontSize: 10,
                      fontWeight: 700,
                      padding: '1px 6px',
                      borderRadius: 6,
                      background:
                        student.status === 'completed'
                          ? '#dcfce7'
                          : student.status === 'dropped'
                          ? '#fee2e2'
                          : 'var(--accent-soft)',
                      color:
                        student.status === 'completed'
                          ? '#15803d'
                          : student.status === 'dropped'
                          ? '#b91c1c'
                          : 'var(--accent-2)',
                    }}
                  >
                    ● {student.status === 'active' ? 'In Progress' : student.status || 'Active'}
                  </span>
                </div>
                <div style={{ fontSize: 11, color: 'var(--muted)' }}>
                  {student.course_name || 'General Course'} · Trainer: <b style={{ color: 'var(--accent)' }}>{student.trainer_name || 'Unassigned'}</b>
                </div>
              </div>

              {/* STUDENT IMAGE / AVATAR */}
              {student.photo_url ? (
                <img
                  src={student.photo_url}
                  alt={student.full_name}
                  style={{
                    width: 38,
                    height: 38,
                    borderRadius: '50%',
                    objectFit: 'cover',
                    border: '2px solid var(--accent)',
                    boxShadow: '0 2px 6px rgba(0,0,0,0.1)',
                  }}
                  onError={(e) => {
                    e.target.style.display = 'none';
                    if (e.target.nextSibling) e.target.nextSibling.style.display = 'flex';
                  }}
                />
              ) : null}
              <div
                style={{
                  display: student.photo_url ? 'none' : 'flex',
                  width: 38,
                  height: 38,
                  borderRadius: '50%',
                  background: `hsl(${hue}, 80%, 90%)`,
                  color: `hsl(${hue}, 70%, 35%)`,
                  alignItems: 'center',
                  justifyContent: 'center',
                  fontWeight: 700,
                  fontSize: 14,
                  border: '2px solid var(--accent)',
                }}
              >
                {student.initials || 'ST'}
              </div>

              <button
                onClick={() => setShowEditModal(true)}
                title="Edit student profile"
                style={{
                  padding: '5px 10px',
                  borderRadius: 6,
                  background: 'var(--surface-2)',
                  border: '1px solid var(--line)',
                  color: 'var(--ink)',
                  fontWeight: 600,
                  fontSize: 11,
                  cursor: 'pointer',
                  marginLeft: 4,
                }}
              >
                Edit
              </button>
            </div>
          ) : (
            <div style={{ display: 'flex', gap: 10 }}>
              <button
                onClick={() => setShowEditModal(true)}
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: 6,
                  padding: '8px 16px',
                  borderRadius: 8,
                  background: 'var(--surface)',
                  border: '1px solid var(--line)',
                  color: 'var(--ink)',
                  fontWeight: 600,
                  fontSize: 13,
                  cursor: 'pointer',
                }}
              >
                Edit Student Data
              </button>
            </div>
          )}
        </div>

        {/* NAVIGATION TABS (ONLY SHOWN ONCE STUDENT IS VERIFIED/ENROLLED) */}
        {student.status !== 'pending_verification' && (
          <div style={{ display: 'flex', gap: 8, borderBottom: '1px solid var(--line)', paddingBottom: 2, flexWrap: 'wrap' }}>
            {[
              { id: 'attendance', label: `Attendance History (${allAtt.length})` },
              { id: 'syllabus', label: `Syllabus & Modules (${modules.length})` },
              { id: 'academic', label: 'Academic & Batch Details' },
              { id: 'mocks', label: `Performance & Evaluation (${mocks.length})` },
            ].map((t) => (
              <button
                key={t.id}
                onClick={() => setActiveTab(t.id)}
                style={{
                  padding: '10px 20px',
                  border: 'none',
                  background: 'none',
                  borderBottom: activeTab === t.id ? '2px solid var(--accent)' : '2px solid transparent',
                  color: activeTab === t.id ? 'var(--accent)' : 'var(--muted)',
                  fontWeight: activeTab === t.id ? 700 : 500,
                  fontSize: 14,
                  cursor: 'pointer',
                }}
              >
                {t.label}
              </button>
            ))}
          </div>
        )}

        {/* HERO PROFILE CARD */}
        {(activeTab === 'attendance' || student.status === 'pending_verification') && (
          <div
            style={{
              background: 'var(--surface)',
              borderRadius: 20,
              border: '1px solid var(--line)',
              padding: 28,
              boxShadow: 'var(--shadow)',
              display: 'grid',
              gridTemplateColumns: 'auto 1fr',
              gap: 28,
              alignItems: 'center',
            }}
          >
            {/* STUDENT IMAGE / AVATAR */}
            <div style={{ position: 'relative' }}>
              {student.photo_url ? (
                <img
                  src={student.photo_url}
                  alt={student.full_name}
                  style={{
                    width: 130,
                    height: 130,
                    borderRadius: 20,
                    objectFit: 'cover',
                    border: '3px solid var(--surface-2)',
                    boxShadow: '0 8px 20px rgba(0,0,0,0.08)',
                  }}
                  onError={(e) => {
                    e.target.style.display = 'none';
                    e.target.nextSibling.style.display = 'flex';
                  }}
                />
              ) : null}

              {/* FALLBACK AVATAR */}
              <div
                style={{
                  display: student.photo_url ? 'none' : 'flex',
                  width: 130,
                  height: 130,
                  borderRadius: 20,
                  background: `hsl(${hue}, 80%, 90%)`,
                  color: `hsl(${hue}, 70%, 35%)`,
                  alignItems: 'center',
                  justifyContent: 'center',
                  fontWeight: 700,
                  fontSize: 42,
                  boxShadow: '0 8px 20px rgba(0,0,0,0.08)',
                }}
              >
                {student.initials || 'ST'}
              </div>

              {/* STATUS BADGE OVERLAY */}
              <span
                style={{
                  position: 'absolute',
                  bottom: -8,
                  right: -8,
                  padding: '3px 10px',
                  borderRadius: 12,
                  fontSize: 11,
                  fontWeight: 700,
                  textTransform: 'uppercase',
                  letterSpacing: '0.4px',
                  background:
                    student.status === 'pending_verification'
                      ? '#d97706'
                      : student.status === 'blacklisted'
                      ? '#1f2937'
                      : student.status === 'completed'
                      ? 'var(--ok)'
                      : student.status === 'pending' || student.status === 'on_hold'
                      ? 'var(--warn)'
                      : student.status === 'dropped'
                      ? 'var(--bad)'
                      : 'var(--accent)',
                  color: '#fff',
                  boxShadow: '0 2px 6px rgba(0,0,0,0.2)',
                }}
              >
                {student.status === 'pending_verification'
                  ? 'Pending Verification'
                  : student.status === 'blacklisted'
                  ? 'Closed'
                  : student.status === 'completed'
                  ? 'Completed'
                  : student.status === 'pending'
                  ? 'Pending'
                  : student.status === 'dropped'
                  ? 'Dropped'
                  : 'In Progress'}
              </span>
            </div>

            {/* STUDENT PRIMARY METADATA */}
            <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', flexWrap: 'wrap', gap: 12 }}>
                <div>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                    <h1 style={{ fontSize: 26, color: 'var(--ink)' }}>{student.full_name}</h1>
                  </div>
                  <div style={{ fontSize: 14, color: 'var(--muted)', marginTop: 4, display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                    <span>{student.course_name || 'General Course'}</span>
                    <span
                      style={{
                        display: 'inline-flex',
                        alignItems: 'center',
                        padding: '2px 9px',
                        borderRadius: 999,
                        fontSize: 11.5,
                        fontWeight: 700,
                        background: (student.course_type || 'offline') === 'online' ? '#e0f2fe' : '#f3f4f6',
                        color: (student.course_type || 'offline') === 'online' ? '#0369a1' : '#374151',
                        border: (student.course_type || 'offline') === 'online' ? '1px solid #bae6fd' : '1px solid #e5e7eb',
                      }}
                    >
                      {(student.course_type || 'offline') === 'online' ? 'Online' : 'Offline'}
                    </span>
                  </div>
                </div>

                {/* COURSE STATUS & PLACEMENT BADGES */}
                <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
                  {/* TRAINER COURSE STATUS SELECTOR (TRAINER EDITABLE, ADMIN VIEW-ONLY) */}
                  <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                    <span style={{ fontSize: 12, fontWeight: 600, color: 'var(--muted)' }}>Course Status:</span>
                    {isTrainer && student.status !== 'pending_verification' ? (
                      <select
                        value={student.status || 'active'}
                        disabled={updatingStatus}
                        onChange={(e) => handleCourseStatusChange(e.target.value)}
                        title="Trainer: Select course status"
                        style={{
                          padding: '6px 12px',
                          borderRadius: 14,
                          fontSize: 12,
                          fontWeight: 700,
                          textTransform: 'capitalize',
                          border: '1px solid var(--line)',
                          background:
                            student.status === 'blacklisted'
                              ? '#1f2937'
                              : student.status === 'completed'
                              ? '#dcfce7'
                              : student.status === 'pending' || student.status === 'on_hold'
                              ? '#fef9c3'
                              : student.status === 'dropped'
                              ? '#fee2e2'
                              : 'var(--accent-soft)',
                          color:
                            student.status === 'blacklisted'
                              ? '#ffffff'
                              : student.status === 'completed'
                              ? '#15803d'
                              : student.status === 'pending' || student.status === 'on_hold'
                              ? '#a16207'
                              : student.status === 'dropped'
                              ? '#b91c1c'
                              : 'var(--accent-2)',
                          cursor: 'pointer',
                          outline: 'none',
                        }}
                      >
                        <option value="active">● In Progress / Active</option>
                        <option value="completed">● Completed / Graduated</option>
                        <option value="pending">● Pending / On Hold</option>
                        <option value="dropped">● Dropped Out</option>
                        <option value="blacklisted">● Closed Course</option>
                      </select>
                    ) : (
                      <span
                        title={student.status === 'pending_verification' ? 'Awaiting Admin Verification' : 'Admin view-only: Status is managed by the Trainer'}
                        style={{
                          padding: '6px 12px',
                          borderRadius: 14,
                          fontSize: 12,
                          fontWeight: 700,
                          textTransform: 'capitalize',
                          background:
                            student.status === 'pending_verification'
                              ? '#fffbeb'
                              : student.status === 'completed'
                              ? '#dcfce7'
                              : student.status === 'pending' || student.status === 'on_hold'
                              ? '#fef9c3'
                              : student.status === 'dropped'
                              ? '#fee2e2'
                              : 'var(--accent-soft)',
                          color:
                            student.status === 'pending_verification'
                              ? '#b45309'
                              : student.status === 'completed'
                              ? '#15803d'
                              : student.status === 'pending' || student.status === 'on_hold'
                              ? '#a16207'
                              : student.status === 'dropped'
                              ? '#b91c1c'
                              : 'var(--accent-2)',
                          border: student.status === 'pending_verification' ? '1px solid #fcd34d' : '1px solid var(--line)',
                          display: 'inline-flex',
                          alignItems: 'center',
                          gap: 4,
                        }}
                      >
                        ● {student.status === 'pending_verification'
                          ? 'Pending Verification'
                          : student.status === 'blacklisted'
                          ? 'Closed Course'
                          : student.status === 'active'
                          ? 'In Progress'
                          : (student.status || 'In Progress')}
                        {student.status !== 'pending_verification' && (
                          <span style={{ fontSize: 10, color: 'var(--muted)', fontWeight: 500 }}>(Trainer Managed)</span>
                        )}
                      </span>
                    )}
                    {student.status === 'pending_verification' && (user?.is_staff || user?.is_superuser || (user?.role || '').toUpperCase() === 'ADMIN') && (
                      <>
                        <button
                          type="button"
                          onClick={() => handleVerifyStudent('approve')}
                          disabled={updatingStatus}
                          style={{
                            padding: '6px 14px',
                            borderRadius: 14,
                            fontSize: 12,
                            fontWeight: 700,
                            background: '#10b981',
                            color: '#fff',
                            border: 'none',
                            cursor: 'pointer',
                          }}
                        >
                          {updatingStatus ? 'Processing...' : 'Verify & Enroll'}
                        </button>
                        <button
                          type="button"
                          onClick={() => handleVerifyStudent('reject')}
                          disabled={updatingStatus}
                          style={{
                            padding: '6px 12px',
                            borderRadius: 14,
                            fontSize: 12,
                            fontWeight: 700,
                            background: '#fee2e2',
                            color: '#dc2626',
                            border: '1px solid #fecaca',
                            cursor: 'pointer',
                          }}
                        >
                          Reject
                        </button>
                      </>
                    )}
                    {student.status !== 'blacklisted' && student.status !== 'pending_verification' && (isTrainer || user?.is_staff || user?.is_superuser || (user?.role || '').toUpperCase() === 'ADMIN') && (
                      <button
                        type="button"
                        onClick={async () => {
                          const ok = await dialog.confirm({
                            title: 'Close Course',
                            message: `Close the active course for ${student.full_name || student.name}?`,
                            confirmText: 'Close Course',
                            danger: true,
                          });
                          if (ok) handleCourseStatusChange('blacklisted');
                        }}
                        disabled={updatingStatus}
                        style={{
                          padding: '5px 12px',
                          borderRadius: 14,
                          fontSize: 12,
                          fontWeight: 600,
                          background: '#1f2937',
                          color: '#fff',
                          border: 'none',
                          cursor: 'pointer',
                        }}
                      >
                        Close Course
                      </button>
                    )}
                    {(user?.is_staff || user?.is_superuser || (user?.role || '').toUpperCase() === 'ADMIN') && (
                      <button
                        type="button"
                        onClick={async () => {
                          const ok = await dialog.confirm({
                            title: 'Remove Student',
                            message: `Permanently remove ${student.full_name || student.name}? This cannot be undone.`,
                            confirmText: 'Remove',
                            danger: true,
                          });
                          if (!ok) return;
                          try {
                            await fetchWithAuth(`/api/students/${id}/`, { method: 'DELETE' });
                            navigate('/students');
                          } catch (err) {
                            dialog.alert({ title: 'Remove Failed', message: err.message || 'Failed to remove student', tone: 'error' });
                          }
                        }}
                        style={{
                          padding: '5px 12px',
                          borderRadius: 14,
                          fontSize: 12,
                          fontWeight: 600,
                          background: '#fee2e2',
                          color: '#dc2626',
                          border: '1px solid #fecaca',
                          cursor: 'pointer',
                        }}
                      >
                        Remove Student
                      </button>
                    )}
                  </div>

                  {/* PLACEMENT BADGE (Only shown after verification) */}
                  {student.status !== 'pending_verification' && (
                    <div
                      style={{
                        padding: '6px 14px',
                        borderRadius: 20,
                        fontSize: 12,
                        fontWeight: 600,
                        textTransform: 'capitalize',
                        background:
                          student.placement_status === 'placed'
                            ? 'var(--ok-bg)'
                            : student.placement_status === 'in_training'
                            ? 'var(--surface-2)'
                            : 'var(--warn-bg)',
                        color:
                          student.placement_status === 'placed'
                            ? 'var(--ok)'
                            : student.placement_status === 'in_training'
                            ? 'var(--ink)'
                            : 'var(--warn)',
                      }}
                    >
                      Placement: {student.placement_status ? student.placement_status.replace('_', ' ') : 'In Training'}
                    </div>
                  )}
                </div>
              </div>

              {/* CONTACT & SOCIAL STRIP */}
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: 16, marginTop: 4, fontSize: 13 }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 6, color: 'var(--ink)' }}>
                  <Mail size={14} style={{ color: 'var(--muted)' }} />
                  {student.email ? (
                    <a href={`mailto:${student.email}`} style={{ color: 'inherit', textDecoration: 'none' }}>
                      {student.email}
                    </a>
                  ) : (
                    <span style={{ color: 'var(--muted)' }}>No email registered</span>
                  )}
                </div>

                <div style={{ display: 'flex', alignItems: 'center', gap: 6, color: 'var(--ink)' }}>
                  <Phone size={14} style={{ color: 'var(--muted)' }} />
                  <span>{student.phone || 'No phone'}</span>
                </div>

                <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                  <span style={{ color: 'var(--muted)', display: 'inline-flex', alignItems: 'center', gap: 4 }}><UserCheck size={14} /> Trainer:</span>
                  <b style={{ color: 'var(--accent)' }}>{student.trainer_name || 'Unassigned'}</b>
                </div>

                <div
                  style={{
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: 6,
                    padding: '4px 10px',
                    borderRadius: 8,
                    background: student.joined_on ? 'var(--accent-soft)' : '#fffbeb',
                    border: student.joined_on ? '1px solid rgba(108, 71, 255, 0.22)' : '1px dashed #fcd34d',
                    color: student.joined_on ? 'var(--accent-2)' : '#b45309',
                    fontWeight: 700,
                    fontSize: 12.5,
                  }}
                >
                  <Calendar size={13} />
                  <span>Joined: {student.joined_on || 'Not set'}</span>
                </div>
              </div>

              {/* EXTERNAL LINKS */}
              <div style={{ display: 'flex', gap: 10, marginTop: 6 }}>
                {student.linkedin_url && (
                  <a
                    href={student.linkedin_url}
                    target="_blank"
                    rel="noreferrer"
                    style={{
                      padding: '4px 10px',
                      borderRadius: 6,
                      background: 'var(--surface-2)',
                      fontSize: 12,
                      fontWeight: 600,
                      color: 'var(--accent)',
                      textDecoration: 'none',
                    }}
                  >
                    <span style={{ display: 'inline-flex', alignItems: 'center', gap: 5 }}><Globe size={14} /> LinkedIn Profile</span>
                  </a>
                )}
                {(student.github_url || student.portfolio_url) && (
                  <a
                    href={student.github_url || student.portfolio_url}
                    target="_blank"
                    rel="noreferrer"
                    style={{
                      padding: '4px 10px',
                      borderRadius: 6,
                      background: 'var(--surface-2)',
                      fontSize: 12,
                      fontWeight: 600,
                      color: 'var(--accent)',
                      textDecoration: 'none',
                    }}
                  >
                    <span style={{ display: 'inline-flex', alignItems: 'center', gap: 5 }}><Code2 size={14} /> GitHub / Portfolio</span>
                  </a>
                )}
                {(student.resume_file || student.resume_url) && (
                  <a
                    href={student.resume_file || student.resume_url}
                    target="_blank"
                    rel="noreferrer"
                    style={{
                      padding: '4px 10px',
                      borderRadius: 6,
                      background: 'var(--surface-2)',
                      fontSize: 12,
                      fontWeight: 600,
                      color: 'var(--accent)',
                      textDecoration: 'none',
                    }}
                  >
                    <span style={{ display: 'inline-flex', alignItems: 'center', gap: 5 }}><FileText size={14} /> Resume</span>
                  </a>
                )}
              </div>
            </div>
          </div>
        )}

        {student.status === 'pending_verification' && (
          <div
            style={{
              background: '#fffbeb',
              border: '1px solid #fcd34d',
              color: '#92400e',
              padding: '12px 16px',
              borderRadius: 12,
              fontSize: 13.5,
              fontWeight: 500,
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              flexWrap: 'wrap',
              gap: 10,
            }}
          >
            <span>
              <b>Pending Admin Verification:</b> This student will be officially enrolled and eligible for attendance &amp; course tracking after Admin approval.
            </span>
          </div>
        )}

        {/* 4 HIGH-LEVEL KPI METRICS: ONLY DISPLAYED ON ATTENDANCE TAB FOR VERIFIED STUDENTS */}
        {activeTab === 'attendance' && student.status !== 'pending_verification' && (
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: 16 }}>
            {/* 1. ATTENDANCE RATE */}
            <div style={{ background: 'var(--surface)', padding: 20, borderRadius: 16, border: '1px solid var(--line)' }}>
              <span style={{ fontSize: 13, color: 'var(--muted)', fontWeight: 500 }}>Overall Attendance</span>
              {student.status === 'pending_verification' ? (
                <div style={{ display: 'flex', alignItems: 'baseline', gap: 8, marginTop: 6 }}>
                  <b style={{ fontSize: 22, color: '#b45309', fontFamily: 'var(--f-display)' }}>—</b>
                  <span style={{ fontSize: 12, color: 'var(--muted)' }}>Not enrolled yet</span>
                </div>
              ) : (
                <>
                  <div style={{ display: 'flex', alignItems: 'baseline', gap: 8, marginTop: 4 }}>
                    <b style={{ fontSize: 30, color: pct >= 80 ? 'var(--ok)' : pct >= 60 ? 'var(--warn)' : 'var(--bad)', fontFamily: 'var(--f-display)' }}>
                      {pct}%
                    </b>
                    <span style={{ fontSize: 12, color: 'var(--muted)' }}>
                      ({logPresent} / {allAtt.length || 0} sessions)
                    </span>
                  </div>
                  <div style={{ width: '100%', height: 6, background: 'var(--surface-2)', borderRadius: 3, marginTop: 8, overflow: 'hidden' }}>
                    <div style={{ width: `${Math.min(pct, 100)}%`, height: '100%', background: pct >= 80 ? 'var(--ok)' : 'var(--warn)' }} />
                  </div>
                </>
              )}
            </div>

            {/* 2. SYLLABUS PROGRESS */}
            <div style={{ background: 'var(--surface)', padding: 20, borderRadius: 16, border: '1px solid var(--line)' }}>
              <span style={{ fontSize: 13, color: 'var(--muted)', fontWeight: 500 }}>Curriculum Progress</span>
              <div style={{ display: 'flex', alignItems: 'baseline', gap: 8, marginTop: 4 }}>
                <b style={{ fontSize: 30, color: 'var(--accent)', fontFamily: 'var(--f-display)' }}>
                  {modules.length > 0 ? Math.round((modules.filter((m) => m.is_done).length / modules.length) * 100) : 0}%
                </b>
                <span style={{ fontSize: 12, color: 'var(--muted)' }}>modules completed</span>
              </div>
              <div style={{ width: '100%', height: 6, background: 'var(--surface-2)', borderRadius: 3, marginTop: 8, overflow: 'hidden' }}>
                <div style={{ width: `${modules.length > 0 ? Math.min(Math.round((modules.filter((m) => m.is_done).length / modules.length) * 100), 100) : 0}%`, height: '100%', background: 'var(--accent)' }} />
              </div>
            </div>

            {/* 3. TODAY'S ATTENDANCE STATUS */}
            <div style={{ background: 'var(--surface)', padding: 20, borderRadius: 16, border: '1px solid var(--line)' }}>
              <span style={{ fontSize: 13, color: 'var(--muted)', fontWeight: 500 }}>Today's Status</span>
              <div style={{ marginTop: 6 }}>
                <span
                  style={{
                    display: 'inline-block',
                    padding: '6px 14px',
                    borderRadius: 12,
                    fontSize: 14,
                    fontWeight: 700,
                    textTransform: 'capitalize',
                    background:
                      student.status === 'pending_verification'
                        ? '#fffbeb'
                        : today === 'present'
                        ? 'var(--ok-bg)'
                        : today === 'late'
                        ? 'var(--warn-bg)'
                        : today === 'absent'
                        ? 'var(--bad-bg)'
                        : 'var(--surface-2)',
                    color:
                      student.status === 'pending_verification'
                        ? '#b45309'
                        : today === 'present'
                        ? 'var(--ok)'
                        : today === 'late'
                        ? 'var(--warn)'
                        : today === 'absent'
                        ? 'var(--bad)'
                        : 'var(--muted)',
                    border: student.status === 'pending_verification' ? '1px solid #fcd34d' : 'none',
                  }}
                >
                  ● {student.status === 'pending_verification' ? 'Pending Verification' : today}
                </span>
              </div>
            </div>

            {/* 4. FEE & FINANCIAL (Hidden from Trainers) */}
            {!isTrainer && (
              <div style={{ background: 'var(--surface)', padding: 20, borderRadius: 16, border: '1px solid var(--line)' }}>
                <span style={{ fontSize: 13, color: 'var(--muted)', fontWeight: 500 }}>Fee Status</span>
                <div style={{ display: 'flex', alignItems: 'baseline', gap: 8, marginTop: 4 }}>
                  <b style={{ fontSize: 30, color: 'var(--ink)', fontFamily: 'var(--f-display)' }}>
                    ₹{Math.round(fee.paid_amount || fee.total_amount || 0).toLocaleString()}
                  </b>
                  <span style={{ fontSize: 12, color: 'var(--muted)' }}>
                    of ₹{Math.round(fee.total_amount || 0).toLocaleString()}
                  </span>
                </div>
                <span
                  style={{
                    display: 'inline-block',
                    marginTop: 6,
                    padding: '2px 8px',
                    borderRadius: 6,
                    fontSize: 11,
                    fontWeight: 600,
                    background: 'var(--ok-bg)',
                    color: 'var(--ok)',
                  }}
                >
                  {fee.status || 'Paid'}
                </span>
              </div>
            )}
          </div>
        )}





        {/* TAB CONTENT: 1. ATTENDANCE HISTORY & ROUND GRAPH */}
        {activeTab === 'attendance' && student.status !== 'pending_verification' && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 20 }}>
            {/* 4-COLOR INTERACTIVE ROUND GRAPH (DEFAULT 1 WEEK, 6 DAYS) */}
            <AttendanceDonutChart
              breakdown={
                timeframe === 'month'
                  ? (student.attendance?.month_breakdown || [])
                  : timeframe === 'all'
                  ? (student.attendance?.all_time_breakdown || [])
                  : (student.attendance?.breakdown || [])
              }
              totalSessions={
                timeframe === 'month'
                  ? (student.attendance?.month_total || 0)
                  : timeframe === 'all'
                  ? (student.attendance?.all_time_total || 0)
                  : (student.attendance?.total_sessions || 6)
              }
              timeframe={timeframe}
              onTimeframeChange={setTimeframe}
              weekDays={student.attendance?.week_days || []}
              studentName={student.full_name || student.name || ''}
            />

            {/* DETAILED ATTENDANCE LOG TABLE */}
            <div style={{ background: 'var(--surface)', borderRadius: 22, border: '1px solid var(--line)', boxShadow: 'var(--shadow)', overflow: 'hidden' }}>
              <div style={{ padding: '20px 24px', borderBottom: '1px solid var(--line)', display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 12 }}>
                <div>
                  <h2 style={{ fontSize: 16, fontWeight: 700, color: 'var(--ink)' }}>Chronological Attendance Log</h2>
                  <span style={{ fontSize: 13, color: 'var(--muted)' }}>
                    Total Sessions: {allAtt.length} · Present: {logPresent} · Late: {logLate} · Half Day: {logHalfDay} · Leave: {logLeave}
                  </span>
                </div>
                {(isTrainer || user?.is_staff) && (
                  <button
                    type="button"
                    onClick={handleOpenAddAttendance}
                    style={{
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: 6,
                      padding: '8px 16px',
                      borderRadius: 8,
                      background: 'var(--accent)',
                      color: '#fff',
                      border: 'none',
                      fontWeight: 600,
                      fontSize: 13,
                      cursor: 'pointer',
                      boxShadow: '0 2px 6px rgba(99,102,241,0.25)',
                    }}
                  >
                    + Record / Override Attendance
                  </button>
                )}
              </div>

              {allAtt.length === 0 ? (
                <div style={{ padding: 48, textAlign: 'center', color: 'var(--muted)' }}>
                  No attendance sessions recorded yet.
                </div>
              ) : (
                <div style={{ width: '100%', overflowX: 'auto' }}>
                <table style={{ width: '100%', minWidth: 640, tableLayout: 'fixed', borderCollapse: 'collapse', textAlign: 'left' }}>
                  <thead>
                    <tr style={{ background: 'var(--surface-2)', borderBottom: '1px solid var(--line)' }}>
                      <th style={{ padding: '12px 16px 12px 24px', fontWeight: 700, color: 'var(--muted)', fontSize: 12, letterSpacing: '0.04em', width: (isTrainer || user?.is_staff) ? '18%' : '22%', whiteSpace: 'nowrap', verticalAlign: 'middle' }}>SESSION DATE</th>
                      <th style={{ padding: '12px 16px', fontWeight: 700, color: 'var(--muted)', fontSize: 12, letterSpacing: '0.04em', width: (isTrainer || user?.is_staff) ? '18%' : '20%', textAlign: 'center', whiteSpace: 'nowrap', verticalAlign: 'middle' }}>STATUS</th>
                      <th style={{ padding: '12px 16px', fontWeight: 700, color: 'var(--muted)', fontSize: 12, letterSpacing: '0.04em', width: (isTrainer || user?.is_staff) ? '18%' : '22%', whiteSpace: 'nowrap', verticalAlign: 'middle' }}>MARKED BY</th>
                      <th style={{ padding: (isTrainer || user?.is_staff) ? '12px 16px' : '12px 24px 12px 16px', fontWeight: 700, color: 'var(--muted)', fontSize: 12, letterSpacing: '0.04em', width: (isTrainer || user?.is_staff) ? '32%' : '36%', verticalAlign: 'middle' }}>SESSION TOPIC / NOTE</th>
                      {(isTrainer || user?.is_staff) && (
                        <th style={{ padding: '12px 24px 12px 16px', fontWeight: 700, color: 'var(--muted)', fontSize: 12, letterSpacing: '0.04em', width: '14%', textAlign: 'right', whiteSpace: 'nowrap', verticalAlign: 'middle' }}>
                          ACTIONS
                        </th>
                      )}
                    </tr>
                  </thead>
                  <tbody>
                    {allAtt.map((item) => (
                      <tr key={item.id} style={{ borderBottom: '1px solid var(--line)' }}>
                        <td style={{ padding: '14px 16px 14px 24px', fontWeight: 600, color: 'var(--ink)', whiteSpace: 'nowrap', verticalAlign: 'middle' }}>{item.date}</td>
                        <td style={{ padding: '14px 16px', textAlign: 'center', verticalAlign: 'middle', whiteSpace: 'nowrap' }}>
                          {(isTrainer || user?.is_staff) ? (
                            <select
                              value={item.status || 'present'}
                              onChange={(e) => handleQuickChangeAttendanceStatus(item.id, e.target.value)}
                              title="Click to quickly change attendance status"
                              style={{
                                height: 28,
                                minWidth: 112,
                                padding: '0 10px',
                                borderRadius: 999,
                                fontSize: 12,
                                fontWeight: 700,
                                textTransform: 'capitalize',
                                cursor: 'pointer',
                                border: '1px solid var(--line)',
                                outline: 'none',
                                background:
                                  item.status === 'present'
                                    ? '#dcfce7'
                                    : item.status === 'late'
                                    ? '#fffbeb'
                                    : item.status === 'halfday'
                                    ? '#fff7ed'
                                    : '#fee2e2',
                                color:
                                  item.status === 'present'
                                    ? '#15803d'
                                    : item.status === 'late'
                                    ? '#b45309'
                                    : item.status === 'halfday'
                                    ? '#c2410c'
                                    : '#b91c1c',
                              }}
                            >
                              <option value="present">● Present</option>
                              <option value="late">● Late</option>
                              <option value="halfday">● Half Day</option>
                              <option value="leave">● Leave / Absent</option>
                            </select>
                          ) : (
                            <span
                              style={{
                                display: 'inline-flex',
                                alignItems: 'center',
                                justifyContent: 'center',
                                gap: 6,
                                minWidth: 104,
                                height: 28,
                                padding: '0 12px',
                                borderRadius: 999,
                                fontSize: 12,
                                fontWeight: 700,
                                textTransform: 'capitalize',
                                whiteSpace: 'nowrap',
                                background:
                                  item.status === 'present'
                                    ? '#dcfce7'
                                    : item.status === 'late'
                                    ? '#fef9c3'
                                    : item.status === 'halfday'
                                    ? '#fef3c7'
                                    : '#fee2e2',
                                color:
                                  item.status === 'present'
                                    ? '#15803d'
                                    : item.status === 'late'
                                    ? '#a16207'
                                    : item.status === 'halfday'
                                    ? '#9a3412'
                                    : '#dc2626',
                              }}
                            >
                              <span
                                aria-hidden="true"
                                style={{
                                  width: 6,
                                  height: 6,
                                  borderRadius: '50%',
                                  background: 'currentColor',
                                  flexShrink: 0,
                                }}
                              />
                              {item.status === 'halfday' ? 'Half Day' : item.status}
                            </span>
                          )}
                        </td>
                        <td style={{ padding: '14px 16px', color: 'var(--muted)', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis', verticalAlign: 'middle' }}>{item.marked_by || '—'}</td>
                        <td style={{ padding: (isTrainer || user?.is_staff) ? '14px 16px' : '14px 24px 14px 16px', color: 'var(--ink)', verticalAlign: 'middle', overflowWrap: 'anywhere' }}>{item.note || 'Regular class session'}</td>
                        {(isTrainer || user?.is_staff) && (
                          <td style={{ padding: '14px 24px 14px 16px', textAlign: 'right', verticalAlign: 'middle', whiteSpace: 'nowrap' }}>
                            <div style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
                              <button
                                type="button"
                                onClick={() => handleOpenEditAttendance(item)}
                                title="Edit session date, status & topic note"
                                style={{
                                  background: 'var(--surface-2)',
                                  border: '1px solid var(--line)',
                                  borderRadius: 6,
                                  padding: '4px 8px',
                                  fontSize: 12,
                                  cursor: 'pointer',
                                  color: 'var(--ink)',
                                  fontWeight: 600,
                                }}
                              >
                                Edit
                              </button>
                              <button
                                type="button"
                                onClick={() => handleDeleteAttendance(item.id, item.date)}
                                title="Delete attendance session"
                                style={{
                                  background: 'transparent',
                                  border: '1px solid var(--line)',
                                  borderRadius: 6,
                                  padding: '4px 8px',
                                  fontSize: 12,
                                  cursor: 'pointer',
                                  color: 'var(--bad)',
                                }}
                              >
                                <Trash2 size={14} />
                              </button>
                            </div>
                          </td>
                        )}
                      </tr>
                    ))}
                  </tbody>
                </table>
                </div>
              )}
            </div>
          </div>
        )}

        {/* TAB CONTENT: 2. SYLLABUS & DRAG-AND-DROP MODULE CREATION */}
        {activeTab === 'syllabus' && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 24 }}>
            {/* TRAINER SYLLABUS CONTROLS STRIP */}
            <div
              style={{
                background: 'var(--surface)',
                padding: '20px 24px',
                borderRadius: 16,
                border: '1px solid var(--line)',
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center',
                flexWrap: 'wrap',
                gap: 16,
              }}
            >
              <div>
                <span style={{ fontSize: 12, fontWeight: 700, color: 'var(--muted)', textTransform: 'uppercase', letterSpacing: '0.5px' }}>
                  TRAINER SYLLABUS PLANNER
                </span>
                <h3 style={{ fontSize: 18, color: 'var(--ink)', margin: '4px 0 2px' }}>
                  Assigned Track: <b>{student.course_duration || `${student.duration_months || 6} Months`}</b>
                </h3>
                <p style={{ fontSize: 13, color: 'var(--muted)', margin: 0 }}>
                  Select a standard or custom-month curriculum, drag & drop modules to reorganize, or add custom syllabus parts.
                </p>
              </div>

              <div style={{ display: 'flex', alignItems: 'center', gap: 12, flexWrap: 'wrap' }}>
                {/* COURSE STATUS SELECTOR (TRAINER EDITABLE, ADMIN VIEW-ONLY) */}
                <div
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    gap: 8,
                    background: 'var(--surface-2)',
                    padding: '6px 12px',
                    borderRadius: 10,
                    border: '1px solid var(--line)',
                  }}
                >
                  <span style={{ fontSize: 12, fontWeight: 700, color: 'var(--ink)' }}>Course Status:</span>
                  {isTrainer ? (
                    <select
                      value={student.status || 'active'}
                      disabled={updatingStatus}
                      onChange={(e) => handleCourseStatusChange(e.target.value)}
                      title="Trainer: Update student course progress status"
                      style={{
                        padding: '6px 12px',
                        borderRadius: 8,
                        fontSize: 12,
                        fontWeight: 700,
                        textTransform: 'capitalize',
                        border: '1px solid var(--line)',
                        background:
                          student.status === 'completed'
                            ? '#dcfce7'
                            : student.status === 'pending' || student.status === 'on_hold'
                            ? '#fef9c3'
                            : student.status === 'dropped'
                            ? '#fee2e2'
                            : '#ede9fe',
                        color:
                          student.status === 'completed'
                            ? '#15803d'
                            : student.status === 'pending' || student.status === 'on_hold'
                            ? '#a16207'
                            : student.status === 'dropped'
                            ? '#b91c1c'
                            : '#6d28d9',
                        cursor: 'pointer',
                        outline: 'none',
                      }}
                    >
                      <option value="active">● In Progress / Active</option>
                      <option value="completed">● Completed / Graduated</option>
                      <option value="pending">● Pending / On Hold</option>
                      <option value="dropped">● Dropped Out</option>
                    </select>
                  ) : (
                    <span
                      style={{
                        padding: '4px 10px',
                        borderRadius: 8,
                        fontSize: 12,
                        fontWeight: 700,
                        textTransform: 'capitalize',
                        background:
                          student.status === 'completed'
                            ? '#dcfce7'
                            : student.status === 'pending' || student.status === 'on_hold'
                            ? '#fef9c3'
                            : student.status === 'dropped'
                            ? '#fee2e2'
                            : '#ede9fe',
                        color:
                          student.status === 'completed'
                            ? '#15803d'
                            : student.status === 'pending' || student.status === 'on_hold'
                            ? '#a16207'
                            : student.status === 'dropped'
                            ? '#b91c1c'
                            : '#6d28d9',
                        display: 'inline-flex',
                        alignItems: 'center',
                        gap: 4,
                      }}
                    >
                      ● {student.status === 'active' ? 'In Progress' : student.status || 'In Progress'}
                      <span style={{ fontSize: 10, color: 'var(--muted)', fontWeight: 500 }}>(Trainer Managed)</span>
                    </span>
                  )}
                </div>

                {/* TRAINER SYLLABUS CONTROLS (TRAINER ONLY) */}
                {isTrainer ? (
                  <>
                    {/* Dynamic Track Duration Toggle (includes custom months) */}
                    <div style={{ display: 'flex', background: 'var(--surface-2)', padding: 4, borderRadius: 10, border: '1px solid var(--line)', flexWrap: 'wrap', gap: 2 }}>
                      {availableDurations.map((m) => {
                        const isActive = (student.duration_months || 6) === m;
                        return (
                          <button
                            key={m}
                            type="button"
                            onClick={() => handleAssignDuration(m)}
                            disabled={assigningDuration}
                            style={{
                              padding: '8px 14px',
                              borderRadius: 8,
                              border: 'none',
                              cursor: 'pointer',
                              fontWeight: 600,
                              fontSize: 13,
                              background: isActive ? 'var(--accent)' : 'transparent',
                              color: isActive ? '#fff' : 'var(--muted)',
                              transition: 'all 0.2s',
                            }}
                          >
                            {m} {m === 1 ? 'Month' : 'Months'}
                          </button>
                        );
                      })}
                      <button
                        type="button"
                        disabled={assigningDuration}
                        onClick={async () => {
                          const raw = await dialog.prompt({
                            title: 'Assign Custom Month Track',
                            message: 'Enter custom duration in months (1–36) that already has syllabus modules:',
                            placeholder: 'e.g. 4',
                            confirmText: 'Assign Track',
                          });
                          if (!raw) return;
                          const m = parseInt(raw, 10);
                          if (Number.isNaN(m) || m < 1 || m > 36) {
                            dialog.alert({
                              title: 'Invalid Duration',
                              message: 'Please enter a whole number between 1 and 36.',
                              tone: 'error',
                            });
                            return;
                          }
                          handleAssignDuration(m);
                        }}
                        style={{
                          padding: '8px 12px',
                          borderRadius: 8,
                          border: '1px dashed var(--line)',
                          cursor: 'pointer',
                          fontWeight: 600,
                          fontSize: 12.5,
                          background: 'transparent',
                          color: 'var(--accent)',
                        }}
                      >
                        + Custom
                      </button>
                    </div>

                    <button
                      type="button"
                      onClick={() => {
                        setEditingModule(null);
                        setNewModuleData({ title: '', weeks: 4, notes: '', topicsText: '' });
                        setShowAddModuleModal(true);
                      }}
                      style={{
                        padding: '9px 18px',
                        borderRadius: 10,
                        background: 'var(--accent)',
                        color: '#fff',
                        border: 'none',
                        fontWeight: 600,
                        fontSize: 13,
                        cursor: 'pointer',
                        display: 'flex',
                        alignItems: 'center',
                        gap: 6,
                        boxShadow: '0 2px 8px rgba(124, 77, 214, 0.25)',
                      }}
                    >
                      <span style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}><Plus size={13} /> Create Custom Module</span>
                    </button>
                  </>
                ) : (
                  <span
                    style={{
                      padding: '8px 14px',
                      borderRadius: 10,
                      background: 'var(--surface-2)',
                      fontSize: 12,
                      fontWeight: 600,
                      color: 'var(--muted)',
                      border: '1px solid var(--line)',
                    }}
                  >
                    <span style={{ display: 'inline-flex', alignItems: 'center', gap: 5 }}><ShieldCheck size={13} /> Admin View:</span> Trainer manages syllabus planning & completion
                  </span>
                )}
              </div>
            </div>

            {/* TWO-COLUMN WORKSPACE: LEFT (STUDENT'S ACTIVE TIMELINE) & RIGHT (AVAILABLE SYLLABUS PARTS TO DRAG/ADD) */}
            <div style={{ display: 'grid', gridTemplateColumns: 'minmax(0, 1.8fr) minmax(300px, 1.2fr)', gap: 20, alignItems: 'start' }}>
              {/* LEFT: STUDENT'S DRAGGABLE MODULE TIMELINE */}
              <div style={{ background: 'var(--surface)', padding: 24, borderRadius: 16, border: '1px solid var(--line)' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 16 }}>
                  <div>
                    <h3 style={{ fontSize: 16, color: 'var(--ink)' }}>Student Active Syllabus Plan ({modules.length} Modules)</h3>
                    <span style={{ fontSize: 12, color: 'var(--muted)' }}>
                      Drag ⠿ handle to re-order syllabus parts for this student. Click checkboxes to mark completion.
                    </span>
                  </div>
                  <span
                    style={{
                      padding: '4px 10px',
                      borderRadius: 12,
                      fontSize: 12,
                      fontWeight: 600,
                      background: 'var(--accent-soft)',
                      color: 'var(--accent-2)',
                    }}
                  >
                    Total Weeks: {modules.reduce((sum, m) => sum + (Number(m.weeks) || 0), 0)} Weeks
                  </span>
                </div>

                {modulesLoading ? (
                  <div style={{ padding: 40, textAlign: 'center', color: 'var(--muted)' }}>Loading student modules...</div>
                ) : modules.length === 0 ? (
                  <div style={{ padding: 48, textAlign: 'center', background: 'var(--surface-2)', borderRadius: 12, border: '1px dashed var(--line)' }}>
                    <div style={{ display: 'flex', justifyContent: 'center', marginBottom: 8 }}><ClipboardList size={32} style={{ color: 'var(--muted)' }} /></div>
                    <b style={{ color: 'var(--ink)', fontSize: 15, display: 'block', marginBottom: 6 }}>
                      No syllabus modules assigned to {student.full_name} yet
                    </b>
                    <p style={{ fontSize: 13, color: 'var(--muted)', maxWidth: 400, margin: '0 auto 16px' }}>
                      Click <b>Default 6 Month</b> or <b>Default 3 Month</b> above to populate the standard course syllabus, or click <b>+ Add to Student</b> from the right panel.
                    </p>
                    <div style={{ display: 'flex', justifyContent: 'center', gap: 10, flexWrap: 'wrap' }}>
                      {availableDurations.map((m, i) => (
                        <button
                          key={m}
                          onClick={() => handleAssignDuration(m)}
                          style={
                            i === 0
                              ? { padding: '8px 16px', borderRadius: 8, background: 'var(--accent)', color: '#fff', border: 'none', fontWeight: 600, fontSize: 13, cursor: 'pointer' }
                              : { padding: '8px 16px', borderRadius: 8, background: 'var(--surface)', color: 'var(--ink)', border: '1px solid var(--line)', fontWeight: 600, fontSize: 13, cursor: 'pointer' }
                          }
                        >
                          Apply {m}-{m === 1 ? 'Month' : 'Month'} Syllabus
                        </button>
                      ))}
                    </div>
                  </div>
                ) : (
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
                    {modules.map((m, idx) => {
                      const isDraggingThis = draggedIdx === idx;
                      return (
                        <div
                          key={m.id}
                          draggable={isTrainer}
                          onDragStart={(e) => isTrainer && handleDragStart(e, idx)}
                          onDragOver={handleDragOver}
                          onDrop={(e) => isTrainer && handleDrop(e, idx)}
                          style={{
                            background: m.is_done ? '#f8fafc' : '#ffffff',
                            border: isDraggingThis ? '2px dashed var(--accent)' : '1px solid var(--line)',
                            borderLeft: `5px solid ${m.is_done ? '#16a34a' : 'var(--accent)'}`,
                            borderRadius: 14,
                            padding: '18px 20px',
                            display: 'flex',
                            alignItems: 'flex-start',
                            gap: 14,
                            cursor: isTrainer ? 'grab' : 'default',
                            transition: 'all 0.2s cubic-bezier(0.4, 0, 0.2, 1)',
                            opacity: isDraggingThis ? 0.5 : 1,
                            boxShadow: '0 2px 8px rgba(0,0,0,0.03)',
                          }}
                        >
                          {/* DRAG HANDLE */}
                          {isTrainer && (
                            <div
                              title="Drag to reorder module"
                              style={{
                                color: 'var(--muted)',
                                fontSize: 20,
                                cursor: 'grab',
                                userSelect: 'none',
                                paddingTop: 2,
                              }}
                            >
                              ⠿
                            </div>
                          )}

                          {/* MAIN CONTENT */}
                          <div style={{ flex: 1, minWidth: 0 }}>
                            <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                              <span
                                style={{
                                  fontSize: 11,
                                  fontWeight: 700,
                                  padding: '2px 8px',
                                  borderRadius: 6,
                                  background: 'var(--surface-2)',
                                  color: 'var(--muted)',
                                }}
                              >
                                Step {idx + 1}
                              </span>
                              <b
                                style={{
                                  fontSize: 15,
                                  color: m.is_done ? 'var(--muted)' : 'var(--ink)',
                                  textDecoration: m.is_done ? 'line-through' : 'none',
                                }}
                              >
                                {m.title}
                              </b>
                              <span
                                style={{
                                  fontSize: 12,
                                  fontWeight: 600,
                                  color: 'var(--accent)',
                                  background: 'var(--accent-soft)',
                                  padding: '2px 8px',
                                  borderRadius: 10,
                                }}
                              >
                                ⏱ {m.weeks} {m.weeks === 1 ? 'Week' : 'Weeks'}
                              </span>
                              <span
                                style={{
                                  fontSize: 11,
                                  fontWeight: 700,
                                  padding: '2px 8px',
                                  borderRadius: 6,
                                  background: m.is_done ? '#dcfce7' : '#fef9c3',
                                  color: m.is_done ? '#15803d' : '#a16207',
                                }}
                              >
                                {m.is_done ? 'Covered' : 'In Progress'}
                              </span>
                            </div>

                            {/* INDIVIDUAL BUTTONS FOR EVERY PART / TOPIC */}
                            <div style={{ marginTop: 12 }}>
                              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 6 }}>
                                <span style={{ fontSize: 11, fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.05em', color: 'var(--muted)' }}>
                                  Syllabus Parts {m.topics && m.topics.length > 0 ? `(${m.topics.filter((t) => t.is_completed).length}/${m.topics.length} Done)` : ''}:
                                </span>
                                {isTrainer && (
                                  <button
                                    type="button"
                                    onClick={() => handleAddTopic(m.id)}
                                    title="Add a new syllabus part to this module"
                                    style={{
                                      background: 'none',
                                      border: 'none',
                                      color: 'var(--accent)',
                                      fontSize: 12,
                                      fontWeight: 600,
                                      cursor: 'pointer',
                                      padding: '2px 6px',
                                    }}
                                  >
                                    + Add Part
                                  </button>
                                )}
                              </div>

                              {m.topics && m.topics.length > 0 ? (
                                <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
                                  {m.topics.map((t) => (
                                    <div
                                      key={t.id}
                                      style={{
                                        display: 'inline-flex',
                                        alignItems: 'center',
                                        borderRadius: 8,
                                        border: t.is_completed ? '1px solid #86efac' : '1px solid var(--line)',
                                        background: t.is_completed ? '#ecfdf5' : 'var(--surface-2)',
                                        boxShadow: '0 1px 3px rgba(0,0,0,0.03)',
                                        overflow: 'hidden',
                                        transition: 'background 0.16s ease, border-color 0.16s ease, box-shadow 0.16s ease',
                                      }}
                                    >
                                      {isTrainer && student.status !== 'pending_verification' ? (
                                        <button
                                          type="button"
                                          onClick={() => handleToggleTopic(m.id, t.id)}
                                          title={`Click to mark "${t.title}" ${t.is_completed ? 'in-progress' : 'completed'}`}
                                          style={{
                                            display: 'inline-flex',
                                            alignItems: 'center',
                                            gap: 6,
                                            padding: '5px 10px',
                                            border: 'none',
                                            background: 'transparent',
                                            cursor: 'pointer',
                                            color: t.is_completed ? '#166534' : 'var(--ink)',
                                            fontSize: 12,
                                            fontWeight: 600,
                                          }}
                                        >
                                          <span style={{ fontSize: 13, fontWeight: 800, color: t.is_completed ? '#16a34a' : 'var(--muted)' }}>
                                            {t.is_completed ? '✓' : '○'}
                                          </span>
                                          <span style={{ textDecoration: t.is_completed ? 'line-through' : 'none' }}>
                                            {t.title}
                                          </span>
                                          <span
                                            style={{
                                              fontSize: 9,
                                              padding: '1px 5px',
                                              borderRadius: 4,
                                              fontWeight: 700,
                                              background: t.is_completed ? '#bbf7d0' : 'rgba(0,0,0,0.05)',
                                              color: t.is_completed ? '#15803d' : 'var(--muted)',
                                            }}
                                          >
                                            {t.is_completed ? 'DONE' : 'PENDING'}
                                          </span>
                                        </button>
                                      ) : (
                                        <div
                                          style={{
                                            display: 'inline-flex',
                                            alignItems: 'center',
                                            gap: 6,
                                            padding: '5px 10px',
                                            color: t.is_completed ? '#166534' : 'var(--ink)',
                                            fontSize: 12,
                                            fontWeight: 600,
                                          }}
                                        >
                                          <span style={{ fontSize: 13, fontWeight: 800, color: t.is_completed ? '#16a34a' : 'var(--muted)' }}>
                                            {t.is_completed ? '✓' : '○'}
                                          </span>
                                          <span style={{ textDecoration: t.is_completed ? 'line-through' : 'none' }}>
                                            {t.title}
                                          </span>
                                          <span
                                            style={{
                                              fontSize: 9,
                                              padding: '1px 5px',
                                              borderRadius: 4,
                                              fontWeight: 700,
                                              background: t.is_completed ? '#bbf7d0' : 'rgba(0,0,0,0.05)',
                                              color: t.is_completed ? '#15803d' : 'var(--muted)',
                                            }}
                                          >
                                            {t.is_completed ? 'DONE' : 'PENDING'}
                                          </span>
                                        </div>
                                      )}
                                      {isTrainer && (
                                        <button
                                          type="button"
                                          onClick={(e) => handleDeleteTopic(e, m.id, t.id, t.title)}
                                          title={`Remove "${t.title}" part`}
                                          style={{
                                            border: 'none',
                                            borderLeft: '1px solid var(--line)',
                                            background: 'transparent',
                                            color: 'var(--muted)',
                                            fontSize: 12,
                                            padding: '5px 8px',
                                            cursor: 'pointer',
                                          }}
                                        >
                                          ×
                                        </button>
                                      )}
                                    </div>
                                  ))}
                                </div>
                              ) : (
                                <div style={{ fontSize: 12, color: 'var(--muted)', fontStyle: 'italic' }}>
                                  No sub-parts configured. {isTrainer ? 'Click "+ Add Part" above to add specific topics.' : ''}
                                </div>
                              )}

                              {m.notes && (
                                <div style={{ fontSize: 12, color: 'var(--muted)', marginTop: 8, fontStyle: 'italic' }}>
                                  Note: {m.notes}
                                </div>
                              )}
                            </div>
                          </div>

                          {/* ACTION BUTTONS (INDIVIDUAL MODULE ACTIONS - TRAINERS ONLY) */}
                          {isTrainer && (
                            <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'flex-end', gap: 8, minWidth: 145 }}>
                              {/* DEDICATED INDIVIDUAL BUTTON FOR THE MODULE */}
                              <button
                                type="button"
                                onClick={() => handleToggleModuleDone(m)}
                                title={
                                  m.is_done
                                    ? 'Click to mark module as In Progress'
                                    : 'Click to mark module as Completed'
                                }
                                style={{
                                  display: 'inline-flex',
                                  alignItems: 'center',
                                  justifyContent: 'center',
                                  gap: 6,
                                  width: '100%',
                                  padding: '8px 14px',
                                  borderRadius: 8,
                                  fontSize: 12,
                                  fontWeight: 700,
                                  cursor: 'pointer',
                                  border: m.is_done ? '1px solid #86efac' : '1px solid var(--accent)',
                                  background: m.is_done ? '#ecfdf5' : 'var(--accent)',
                                  color: m.is_done ? '#15803d' : '#ffffff',
                                  boxShadow: m.is_done ? 'none' : '0 2px 5px rgba(99,102,241,0.25)',
                                  transition: 'all 0.15s ease',
                                }}
                              >
                                <span>{m.is_done ? 'Module Done' : 'Mark Module Done'}</span>
                              </button>

                              {/* SUB-ACTION BUTTONS */}
                              <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                                <button
                                  type="button"
                                  onClick={() => handleAddTopic(m.id)}
                                  title="Add part to this module"
                                  style={{
                                    background: 'var(--surface-2)',
                                    border: '1px solid var(--line)',
                                    borderRadius: 6,
                                    padding: '4px 8px',
                                    fontSize: 11,
                                    fontWeight: 600,
                                    cursor: 'pointer',
                                    color: 'var(--ink)',
                                  }}
                                >
                                  + Part
                                </button>
                                <button
                                  type="button"
                                  onClick={() => {
                                    setEditingModule(m);
                                    setNewModuleData({
                                      title: m.title,
                                      weeks: m.weeks,
                                      notes: m.notes || '',
                                      topicsText: (m.topics || []).map((t) => t.title).join(', '),
                                    });
                                    setShowAddModuleModal(true);
                                  }}
                                  title="Edit module"
                                  style={{
                                    background: 'transparent',
                                    border: '1px solid var(--line)',
                                    borderRadius: 6,
                                    padding: '4px 8px',
                                    fontSize: 12,
                                    cursor: 'pointer',
                                    color: 'var(--muted)',
                                  }}
                                >
                                  Edit
                                </button>
                                <button
                                  type="button"
                                  onClick={() => handleDeleteModule(m.id)}
                                  title="Delete module"
                                  style={{
                                    background: 'transparent',
                                    border: '1px solid var(--line)',
                                    borderRadius: 6,
                                    padding: '4px 8px',
                                    fontSize: 12,
                                    cursor: 'pointer',
                                    color: 'var(--bad)',
                                  }}
                                >
                                  <Trash2 size={14} />
                                </button>
                              </div>
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>

              {/* RIGHT: SYLLABUS PARTS LIBRARY (DRAG / ADD TO STUDENT) */}
              <div style={{ background: 'var(--surface)', padding: 24, borderRadius: 16, border: '1px solid var(--line)' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 14 }}>
                  <div>
                    <h3 style={{ fontSize: 16, color: 'var(--ink)' }}>Course Syllabus Bank</h3>
                    <span style={{ fontSize: 12, color: 'var(--muted)' }}>
                      Available modules from {student.course_name || 'Curriculum'}
                    </span>
                  </div>
                  <span style={{ fontSize: 12, fontWeight: 600, color: 'var(--accent)' }}>
                    {availableSyllabus.length} Modules
                  </span>
                </div>

                <p style={{ fontSize: 13, color: 'var(--muted)', marginBottom: 16, lineHeight: 1.4 }}>
                  Trainer can instantly append any module or drag parts into this student's 6-month or 3-month schedule.
                </p>

                {availableSyllabus.length === 0 ? (
                  <div style={{ padding: 24, textAlign: 'center', color: 'var(--muted)', fontSize: 13, background: 'var(--surface-2)', borderRadius: 10 }}>
                    No syllabus parts defined in the master curriculum for this course.
                  </div>
                ) : (
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 10, maxHeight: 600, overflowY: 'auto' }}>
                    {availableSyllabus.map((tm) => {
                      const alreadyAdded = modules.some((m) => m.title.toLowerCase() === tm.title.toLowerCase());
                      return (
                        <div
                          key={tm.id}
                          style={{
                            background: 'var(--surface-2)',
                            borderRadius: 10,
                            padding: '12px 14px',
                            border: '1px solid var(--line)',
                            display: 'flex',
                            flexDirection: 'column',
                            gap: 6,
                          }}
                        >
                          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                            <b style={{ fontSize: 14, color: 'var(--ink)' }}>{tm.title}</b>
                            <span style={{ fontSize: 11, background: 'var(--accent-soft)', color: 'var(--accent-2)', padding: '2px 6px', borderRadius: 6, fontWeight: 600 }}>
                              {tm.weeks || 4} Weeks
                            </span>
                          </div>

                          {tm.topics && tm.topics.length > 0 && (
                            <div style={{ fontSize: 12, color: 'var(--muted)' }}>
                              {(tm.topics || []).slice(0, 3).map((t) => t.title || t).join(' · ')}
                            </div>
                          )}

                          <div style={{ display: 'flex', justifyContent: 'flex-end', marginTop: 4 }}>
                            {isTrainer && student.status !== 'pending_verification' ? (
                              <button
                                type="button"
                                onClick={() => handleDropLibraryModule(tm)}
                                style={{
                                  background: alreadyAdded ? '#fff' : 'var(--accent)',
                                  color: alreadyAdded ? 'var(--accent)' : '#fff',
                                  border: alreadyAdded ? '1px solid var(--accent)' : 'none',
                                  borderRadius: 6,
                                  padding: '4px 10px',
                                  fontSize: 12,
                                  fontWeight: 600,
                                  cursor: 'pointer',
                                }}
                              >
                                {alreadyAdded ? 'Add Duplicate/Part' : 'Add to Student'}
                              </button>
                            ) : (
                              <span style={{ fontSize: 11, color: 'var(--muted)', fontStyle: 'italic' }}>
                                {alreadyAdded ? 'Assigned to student' : 'Standard course module'}
                              </span>
                            )}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            </div>
          </div>
        )}

        {/* TAB CONTENT: 3. ACADEMIC & BATCH DETAILS */}

        {activeTab === 'academic' && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 20 }}>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 340px), 1fr))', gap: 20 }}>
              {/* ENROLLMENT SPECIFICATION */}
              <div style={{ background: 'var(--surface)', padding: 24, borderRadius: 16, border: '1px solid var(--line)' }}>
                <h2 style={{ fontSize: 16, marginBottom: 16, color: 'var(--ink)' }}>Curriculum & Program</h2>
                <div style={{ display: 'flex', flexDirection: 'column', gap: 12, fontSize: 13 }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', paddingBottom: 8, borderBottom: '1px solid var(--line)' }}>
                    <span style={{ color: 'var(--muted)' }}>Enrolled Program:</span>
                    <b>{student.course_name || 'General Program'}</b>
                  </div>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', paddingBottom: 8, borderBottom: '1px solid var(--line)' }}>
                    <span style={{ color: 'var(--muted)' }}>Course Type:</span>
                    <span
                      style={{
                        display: 'inline-flex',
                        alignItems: 'center',
                        padding: '2px 10px',
                        borderRadius: 999,
                        fontSize: 12,
                        fontWeight: 700,
                        background: (student.course_type || 'offline') === 'online' ? '#e0f2fe' : '#f3f4f6',
                        color: (student.course_type || 'offline') === 'online' ? '#0369a1' : '#374151',
                        border: (student.course_type || 'offline') === 'online' ? '1px solid #bae6fd' : '1px solid #e5e7eb',
                      }}
                    >
                      {(student.course_type || 'offline') === 'online' ? 'Online' : 'Offline'}
                    </span>
                  </div>
                  <div style={{ display: 'flex', justifyContent: 'space-between', paddingBottom: 8, borderBottom: '1px solid var(--line)' }}>
                    <span style={{ color: 'var(--muted)' }}>Course Duration:</span>
                    <b>{student.course_duration || '6 Months'}</b>
                  </div>
                  <div style={{ display: 'flex', justifyContent: 'space-between', paddingBottom: 8, borderBottom: '1px solid var(--line)' }}>
                    <span style={{ color: 'var(--muted)' }}>Assigned Trainer:</span>
                    <b style={{ color: 'var(--accent)' }}>{student.trainer_name || 'Unassigned'}</b>
                  </div>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                    <span style={{ color: 'var(--muted)' }}>Joining Date:</span>
                    <span
                      style={{
                        display: 'inline-flex',
                        alignItems: 'center',
                        gap: 5,
                        padding: '3px 10px',
                        borderRadius: 8,
                        background: student.joined_on ? 'var(--accent-soft)' : '#fffbeb',
                        color: student.joined_on ? 'var(--accent-2)' : '#b45309',
                        border: student.joined_on ? '1px solid rgba(108, 71, 255, 0.2)' : '1px dashed #fcd34d',
                        fontWeight: 700,
                        fontSize: 12.5,
                      }}
                    >
                      <Calendar size={12} /> {student.joined_on || 'Not set'}
                    </span>
                  </div>
                </div>
              </div>

              {/* SYLLABUS COMPLETION */}
              <div style={{ background: 'var(--surface)', padding: 24, borderRadius: 16, border: '1px solid var(--line)' }}>
                <h2 style={{ fontSize: 16, marginBottom: 16, color: 'var(--ink)' }}>Milestones & Syllabus Progress</h2>
                <div style={{ textAlign: 'center', padding: '20px 0' }}>
                  <div style={{ fontSize: 48, fontWeight: 700, color: 'var(--accent)', fontFamily: 'var(--f-display)' }}>
                    {modules.length > 0 ? Math.round((modules.filter((m) => m.is_done).length / modules.length) * 100) : 0}%
                  </div>
                  <div style={{ fontSize: 13, color: 'var(--muted)', marginTop: 4 }}>
                    {modules.filter((m) => m.is_done).length} of {modules.length} modules completed
                  </div>
                  <div style={{ width: '80%', height: 8, background: 'var(--surface-2)', borderRadius: 4, margin: '16px auto 0', overflow: 'hidden' }}>
                    <div style={{ width: `${modules.length > 0 ? Math.min(Math.round((modules.filter((m) => m.is_done).length / modules.length) * 100), 100) : 0}%`, height: '100%', background: 'var(--accent)' }} />
                  </div>
                </div>
              </div>
            </div>

            {/* RESUME & DEVELOPER PROFILE LINKS */}
            <div style={{ background: 'var(--surface)', padding: 24, borderRadius: 16, border: '1px solid var(--line)' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 12, marginBottom: 16 }}>
                <div>
                  <h2 style={{ fontSize: 16, margin: 0, color: 'var(--ink)' }}>Resume & Profile Links</h2>
                  <p style={{ fontSize: 12.5, color: 'var(--muted)', margin: '3px 0 0' }}>
                    Uploaded resume document and external professional links.
                  </p>
                </div>
                <button
                  type="button"
                  className="btn ghost sm"
                  onClick={() => setShowEditModal(true)}
                  style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}
                >
                  <Edit3 size={14} /> Edit Links
                </button>
              </div>

              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 240px), 1fr))', gap: 14 }}>
                {[
                  {
                    label: 'Resume / CV',
                    url: student.resume_file || student.resume_url || student.resume || '',
                    icon: FileText,
                    actionText: 'Open Resume ↗',
                    emptyText: 'No resume uploaded',
                    bg: 'var(--accent-soft)',
                    fg: 'var(--accent)',
                  },
                  {
                    label: 'LinkedIn Profile',
                    url: student.linkedin_url || '',
                    icon: Globe,
                    actionText: 'Open LinkedIn ↗',
                    emptyText: 'Not added',
                    bg: '#e0f2fe',
                    fg: '#0369a1',
                  },
                  {
                    label: 'GitHub Profile',
                    url: student.github_url || '',
                    icon: Code2,
                    actionText: 'Open GitHub ↗',
                    emptyText: 'Not added',
                    bg: '#f3f4f6',
                    fg: '#111827',
                  },
                  {
                    label: 'Portfolio Website',
                    url: student.portfolio_url || '',
                    icon: BookOpen,
                    actionText: 'Open Portfolio ↗',
                    emptyText: 'Not added',
                    bg: '#dcfce7',
                    fg: '#15803d',
                  },
                ].map((item) => {
                  const Icon = item.icon;
                  return (
                    <div
                      key={item.label}
                      style={{
                        padding: 16,
                        borderRadius: 14,
                        background: 'var(--surface-2)',
                        border: '1px solid var(--line)',
                        display: 'flex',
                        flexDirection: 'column',
                        justifyContent: 'space-between',
                        gap: 12,
                      }}
                    >
                      <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                        <div
                          style={{
                            width: 36,
                            height: 36,
                            borderRadius: 10,
                            background: item.bg,
                            color: item.fg,
                            display: 'grid',
                            placeItems: 'center',
                            flexShrink: 0,
                          }}
                        >
                          <Icon size={17} />
                        </div>
                        <div style={{ minWidth: 0 }}>
                          <div style={{ fontSize: 13, fontWeight: 700, color: 'var(--ink)' }}>{item.label}</div>
                          <div
                            style={{
                              fontSize: 11.5,
                              color: 'var(--muted)',
                              overflow: 'hidden',
                              textOverflow: 'ellipsis',
                              whiteSpace: 'nowrap',
                              maxWidth: 200,
                            }}
                            title={item.url || item.emptyText}
                          >
                            {item.url ? item.url.replace(/^https?:\/\//i, '') : item.emptyText}
                          </div>
                        </div>
                      </div>

                      {item.url ? (
                        <a
                          href={item.url}
                          target="_blank"
                          rel="noreferrer"
                          className="btn-action"
                          style={{
                            background: item.bg,
                            color: item.fg,
                            textDecoration: 'none',
                            width: '100%',
                            justifyContent: 'center',
                            fontWeight: 700,
                          }}
                        >
                          {item.actionText}
                        </a>
                      ) : (
                        <button
                          type="button"
                          onClick={() => setShowEditModal(true)}
                          className="btn-action"
                          style={{
                            background: '#fff',
                            color: 'var(--muted)',
                            border: '1px dashed var(--line)',
                            width: '100%',
                            justifyContent: 'center',
                          }}
                        >
                          + Add {item.label.split(' ')[0]}
                        </button>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
          </div>
        )}

        {/* TAB CONTENT: 3. PERFORMANCE & EVALUATION (MOCK INTERVIEWS, PLACEMENT STATUS, SOFT SKILLS) */}
        {activeTab === 'mocks' && (() => {
          const placementStages = [
            { num: 1, key: 'in_training', label: 'In training' },
            { num: 2, key: 'placement_ready', label: 'Placement ready' },
            { num: 3, key: 'interviewing', label: 'Interviewing' },
            { num: 4, key: 'offer_received', label: 'Offer received' },
            { num: 5, key: 'placed', label: 'Placed' },
          ];
          const softSkillNames = [
            'Communication',
            'Teamwork',
            'Problem solving',
            'Time management',
            'Adaptability',
            'Presentation',
          ];
          const savedSkillRatings = student?.soft_skills?.ratings || {};
          const skillRatings = draftSkillRatings ?? savedSkillRatings;
          const ratedVals = Object.values(skillRatings).filter((v) => Number(v) > 0);
          const skillAvg = ratedVals.length > 0
            ? (ratedVals.reduce((a, b) => a + Number(b), 0) / ratedVals.length).toFixed(1)
            : null;
          const hasSkillChanges = draftSkillRatings !== null && softSkillNames.some(
            (name) => (draftSkillRatings[name] || 0) !== (savedSkillRatings[name] || 0)
          );

          return (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 18 }}>
              {/* Card 1: Mock interview performance */}
              <div style={{ background: 'var(--surface)', borderRadius: 16, border: '1px solid var(--line)', padding: 24 }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 12, marginBottom: 16 }}>
                  <h2 style={{ fontSize: 18, fontWeight: 700, color: 'var(--ink)', margin: 0 }}>
                    Mock interview performance
                  </h2>
                  {isTrainer && (
                    <button
                      type="button"
                      className="btn sm"
                      onClick={() => setShowMockModal(true)}
                      style={{ display: 'inline-flex', alignItems: 'center', gap: 6, fontWeight: 700, padding: '8px 16px' }}
                    >
                      <Plus size={15} /> Add interview
                    </button>
                  )}
                </div>

                {mocks.length === 0 ? (
                  <div style={{ padding: '28px 16px', textAlign: 'center', color: 'var(--muted)', fontSize: 15 }}>
                    {isTrainer
                      ? 'No mock interviews recorded yet. Add the first one after the next practice round.'
                      : 'No mock interviews recorded by the trainer yet.'}
                  </div>
                ) : (
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
                    {mocks.map((m) => (
                      <div
                        key={m.id}
                        style={{
                          background: 'var(--surface-2)',
                          border: '1px solid var(--line)',
                          padding: '16px 18px',
                          borderRadius: 12,
                          display: 'flex',
                          justifyContent: 'space-between',
                          alignItems: 'center',
                          flexWrap: 'wrap',
                          gap: 12,
                        }}
                      >
                        <div style={{ flex: 1, minWidth: 220 }}>
                          <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
                            <b style={{ fontSize: 16, color: 'var(--ink)' }}>{m.round_type} Round</b>
                            <span style={{ fontSize: 13, color: 'var(--muted)', fontWeight: 600 }}>{m.date}</span>
                            {m.interviewer && (
                              <span className="pill" style={{ fontSize: 12, fontWeight: 600 }}>
                                Interviewer: {m.interviewer}
                              </span>
                            )}
                          </div>
                          <p style={{ fontSize: 14, color: 'var(--muted)', marginTop: 6, marginBottom: 0 }}>
                            {m.feedback || 'No feedback notes added.'}
                          </p>
                        </div>

                        <div style={{ display: 'flex', alignItems: 'center', gap: 16 }}>
                          <div style={{ textAlign: 'right' }}>
                            <span style={{ fontSize: 11, color: 'var(--muted)', display: 'block', fontWeight: 700 }}>SCORE</span>
                            <b style={{ fontSize: 22, color: 'var(--ok)' }}>
                              {m.score !== null && m.score !== undefined ? `${m.score} / 10` : '—'}
                            </b>
                          </div>
                          {isTrainer && (
                            <button
                              type="button"
                              className="btn ghost sm"
                              style={{ padding: '6px 10px', color: '#ef4444' }}
                              title="Delete mock interview"
                              onClick={() => handleDeleteMockInterview(m.id)}
                            >
                              <Trash2 size={15} />
                            </button>
                          )}
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {/* Row 2: Placement status + Soft skills */}
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(290px, 1fr))', gap: 18 }}>
                {/* Placement status card */}
                <div style={{ background: 'var(--surface)', borderRadius: 16, border: '1px solid var(--line)', padding: 24, display: 'flex', flexDirection: 'column', justifyContent: 'space-between', gap: 18 }}>
                  <div>
                    <h2 style={{ fontSize: 18, fontWeight: 700, color: 'var(--ink)', margin: '0 0 18px' }}>
                      Placement status
                    </h2>
                    <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
                      {placementStages.map((stage) => {
                        const activeKey = isTrainer ? selectedPlacement : (student?.placement_status || 'in_training');
                        const isActive = activeKey === stage.key;
                        return (
                          <button
                            key={stage.key}
                            type="button"
                            disabled={!isTrainer}
                            onClick={() => isTrainer && setSelectedPlacement(stage.key)}
                            style={{
                              display: 'flex',
                              alignItems: 'center',
                              gap: 12,
                              background: 'transparent',
                              border: 'none',
                              padding: '4px 0',
                              cursor: isTrainer ? 'pointer' : 'default',
                              textAlign: 'left',
                            }}
                          >
                            <span
                              style={{
                                width: 32,
                                height: 32,
                                borderRadius: '50%',
                                display: 'inline-flex',
                                alignItems: 'center',
                                justifyContent: 'center',
                                fontSize: 14,
                                fontWeight: 700,
                                border: isActive ? '2px solid var(--accent)' : '1.5px solid var(--line)',
                                background: isActive ? 'var(--accent-soft)' : 'transparent',
                                color: isActive ? 'var(--accent)' : 'var(--muted)',
                                flexShrink: 0,
                              }}
                            >
                              {stage.num}
                            </span>
                            <span
                              style={{
                                fontSize: 15,
                                fontWeight: isActive ? 700 : 500,
                                color: isActive ? 'var(--ink)' : 'var(--muted)',
                              }}
                            >
                              {stage.label}
                            </span>
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  {isTrainer && (
                    <div>
                      <button
                        type="button"
                        className="btn"
                        disabled={savingPlacement || selectedPlacement === student?.placement_status}
                        onClick={handleUpdatePlacementStatus}
                        style={{
                          padding: '10px 20px',
                          fontWeight: 700,
                          fontSize: 14,
                          opacity: savingPlacement || selectedPlacement === student?.placement_status ? 0.65 : 1,
                        }}
                      >
                        {savingPlacement ? 'Updating...' : 'Update status'}
                      </button>
                    </div>
                  )}
                </div>

                {/* Soft skills card */}
                <div style={{ background: 'var(--surface)', borderRadius: 16, border: '1px solid var(--line)', padding: 24, display: 'flex', flexDirection: 'column', justifyContent: 'space-between', gap: 14 }}>
                  <div>
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 16 }}>
                      <h2 style={{ fontSize: 18, fontWeight: 700, color: 'var(--ink)', margin: 0 }}>
                        Soft skills
                      </h2>
                      <span style={{ fontSize: 13, fontWeight: 600, color: skillAvg ? 'var(--accent)' : 'var(--muted)' }}>
                        {skillAvg ? `Avg ${skillAvg} / 5` : 'Not rated yet'}
                      </span>
                    </div>

                    <div style={{ display: 'flex', flexDirection: 'column' }}>
                      {softSkillNames.map((skillName, idx) => {
                        const currentVal = skillRatings[skillName] || 0;
                        return (
                          <div
                            key={skillName}
                            style={{
                              display: 'flex',
                              alignItems: 'center',
                              justifyContent: 'space-between',
                              gap: 12,
                              padding: '12px 0',
                              borderBottom: idx < softSkillNames.length - 1 ? '1px solid var(--line)' : 'none',
                              opacity: savingSkills ? 0.6 : 1,
                            }}
                          >
                            <span style={{ fontSize: 15, fontWeight: 600, color: 'var(--ink)' }}>
                              {skillName}
                            </span>
                            <div style={{ display: 'inline-flex', alignItems: 'center', gap: 8 }}>
                              {[1, 2, 3, 4, 5].map((dot) => {
                                const filled = dot <= currentVal;
                                return (
                                  <button
                                    key={dot}
                                    type="button"
                                    disabled={!isTrainer || savingSkills}
                                    onClick={() => isTrainer && handleSelectSoftSkillDot(skillName, dot)}
                                    title={isTrainer ? `Rate ${skillName} ${dot}/5` : `${skillName}: ${currentVal || 0}/5`}
                                    style={{
                                      width: 28,
                                      height: 28,
                                      borderRadius: '50%',
                                      border: filled ? '2px solid var(--accent)' : '1.5px solid var(--accent)',
                                      background: filled ? 'var(--accent)' : 'transparent',
                                      cursor: isTrainer ? 'pointer' : 'default',
                                      transition: 'all 0.15s ease',
                                      padding: 0,
                                    }}
                                  />
                                );
                              })}
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </div>

                  {isTrainer && (
                    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12, flexWrap: 'wrap' }}>
                      <p style={{ margin: 0, fontSize: 13, color: 'var(--muted)' }}>
                        Select dots from 1 to 5, then click Update skills.
                      </p>
                      <button
                        type="button"
                        className="btn"
                        disabled={savingSkills || !hasSkillChanges}
                        onClick={handleSaveSoftSkills}
                        style={{
                          padding: '10px 20px',
                          fontWeight: 700,
                          fontSize: 14,
                          opacity: savingSkills || !hasSkillChanges ? 0.65 : 1,
                        }}
                      >
                        {savingSkills ? 'Updating...' : 'Update skills'}
                      </button>
                    </div>
                  )}
                </div>
              </div>
            </div>
          );
        })()}

        {/* ADD MOCK INTERVIEW MODAL */}
        {showMockModal && (
          <div className="overlay" onClick={() => setShowMockModal(false)}>
            <div className="sheet" onClick={(e) => e.stopPropagation()}>
              <h2>Add Mock Interview</h2>
              <form onSubmit={handleAddMockInterview}>
                <div className="fld">
                  <label>Interview Round *</label>
                  <select
                    className="inp"
                    value={mockForm.round}
                    onChange={(e) => setMockForm({ ...mockForm, round: e.target.value })}
                  >
                    <option value="technical">Technical</option>
                    <option value="hr">HR</option>
                    <option value="machine_test">Machine Test</option>
                    <option value="final">Final</option>
                  </select>
                </div>
                <div className="fld">
                  <label>Interview Date *</label>
                  <input
                    type="date"
                    className="inp"
                    required
                    value={mockForm.interview_date}
                    onChange={(e) => setMockForm({ ...mockForm, interview_date: e.target.value })}
                  />
                </div>
                <div className="fld">
                  <label>Score (0 to 10)</label>
                  <input
                    type="number"
                    className="inp"
                    min="0"
                    max="10"
                    step="0.5"
                    placeholder="e.g. 8.5"
                    value={mockForm.score}
                    onChange={(e) => setMockForm({ ...mockForm, score: e.target.value })}
                  />
                </div>
                <div className="fld">
                  <label>Interviewer Name</label>
                  <input
                    type="text"
                    className="inp"
                    placeholder="Defaults to your name"
                    value={mockForm.interviewer}
                    onChange={(e) => setMockForm({ ...mockForm, interviewer: e.target.value })}
                  />
                </div>
                <div className="fld">
                  <label>Feedback & Evaluation Notes</label>
                  <textarea
                    className="inp"
                    rows={3}
                    placeholder="Strengths, areas to improve, and overall readiness..."
                    value={mockForm.feedback}
                    onChange={(e) => setMockForm({ ...mockForm, feedback: e.target.value })}
                  />
                </div>
                <div className="actions">
                  <button type="button" className="btn ghost" onClick={() => setShowMockModal(false)} disabled={savingMock}>
                    Cancel
                  </button>
                  <button type="submit" className="btn" disabled={savingMock}>
                    {savingMock ? 'Saving...' : 'Save Mock Interview'}
                  </button>
                </div>
              </form>
            </div>
          </div>
        )}

        {/* EDIT STUDENT MODAL */}
        {showEditModal && (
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
            onClick={() => setShowEditModal(false)}
          >
            <div
              style={{
                background: '#fff',
                borderRadius: 20,
                width: '100%',
                maxWidth: 680,
                padding: '26px 32px',
                boxShadow: 'var(--shadow)',
                maxHeight: '92vh',
                overflowY: 'auto',
              }}
              onClick={(e) => e.stopPropagation()}
            >
              <h2 style={{ fontSize: 21, marginBottom: 16 }}>Edit Student Information</h2>
              <form onSubmit={handleUpdateStudent} style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
                <div>
                  <label style={{ fontSize: 13, fontWeight: 600, color: 'var(--accent-2)', display: 'block', marginBottom: 4 }}>
                    Full Name
                  </label>
                  <input
                    type="text"
                    required
                    value={editForm.name}
                    onChange={(e) => setEditForm({ ...editForm, name: e.target.value })}
                    style={{ width: '100%', padding: '9px 13px', borderRadius: 8, border: '1px solid var(--line)' }}
                  />
                </div>

                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 14 }}>
                  <div>
                    <label style={{ fontSize: 13, fontWeight: 600, color: 'var(--accent-2)', display: 'block', marginBottom: 4 }}>
                      Email
                    </label>
                    <input
                      type="email"
                      value={editForm.email}
                      onChange={(e) => setEditForm({ ...editForm, email: e.target.value })}
                      style={{ width: '100%', padding: '9px 13px', borderRadius: 8, border: '1px solid var(--line)' }}
                    />
                  </div>
                  <div>
                    <label style={{ fontSize: 13, fontWeight: 600, color: 'var(--accent-2)', display: 'block', marginBottom: 4 }}>
                      Phone
                    </label>
                    <input
                      type="text"
                      value={editForm.phone}
                      onChange={(e) => setEditForm({ ...editForm, phone: e.target.value })}
                      style={{ width: '100%', padding: '9px 13px', borderRadius: 8, border: '1px solid var(--line)' }}
                    />
                  </div>
                </div>

                <div>
                  <label style={{ fontSize: 13, fontWeight: 600, color: 'var(--accent-2)', display: 'block', marginBottom: 4 }}>
                    Student Photo URL
                  </label>
                  <input
                    type="text"
                    placeholder="images.unsplash.com/..."
                    value={editForm.photo_url}
                    onChange={(e) => setEditForm({ ...editForm, photo_url: e.target.value })}
                    style={{ width: '100%', padding: '9px 13px', borderRadius: 8, border: '1px solid var(--line)' }}
                  />
                </div>

                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 14 }}>
                  <div>
                    <label style={{ fontSize: 13, fontWeight: 600, color: 'var(--accent-2)', display: 'block', marginBottom: 4 }}>
                      Course / Program
                    </label>
                    <select
                      value={editForm.course}
                      onChange={(e) => setEditForm({ ...editForm, course: e.target.value })}
                      style={{ width: '100%', padding: '9px 13px', borderRadius: 8, border: '1px solid var(--line)', background: '#fff' }}
                    >
                      <option value="">Select course...</option>
                      {coursesList.map((c) => (
                        <option key={c.id} value={String(c.id)}>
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
                      value={editForm.joined_on}
                      onChange={(e) => setEditForm({ ...editForm, joined_on: e.target.value })}
                      style={{ width: '100%', padding: '9px 13px', borderRadius: 8, border: '1.5px solid rgba(108, 71, 255, 0.35)', background: '#fff' }}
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
                      const active = (editForm.course_type || 'offline') === opt.value;
                      return (
                        <button
                          key={opt.value}
                          type="button"
                          onClick={() => setEditForm({ ...editForm, course_type: opt.value })}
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

                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 14 }}>
                  <div>
                    <label style={{ fontSize: 13, fontWeight: 600, color: 'var(--accent-2)', display: 'block', marginBottom: 4 }}>
                      Account Status
                    </label>
                    <select
                      value={editForm.status}
                      onChange={(e) => setEditForm({ ...editForm, status: e.target.value })}
                      style={{ width: '100%', padding: '9px 13px', borderRadius: 8, border: '1px solid var(--line)', background: '#fff' }}
                    >
                      <option value="active">Active</option>
                      <option value="paused">Paused</option>
                      <option value="completed">Completed</option>
                      <option value="dropped">Dropped</option>
                    </select>
                  </div>
                  <div>
                    <label style={{ fontSize: 13, fontWeight: 600, color: 'var(--accent-2)', display: 'block', marginBottom: 4 }}>
                      Placement Status
                    </label>
                    <select
                      value={editForm.placement_status}
                      onChange={(e) => setEditForm({ ...editForm, placement_status: e.target.value })}
                      style={{ width: '100%', padding: '9px 13px', borderRadius: 8, border: '1px solid var(--line)', background: '#fff' }}
                    >
                      <option value="in_training">In Training</option>
                      <option value="placement_ready">Placement Ready</option>
                      <option value="interviewing">Interviewing</option>
                      <option value="offer_received">Offer Received</option>
                      <option value="placed">Placed</option>
                    </select>
                  </div>
                </div>

                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 14 }}>
                  <div>
                    <label style={{ fontSize: 13, fontWeight: 600, color: 'var(--accent-2)', display: 'block', marginBottom: 4 }}>
                      LinkedIn URL
                    </label>
                    <input
                      type="text"
                      placeholder="linkedin.com/in/username"
                      value={editForm.linkedin_url}
                      onChange={(e) => setEditForm({ ...editForm, linkedin_url: e.target.value })}
                      style={{ width: '100%', padding: '9px 13px', borderRadius: 8, border: '1px solid var(--line)' }}
                    />
                  </div>
                  <div>
                    <label style={{ fontSize: 13, fontWeight: 600, color: 'var(--accent-2)', display: 'block', marginBottom: 4 }}>
                      GitHub URL
                    </label>
                    <input
                      type="text"
                      placeholder="github.com/username"
                      value={editForm.github_url}
                      onChange={(e) => setEditForm({ ...editForm, github_url: e.target.value })}
                      style={{ width: '100%', padding: '9px 13px', borderRadius: 8, border: '1px solid var(--line)' }}
                    />
                  </div>
                </div>

                <div>
                  <label style={{ fontSize: 13, fontWeight: 600, color: 'var(--accent-2)', display: 'block', marginBottom: 4 }}>
                    Portfolio Website URL
                  </label>
                  <input
                    type="text"
                    placeholder="yourportfolio.com"
                    value={editForm.portfolio_url}
                    onChange={(e) => setEditForm({ ...editForm, portfolio_url: e.target.value })}
                    style={{ width: '100%', padding: '9px 13px', borderRadius: 8, border: '1px solid var(--line)' }}
                  />
                </div>

                <div>
                  <label style={{ fontSize: 13, fontWeight: 600, color: 'var(--accent-2)', display: 'block', marginBottom: 4 }}>
                    Upload Resume (PDF, DOC, DOCX)
                  </label>
                  <label
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      gap: 10,
                      width: '100%',
                      padding: '10px 14px',
                      borderRadius: 8,
                      border: '1.5px dashed var(--line)',
                      background: 'var(--surface-2)',
                      cursor: 'pointer',
                      fontSize: 13,
                      color: 'var(--ink)',
                    }}
                  >
                    <span style={{ display: 'inline-flex', alignItems: 'center', gap: 8, minWidth: 0 }}>
                      <Upload size={15} style={{ color: 'var(--accent)', flexShrink: 0 }} />
                      <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                        {editForm.resume_file
                          ? editForm.resume_file.name
                          : 'Choose PDF, DOC, or DOCX file (max 10 MB)'}
                      </span>
                    </span>
                    <span
                      style={{
                        padding: '4px 10px',
                        borderRadius: 6,
                        background: 'var(--accent-soft)',
                        color: 'var(--accent)',
                        fontWeight: 600,
                        fontSize: 12,
                        flexShrink: 0,
                      }}
                    >
                      {editForm.resume_file ? 'Change' : 'Browse'}
                    </span>
                    <input
                      type="file"
                      accept=".pdf,.doc,.docx,application/pdf,application/msword,application/vnd.openxmlformats-officedocument.wordprocessingml.document"
                      style={{ display: 'none' }}
                      onChange={(e) => {
                        const file = e.target.files?.[0];
                        if (!file) return;
                        const ext = file.name.toLowerCase().split('.').pop();
                        if (!['pdf', 'doc', 'docx'].includes(ext)) {
                          alert('Please upload a PDF, DOC, or DOCX file.');
                          e.target.value = '';
                          return;
                        }
                        if (file.size > 10 * 1024 * 1024) {
                          alert('Resume file size must be 10 MB or less.');
                          e.target.value = '';
                          return;
                        }
                        setEditForm((prev) => ({ ...prev, resume_file: file }));
                      }}
                    />
                  </label>
                  <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginTop: 6, fontSize: 12 }}>
                    {editForm.resume_file ? (
                      <>
                        <span style={{ color: '#15803d', fontWeight: 500 }}>
                          Ready to upload ({(editForm.resume_file.size / 1024).toFixed(0)} KB)
                        </span>
                        <button
                          type="button"
                          onClick={() => setEditForm((prev) => ({ ...prev, resume_file: null }))}
                          style={{ border: 'none', background: 'none', color: '#dc2626', fontWeight: 600, cursor: 'pointer', padding: 0 }}
                        >
                          Remove
                        </button>
                      </>
                    ) : (student?.resume_file || student?.resume_url || student?.resume) ? (
                      <a
                        href={student.resume_file || student.resume_url || student.resume}
                        target="_blank"
                        rel="noreferrer"
                        style={{ color: 'var(--accent)', fontWeight: 600, textDecoration: 'none' }}
                      >
                        View current resume ↗
                      </a>
                    ) : (
                      <span style={{ color: 'var(--muted)' }}>No resume uploaded yet</span>
                    )}
                  </div>
                </div>

                <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 12, marginTop: 14 }}>
                  <button
                    type="button"
                    onClick={() => setShowEditModal(false)}
                    style={{ padding: '10px 18px', borderRadius: 8, border: '1px solid var(--line)', background: 'var(--surface-2)' }}
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={saving}
                    style={{ padding: '10px 22px', borderRadius: 8, border: 'none', background: 'var(--accent)', color: '#fff', fontWeight: 600 }}
                  >
                    {saving ? 'Saving...' : 'Save Profile Changes'}
                  </button>
                </div>
              </form>
            </div>
          </div>
        )}
        {/* CREATE / EDIT CUSTOM MODULE MODAL */}
        {showAddModuleModal && (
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
            onClick={() => setShowAddModuleModal(false)}
          >
            <div
              style={{
                background: '#fff',
                borderRadius: 20,
                width: '100%',
                maxWidth: 540,
                padding: 28,
                boxShadow: 'var(--shadow)',
                maxHeight: '90vh',
                overflowY: 'auto',
              }}
              onClick={(e) => e.stopPropagation()}
            >
              <h2 style={{ fontSize: 20, marginBottom: 4 }}>
                {editingModule ? 'Edit Syllabus Module' : 'Create Custom Module for Student'}
              </h2>
              <p style={{ fontSize: 13, color: 'var(--muted)', marginBottom: 18 }}>
                {editingModule
                  ? `Modify timeline or details for "${editingModule.title}"`
                  : `Add a specialized module to ${student?.full_name}'s learning roadmap.`}
              </p>

              <form onSubmit={handleSaveModule} style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
                <div>
                  <label style={{ fontSize: 13, fontWeight: 500, color: 'var(--muted)', display: 'block', marginBottom: 4 }}>
                    Module Title *
                  </label>
                  <input
                    type="text"
                    required
                    placeholder="e.g. Next.js 15 Full-Stack App & Server Actions"
                    value={newModuleData.title}
                    onChange={(e) => setNewModuleData({ ...newModuleData, title: e.target.value })}
                    style={{ width: '100%', padding: '10px 14px', borderRadius: 8, border: '1px solid var(--line)', outline: 'none' }}
                  />
                </div>

                <div>
                  <label style={{ fontSize: 13, fontWeight: 500, color: 'var(--muted)', display: 'block', marginBottom: 4 }}>
                    Duration (Allocated Weeks)
                  </label>
                  <input
                    type="number"
                    min="1"
                    max="16"
                    required
                    value={newModuleData.weeks}
                    onChange={(e) => setNewModuleData({ ...newModuleData, weeks: e.target.value })}
                    style={{ width: '100%', padding: '10px 14px', borderRadius: 8, border: '1px solid var(--line)', outline: 'none' }}
                  />
                </div>

                <div>
                  <label style={{ fontSize: 13, fontWeight: 500, color: 'var(--muted)', display: 'block', marginBottom: 4 }}>
                    Topics & Exercises (Comma-separated)
                  </label>
                  <textarea
                    rows={2}
                    placeholder="e.g. App Router, Server Components, Hydration, Supabase Integration"
                    value={newModuleData.topicsText}
                    onChange={(e) => setNewModuleData({ ...newModuleData, topicsText: e.target.value })}
                    style={{ width: '100%', padding: '10px 14px', borderRadius: 8, border: '1px solid var(--line)', outline: 'none' }}
                  />
                </div>

                <div>
                  <label style={{ fontSize: 13, fontWeight: 500, color: 'var(--muted)', display: 'block', marginBottom: 4 }}>
                    Trainer Notes / Remarks
                  </label>
                  <input
                    type="text"
                    placeholder="e.g. Focus on practical project and code reviews"
                    value={newModuleData.notes}
                    onChange={(e) => setNewModuleData({ ...newModuleData, notes: e.target.value })}
                    style={{ width: '100%', padding: '10px 14px', borderRadius: 8, border: '1px solid var(--line)', outline: 'none' }}
                  />
                </div>

                <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 12, marginTop: 14 }}>
                  <button
                    type="button"
                    onClick={() => setShowAddModuleModal(false)}
                    style={{ padding: '10px 18px', borderRadius: 8, border: '1px solid var(--line)', background: 'var(--surface-2)', cursor: 'pointer' }}
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={submittingModule}
                    style={{ padding: '10px 22px', borderRadius: 8, border: 'none', background: 'var(--accent)', color: '#fff', fontWeight: 600, cursor: 'pointer' }}
                  >
                    {submittingModule ? 'Saving...' : editingModule ? 'Update Module' : 'Add to Student'}
                  </button>
                </div>
              </form>
            </div>
          </div>
        )}
        {/* EDIT / RECORD ATTENDANCE MODAL */}
        {showAttendanceModal && (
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
            onClick={() => setShowAttendanceModal(false)}
          >
            <div
              style={{
                background: '#fff',
                borderRadius: 20,
                width: '100%',
                maxWidth: 480,
                padding: 28,
                boxShadow: 'var(--shadow)',
              }}
              onClick={(e) => e.stopPropagation()}
            >
              <h2 style={{ fontSize: 20, color: 'var(--ink)', marginBottom: 4 }}>
                {editingAttendance ? 'Edit Attendance Record' : 'Record Student Attendance'}
              </h2>
              <p style={{ fontSize: 13, color: 'var(--muted)', marginBottom: 18 }}>
                {editingAttendance
                  ? `Update status or topic note for session on ${editingAttendance.date}`
                  : `Mark attendance for ${student?.full_name}`}
              </p>

              <form onSubmit={handleSaveAttendance} style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
                <div>
                  <label style={{ fontSize: 13, fontWeight: 500, color: 'var(--muted)', display: 'block', marginBottom: 4 }}>
                    Session Date *
                  </label>
                  <input
                    type="date"
                    required
                    value={attendanceForm.date}
                    onChange={(e) => setAttendanceForm({ ...attendanceForm, date: e.target.value })}
                    style={{ width: '100%', padding: '10px 14px', borderRadius: 8, border: '1px solid var(--line)', outline: 'none' }}
                  />
                </div>

                <div>
                  <label style={{ fontSize: 13, fontWeight: 500, color: 'var(--muted)', display: 'block', marginBottom: 4 }}>
                    Attendance Status *
                  </label>
                  <select
                    value={attendanceForm.status}
                    onChange={(e) => setAttendanceForm({ ...attendanceForm, status: e.target.value })}
                    style={{ width: '100%', padding: '10px 14px', borderRadius: 8, border: '1px solid var(--line)', outline: 'none', background: '#fff' }}
                  >
                    <option value="present">● Present</option>
                    <option value="late">● Late</option>
                    <option value="halfday">● Half Day</option>
                    <option value="leave">● Leave / Absent</option>
                  </select>
                </div>

                <div>
                  <label style={{ fontSize: 13, fontWeight: 500, color: 'var(--muted)', display: 'block', marginBottom: 4 }}>
                    Session Topic / Note
                  </label>
                  <input
                    type="text"
                    placeholder="e.g. React Hooks & Redux state management exercise"
                    value={attendanceForm.note}
                    onChange={(e) => setAttendanceForm({ ...attendanceForm, note: e.target.value })}
                    style={{ width: '100%', padding: '10px 14px', borderRadius: 8, border: '1px solid var(--line)', outline: 'none' }}
                  />
                </div>

                <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 12, marginTop: 14 }}>
                  <button
                    type="button"
                    onClick={() => setShowAttendanceModal(false)}
                    style={{ padding: '10px 18px', borderRadius: 8, border: '1px solid var(--line)', background: 'var(--surface-2)', cursor: 'pointer' }}
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={savingAttendance}
                    style={{ padding: '10px 22px', borderRadius: 8, border: 'none', background: 'var(--accent)', color: '#fff', fontWeight: 600, cursor: 'pointer' }}
                  >
                    {savingAttendance ? 'Saving...' : editingAttendance ? 'Update Record' : 'Save Attendance'}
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

