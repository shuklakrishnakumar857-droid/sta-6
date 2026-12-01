import React from 'react';

export const GoogleGIcon: React.FC<{ className?: string }> = ({ className = 'w-4 h-4' }) => (
  <svg viewBox="0 0 24 24" className={className} aria-hidden="true">
    <path
      fill="#4285F4"
      d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"
    />
    <path
      fill="#34A853"
      d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"
    />
    <path
      fill="#FBBC05"
      d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z"
    />
    <path
      fill="#EA4335"
      d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z"
    />
  </svg>
);

export const GoogleMapsIcon: React.FC<{ className?: string }> = ({ className = 'w-5 h-5' }) => (
  <svg viewBox="0 0 24 24" className={className} aria-hidden="true">
    <path fill="#1A73E8" d="M12 2C8.13 2 5 5.13 5 9c0 1.74.5 3.37 1.41 4.84L12 5.5z" />
    <path fill="#EA4335" d="M12 2v3.5l5.59 8.34C18.5 12.37 19 10.74 19 9c0-3.87-3.13-7-7-7z" />
    <path fill="#FBBC05" d="M6.41 13.84L12 22l2.79-4.16-2.79-4.17z" />
    <path fill="#34A853" d="M12 13.67L14.79 17.84 17.59 13.84 12 5.5z" />
    <circle cx="12" cy="9" r="2.6" fill="#FFFFFF" />
  </svg>
);

export const GooglePlayIcon: React.FC<{ className?: string }> = ({ className = 'w-5 h-5' }) => (
  <svg viewBox="0 0 24 24" className={className} aria-hidden="true">
    <path fill="#00D2FF" d="M3.6 2.3A1.2 1.2 0 0 0 3 3.4v17.2a1.2 1.2 0 0 0 .6 1.1l9.5-9.7z" />
    <path fill="#00F076" d="M16.6 8.5L5.2 2a1.2 1.2 0 0 0-1.6.3L13.1 12z" />
    <path fill="#FF3A44" d="M13.1 12l-9.5 9.7a1.2 1.2 0 0 0 1.6.3l11.4-6.5z" />
    <path fill="#FFC800" d="M20.4 10.9l-3.8-2.4-3.5 3.5 3.5 3.5 3.8-2.2a1.4 1.4 0 0 0 0-2.4z" />
  </svg>
);

export const GoogleChromeIcon: React.FC<{ className?: string }> = ({ className = 'w-5 h-5' }) => (
  <svg viewBox="0 0 24 24" className={className} aria-hidden="true">
    <circle cx="12" cy="12" r="10" fill="#FBBC05" />
    <path fill="#EA4335" d="M12 2a10 10 0 0 1 8.94 5.5H12a4.5 4.5 0 0 0-4.24 3H3.34A10 10 0 0 1 12 2z" />
    <path fill="#34A853" d="M3.34 7.5h4.42A4.5 4.5 0 0 0 12 16.5l-3.8 6.55A10 10 0 0 1 3.34 7.5z" />
    <circle cx="12" cy="12" r="4.5" fill="#FFFFFF" />
    <circle cx="12" cy="12" r="3.4" fill="#4285F4" />
  </svg>
);

export const GooglePhotosIcon: React.FC<{ className?: string }> = ({ className = 'w-5 h-5' }) => (
  <svg viewBox="0 0 24 24" className={className} aria-hidden="true">
    <path fill="#FBBC05" d="M12 12H3a4.5 4.5 0 0 1 4.5-4.5A4.5 4.5 0 0 1 12 12z" />
    <path fill="#EA4335" d="M12 12V3a4.5 4.5 0 0 1 4.5 4.5A4.5 4.5 0 0 1 12 12z" />
    <path fill="#4285F4" d="M12 12h9a4.5 4.5 0 0 1-4.5 4.5A4.5 4.5 0 0 1 12 12z" />
    <path fill="#34A853" d="M12 12v9a4.5 4.5 0 0 1-4.5-4.5A4.5 4.5 0 0 1 12 12z" />
  </svg>
);

