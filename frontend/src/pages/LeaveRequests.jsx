import React, { useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { CalendarOff, CheckCircle2, XCircle, Clock, Search } from 'lucide-react';
import Layout from '../components/Layout';
import { fetchWithAuth } from '../api';
import { matchesNameQuery } from '../utils/search';

export default function LeaveRequests() {
  const queryClient = useQueryClient();
  const { data: queriedLeaves, isLoading: loading } = useQuery({
    queryKey: ['admin-leaves'],
    queryFn: ({ signal }) => fetchWithAuth('/api/admin/leaves/', { signal }),
  });
  const leaves = Array.isArray(queriedLeaves) ? queriedLeaves : [];
  const [statusFilter, setStatusFilter] = useState('all');
  const [search, setSearch] = useState('');
  const [notes, setNotes] = useState({});
  const [updatingId, setUpdatingId] = useState(null);

  const loadLeaves = async () => {
    await queryClient.invalidateQueries({ queryKey: ['admin-leaves'] });
  };

  const handleStatusUpdate = async (leaveId, newStatus) => {
    const reviewNote = notes[leaveId] !== undefined
      ? notes[leaveId]
      : (leaves.find((l) => l.id === leaveId)?.review_note || '');
    const nextStatus = newStatus === 'approve' ? 'approved' : newStatus === 'reject' ? 'rejected' : newStatus;
    const prevLeaves = queryClient.getQueryData(['admin-leaves']);
    const applyUpdate = (old) => {
      const list = Array.isArray(old) ? old : old?.results;
      if (!Array.isArray(list)) return old;
      const next = list.map((l) =>
        l.id === leaveId ? { ...l, status: nextStatus, review_note: reviewNote } : l
      );
      return Array.isArray(old) ? next : { ...old, results: next };
    };
    queryClient.setQueryData(['admin-leaves'], applyUpdate);
    setUpdatingId(leaveId);
    try {
      await fetchWithAuth(`/api/admin/leaves/${leaveId}/review/`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: newStatus,
          review_note: reviewNote,
        }),
      });
      queryClient.invalidateQueries({ queryKey: ['admin-dashboard'] });
    } catch (err) {
      queryClient.setQueryData(['admin-leaves'], prevLeaves);
      alert(err.message || 'Failed to update leave status');
    } finally {
      setUpdatingId(null);
    }
  };

  const pendingCount = leaves.filter((l) => l.status === 'pending').length;
  const approvedCount = leaves.filter((l) => l.status === 'approved').length;
  const rejectedCount = leaves.filter((l) => l.status === 'rejected').length;

  const filtered = leaves.filter((l) => {
    if (statusFilter !== 'all' && l.status !== statusFilter) return false;
    return matchesNameQuery(search, l.trainer_name);
  });

  return (
    <Layout activeTab="leave-requests">
      <div style={{ display: 'flex', flexDirection: 'column', gap: 20, paddingBottom: 36 }}>
        {/* HEADER */}
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 14 }}>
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
                <CalendarOff size={13} /> Trainer Leave Management
              </span>
              {pendingCount > 0 && <span className="pill warn">{pendingCount} Pending</span>}
            </div>
            <h1 style={{ fontSize: 24, color: 'var(--ink)', marginTop: 6 }}>
              Trainer Leave Requests & Status Updation
            </h1>
            <p className="small muted">
              Review trainer leave descriptions and update approval status (Pending, Approved, Rejected).
            </p>
          </div>
        </div>

        {/* KPI SUMMARY STRIP */}
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))', gap: 14 }}>
          <div className="stat" style={{ background: 'var(--surface)', padding: '16px 20px', borderRadius: 14, border: '1px solid var(--line)' }}>
            <span className="l">Total Requests</span>
            <b style={{ fontSize: 28, color: 'var(--accent)', display: 'block', marginTop: 4 }}>{leaves.length}</b>
          </div>
          <div className="stat" style={{ background: '#fffbeb', padding: '16px 20px', borderRadius: 14, border: '1px solid #fcd34d' }}>
            <span className="l" style={{ color: '#92400e', display: 'inline-flex', alignItems: 'center', gap: 5 }}>
              <Clock size={13} /> Pending Review
            </span>
            <b style={{ fontSize: 28, color: '#d97706', display: 'block', marginTop: 4 }}>{pendingCount}</b>
          </div>
          <div className="stat" style={{ background: '#f0fdf4', padding: '16px 20px', borderRadius: 14, border: '1px solid #bbf7d0' }}>
            <span className="l" style={{ color: '#15803d', display: 'inline-flex', alignItems: 'center', gap: 5 }}>
              <CheckCircle2 size={13} /> Approved
            </span>
            <b style={{ fontSize: 28, color: '#16a34a', display: 'block', marginTop: 4 }}>{approvedCount}</b>
          </div>
          <div className="stat" style={{ background: '#fef2f2', padding: '16px 20px', borderRadius: 14, border: '1px solid #fecaca' }}>
            <span className="l" style={{ color: '#b91c1c', display: 'inline-flex', alignItems: 'center', gap: 5 }}>
              <XCircle size={13} /> Rejected
            </span>
            <b style={{ fontSize: 28, color: '#dc2626', display: 'block', marginTop: 4 }}>{rejectedCount}</b>
          </div>
        </div>

        {/* FILTER & SEARCH BAR */}
        <div
          style={{
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            flexWrap: 'wrap',
            gap: 12,
            background: 'var(--surface)',
            padding: '12px 16px',
            borderRadius: 14,
            border: '1px solid var(--line)',
          }}
        >
          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
            {[
              ['all', `All (${leaves.length})`],
              ['pending', `Pending (${pendingCount})`],
              ['approved', `Approved (${approvedCount})`],
              ['rejected', `Rejected (${rejectedCount})`],
            ].map(([key, label]) => (
              <button
                key={key}
                type="button"
                className={`btn sm ${statusFilter === key ? '' : 'ghost'}`}
                onClick={() => setStatusFilter(key)}
                style={{ fontWeight: 600 }}
              >
                {label}
              </button>
            ))}
          </div>

          <div style={{ position: 'relative', flex: '1 1 200px', minWidth: 0, maxWidth: 320 }}>
            <Search size={14} style={{ position: 'absolute', left: 10, top: '50%', transform: 'translateY(-50%)', color: 'var(--muted)' }} />
            <input
              type="text"
              className="inp"
              placeholder="Search trainer, type, description..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              style={{ paddingLeft: 32, height: 36, fontSize: 13 }}
            />
          </div>
        </div>

        {/* LEAVE REQUESTS TABLE */}
        <div style={{ background: 'var(--surface)', border: '1px solid var(--line)', borderRadius: 16, overflowX: 'auto' }}>
          <table style={{ width: '100%', borderCollapse: 'collapse', textAlign: 'left' }}>
            <thead>
              <tr style={{ background: 'var(--surface-2)', borderBottom: '1px solid var(--line)' }}>
                <th style={{ padding: '12px 18px', fontSize: 12, fontWeight: 700, color: 'var(--muted)' }}>TRAINER</th>
                <th style={{ padding: '12px 18px', fontSize: 12, fontWeight: 700, color: 'var(--muted)' }}>LEAVE TYPE & DATES</th>
                <th style={{ padding: '12px 18px', fontSize: 12, fontWeight: 700, color: 'var(--muted)' }}>DESCRIPTION / REASON</th>
                <th style={{ padding: '12px 18px', fontSize: 12, fontWeight: 700, color: 'var(--muted)' }}>ADMIN NOTE</th>
                <th style={{ padding: '12px 18px', fontSize: 12, fontWeight: 700, color: 'var(--muted)' }}>STATUS UPDATION</th>
              </tr>
            </thead>
            <tbody>
              {loading ? (
                <tr>
                  <td colSpan={5} style={{ padding: 28, textAlign: 'center', color: 'var(--muted)' }}>
                    Loading trainer leave requests...
                  </td>
                </tr>
              ) : filtered.length === 0 ? (
                <tr>
                  <td colSpan={5} style={{ padding: 28, textAlign: 'center', color: 'var(--muted)' }}>
                    No leave requests match this filter.
                  </td>
                </tr>
              ) : (
                filtered.map((lr) => (
                  <tr key={lr.id} style={{ borderBottom: '1px solid var(--line)' }}>
                    <td style={{ padding: '14px 18px' }}>
                      <b style={{ fontSize: 14, color: 'var(--ink)' }}>{lr.trainer_name}</b>
                      <div style={{ fontSize: 12, color: 'var(--muted)' }}>{lr.trainer_course}</div>
                    </td>
                    <td style={{ padding: '14px 18px' }}>
                      <div style={{ fontSize: 13, fontWeight: 600, color: 'var(--ink)' }}>
                        {lr.leave_type_display || lr.leave_type}
                      </div>
                      <div style={{ fontSize: 12, color: 'var(--muted)' }}>
                        {lr.from_date} to {lr.to_date}
                      </div>
                    </td>
                    <td style={{ padding: '14px 18px', maxWidth: 300 }}>
                      <div style={{ fontSize: 13, color: 'var(--ink)', lineHeight: 1.4 }}>
                        {lr.reason || '—'}
                      </div>
                    </td>
                    <td style={{ padding: '14px 18px' }}>
                      <input
                        type="text"
                        placeholder="Optional review note..."
                        value={notes[lr.id] !== undefined ? notes[lr.id] : (lr.review_note || '')}
                        onChange={(e) => setNotes({ ...notes, [lr.id]: e.target.value })}
                        style={{
                          width: '100%',
                          minWidth: 160,
                          padding: '6px 10px',
                          borderRadius: 8,
                          border: '1px solid var(--line)',
                          background: 'var(--surface-2)',
                          fontSize: 12,
                        }}
                      />
                    </td>
                    <td style={{ padding: '14px 18px' }}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                        <select
                          value={lr.status}
                          disabled={updatingId === lr.id}
                          onChange={(e) => handleStatusUpdate(lr.id, e.target.value)}
                          style={{
                            padding: '6px 12px',
                            borderRadius: 8,
                            fontSize: 12,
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
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    </Layout>
  );
}
