import React from 'react';

function Bar({ width = '100%', height = 14, radius = 8, style = {} }) {
  return <div className="sk-box" style={{ width, height, borderRadius: radius, ...style }} />;
}

function DashboardSkeleton() {
  return (
    <>
      <div className="route-shimmer-head">
        <Bar width="32%" height={26} radius={10} />
        <Bar width="48%" height={14} />
      </div>
      <div className="route-shimmer-kp">
        {[1, 2, 3, 4].map((i) => (
          <div key={i} className="route-shimmer-card">
            <Bar width={48} height={48} radius={14} style={{ flex: 'none' }} />
            <div style={{ flex: 1, minWidth: 0 }}>
              <Bar width="68%" height={12} style={{ marginBottom: 10 }} />
              <Bar width="42%" height={24} />
            </div>
          </div>
        ))}
      </div>
      <div className="route-shimmer-body">
        <div className="route-shimmer-panel">
          <Bar width="38%" height={18} style={{ marginBottom: 16 }} />
          <Bar width="100%" height={170} radius={14} />
        </div>
        <div className="route-shimmer-panel">
          <Bar width="48%" height={18} style={{ marginBottom: 14 }} />
          <Bar width="100%" height={44} style={{ marginBottom: 10 }} />
          <Bar width="100%" height={44} style={{ marginBottom: 10 }} />
          <Bar width="84%" height={44} />
        </div>
      </div>
    </>
  );
}

function DailyTasksSkeleton() {
  return (
    <>
      <div className="route-shimmer-banner">
        <div style={{ flex: 1, minWidth: 0 }}>
          <Bar width={190} height={22} radius={999} style={{ marginBottom: 10 }} />
          <Bar width="48%" height={28} radius={10} style={{ marginBottom: 8 }} />
          <Bar width="66%" height={14} />
        </div>
        <Bar width={170} height={40} radius={999} style={{ flex: 'none' }} />
      </div>
      <div className="route-shimmer-kp">
        {[1, 2, 3, 4].map((i) => (
          <div key={i} className="route-shimmer-card">
            <Bar width={44} height={44} radius={12} style={{ flex: 'none' }} />
            <div style={{ flex: 1, minWidth: 0 }}>
              <Bar width="38%" height={22} style={{ marginBottom: 8 }} />
              <Bar width="74%" height={12} />
            </div>
          </div>
        ))}
      </div>
      <div className="route-shimmer-panel" style={{ padding: '16px 20px' }}>
        <Bar width="58%" height={34} radius={999} style={{ marginBottom: 14 }} />
        <div style={{ display: 'flex', justifyContent: 'space-between', gap: 12, flexWrap: 'wrap' }}>
          <div style={{ display: 'flex', gap: 12 }}>
            <Bar width={170} height={36} radius={12} />
            <Bar width={150} height={36} radius={12} />
          </div>
          <Bar width={240} height={36} radius={999} />
        </div>
      </div>
      <div className="route-shimmer-stack">
        {[1, 2, 3, 4].map((i) => (
          <div key={i} className="route-shimmer-row">
            <div style={{ flex: 1, minWidth: 0 }}>
              <Bar width="44%" height={16} style={{ marginBottom: 8 }} />
              <Bar width="30%" height={12} />
            </div>
            <div style={{ display: 'flex', gap: 8, flex: 'none' }}>
              <Bar width={68} height={32} radius={999} />
              <Bar width={96} height={32} radius={999} />
              <Bar width={32} height={32} radius={50} />
              <Bar width={32} height={32} radius={50} />
            </div>
          </div>
        ))}
      </div>
    </>
  );
}

