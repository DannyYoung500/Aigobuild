import { useEffect, useState } from 'react';

export function getInitials(name?: string | null, email?: string | null): string {
  const source = (name || '').trim() || (email || '').split('@')[0] || 'AB';
  const parts = source
    .replace(/[^a-zA-Z0-9\s._-]/g, '')
    .split(/[\s._-]+/)
    .filter(Boolean);
  if (parts.length >= 2) {
    return (parts[0][0] + parts[1][0]).toUpperCase();
  }
  return source.slice(0, 2).toUpperCase();
}

export function UserAvatar({
  photoUrl,
  name,
  email,
  size = 32,
  className = '',
}: {
  photoUrl?: string | null;
  name?: string | null;
  email?: string | null;
  size?: number;
  className?: string;
}) {
  const [failed, setFailed] = useState(false);
  useEffect(() => setFailed(false), [photoUrl]);
  const safeUrl = photoUrl && /^https:\/\//i.test(photoUrl) && !failed ? photoUrl : null;
  const initials = getInitials(name, email);

  if (safeUrl) {
    return (
      <img
        src={safeUrl}
        alt={name || email || 'Account avatar'}
        width={size}
        height={size}
        referrerPolicy="no-referrer"
        decoding="async"
        loading="lazy"
        onError={() => setFailed(true)}
        className={`rounded-full object-cover border border-zinc-300 dark:border-zinc-700 shrink-0 ${className}`}
        style={{ width: size, height: size }}
      />
    );
  }

  return (
    <span
      aria-label={name || email || 'Account avatar'}
      className={`rounded-full border border-zinc-300 dark:border-zinc-700 bg-zinc-200 dark:bg-zinc-800 text-[#09090b] dark:text-[#fafafa] font-display font-semibold inline-flex items-center justify-center shrink-0 select-none ${className}`}
      style={{
        width: size,
        height: size,
        fontSize: Math.max(10, Math.round(size * 0.36)),
      }}
    >
      {initials}
    </span>
  );
}
