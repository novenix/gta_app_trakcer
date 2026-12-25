import React from 'react';
import { Globe, FileText } from 'lucide-react';

/**
 * Ícono limpio y consistente por plataforma (YouTube, Instagram, Threads, web o nota).
 */
export function PlatformIcon({ kind, size = 14, className = '' }) {
  if (kind === 'youtube') {
    return (
      <svg
        width={size}
        height={size}
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
        className={className}
        aria-hidden="true"
      >
        <rect x="2" y="5" width="20" height="14" rx="4" />
        <polygon points="10,9 16,12 10,15" fill="currentColor" stroke="none" />
      </svg>
    );
  }

  if (kind === 'instagram') {
    return (
      <svg
        width={size}
        height={size}
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
        className={className}
        aria-hidden="true"
      >
        <rect x="3" y="3" width="18" height="18" rx="5" />
        <circle cx="12" cy="12" r="4" />
        <circle cx="17.5" cy="6.5" r="1" fill="currentColor" stroke="none" />
      </svg>
    );
  }

  if (kind === 'threads') {
    return (
      <svg
        width={size}
        height={size}
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
        className={className}
        aria-hidden="true"
      >
        <circle cx="12" cy="12" r="9" />
        <path d="M15.5 11.8c0 2.5-1.5 3.7-3.5 3.7-1.9 0-3.2-1.2-3.2-3 0-1.9 1.3-3.1 3.4-3.1 1.7 0 2.9.8 3.3 2.4zm0 0v-1.3c0-2.6-1.5-4.3-3.9-4.3-1.4 0-2.5.5-3.2 1.3" />
      </svg>
    );
  }

  if (kind === 'note') {
    return <FileText size={size} className={className} aria-hidden="true" />;
  }

  return <Globe size={size} className={className} aria-hidden="true" />;
}
