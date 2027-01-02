import React, { useEffect, useRef, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import {
  User,
  Mail,
  Phone,
  Briefcase,
  Award,
  Upload,
  Trash2,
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
  X,
  KeyRound,
} from 'lucide-react';
import Layout from '../components/Layout';
import LoadingSpinner from '../components/LoadingSpinner';
import { fetchWithAuth } from '../api';
import { useAuth } from '../context/AuthContext';

export default function TrainerProfile() {
  const { user, updateUser } = useAuth();
  const queryClient = useQueryClient();
  const fileInputRef = useRef(null);

  const [form, setForm] = useState({
    full_name: '',
    email: '',
    phone: '',
    designation: '',
    experience: '',
    photo_url: '',
  });
  const [selectedPhotoFile, setSelectedPhotoFile] = useState(null);
  const [localPreviewUrl, setLocalPreviewUrl] = useState('');
  const [profileFeedback, setProfileFeedback] = useState({ type: '', text: '' });
  const [avatarLoadError, setAvatarLoadError] = useState(false);

  const [showPwModal, setShowPwModal] = useState(false);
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
    setSelectedPhotoFile(null);
    setLocalPreviewUrl((prev) => {
      if (prev) URL.revokeObjectURL(prev);
      return '';
    });
    setAvatarLoadError(false);
    // Keep top-right user chip in sync when profile was updated by an Admin
    const nextFirst = profile.first_name || (profile.full_name || '').split(/\s+/)[0] || '';
    const nextLast = profile.last_name ?? (profile.full_name || '').split(/\s+/).slice(1).join(' ');
    const nextUsername = profile.username || '';
    const nextEmail = profile.email || '';
    if (
      user &&
      ((nextFirst && nextFirst !== user.first_name) ||
        nextLast !== (user.last_name || '') ||
        (nextUsername && nextUsername !== user.username) ||
        (nextEmail && nextEmail !== user.email))
    ) {
      updateUser({
        ...(nextFirst ? { first_name: nextFirst } : {}),
        last_name: nextLast,
        ...(nextUsername ? { username: nextUsername } : {}),
        ...(nextEmail ? { email: nextEmail } : {}),
      });
    }
  }, [profile]);

  useEffect(() => {
    return () => {
      if (localPreviewUrl) URL.revokeObjectURL(localPreviewUrl);
    };
  }, [localPreviewUrl]);

  useEffect(() => {
    if (!showPwModal) return;
    const onKeyDown = (e) => {
      if (e.key === 'Escape' && !savingPw) setShowPwModal(false);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [showPwModal, savingPw]);

  const handleFieldChange = (field) => (e) => {
    const value = e.target.value;
    setForm((prev) => ({ ...prev, [field]: value }));
    if (field === 'photo_url') {
      setAvatarLoadError(false);
      if (selectedPhotoFile) {
        setSelectedPhotoFile(null);
        if (localPreviewUrl) URL.revokeObjectURL(localPreviewUrl);
        setLocalPreviewUrl('');
      }
    }
    if (profileFeedback.text) setProfileFeedback({ type: '', text: '' });
  };

  const handlePhotoFileChange = (e) => {
    const file = e.target.files?.[0];
    if (!file) return;

    const allowed = ['image/jpeg', 'image/png', 'image/webp', 'image/gif'];
    if (!allowed.includes(file.type)) {
      setProfileFeedback({
        type: 'error',
        text: 'Please choose a JPG, PNG, WEBP, or GIF image.',
      });
      e.target.value = '';
      return;
    }
    if (file.size > 2 * 1024 * 1024) {
      setProfileFeedback({
        type: 'error',
        text: 'Image size must be 2 MB or smaller.',
      });
      e.target.value = '';
      return;
    }

    if (localPreviewUrl) URL.revokeObjectURL(localPreviewUrl);
    const preview = URL.createObjectURL(file);
    setSelectedPhotoFile(file);
    setLocalPreviewUrl(preview);
    setAvatarLoadError(false);
    setProfileFeedback({ type: '', text: '' });
  };

  const handleRemovePhoto = () => {
    if (localPreviewUrl) URL.revokeObjectURL(localPreviewUrl);
    setLocalPreviewUrl('');
    setSelectedPhotoFile(null);
    setForm((prev) => ({ ...prev, photo_url: '' }));
    setAvatarLoadError(false);
    if (fileInputRef.current) fileInputRef.current.value = '';
    if (profileFeedback.text) setProfileFeedback({ type: '', text: '' });
  };

  const handleSaveProfile = async (e) => {
    e.preventDefault();
    const cleanedName = form.full_name.trim();
    if (!cleanedName) {
      setProfileFeedback({ type: 'error', text: 'Full name cannot be empty.' });
      return;
    }

    const prevProfile = queryClient.getQueryData(['trainer-profile']);
    const prevForm = { ...form };
    const prevUser = {
      first_name: user?.first_name,
      last_name: user?.last_name,
      email: user?.email,
    };
    const photoFileToUpload = selectedPhotoFile;
    const previewUrlToKeep = localPreviewUrl;
    const nameParts = cleanedName.split(/\s+/);
    const nextFirstName = nameParts[0] || '';
    const nextLastName = nameParts.slice(1).join(' ');
    const nextEmail = form.email.trim();
    const nextPhone = form.phone.trim();
    const nextDesignation = form.designation.trim();
    const nextExperience = form.experience.trim() === '' ? null : Number(form.experience.trim());
    const nextPhotoUrl = form.photo_url.trim();

    // Update UI, cache, and topbar/sidebar immediately (save runs in background)
    const optimisticProfile = {
      ...(prevProfile && !Array.isArray(prevProfile) ? prevProfile : {}),
      full_name: cleanedName,
      first_name: nextFirstName,
      last_name: nextLastName,
      email: nextEmail,
      phone: nextPhone,
      designation: nextDesignation,
      experience: Number.isNaN(nextExperience) ? null : nextExperience,
      photo: previewUrlToKeep || nextPhotoUrl,
    };

    queryClient.setQueryData(['trainer-profile'], optimisticProfile);
    updateUser({
      first_name: nextFirstName,
      last_name: nextLastName,
      email: nextEmail,
    });
    setProfileFeedback({
      type: 'success',
      text: 'Profile updated!',
    });

    try {
      let updated;
      if (photoFileToUpload) {
        const fd = new FormData();
        fd.append('name', cleanedName);
        fd.append('email', nextEmail);
        fd.append('phone', nextPhone);
        fd.append('designation', nextDesignation);
        fd.append('experience', form.experience.trim());
        fd.append('photo', photoFileToUpload);

        updated = await fetchWithAuth('/api/trainer/profile/', {
          method: 'PATCH',
          body: fd,
        });
      } else {
        updated = await fetchWithAuth('/api/trainer/profile/', {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            name: cleanedName,
            email: nextEmail,
            phone: nextPhone,
            designation: nextDesignation,
            experience: form.experience.trim() === '' ? null : form.experience.trim(),
            photo_url: nextPhotoUrl,
          }),
        });
      }

      queryClient.setQueryData(['trainer-profile'], updated);
      queryClient.invalidateQueries({ queryKey: ['mentor-dashboard'] });

      setSelectedPhotoFile(null);
      if (previewUrlToKeep) URL.revokeObjectURL(previewUrlToKeep);
      setLocalPreviewUrl('');
      if (fileInputRef.current) fileInputRef.current.value = '';

      updateUser({
        first_name: updated.first_name ?? nextFirstName,
        last_name: updated.last_name ?? nextLastName,
        email: updated.email ?? nextEmail,
      });
    } catch (err) {
      // Roll back optimistic state if the background save fails
      queryClient.setQueryData(['trainer-profile'], prevProfile);
      setForm(prevForm);
      updateUser(prevUser);
      setProfileFeedback({
        type: 'error',
        text: err.message || 'Failed to update profile. Changes were reverted.',
      });
    }
  };

  const openPwModal = () => {
    setPwForm({ old_password: '', new_password: '', confirm_password: '' });
    setShowPw({ old: false, next: false, confirm: false });
    setPwFeedback({ type: '', text: '' });
    setShowPwModal(true);
  };

  const closePwModal = () => {
    if (savingPw) return;
    setShowPwModal(false);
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
      setTimeout(() => {
        setShowPwModal(false);
      }, 900);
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
  const previewPhoto = localPreviewUrl || form.photo_url.trim();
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

          <div style={{ display: 'flex', gap: 12, flexWrap: 'wrap' }}>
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
            <p style={{ margin: '4px 0 0', fontSize: 13, color: 'var(--muted)' }}>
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
            {/* Profile Image Upload */}
            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: 16,
                flexWrap: 'wrap',
                padding: 14,
                borderRadius: 14,
                background: 'var(--surface-2)',
                border: '1px solid var(--line)',
                marginBottom: 16,
              }}
            >
              {showAvatarImg ? (
                <img
                  src={previewPhoto}
                  alt={displayName}
                  onError={() => setAvatarLoadError(true)}
                  style={{
                    width: 60,
                    height: 60,
                    borderRadius: '50%',
                    objectFit: 'cover',
                    border: '2px solid #fff',
                    boxShadow: '0 4px 12px rgba(91,63,224,.18)',
                    flex: 'none',
                  }}
                />
              ) : (
                <div
                  style={{
                    width: 60,
                    height: 60,
                    borderRadius: '50%',
                    display: 'grid',
                    placeItems: 'center',
                    fontSize: 20,
                    fontWeight: 800,
                    background: 'var(--accent-soft)',
                    color: 'var(--accent)',
                    flex: 'none',
                  }}
                >
                  {computedInitials}
                </div>
              )}

              <div style={{ flex: 1, minWidth: 180 }}>
                <div style={{ fontSize: 13, fontWeight: 700, color: 'var(--ink)' }}>
                  Profile Photo
                </div>
                <div style={{ fontSize: 12, color: 'var(--muted)', marginTop: 2 }}>
                  JPG, PNG, WEBP, or GIF · Max 2 MB
                  {selectedPhotoFile ? ` · Selected: ${selectedPhotoFile.name}` : ''}
                </div>
              </div>

              <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                <input
                  ref={fileInputRef}
                  id="tp-photo-file"
                  type="file"
                  accept="image/jpeg,image/png,image/webp,image/gif"
                  onChange={handlePhotoFileChange}
                  style={{ display: 'none' }}
                />
                <button
                  type="button"
                  className="btn ghost sm"
                  onClick={() => fileInputRef.current?.click()}
                  style={{ padding: '8px 14px', fontSize: 12.5 }}
                >
                  <Upload size={14} />
                  Upload Photo
                </button>
                {(previewPhoto || selectedPhotoFile) && (
                  <button
                    type="button"
                    className="btn-action btn-action-danger-ghost"
                    onClick={handleRemovePhoto}
                    title="Remove photo"
                    style={{ display: 'inline-flex', alignItems: 'center', gap: 5, borderRadius: 999 }}
                  >
                    <Trash2 size={13} />
                    Remove
                  </button>
                )}
              </div>
            </div>

            <div style={{ marginBottom: 14 }}>
              <label htmlFor="tp-name" style={labelStyle}>
                <User size={14} style={{ color: 'var(--accent)' }} /> Full Name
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
                  <Mail size={14} style={{ color: 'var(--accent)' }} /> Email Address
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
                  <Phone size={14} style={{ color: 'var(--accent)' }} /> Phone Number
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
                marginBottom: 20,
              }}
            >
              <div>
                <label htmlFor="tp-designation" style={labelStyle}>
                  <Briefcase size={14} style={{ color: 'var(--accent)' }} /> Designation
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
                  <Award size={14} style={{ color: 'var(--accent)' }} /> Experience (Years)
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

            <div style={{ display: 'flex', justifyContent: 'flex-end' }}>
              <button
                type="submit"
                className="btn"
                style={{
                  background: 'linear-gradient(135deg, #8b5cf6, #5b3fe0)',
                  color: '#ffffff',
                  padding: '11px 24px',
                  fontSize: 13.5,
                  fontWeight: 700,
                }}
              >
                <Save size={15} />
                Save Changes
              </button>
            </div>
          </form>
        </section>

        {/* Right Column: Workspace Info + Security Button */}
        <div style={{ display: 'flex', flexDirection: 'column', gap: 20 }}>
          {/* Read-only Work Info */}
          <section className="card" style={{ padding: 24 }}>
            <h2 style={{ margin: '0 0 4px', fontSize: 18, fontWeight: 800, color: 'var(--ink)' }}>
              Workspace Information
            </h2>
            <p style={{ margin: '0 0 16px', fontSize: 13, color: 'var(--muted)' }}>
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
                    background: 'var(--surface-2)',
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
                      color: 'var(--muted)',
                    }}
                  >
                    <item.icon size={14} style={{ color: 'var(--accent)' }} />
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
                  background: 'var(--surface-2)',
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
                    color: 'var(--muted)',
                    marginBottom: 8,
                  }}
                >
                  <BookOpen size={14} style={{ color: 'var(--accent)' }} />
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
                          background: 'var(--accent-soft)',
                          color: 'var(--accent)',
                        }}
                      >
                        {d.name}
                      </span>
                    ))
                  ) : (
                    <span
                      style={{
                        padding: '5px 11px',
                        borderRadius: 999,
                        fontSize: 12,
                        fontWeight: 700,
                        background: 'var(--accent-soft)',
                        color: 'var(--accent)',
                      }}
                    >
                      {profile.domain_name || 'General'}
                    </span>
                  )}
                </div>
              </div>
            </div>
          </section>

          {/* Compact Security Card with Change Password Button */}
          <section className="card" style={{ padding: 24 }}>
            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                gap: 14,
                flexWrap: 'wrap',
              }}
            >
              <div style={{ display: 'flex', alignItems: 'center', gap: 12, minWidth: 0 }}>
                <div
                  style={{
                    width: 44,
                    height: 44,
                    borderRadius: 14,
                    background: 'var(--accent-soft)',
                    color: 'var(--accent)',
                    display: 'grid',
                    placeItems: 'center',
                    flex: 'none',
                  }}
                >
                  <KeyRound size={20} />
                </div>
                <div>
                  <h2 style={{ margin: 0, fontSize: 17, fontWeight: 800, color: 'var(--ink)' }}>
                    Password & Security
                  </h2>
                  <p style={{ margin: '3px 0 0', fontSize: 12.5, color: 'var(--muted)' }}>
                    Update your login password anytime.
                  </p>
                </div>
              </div>

              <button
                type="button"
                className="btn ghost"
                onClick={openPwModal}
                style={{ padding: '10px 18px', fontSize: 13 }}
              >
                <Lock size={14} />
                Change your password
              </button>
            </div>
          </section>
        </div>
      </div>

      {/* Change Password Modal */}
      {showPwModal && (
        <div
          className="overlay"
          onClick={closePwModal}
          role="dialog"
          aria-modal="true"
          aria-labelledby="pw-modal-title"
          style={{ display: 'grid', placeItems: 'center', padding: 16 }}
        >
          <div
            className="card"
            onClick={(e) => e.stopPropagation()}
            style={{
              width: '100%',
              maxWidth: 440,
              padding: 26,
              position: 'relative',
              background: '#fff',
              boxShadow: '0 24px 60px -20px rgba(20, 22, 58, 0.35)',
            }}
          >
            <button
              type="button"
              onClick={closePwModal}
              aria-label="Close modal"
              disabled={savingPw}
              style={{
                position: 'absolute',
                top: 16,
                right: 16,
                width: 34,
                height: 34,
                borderRadius: '50%',
                border: '1px solid var(--line)',
                background: '#fff',
                color: 'var(--muted)',
                display: 'grid',
                placeItems: 'center',
                cursor: savingPw ? 'not-allowed' : 'pointer',
              }}
            >
              <X size={16} />
            </button>

            <div style={{ display: 'flex', alignItems: 'center', gap: 12, marginBottom: 16 }}>
              <div
                style={{
                  width: 42,
                  height: 42,
                  borderRadius: 12,
                  background: 'var(--accent-soft)',
                  color: 'var(--accent)',
                  display: 'grid',
                  placeItems: 'center',
                  flex: 'none',
                }}
              >
                <Lock size={18} />
              </div>
              <div>
                <h2 id="pw-modal-title" style={{ margin: 0, fontSize: 19, fontWeight: 800, color: 'var(--ink)' }}>
                  Change Password
                </h2>
                <p style={{ margin: '2px 0 0', fontSize: 12.5, color: 'var(--muted)' }}>
                  Enter your current password and pick a new one.
                </p>
              </div>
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
                <div key={field.id} style={{ marginBottom: 14 }}>
                  <label htmlFor={field.id} style={labelStyle}>
                    <Lock size={13} style={{ color: 'var(--accent)' }} /> {field.label}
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
                        color: 'var(--muted)',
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

              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 10, marginTop: 20 }}>
                <button
                  type="button"
                  className="btn ghost"
                  onClick={closePwModal}
                  disabled={savingPw}
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="btn"
                  disabled={savingPw}
                  style={{
                    background: 'linear-gradient(135deg, #8b5cf6, #5b3fe0)',
                    color: '#ffffff',
                  }}
                >
                  <Lock size={14} />
                  {savingPw ? 'Updating...' : 'Update Password'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </Layout>
  );
}
