import { useTheme } from 'next-themes';
import { useEffect, useState } from 'react';

/** Light/dark switch. The label is generic until mounted so server and client HTML match. */
export function ThemeToggle({ className }: { className?: string }) {
  const { resolvedTheme, setTheme } = useTheme();
  const [mounted, setMounted] = useState(false);
  useEffect(() => setMounted(true), []);
  const dark = mounted ? resolvedTheme === 'dark' : true;
  return (
    <button
      type='button'
      onClick={() => setTheme(dark ? 'light' : 'dark')}
      className={className ?? 'flex h-7 w-7 items-center justify-center rounded text-lm-muted hover:text-lm-ink'}
      aria-label={!mounted ? 'Switch theme' : dark ? 'Switch to the light theme' : 'Switch to the dark theme'}
      data-theme-toggle
    >
      <svg width='14' height='14' viewBox='0 0 16 16' aria-hidden>
        <circle cx='8' cy='8' r='6' fill='none' stroke='currentColor' strokeWidth='1.4' />
        <path d='M8 2a6 6 0 0 1 0 12z' fill='currentColor' />
      </svg>
    </button>
  );
}
