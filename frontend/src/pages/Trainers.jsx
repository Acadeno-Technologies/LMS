import React, { useEffect, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import Layout from '../components/Layout';
import LoadingSpinner from '../components/LoadingSpinner';
import { BookOpen, User, Users, FileText } from 'lucide-react';

import { fetchWithAuth } from '../api';
import { useDialog } from '../context/DialogContext';
import { getDisplayName, matchesNameQuery } from '../utils/search';
import { useCourses } from '../hooks/useQueries';

function formatCompanyTenure(joinedStr) {
  if (!joinedStr) return null;
  const start = new Date(joinedStr);
  if (Number.isNaN(start.getTime())) return null;
  const now = new Date();
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const startDay = new Date(start.getFullYear(), start.getMonth(), start.getDate());
  if (startDay > today) return { label: 'Starts soon', shortLabel: '0d', totalDays: 0 };

  let years = today.getFullYear() - startDay.getFullYear();
  let months = today.getMonth() - startDay.getMonth();
  let days = today.getDate() - startDay.getDate();

  if (days < 0) {
    months -= 1;
    const prevMonthDays = new Date(today.getFullYear(), today.getMonth(), 0).getDate();
    days += prevMonthDays;
  }
  if (months < 0) {
    years -= 1;
    months += 12;
  }

  const totalDays = Math.floor((today - startDay) / (1000 * 60 * 60 * 24));
  const parts = [];
  if (years > 0) parts.push(`${years} ${years === 1 ? 'year' : 'years'}`);
  if (months > 0) parts.push(`${months} ${months === 1 ? 'month' : 'months'}`);
  if (days > 0 || parts.length === 0) parts.push(`${days} ${days === 1 ? 'day' : 'days'}`);

  const shortParts = [];
  if (years > 0) shortParts.push(`${years}y`);
  if (months > 0) shortParts.push(`${months}m`);
  if (days > 0 || shortParts.length === 0) shortParts.push(`${days}d`);

  return {
    label: parts.join(', '),
    shortLabel: shortParts.join(' '),
    totalDays,
  };
}

export default function Trainers() {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const dialog = useDialog();
  const [trainers, setTrainers] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [search, setSearch] = useState('');
  const [selectedTrainer, setSelectedTrainer] = useState(null);
  const [loadingDetail, setLoadingDetail] = useState(false);

  // Modal states
  const [showAddModal, setShowAddModal] = useState(false);
  const [showEditModal, setShowEditModal] = useState(false);
  const [showPinModal, setShowPinModal] = useState(false);
  const [showTaskModal, setShowTaskModal] = useState(false);
  const [showExpModal, setShowExpModal] = useState(false);
  const [showPasswordModal, setShowPasswordModal] = useState(false);
  const [taskFilter, setTaskFilter] = useState('all');

  // Form states
  const [formData, setFormData] = useState({
    name: '',
    username: '',
    email: '',
    password: '',
    phone: '',
    designation: '',
    department_name: '',
    joined: '',
    experience: '',
    domain_id: '',
  });
  const [editForm, setEditForm] = useState({
    name: '',
    username: '',
    designation: '',
    department_name: '',
    domain_id: '',
    email: '',
    phone: '',
    joined: '',
    experience: '',
  });
  const { data: coursesList = [] } = useCourses();
  const [taskData, setTaskData] = useState({
    title: '',
    desc: '',
    deadline: '',
  });
  const [pinValue, setPinValue] = useState('1234');
  const [expValue, setExpValue] = useState('');
  const [newPassword, setNewPassword] = useState('');

  const [searchParams, setSearchParams] = useSearchParams();

  const {
    data: queriedTrainers,
    isLoading: trainersLoading,
    error: trainersQueryError,
  } = useQuery({
    queryKey: ['admin-trainers'],
    queryFn: ({ signal }) => fetchWithAuth('/api/admin/trainers/', { signal }),
  });

  useEffect(() => {
    if (queriedTrainers) {
      setTrainers(Array.isArray(queriedTrainers) ? queriedTrainers : queriedTrainers.results || []);
      setLoading(false);
    }
  }, [queriedTrainers]);

  useEffect(() => {
    if (trainersQueryError) {
      setError(trainersQueryError.message || 'Failed to load trainers');
      setLoading(false);
    } else if (trainersLoading && !queriedTrainers) {
      setLoading(true);
    }
  }, [trainersLoading, trainersQueryError, queriedTrainers]);

  const loadTrainers = async () => {
    await queryClient.invalidateQueries({ queryKey: ['admin-trainers'] });
    await queryClient.invalidateQueries({ queryKey: ['admin-trainer'] });
    await queryClient.invalidateQueries({ queryKey: ['trainers'] });
  };

  useEffect(() => {
    const trainerIdParam = searchParams.get('id');
    if (trainerIdParam) {
      openTrainer(trainerIdParam);
    }
  }, []);

  const openTrainer = async (id) => {
    try {
      setLoadingDetail(true);
      const data = await queryClient.fetchQuery({
        queryKey: ['admin-trainer', String(id)],
        queryFn: ({ signal }) => fetchWithAuth(`/api/admin/trainers/${id}/`, { signal }),
        staleTime: 60 * 1000,
      });
      setSelectedTrainer(data);
      setSearchParams({ id });
    } catch (err) {
      alert(err.message || 'Error opening trainer');
    } finally {
      setLoadingDetail(false);
    }
  };

  const closeTrainer = () => {
    setSelectedTrainer(null);
    setSearchParams({});
  };

  const handleDelete = async (id, name) => {
    const ok = await dialog.confirm({
      title: 'Delete Trainer',
      message: `Are you sure you want to delete trainer ${name}?`,
      confirmText: 'Delete',
      danger: true,
    });
    if (!ok) return;
    const prevTrainers = trainers;
    const prevCache = queryClient.getQueryData(['admin-trainers']);
    setTrainers((prev) => prev.filter((t) => t.id !== id));
    queryClient.setQueryData(['admin-trainers'], (old) => {
      const list = Array.isArray(old) ? old : old?.results;
      if (!Array.isArray(list)) return old;
      const next = list.filter((t) => t.id !== id);
      return Array.isArray(old) ? next : { ...old, results: next };
    });
    if (selectedTrainer?.id === id) {
      closeTrainer();
    }
    try {
      await fetchWithAuth(`/api/admin/trainers/${id}/`, { method: 'DELETE' });
    } catch (err) {
      setTrainers(prevTrainers);
      queryClient.setQueryData(['admin-trainers'], prevCache);
      alert('Error deleting trainer');
    }
  };

  const handleCreateTrainer = async (e) => {
    e.preventDefault();
    try {
      const fullName = formData.name.trim();
      const parts = fullName.split(/\s+/);
      const payload = {
        name: fullName,
        username: formData.username.trim(),
        first_name: parts[0] || '',
        last_name: parts.slice(1).join(' ') || '',
        email: formData.email.trim(),
        ...(formData.password.trim() ? { password: formData.password.trim() } : {}),
        phone: formData.phone.trim(),
        designation: formData.designation.trim() || 'Trainer',
        department_name: formData.department_name.trim(),
        joined: formData.joined || null,
        experience: formData.experience.trim() === '' ? null : formData.experience.trim(),
        domain_id: formData.domain_id ? parseInt(formData.domain_id, 10) : null,
      };
      await fetchWithAuth('/api/admin/trainers/', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      setShowAddModal(false);
      setFormData({
        name: '',
        username: '',
        email: '',
        password: '',
        phone: '',
        designation: '',
        department_name: '',
        joined: '',
        experience: '',
        domain_id: '',
      });
      loadTrainers();
    } catch (err) {
      alert(err.message || 'Failed to create trainer');
    }
  };

  const toggleTaskStatus = async (taskId, currentStatus) => {
    const isDone = currentStatus === 'done' || currentStatus === 'completed';
    const nextStatus = isDone ? 'pending' : 'completed';
    try {
      await fetchWithAuth(`/api/admin/tasks/${taskId}/status/`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ status: nextStatus }),
      });
      if (selectedTrainer) {
        openTrainer(selectedTrainer.id);
      }
    } catch (err) {
      alert(err.message || 'Error updating task status');
    }
  };

  const handleCreateTask = async (e) => {
    e.preventDefault();
    if (!taskData.title.trim()) {
      alert('Task title is required');
      return;
    }
    try {
      await fetchWithAuth('/api/admin/tasks/', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          trainer: selectedTrainer.id,
          title: taskData.title.trim(),
          desc: taskData.desc.trim(),
          deadline: taskData.deadline || new Date(Date.now() + 7 * 86400000).toISOString().split('T')[0],
        }),
      });
      setShowTaskModal(false);
      setTaskData({ title: '', desc: '', deadline: '' });
      openTrainer(selectedTrainer.id);
    } catch (err) {
      alert(err.message || 'Error creating task');
    }
  };

  const handleSaveExperience = async (e) => {
    e.preventDefault();
    const trainerId = selectedTrainer.id;
    const prevSelected = selectedTrainer;
    const prevListCache = queryClient.getQueryData(['admin-trainers']);
    const nextExp = parseFloat(expValue);
    const expNum = Number.isNaN(nextExp) ? 0 : nextExp;

    // Close modal & update UI immediately (save runs in background)
    setShowExpModal(false);
    const patchTrainer = (obj) => (obj ? { ...obj, experience: expNum } : obj);
    setSelectedTrainer((prev) => patchTrainer(prev));
    queryClient.setQueryData(['admin-trainer', String(trainerId)], (old) => patchTrainer(old));
    queryClient.setQueryData(['admin-trainers'], (old) => {
      const list = Array.isArray(old) ? old : old?.results;
      if (!Array.isArray(list)) return old;
      const next = list.map((item) => (item.id === trainerId ? patchTrainer(item) : item));
      return Array.isArray(old) ? next : { ...old, results: next };
    });

    try {
      await fetchWithAuth(`/api/admin/trainers/${trainerId}/experience/`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ experience: expNum }),
      });
      queryClient.invalidateQueries({ queryKey: ['trainer-profile'] });
    } catch (err) {
      setSelectedTrainer(prevSelected);
      queryClient.setQueryData(['admin-trainer', String(trainerId)], prevSelected);
      queryClient.setQueryData(['admin-trainers'], prevListCache);
      dialog.alert({ title: 'Update Failed', message: err.message || 'Error updating experience', tone: 'error' });
    }
  };

  const handleSavePassword = async (e) => {
    e.preventDefault();
    if (!newPassword.trim()) {
      alert('Password cannot be empty');
      return;
    }
    try {
      await fetchWithAuth(`/api/admin/trainers/${selectedTrainer.id}/password/`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ new_password: newPassword.trim() }),
      });
      alert('Password updated successfully');
      setShowPasswordModal(false);
      setNewPassword('');
    } catch (err) {
      alert(err.message || 'Error resetting password');
    }
  };

  const openEditModalFor = (trainerObj) => {
    setEditForm({
      name: trainerObj.full_name || '',
      username: trainerObj.username || '',
      designation: trainerObj.designation || '',
      department_name: trainerObj.department_name || '',
      domain_id: trainerObj.domain_id ? String(trainerObj.domain_id) : '',
      email: trainerObj.email || '',
      phone: trainerObj.phone || '',
      joined: trainerObj.joined || '',
      experience:
        trainerObj.experience !== null && trainerObj.experience !== undefined
          ? String(trainerObj.experience)
          : '',
    });
    setShowEditModal(true);
  };

  // If viewing a single trainer profile
  if (selectedTrainer) {
    const t = selectedTrainer;
    const students = t.students || [];
    const tenure = formatCompanyTenure(t.joined);

    return (
      <Layout activeTab="trainers">
        {/* Back Button */}
        <button className="backbtn" onClick={closeTrainer}>
          <svg className="i" viewBox="0 0 24 24">
            <path d="M15 5l-7 7 7 7" />
          </svg>
          <span>Trainers</span>
        </button>

        <div style={{ display: 'flex', flexDirection: 'column', gap: 18 }}>
          {/* Full-Width Trainer Header Card */}
          <section className="card" style={{ padding: '22px 24px', display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 18 }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 18, flexWrap: 'wrap' }}>
              <div className="phwrap">
                {t.photo ? (
                  <img
                    src={t.photo}
                    alt={t.full_name}
                    className="av huge"
                    style={{ objectFit: 'cover' }}
                  />
                ) : (
                  <span className="av huge" style={{ '--h': t.hue || 262 }}>
                    {t.initials}
                  </span>
                )}
                <button
                  className="phedit"
                  onClick={() => openEditModalFor(t)}
                  title="Edit profile"
                >
                  <svg viewBox="0 0 24 24">
                    <path d="M12 20h9" />
                    <path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4 12.5-12.5z" />
                  </svg>
                </button>
              </div>
              <div>
                <h1 style={{ margin: 0, fontSize: 20 }}>{t.full_name}</h1>
                {t.designation && <p className="muted" style={{ margin: '3px 0 6px', fontSize: 13.5 }}>{t.designation}</p>}
                <span className="pill">{t.domain_name || 'General'}</span>
              </div>
            </div>

            <div style={{ display: 'flex', alignItems: 'center', flexWrap: 'wrap', gap: 8 }}>
              <Link to="/mentor-dashboard" className="btn sm">
                Open workspace
              </Link>
              <button className="btn ghost sm" onClick={() => openEditModalFor(t)}>
                Edit profile
              </button>
              <button className="btn ghost sm" onClick={() => setShowPinModal(true)}>
                {t.pin ? 'Change login PIN' : 'Set login PIN'}
              </button>
              <button className="btn ghost sm" onClick={() => { setNewPassword(''); setShowPasswordModal(true); }}>
                Change password
              </button>
              <button
                className="btn ghost sm"
                style={{ color: 'var(--bad)' }}
                onClick={() => handleDelete(t.id, t.full_name)}
              >
                Delete trainer
              </button>
            </div>
          </section>

          {/* Top Metric Stats */}
          <div className="metrics" style={{ margin: 0 }}>
            <div className="metric">
              <span className="l">Time in company</span>
              <b className="n" style={{ fontSize: 17 }}>{tenure ? tenure.shortLabel : '—'}</b>
            </div>
            <div className="metric">
              <span className="l">Total days</span>
              <b className="n" style={{ fontSize: 17 }}>{tenure ? tenure.totalDays : '—'}</b>
            </div>
            <div className="metric">
              <span className="l">Students handled</span>
              <b className="n" style={{ fontSize: 17 }}>{students.length}</b>
            </div>
            <div className="metric">
              <span className="l">Experience</span>
              <b className="n" style={{ fontSize: 17 }}>{t.experience ? `${t.experience} yrs` : '—'}</b>
            </div>
          </div>

          {/* Full-Width Trainer Details Card */}
          <section className="card" style={{ padding: '18px 22px' }}>
            <div className="cardhead" style={{ marginBottom: 12 }}>
              <h2 style={{ fontSize: 16 }}>Trainer Details</h2>
            </div>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: 12, fontSize: 13.5 }}>
              <div style={{ padding: '12px 14px', borderRadius: 12, background: 'var(--surface-2)', border: '1px solid var(--line)' }}>
                <div className="small muted" style={{ fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.04em', marginBottom: 4 }}>Login Username</div>
                <div style={{ fontWeight: 600, color: 'var(--ink)' }}>
                  {t.username || (
                    <button className="addlink" onClick={() => openEditModalFor(t)}>
                      Set username
                    </button>
                  )}
                </div>
              </div>

              <div style={{ padding: '12px 14px', borderRadius: 12, background: 'var(--surface-2)', border: '1px solid var(--line)' }}>
                <div className="small muted" style={{ fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.04em', marginBottom: 4 }}>Designation</div>
                <div style={{ fontWeight: 600, color: 'var(--ink)' }}>
                  {t.designation ? (
                    t.designation
                  ) : (
                    <button className="addlink" onClick={() => openEditModalFor(t)}>
                      Add designation
                    </button>
                  )}
                </div>
              </div>

              <div style={{ padding: '12px 14px', borderRadius: 12, background: 'var(--surface-2)', border: '1px solid var(--line)' }}>
                <div className="small muted" style={{ fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.04em', marginBottom: 4 }}>Department</div>
                <div style={{ fontWeight: 600, color: 'var(--ink)' }}>
                  {t.department_name ? (
                    t.department_name
                  ) : (
                    <button className="addlink" onClick={() => openEditModalFor(t)}>
                      Add department
                    </button>
                  )}
                </div>
              </div>

              <div style={{ padding: '12px 14px', borderRadius: 12, background: 'var(--surface-2)', border: '1px solid var(--line)' }}>
                <div className="small muted" style={{ fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.04em', marginBottom: 4 }}>Company Mail</div>
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8, flexWrap: 'wrap' }}>
                  <span style={{ fontWeight: 600, color: 'var(--ink)', wordBreak: 'break-all' }}>
                    {t.email ? (
                      t.email
                    ) : (
                      <button className="addlink" onClick={() => openEditModalFor(t)}>
                        Add company mail
                      </button>
                    )}
                  </span>
                  {t.email && (
                    <button
                      className="minibtn"
                      onClick={() => {
                        navigator.clipboard?.writeText(t.email);
                        alert('Copied ' + t.email);
                      }}
                    >
                      Copy
                    </button>
                  )}
                </div>
              </div>

              <div style={{ padding: '12px 14px', borderRadius: 12, background: 'var(--surface-2)', border: '1px solid var(--line)' }}>
                <div className="small muted" style={{ fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.04em', marginBottom: 4 }}>Joined & Tenure</div>
                <div style={{ fontWeight: 600, color: 'var(--ink)' }}>
                  {t.joined ? (
                    <>
                      {t.joined}
                      <div className="small muted" style={{ marginTop: 2 }}>
                        {tenure ? `${tenure.label} (${tenure.totalDays} days)` : 'Active with company'}
                      </div>
                    </>
                  ) : (
                    <button className="addlink" onClick={() => openEditModalFor(t)}>
                      Add join date
                    </button>
                  )}
                </div>
              </div>

              <div style={{ padding: '12px 14px', borderRadius: 12, background: 'var(--surface-2)', border: '1px solid var(--line)' }}>
                <div className="small muted" style={{ fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.04em', marginBottom: 4 }}>Phone</div>
                <div style={{ fontWeight: 600, color: 'var(--ink)' }}>
                  {t.phone ? (
                    t.phone
                  ) : (
                    <button className="addlink" onClick={() => openEditModalFor(t)}>
                      Add phone
                    </button>
                  )}
                </div>
              </div>

              <div style={{ padding: '12px 14px', borderRadius: 12, background: 'var(--surface-2)', border: '1px solid var(--line)' }}>
                <div className="small muted" style={{ fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.04em', marginBottom: 4 }}>Experience</div>
                <div style={{ fontWeight: 600, color: 'var(--ink)' }}>
                  {t.experience ? (
                    <button
                      className="addlink"
                      style={{ color: 'inherit', fontWeight: 'bold' }}
                      onClick={() => {
                        setExpValue(t.experience);
                        setShowExpModal(true);
                      }}
                    >
                      {t.experience} years
                    </button>
                  ) : (
                    <button
                      className="addlink"
                      onClick={() => {
                        setExpValue('');
                        setShowExpModal(true);
                      }}
                    >
                      Add experience
                    </button>
                  )}
                </div>
              </div>
            </div>
          </section>

          {/* Students Handled Card */}
          <section className="card">
            <div className="cardhead">
              <h2 style={{ fontSize: 16 }}>Students handled</h2>
              <span className="pill">
                {students.length} in {t.domain_name || 'General'}
              </span>
            </div>

            {students.length > 0 ? (
              <div className="sgrid">
                {students.map((s) => (
                  <button
                    type="button"
                    className="sbtn"
                    key={s.id}
                    style={{ cursor: 'pointer' }}
                    onClick={() => navigate(`/students/${s.id}`)}
                  >
                    <span className="av sm" style={{ '--h': 285 }}>
                      {s.initials}
                    </span>
                    <span className="tx">
                      <b>{s.name}</b>
                      <span>{s.track || s.domain_name}</span>
                    </span>
                  </button>
                ))}
              </div>
            ) : (
              <div className="empty" style={{ padding: '22px 8px' }}>
                No students are enrolled in this course yet.
              </div>
            )}
          </section>
        </div>

        {/* Change PIN Modal */}
        {showPinModal && (
          <div className="overlay" onClick={() => setShowPinModal(false)}>
            <div className="sheet" onClick={(e) => e.stopPropagation()}>
              <h2>Change Login PIN</h2>
              <p className="muted" style={{ marginBottom: 14 }}>
                Set a 4-digit numeric PIN for quick trainer workspace access.
              </p>
              <div className="fld">
                <label>Login PIN</label>
                <input
                  className="inp"
                  type="password"
                  maxLength={6}
                  value={pinValue}
                  onChange={(e) => setPinValue(e.target.value)}
                />
              </div>
              <div className="actions">
                <button className="btn ghost" onClick={() => setShowPinModal(false)}>
                  Cancel
                </button>
                <button
                  className="btn"
                  onClick={async () => {
                    await fetchWithAuth(`/api/admin/trainers/${t.id}/`, {
                      method: 'PATCH',
                      headers: { 'Content-Type': 'application/json' },
                      body: JSON.stringify({ pin: pinValue }),
                    });
                    setShowPinModal(false);
                    openTrainer(t.id);
                  }}
                >
                  Save PIN
                </button>
              </div>
            </div>
          </div>
        )}

        {/* Edit Profile Modal */}
        {showEditModal && (
          <div className="overlay" onClick={() => setShowEditModal(false)}>
            <div className="sheet" onClick={(e) => e.stopPropagation()} style={{ maxWidth: 520 }}>
              <h2>Edit Trainer Profile</h2>
              <form
                onSubmit={async (e) => {
                  e.preventDefault();
                  const trainerId = t.id;
                  const prevSelected = t;
                  const prevDetailCache = queryClient.getQueryData(['admin-trainer', String(trainerId)]);
                  const prevListCache = queryClient.getQueryData(['admin-trainers']);
                  const selectedCourseObj = coursesList.find(
                    (c) => String(c.id) === String(editForm.domain_id)
                  );
                  const nextName = editForm.name.trim();
                  const nextUsername = editForm.username.trim();
                  const payload = {
                    name: nextName,
                    ...(nextUsername && nextUsername !== (t.username || '') ? { username: nextUsername } : {}),
                    designation: editForm.designation.trim(),
                    department_name: editForm.department_name.trim(),
                    domain_id: editForm.domain_id ? parseInt(editForm.domain_id, 10) : null,
                    email: editForm.email.trim(),
                    phone: editForm.phone.trim(),
                    joined: editForm.joined || null,
                    experience: editForm.experience.trim() === '' ? null : editForm.experience.trim(),
                  };
                  const optimisticTrainer = {
                    ...t,
                    full_name: nextName || t.full_name,
                    username: nextUsername || t.username,
                    designation: payload.designation,
                    department_name: payload.department_name,
                    domain_id: payload.domain_id,
                    domain_name: selectedCourseObj ? selectedCourseObj.name : '',
                    email: payload.email,
                    phone: payload.phone,
                    joined: payload.joined,
                    experience:
                      payload.experience === null || Number.isNaN(Number(payload.experience))
                        ? null
                        : Number(payload.experience),
                  };

                  // Close modal & update UI + caches immediately (save runs in background)
                  setShowEditModal(false);
                  setSelectedTrainer(optimisticTrainer);
                  queryClient.setQueryData(['admin-trainer', String(trainerId)], optimisticTrainer);
                  queryClient.setQueryData(['admin-trainers'], (old) => {
                    const list = Array.isArray(old) ? old : old?.results;
                    if (!Array.isArray(list)) return old;
                    const next = list.map((item) => (item.id === trainerId ? optimisticTrainer : item));
                    return Array.isArray(old) ? next : { ...old, results: next };
                  });

                  try {
                    const updated = await fetchWithAuth(`/api/admin/trainers/${trainerId}/`, {
                      method: 'PATCH',
                      headers: { 'Content-Type': 'application/json' },
                      body: JSON.stringify(payload),
                    });
                    setSelectedTrainer(updated);
                    queryClient.setQueryData(['admin-trainer', String(trainerId)], updated);
                    queryClient.setQueryData(['admin-trainers'], (old) => {
                      const list = Array.isArray(old) ? old : old?.results;
                      if (!Array.isArray(list)) return old;
                      const next = list.map((item) => (item.id === trainerId ? updated : item));
                      return Array.isArray(old) ? next : { ...old, results: next };
                    });
                    queryClient.invalidateQueries({ queryKey: ['trainer-profile'] });
                  } catch (err) {
                    setSelectedTrainer(prevSelected);
                    queryClient.setQueryData(['admin-trainer', String(trainerId)], prevDetailCache);
                    queryClient.setQueryData(['admin-trainers'], prevListCache);
                    dialog.alert({
                      title: 'Update Failed',
                      message: err.message || 'Could not update trainer profile. Changes were reverted.',
                      tone: 'error',
                    });
                  }
                }}
              >
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))', gap: 12 }}>
                  <div className="fld">
                    <label>Full Name</label>
                    <input
                      className="inp"
                      required
                      value={editForm.name}
                      onChange={(e) => setEditForm((prev) => ({ ...prev, name: e.target.value }))}
                    />
                  </div>
                  <div className="fld">
                    <label>Login Username</label>
                    <input
                      className="inp"
                      required
                      autoComplete="off"
                      placeholder="e.g. jishnu"
                      value={editForm.username}
                      onChange={(e) => setEditForm((prev) => ({ ...prev, username: e.target.value }))}
                    />
                  </div>
                </div>
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))', gap: 12 }}>
                  <div className="fld">
                    <label>Designation</label>
                    <input
                      className="inp"
                      placeholder="e.g. Senior Trainer"
                      value={editForm.designation}
                      onChange={(e) => setEditForm((prev) => ({ ...prev, designation: e.target.value }))}
                    />
                  </div>
                  <div className="fld">
                    <label>Department</label>
                    <input
                      className="inp"
                      placeholder="e.g. Engineering"
                      value={editForm.department_name}
                      onChange={(e) => setEditForm((prev) => ({ ...prev, department_name: e.target.value }))}
                    />
                  </div>
                </div>
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))', gap: 12 }}>
                  <div className="fld">
                    <label>Course / Domain</label>
                    <select
                      className="inp"
                      value={editForm.domain_id}
                      onChange={(e) => setEditForm((prev) => ({ ...prev, domain_id: e.target.value }))}
                    >
                      <option value="">General / None</option>
                      {coursesList.map((c) => (
                        <option key={c.id} value={c.id}>
                          {c.name}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div className="fld">
                    <label>Joined Date</label>
                    <input
                      className="inp"
                      type="date"
                      value={editForm.joined}
                      onChange={(e) => setEditForm((prev) => ({ ...prev, joined: e.target.value }))}
                    />
                  </div>
                </div>
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))', gap: 12 }}>
                  <div className="fld">
                    <label>Company Email</label>
                    <input
                      className="inp"
                      type="email"
                      value={editForm.email}
                      onChange={(e) => setEditForm((prev) => ({ ...prev, email: e.target.value }))}
                    />
                  </div>
                  <div className="fld">
                    <label>Phone</label>
                    <input
                      className="inp"
                      value={editForm.phone}
                      onChange={(e) => setEditForm((prev) => ({ ...prev, phone: e.target.value }))}
                    />
                  </div>
                </div>
                <div className="fld">
                  <label>Experience (Years)</label>
                  <input
                    className="inp"
                    type="number"
                    min="0"
                    max="60"
                    step="0.5"
                    placeholder="e.g. 3"
                    value={editForm.experience}
                    onChange={(e) => setEditForm((prev) => ({ ...prev, experience: e.target.value }))}
                  />
                </div>
                <div className="actions">
                  <button
                    type="button"
                    className="btn ghost"
                    onClick={() => setShowEditModal(false)}
                  >
                    Cancel
                  </button>
                  <button type="submit" className="btn">
                    Save Changes
                  </button>
                </div>
              </form>
            </div>
          </div>
        )}
        {/* Add Task Modal */}
        {showTaskModal && (
          <div className="overlay" onClick={() => setShowTaskModal(false)}>
            <div className="sheet" onClick={(e) => e.stopPropagation()}>
              <h2>Add Task for {t.full_name}</h2>
              <p className="muted" style={{ marginBottom: 14 }}>
                Assign a new duty, project review, or deadline to this trainer.
              </p>
              <form onSubmit={handleCreateTask}>
                <div className="fld">
                  <label>Task Title *</label>
                  <input
                    className="inp"
                    required
                    placeholder="e.g. Conduct Mock Interviews"
                    value={taskData.title}
                    onChange={(e) => setTaskData({ ...taskData, title: e.target.value })}
                  />
                </div>
                <div className="fld">
                  <label>Description</label>
                  <textarea
                    className="inp"
                    rows={3}
                    placeholder="Provide details or guidelines..."
                    value={taskData.desc}
                    onChange={(e) => setTaskData({ ...taskData, desc: e.target.value })}
                  />
                </div>
                <div className="fld">
                  <label>Deadline</label>
                  <input
                    className="inp"
                    type="date"
                    value={taskData.deadline}
                    onChange={(e) => setTaskData({ ...taskData, deadline: e.target.value })}
                  />
                </div>
                <div className="actions">
                  <button type="button" className="btn ghost" onClick={() => setShowTaskModal(false)}>
                    Cancel
                  </button>
                  <button type="submit" className="btn">
                    Create Task
                  </button>
                </div>
              </form>
            </div>
          </div>
        )}

        {/* Update Experience Modal */}
        {showExpModal && (
          <div className="overlay" onClick={() => setShowExpModal(false)}>
            <div className="sheet" onClick={(e) => e.stopPropagation()}>
              <h2>Update Experience</h2>
              <p className="muted" style={{ marginBottom: 14 }}>
                Set years of professional teaching or industry experience.
              </p>
              <form onSubmit={handleSaveExperience}>
                <div className="fld">
                  <label>Years of Experience</label>
                  <input
                    className="inp"
                    type="number"
                    min="0"
                    max="50"
                    required
                    value={expValue}
                    onChange={(e) => setExpValue(e.target.value)}
                  />
                </div>
                <div className="actions">
                  <button type="button" className="btn ghost" onClick={() => setShowExpModal(false)}>
                    Cancel
                  </button>
                  <button type="submit" className="btn">
                    Save Experience
                  </button>
                </div>
              </form>
            </div>
          </div>
        )}

        {/* Change Trainer Password Modal */}
        {showPasswordModal && (
          <div className="overlay" onClick={() => setShowPasswordModal(false)}>
            <div className="sheet" onClick={(e) => e.stopPropagation()}>
              <h2>Reset Password for {t.full_name}</h2>
              <p className="muted" style={{ marginBottom: 14 }}>
                Enter a new password for username <b>{t.username}</b>.
              </p>
              <form onSubmit={handleSavePassword}>
                <div className="fld">
                  <label>New Password</label>
                  <input
                    className="inp"
                    type="password"
                    required
                    placeholder="Enter new password"
                    value={newPassword}
                    onChange={(e) => setNewPassword(e.target.value)}
                  />
                </div>
                <div className="actions">
                  <button type="button" className="btn ghost" onClick={() => setShowPasswordModal(false)}>
                    Cancel
                  </button>
                  <button type="submit" className="btn">
                    Update Password
                  </button>
                </div>
              </form>
            </div>
          </div>
        )}
      </Layout>
    );
  }

  // Trainers List Screen (name-based search)
  const filtered = trainers.filter((t) =>
    matchesNameQuery(search, getDisplayName(t), `${t.first_name || ''} ${t.last_name || ''}`.trim())
  );

  return (
    <Layout activeTab="trainers">
      {/* Page Header */}
      <div className="head">
        <div>
          <h1>Trainers</h1>
          <p>
            {trainers.length} {trainers.length === 1 ? 'trainer' : 'trainers'} teaching across courses.
            Select a trainer to open their profile.
          </p>
        </div>
        <div style={{ display: 'flex', gap: '10px' }}>
          <button className="btn" onClick={() => setShowAddModal(true)}>
            <svg className="i" viewBox="0 0 24 24" style={{ width: 16, height: 16 }}>
              <path d="M12 5v14M5 12h14" />
            </svg>
            <span>Add Trainer</span>
          </button>
        </div>
      </div>

      {/* Filter / Search Bar */}
      <div style={{ marginBottom: '18px', maxWidth: '360px' }}>
        <input
          className="inp"
          type="search"
          placeholder="Filter trainers by name or domain..."
          value={search}
          onChange={(e) => setSearch(e.target.value)}
        />
      </div>

      {loading ? (
        <LoadingSpinner label="Loading trainers..." />
      ) : error ? (
        <div className="empty" style={{ color: 'var(--bad)' }}>
          {error}
        </div>
      ) : filtered.length === 0 ? (
        <div className="card empty">No trainers match your search.</div>
      ) : (
        <div className="cards">
          {filtered.map((t) => (
            <article
              className="card pcard clk"
              key={t.id}
              onClick={() => openTrainer(t.id)}
            >
              <div className="top2">
                <span className="av lg" style={{ '--h': t.hue }}>
                  {t.initials}
                </span>
                <div className="nm">
                  <h3>
                    <button
                      className="namebtn"
                      onClick={(e) => {
                        e.stopPropagation();
                        openTrainer(t.id);
                      }}
                      aria-label={`Open profile: ${t.full_name}`}
                    >
                      {t.full_name}
                    </button>
                  </h3>
                  {t.designation && <div className="small muted">{t.designation}</div>}
                  <span className="pill">{t.domain_name || 'General'}</span>
                </div>
              </div>

              <dl>
                <dt>Students</dt>
                <dd>{t.students_count || 0}</dd>

                <dt>Open tasks</dt>
                <dd>{t.open_tasks_count || 0}</dd>

                <dt>Company mail</dt>
                <dd>{t.email || 'Not added'}</dd>

                <dt>Joined</dt>
                <dd>{t.joined || 'Not added'}</dd>
              </dl>

              <div className="foot" onClick={(e) => e.stopPropagation()}>
                <Link to={`/syllabus?domain=${t.domain}`} className="btn ghost sm">
                  Syllabus
                </Link>
                <button
                  className="iconbtn"
                  onClick={() => handleDelete(t.id, t.full_name)}
                  title="Delete trainer"
                >
                  <svg className="i" viewBox="0 0 24 24">
                    <path d="M4 7h16M10 3h4M6 7l1 13h10l1-13M10 11v6M14 11v6" />
                  </svg>
                </button>
              </div>
            </article>
          ))}
        </div>
      )}

      {/* Add Trainer Modal */}
      {showAddModal && (
        <div className="overlay" onClick={() => setShowAddModal(false)}>
          <div className="sheet" onClick={(e) => e.stopPropagation()} style={{ maxWidth: 520 }}>
            <h2>Add New Trainer</h2>
            <form onSubmit={handleCreateTrainer} autoComplete="off">
              <div className="fld">
                <label>Full Name</label>
                <input
                  className="inp"
                  name="trainer_full_name"
                  autoComplete="off"
                  placeholder="Enter full name"
                  value={formData.name}
                  onChange={(e) => setFormData({ ...formData, name: e.target.value })}
                  required
                />
              </div>

              <div className="fld">
                <label>Username</label>
                <input
                  className="inp"
                  name="trainer_username"
                  autoComplete="off"
                  placeholder="Enter username"
                  value={formData.username}
                  onChange={(e) => setFormData({ ...formData, username: e.target.value })}
                  required
                />
              </div>

              <div className="fld">
                <label>Email Address</label>
                <input
                  className="inp"
                  type="email"
                  name="trainer_email"
                  autoComplete="off"
                  placeholder="Enter email address"
                  value={formData.email}
                  onChange={(e) => setFormData({ ...formData, email: e.target.value })}
                  required
                />
              </div>

              <div className="fld">
                <label>Password (Optional)</label>
                <input
                  className="inp"
                  type="password"
                  name="trainer_password"
                  autoComplete="new-password"
                  placeholder="Enter password (optional)"
                  value={formData.password}
                  onChange={(e) => setFormData({ ...formData, password: e.target.value })}
                />
              </div>

              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))', gap: 12 }}>
                <div className="fld">
                  <label>Designation</label>
                  <input
                    className="inp"
                    placeholder="Enter designation"
                    value={formData.designation}
                    onChange={(e) => setFormData({ ...formData, designation: e.target.value })}
                  />
                </div>
                <div className="fld">
                  <label>Department</label>
                  <input
                    className="inp"
                    placeholder="e.g. Engineering"
                    value={formData.department_name}
                    onChange={(e) => setFormData({ ...formData, department_name: e.target.value })}
                  />
                </div>
              </div>

              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))', gap: 12 }}>
                <div className="fld">
                  <label>Course / Domain</label>
                  <select
                    className="inp"
                    value={formData.domain_id}
                    onChange={(e) => setFormData({ ...formData, domain_id: e.target.value })}
                  >
                    <option value="">General / None</option>
                    {coursesList.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.name}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="fld">
                  <label>Joined Date</label>
                  <input
                    className="inp"
                    type="date"
                    value={formData.joined}
                    onChange={(e) => setFormData({ ...formData, joined: e.target.value })}
                  />
                </div>
              </div>

              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))', gap: 12 }}>
                <div className="fld">
                  <label>Phone (Optional)</label>
                  <input
                    className="inp"
                    placeholder="Enter phone number"
                    value={formData.phone}
                    onChange={(e) => setFormData({ ...formData, phone: e.target.value })}
                  />
                </div>
                <div className="fld">
                  <label>Experience (Years)</label>
                  <input
                    className="inp"
                    type="number"
                    min="0"
                    max="60"
                    step="0.5"
                    placeholder="e.g. 3"
                    value={formData.experience}
                    onChange={(e) => setFormData({ ...formData, experience: e.target.value })}
                  />
                </div>
              </div>

              <div className="actions">
                <button type="button" className="btn ghost" onClick={() => setShowAddModal(false)}>
                  Cancel
                </button>
                <button type="submit" className="btn">
                  Save Trainer
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </Layout>
  );
}
