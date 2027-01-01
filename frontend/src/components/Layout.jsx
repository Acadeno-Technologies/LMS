import React, { useEffect, useMemo, useRef, useState } from 'react';
import { NavLink, useLocation, useNavigate } from 'react-router-dom';
import { useQueryClient } from '@tanstack/react-query';
import { useAuth } from '../context/AuthContext';
import NotificationBell from './NotificationBell';
import PageShimmerSkeleton from './PageShimmerSkeleton';
import { prefetchRouteQueries, useNotifications } from '../hooks/useQueries';

let lastLayoutPathname = null;

function getUpdatedSidebarRoutes(notifications, isAdmin) {
  const routes = new Set();
  if (!Array.isArray(notifications)) return routes;

  const knownPaths = [
    '/admin-dashboard',
    '/mentor-dashboard',
    '/student-dashboard',
    '/daily-tasks',
    '/attendance',
    '/trainers',
    '/course-studio',
    '/students',
    '/syllabus',
    '/calendar',
    '/leave-requests',
    '/trainer-profile',
  ];

  notifications.forEach((n) => {
    if (!n || n.is_read) return;
    const cat = String(n.category || '').toLowerCase();
    const link = String(n.link || '');
    const text = `${n.title || ''} ${n.message || ''}`.toLowerCase();

    // Check explicit link path first
    const matchedPath = knownPaths.find((p) => link === p || link.startsWith(`${p}?`) || link.startsWith(`${p}/`));
    if (matchedPath) {
      routes.add(matchedPath);
      return;
    }

    if (cat === 'student_verification' || cat === 'assignment' || text.includes('pending verification') || text.includes('enrollment')) {
      routes.add('/students');
    } else if (cat === 'task' || text.includes('task')) {
      routes.add('/daily-tasks');
    } else if (cat === 'attendance' || text.includes('attendance')) {
      routes.add('/attendance');
    } else if (cat === 'leave' || text.includes('leave')) {
      routes.add(isAdmin ? '/leave-requests' : '/mentor-dashboard');
    } else if (cat === 'calendar' || text.includes('holiday') || text.includes('calendar')) {
      routes.add('/calendar');
    } else if (text.includes('syllabus') || text.includes('module')) {
      routes.add('/syllabus');
    } else if (text.includes('course')) {
      routes.add('/course-studio');
    } else if (text.includes('trainer') || text.includes('mentor')) {
      routes.add(isAdmin ? '/trainers' : '/mentor-dashboard');
    }
  });

  return routes;
}

