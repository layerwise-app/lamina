import { Minus, Plus, Scan } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { useViewer } from '~/atlas/context';
import { cn } from '~/lib/utils';

/** Bar lengths the scale bar may show (metres). */
const STEPS = [0.001, 0.002, 0.005, 0.01, 0.02, 0.05];

function label(m: number) {
  return m >= 0.01 ? `${m * 100} cm` : `${m * 1000} mm`;
}

/**
 * Bottom right: a scale bar that follows the zoom, zoom out and in, and
 * recentre. The bar is redrawn every frame without re-rendering React.
 */
export function ViewControls({ compact }: { compact?: boolean }) {
  const viewer = useViewer();
  const bar = useRef<HTMLSpanElement>(null);
  const text = useRef<HTMLSpanElement>(null);
  useEffect(() => {
    if (!viewer) return;
    let last = '';
    const off = viewer.engine.onFrame(() => {
      const ppm = viewer.pixelsPerMetre();
      // the longest step that stays under ~110 px
      let m = STEPS[0];
      for (const s of STEPS) if (s * ppm <= 110) m = s;
      const px = Math.max(8, Math.round(m * ppm));
      const key = `${m}|${px}`;
      if (key === last) return;
      last = key;
      if (bar.current) bar.current.style.width = `${px}px`;
      if (text.current) text.current.textContent = label(m);
    });
    return () => {
      off();
    };
  }, [viewer]);
  const btn = 'flex size-9 items-center justify-center text-lm-muted transition-colors hover:text-lm-ink disabled:opacity-40';
  return (
    <div className='lm-no-print flex items-center gap-3'>
      <div className='flex flex-col items-end gap-1 text-lm-muted' aria-hidden>
        <span ref={text} className='lm-num text-[0.6875rem] leading-none'>
          1 cm
        </span>
        <span ref={bar} className='block h-[5px] border-x border-b border-current opacity-80' style={{ width: 40 }} />
      </div>
      {compact ? null : (
        <div className='lm-glass flex items-center rounded-full'>
          <button type='button' className={cn(btn, 'pl-1')} disabled={!viewer} onClick={() => viewer?.zoomBy(1.3)} aria-label='Zoom out'>
            <Minus className='size-4' aria-hidden />
          </button>
          <span className='h-4 w-px bg-lm-line' aria-hidden />
          <button type='button' className={cn(btn, 'pr-1')} disabled={!viewer} onClick={() => viewer?.zoomBy(1 / 1.3)} aria-label='Zoom in'>
            <Plus className='size-4' aria-hidden />
          </button>
        </div>
      )}
      <button type='button' className={cn(btn, 'lm-glass rounded-full')} disabled={!viewer} onClick={() => viewer?.frameOrgan()} aria-label='Recentre the view' title='Recentre (R)'>
        <Scan className='size-4' aria-hidden />
      </button>
    </div>
  );
}

/** A one-line hint at the bottom that fades after the first interaction with the model. */
export function Hint({ className }: { className?: string }) {
  const viewer = useViewer();
  const [gone, setGone] = useState(false);
  const [touch, setTouch] = useState(false);
  useEffect(() => {
    setTouch(window.matchMedia('(pointer: coarse)').matches);
  }, []);
  useEffect(() => {
    if (!viewer || gone) return;
    const off = () => setGone(true);
    const canvas = viewer.canvas;
    canvas.addEventListener('pointerdown', off, { once: true });
    canvas.addEventListener('wheel', off, { once: true, passive: true });
    return () => {
      canvas.removeEventListener('pointerdown', off);
      canvas.removeEventListener('wheel', off);
    };
  }, [viewer, gone]);
  return (
    <p className={cn('lm-on-scene pointer-events-none text-center text-[0.8125rem] text-lm-muted transition-opacity duration-700', gone || !viewer ? 'opacity-0' : 'opacity-100', className)} aria-hidden={gone}>
      {touch ? 'Tap a part or drag to rotate' : 'Click a part or drag to rotate'}
    </p>
  );
}
