import { Link } from '@tanstack/react-router';
import { useState } from 'react';
import { toast } from 'sonner';
import { useAtlas, useAtlasStore } from '~/atlas/context';
import type { Mode } from '~/atlas/store';
import { LogoMark, Wordmark } from '~/components/Logo';
import { ThemeToggle } from '~/components/site/ThemeToggle';
import { cn } from '~/lib/utils';

export interface ModeDef {
  id: Mode;
  label: string;
  short: string;
}

export function Toolbar({ modes, onSearch, onShortcuts, onTours }: { modes: ModeDef[]; onSearch: () => void; onShortcuts: () => void; onTours: () => void }) {
  const organ = useAtlas((s) => s.organ);
  const mode = useAtlas((s) => s.mode);
  const store = useAtlasStore();
  const [menu, setMenu] = useState(false);

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(window.location.href);
      toast('Link copied', { description: 'It opens this organ, mode, layers, section, selection and camera.' });
    } catch {
      toast('Could not copy the link', { description: window.location.href });
    }
  };

  return (
    <header className='lm-no-print pointer-events-auto relative z-20 flex h-11 items-center gap-1 border-b border-lm-line bg-[var(--lm-panel)] px-2 backdrop-blur-md md:gap-2 md:px-3'>
      <Link to='/' className='flex items-center gap-1.5 rounded px-1 py-1 text-lm-ink' aria-label='Lamina home'>
        <LogoMark size={22} />
        <Wordmark className='hidden text-[0.9375rem] sm:inline' />
      </Link>
      <nav aria-label='Organ' className='ml-1 flex items-center rounded border border-lm-line p-0.5 text-[0.8125rem]'>
        <Link to='/heart' className={cn('rounded-[3px] px-2 py-0.5', organ === 'heart' ? 'bg-lm-accent-soft text-lm-ink' : 'text-lm-muted hover:text-lm-ink')} aria-current={organ === 'heart' ? 'page' : undefined}>
          Heart
        </Link>
        <Link to='/brain' className={cn('rounded-[3px] px-2 py-0.5', organ === 'brain' ? 'bg-lm-accent-soft text-lm-ink' : 'text-lm-muted hover:text-lm-ink')} aria-current={organ === 'brain' ? 'page' : undefined}>
          Brain
        </Link>
      </nav>
      <div role='tablist' aria-label='Mode' className='ml-2 hidden items-center gap-0.5 lg:flex'>
        {modes.map((m) => (
          <button
            key={m.id}
            role='tab'
            type='button'
            aria-selected={mode === m.id}
            onClick={() => store.set({ mode: m.id })}
            className={cn('relative rounded px-2.5 py-1 text-[0.8125rem]', mode === m.id ? 'text-lm-ink' : 'text-lm-muted hover:text-lm-ink')}
          >
            {m.label}
            {mode === m.id ? <span className='absolute inset-x-2 -bottom-[7px] h-[2px] bg-lm-accent' /> : null}
          </button>
        ))}
      </div>
      <div className='ml-auto flex items-center gap-1'>
        <button type='button' onClick={onSearch} className='flex h-7 items-center gap-2 rounded border border-lm-line px-2 text-[0.8125rem] text-lm-muted hover:text-lm-ink' aria-label='Search structures (Command K or slash)'>
          <svg width='13' height='13' viewBox='0 0 16 16' aria-hidden>
            <circle cx='7' cy='7' r='5' fill='none' stroke='currentColor' strokeWidth='1.5' />
            <path d='M11 11l3.5 3.5' stroke='currentColor' strokeWidth='1.5' />
          </svg>
          <span className='hidden md:inline'>Search</span>
          <kbd className='lm-num hidden rounded border border-lm-line px-1 text-[0.625rem] md:inline'>⌘K</kbd>
        </button>
        <button type='button' onClick={onTours} className='hidden h-7 rounded px-2 text-[0.8125rem] text-lm-muted hover:text-lm-ink sm:block'>
          Tours
        </button>
        <Link to='/quiz' className='hidden h-7 items-center rounded px-2 text-[0.8125rem] text-lm-muted hover:text-lm-ink sm:flex'>
          Quiz
        </Link>
        <button type='button' onClick={copy} className='hidden h-7 rounded px-2 text-[0.8125rem] text-lm-muted hover:text-lm-ink md:block'>
          Copy link
        </button>
        <ThemeToggle />
        <div className='relative'>
          <button type='button' onClick={() => setMenu((m) => !m)} aria-expanded={menu} aria-haspopup='menu' className='flex h-7 w-7 items-center justify-center rounded text-lm-muted hover:text-lm-ink' aria-label='More'>
            <svg width='14' height='14' viewBox='0 0 16 16' aria-hidden>
              <circle cx='3' cy='8' r='1.3' fill='currentColor' />
              <circle cx='8' cy='8' r='1.3' fill='currentColor' />
              <circle cx='13' cy='8' r='1.3' fill='currentColor' />
            </svg>
          </button>
          {menu ? (
            <div role='menu' className='lm-panel absolute right-0 top-9 w-52 rounded-md p-1 text-[0.8125rem] shadow-lg' onMouseLeave={() => setMenu(false)}>
              <MenuButton onClick={() => (setMenu(false), onTours())} className='sm:hidden'>
                Guided tours
              </MenuButton>
              <MenuLink to='/quiz' className='sm:hidden'>
                Quiz
              </MenuLink>
              <MenuButton onClick={() => (setMenu(false), void copy())}>Copy link to this view</MenuButton>
              <MenuButton onClick={() => (setMenu(false), onShortcuts())}>Keyboard shortcuts</MenuButton>
              <MenuLink to='/about'>About Lamina</MenuLink>
              <MenuLink to='/credits'>Credits and licences</MenuLink>
              <a role='menuitem' href='https://layerwise.app' target='_blank' rel='noopener' className='block rounded px-2 py-1.5 text-lm-muted hover:bg-lm-accent-soft hover:text-lm-ink'>
                Powered by Layerwise
              </a>
            </div>
          ) : null}
        </div>
      </div>
    </header>
  );
}

function MenuButton({ children, onClick, className }: { children: React.ReactNode; onClick: () => void; className?: string }) {
  return (
    <button role='menuitem' type='button' onClick={onClick} className={cn('block w-full rounded px-2 py-1.5 text-left text-lm-ink hover:bg-lm-accent-soft', className)}>
      {children}
    </button>
  );
}

function MenuLink({ children, to, className }: { children: React.ReactNode; to: '/about' | '/credits' | '/quiz'; className?: string }) {
  return (
    <Link role='menuitem' to={to} className={cn('block rounded px-2 py-1.5 text-lm-ink hover:bg-lm-accent-soft', className)}>
      {children}
    </Link>
  );
}
