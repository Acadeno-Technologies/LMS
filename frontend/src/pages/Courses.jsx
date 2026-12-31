import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useQueryClient } from '@tanstack/react-query';
import Layout from '../components/Layout';
import { fetchWithAuth } from '../api';
import { useCourses } from '../hooks/useQueries';
import { matchesNameQuery } from '../utils/search';

export default function Courses() {
  const queryClient = useQueryClient();
  const [searchTerm, setSearchTerm] = useState('');
  const [selectedCategory, setSelectedCategory] = useState('all');

  // Add Course Modal
  const [showAddModal, setShowAddModal] = useState(false);
  const [newCourse, setNewCourse] = useState({
    name: '',
    category: 'Development',
    description: '',
    duration_months: 6,
    fee_amount: 45000,
  });
  const [submitting, setSubmitting] = useState(false);

  const navigate = useNavigate();

  const { data: courses = [], isLoading: loading } = useCourses();

  const loadCourses = () => {
    queryClient.invalidateQueries({ queryKey: ['courses'] });
  };

  const handleCreateCourse = async (e) => {
    e.preventDefault();
    if (!newCourse.name.trim()) {
      alert('Course name is required');
      return;
    }
    setSubmitting(true);
    try {
      await fetchWithAuth('/api/admin/courses/', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: newCourse.name.trim(),
          category: newCourse.category,
          description: newCourse.description.trim(),
        }),
      });
      alert('Course created successfully!');
      setShowAddModal(false);
      setNewCourse({ name: '', category: 'Development', description: '', duration_months: 6, fee_amount: 45000 });
      loadCourses();
    } catch (err) {
      alert(err.message || 'Failed to create course');
    } finally {
      setSubmitting(false);
    }
  };

  // Filter courses by name and category
  const filteredCourses = courses.filter((c) => {
    const matchesSearch = matchesNameQuery(searchTerm, c.name);
    const matchesCategory =
      selectedCategory === 'all' ||
      (c.category && c.category.toLowerCase() === selectedCategory.toLowerCase());
    return matchesSearch && matchesCategory;
  });

  const categories = ['all', 'Development', 'Technology'];

  return (
    <Layout activeTab="course-studio">
      {/* Top Banner */}
      <section className="banner" style={{ marginBottom: '24px' }}>
        <div className="txt">
          <div className="date">Acadeno Course Catalog & Studio</div>
          <h1>Courses & Learning Tracks</h1>
          <p>
            Browse all technical courses (Python, AI/ML, Full Stack, Data Analytics). Click any course to open its full syllabus and modules.
          </p>
        </div>
      </section>

      {/* Control Bar: Search, Category Filters, Add Course */}
      <div className="card" style={{ padding: '18px 20px', marginBottom: '24px' }}>
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '16px' }}>
          {/* Search Input */}
          <div style={{ display: 'flex', alignItems: 'center', gap: '12px', flex: '1 1 220px', minWidth: 0, maxWidth: '420px' }}>
            <input
              type="text"
              className="inp"
              style={{ width: '100%', padding: '10px 14px' }}
              placeholder="Search courses (e.g. Python, AI ML, React)..."
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
            />
          </div>

          {/* Category Tabs */}
          <div className="tabs" style={{ margin: 0 }}>
            {categories.map((cat) => (
              <button
                key={cat}
                role="tab"
                aria-selected={selectedCategory === cat}
                onClick={() => setSelectedCategory(cat)}
              >
                {cat === 'all' ? 'All Courses' : cat}
              </button>
            ))}
          </div>

          {/* Action Button */}
          <button className="btn sm" onClick={() => setShowAddModal(true)}>
            + Add New Course
          </button>
        </div>
      </div>

      {/* Courses Grid */}
      {loading ? (
        <div style={{ padding: '40px', textAlign: 'center', color: 'var(--muted)' }}>
          Loading course catalog...
        </div>
      ) : filteredCourses.length > 0 ? (
        <div
          style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(auto-fill, minmax(320px, 1fr))',
            gap: '20px',
          }}
        >
          {filteredCourses.map((c) => {
            const durations = c.durations || [];
            const trainers = c.trainers || [];
            return (
              <div
                key={c.id}
                className="card"
                style={{
                  padding: '22px',
                  display: 'flex',
                  flexDirection: 'column',
                  justifyContent: 'space-between',
                  borderRadius: '12px',
                  transition: 'transform 0.15s ease, box-shadow 0.15s ease',
                  cursor: 'pointer',
                  border: '1px solid var(--border)',
                }}
                onClick={() => navigate(`/syllabus?domain=${c.id}`)}
                title={`Click to view syllabus for ${c.name}`}
              >
                <div>
                  {/* Category Pill & Status */}
                  <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '10px' }}>
                    <span className="pill" style={{ background: '#e0e7ff', color: '#4338ca', fontWeight: 600 }}>
                      {c.category || 'Development'}
                    </span>
                    <span className="small muted">
                      {c.students_count || 0} {(c.students_count === 1) ? 'Student' : 'Students'}
                    </span>
                  </div>

                  {/* Course Title */}
                  <h3 style={{ fontSize: '18px', margin: '0 0 8px 0', color: 'var(--text, #111827)' }}>
                    {c.name}
                  </h3>

                  {/* Course Description */}
                  <p style={{ fontSize: '13px', color: 'var(--muted)', margin: '0 0 16px 0', lineHeight: 1.5, minHeight: '40px' }}>
                    {c.description || 'Comprehensive curriculum with hands-on projects, industry mentoring, and real-world tools.'}
                  </p>

                  {/* Durations Available */}
                  <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap', marginBottom: '14px' }}>
                    {durations.length > 0 ? (
                      durations.map((d) => (
                        <span
                          key={d.id}
                          className="pill"
                          style={{ background: '#f3f4f6', color: '#374151', fontSize: '11px' }}
                        >
                          ⏱ {d.months} Months Track
                        </span>
                      ))
                    ) : (
                      <span className="pill" style={{ background: '#f3f4f6', color: '#374151', fontSize: '11px' }}>
                        ⏱ 6 Months Track
                      </span>
                    )}
                  </div>

                  {/* Assigned Trainers */}
                  <div style={{ fontSize: '12px', color: 'var(--muted)', marginBottom: '14px' }}>
                    <b>Trainers: </b>
                    {trainers.length > 0 ? trainers.join(', ') : 'Arathy (Lead Trainer)'}
                  </div>

                  {/* Syllabus Progress */}
                  <div style={{ marginBottom: '16px' }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '12px', marginBottom: '6px' }}>
                      <span className="muted">Syllabus Progress</span>
                      <b>{c.syllabus_modules_count || 0} Modules ({c.syllabus_progress || 0}%)</b>
                    </div>
                    <div className="bar" style={{ height: '6px', background: '#e5e7eb', borderRadius: '3px', overflow: 'hidden' }}>
                      <i style={{ width: `${c.syllabus_progress || 0}%`, background: '#6366f1', display: 'block', height: '100%' }}></i>
                    </div>
                  </div>
                </div>

                {/* Card Action Button */}
                <button
                  className="btn"
                  style={{ width: '100%', marginTop: '8px', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '6px' }}
                  onClick={(e) => {
                    e.stopPropagation();
                    navigate(`/syllabus?domain=${c.id}`);
                  }}
                >
                  View Syllabus & Modules →
                </button>
              </div>
            );
          })}
        </div>
      ) : (
        <div className="empty" style={{ padding: '40px' }}>
          No courses found matching "{searchTerm}". Try a different search keyword or category.
        </div>
      )}

      {/* ADD COURSE MODAL */}
      {showAddModal && (
        <div className="overlay" onClick={() => setShowAddModal(false)}>
          <div className="sheet" onClick={(e) => e.stopPropagation()}>
            <h2>Create New Course</h2>
            <p className="small muted" style={{ marginBottom: '16px' }}>
              Add a new course curriculum to Acadeno LMS.
            </p>
            <form onSubmit={handleCreateCourse}>
              <div className="fld">
                <label>Course Name *</label>
                <input
                  className="inp"
                  required
                  placeholder="e.g. AI & Machine Learning"
                  value={newCourse.name}
                  onChange={(e) => setNewCourse({ ...newCourse, name: e.target.value })}
                />
              </div>

              <div className="fld">
                <label>Category</label>
                <select
                  className="inp"
                  value={newCourse.category}
                  onChange={(e) => setNewCourse({ ...newCourse, category: e.target.value })}
                >
                  <option value="Development">Development</option>
                  <option value="Technology">Technology</option>
                  <option value="Business">Business</option>
                  <option value="Design">Design</option>
                </select>
              </div>

              <div className="fld">
                <label>Description</label>
                <textarea
                  className="inp"
                  rows={3}
                  placeholder="Brief description of the course content and objectives..."
                  value={newCourse.description}
                  onChange={(e) => setNewCourse({ ...newCourse, description: e.target.value })}
                />
              </div>

              <div className="actions" style={{ marginTop: '20px' }}>
                <button type="button" className="btn ghost" onClick={() => setShowAddModal(false)} disabled={submitting}>
                  Cancel
                </button>
                <button type="submit" className="btn" disabled={submitting}>
                  {submitting ? 'Creating...' : 'Create Course'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </Layout>
  );
}
