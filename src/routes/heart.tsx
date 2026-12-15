import { createFileRoute } from '@tanstack/react-router';
import { AtlasProvider, useAtlas } from '~/atlas/context';
import { AtlasShell } from '~/components/atlas/AtlasShell';
import { ViewsPicker } from '~/components/atlas/ExploreExtras';
import type { ModeDef } from '~/components/atlas/Toolbar';
import { HeartControllers, HeartModePanel } from '~/components/heart/HeartModes';
import { siteUrl } from '~/lib/site';
import { seo } from '~/utils/seo';

const description =
  'Explore a 3D human heart layer by layer: peel from pericardium to endocardium, cut standard echo planes, run the cardiac cycle with Wiggers and pressure–volume plots, watch blood flow and electrical activation.';

export const Route = createFileRoute('/heart')({
  head: () =>
    seo({
      title: 'The heart · Lamina',
      description,
      path: '/heart',
      image: '/og/heart.jpg',
      imageAlt: 'Lamina 3D heart model with the pericardium removed, showing the coronary arteries and epicardial fat',
      jsonLd: {
        '@context': 'https://schema.org',
        '@type': 'LearningResource',
        name: 'The heart — interactive 3D atlas and physiology lab',
        description,
        url: siteUrl('/heart'),
        learningResourceType: 'Interactive resource',
        educationalLevel: 'Medical school (preclinical)',
        about: [
          { '@type': 'Thing', name: 'Heart anatomy' },
          { '@type': 'Thing', name: 'Cardiac cycle' }
        ],
        isAccessibleForFree: true,
        inLanguage: 'en'
      }
    }),
  component: HeartPage
});

const modes: ModeDef[] = [
  { id: 'explore', label: 'Explore', short: 'Explore' },
  { id: 'cycle', label: 'Cardiac cycle', short: 'Cycle' },
  { id: 'flow', label: 'Blood flow', short: 'Flow' },
  { id: 'electrical', label: 'Electrical activation', short: 'Electrical' }
];

function HeartPage() {
  return (
    <AtlasProvider organ='heart'>
      <HeartShell />
    </AtlasProvider>
  );
}

function HeartShell() {
  const mode = useAtlas((s) => s.mode);
  return (
    <AtlasShell
      organ='heart'
      modes={modes}
      intro={<HeartIntro />}
      leftExtra={mode === 'explore' ? <ViewsPicker /> : null}
      modePanel={<HeartModePanel />}
      controllers={<HeartControllers />}
    />
  );
}

function HeartIntro() {
  return (
    <div>
      <p className='lm-eyebrow'>Heart · Explore</p>
      <h1 className='mt-1 text-[1.375rem] font-semibold leading-tight'>The human heart, layer by layer</h1>
      <p className='lm-serif mt-2 text-[0.9375rem] leading-relaxed'>
        A four-chambered muscular pump wrapped in pericardium. Drag the blade in <em>Layers</em> to peel from the fibrous pericardium to the endocardium, cut a standard plane in <em>Section</em>, or click any structure to isolate it and read about it.
      </p>
      <ul className='mt-3 space-y-1 text-[0.8125rem] text-lm-muted'>
        <li>Drag to rotate · scroll or pinch to zoom · right-drag to pan</li>
        <li>Double-click a structure to focus it</li>
        <li>
          <kbd className='lm-num'>⌘K</kbd> or <kbd className='lm-num'>/</kbd> to search · <kbd className='lm-num'>?</kbd> for shortcuts
        </li>
      </ul>
      <p className='lm-serif mt-3 text-[0.8125rem] text-lm-muted'>For education only; not for diagnosis.</p>
    </div>
  );
}