function AttendanceSkeleton() {
  return (
    <>
      <div className="route-shimmer-banner">
        <div style={{ flex: 1, minWidth: 0 }}>
          <Bar width="36%" height={26} radius={10} style={{ marginBottom: 8 }} />
          <Bar width="54%" height={14} />
        </div>
        <div style={{ display: 'flex', gap: 10, flex: 'none' }}>
          <Bar width={140} height={38} radius={999} />
          <Bar width={120} height={38} radius={999} />
        </div>
      </div>
      <div className="route-shimmer-panel" style={{ padding: '14px 20px' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 12, flexWrap: 'wrap' }}>
          <div style={{ display: 'flex', gap: 10 }}>
            <Bar width={150} height={36} radius={12} />
            <Bar width={90} height={36} radius={999} />
            <Bar width={76} height={36} radius={999} />
          </div>
          <div style={{ display: 'flex', gap: 10 }}>
            <Bar width={132} height={36} radius={999} />
            <Bar width={132} height={36} radius={999} />
          </div>
        </div>
      </div>
      <div className="route-shimmer-panel">
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 14 }}>
          <Bar width="42%" height={30} radius={999} />
          <Bar width={220} height={34} radius={999} />
        </div>
        {[1, 2, 3, 4, 5].map((i) => (
          <div key={i} className="route-shimmer-tablerow">
            <Bar width={36} height={36} radius={999} style={{ flex: 'none' }} />
            <Bar width="22%" height={14} />
            <Bar width="18%" height={14} />
            <Bar width={92} height={26} radius={999} style={{ flex: 'none' }} />
            <div style={{ marginLeft: 'auto', display: 'flex', gap: 6 }}>
              <Bar width={66} height={28} radius={999} />
              <Bar width={54} height={28} radius={999} />
              <Bar width={72} height={28} radius={999} />
              <Bar width={62} height={28} radius={999} />
            </div>
          </div>
        ))}
      </div>
    </>
  );
}

function CardGridSkeleton({ cards = 6, withImage = false }) {
  return (
    <>
      <div className="route-shimmer-banner">
        <div style={{ flex: 1, minWidth: 0 }}>
          <Bar width="30%" height={26} radius={10} style={{ marginBottom: 8 }} />
          <Bar width="50%" height={14} />
        </div>
        <Bar width={150} height={40} radius={999} style={{ flex: 'none' }} />
      </div>
      <div className="route-shimmer-panel" style={{ padding: '14px 20px' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', gap: 12, flexWrap: 'wrap' }}>
          <Bar width={280} height={38} radius={999} />
          <Bar width={180} height={38} radius={12} />
        </div>
      </div>
      <div className="route-shimmer-grid">
        {Array.from({ length: cards }).map((_, i) => (
          <div key={i} className="route-shimmer-panel" style={{ padding: 18 }}>
            {withImage ? (
              <Bar width="100%" height={116} radius={14} style={{ marginBottom: 14 }} />
            ) : (
              <div style={{ display: 'flex', alignItems: 'center', gap: 12, marginBottom: 14 }}>
                <Bar width={48} height={48} radius={999} style={{ flex: 'none' }} />
                <div style={{ flex: 1 }}>
                  <Bar width="64%" height={15} style={{ marginBottom: 8 }} />
                  <Bar width="42%" height={12} />
                </div>
              </div>
            )}
            <Bar width="78%" height={14} style={{ marginBottom: 10 }} />
            <Bar width="54%" height={12} style={{ marginBottom: 16 }} />
            <div style={{ display: 'flex', justifyContent: 'space-between', gap: 8 }}>
              <Bar width="38%" height={26} radius={999} />
              <Bar width="32%" height={28} radius={999} />
            </div>
          </div>
        ))}
      </div>
    </>
  );
}

function StudentsSkeleton() {
  return (
    <>
      <div className="route-shimmer-kp">
        {[1, 2, 3, 4].map((i) => (
          <div key={i} className="route-shimmer-card">
            <div style={{ flex: 1, minWidth: 0 }}>
              <Bar width="60%" height={12} style={{ marginBottom: 10 }} />
              <Bar width="34%" height={26} style={{ marginBottom: 8 }} />
              <Bar width="74%" height={11} />
            </div>
            <Bar width={40} height={40} radius={12} style={{ flex: 'none' }} />
          </div>
        ))}
      </div>
      <div className="route-shimmer-panel" style={{ padding: '14px 20px' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 12, flexWrap: 'wrap' }}>
          <Bar width={240} height={38} radius={999} />
          <Bar width={140} height={38} radius={12} />
          <Bar width={150} height={38} radius={12} />
          <Bar width={160} height={38} radius={999} style={{ marginLeft: 'auto' }} />
        </div>
      </div>
      <div className="route-shimmer-panel">
        <Bar width="54%" height={32} radius={999} style={{ marginBottom: 16 }} />
        {[1, 2, 3, 4, 5, 6].map((i) => (
          <div key={i} className="route-shimmer-tablerow">
            <Bar width={36} height={36} radius={999} style={{ flex: 'none' }} />
            <div style={{ flex: 1.4, minWidth: 0 }}>
              <Bar width="58%" height={14} style={{ marginBottom: 6 }} />
              <Bar width="42%" height={11} />
            </div>
            <Bar width="22%" height={14} />
            <Bar width={96} height={26} radius={999} style={{ flex: 'none' }} />
            <Bar width={86} height={28} radius={999} style={{ flex: 'none' }} />
          </div>
        ))}
      </div>
    </>
  );
}

function SyllabusSkeleton() {
  return (
    <>
      <div className="route-shimmer-panel" style={{ padding: '26px 24px' }}>
        <Bar width={140} height={14} style={{ marginBottom: 10 }} />
        <Bar width="42%" height={30} radius={10} style={{ marginBottom: 10 }} />
        <Bar width="60%" height={14} />
      </div>
      <div className="route-shimmer-panel" style={{ padding: '18px 22px' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 14, flexWrap: 'wrap' }}>
          <Bar width={260} height={38} radius={12} />
          <Bar width={220} height={36} radius={999} />
          <Bar width={170} height={38} radius={999} />
        </div>
      </div>
      <div className="route-shimmer-stack">
        {[1, 2, 3].map((i) => (
          <div key={i} className="route-shimmer-panel" style={{ padding: 20 }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 14 }}>
              <div>
                <Bar width={80} height={22} radius={999} style={{ marginBottom: 8 }} />
                <Bar width={220} height={18} />
              </div>
              <div style={{ display: 'flex', gap: 8 }}>
                <Bar width={84} height={32} radius={10} />
                <Bar width={64} height={32} radius={10} />
                <Bar width={64} height={32} radius={10} />
              </div>
            </div>
            <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
              <Bar width={130} height={26} radius={999} />
              <Bar width={150} height={26} radius={999} />
              <Bar width={118} height={26} radius={999} />
            </div>
          </div>
        ))}
      </div>
    </>
  );
}

function CalendarSkeleton() {
  return (
    <>
      <div className="route-shimmer-banner">
        <div style={{ flex: 1, minWidth: 0 }}>
          <Bar width="26%" height={26} radius={10} style={{ marginBottom: 8 }} />
          <Bar width="48%" height={14} />
        </div>
        <div style={{ display: 'flex', gap: 10 }}>
          <Bar width={130} height={38} radius={999} />
          <Bar width={130} height={38} radius={999} />
        </div>
      </div>
      <div className="route-shimmer-panel">
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 16 }}>
          <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
            <Bar width={36} height={36} radius={999} />
            <Bar width={150} height={22} />
            <Bar width={36} height={36} radius={999} />
          </div>
          <Bar width={190} height={34} radius={999} />
        </div>
        <div className="route-shimmer-cal-grid">
          {Array.from({ length: 7 }).map((_, i) => (
            <Bar key={`h-${i}`} width="100%" height={22} radius={8} />
          ))}
          {Array.from({ length: 28 }).map((_, i) => (
            <Bar key={`d-${i}`} width="100%" height={68} radius={12} />
          ))}
        </div>
      </div>
    </>
  );
}

