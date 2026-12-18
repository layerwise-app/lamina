import { Link } from '@tanstack/react-router';
import { CircleHelp, Ellipsis, Maximize, Minimize, Search, SlidersHorizontal } from 'lucide-react';
import { useTheme } from 'next-themes';
import { useEffect, useRef, useState } from 'react';
import { toast } from 'sonner';
import { useAtlas, useAtlasStore } from '~/atlas/context';
import type { Mode } from '~/atlas/store';
import { LogoMark } from '~/components/Logo';
import { cn } from '~/lib/utils';

export interface ModeDef {
  id: Mode;
  label: string;
  short: string;
}

/** Copy the current address (it opens this view, mode, selection and camera). */
export async function copyLink() {
  try {
    await navigator.clipboard.writeText(window.location.href);
    toast('Link copied', { description: 'It opens this view, with the same selection and camera.' });
  } catch {
    toast('Could not copy the link', { description: window.location.href });
  }
}

function useFullscreen() {
  const [on, setOn] = useState(false);
  useEffect(() => {
    const f = () => setOn(!!document.fullscreenElement);
    document.addEventListener('fullscreenchange', f);
    return () => document.removeEventListener('fullscreenchange', f);
  }, []);
  const toggle = () => {
    if (document.fullscreenElement) void document.exitFullscreen();
    else void document.documentElement.requestFullscreen?.().catch(() => toast('Full screen is not available here'));
  };
  return { on, toggle };
}

const iconBtn = 'flex size-9 items-center justify-center rounded-full text-lm-muted transition-colors hover:bg-[var(--lm-hover)] hover:text-lm-ink aria-expanded:text-lm-ink aria-pressed:text-lm-ink';

/** The top bar: logo, Heart and Brain, then search, the Advanced drawer, help, full screen and a ⋯ menu. */
export function TopBar({ onSearch, onHelp, onTours }: { onSearch: () => void; onHelp: () => void; onTours: () => void }) {
  const organ = useAtlas((s) => s.organ);
  const advanced = useAtlas((s) => s.advanced);
  const store = useAtlasStore();
  const fs = useFullscreen();
  return (
    <header className='lm-no-print pointer-events-none absolute inset-x-0 top-0 z-30 flex h-14 items-center gap-3 px-3 sm:px-5 lg:h-[4.5rem] lg:px-10'>
      <Link to='/' className='pointer-events-auto flex items-center gap-2.5 text-lm-ink' aria-label='Lamina home'>
        <LogoMark size={26} />
        <span className='lm-serif hidden text-[1.5rem] leading-none tracking-[-0.01em] sm:inline'>Lamina</span>
      </Link>
      <span className='hidden h-5 w-px bg-lm-line sm:block' aria-hidden />
      <nav aria-label='Organ' className='pointer-events-auto flex items-center gap-4 text-[0.9375rem]'>
        {(['heart', 'brain'] as const).map((o) => (
          <Link key={o} to={o === 'heart' ? '/heart' : '/brain'} aria-current={organ === o ? 'page' : undefined} className={cn('relative py-1.5', organ === o ? 'text-lm-ink' : 'text-lm-muted hover:text-lm-ink')}>
            {o === 'heart' ? 'Heart' : 'Brain'}
            {organ === o ? <span className='absolute inset-x-0 -bottom-0.5 h-px bg-lm-accent' aria-hidden /> : null}
          </Link>
        ))}
      </nav>
      <div className='pointer-events-auto ml-auto flex items-center gap-1'>
        <button type='button' onClick={onSearch} className='lm-glass hidden h-10 items-center gap-2.5 rounded-full pl-3.5 pr-2 text-[0.875rem] text-lm-muted hover:text-lm-ink md:flex' aria-label='Search anatomy (Command K)'>
          <Search className='size-4' aria-hidden />
          <span className='w-32 text-left'>Search anatomy</span>
          <kbd className='lm-num rounded-md border border-lm-line px-1.5 py-0.5 text-[0.6875rem]'>⌘K</kbd>
        </button>
        <button type='button' onClick={onSearch} className={cn(iconBtn, 'md:hidden')} aria-label='Search anatomy'>
          <Search className='size-[18px]' aria-hidden />
        </button>
        <button type='button' onClick={() => store.set({ advanced: !advanced })} aria-pressed={advanced} className={iconBtn} aria-label='Advanced: layers, sections, colours and every structure' title='Advanced'>
          <SlidersHorizontal className='size-[18px]' aria-hidden />
        </button>
        <button type='button' onClick={onHelp} className={cn(iconBtn, 'hidden sm:flex')} aria-label='Help and keyboard shortcuts'>
          <CircleHelp className='size-[18px]' aria-hidden />
        </button>
        <button type='button' onClick={fs.toggle} className={cn(iconBtn, 'hidden sm:flex')} aria-label={fs.on ? 'Leave full screen' : 'Full screen'}>
          {fs.on ? <Minimize className='size-[18px]' aria-hidden /> : <Maximize className='size-[18px]' aria-hidden />}
        </button>
        <MoreMenu onTours={onTours} onHelp={onHelp} />
      </div>
    </header>
  );
}

function MoreMenu({ onTours, onHelp }: { onTours: () => void; onHelp: () => void }) {
  const [open, setOpen] = useState(false);
  const { resolvedTheme, setTheme } = useTheme();
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const close = (e: PointerEvent | KeyboardEvent) => {
      if (e instanceof KeyboardEvent ? e.key === 'Escape' : !ref.current?.contains(e.target as Node)) setOpen(false);
    };
    window.addEventListener('pointerdown', close);
    window.addEventListener('keydown', close);
    return () => {
      window.removeEventListener('pointerdown', close);
      window.removeEventListener('keydown', close);
    };
  }, [open]);
  const item = 'block w-full rounded-md px-3 py-2 text-left text-[0.875rem] text-lm-ink hover:bg-[var(--lm-hover)]';
  const dark = resolvedTheme !== 'light';
  return (
    <div className='relative' ref={ref}>
      <button type='button' onClick={() => setOpen((o) => !o)} aria-expanded={open} aria-haspopup='menu' className={iconBtn} aria-label='More: tours, quiz, link and theme'>
        <Ellipsis className='size-[18px]' aria-hidden />
      </button>
      {open ? (
        <div role='menu' className='lm-popover absolute right-0 top-11 w-56 rounded-xl p-1.5'>
          <button role='menuitem' type='button' className={item} onClick={() => (setOpen(false), onTours())}>
            Guided tours
          </button>
          <Link role='menuitem' to='/quiz' className={item}>
            Quiz
          </Link>
          <button role='menuitem' type='button' className={item} onClick={() => (setOpen(false), void copyLink())}>
            Copy link
          </button>
          <button role='menuitem' type='button' className={item} data-theme-toggle onClick={() => setTheme(dark ? 'light' : 'dark')}>
            {dark ? 'Light theme' : 'Dark theme'}
          </button>
          <div className='my-1 h-px bg-lm-line' />
          <button role='menuitem' type='button' className={cn(item, 'sm:hidden')} onClick={() => (setOpen(false), onHelp())}>
            Help and shortcuts
          </button>
          <Link role='menuitem' to='/about' className={cn(item, 'text-lm-muted')}>
            About Lamina
          </Link>
          <Link role='menuitem' to='/credits' className={cn(item, 'text-lm-muted')}>
            Credits and licences
          </Link>
          <a role='menuitem' href='https://layerwise.app' target='_blank' rel='noopener' className={cn(item, 'text-lm-muted')}>
            Powered by Layerwise
          </a>
        </div>
      ) : null}
    </div>
  );
}
