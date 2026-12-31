import React, { useState, useEffect } from 'react';

/**
 * Helper to compute SVG donut slice path
 */
function getSlicePath(cx, cy, innerR, outerR, startAngle, endAngle) {
  const diff = endAngle - startAngle;
  if (diff >= 359.99) {
    return null; // Full circle
  }
  const toRad = (deg) => ((deg - 90) * Math.PI) / 180;
  const a1 = toRad(startAngle);
  const a2 = toRad(endAngle);

  const x1_out = cx + outerR * Math.cos(a1);
  const y1_out = cy + outerR * Math.sin(a1);
  const x2_out = cx + outerR * Math.cos(a2);
  const y2_out = cy + outerR * Math.sin(a2);

  const x1_in = cx + innerR * Math.cos(a1);
  const y1_in = cy + innerR * Math.sin(a1);
  const x2_in = cx + innerR * Math.cos(a2);
  const y2_in = cy + innerR * Math.sin(a2);

  const largeArc = diff > 180 ? 1 : 0;

  return `M ${x1_out} ${y1_out} A ${outerR} ${outerR} 0 ${largeArc} 1 ${x2_out} ${y2_out} L ${x2_in} ${y2_in} A ${innerR} ${innerR} 0 ${largeArc} 0 ${x1_in} ${y1_in} Z`;
}

/**
 * AttendanceDonutChart
 * 4-Color Round Graph representing:
 * - Green: Present (#22c55e)
 * - Yellow: Late (#eab308)
 * - Brown: Half Day (#854d0e)
 * - Red: Leave (#ef4444)
 *
 * DEFAULT: Calculated based on 1 Week (6 Working Days: Monday to Saturday).
 * - If student is fully attended (6/6 days), the round graph is a solid full Green circle.
 * - Otherwise, the round graph is divided into parts based on attendance across the 6 days.
 * - Clicking any color part or status box displays its percentage, days, and details in the center.
 */
