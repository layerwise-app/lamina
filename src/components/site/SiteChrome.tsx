import { Link } from '@tanstack/react-router';
import { Menu } from 'lucide-react';
import type { ReactNode } from 'react';
import { LogoMark } from '~/components/Logo';
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from '~/components/ui/dropdown-menu';
import { cn } from '~/lib/utils';
import { PoweredBy } from './PoweredBy';
import { ThemeToggle } from './ThemeToggle';

const NAV = [
  { to: '/heart', label: 'Heart' },
  { to: '/brain', label: 'Brain' },
  { to: '/quiz', label: 'Quiz' },
  { to: '/about', label: 'About' }
] as const;

export function SiteHeader({ className }: { className?: string }) {
  return (
    <header className={cn('lm-no-print relative z-10 flex h-14 items-center gap-2 px-4 sm:px-6 lg:h-[4.5rem] lg:px-10', className)}>
      <Link to='/' className='flex items-center gap-2.5 rounded px-1 py-1 text-lm-ink' aria-label='Lamina home'>
        <LogoMark size={26} />
        <span className='lm-serif text-[1.5rem] leading-none tracking-[-0.01em]'>Lamina</span>
      </Link>
      <nav aria-label='Main' className='ml-auto hidden items-center gap-1 text-[0.875rem] sm:flex'>
        {NAV.map((n) => (
          <Link key={n.to} to={n.to} className='rounded px-2 py-1 text-[0.9375rem] text-lm-muted hover:text-lm-ink' activeProps={{ className: 'text-lm-ink', 'aria-current': 'page' }}>
            {n.label}
          </Link>
        ))}
        <ThemeToggle />
      </nav>
      {/* phones: the links in a menu, the theme switch beside it */}
      <div className='ml-auto flex items-center gap-1 sm:hidden'>
        <ThemeToggle className='flex size-10 items-center justify-center rounded-full text-lm-muted hover:text-lm-ink' />
        <DropdownMenu>
          <DropdownMenuTrigger className='flex size-10 items-center justify-center rounded-full text-lm-muted hover:text-lm-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-lm-accent/60' aria-label='Menu'>
            <Menu className='size-5' aria-hidden />
          </DropdownMenuTrigger>
          <DropdownMenuContent align='end' sideOffset={6} className='min-w-44'>
            {NAV.map((n) => (
              <DropdownMenuItem key={n.to} asChild>
                <Link to={n.to} className='text-[0.9375rem]' activeProps={{ 'aria-current': 'page', className: 'font-medium' }}>
                  {n.label}
                </Link>
              </DropdownMenuItem>
            ))}
          </DropdownMenuContent>
        </DropdownMenu>
      </div>
    </header>
  );
}

export function SiteFooter() {
  return (
    <footer className='lm-no-print border-t border-lm-line px-4 py-8 sm:px-6'>
      <div className='mx-auto flex max-w-5xl flex-col gap-5 sm:flex-row sm:items-start sm:justify-between'>
        <div className='max-w-md space-y-2 text-[0.8125rem] text-lm-muted'>
          <p>
            <span className='text-lm-ink'>Lamina</span> is for education only. It is not a medical device and must not be used for diagnosis or treatment.
          </p>
          <p>
            Anatomy from BodyParts3D (© The Database Center for Life Science) and the Human Reference Atlas, both CC BY 4.0. <Link to='/credits' className='underline underline-offset-2 hover:text-lm-ink'>Credits and licences</Link>
          </p>
        </div>
        <PoweredBy />
      </div>
    </footer>
  );
}

/** Layout for the text pages (about, credits, quiz). */
export function PageShell({ children, wide = false }: { children: ReactNode; wide?: boolean }) {
  return (
    <div className='flex min-h-[100dvh] flex-col bg-[var(--lm-viewport-edge)] text-lm-ink'>
      <SiteHeader />
      <main className={cn('mx-auto w-full flex-1 px-4 pb-16 pt-6 sm:px-6', wide ? 'max-w-5xl' : 'max-w-2xl')}>{children}</main>
      <SiteFooter />
    </div>
  );
}
