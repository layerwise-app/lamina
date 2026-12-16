import { useCallback, useEffect, useRef, useState } from 'react';
import { config, type LayerState } from '~/config/lamina.config';
import { useAtlas, useAtlasStore } from '~/atlas/context';
import { cn } from '~/lib/utils';

const STATES: LayerState[] = ['on', 'ghost', 'off'];
const STATE_LABEL: Record<LayerState, string> = { on: 'Shown', ghost: 'Ghost', off: 'Hidden' };

const HINT_KEY = 'lamina:peel-hint';

/**
 * The peel stack: layers listed outside → in. Drag the "Peel" handle down the
 * stack (or use the arrow keys on it) to remove layers outside-in; a dashed
 * blade marks the cut. Each row also cycles on → ghost → off. First-time
 * visitors get a one-line hint, dismissed for good once used or closed.
 */
export function LayerStack() {
  const store = useAtlasStore();
  const organ = useAtlas((s) => s.organ);
  const layers = useAtlas((s) => s.layers);
  const peel = useAtlas((s) => s.peel);
  const listRef = useRef<HTMLOListElement>(null);
  const defs = config.layers[organ];
  const peelDefs = defs.filter((l) => l.peel);
  const extra = defs.filter((l) => !l.peel);
  const ROW = 30;

  const [hint, setHint] = useState(false);
  useEffect(() => {
    try {
      setHint(window.localStorage.getItem(HINT_KEY) !== 'seen');
    } catch {
      setHint(false);
    }
  }, []);
  const dismissHint = useCallback(() => {
    setHint(false);
    try {
      window.localStorage.setItem(HINT_KEY, 'seen');
    } catch {
      /* private mode: the hint simply returns next visit */
    }
  }, []);

  const setPeel = useCallback(
    (v: number) => {
      dismissHint();
      store.set({ peel: Math.max(0, Math.min(peelDefs.length - 1, v)) });
    },
    [store, peelDefs.length, dismissHint]
  );

  const onBladeDown = (e: React.PointerEvent) => {
    e.preventDefault();
    const el = listRef.current;
    if (!el) return;
    (e.target as HTMLElement).setPointerCapture(e.pointerId);
    const top = el.getBoundingClientRect().top;
    const move = (ev: PointerEvent) => setPeel((ev.clientY - top) / ROW);
    const up = (ev: PointerEvent) => {
      const v = (ev.clientY - top) / ROW;
      setPeel(Math.round(v));
      window.removeEventListener('pointermove', move);
      window.removeEventListener('pointerup', up);
    };
    window.addEventListener('pointermove', move);
    window.addEventListener('pointerup', up);
  };

  const onBladeKey = (e: React.KeyboardEvent) => {
    if (e.key === 'ArrowDown' || e.key === 'ArrowRight') setPeel(Math.floor(peel) + 1);
    else if (e.key === 'ArrowUp' || e.key === 'ArrowLeft') setPeel(Math.ceil(peel) - 1);
    else if (e.key === 'Home') setPeel(0);
    else if (e.key === 'End') setPeel(peelDefs.length - 1);
    else return;
    e.preventDefault();
  };

  const cycle = (id: string) => {
    const cur = layers[id] ?? 'on';
    const next = STATES[(STATES.indexOf(cur) + 1) % STATES.length];
    store.set({ layers: { ...layers, [id]: next } });
  };

  const peeledName = peel >= 1 ? peelDefs[Math.floor(peel) - 1]?.label : null;

  return (
    <section aria-labelledby='layers-h'>
      <div className='flex items-baseline justify-between'>
        <h2 id='layers-h' className='lm-eyebrow'>
          Layers
        </h2>
        {peel > 0 ? (
          <button type='button' className='text-[0.6875rem] text-lm-muted underline-offset-2 hover:text-lm-ink hover:underline' onClick={() => setPeel(0)}>
            Restore
          </button>
        ) : null}
      </div>
      <div className='relative mt-0.5 flex pt-3'>
        <ol ref={listRef} className='relative min-w-0 flex-1'>
          {peelDefs.map((l, i) => {
            const peeled = i < Math.floor(peel);
            const dissolving = i === Math.floor(peel) && peel % 1 > 0;
            const st = layers[l.id] ?? 'on';
            return (
              <li key={l.id} style={{ height: ROW }} className={cn('flex items-center gap-2 pr-1', peeled && 'opacity-40')}>
                <span className='h-3 w-3 shrink-0 rounded-[3px] border border-black/10' style={{ background: l.color, opacity: st === 'ghost' ? 0.45 : st === 'off' ? 0.15 : 1 }} aria-hidden />
                <span title={l.label} className={cn('line-clamp-2 min-w-0 flex-1 text-[0.8125rem] leading-[1.1] text-lm-ink', peeled && 'line-through decoration-lm-muted/60', dissolving && 'italic')}>{l.label}</span>
                <StateButton state={peeled ? 'off' : st} label={l.label} onClick={() => cycle(l.id)} disabled={peeled} />
              </li>
            );
          })}
        </ol>
        {/* the blade: a dashed cut line across the stack at the current depth */}
        <div aria-hidden className='pointer-events-none absolute left-0 right-[3.5rem] border-t border-dashed border-lm-accent/80 transition-[top] duration-75' style={{ top: 12 + peel * ROW }} />
        <div className='relative w-[3.5rem] shrink-0'>
          <div className='absolute bottom-1 left-1/2 top-3 w-px -translate-x-1/2 bg-lm-line' aria-hidden />
          <div className='absolute left-1/2 top-0 w-0.5 -translate-x-1/2 rounded bg-lm-accent/70' style={{ height: 12 + peel * ROW }} aria-hidden />
          <div
            role='slider'
            tabIndex={0}
            aria-label='Peel: drag down to remove layers from the outside in'
            aria-valuemin={0}
            aria-valuemax={peelDefs.length - 1}
            aria-valuenow={Math.round(peel)}
            aria-valuetext={peeledName ? `Removed through ${peeledName}` : 'All layers present'}
            title='Drag down to peel layers away'
            onPointerDown={onBladeDown}
            onKeyDown={onBladeKey}
            className={cn(
              'lm-peel-handle absolute left-1/2 flex h-6 -translate-x-1/2 -translate-y-1/2 cursor-grab touch-none select-none items-center gap-1 rounded-full border border-lm-accent bg-[var(--lm-panel)] pl-1.5 pr-2 text-[0.6875rem] font-semibold tracking-wide text-lm-ink shadow-sm active:cursor-grabbing',
              hint && 'lm-peel-nudge'
            )}
            style={{ top: 12 + peel * ROW }}
          >
            <svg width='8' height='12' viewBox='0 0 8 12' aria-hidden className='shrink-0 opacity-70'>
              <path d='M4 0.5 7 3.5H1L4 0.5ZM4 11.5 1 8.5H7L4 11.5Z' fill='currentColor' />
            </svg>
            Peel
          </div>
        </div>
      </div>
      {hint ? (
        <div className='mt-2 flex items-start gap-2 rounded border border-lm-accent/60 bg-lm-accent-soft px-2 py-1.5 text-[0.75rem] leading-snug text-lm-ink' role='note'>
          <span className='flex-1'>
            Drag <b>Peel</b> down to strip the layers away, outside in.
          </span>
          <button type='button' onClick={dismissHint} className='shrink-0 text-[0.6875rem] text-lm-muted underline-offset-2 hover:text-lm-ink hover:underline'>
            Got it
          </button>
        </div>
      ) : null}
      {extra.length ? (
        <ul className='mt-2 border-t border-lm-line pt-1.5'>
          {extra.map((l) => (
            <li key={l.id} style={{ height: ROW }} className='flex items-center gap-2 pr-6'>
              <span className='h-3 w-3 shrink-0 rounded-[3px] border border-black/10' style={{ background: l.color }} aria-hidden />
              <span className='min-w-0 flex-1 truncate text-[0.8125rem] text-lm-ink'>{l.label}</span>
              <StateButton state={layers[l.id] ?? 'on'} label={l.label} onClick={() => cycle(l.id)} />
            </li>
          ))}
        </ul>
      ) : null}
    </section>
  );
}

