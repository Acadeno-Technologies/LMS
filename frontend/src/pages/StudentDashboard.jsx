import React from 'react';
import { useQuery } from '@tanstack/react-query';
import Layout from '../components/Layout';
import LoadingSpinner from '../components/LoadingSpinner';
import { fetchWithAuth } from '../api';
import { CalendarCheck, Briefcase } from 'lucide-react';

export default function StudentDashboard() {
  const {
    data,
    isLoading: loading,
    error: queryError,
  } = useQuery({
    queryKey: ['student-dashboard'],
    queryFn: ({ signal }) => fetchWithAuth('/api/dashboard/student/', { signal }),
  });
  const error = queryError ? queryError.message : '';

  if (loading) {
    return (
      <Layout title="Student Portal">
        <LoadingSpinner label="Loading Student Portal..." />
      </Layout>
    );
  }

  if (error) {
    return (
      <Layout title="Student Portal">
        <div className="error-banner">{error}</div>
      </Layout>
    );
  }

  return (
    <Layout>
      <div className="head">
        <div>
          <h1>Hello, {data?.student_name || 'Student'}</h1>
          <p>Enrolled in {data?.domain_name || 'Course'}{data?.track ? ` (${data.track})` : ''}</p>
        </div>
      </div>

      {/* Metric Cards */}
      <div className="metrics-grid">
        <div className="metric-box">
          <div className="metric-icon" style={{ background: '#EDE5FD', color: '#7C4DD6' }}>
            <CalendarCheck size={22} />
          </div>
          <div>
            <span className="metric-lbl">Attendance</span>
            <div className="metric-num">{data?.attendance_pct || 0}%</div>
          </div>
        </div>

        <div className="metric-box">
          <div className="metric-icon" style={{ background: '#DDF5EA', color: '#157A52' }}>
            <CalendarCheck size={22} />
          </div>
          <div>
            <span className="metric-lbl">Days Present</span>
            <div className="metric-num">
              {data?.present_days || 0} <small style={{ fontSize: 13, color: 'var(--muted)', fontWeight: 'normal' }}>/ {data?.total_days || 0}</small>
            </div>
          </div>
        </div>

        <div className="metric-box">
          <div className="metric-icon" style={{ background: '#FEF3C7', color: '#B45309' }}>
            <Briefcase size={22} />
          </div>
          <div>
            <span className="metric-lbl">Placement Status</span>
            <div className="metric-num" style={{ fontSize: 18, marginTop: 4 }}>
              <span className={`pill-badge ${data?.placement_status === 'Placed' ? 'ok' : data?.placement_status === 'Interviewing' ? 'warn' : ''}`}>
                {data?.placement_status || 'In training'}
              </span>
            </div>
          </div>
        </div>
      </div>

      <div className="dashboard-columns">
        {/* Mock Interview Scores */}
        <div className="card-panel">
          <div className="panel-header">
            <h3>Mock Interview Performance</h3>
          </div>

          {data?.mocks?.length > 0 ? (
            <div className="table-responsive">
              <table className="lms-table">
                <thead>
                  <tr>
                    <th>Date</th>
                    <th>Round</th>
                    <th>Score</th>
                    <th>Feedback</th>
                  </tr>
                </thead>
                <tbody>
                  {data.mocks.map((m) => (
                    <tr key={m.id}>
                      <td>{m.date}</td>
                      <td><span className="pill-badge">{m.round_type}</span></td>
                      <td><b>{m.score} / 10</b></td>
                      <td className="text-muted">{m.feedback || '—'}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <div className="empty-state">No mock interviews recorded yet.</div>
          )}
        </div>

        {/* Profile Info */}
        <div className="card-panel">
          <div className="panel-header">
            <h3>Enrollment Details</h3>
          </div>

          <div style={{ display: 'grid', gap: 14, fontSize: 14 }}>
            <div className="detail-row">
              <span className="text-muted">Intern ID:</span>
              <b>{data?.intern_id || '—'}</b>
            </div>
            <div className="detail-row">
              <span className="text-muted">Course:</span>
              <b>{data?.domain_name}</b>
            </div>
            {data?.net_fee > 0 && (
              <div className="detail-row" style={{ paddingTop: 12, borderTop: '1px solid var(--line)' }}>
                <span className="text-muted">Net Course Fee:</span>
                <b>₹{data.net_fee.toLocaleString('en-IN')}</b>
              </div>
            )}
          </div>
        </div>
      </div>
    </Layout>
  );
}