export default function Layout({ children, activeTab = 'dashboard' }) {
  const { user, logout } = useAuth();
  const location = useLocation();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const isAdminUser = user?.role?.toUpperCase() === 'ADMIN';
  const [showRouteSplash, setShowRouteSplash] = useState(() => {
    const prefersReduced =
      typeof window !== 'undefined' &&
      window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    if (prefersReduced) return false;
    return Boolean(lastLayoutPathname && lastLayoutPathname !== location.pathname);
  });

  useEffect(() => {
    const changed = Boolean(lastLayoutPathname && lastLayoutPathname !== location.pathname);
    lastLayoutPathname = location.pathname;
    if (!changed) return;
    if (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) return;
    setShowRouteSplash(true);
    const timer = setTimeout(() => setShowRouteSplash(false), 440);
    return () => clearTimeout(timer);
  }, [location.pathname]);

  useEffect(() => {
    if (!showRouteSplash) return;
    const timer = setTimeout(() => setShowRouteSplash(false), 440);
    return () => clearTimeout(timer);
  }, [showRouteSplash]);
  const { data: queriedNotifs } = useNotifications();
  const updatedRoutes = useMemo(
    () => getUpdatedSidebarRoutes(queriedNotifs?.results, isAdminUser),
    [queriedNotifs, isAdminUser]
  );
  const renderDot = (path) =>
    updatedRoutes.has(path) ? <span className="nav-dot" aria-label="Has unread updates" /> : null;
  const pbRef = useRef(null);
  const contentRef = useRef(null);
  const sideRef = useRef(null);
  const prefetchTimerRef = useRef(null);

  useEffect(() => {
    return () => {
      if (prefetchTimerRef.current) clearTimeout(prefetchTimerRef.current);
    };
  }, []);

  useEffect(() => {
    const contentEl = contentRef.current;
    const pbEl = pbRef.current;
    if (!pbEl) return;

    const updateProgress = () => {
      if (contentEl && window.innerWidth > 960) {
        const max = Math.max(1, contentEl.scrollHeight - contentEl.clientHeight);
        pbEl.style.transform = `scaleX(${Math.min(1, Math.max(0, contentEl.scrollTop / max))})`;
      } else {
        const max = Math.max(1, document.documentElement.scrollHeight - window.innerHeight);
        pbEl.style.transform = `scaleX(${Math.min(1, Math.max(0, window.scrollY / max))})`;
      }
    };

    contentEl?.addEventListener('scroll', updateProgress, { passive: true });
    window.addEventListener('scroll', updateProgress, { passive: true });
    window.addEventListener('resize', updateProgress, { passive: true });
    updateProgress();

    return () => {
      contentEl?.removeEventListener('scroll', updateProgress);
      window.removeEventListener('scroll', updateProgress);
      window.removeEventListener('resize', updateProgress);
    };
  }, []);

  useEffect(() => {
    const sideEl = sideRef.current;
    if (!sideEl) return;
    Array.from(sideEl.children).forEach((el) => {
      el.classList.remove('rv');
      el.style.animationDelay = '';
    });
  }, []);
  const [sidebarOpen, setSidebarOpen] = useState(() => {
    const saved = localStorage.getItem('sidebar_open');
    if (saved !== null) return saved === 'true';
    return typeof window !== 'undefined' ? window.innerWidth > 960 : true;
  });

  const toggleSidebar = () => {
    setSidebarOpen((prev) => {
      const next = !prev;
      localStorage.setItem('sidebar_open', String(next));
      return next;
    });
  };

  const handleLogout = () => {
    logout();
    navigate('/login');
  };

  const displayName = user?.first_name ? `${user.first_name} ${user.last_name || ''}`.trim() : (user?.username || 'Admin');
  const roleSub = user?.role === 'ADMIN' ? 'Institute office' : (user?.role === 'MENTOR' ? 'Trainer / Mentor' : 'Student');
  const initials = displayName.slice(0, 2).toUpperCase();

  return (
    <div className={`frame ${!sidebarOpen ? 'side-collapsed' : ''}`}>
      <div id="pb" ref={pbRef} aria-hidden="true" />
      {sidebarOpen && (
        <div
          className="mobile-side-backdrop"
          onClick={() => setSidebarOpen(false)}
          aria-hidden="true"
        />
      )}
      <aside className={`side ${!isAdminUser ? 'side-compact' : ''}`} ref={sideRef}>
        <div className="side-header-row">
          <NavLink to="/" className="logo" aria-label="Acadeno LMS home">
            <img
              src="/acadeno-wordmark.png"
              alt="Acadeno — Where Technology Builds Careers"
              className="side-logo-img"
            />
          </NavLink>
          <button
            type="button"
            className="side-close-btn"
            onClick={toggleSidebar}
            title="Close Sidebar Menu"
            aria-label="Close Sidebar Menu"
          >
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round">
              <line x1="6" y1="6" x2="18" y2="18" />
              <line x1="18" y1="6" x2="6" y2="18" />
            </svg>
          </button>
        </div>

        <nav
          id="nav"
          aria-label="Main"
          onPointerOver={(e) => {
            const link = e.target.closest('a[href]');
            if (!link) return;
            const href = link.getAttribute('href');
            if (prefetchTimerRef.current) clearTimeout(prefetchTimerRef.current);
            prefetchTimerRef.current = setTimeout(() => {
              prefetchRouteQueries(queryClient, href, isAdminUser);
            }, 250);
          }}
          onPointerOut={(e) => {
            if (!e.relatedTarget || !e.currentTarget.contains(e.relatedTarget)) {
              if (prefetchTimerRef.current) clearTimeout(prefetchTimerRef.current);
            }
          }}
          onFocus={(e) => {
            const link = e.target.closest('a[href]');
            if (link) prefetchRouteQueries(queryClient, link.getAttribute('href'), isAdminUser);
          }}
          onClick={(e) => {
            if (prefetchTimerRef.current) clearTimeout(prefetchTimerRef.current);
            if (window.innerWidth <= 960 && e.target.closest('a')) {
              setSidebarOpen(false);
            }
          }}
        >
          {user?.role?.toUpperCase() === 'ADMIN' && (
            <>
              <NavLink to="/admin-dashboard" className={({ isActive }) => (isActive ? 'active' : '')}>
                <i className="nav-ic" aria-hidden="true">
                  <svg className="i" viewBox="0 0 24 24" aria-hidden="true">
                    <rect x="3" y="3" width="8" height="8" rx="2" />
                    <rect x="13" y="3" width="8" height="5" rx="2" />
                    <rect x="13" y="10" width="8" height="11" rx="2" />
                    <rect x="3" y="13" width="8" height="8" rx="2" />
                  </svg>
                  {renderDot('/admin-dashboard')}
                </i>
                <span>Dashboard</span>
              </NavLink>

              <NavLink to="/daily-tasks" className={({ isActive }) => (isActive ? 'active' : '')}>
                <i className="nav-ic" aria-hidden="true">
                  <svg className="i" viewBox="0 0 24 24" aria-hidden="true">
                    <rect x="9" y="2.5" width="6" height="3.5" rx="1.2" />
                    <path d="M9 4.2H7a2 2 0 0 0-2 2v13a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-13a2 2 0 0 0-2-2h-2" />
                    <path d="M9.2 13.4l2 2 3.8-4" />
                  </svg>
                  {renderDot('/daily-tasks')}
                </i>
                <span>Day-to-Day Tasks</span>
              </NavLink>

              <NavLink to="/attendance" className={({ isActive }) => (isActive ? 'active' : '')}>
                <i className="nav-ic" aria-hidden="true">
                  <svg className="i" viewBox="0 0 24 24" aria-hidden="true">
                    <rect x="3.5" y="3.5" width="17" height="17" rx="4.5" />
                    <path d="M8.5 12.2l2.4 2.5 4.8-5.1" />
                  </svg>
                  {renderDot('/attendance')}
                </i>
                <span>Student Attendance</span>
              </NavLink>

              <NavLink to="/trainers" className={({ isActive }) => (isActive ? 'active' : '')}>
                <i className="nav-ic" aria-hidden="true">
                  <svg className="i" viewBox="0 0 24 24" aria-hidden="true">
                    <circle cx="9" cy="8" r="3.5" />
                    <path d="M2.5 20c0-3.6 2.9-6 6.5-6s6.5 2.4 6.5 6" />
                    <circle cx="17.5" cy="9" r="2.5" />
                    <path d="M17 14.2c2.6.2 4.5 2 4.5 5.3" />
                  </svg>
                  {renderDot('/trainers')}
                </i>
                <span>Trainers</span>
              </NavLink>

              <NavLink to="/course-studio" className={({ isActive }) => (isActive ? 'active' : '')}>
                <i className="nav-ic" aria-hidden="true">
                  <svg className="i" viewBox="0 0 24 24" aria-hidden="true">
                    <rect x="3" y="4.5" width="18" height="12.5" rx="2.5" />
                    <path d="M8.5 20.5h7M12 17v3.5" />
                    <path d="M10.5 8.5l4.2 2.3-4.2 2.3V8.5z" />
                  </svg>
                  {renderDot('/course-studio')}
                </i>
                <span>Course Studio</span>
              </NavLink>

              <NavLink to="/students" className={({ isActive }) => (isActive ? 'active' : '')}>
                <i className="nav-ic" aria-hidden="true">
                  <svg className="i" viewBox="0 0 24 24" aria-hidden="true">
                    <path d="M12 4L2 9l10 5 10-5-10-5z" />
                    <path d="M6 11.5V16c0 1.5 2.7 3 6 3s6-1.5 6-3v-4.5" />
                    <path d="M22 9v6" />
                  </svg>
                  {renderDot('/students')}
                </i>
                <span>Student</span>
              </NavLink>

              <NavLink to="/syllabus" className={({ isActive }) => (isActive ? 'active' : '')}>
                <i className="nav-ic" aria-hidden="true">
                  <svg className="i" viewBox="0 0 24 24" aria-hidden="true">
                    <path d="M2.5 6.5A2.5 2.5 0 0 1 5 4h5a2 2 0 0 1 2 2v13.5a2 2 0 0 0-2-2H5a2.5 2.5 0 0 1-2.5-2.5v-8.5z" />
                    <path d="M21.5 6.5A2.5 2.5 0 0 0 19 4h-5a2 2 0 0 0-2 2v13.5a2 2 0 0 1 2-2h5a2.5 2.5 0 0 0 2.5-2.5v-8.5z" />
                  </svg>
                  {renderDot('/syllabus')}
                </i>
                <span>Syllabus</span>
              </NavLink>

              <NavLink to="/calendar" className={({ isActive }) => (isActive ? 'active' : '')}>
                <i className="nav-ic" aria-hidden="true">
                  <svg className="i" viewBox="0 0 24 24" aria-hidden="true">
                    <rect x="3.5" y="5" width="17" height="15.5" rx="3" />
                    <path d="M8 2.8v4M16 2.8v4M3.5 10h17" />
                  </svg>
                  {renderDot('/calendar')}
                </i>
                <span>Calendar</span>
              </NavLink>

              <NavLink to="/leave-requests" className={({ isActive }) => (isActive ? 'active' : '')}>
                <i className="nav-ic" aria-hidden="true">
                  <svg className="i" viewBox="0 0 24 24" aria-hidden="true">
                    <path d="M7 3.5h7l5 5v10.5a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2v-13.5a2 2 0 0 1 2-2z" />
                    <path d="M14 3.5v5h5" />
                    <path d="M9 12.5h6M9 16h4" />
                  </svg>
                  {renderDot('/leave-requests')}
                </i>
                <span>Leave Request</span>
              </NavLink>
            </>
          )}

          {(user?.role?.toUpperCase() === 'MENTOR' || user?.role?.toUpperCase() === 'TRAINER') && (
            <>
              <NavLink to="/mentor-dashboard" className={({ isActive }) => (isActive ? 'active' : '')}>
                <i className="nav-ic" aria-hidden="true">
                  <svg className="i" viewBox="0 0 24 24" aria-hidden="true">
                    <rect x="3" y="3" width="8" height="8" rx="2" />
                    <rect x="13" y="3" width="8" height="5" rx="2" />
                    <rect x="13" y="10" width="8" height="11" rx="2" />
                    <rect x="3" y="13" width="8" height="8" rx="2" />
                  </svg>
                  {renderDot('/mentor-dashboard')}
                </i>
                <span>Dashboard</span>
              </NavLink>

              <NavLink to="/daily-tasks" className={({ isActive }) => (isActive ? 'active' : '')}>
                <i className="nav-ic" aria-hidden="true">
                  <svg className="i" viewBox="0 0 24 24" aria-hidden="true">
                    <rect x="9" y="2.5" width="6" height="3.5" rx="1.2" />
                    <path d="M9 4.2H7a2 2 0 0 0-2 2v13a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-13a2 2 0 0 0-2-2h-2" />
                    <path d="M9.2 13.4l2 2 3.8-4" />
                  </svg>
                  {renderDot('/daily-tasks')}
                </i>
                <span>Day-to-Day Tasks</span>
              </NavLink>

              <NavLink to="/attendance" className={({ isActive }) => (isActive ? 'active' : '')}>
                <i className="nav-ic" aria-hidden="true">
                  <svg className="i" viewBox="0 0 24 24" aria-hidden="true">
                    <rect x="3.5" y="3.5" width="17" height="17" rx="4.5" />
                    <path d="M8.5 12.2l2.4 2.5 4.8-5.1" />
                  </svg>
                  {renderDot('/attendance')}
                </i>
                <span>Student Attendance</span>
              </NavLink>

              <NavLink to="/students" className={({ isActive }) => (isActive ? 'active' : '')}>
                <i className="nav-ic" aria-hidden="true">
                  <svg className="i" viewBox="0 0 24 24" aria-hidden="true">
                    <path d="M12 4L2 9l10 5 10-5-10-5z" />
                    <path d="M6 11.5V16c0 1.5 2.7 3 6 3s6-1.5 6-3v-4.5" />
                    <path d="M22 9v6" />
                  </svg>
                  {renderDot('/students')}
                </i>
                <span>Student</span>
              </NavLink>

              <NavLink to="/syllabus" className={({ isActive }) => (isActive ? 'active' : '')}>
                <i className="nav-ic" aria-hidden="true">
                  <svg className="i" viewBox="0 0 24 24" aria-hidden="true">
                    <path d="M2.5 6.5A2.5 2.5 0 0 1 5 4h5a2 2 0 0 1 2 2v13.5a2 2 0 0 0-2-2H5a2.5 2.5 0 0 1-2.5-2.5v-8.5z" />
                    <path d="M21.5 6.5A2.5 2.5 0 0 0 19 4h-5a2 2 0 0 0-2 2v13.5a2 2 0 0 1 2-2h5a2.5 2.5 0 0 0 2.5-2.5v-8.5z" />
                  </svg>
                  {renderDot('/syllabus')}
                </i>
                <span>Syllabus</span>
              </NavLink>

              <NavLink to="/calendar" className={({ isActive }) => (isActive ? 'active' : '')}>
                <i className="nav-ic" aria-hidden="true">
                  <svg className="i" viewBox="0 0 24 24" aria-hidden="true">
                    <rect x="3.5" y="5" width="17" height="15.5" rx="3" />
                    <path d="M8 2.8v4M16 2.8v4M3.5 10h17" />
                  </svg>
                  {renderDot('/calendar')}
                </i>
                <span>Calendar</span>
              </NavLink>

              <NavLink to="/trainer-profile" className={({ isActive }) => (isActive ? 'active' : '')}>
                <i className="nav-ic" aria-hidden="true">
                  <svg className="i" viewBox="0 0 24 24" aria-hidden="true">
                    <circle cx="12" cy="8.2" r="3.6" />
                    <path d="M4.8 19.6c0-3.6 3.2-6 7.2-6s7.2 2.4 7.2 6" />
                  </svg>
                  {renderDot('/trainer-profile')}
                </i>
                <span>My Profile</span>
              </NavLink>
            </>
          )}

          {(user?.role?.toUpperCase() === 'INTERN' || user?.role?.toUpperCase() === 'STUDENT') && (

            <NavLink to="/student-dashboard" className={({ isActive }) => (isActive ? 'active' : '')}>
              <i className="nav-ic" aria-hidden="true">
                <svg className="i" viewBox="0 0 24 24" aria-hidden="true">
                  <rect x="3" y="3" width="8" height="8" rx="2" />
                  <rect x="13" y="3" width="8" height="5" rx="2" />
                  <rect x="13" y="10" width="8" height="11" rx="2" />
                  <rect x="3" y="13" width="8" height="8" rx="2" />
                </svg>
                {renderDot('/student-dashboard')}
              </i>
              <span>My Portal</span>
            </NavLink>
          )}
        </nav>

        <div className="side-foot">
          <button className="logout" onClick={handleLogout}>
            <i className="nav-ic" aria-hidden="true">
              <svg className="i" viewBox="0 0 24 24" aria-hidden="true">
                <path d="M9 4H6a2 2 0 0 0-2 2v12a2 2 0 0 0 2 2h3" />
                <path d="M16 8l4 4-4 4M20 12H9" />
              </svg>
            </i>
            <span>Logout</span>
          </button>
          {user?.is_staff && (
            <a
              href="/admin/"
              target="_blank"
              rel="noreferrer"
              className="linkbtn"
            >
              Open Django Admin
            </a>
          )}
        </div>
      </aside>

      <div className="content" ref={contentRef}>
        <header className="top">
          <div style={{ display: 'flex', alignItems: 'center', gap: 10, flex: 1, minWidth: 0 }}>
            {/* 3-Line Hamburger Button (shown when sidebar is closed) */}
            {!sidebarOpen && (
              <button
                type="button"
                className="sidebar-toggle-btn"
                onClick={toggleSidebar}
                title="Open Sidebar Menu"
                aria-label="Open Sidebar Menu"
              >
                <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round">
                  <line className="hb-line hb-top" x1="3" y1="6" x2="21" y2="6" />
                  <line className="hb-line hb-mid" x1="3" y1="12" x2="21" y2="12" />
                  <line className="hb-line hb-bot" x1="3" y1="18" x2="21" y2="18" />
                </svg>
              </button>
            )}
            <NavLink to="/" className="top-brand">
              <img src="/acadeno-logo.png" alt="Acadeno LMS" className="top-brand-logo" />
              <span>Acadeno LMS</span>
            </NavLink>
          </div>
          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            <NotificationBell />
            <div
              className="user"
              onClick={() => {
                if (user?.role?.toUpperCase() === 'MENTOR' || user?.role?.toUpperCase() === 'TRAINER') {
                  navigate('/trainer-profile');
                }
              }}
              style={
                user?.role?.toUpperCase() === 'MENTOR' || user?.role?.toUpperCase() === 'TRAINER'
                  ? { cursor: 'pointer' }
                  : undefined
              }
              title={
                user?.role?.toUpperCase() === 'MENTOR' || user?.role?.toUpperCase() === 'TRAINER'
                  ? 'Open My Profile'
                  : undefined
              }
            >
            <span id="uavw">
              <span className="av top-av" style={{ '--h': 262 }}>
                {initials}
              </span>
            </span>
            <div className="who">
              <b id="uname">{displayName}</b>
              <small id="usub">{roleSub}</small>
            </div>
            <button
              className="toplogout"
              onClick={(e) => {
                e.stopPropagation();
                handleLogout();
              }}
              aria-label="Logout"
            >
              <svg className="i" viewBox="0 0 24 24" aria-hidden="true">
                <path d="M9 4H6a2 2 0 0 0-2 2v12a2 2 0 0 0 2 2h3" />
                <path d="M16 8l4 4-4 4M20 12H9" />
              </svg>
            </button>
          </div>
          </div>
        </header>

        <div className="view-stage">
          {showRouteSplash && <PageShimmerSkeleton pathname={location.pathname} />}
          <main id="view" key={location.pathname} className="view-enter" tabIndex="-1">
            {children}
          </main>
        </div>
      </div>
    </div>
  );
}
