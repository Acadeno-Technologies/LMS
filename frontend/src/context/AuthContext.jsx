import React, { createContext, useContext, useState, useEffect } from 'react';
import { getCurrentUser, loginApi, logoutApi } from '../api';

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const storedUser = getCurrentUser();
    if (storedUser) {
      setUser(storedUser);
    }
    setLoading(false);
  }, []);

  const login = async (username, password) => {
    const data = await loginApi(username, password);
    if (typeof window !== 'undefined' && window.innerWidth > 900) {
      localStorage.setItem('sidebar_open', 'true');
    }
    setUser(data.user);
    return data;
  };

  const logout = () => {
    logoutApi();
    setUser(null);
  };

  const updateUser = (partial) => {
    setUser((prev) => {
      const next = { ...(prev || {}), ...partial };
      try {
        localStorage.setItem('user', JSON.stringify(next));
      } catch {
        // Ignore storage quota errors
      }
      return next;
    });
  };

  const getDashboardRoute = (role) => {
    const r = (role || '').toUpperCase();
    if (r === 'ADMIN') return '/admin-dashboard';
    if (r === 'MENTOR' || r === 'TRAINER') return '/mentor-dashboard';
    if (r === 'INTERN' || r === 'STUDENT') return '/student-dashboard';
    return '/login';
  };

  return (
    <AuthContext.Provider
      value={{
        user,
        role: user?.role,
        login,
        logout,
        updateUser,
        getDashboardRoute,
        loading,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  return useContext(AuthContext);
}
