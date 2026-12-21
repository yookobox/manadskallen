import type { EntryType } from '../lib/budget';

interface LedgerIconProps {
  type: EntryType;
  active?: boolean;
  className?: string;
}

interface CategoryIconProps {
  category: string;
  active?: boolean;
  className?: string;
}

export function LedgerIcon({
  type,
  active = false,
  className = 'w-3.5 h-3.5 shrink-0',
}: LedgerIconProps) {
  const accentStroke = active ? 'var(--accent-on-ink)' : 'var(--accent)';
  const okStroke = active ? 'var(--series-save-active)' : 'var(--ok)';

  if (type === 'in') {
    return (
      <svg
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.6"
        strokeLinecap="round"
        strokeLinejoin="round"
        aria-hidden="true"
        className={className}
      >
        <line x1="7" y1="17" x2="17" y2="7" stroke={okStroke} />
        <polyline points="8 7 17 7 17 16" />
      </svg>
    );
  }

  if (type === 'save') {
    return (
      <svg
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.6"
        strokeLinecap="round"
        strokeLinejoin="round"
        aria-hidden="true"
        className={className}
      >
        <circle cx="12" cy="12" r="8" />
        <circle cx="12" cy="12" r="2.5" stroke={accentStroke} />
      </svg>
    );
  }

  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.6"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      className={className}
    >
      <line x1="7" y1="7" x2="17" y2="17" stroke={accentStroke} />
      <polyline points="17 8 17 17 8 17" />
    </svg>
  );
}

export function CategoryIcon({
  category,
  active = false,
  className = 'w-3.5 h-3.5 shrink-0',
}: CategoryIconProps) {
  const accentStroke = active ? 'var(--accent-on-ink)' : 'var(--accent)';
  const key = category.trim().toLowerCase();

  if (key === 'boende') {
    return (
      <svg
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.5"
        strokeLinecap="round"
        strokeLinejoin="round"
        aria-hidden="true"
        className={className}
      >
        <path d="M3 10.5L12 3l9 7.5V20a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1v-9.5z" />
        <path d="M9 21v-7h6v7" stroke={accentStroke} />
      </svg>
    );
  }

  if (key === 'mat') {
    return (
      <svg
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.5"
        strokeLinecap="round"
        strokeLinejoin="round"
        aria-hidden="true"
        className={className}
      >
        <path d="M6 8h12l1 12H5L6 8z" />
        <path d="M9 8V6a3 3 0 0 1 6 0v2" stroke={accentStroke} />
      </svg>
    );
  }

  if (key === 'transport') {
    return (
      <svg
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.5"
        strokeLinecap="round"
        strokeLinejoin="round"
        aria-hidden="true"
        className={className}
      >
        <rect x="5" y="4" width="14" height="13" rx="2" />
        <line x1="5" y1="11" x2="19" y2="11" stroke={accentStroke} />
        <line x1="8" y1="17" x2="6" y2="20" />
        <line x1="16" y1="17" x2="18" y2="20" />
      </svg>
    );
  }

  if (key === 'abonnemang') {
    return (
      <svg
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.5"
        strokeLinecap="round"
        strokeLinejoin="round"
        aria-hidden="true"
        className={className}
      >
        <path d="M17 4l3 3-3 3" />
        <path d="M4 11V9a2 2 0 0 1 2-2h14" />
        <path d="M7 20l-3-3 3-3" stroke={accentStroke} />
        <path d="M20 13v2a2 2 0 0 1-2 2H4" stroke={accentStroke} />
      </svg>
    );
  }

  if (key === 'nöje') {
    return (
      <svg
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.5"
        strokeLinecap="round"
        strokeLinejoin="round"
        aria-hidden="true"
        className={className}
      >
        <path d="M4 7h16v3a2 2 0 0 0 0 4v3H4v-3a2 2 0 0 0 0-4V7z" />
        <line
          x1="9.5"
          y1="9"
          x2="9.5"
          y2="15"
          stroke={accentStroke}
          strokeDasharray="1.5 2"
        />
      </svg>
    );
  }

  if (key === 'hälsa') {
    return (
      <svg
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.5"
        strokeLinecap="round"
        strokeLinejoin="round"
        aria-hidden="true"
        className={className}
      >
        <circle cx="12" cy="12" r="8.5" />
        <line x1="12" y1="8.5" x2="12" y2="15.5" stroke={accentStroke} />
        <line x1="8.5" y1="12" x2="15.5" y2="12" stroke={accentStroke} />
      </svg>
    );
  }

  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.5"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      className={className}
    >
      <path d="M6 3h12v18l-3-2-3 2-3-2-3 2V3z" />
      <line x1="9" y1="8" x2="15" y2="8" stroke={accentStroke} />
      <line x1="9" y1="12" x2="13" y2="12" />
    </svg>
  );
}