function LeaveRequestsSkeleton() {
  return (
    <>
      <div className="route-shimmer-banner">
        <div style={{ flex: 1, minWidth: 0 }}>
          <Bar width="32%" height={26} radius={10} style={{ marginBottom: 8 }} />
          <Bar width="50%" height={14} />
        </div>
        <Bar width={200} height={36} radius={999} />
      </div>
      <div className="route-shimmer-panel">
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 16, gap: 12, flexWrap: 'wrap' }}>
          <Bar width={280} height={34} radius={999} />
          <Bar width={230} height={36} radius={999} />
        </div>
        {[1, 2, 3, 4, 5].map((i) => (
          <div key={i} className="route-shimmer-tablerow">
            <Bar width={36} height={36} radius={999} style={{ flex: 'none' }} />
            <div style={{ flex: 1.2, minWidth: 0 }}>
              <Bar width="55%" height={14} style={{ marginBottom: 6 }} />
              <Bar width="38%" height={11} />
            </div>
            <Bar width="18%" height={14} />
            <Bar width="22%" height={14} />
            <div style={{ display: 'flex', gap: 8, flex: 'none' }}>
              <Bar width={76} height={30} radius={999} />
              <Bar width={76} height={30} radius={999} />
            </div>
          </div>
        ))}
      </div>
    </>
  );
}

