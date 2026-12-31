import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { GraduationCap, Lock, User, AlertCircle } from 'lucide-react';

export default function Login() {
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  const { login, getDashboardRoute } = useAuth();
  const navigate = useNavigate();

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    setLoading(true);

    try {
      const data = await login(username, password);
      const target = getDashboardRoute(data.user.role);
      navigate(target, { replace: true });
    } catch (err) {
      setError(err.message || 'Failed to login. Please check your credentials.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="login-screen">
      <div className="login-box">
        <div className="login-logo-circle" style={{ width: 96, height: 96, background: 'transparent', padding: 0, border: 'none', boxShadow: 'none', borderRadius: 0 }}>
          <img
            src="/acadeno-logo.png"
            alt="Acadeno LMS"
            style={{ width: '100%', height: '100%', objectFit: 'contain', display: 'block' }}
          />
        </div>
        <h2>Institute LMS</h2>
        <p className="login-sub">Sign in to your account</p>

        {error && (
          <div className="login-error-banner">
            <AlertCircle size={18} />
            <span>{error}</span>
          </div>
        )}

        <form onSubmit={handleSubmit} className="login-form">
          <div className="form-group">
            <label htmlFor="login-username">Email or Username</label>
            <div className="input-wrap">
              <User size={18} className="input-icon" />
              <input
                id="login-username"
                type="text"
                placeholder="acadeno_admin@gmail.com or username"
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                required
                autoFocus
              />
            </div>
          </div>

          <div className="form-group">
            <label htmlFor="login-password">Password</label>
            <div className="input-wrap">
              <Lock size={18} className="input-icon" />
              <input
                id="login-password"
                type="password"
                placeholder="••••••••"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                required
              />
            </div>
          </div>

          <button type="submit" className="login-submit-btn" disabled={loading}>
            {loading ? 'Authenticating...' : 'Sign In'}
          </button>
        </form>

        <div className="login-role-guide">
          <span className="guide-title">Smart Role Routing:</span>
          <div className="guide-item">
            <b>Admin:</b> Redirects to Institute Overview & Controls
          </div>
          <div className="guide-item">
            <b>Trainer / Mentor:</b> Redirects to Trainer Workspace
          </div>
          <div className="guide-item">
            <b>Student / Intern:</b> Redirects to Personal Learning Dashboard
          </div>
        </div>
      </div>
    </div>
  );
}
