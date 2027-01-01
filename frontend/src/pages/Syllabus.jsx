import React, { useEffect, useState } from 'react';
import { useSearchParams, useNavigate, Link } from 'react-router-dom';
import { useQueryClient } from '@tanstack/react-query';
import Layout from '../components/Layout';
import { Trash2, FileText, Upload, Pencil } from 'lucide-react';

import { fetchWithAuth } from '../api';
import { useAuth } from '../context/AuthContext';
import { useDialog } from '../context/DialogContext';
import { useCourses, useSyllabus } from '../hooks/useQueries';

const API_BASE = (import.meta.env.VITE_API_BASE_URL || '').replace(/\/+$/, '');

export default function Syllabus() {
  const { user } = useAuth();
  const queryClient = useQueryClient();
  const dialog = useDialog();
  const isTrainer = (user?.role || '').toLowerCase() === 'trainer' || (user?.role || '').toLowerCase() === 'mentor';

  const [searchParams, setSearchParams] = useSearchParams();
  const navigate = useNavigate();

  const [selectedCourseId, setSelectedCourseId] = useState(searchParams.get('domain') || '');
  const [selectedDuration, setSelectedDuration] = useState(searchParams.get('duration') || '6');
  const [modules, setModules] = useState([]);
  const [error, setError] = useState('');
  const [draggedIdx, setDraggedIdx] = useState(null);

  const { data: courses = [], isLoading: loading, error: coursesError } = useCourses();
  const {
    data: queriedModules,
    isLoading: modulesLoading,
    error: modulesError,
  } = useSyllabus(selectedCourseId, selectedDuration);

  // Add / Edit Module Modal
  const [showAddModal, setShowAddModal] = useState(false);
  const [editingModuleId, setEditingModuleId] = useState(null);
  const [newModule, setNewModule] = useState({
    title: '',
    weeks: 4,
    order: 1,
    topicsText: '',
    pdfFile: null,
  });
  const [uploadingPdfId, setUploadingPdfId] = useState(null);
  const [submitting, setSubmitting] = useState(false);

  // Add Custom Month Track Modal
  const [showCustomDurationModal, setShowCustomDurationModal] = useState(false);
  const [customMonthsInput, setCustomMonthsInput] = useState('');
  const [creatingDuration, setCreatingDuration] = useState(false);

  // 1. Initialize selected course when courses load
  useEffect(() => {
    if (courses.length > 0 && !selectedCourseId) {
      const paramDomain = searchParams.get('domain');
      const matched = courses.find((c) => String(c.id) === String(paramDomain));
      setSelectedCourseId(matched ? String(matched.id) : String(courses[0].id));
    }
  }, [courses, selectedCourseId, searchParams]);

  // 2. Sync queried modules & URL params
  useEffect(() => {
    if (queriedModules) {
      setModules(queriedModules);
    }
  }, [queriedModules]);

  useEffect(() => {
    if (coursesError) setError(coursesError.message || 'Failed to load courses');
    else if (modulesError) setError(modulesError.message || 'Failed to load syllabus modules');
  }, [coursesError, modulesError]);

  useEffect(() => {
    if (selectedCourseId) {
      setSearchParams({ domain: selectedCourseId, duration: selectedDuration });
    }
  }, [selectedCourseId, selectedDuration, setSearchParams]);

  const loadModules = (courseId, duration) => {
    if (!courseId) return;
    queryClient.invalidateQueries({
      queryKey: ['syllabus', String(courseId), String(duration)],
    });
  };

  // 3. Toggle module completion (instant optimistic + cache sync)
  const handleToggleModule = async (moduleId) => {
    const prevModules = modules;
    const nextModules = modules.map((m) => (m.id === moduleId ? { ...m, is_done: !m.is_done } : m));
    setModules(nextModules);
    queryClient.setQueryData(['syllabus', String(selectedCourseId), String(selectedDuration)], nextModules);
    try {
      await fetchWithAuth(`/api/admin/syllabus/${moduleId}/toggle/`, {
        method: 'POST',
      });
    } catch (err) {
      setModules(prevModules);
      queryClient.setQueryData(['syllabus', String(selectedCourseId), String(selectedDuration)], prevModules);
      alert(err.message || 'Failed to update module status');
    }
  };

  // Delete module from master curriculum (instant optimistic + cache sync)
  const handleDeleteModule = async (moduleId, title) => {
    const ok = await dialog.confirm({
      title: 'Delete Module',
      message: `Delete module "${title}" from the master course syllabus?`,
      confirmText: 'Delete',
      danger: true,
    });
    if (!ok) return;
    const prevModules = modules;
    const nextModules = modules.filter((m) => m.id !== moduleId);
    setModules(nextModules);
    queryClient.setQueryData(['syllabus', String(selectedCourseId), String(selectedDuration)], nextModules);
    try {
      await fetchWithAuth(`/api/admin/syllabus/${moduleId}/`, {
        method: 'DELETE',
      });
    } catch (err) {
      setModules(prevModules);
      queryClient.setQueryData(['syllabus', String(selectedCourseId), String(selectedDuration)], prevModules);
      alert(err.message || 'Failed to delete module');
    }
  };

  // Drag and drop for master syllabus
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
    const [moved] = reordered.splice(draggedIdx, 1);
    reordered.splice(targetIdx, 0, moved);

    setModules(reordered);
    setDraggedIdx(null);

    // Save sort_order for each module
    try {
      await Promise.all(
        reordered.map((m, idx) =>
          fetchWithAuth(`/api/admin/syllabus/${m.id}/`, {
            method: 'PATCH',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ order: idx + 1 }),
          })
        )
      );
    } catch (err) {
      console.error('Failed to save master reorder:', err);
    }
  };


  const openAddModal = () => {
    setEditingModuleId(null);
    setNewModule({ title: '', weeks: 4, order: modules.length + 1, topicsText: '', pdfFile: null });
    setShowAddModal(true);
  };

  const openEditModal = (m) => {
    const topicsStr = Array.isArray(m.topics)
      ? m.topics.map((t) => t.title || t).filter(Boolean).join(', ')
      : '';
    setEditingModuleId(m.id);
    setNewModule({
      title: m.title || '',
      weeks: m.weeks || 4,
      order: m.order || 1,
      topicsText: topicsStr,
      pdfFile: null,
    });
    setShowAddModal(true);
  };

  // 4. Add or Edit module (optimistic + background sync)
  const handleSaveModule = async (e) => {
    e.preventDefault();
    if (!newModule.title.trim()) {
      alert('Module title is required');
      return;
    }
    const topicsList = newModule.topicsText
      ? newModule.topicsText.split(',').map((t) => t.trim()).filter(Boolean)
      : [];
    const formData = new FormData();
    formData.append('domain', String(parseInt(selectedCourseId)));
    formData.append('course_id', String(parseInt(selectedCourseId)));
    formData.append('duration_months', String(parseInt(selectedDuration)));
    formData.append('title', newModule.title.trim());
    formData.append('weeks', String(parseInt(newModule.weeks) || 4));
    formData.append('order', String(parseInt(newModule.order) || (modules.length + 1)));
    formData.append('topics', JSON.stringify(topicsList));
    if (newModule.pdfFile) {
      formData.append('pdf_file', newModule.pdfFile);
    }

    const prevModules = modules;
    const isEditing = Boolean(editingModuleId);
    const targetId = editingModuleId;

    if (isEditing) {
      setModules((prev) =>
        prev.map((m) =>
          m.id === targetId
            ? {
                ...m,
                title: newModule.title.trim(),
                weeks: parseInt(newModule.weeks) || 4,
                order: parseInt(newModule.order) || m.order,
                topics: topicsList.map((t, idx) => ({ id: `${targetId}-t-${idx}`, title: t })),
              }
            : m
        )
      );
    } else {
      const tempId = `temp-${Date.now()}`;
      const optimisticModule = {
        id: tempId,
        title: newModule.title.trim(),
        weeks: parseInt(newModule.weeks) || 4,
        order: parseInt(newModule.order) || (modules.length + 1),
        topics: topicsList,
        is_done: false,
        pdf_url: null,
      };
      setModules((prev) => [...prev, optimisticModule]);
    }

    setShowAddModal(false);
    setEditingModuleId(null);
    setNewModule({ title: '', weeks: 4, order: modules.length + 2, topicsText: '', pdfFile: null });
    setSubmitting(true);

    try {
      await fetchWithAuth(isEditing ? `/api/admin/syllabus/${targetId}/` : '/api/admin/syllabus/', {
        method: isEditing ? 'PATCH' : 'POST',
        body: formData,
      });
      loadModules(selectedCourseId, selectedDuration, true);
    } catch (err) {
      setModules(prevModules);
      alert(err.message || (isEditing ? 'Failed to update module' : 'Failed to add module'));
    } finally {
      setSubmitting(false);
    }
  };

  const handleUploadModulePdf = async (moduleId, file) => {
    if (!file) return;
    setUploadingPdfId(moduleId);
    try {
      const formData = new FormData();
      formData.append('pdf_file', file);
      await fetchWithAuth(`/api/admin/syllabus/${moduleId}/`, {
        method: 'PATCH',
        body: formData,
      });
      loadModules(selectedCourseId, selectedDuration, true);
    } catch (err) {
      alert(err.message || 'Failed to upload PDF');
    } finally {
      setUploadingPdfId(null);
    }
  };

  const currentCourse = courses.find((c) => String(c.id) === String(selectedCourseId));
  const durationOptions = Array.from(
    new Set([
      6,
      3,
      ...((currentCourse?.durations || []).map((d) => Number(d.months)).filter((n) => n > 0)),
      ...(Number(selectedDuration) > 0 ? [Number(selectedDuration)] : []),
    ])
  )
    .sort((a, b) => a - b)
    .map(String);

  const handleCreateCustomDuration = async (e) => {
    e.preventDefault();
    const monthsNum = parseInt(customMonthsInput, 10);
    if (Number.isNaN(monthsNum) || monthsNum < 1 || monthsNum > 36) {
      dialog.alert({
        title: 'Invalid Duration',
        message: 'Please enter a whole number of months between 1 and 36.',
        tone: 'error',
      });
      return;
    }
    if (!selectedCourseId) return;

    setCreatingDuration(true);
    try {
      const created = await fetchWithAuth(`/api/admin/courses/${selectedCourseId}/durations/`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ months: monthsNum }),
      });

      queryClient.setQueryData(['courses'], (old) => {
        if (!Array.isArray(old)) return old;
        return old.map((c) => {
          if (String(c.id) !== String(selectedCourseId)) return c;
          const existing = Array.isArray(c.durations) ? c.durations : [];
          if (existing.some((d) => Number(d.months) === monthsNum)) return c;
          return {
            ...c,
            durations: [...existing, { id: created.id, months: created.months, fee_amount: null, syllabus_doc_url: '' }].sort(
              (a, b) => a.months - b.months
            ),
          };
        });
      });
      queryClient.invalidateQueries({ queryKey: ['courses'] });
      setSelectedDuration(String(monthsNum));
      setCustomMonthsInput('');
      setShowCustomDurationModal(false);
    } catch (err) {
      dialog.alert({
        title: 'Could Not Add Track',
        message: err.message || 'Failed to create custom month track.',
        tone: 'error',
      });
    } finally {
      setCreatingDuration(false);
    }
  };
  const completedCount = modules.filter((m) => m.is_done).length;
  const progressPercent = modules.length > 0 ? Math.round((completedCount / modules.length) * 100) : 0;

  return (
    <Layout activeTab="syllabus">
      {/* Top Banner */}
      <section className="banner" style={{ marginBottom: '24px' }}>
        <div className="txt">
          <div className="date">Curriculum & Course Tracks</div>
          <h1>Course Syllabus & Modules</h1>
          <p>Explore, customize, and track syllabus completion progress across all course offerings.</p>
        </div>
      </section>

      {/* Course Selection & Overview */}
      <div className="card" style={{ padding: '20px', marginBottom: '24px' }}>
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '16px' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '14px', flexWrap: 'wrap' }}>
            <div>
              <label style={{ display: 'block', fontSize: '12px', fontWeight: 600, color: 'var(--muted)', marginBottom: '4px' }}>
                SELECT COURSE
              </label>
              <select
                className="inp"
                style={{ minWidth: 0, width: '100%', maxWidth: '300px', fontWeight: 600 }}
                value={selectedCourseId}
                onChange={(e) => setSelectedCourseId(e.target.value)}
              >
                {courses.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name} ({c.category || 'Development'})
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label style={{ display: 'block', fontSize: '12px', fontWeight: 600, color: 'var(--muted)', marginBottom: '4px' }}>
                TRACK DURATION
              </label>
              <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
                <div className="tabs" style={{ margin: 0, flexWrap: 'wrap' }}>
                  {durationOptions.map((m) => (
                    <button
                      key={m}
                      role="tab"
                      aria-selected={selectedDuration === m}
                      onClick={() => setSelectedDuration(m)}
                    >
                      {m} {m === '1' ? 'Month' : 'Months'}
                    </button>
                  ))}
                </div>
                <button
                  type="button"
                  className="btn ghost sm"
                  onClick={() => {
                    setCustomMonthsInput('');
                    setShowCustomDurationModal(true);
                  }}
                >
                  + Custom Month
                </button>
              </div>
            </div>
          </div>

          <button className="btn sm" onClick={openAddModal}>
            + Add Syllabus Module
          </button>
        </div>

        {/* Course Summary Stats */}
        {currentCourse && (
          <div style={{ marginTop: '20px', paddingTop: '16px', borderTop: '1px solid var(--border)' }}>
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 10 }}>
              <div>
                <b style={{ fontSize: '16px' }}>{currentCourse.name}</b>
                <span className="pill" style={{ marginLeft: '10px' }}>{selectedDuration} Months Track</span>
              </div>
              <span className="small muted">
                <b>{modules.length}</b> Master Modules ({modules.reduce((sum, m) => sum + (Number(m.weeks) || 0), 0)} Total Weeks)
              </span>
            </div>
          </div>
        )}
      </div>

      {/* Modules List */}
      <section className="card" style={{ padding: '20px' }}>
        <div className="cardhead" style={{ marginBottom: '16px' }}>
          <h2>Modules ({modules.length})</h2>
          <span className="pill" style={{ background: 'var(--surface-2)', color: 'var(--muted)' }}>
            Master Course Curriculum
          </span>
        </div>

        {modulesLoading ? (
          <div style={{ padding: '30px', textAlign: 'center', color: 'var(--muted)' }}>
            Loading syllabus modules...
          </div>
        ) : modules.length > 0 ? (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
            {modules.map((m, idx) => {
              const topics = Array.isArray(m.topics) ? m.topics : [];
              return (
                <div
                  key={m.id}
                  draggable
                  onDragStart={(e) => handleDragStart(e, idx)}
                  onDragOver={handleDragOver}
                  onDrop={(e) => handleDrop(e, idx)}
                  className="trow"
                  style={{
                    padding: '16px 18px',
                    borderLeft: '4px solid #6366f1',
                    borderRadius: '8px',
                    display: 'flex',
                    alignItems: 'flex-start',
                    justifyContent: 'space-between',
                    gap: '16px',
                    cursor: 'grab',
                    opacity: draggedIdx === idx ? 0.4 : 1,
                    transition: 'all 0.2s',
                  }}
                >
                  <div title="Drag to reorder" style={{ color: 'var(--muted)', fontSize: 18, cursor: 'grab', userSelect: 'none', paddingTop: 2 }}>
                    ⠿
                  </div>
                  <div style={{ flex: 1 }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '10px', flexWrap: 'wrap' }}>
                      <span className="pill" style={{ fontWeight: 700, fontSize: '11px', background: '#f3f4f6' }}>
                        Module {idx + 1}
                      </span>
                      <b style={{ fontSize: '15px' }}>{m.title}</b>
                      {m.weeks && (
                        <span className="small muted">⏱ {m.weeks} {m.weeks === 1 ? 'Week' : 'Weeks'}</span>
                      )}
                    </div>


                    {/* Topics Checklist */}
                    {topics.length > 0 ? (
                      <div style={{ marginTop: '10px', paddingLeft: '4px' }}>
                        <div style={{ fontSize: '12px', fontWeight: 600, color: 'var(--muted)', marginBottom: '4px' }}>
                          Topics & Practical Areas:
                        </div>
                        <div style={{ display: 'flex', flexWrap: 'wrap', gap: '8px' }}>
                          {topics.map((t, tIdx) => (
                            <span
                              key={t.id || tIdx}
                              style={{
                                display: 'inline-flex',
                                alignItems: 'center',
                                gap: '4px',
                                background: '#f9fafb',
                                border: '1px solid #e5e7eb',
                                padding: '4px 10px',
                                borderRadius: '6px',
                                fontSize: '12px',
                                color: '#374151',
                              }}
                            >
                              <span style={{ color: '#10b981', fontWeight: 'bold' }}>•</span>
                              {t.title || t}
                            </span>
                          ))}
                        </div>
                      </div>
                    ) : (
                      <p className="small muted" style={{ marginTop: '6px' }}>
                        Core module topics and laboratory exercises.
                      </p>
                    )}
                  </div>

                  {/* Actions (PDF + Admin Delete) */}
                  <div style={{ display: 'flex', alignItems: 'center', gap: '8px', alignSelf: 'center', flexWrap: 'wrap' }}>
                    {(m.pdf_url || m.doc_url) && (
                      <a
                        href={(m.pdf_url || m.doc_url).startsWith('http') ? (m.pdf_url || m.doc_url) : `${API_BASE}${m.pdf_url || m.doc_url}`}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="btn ghost sm"
                        style={{ textDecoration: 'none', color: '#4338ca', borderColor: '#c7d2fe', background: '#eef2ff' }}
                        onClick={(e) => e.stopPropagation()}
                      >
                        <span style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}>
                          <FileText size={13} /> View PDF
                        </span>
                      </a>
                    )}
                    <button
                      type="button"
                      className="btn ghost sm"
                      style={{ cursor: 'pointer' }}
                      onClick={(e) => {
                        e.stopPropagation();
                        openEditModal(m);
                      }}
                      title="Edit syllabus module"
                    >
                      <span style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}>
                        <Pencil size={13} /> Edit
                      </span>
                    </button>
                    <label
                      className="btn ghost sm"
                      style={{ cursor: 'pointer', margin: 0 }}
                      onClick={(e) => e.stopPropagation()}
                      title={m.pdf_url ? 'Replace module PDF' : 'Upload module PDF'}
                    >
                      <span style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}>
                        <Upload size={13} /> {uploadingPdfId === m.id ? 'Uploading...' : (m.pdf_url ? 'Replace PDF' : 'Add PDF')}
                      </span>
                      <input
                        type="file"
                        accept=".pdf,application/pdf"
                        style={{ display: 'none' }}
                        onChange={(e) => {
                          const file = e.target.files?.[0];
                          if (file) handleUploadModulePdf(m.id, file);
                          e.target.value = '';
                        }}
                      />
                    </label>
                    <button
                      className="btn ghost sm"
                      style={{ color: 'var(--bad)', borderColor: 'var(--line)', cursor: 'pointer' }}
                      onClick={() => handleDeleteModule(m.id, m.title)}
                      title="Delete from master curriculum"
                    >
                      <span style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}><Trash2 size={13} /> Delete</span>
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        ) : (
          <div className="empty" style={{ padding: '36px' }}>
            No modules added for this course duration yet. Click <b>+ Add Syllabus Module</b> above to create one.
          </div>
        )}
      </section>

      {/* ADD / EDIT MODULE MODAL */}
      {showAddModal && (
        <div className="overlay" onClick={() => setShowAddModal(false)}>
          <div className="sheet" onClick={(e) => e.stopPropagation()}>
            <h2>{editingModuleId ? 'Edit Syllabus Module' : 'Add Syllabus Module'}</h2>
            <p className="small muted" style={{ marginBottom: '16px' }}>
              {editingModuleId ? 'Update module details for' : 'Add a new module to'} {currentCourse?.name || 'Course'} ({selectedDuration} Months Track).
            </p>
            <form onSubmit={handleSaveModule}>
              <div className="fld">
                <label>Module Title *</label>
                <input
                  className="inp"
                  required
                  placeholder="e.g. Advanced State Management & Redux"
                  value={newModule.title}
                  onChange={(e) => setNewModule({ ...newModule, title: e.target.value })}
                />
              </div>

              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '12px' }}>
                <div className="fld">
                  <label>Duration (Weeks)</label>
                  <input
                    type="number"
                    min="1"
                    max="12"
                    className="inp"
                    value={newModule.weeks}
                    onChange={(e) => setNewModule({ ...newModule, weeks: e.target.value })}
                  />
                </div>
                <div className="fld">
                  <label>Sort Order</label>
                  <input
                    type="number"
                    min="1"
                    className="inp"
                    value={newModule.order}
                    onChange={(e) => setNewModule({ ...newModule, order: e.target.value })}
                  />
                </div>
              </div>

              <div className="fld" style={{ marginTop: '12px' }}>
                <label>Topics & Practical Focus (Comma-separated)</label>
                <textarea
                  className="inp"
                  rows={2}
                  placeholder="e.g. Models & Migrations, Views & URL Routing, Admin Customization"
                  value={newModule.topicsText}
                  onChange={(e) => setNewModule({ ...newModule, topicsText: e.target.value })}
                />
              </div>

              <div className="fld" style={{ marginTop: '12px' }}>
                <label>Module PDF (Optional)</label>
                <input
                  type="file"
                  accept=".pdf,application/pdf"
                  className="inp"
                  style={{ padding: '8px 10px' }}
                  onChange={(e) => setNewModule({ ...newModule, pdfFile: e.target.files?.[0] || null })}
                />
              </div>

              <div className="actions" style={{ marginTop: '20px' }}>
                <button type="button" className="btn ghost" onClick={() => setShowAddModal(false)} disabled={submitting}>
                  Cancel
                </button>
                <button type="submit" className="btn" disabled={submitting}>
                  {submitting ? 'Saving...' : (editingModuleId ? 'Save Changes' : 'Add Module')}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {showCustomDurationModal && (
        <div className="overlay" onClick={() => !creatingDuration && setShowCustomDurationModal(false)}>
          <div className="sheet" onClick={(e) => e.stopPropagation()} style={{ maxWidth: 400 }}>
            <h2>Add Custom Month Track</h2>
            <p className="small muted" style={{ marginBottom: 14 }}>
              Create a custom syllabus duration (e.g. 1, 2, 4, 9, or 12 months) for <b>{currentCourse?.name || 'this course'}</b>.
              Course fee stays empty until you set it.
            </p>
            <form onSubmit={handleCreateCustomDuration}>
              <div className="fld">
                <label>Duration (Months, 1–36)</label>
                <input
                  type="number"
                  min="1"
                  max="36"
                  required
                  className="inp"
                  placeholder="e.g. 4"
                  value={customMonthsInput}
                  onChange={(e) => setCustomMonthsInput(e.target.value)}
                  autoFocus
                />
              </div>
              <div className="actions" style={{ marginTop: 18 }}>
                <button
                  type="button"
                  className="btn ghost"
                  onClick={() => setShowCustomDurationModal(false)}
                  disabled={creatingDuration}
                >
                  Cancel
                </button>
                <button type="submit" className="btn" disabled={creatingDuration}>
                  {creatingDuration ? 'Adding...' : 'Create Track'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </Layout>
  );
}
