import React, { Suspense, lazy } from 'react';
import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom';
import { AuthProvider, useAuth } from './context/AuthContext';
import { DialogProvider } from './context/DialogContext';
import ProtectedRoute from './components/ProtectedRoute';
import LoadingSpinner from './components/LoadingSpinner';
import NotificationSocketManager from './components/NotificationSocketManager';

const Login = lazy(() => import('./pages/Login'));
const AdminDashboard = lazy(() => import('./pages/AdminDashboard'));
const Trainers = lazy(() => import('./pages/Trainers'));
const Courses = lazy(() => import('./pages/Courses'));
const Syllabus = lazy(() => import('./pages/Syllabus'));
const MentorDashboard = lazy(() => import('./pages/MentorDashboard'));
const StudentDashboard = lazy(() => import('./pages/StudentDashboard'));
const Students = lazy(() => import('./pages/Students'));
const StudentDetail = lazy(() => import('./pages/StudentDetail'));
const Attendance = lazy(() => import('./pages/Attendance'));
const DailyTasks = lazy(() => import('./pages/DailyTasks'));
const CalendarPage = lazy(() => import('./pages/CalendarPage'));
const LeaveRequests = lazy(() => import('./pages/LeaveRequests'));
const TrainerProfile = lazy(() => import('./pages/TrainerProfile'));

function HomeRedirect() {
  const { user, loading, getDashboardRoute } = useAuth();

  if (loading) {
    return <LoadingSpinner fullScreen label="Loading Acadeno LMS..." />;
  }

  if (!user) {
    return <Navigate to="/login" replace />;
  }

  return <Navigate to={getDashboardRoute(user.role)} replace />;
}

export default function App() {
  return (
    <BrowserRouter>
      <AuthProvider>
        <DialogProvider>
          <NotificationSocketManager />
        <Suspense fallback={<LoadingSpinner overlay label="Loading page..." />}>
          <Routes>
          {/* Public Authentication */}
          <Route path="/login" element={<Login />} />

          {/* Root / Role Dispatcher */}
          <Route path="/" element={<HomeRedirect />} />

          {/* Role Protected Dashboards */}
          <Route
            path="/admin-dashboard"
            element={
              <ProtectedRoute allowedRoles={['ADMIN', 'admin']}>
                <AdminDashboard />
              </ProtectedRoute>
            }
          />

          <Route
            path="/daily-tasks"
            element={
              <ProtectedRoute allowedRoles={['ADMIN', 'admin', 'TRAINER', 'trainer', 'MENTOR', 'mentor']}>
                <DailyTasks />
              </ProtectedRoute>
            }
          />

          <Route
            path="/trainers"
            element={
              <ProtectedRoute allowedRoles={['ADMIN', 'admin']}>
                <Trainers />
              </ProtectedRoute>
            }
          />

          <Route
            path="/students"
            element={
              <ProtectedRoute allowedRoles={['ADMIN', 'admin', 'TRAINER', 'trainer', 'MENTOR', 'mentor']}>
                <Students />
              </ProtectedRoute>
            }
          />

          <Route
            path="/students/:id"
            element={
              <ProtectedRoute allowedRoles={['ADMIN', 'admin', 'TRAINER', 'trainer', 'MENTOR', 'mentor']}>
                <StudentDetail />
              </ProtectedRoute>
            }
          />

          <Route
            path="/admin/students/:id"
            element={
              <ProtectedRoute allowedRoles={['ADMIN', 'admin']}>
                <StudentDetail />
              </ProtectedRoute>
            }
          />

          <Route
            path="/courses"
            element={
              <ProtectedRoute allowedRoles={['ADMIN', 'admin', 'TRAINER', 'trainer', 'MENTOR', 'mentor']}>
                <Courses />
              </ProtectedRoute>
            }
          />

          <Route
            path="/course-studio"
            element={
              <ProtectedRoute allowedRoles={['ADMIN', 'admin', 'TRAINER', 'trainer', 'MENTOR', 'mentor']}>
                <Courses />
              </ProtectedRoute>
            }
          />

          <Route
            path="/syllabus"
            element={
              <ProtectedRoute allowedRoles={['ADMIN', 'admin', 'TRAINER', 'trainer', 'MENTOR', 'mentor']}>
                <Syllabus />
              </ProtectedRoute>
            }
          />

          <Route
            path="/attendance"
            element={
              <ProtectedRoute allowedRoles={['ADMIN', 'admin', 'TRAINER', 'trainer', 'MENTOR', 'mentor']}>
                <Attendance />
              </ProtectedRoute>
            }
          />

          <Route
            path="/attendance/:id"
            element={
              <ProtectedRoute allowedRoles={['ADMIN', 'admin', 'TRAINER', 'trainer', 'MENTOR', 'mentor']}>
                <Attendance />
              </ProtectedRoute>
            }
          />

          <Route
            path="/calendar"
            element={
              <ProtectedRoute allowedRoles={['ADMIN', 'admin', 'TRAINER', 'trainer', 'MENTOR', 'mentor']}>
                <CalendarPage />
              </ProtectedRoute>
            }
          />

          <Route
            path="/leave-requests"
            element={
              <ProtectedRoute allowedRoles={['ADMIN', 'admin']}>
                <LeaveRequests />
              </ProtectedRoute>
            }
          />

          <Route
            path="/mentor-dashboard"
            element={
              <ProtectedRoute allowedRoles={['MENTOR', 'mentor', 'TRAINER', 'trainer']}>
                <MentorDashboard />
              </ProtectedRoute>
            }
          />

          <Route
            path="/trainer-profile"
            element={
              <ProtectedRoute allowedRoles={['MENTOR', 'mentor', 'TRAINER', 'trainer']}>
                <TrainerProfile />
              </ProtectedRoute>
            }
          />

          <Route
            path="/student-dashboard"
            element={
              <ProtectedRoute allowedRoles={['INTERN', 'intern', 'STUDENT', 'student']}>
                <StudentDashboard />
              </ProtectedRoute>
            }
          />

          {/* Catch-all fallback */}
          <Route path="*" element={<Navigate to="/" replace />} />
          </Routes>
        </Suspense>
        </DialogProvider>
      </AuthProvider>
    </BrowserRouter>
  );
}