export const GmailIcon: React.FC<{ className?: string }> = ({ className = 'w-5 h-5' }) => (
  <svg viewBox="0 0 24 24" className={className} aria-hidden="true">
    <path fill="#4285F4" d="M3 6.5v11A1.5 1.5 0 0 0 4.5 19H7v-8.2L3 7.8z" />
    <path fill="#34A853" d="M17 19h2.5a1.5 1.5 0 0 0 1.5-1.5v-11l-4 3z" />
    <path fill="#FBBC05" d="M17 9.5l4-3V6a1.5 1.5 0 0 0-2.4-1.2L17 6z" />
    <path fill="#EA4335" d="M7 10.8L12 14.5l5-3.7V6l-5 3.7L7 6z" />
    <path fill="#C5221F" d="M3 6v.5l4 3V6L5.4 4.8A1.5 1.5 0 0 0 3 6z" />
  </svg>
);

export const YTMusicIcon: React.FC<{ className?: string }> = ({ className = 'w-5 h-5' }) => (
  <svg viewBox="0 0 24 24" className={className} aria-hidden="true">
    <circle cx="12" cy="12" r="10" fill="#FF0000" />
    <circle cx="12" cy="12" r="6" fill="none" stroke="#FFFFFF" strokeWidth="1.2" />
    <polygon points="10.2,9 15.8,12 10.2,15" fill="#FFFFFF" />
  </svg>
);

export const WhatsAppIcon: React.FC<{ className?: string }> = ({ className = 'w-5 h-5' }) => (
  <svg viewBox="0 0 24 24" className={className} aria-hidden="true">
    <path
      fill="#25D366"
      d="M12 2a9.8 9.8 0 0 0-8.5 14.7L2 22l5.5-1.4A9.8 9.8 0 1 0 12 2z"
    />
    <path
      fill="#FFFFFF"
      d="M16.6 14.3c-.2-.1-1.4-.7-1.6-.8s-.4-.1-.6.1-.6.8-.8 1-.3.2-.5.1a7.6 7.6 0 0 1-2.2-1.4 8.2 8.2 0 0 1-1.5-1.9c-.2-.3 0-.4.1-.5l.4-.5.2-.4c.1-.1 0-.3 0-.4l-.7-1.7c-.2-.4-.4-.4-.6-.4h-.5a1 1 0 0 0-.7.3 2.9 2.9 0 0 0-.9 2.1c0 1.2.9 2.4 1 2.6.1.2 1.8 2.8 4.4 3.9 1.6.7 2.2.7 3 .6.5-.1 1.4-.6 1.6-1.2.2-.6.2-1.1.1-1.2-.1-.1-.2-.2-.5-.3z"
    />
  </svg>
);

export const YouTubeIcon: React.FC<{ className?: string }> = ({ className = 'w-5 h-5' }) => (
  <svg viewBox="0 0 24 24" className={className} aria-hidden="true">
    <path
      fill="#FF0000"
      d="M22.5 7.2a2.8 2.8 0 0 0-2-2C18.8 4.7 12 4.7 12 4.7s-6.8 0-8.5.5a2.8 2.8 0 0 0-2 2C1 9 1 12 1 12s0 3 .5 4.8a2.8 2.8 0 0 0 2 2c1.7.5 8.5.5 8.5.5s6.8 0 8.5-.5a2.8 2.8 0 0 0 2-2c.5-1.8.5-4.8.5-4.8s0-3-.5-4.8z"
    />
    <polygon points="9.8,8.8 16,12 9.8,15.2" fill="#FFFFFF" />
  </svg>
);

export const InstagramIcon: React.FC<{ className?: string }> = ({ className = 'w-5 h-5' }) => (
  <svg viewBox="0 0 24 24" className={className} aria-hidden="true">
    <defs>
      <linearGradient id="igGrad" x1="0%" y1="100%" x2="100%" y2="0%">
        <stop offset="0%" stopColor="#F58529" />
        <stop offset="35%" stopColor="#DD2A7B" />
        <stop offset="70%" stopColor="#8134AF" />
        <stop offset="100%" stopColor="#515BD4" />
      </linearGradient>
    </defs>
    <rect x="2" y="2" width="20" height="20" rx="5.5" fill="url(#igGrad)" />
    <rect x="5.5" y="5.5" width="13" height="13" rx="3.8" fill="none" stroke="#FFFFFF" strokeWidth="1.6" />
    <circle cx="12" cy="12" r="3.2" fill="none" stroke="#FFFFFF" strokeWidth="1.6" />
    <circle cx="16.2" cy="7.8" r="1" fill="#FFFFFF" />
  </svg>
);

