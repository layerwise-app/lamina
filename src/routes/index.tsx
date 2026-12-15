import { createFileRoute, Link } from '@tanstack/react-router';
import type { ReactNode } from 'react';
import { AtlasProvider } from '~/atlas/context';
import { ViewerCanvas } from '~/components/atlas/ViewerCanvas';
import { HeartControllers } from '~/components/heart/HeartModes';
import { SiteFooter, SiteHeader } from '~/components/site/SiteChrome';
import { site, siteUrl } from '~/lib/site';
import { seo } from '~/utils/seo';

export const Route = createFileRoute('/')({
  head: () =>
    seo({
      title: 'Lamina · 3D heart and brain atlas and physiology lab',
      description: 'Peel, section and run a real-time 3D heart and brain: cardiac cycle, blood flow, conduction, CSF and neural pathways. Free, no account.',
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
    <div className='min-h-[100dvh] bg-[var(--lm-viewport-edge)] text-lm-ink'>
      <section className='lm-viewport relative flex min-h-[100dvh] flex-col overflow-hidden'>
        <SiteHeader />
        <div className='relative grid flex-1 grid-rows-[minmax(18rem,46vh)_auto] lg:grid-cols-[minmax(0,1fr)_minmax(0,1.1fr)] lg:grid-rows-1'>
          {/* the beating heart: decorative, loads after the text */}
          <div className='relative order-1 lg:order-2' aria-hidden='true'>
            <AtlasProvider organ='heart'>
              <ViewerCanvas organ='heart' idleRotate interactive={false} deepLink={false} transparent />
              <HeartControllers alwaysBeat />
            </AtlasProvider>
          </div>
          <div className='relative order-2 flex flex-col justify-center px-5 pb-12 sm:px-10 lg:order-1 lg:pb-24 lg:pl-[max(2.5rem,calc((100vw-80rem)/2))]'>
            <p className='lm-eyebrow'>Interactive atlas · physiology lab</p>
            <h1 className='mt-3 max-w-xl text-[2.25rem] font-semibold leading-[1.05] tracking-[-0.015em] sm:text-[3rem]'>The heart and brain, in working order.</h1>
            <p className='lm-serif mt-4 max-w-lg text-[1.0625rem] leading-relaxed text-lm-muted'>
              Peel a real anatomical model layer by layer, cut it along the planes you will meet in echo and imaging, then switch it on: chambers fill and eject from a physiological model, impulses spread from the sinuatrial node, CSF circulates and signals travel the visual pathway.
            </p>
            <div className='mt-7 flex flex-wrap items-center gap-3'>
              <Link to='/heart' className='rounded-md bg-lm-ink px-4 py-2.5 text-[0.9375rem] font-medium text-[var(--lm-viewport-edge)] hover:opacity-90'>
                Open the heart
              </Link>
              <Link to='/brain' className='rounded-md border border-lm-line px-4 py-2.5 text-[0.9375rem] font-medium hover:border-lm-accent'>
                Open the brain
              </Link>
              <Link to='/quiz' className='px-2 py-2.5 text-[0.9375rem] text-lm-muted underline-offset-4 hover:text-lm-ink hover:underline'>
                Test yourself
              </Link>
            </div>
            <p className='mt-6 text-[0.8125rem] text-lm-muted'>Free, in the browser, no account. For education only.</p>
          </div>
        </div>
      </section>

      <section aria-labelledby='what' className='border-t border-lm-line px-5 py-16 sm:px-10'>
        <div className='mx-auto grid max-w-5xl gap-10 lg:grid-cols-[14rem_1fr]'>
          <h2 id='what' className='text-[1.25rem] font-semibold leading-tight'>
            What a session looks like
          </h2>
          <ol className='space-y-8'>
            <Step n='1' title='Peel'>
              Drag the blade down the layer stack to dissolve the fibrous pericardium, then the epicardium and its fat, the coronary vessels, the myocardium and the endocardium. Any layer can stay on, switch off, or turn to a ghost.
            </Step>
            <Step n='2' title='Section'>
              Cut the four-chamber, two-chamber, parasternal long-axis or short-axis planes through the heart, or axial, coronal and sagittal planes through the brain. Cut tissue is capped and the camera turns to face it.
            </Step>
            <Step n='3' title='Select'>
              Click the anterior cusp of the mitral valve, or any of the 370 labelled structures: the rest ghosts away and a card gives its English and Latin names, blood supply, innervation and a clinical note.
            </Step>
            <Step n='4' title='Run it'>
              Play the cardiac cycle with a Wiggers diagram and pressure–volume loop beside the beating model, change preload or contractility, or try aortic stenosis. Place a lesion on the optic chiasm and see which half of each visual field goes dark.
            </Step>
          </ol>
        </div>
      </section>
      <SiteFooter />
    </div>
  );
}

function Step({ n, title, children }: { n: string; title: string; children: ReactNode }) {
  return (
    <li className='grid grid-cols-[2rem_1fr] gap-x-3'>
      <span className='lm-num pt-0.5 text-[0.8125rem] text-lm-accent'>{n}</span>
      <div>
        <h3 className='text-[1rem] font-semibold'>{title}</h3>
        <p className='lm-serif mt-1 max-w-2xl text-[0.98rem] leading-relaxed text-lm-muted'>{children}</p>
      </div>
    </li>
  );
}
