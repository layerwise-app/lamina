import { createFileRoute } from '@tanstack/react-router';
import { AtlasProvider, useAtlas } from '~/atlas/context';
import { AtlasShell } from '~/components/atlas/AtlasShell';
import type { ModeDef } from '~/components/atlas/TopBar';
import { BrainControllers, BrainModePanel } from '~/components/brain/BrainModes';
import { NeuronStageView } from '~/components/brain/NeuronMode';
import { siteUrl } from '~/lib/site';
import { seo } from '~/utils/seo';

const description =
  'A 3D atlas of the human brain: the lobes and insula, the deep nuclei, the ventricles, the cerebellum and brainstem, the circle of Willis and sections through gray and white matter, with CSF flow, a firing neuron and the visual and motor pathways.';

export const Route = createFileRoute('/brain')({
  head: () =>
    seo({
      title: 'The brain · Lamina',
      description,
      path: '/brain',
      image: '/og/brain.jpg',
      imageAlt: 'Lamina 3D brain model seen from the left, with the cerebral arteries',
      jsonLd: {
        '@context': 'https://schema.org',
        '@type': 'LearningResource',
        name: 'The brain — interactive 3D atlas and physiology lab',
        description,
        url: siteUrl('/brain'),
        learningResourceType: 'Interactive resource',
        educationalLevel: 'Medical school (preclinical)',
        about: [
          { '@type': 'Thing', name: 'Neuroanatomy' },
          { '@type': 'Thing', name: 'Action potential' },
          { '@type': 'Thing', name: 'Visual pathway' }
        ],
        isAccessibleForFree: true,
        inLanguage: 'en'
      }
    }),
  component: BrainPage
});

const motion: ModeDef[] = [
  { id: 'csf', label: 'CSF', short: 'CSF' },
  { id: 'neuron', label: 'Neuron', short: 'Neuron' },
  { id: 'pathways', label: 'Pathways', short: 'Pathways' }
];

function BrainPage() {
  return (
    <AtlasProvider organ='brain'>
      <BrainShell />
    </AtlasProvider>
  );
}


function BrainShell() {
  const mode = useAtlas((s) => s.mode);
  return (
    <AtlasShell
      organ='brain'
      motion={motion}
      modePanel={<BrainModePanel />}
      stage={mode === 'neuron' ? <NeuronStageView /> : undefined}
      controllers={<BrainControllers />}
      summary={
        <>
          <p>An interactive 3D atlas of the human brain.</p>
          <p>{description}</p>
          <p>Views: the left lateral overview, the lobes and the insula, the deep brain (basal ganglia, thalamus, hippocampus, amygdala and corpus callosum), the ventricles and CSF, the cerebellum and brainstem, the arteries and the circle of Willis, and axial, coronal and sagittal sections. For education only; not for diagnosis.</p>
        </>
      }
    />
  );
}