function StudentDetailSkeleton() {
  return (
    <>
      <div className="route-shimmer-panel" style={{ padding: 24 }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 18, marginBottom: 18 }}>
          <Bar width={68} height={68} radius={999} style={{ flex: 'none' }} />
          <div style={{ flex: 1 }}>
            <Bar width="34%" height={24} style={{ marginBottom: 8 }} />
            <Bar width="52%" height={14} />
          </div>
          <Bar width={110} height={32} radius={999} />
        </div>
        <Bar width="60%" height={34} radius={999} />
      </div>
      <div className="route-shimmer-panel" style={{ display: 'flex', alignItems: 'center', gap: 28, flexWrap: 'wrap' }}>
        <Bar width={160} height={160} radius={999} style={{ flex: 'none' }} />
        <div className="route-shimmer-kp" style={{ flex: 1, minWidth: 260 }}>
          {[1, 2, 3, 4].map((i) => (
            <div key={i} className="route-shimmer-card" style={{ padding: 14 }}>
              <div style={{ flex: 1 }}>
                <Bar width="55%" height={12} style={{ marginBottom: 10 }} />
                <Bar width="42%" height={24} />
              </div>
            </div>
          ))}
        </div>
      </div>
      <div className="route-shimmer-panel">
        <Bar width={220} height={18} style={{ marginBottom: 14 }} />
        {[1, 2, 3].map((i) => (
          <div key={i} className="route-shimmer-tablerow">
            <Bar width="20%" height={14} />
            <Bar width={96} height={26} radius={999} style={{ flex: 'none' }} />
            <Bar width="18%" height={14} />
            <Bar width="32%" height={14} />
          </div>
        ))}
      </div>
    </>
  );
}

function ProfileSkeleton() {
  return (
    <>
      <div className="route-shimmer-panel" style={{ padding: 24, marginBottom: 20 }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 18, flexWrap: 'wrap' }}>
          <Bar width={78} height={78} radius={999} style={{ flex: 'none' }} />
          <div style={{ flex: 1, minWidth: 180 }}>
            <Bar width={92} height={20} radius={999} style={{ marginBottom: 10 }} />
            <Bar width="38%" height={24} style={{ marginBottom: 8 }} />
            <Bar width="48%" height={14} />
          </div>
          <div style={{ display: 'flex', gap: 10 }}>
            <Bar width={104} height={64} radius={14} />
            <Bar width={104} height={64} radius={14} />
            <Bar width={104} height={64} radius={14} />
          </div>
        </div>
      </div>
      <div className="route-shimmer-body">
        <div className="route-shimmer-panel" style={{ padding: 24 }}>
          <Bar width="42%" height={18} style={{ marginBottom: 18 }} />
          <Bar width="100%" height={42} radius={12} style={{ marginBottom: 14 }} />
          <Bar width="100%" height={42} radius={12} style={{ marginBottom: 14 }} />
          <Bar width="100%" height={42} radius={12} style={{ marginBottom: 14 }} />
          <Bar width={140} height={40} radius={999} style={{ marginLeft: 'auto' }} />
        </div>
        <div className="route-shimmer-panel" style={{ padding: 24 }}>
          <Bar width="46%" height={18} style={{ marginBottom: 16 }} />
          <Bar width="100%" height={44} radius={12} style={{ marginBottom: 10 }} />
          <Bar width="100%" height={44} radius={12} style={{ marginBottom: 10 }} />
          <Bar width="100%" height={44} radius={12} />
        </div>
      </div>
    </>
  );
}

export default function PageShimmerSkeleton({ pathname = '' }) {
  const path = String(pathname).toLowerCase();

  let content = <DashboardSkeleton />;
  if (path.startsWith('/trainer-profile')) {
    content = <ProfileSkeleton />;
  } else if (path.startsWith('/daily-tasks')) {
    content = <DailyTasksSkeleton />;
  } else if (path.startsWith('/attendance')) {
    content = <AttendanceSkeleton />;
  } else if (path.startsWith('/trainers')) {
    content = <CardGridSkeleton cards={6} withImage={false} />;
  } else if (path.startsWith('/course-studio') || path.startsWith('/courses')) {
    content = <CardGridSkeleton cards={6} withImage />;
  } else if (path.startsWith('/students/') || path.startsWith('/admin/students/')) {
    content = <StudentDetailSkeleton />;
  } else if (path.startsWith('/students')) {
    content = <StudentsSkeleton />;
  } else if (path.startsWith('/syllabus')) {
    content = <SyllabusSkeleton />;
  } else if (path.startsWith('/calendar')) {
    content = <CalendarSkeleton />;
  } else if (path.startsWith('/leave-requests')) {
    content = <LeaveRequestsSkeleton />;
  }

  return (
    <div className="route-shimmer" aria-hidden="true">
      {content}
    </div>
  );
}