function StateButton({ state, label, onClick, disabled }: { state: LayerState; label: string; onClick: () => void; disabled?: boolean }) {
  return (
    <button
      type='button'
      disabled={disabled}
      onClick={onClick}
      aria-label={`${label}: ${STATE_LABEL[state]}. Activate to change.`}
      className='flex h-6 w-12 items-center justify-center rounded border border-lm-line text-[0.6875rem] text-lm-muted hover:border-lm-accent hover:text-lm-ink disabled:pointer-events-none'
    >
      <StateGlyph state={state} />
      <span className='ml-1'>{state === 'on' ? 'On' : state === 'ghost' ? 'Ghost' : 'Off'}</span>
    </button>
  );
}

function StateGlyph({ state }: { state: LayerState }) {
  return (
    <svg width='10' height='10' viewBox='0 0 10 10' aria-hidden>
      {state === 'on' ? <circle cx='5' cy='5' r='4' fill='currentColor' /> : null}
      {state === 'ghost' ? <circle cx='5' cy='5' r='3.5' fill='none' stroke='currentColor' strokeWidth='1.2' strokeDasharray='1.6 1.2' /> : null}
      {state === 'off' ? <circle cx='5' cy='5' r='3.5' fill='none' stroke='currentColor' strokeWidth='1' opacity='0.6' /> : null}
    </svg>
  );
}
