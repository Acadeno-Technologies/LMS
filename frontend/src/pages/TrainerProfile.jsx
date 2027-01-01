import React, { useEffect, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import {
  User,
  Mail,
  Phone,
  Briefcase,
  Award,
  Image as ImageIcon,
  Lock,
  Eye,
  EyeOff,
  Save,
  CheckCircle2,
  AlertCircle,
  BookOpen,
  Users,
  ClipboardList,
  Calendar,
  Building2,
  IdCard,
} from 'lucide-react';
import Layout from '../components/Layout';
import LoadingSpinner from '../components/LoadingSpinner';
import { fetchWithAuth } from '../api';
import { useAuth } from '../context/AuthContext';

export default function TrainerProfile() {
  const { user, updateUser } = useAuth();
  const queryClient = useQueryClient();

  const [form, setForm] = useState({
    full_name: '',
    email: '',
    phone: '',
    designation: '',
    experience: '',
    photo_url: '',
  });
  const [savingProfile, setSavingProfile] = useState(false);
  const [profileFeedback, setProfileFeedback] = useState({ type: '', text: '' });
  const [avatarLoadError, setAvatarLoadError] = useState(false);

  const [pwForm, setPwForm] = useState({
    old_password: '',
    new_password: '',
    confirm_password: '',
  });
  const [showPw, setShowPw] = useState({ old: false, next: false, confirm: false });
  const [savingPw, setSavingPw] = useState(false);
  const [pwFeedback, setPwFeedback] = useState({ type: '', text: '' });

  const {
    data: profile,
    isLoading,
    error,
  } = useQuery({
    queryKey: ['trainer-profile'],
    queryFn: ({ signal }) => fetchWithAuth('/api/trainer/profile/', { signal }),
    staleTime: 2 * 60 * 1000,
  });

  useEffect(() => {
    if (!profile || Array.isArray(profile)) return;
    setForm({
      full_name: profile.full_name || '',
      email: profile.email || '',
      phone: profile.phone || '',
      designation: profile.designation || '',
      experience:
        profile.experience !== null && profile.experience !== undefined
          ? String(profile.experience)
          : '',
      photo_url: profile.photo || '',
    });
    setAvatarLoadError(false);
  }, [profile]);

  const handleFieldChange = (field) => (e) => {
    const value = e.target.value;
    setForm((prev) => ({ ...prev, [field]: value }));
    if (field === 'photo_url') setAvatarLoadError(false);
    if (profileFeedback.text) setProfileFeedback({ type: '', text: '' });
  };

  const handleSaveProfile = async (e) => {
    e.preventDefault();
    const cleanedName = form.full_name.trim();
    if (!cleanedName) {
      setProfileFeedback({ type: 'error', text: 'Full name cannot be empty.' });
      return;
    }

    setSavingProfile(true);
    setProfileFeedback({ type: '', text: '' });

    try {
      const payload = {
        name: cleanedName,
        email: form.email.trim(),
        phone: form.phone.trim(),
        designation: form.designation.trim(),
        experience: form.experience.trim() === '' ? null : form.experience.trim(),
        photo_url: form.photo_url.trim(),
      };

      const updated = await fetchWithAuth('/api/trainer/profile/', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });

      queryClient.setQueryData(['trainer-profile'], updated);
      queryClient.invalidateQueries({ queryKey: ['mentor-dashboard'] });

      updateUser({
        first_name: updated.first_name ?? cleanedName.split(' ')[0],
        last_name: updated.last_name ?? cleanedName.split(' ').slice(1).join(' '),
        email: updated.email ?? payload.email,
      });

      setProfileFeedback({
        type: 'success',
        text: 'Your profile has been updated successfully.',
      });
    } catch (err) {
      setProfileFeedback({
        type: 'error',
        text: err.message || 'Failed to update profile.',
      });
    } finally {
      setSavingProfile(false);
    }
  };

  const handleChangePassword = async (e) => {
    e.preventDefault();
    setPwFeedback({ type: '', text: '' });

    if (!pwForm.old_password || !pwForm.new_password) {
      setPwFeedback({ type: 'error', text: 'Please fill in both password fields.' });
      return;
    }
    if (pwForm.new_password.length < 6) {
      setPwFeedback({
        type: 'error',
        text: 'New password must be at least 6 characters long.',
      });
      return;
    }
    if (pwForm.new_password !== pwForm.confirm_password) {
      setPwFeedback({
        type: 'error',
        text: 'New password and confirmation do not match.',
      });
      return;
    }

    setSavingPw(true);
    try {
      await fetchWithAuth('/api/admin/change-password/', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          old_password: pwForm.old_password,
          new_password: pwForm.new_password,
        }),
      });
      setPwForm({ old_password: '', new_password: '', confirm_password: '' });
      setPwFeedback({
        type: 'success',
        text: 'Password changed successfully.',
      });
    } catch (err) {
      setPwFeedback({
        type: 'error',
        text: err.message || 'Current password is incorrect or update failed.',
      });
    } finally {
      setSavingPw(false);
    }
  };

  if (isLoading) {
    return (
      <Layout activeTab="profile">
        <LoadingSpinner label="Loading your profile..." />
      </Layout>
    );
  }

  if (error || !profile || Array.isArray(profile)) {
    return (
      <Layout activeTab="profile">
        <div
          className="card empty"
          style={{ margin: '40px auto', maxWidth: 460, color: '#dc2626' }}
        >
          {error?.message || 'Unable to load trainer profile. Please try again.'}
        </div>
      </Layout>
    );
  }

  const displayName = form.full_name.trim() || profile.full_name || user?.username || 'Trainer';
  const nameParts = displayName.split(/\s+/).filter(Boolean);
  const computedInitials =
    nameParts.length > 0
      ? (nameParts[0][0] + (nameParts.length > 1 ? nameParts[nameParts.length - 1][0] : '')).toUpperCase()
      : profile.initials || 'TR';
  const previewPhoto = form.photo_url.trim();
  const showAvatarImg = Boolean(previewPhoto) && !avatarLoadError;
  const handledDomains = Array.isArray(profile.handled_domains) ? profile.handled_domains : [];

  const labelStyle = {
    display: 'flex',
    alignItems: 'center',
    gap: 6,
    fontSize: 12.5,
    fontWeight: 700,
    color: 'var(--ink)',
    marginBottom: 6,
  };

  const inputStyle = {
    width: '100%',
    height: 42,
    borderRadius: 12,
    border: '1px solid var(--line)',
    background: '#fafaff',
    padding: '0 13px',
    font: 'inherit',
    fontSize: 13.5,
    color: 'var(--ink)',
    outline: 'none',
    transition: 'border-color .15s, box-shadow .15s',
  };

  const bannerStyle = (type) => ({
    display: 'flex',
    alignItems: 'center',
    gap: 8,
    padding: '11px 14px',
    borderRadius: 12,
    fontSize: 13,
    fontWeight: 600,
    marginBottom: 16,
    background: type === 'success' ? '#f0fdf4' : '#fef2f2',
    border: `1px solid ${type === 'success' ? '#bbf7d0' : '#fecaca'}`,
    color: type === 'success' ? '#15803d' : '#dc2626',
  });

  return (
    <Layout activeTab="profile">
      {/* Header Summary Card */}
      <div
        className="card"
        style={{
          padding: 24,
          marginBottom: 22,
          background: 'linear-gradient(135deg, #5b3fe0 0%, #7c5cf6 58%, #4a8de8 100%)',
          color: '#fff',
          border: 'none',
          boxShadow: '0 18px 36px -20px rgba(91,63,224,.65)',
        }}
      >
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            flexWrap: 'wrap',
            gap: 18,
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: 18, minWidth: 0 }}>
            {showAvatarImg ? (
              <img
                src={previewPhoto}
                alt={displayName}
                onError={() => setAvatarLoadError(true)}
                style={{
                  width: 78,
                  height: 78,
                  borderRadius: '50%',
                  objectFit: 'cover',
                  border: '3px solid rgba(255,255,255,.55)',
                  background: 'rgba(255,255,255,.2)',
                  flex: 'none',
                }}
              />
            ) : (
              <div
                style={{
                  width: 78,
                  height: 78,
                  borderRadius: '50%',
                  display: 'grid',
                  placeItems: 'center',
                  fontSize: 26,
                  fontWeight: 800,
                  letterSpacing: '0.03em',
                  background: 'rgba(255,255,255,.22)',
                  border: '3px solid rgba(255,255,255,.45)',
                  color: '#fff',
                  flex: 'none',
                }}
              >
                {computedInitials}
              </div>
            )}

            <div style={{ minWidth: 0 }}>
              <div
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: 6,
                  fontSize: 11.5,
                  fontWeight: 700,
                  padding: '4px 10px',
                  borderRadius: 999,
                  background: 'rgba(255,255,255,.18)',
                  marginBottom: 8,
                }}
              >
                <IdCard size={13} />
                {profile.employee_id || `EMP-${String(profile.id).padStart(4, '0')}`}
              </div>
              <h1 style={{ margin: 0, fontSize: 25, fontWeight: 800, lineHeight: 1.2 }}>
                {displayName}
              </h1>
              <p style={{ margin: '5px 0 0', fontSize: 13.5, opacity: 0.92 }}>
                {form.designation.trim() || profile.designation || 'Trainer / Mentor'}
                {profile.domain_name ? ` · ${profile.domain_name}` : ''}
              </p>
            </div>
          </div>

          <div
            style={{
              display: 'flex',
              gap: 12,
              flexWrap: 'wrap',
            }}
          >
            {[
              { icon: Users, label: 'Students', value: profile.students_count ?? 0 },
              { icon: ClipboardList, label: 'Open Tasks', value: profile.open_tasks_count ?? 0 },
              {
                icon: Award,
                label: 'Experience',
                value:
                  form.experience.trim() !== ''
                    ? `${form.experience.trim()} yr${Number(form.experience) === 1 ? '' : 's'}`
                    : '—',
              },
            ].map((stat) => (
              <div
                key={stat.label}
                style={{
                  minWidth: 108,
                  padding: '12px 16px',
                  borderRadius: 14,
                  background: 'rgba(255,255,255,.16)',
                  backdropFilter: 'blur(6px)',
                }}
              >
                <div
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    gap: 5,
                    fontSize: 11.5,
                    opacity: 0.88,
                    marginBottom: 4,
                  }}
                >
                  <stat.icon size={13} />
                  {stat.label}
                </div>
                <div style={{ fontSize: 20, fontWeight: 800 }}>{stat.value}</div>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* Main 2-Column Responsive Layout */}
      <div
        style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 340px), 1fr))',
          gap: 20,
          alignItems: 'start',
        }}
      >
        {/* Left: Edit Profile Form */}
        <section className="card" style={{ padding: 24 }}>
          <div style={{ marginBottom: 18 }}>
            <h2 style={{ margin: 0, fontSize: 18, fontWeight: 800, color: 'var(--ink)' }}>
              Edit Profile Details
            </h2>
            <p style={{ margin: '4px 0 0', fontSize: 13, color: 'var(--mute)' }}>
              Update your contact details, designation, experience, and profile photo.
            </p>
          </div>

          {profileFeedback.text && (
            <div style={bannerStyle(profileFeedback.type)} role="status">
              {profileFeedback.type === 'success' ? (
                <CheckCircle2 size={16} />
              ) : (
                <AlertCircle size={16} />
              )}
              <span>{profileFeedback.text}</span>
            </div>
          )}

          <form onSubmit={handleSaveProfile} autoComplete="off">
            <div style={{ marginBottom: 14 }}>
              <label htmlFor="tp-name" style={labelStyle}>
                <User size={14} color="var(--v)" /> Full Name
              </label>
              <input
                id="tp-name"
                type="text"
                required
                maxLength={100}
                value={form.full_name}
                onChange={handleFieldChange('full_name')}
                placeholder="Enter your full name"
                style={inputStyle}
              />
            </div>

            <div
              style={{
                display: 'grid',
                gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 200px), 1fr))',
                gap: 14,
                marginBottom: 14,
              }}
            >
              <div>
                <label htmlFor="tp-email" style={labelStyle}>
                  <Mail size={14} color="var(--v)" /> Email Address
                </label>
                <input
                  id="tp-email"
                  type="email"
                  value={form.email}
                  onChange={handleFieldChange('email')}
                  placeholder="name@acadeno.example"
                  style={inputStyle}
                />
              </div>

              <div>
                <label htmlFor="tp-phone" style={labelStyle}>
                  <Phone size={14} color="var(--v)" /> Phone Number
                </label>
                <input
                  id="tp-phone"
                  type="tel"
                  maxLength={20}
                  value={form.phone}
                  onChange={handleFieldChange('phone')}
                  placeholder="Enter phone number"
                  style={inputStyle}
                />
              </div>
            </div>

            <div
              style={{
                display: 'grid',
                gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 200px), 1fr))',
                gap: 14,
                marginBottom: 14,
              }}
            >
              <div>
                <label htmlFor="tp-designation" style={labelStyle}>
                  <Briefcase size={14} color="var(--v)" /> Designation
                </label>
                <input
                  id="tp-designation"
                  type="text"
                  maxLength={100}
                  value={form.designation}
                  onChange={handleFieldChange('designation')}
                  placeholder="e.g. Senior Python Trainer"
                  style={inputStyle}
                />
              </div>

              <div>
                <label htmlFor="tp-experience" style={labelStyle}>
                  <Award size={14} color="var(--v)" /> Experience (Years)
                </label>
                <input
                  id="tp-experience"
                  type="number"
                  min="0"
                  max="60"
                  step="0.5"
                  value={form.experience}
                  onChange={handleFieldChange('experience')}
                  placeholder="e.g. 3"
                  style={inputStyle}
                />
              </div>
            </div>

            <div style={{ marginBottom: 20 }}>
              <label htmlFor="tp-photo" style={labelStyle}>
                <ImageIcon size={14} color="var(--v)" /> Profile Photo URL (Optional)
              </label>
              <input
                id="tp-photo"
                type="text"
                maxLength={255}
                value={form.photo_url}
                onChange={handleFieldChange('photo_url')}
                placeholder="https://example.com/photo.jpg"
                style={inputStyle}
              />
              {avatarLoadError && previewPhoto && (
                <small style={{ display: 'block', marginTop: 5, color: '#d97706', fontSize: 12 }}>
                  Could not load preview from this URL — your initials will be shown instead.
                </small>
              )}
            </div>

            <div style={{ display: 'flex', justifyContent: 'flex-end' }}>
              <button
                type="submit"
                className="btn"
                disabled={savingProfile}
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: 8,
                  padding: '11px 22px',
                  borderRadius: 999,
                  background: 'var(--v)',
                  color: '#fff',
                  border: 'none',
                  fontWeight: 700,
                  cursor: savingProfile ? 'not-allowed' : 'pointer',
                  opacity: savingProfile ? 0.72 : 1,
                }}
              >
                <Save size={15} />
                {savingProfile ? 'Saving...' : 'Save Changes'}
              </button>
            </div>
          </form>
        </section>

        {/* Right Column: Account Info + Change Password */}
        <div style={{ display: 'flex', flexDirection: 'column', gap: 20 }}>
          {/* Read-only Work Info */}
          <section className="card" style={{ padding: 24 }}>
            <h2 style={{ margin: '0 0 4px', fontSize: 18, fontWeight: 800, color: 'var(--ink)' }}>
              Workspace Information
            </h2>
            <p style={{ margin: '0 0 16px', fontSize: 13, color: 'var(--mute)' }}>
              Managed by your institute administrator.
            </p>

            <div style={{ display: 'grid', gap: 12 }}>
              {[
                { icon: User, label: 'Username', value: profile.username || user?.username || '—' },
                { icon: IdCard, label: 'Employee ID', value: profile.employee_id || '—' },
                { icon: Building2, label: 'Department', value: profile.department_name || 'Not assigned' },
                { icon: Calendar, label: 'Joined On', value: profile.joined || 'Not added' },
              ].map((item) => (
                <div
                  key={item.label}
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    gap: 12,
                    padding: '10px 13px',
                    borderRadius: 12,
                    background: '#fafaff',
                    border: '1px solid var(--line)',
                  }}
                >
                  <span
                    style={{
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: 7,
                      fontSize: 12.5,
                      fontWeight: 600,
                      color: 'var(--mute)',
                    }}
                  >
                    <item.icon size={14} color="var(--v)" />
                    {item.label}
                  </span>
                  <span style={{ fontSize: 13, fontWeight: 700, color: 'var(--ink)' }}>
                    {item.value}
                  </span>
                </div>
              ))}

              <div
                style={{
                  padding: '12px 13px',
                  borderRadius: 12,
                  background: '#fafaff',
                  border: '1px solid var(--line)',
                }}
              >
                <div
                  style={{
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: 7,
                    fontSize: 12.5,
                    fontWeight: 600,
                    color: 'var(--mute)',
                    marginBottom: 8,
                  }}
                >
                  <BookOpen size={14} color="var(--v)" />
                  Assigned Courses / Domains
                </div>
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: 7 }}>
                  {handledDomains.length > 0 ? (
                    handledDomains.map((d) => (
                      <span
                        key={d.id}
                        style={{
                          padding: '5px 11px',
                          borderRadius: 999,
                          fontSize: 12,
                          fontWeight: 700,
                          background: 'var(--tint)',
                          color: 'var(--v)',
                        }}
                      >
                        {d.name}
                      </span>
                    ))
                  ) : (
                    <span style={{ fontSize: 13, color: 'var(--mute)' }}>
                      {profile.domain_name || 'General'}
                    </span>
                  )}
                </div>
              </div>
            </div>
          </section>

          {/* Change Password */}
          <section className="card" style={{ padding: 24 }}>
            <div style={{ marginBottom: 16 }}>
              <h2 style={{ margin: 0, fontSize: 18, fontWeight: 800, color: 'var(--ink)' }}>
                Change Password
              </h2>
              <p style={{ margin: '4px 0 0', fontSize: 13, color: 'var(--mute)' }}>
                Keep your trainer account secure with a strong password.
              </p>
            </div>

            {pwFeedback.text && (
              <div style={bannerStyle(pwFeedback.type)} role="status">
                {pwFeedback.type === 'success' ? (
                  <CheckCircle2 size={16} />
                ) : (
                  <AlertCircle size={16} />
                )}
                <span>{pwFeedback.text}</span>
              </div>
            )}

            <form onSubmit={handleChangePassword} autoComplete="off">
              {[
                {
                  id: 'tp-pw-old',
                  key: 'old_password',
                  toggleKey: 'old',
                  label: 'Current Password',
                  placeholder: 'Enter current password',
                  autoComplete: 'current-password',
                },
                {
                  id: 'tp-pw-new',
                  key: 'new_password',
                  toggleKey: 'next',
                  label: 'New Password',
                  placeholder: 'Minimum 6 characters',
                  autoComplete: 'new-password',
                },
                {
                  id: 'tp-pw-confirm',
                  key: 'confirm_password',
                  toggleKey: 'confirm',
                  label: 'Confirm New Password',
                  placeholder: 'Re-enter new password',
                  autoComplete: 'new-password',
                },
              ].map((field) => (
                <div key={field.id} style={{ marginBottom: 13 }}>
                  <label htmlFor={field.id} style={labelStyle}>
                    <Lock size={14} color="var(--v)" /> {field.label}
                  </label>
                  <div style={{ position: 'relative' }}>
                    <input
                      id={field.id}
                      type={showPw[field.toggleKey] ? 'text' : 'password'}
                      autoComplete={field.autoComplete}
                      value={pwForm[field.key]}
                      onChange={(e) => {
                        setPwForm((prev) => ({ ...prev, [field.key]: e.target.value }));
                        if (pwFeedback.text) setPwFeedback({ type: '', text: '' });
                      }}
                      placeholder={field.placeholder}
                      style={{ ...inputStyle, paddingRight: 42 }}
                    />
                    <button
                      type="button"
                      className="pw-eye"
                      onClick={() =>
                        setShowPw((prev) => ({ ...prev, [field.toggleKey]: !prev[field.toggleKey] }))
                      }
                      aria-label={showPw[field.toggleKey] ? 'Hide password' : 'Show password'}
                      style={{
                        position: 'absolute',
                        right: 8,
                        top: '50%',
                        transform: 'translateY(-50%)',
                        border: 'none',
                        background: 'none',
                        color: 'var(--mute)',
                        cursor: 'pointer',
                        display: 'grid',
                        placeItems: 'center',
                        width: 28,
                        height: 28,
                        borderRadius: '50%',
                      }}
                    >
                      {showPw[field.toggleKey] ? <EyeOff size={15} /> : <Eye size={15} />}
                    </button>
                  </div>
                </div>
              ))}

              <div style={{ display: 'flex', justifyContent: 'flex-end', marginTop: 18 }}>
                <button
                  type="submit"
                  className="btn"
                  disabled={savingPw}
                  style={{
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: 8,
                    padding: '10px 20px',
                    borderRadius: 999,
                    background: 'var(--tint)',
                    color: 'var(--v)',
                    border: 'none',
                    fontWeight: 700,
                    cursor: savingPw ? 'not-allowed' : 'pointer',
                    opacity: savingPw ? 0.72 : 1,
                  }}
                >
                  <Lock size={14} />
                  {savingPw ? 'Updating...' : 'Update Password'}
                </button>
              </div>
            </form>
          </section>
        </div>
      </div>
    </Layout>
  );
}