export default function AttendanceDonutChart({
  breakdown = [],
  totalSessions = 6,
  timeframe = 'week',
  onTimeframeChange = null,
  weekDays = [],
  studentName = '',
}) {
  // Standard 4 color definitions
  const standardDefs = [
    { key: 'present', label: 'Present', color: '#16a34a', bg: '#f0fdf4', count: 0, percentage: 0, description: 'Attended full class session' },
    { key: 'late', label: 'Late', color: '#d97706', bg: '#fffbeb', count: 0, percentage: 0, description: 'Arrived after schedule' },
    { key: 'halfday', label: 'Half Day', color: '#ea580c', bg: '#fff7ed', count: 0, percentage: 0, description: 'Attended half day session' },
    { key: 'leave', label: 'Leave', color: '#dc2626', bg: '#fef2f2', count: 0, percentage: 0, description: 'Excused leave or absent' },
  ];

  const [localTimeframe, setLocalTimeframe] = useState(timeframe);

  const activeTimeframe = onTimeframeChange ? timeframe : localTimeframe;

  const handleTimeframeToggle = (tf) => {
    if (onTimeframeChange) {
      onTimeframeChange(tf);
    } else {
      setLocalTimeframe(tf);
    }
  };

  // Merge with incoming breakdown
  const rawItems = standardDefs.map((def) => {
    const found = breakdown.find((b) => b.key === def.key);
    return found ? { ...def, ...found } : def;
  });

  const realTotal = totalSessions > 0 ? totalSessions : rawItems.reduce((acc, curr) => acc + (curr.count || 0), 0);
  const items = rawItems;
  const total = realTotal || 6;

  // Non-zero slices for drawing the divided circle
  const activeSlices = items.filter((item) => (total > 0 ? item.count > 0 : item.percentage > 0));

  // Determine if student is 100% fully attended
  const isFullyAttended =
    (total > 0 && items.find((i) => i.key === 'present')?.count === total) ||
    items.find((i) => i.key === 'present')?.percentage === 100;

  // Selected & hovered item state
  const initialKey = activeSlices[0]?.key || 'present';
  const [selectedKey, setSelectedKey] = useState(initialKey);
  const [hoveredKey, setHoveredKey] = useState(null);
  const [animProgress, setAnimProgress] = useState(0);

  useEffect(() => {
    let rafId = null;
    const duration = 680;
    const startTime = performance.now();
    setAnimProgress(0);

    const step = (now) => {
      const elapsed = now - startTime;
      const t = Math.min(1, elapsed / duration);
      // Cubic ease-out for a smooth deceleration sweep
      const eased = 1 - Math.pow(1 - t, 3);
      setAnimProgress(eased);
      if (t < 1) {
        rafId = requestAnimationFrame(step);
      }
    };

    rafId = requestAnimationFrame(step);
    return () => {
      if (rafId) cancelAnimationFrame(rafId);
    };
  }, [activeTimeframe, totalSessions, breakdown]);

  useEffect(() => {
    if (activeSlices.length > 0 && !activeSlices.some((s) => s.key === selectedKey)) {
      setSelectedKey(activeSlices[0].key);
    }
  }, [breakdown, totalSessions]);

  const activeKey = hoveredKey || selectedKey;
  const selectedItem = items.find((i) => i.key === activeKey) || items[0];

  // Donut Geometry (larger, guaranteed 1:1 perfect circle)
  const size = 340;
  const center = size / 2;
  const outerR = 148;
  const innerR = 94;
  const midR = (outerR + innerR) / 2;
  const strokeW = outerR - innerR;

  // Build divided angular slices (sweeping smoothly from 0° on start)
  let currentAngle = 0;
  const slicesWithAngles = activeSlices.map((item) => {
    const fraction = total > 0 ? item.count / total : item.percentage / 100;
    const angleSpan = fraction * 360 * animProgress;
    const startAngle = currentAngle;
    const endAngle = currentAngle + angleSpan;
    currentAngle = endAngle;

    const midAngle = (startAngle + endAngle) / 2;
    const path = angleSpan > 0.01 ? getSlicePath(center, center, innerR, outerR, startAngle, endAngle) : null;

    return {
      ...item,
      fraction,
      startAngle,
      endAngle,
      midAngle,
      path,
    };
  });

  const fullSweepAngle = 359.98 * animProgress;
  const fullSweepPath = isFullyAttended && animProgress < 0.999 && fullSweepAngle > 0.01
    ? getSlicePath(center, center, innerR, outerR, 0, fullSweepAngle)
    : null;

  const displayWeekDays = Array.isArray(weekDays) ? weekDays : [];

  return (
    <div
      style={{
        background: 'var(--surface)',
        borderRadius: 20,
        border: '1px solid var(--line)',
        padding: 24,
        display: 'flex',
        flexDirection: 'column',
        gap: 20,
        boxShadow: 'var(--shadow)',
      }}
    >
      {/* HEADER & TIMEFRAME CONTROLS */}
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 12 }}>
        <div>
          <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
            <h3 style={{ fontSize: 18, color: 'var(--ink)' }}>Attendance Breakdown</h3>

            {/* TIMEFRAME BADGE */}
            <span
              style={{
                background: 'var(--surface-2)',
                color: 'var(--muted)',
                border: '1px solid var(--line)',
                padding: '3px 10px',
                borderRadius: 20,
                fontSize: 12,
                fontWeight: 700,
                display: 'inline-flex',
                alignItems: 'center',
                gap: 5,
              }}
            >
              {activeTimeframe === 'week'
                ? 'This Week (Mon–Sat)'
                : activeTimeframe === 'month'
                ? 'This Month'
                : 'All Time'}
            </span>

            {isFullyAttended && (
              <span
                style={{
                  background: 'var(--accent-soft)',
                  color: 'var(--accent)',
                  padding: '3px 10px',
                  borderRadius: 20,
                  fontSize: 12,
                  fontWeight: 700,
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: 4,
                }}
              >
                100% Attendance
              </span>
            )}
          </div>
          <span style={{ fontSize: 13, color: 'var(--muted)', marginTop: 4, display: 'block' }}>
            {isFullyAttended
              ? 'Full attendance recorded for this period.'
              : 'Hover or click any segment to view attendance details.'}
          </span>
        </div>

        {/* TIMEFRAME SWITCHER & TOGGLES */}
        <div style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
          {/* TIMEFRAME TABS: 1 WEEK (DEFAULT) vs 1 MONTH vs ALL TIME */}
          <div style={{ display: 'flex', background: 'var(--surface-2)', padding: 3, borderRadius: 8, border: '1px solid var(--line)', gap: 2 }}>
            <button
              onClick={() => handleTimeframeToggle('week')}
              style={{
                padding: '5px 12px',
                borderRadius: 6,
                border: 'none',
                background: activeTimeframe === 'week' ? 'var(--accent)' : 'transparent',
                color: activeTimeframe === 'week' ? '#fff' : 'var(--ink)',
                fontSize: 12,
                fontWeight: 700,
                cursor: 'pointer',
              }}
            >
              1 Week (6 Days)
            </button>
            <button
              onClick={() => handleTimeframeToggle('month')}
              style={{
                padding: '5px 12px',
                borderRadius: 6,
                border: 'none',
                background: activeTimeframe === 'month' ? 'var(--accent)' : 'transparent',
                color: activeTimeframe === 'month' ? '#fff' : 'var(--ink)',
                fontSize: 12,
                fontWeight: 700,
                cursor: 'pointer',
              }}
            >
              1 Month
            </button>
            <button
              onClick={() => handleTimeframeToggle('all')}
              style={{
                padding: '5px 12px',
                borderRadius: 6,
                border: 'none',
                background: activeTimeframe === 'all' ? 'var(--accent)' : 'transparent',
                color: activeTimeframe === 'all' ? '#fff' : 'var(--ink)',
                fontSize: 12,
                fontWeight: 700,
                cursor: 'pointer',
              }}
            >
              All Time
            </button>
          </div>

          <span
            style={{
              fontSize: 12,
              fontWeight: 600,
              padding: '6px 12px',
              borderRadius: 8,
              background: 'var(--surface-2)',
              color: 'var(--muted)',
            }}
          >
            {total} {activeTimeframe === 'week' ? 'Days (Week)' : activeTimeframe === 'month' ? 'Days (Month)' : 'Sessions'}
          </span>
        </div>
      </div>

      {/* 1 MONTH STATUS BANNER & SUMMARY */}
      {activeTimeframe === 'month' && (
        <div
          style={{
            background: 'var(--surface-2)',
            borderRadius: 14,
            padding: '12px 18px',
            border: '1px solid var(--line)',
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            flexWrap: 'wrap',
            gap: 12,
          }}
        >
          <div>
            <div style={{ fontSize: 13, fontWeight: 700, color: 'var(--ink)' }}>
              Monthly Attendance Overview (Current Month)
            </div>
            <span style={{ fontSize: 12, color: 'var(--muted)', marginTop: 2, display: 'block' }}>
              Proportions calculated across all recorded academic sessions this month ({total} total days).
            </span>
          </div>
          <div style={{ display: 'flex', gap: 10, alignItems: 'center', flexWrap: 'wrap' }}>
            <span style={{ fontSize: 12, fontWeight: 700, color: '#15803d', background: '#dcfce7', padding: '4px 10px', borderRadius: 8, border: '1px solid #86efac' }}>
              ● Present: {items.find((i) => i.key === 'present')?.count || 0} ({items.find((i) => i.key === 'present')?.percentage || 0}%)
            </span>
            <span style={{ fontSize: 12, fontWeight: 700, color: '#b45309', background: '#fffbeb', padding: '4px 10px', borderRadius: 8, border: '1px solid #fcd34d' }}>
              ● Late: {items.find((i) => i.key === 'late')?.count || 0} ({items.find((i) => i.key === 'late')?.percentage || 0}%)
            </span>
            <span style={{ fontSize: 12, fontWeight: 700, color: '#78350f', background: '#fef3c7', padding: '4px 10px', borderRadius: 8, border: '1px solid #fcd34d' }}>
              ● Half Day: {items.find((i) => i.key === 'halfday')?.count || 0} ({items.find((i) => i.key === 'halfday')?.percentage || 0}%)
            </span>
            <span style={{ fontSize: 12, fontWeight: 700, color: '#b91c1c', background: '#fee2e2', padding: '4px 10px', borderRadius: 8, border: '1px solid #fca5a5' }}>
              ● Leave: {items.find((i) => i.key === 'leave')?.count || 0} ({items.find((i) => i.key === 'leave')?.percentage || 0}%)
            </span>
          </div>
        </div>
      )}

      {/* 6 WORKING DAYS SCHEDULE STRIP (MON TO SAT) */}
      {activeTimeframe === 'week' && displayWeekDays.length > 0 && (
        <div
          style={{
            background: 'var(--surface-2)',
            borderRadius: 14,
            padding: '12px 16px',
            border: '1px solid var(--line)',
            display: 'flex',
            flexDirection: 'column',
            gap: 8,
          }}
        >
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <span style={{ fontSize: 12, fontWeight: 700, color: 'var(--ink)', textTransform: 'uppercase', letterSpacing: '0.05em' }}>
              6-Day Weekly Schedule (Mon – Sat)
            </span>
            <span style={{ fontSize: 12, color: 'var(--muted)' }}>
              Week Cycle: 6 Days · Click day to inspect status
            </span>
          </div>

          <div className="week-strip-grid">
            {displayWeekDays.map((d, idx) => {
              const isDaySelected =
                (d.status === 'present' && selectedKey === 'present') ||
                (d.status === 'late' && selectedKey === 'late') ||
                (d.status === 'halfday' && selectedKey === 'halfday') ||
                (d.status === 'leave' && selectedKey === 'leave');

              return (
                <div
                  key={idx}
                  onClick={() => {
                    if (['present', 'late', 'halfday', 'leave'].includes(d.status)) {
                      setSelectedKey(d.status);
                    }
                  }}
                  style={{
                    background: 'var(--surface)',
                    border: isDaySelected ? '2px solid var(--accent)' : '1px solid var(--line)',
                    borderRadius: 10,
                    padding: '8px 10px',
                    textAlign: 'center',
                    cursor: 'pointer',
                    transition: 'all 0.15s ease',
                    boxShadow: isDaySelected ? 'var(--shadow)' : 'none',
                  }}
                >
                  <div style={{ fontSize: 13, fontWeight: 800, color: 'var(--ink)' }}>
                    {d.day}
                  </div>
                  {d.date && (
                    <div style={{ fontSize: 10, color: 'var(--muted)', marginTop: 1 }}>
                      {d.date.slice(5)}
                    </div>
                  )}
                  <div
                    style={{
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: 4,
                      marginTop: 4,
                      padding: '2px 8px',
                      borderRadius: 10,
                      background: 'var(--surface-2)',
                      color: 'var(--ink)',
                      fontSize: 11,
                      fontWeight: 600,
                    }}
                  >
                    <span style={{ width: 6, height: 6, borderRadius: '50%', background: d.color || '#94a3b8' }} />
                    {d.label || d.status}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* GRAPH & DATA LAYOUT */}
      <div className="att-donut-layout" style={{ alignItems: 'center' }}>
        {/* ROUND GRAPH (DIVIDED CIRCLE / DONUT) */}
        <div
          style={{
            position: 'relative',
            width: size,
            height: size,
            minWidth: size,
            minHeight: size,
            aspectRatio: '1 / 1',
            flexShrink: 0,
            margin: '0 auto',
          }}
        >
          <svg
            width={size}
            height={size}
            viewBox={`0 0 ${size} ${size}`}
            preserveAspectRatio="xMidYMid meet"
            style={{ display: 'block', width: '100%', height: '100%', overflow: 'visible' }}
          >
            {/* Background track circle */}
            <circle
              cx={center}
              cy={center}
              r={midR}
              fill="none"
              stroke="#f1f5f9"
              strokeWidth={strokeW}
            />

            {/* If 100% fully attended, animate sweep then render full solid green circle */}
            {isFullyAttended ? (
              fullSweepPath ? (
                <path
                  d={fullSweepPath}
                  fill="#16a34a"
                  style={{
                    cursor: 'pointer',
                    filter: 'drop-shadow(0 4px 12px rgba(22, 163, 74, 0.35))',
                  }}
                />
              ) : (
                <circle
                  cx={center}
                  cy={center}
                  r={midR}
                  fill="none"
                  stroke="#16a34a"
                  strokeWidth={strokeW}
                  style={{
                    cursor: 'pointer',
                    filter: hoveredKey === 'present'
                      ? 'drop-shadow(0 6px 18px rgba(22, 163, 74, 0.5))'
                      : 'drop-shadow(0 4px 12px rgba(22, 163, 74, 0.35))',
                    transition: 'all 0.25s ease',
                  }}
                  onMouseEnter={() => setHoveredKey('present')}
                  onMouseLeave={() => setHoveredKey(null)}
                  onClick={() => setSelectedKey('present')}
                />
              )
            ) : (
              // Divided Slices based on attendance
              slicesWithAngles.map((seg) => {
                const isSelected = seg.key === activeKey;
                const toRad = (deg) => ((deg - 90) * Math.PI) / 180;
                const dx = isSelected ? 8 * Math.cos(toRad(seg.midAngle)) : 0;
                const dy = isSelected ? 8 * Math.sin(toRad(seg.midAngle)) : 0;

                if (!seg.path) {
                  if (seg.endAngle - seg.startAngle < 359.99) {
                    return null;
                  }
                  return (
                    <circle
                      key={seg.key}
                      cx={center}
                      cy={center}
                      r={midR}
                      fill="none"
                      stroke={seg.color}
                      strokeWidth={strokeW}
                      style={{ cursor: 'pointer', opacity: isSelected ? 1 : 0.88 }}
                      onMouseEnter={() => setHoveredKey(seg.key)}
                      onMouseLeave={() => setHoveredKey(null)}
                      onClick={() => setSelectedKey(seg.key)}
                    />
                  );
                }

                return (
                  <path
                    key={seg.key}
                    d={seg.path}
                    fill={seg.color}
                    stroke="#fff"
                    strokeWidth="2.5"
                    style={{
                      cursor: 'pointer',
                      transform: `translate(${dx}px, ${dy}px)`,
                      transition: 'all 0.25s cubic-bezier(0.4, 0, 0.2, 1)',
                      filter: isSelected ? `drop-shadow(0px 4px 10px ${seg.color}99)` : 'none',
                      opacity: isSelected ? 1 : 0.88,
                    }}
                    onMouseEnter={() => setHoveredKey(seg.key)}
                    onMouseLeave={() => setHoveredKey(null)}
                    onClick={() => setSelectedKey(seg.key)}
                  />
                );
              })
            )}
          </svg>

          {/* CENTER DISPLAY: SHOWS CLICKED COLOR & PERCENTAGE */}
          <div
            onClick={() => {
              const avail = activeSlices.length > 0 ? activeSlices : items;
              const nextIdx = (avail.findIndex((i) => i.key === selectedKey) + 1) % avail.length;
              setSelectedKey(avail[nextIdx].key);
            }}
            style={{
              position: 'absolute',
              top: '50%',
              left: '50%',
              transform: 'translate(-50%, -50%)',
              textAlign: 'center',
              display: 'flex',
              flexDirection: 'column',
              alignItems: 'center',
              justifyContent: 'center',
              cursor: 'pointer',
              width: innerR * 2 - 8,
              height: innerR * 2 - 8,
              borderRadius: '50%',
              background: '#fff',
              boxShadow: '0 4px 16px rgba(0,0,0,0.08)',
              padding: 12,
              userSelect: 'none',
            }}
            title="Click to toggle through attendance colors"
          >
            {/* COLOR BADGE */}
            <div
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: 6,
                padding: '3px 10px',
                borderRadius: 14,
                background: 'var(--surface-2)',
                color: 'var(--ink)',
                fontSize: 11,
                fontWeight: 700,
                textTransform: 'uppercase',
                letterSpacing: '0.5px',
                marginBottom: 4,
              }}
            >
              <span
                style={{
                  width: 8,
                  height: 8,
                  borderRadius: '50%',
                  background: selectedItem.color,
                }}
              />
              {selectedItem.label}
            </div>

            {/* PERCENTAGE NUMBER */}
            <div
              style={{
                fontSize: 38,
                fontWeight: 800,
                color: 'var(--ink)',
                fontFamily: 'var(--f-display)',
                lineHeight: 1,
              }}
            >
              {selectedItem.percentage || 0}%
            </div>

            {/* SESSIONS / DAYS COUNT */}
            <div style={{ fontSize: 13, fontWeight: 600, color: 'var(--muted)', marginTop: 6 }}>
              {selectedItem.count || 0} of {total} {activeTimeframe === 'week' ? 'Days' : activeTimeframe === 'month' ? 'Days (Month)' : 'Sessions'}
            </div>

            {hoveredKey && (
              <span style={{ fontSize: 11, color: 'var(--muted)', fontWeight: 600, marginTop: 4 }}>
                {selectedItem.description}
              </span>
            )}
          </div>
        </div>

        {/* 4 STATUS CARDS (PRIMARY + SUB COLOR TYPOGRAPHY) */}
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))', gap: 14 }}>
          {items.map((item) => {
            const isSelected = item.key === activeKey;
            return (
              <div
                key={item.key}
                onClick={() => setSelectedKey(item.key)}
                style={{
                  background: isSelected ? 'var(--surface)' : 'var(--surface-2)',
                  border: isSelected ? '2px solid var(--accent)' : '1px solid var(--line)',
                  borderRadius: 14,
                  padding: '16px 18px',
                  cursor: 'pointer',
                  transition: 'all 0.2s cubic-bezier(0.4, 0, 0.2, 1)',
                  boxShadow: isSelected ? 'var(--shadow)' : 'none',
                  display: 'flex',
                  flexDirection: 'column',
                  gap: 8,
                }}
              >
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                    <span
                      style={{
                        width: 10,
                        height: 10,
                        borderRadius: '50%',
                        background: item.color,
                      }}
                    />
                    <b style={{ fontSize: 14, color: 'var(--ink)' }}>
                      {item.label}
                    </b>
                  </div>

                  {isSelected && (
                    <span
                      style={{
                        fontSize: 10,
                        fontWeight: 700,
                        background: 'var(--accent)',
                        color: '#fff',
                        padding: '2px 7px',
                        borderRadius: 6,
                      }}
                    >
                      Active
                    </span>
                  )}
                </div>

                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', marginTop: 4 }}>
                  <span style={{ fontSize: 24, fontWeight: 800, color: 'var(--ink)', fontFamily: 'var(--f-display)' }}>
                    {item.percentage || 0}%
                  </span>
                  <span style={{ fontSize: 12, color: 'var(--muted)', fontWeight: 600 }}>
                    {item.count || 0} {item.count === 1 ? 'day' : 'days'}
                  </span>
                </div>

                <span style={{ fontSize: 12, color: 'var(--muted)', marginTop: 2 }}>
                  {item.description}
                </span>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}
