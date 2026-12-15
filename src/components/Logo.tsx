import { useId } from 'react';

/**
 * Lamina mark: a sphere cut in half along a plane. The kept half shows its
 * nested layers on the cut face; the removed half stays as a ghost. The same
 * geometry, on a dark tile, is public/logo.svg.
 */
export function LogoMark({ size = 22, className }: { size?: number; className?: string }) {
  const clip = useId();
  return (
    <svg width={size} height={size} viewBox='0 0 32 32' className={className} aria-hidden>
      <defs>
        <clipPath id={clip}>
          <path d='M-2 -2 L-2 34 L34 34 Z' />
        </clipPath>
      </defs>
      <circle cx='16' cy='16' r='14.5' fill='#b8433b' fillOpacity='0.24' />
      <g clipPath={`url(#${clip})`}>
        <circle cx='16' cy='16' r='14.5' fill='#b8433b' />
        <circle cx='16' cy='16' r='10.5' fill='#e9c46a' />
        <circle cx='16' cy='16' r='6.8' fill='#efe7d6' />
        <circle cx='16' cy='16' r='3.4' fill='#8e2a2a' />
      </g>
    </svg>
  );
}

export function Wordmark({ className }: { className?: string }) {
  return (
    <span className={className} style={{ letterSpacing: '0.01em', fontWeight: 620 }}>
      Lamina
    </span>
  );
}
