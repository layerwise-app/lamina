import { createFileRoute } from '@tanstack/react-router';
import { AtlasProvider } from '~/atlas/context';
import { AtlasShell } from '~/components/atlas/AtlasShell';
import type { ModeDef } from '~/components/atlas/TopBar';
import { HeartControllers, HeartModePanel } from '~/components/heart/HeartModes';
import { siteUrl } from '~/lib/site';
import { seo } from '~/utils/seo';

const description =
  'A 3D atlas of the human heart: open the chambers in a four-chamber cut, look down on the valves, follow the coronary vessels and the glowing conduction system, then run the cardiac cycle, blood flow and electrical activation.';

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

const motion: ModeDef[] = [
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
  return (
    <AtlasShell
      organ='heart'
      motion={motion}
      modePanel={<HeartModePanel />}
      controllers={<HeartControllers />}
      summary={
        <>
          <p>An interactive 3D atlas of the human heart.</p>
          <p>{description}</p>
          <p>Views: the anterior overview, a four-chamber cut through the chambers, the valves from above, the coronary vessels, the electrical conduction system, the ventricular wall and the echocardiographic imaging planes. For education only; not for diagnosis.</p>
        </>
      }
    />
  );
}
