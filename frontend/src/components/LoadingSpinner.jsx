import React from 'react';

export default function LoadingSpinner({ fullScreen = false, overlay = false, label = 'Loading...' }) {
  const isFixed = fullScreen || overlay;

  return (
    <div
      style={{
        position: isFixed ? 'fixed' : 'relative',
        inset: isFixed ? 0 : 'auto',
        zIndex: isFixed ? 2000 : 'auto',
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'center',
        justifyContent: 'center',
        gap: 16,
        width: '100%',
        height: isFixed ? '100vh' : 'auto',
        minHeight: isFixed ? '100vh' : 'calc(100vh - 150px)',
        background: overlay
          ? 'rgba(255, 255, 255, 0.58)'
          : fullScreen
          ? 'rgba(255, 255, 255, 0.88)'
          : 'transparent',
        backdropFilter: overlay ? 'blur(14px)' : fullScreen ? 'blur(12px)' : 'none',
        WebkitBackdropFilter: overlay ? 'blur(14px)' : fullScreen ? 'blur(12px)' : 'none',
      }}
      role="status"
      aria-live="polite"
    >
      <div
        style={{
          position: 'relative',
          width: 96,
          height: 96,
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
        }}
      >
        {/* Outer rotating Acadeno logo-gradient ring */}
        <div
          style={{
            position: 'absolute',
            inset: 0,
            borderRadius: '50%',
            background:
              'conic-gradient(from 0deg, #3B82F6 0deg, #7C4DD6 105deg, #EC4899 205deg, #F97316 295deg, rgba(124, 77, 214, 0.12) 340deg, #3B82F6 360deg)',
            WebkitMask:
              'radial-gradient(farthest-side, transparent calc(100% - 4.5px), #000 calc(100% - 4px))',
            mask: 'radial-gradient(farthest-side, transparent calc(100% - 4.5px), #000 calc(100% - 4px))',
            animation: 'acadenoSpin 0.9s linear infinite',
          }}
        />
        {/* Inner counter-rotating logo-accent ring */}
        <div
          style={{
            position: 'absolute',
            inset: 10,
            borderRadius: '50%',
            border: '2.5px solid transparent',
            borderTopColor: '#F97316',
            borderRightColor: '#EC4899',
            borderBottomColor: '#7C4DD6',
            borderLeftColor: 'rgba(59, 130, 246, 0.25)',
            animation: 'acadenoSpinReverse 1.35s linear infinite',
          }}
        />
        {/* Centered Acadeno Logo */}
        <img
          src="/acadeno-logo.png"
          alt="Acadeno LMS"
          style={{
            width: 50,
            height: 50,
            objectFit: 'contain',
            userSelect: 'none',
            animation: 'acadenoPulse 1.6s ease-in-out infinite',
          }}
        />
      </div>

      {label && (
        <span
          style={{
            fontSize: 13,
            fontWeight: 600,
            color: 'var(--muted, #6E6886)',
            letterSpacing: '0.03em',
          }}
        >
          {label}
        </span>
      )}
    </div>
  );
}
