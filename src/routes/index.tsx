import { createFileRoute, Link } from '@tanstack/react-router';
import { AtlasProvider } from '~/atlas/context';
import { Backdrop } from '~/components/atlas/Backdrop';
import { ViewerCanvas } from '~/components/atlas/ViewerCanvas';
import { HeartControllers } from '~/components/heart/HeartModes';
import { SiteFooter, SiteHeader } from '~/components/site/SiteChrome';
import { ArrowRight } from 'lucide-react';
import { site, siteUrl } from '~/lib/site';
import { seo } from '~/utils/seo';

export const Route = createFileRoute('/')({
  head: () =>
    seo({
      title: 'Lamina · 3D heart and brain atlas and physiology lab',
      description: 'A 3D atlas of the heart and brain in natural tissue colour: open the chambers, look down on the valves, follow the conduction system and the deep brain, then run the physiology. Free, no account.',
      path: '/',
      jsonLd: [
        { '@context': 'https://schema.org', '@type': 'WebSite', name: site.name, url: siteUrl('/'), description: site.description },
        {
          '@context': 'https://schema.org',
          '@type': 'LearningResource',
          name: 'Lamina: interactive atlas and physiology lab of the heart and brain',
          url: siteUrl('/'),
          learningResourceType: 'Interactive resource',
          educationalLevel: 'Medical school (preclinical)',
          audience: { '@type': 'EducationalAudience', educationalRole: 'student' },
          isAccessibleForFree: true,
          inLanguage: 'en'
        }
      ]
    }),
  component: Home
});

function Home() {
  return (
    <div className='bg-[var(--lm-viewport-edge)] text-lm-ink'>
      <section className='relative flex h-[100dvh] min-h-[36rem] flex-col overflow-hidden'>
        <Backdrop kind='home' />
        {/* the two organs: decorative, they load after the text */}
        <div className='absolute inset-0' aria-hidden='true'>
          <div className='absolute inset-y-0 left-0 w-1/2 lg:left-[34%] lg:w-[34%]'>
            <AtlasProvider organ='heart'>
              <ViewerCanvas organ='heart' idleRotate interactive={false} deepLink={false} hoverLabels={false} backdrop={null} only={HEART_LAYERS} insets={HOME_INSETS} />
              <HeartControllers alwaysBeat />
            </AtlasProvider>
          </div>
          <div className='absolute inset-y-0 right-0 w-1/2 lg:right-[1%] lg:w-[36%]'>
            <AtlasProvider organ='brain'>
              <ViewerCanvas organ='brain' idleRotate interactive={false} deepLink={false} hoverLabels={false} backdrop={null} only={BRAIN_LAYERS} insets={HOME_INSETS} />
            </AtlasProvider>
          </div>
        </div>
        <div className='lm-scrim-bottom pointer-events-none absolute inset-x-0 bottom-0 h-[46%] lg:hidden' aria-hidden />
        <div className='lm-scrim-left pointer-events-none absolute inset-y-0 left-0 hidden w-[44%] lg:block' aria-hidden />
        <SiteHeader className='relative' />
        <div className='relative mt-auto px-5 pb-10 sm:px-10 lg:mb-auto lg:mt-auto lg:max-w-[36rem] lg:pb-6 lg:pl-16 lg:pr-0'>
          <p className='lm-caps lm-on-scene'>Heart and brain atlas</p>
          <h1 className='lm-title lm-on-scene mt-3 max-w-3xl text-[2.625rem] sm:text-[3.75rem] lg:text-[4.25rem]'>The body&rsquo;s two hardest workers, opened up.</h1>
          <p className='lm-on-scene mt-4 max-w-xl text-[1rem] leading-relaxed text-lm-ink/85 sm:text-[1.0625rem]'>
            Turn a real anatomical heart and brain in natural tissue colour, cut into the chambers, the valves and the deep nuclei, and then run them: the cycle, the conduction, CSF and the pathways.
          </p>
          <nav aria-label='Start' className='mt-7 flex flex-wrap items-center gap-x-8 gap-y-3'>
            <HomeLink to='/heart'>Explore the heart</HomeLink>
            <HomeLink to='/brain'>Explore the brain</HomeLink>
            <HomeLink to='/quiz' quiet>
              Take the quiz
            </HomeLink>
          </nav>
        </div>
      </section>
      <SiteFooter />
    </div>
  );
}

/** what each organ shows on the home page (the outside only) */
const HEART_LAYERS = ['great-vessels', 'epicardium', 'coronary', 'myocardium'];
const BRAIN_LAYERS = ['cortex', 'white-matter', 'deep', 'arteries'];
/**
 * Each organ sits in the top of its half, above the title. On phones the two stand side by side
 * with room around them, so the turning heart and brain never reach the screen's edges.
 */
const HOME_INSETS = { desktop: [0, 0] as [number, number], desktopY: [90, 60] as [number, number], mobileTop: 76, mobileBottom: 440, mobileX: 22 };

function HomeLink({ to, children, quiet }: { to: '/heart' | '/brain' | '/quiz'; children: string; quiet?: boolean }) {
  return (
    <Link to={to} className={quiet ? 'lm-next lm-on-scene text-[1.0625rem] !text-lm-muted hover:!text-lm-ink' : 'lm-next lm-on-scene lm-serif text-[1.375rem]'}>
      {children}
      <ArrowRight className='size-[1.1em]' aria-hidden />
    </Link>
  );
}
