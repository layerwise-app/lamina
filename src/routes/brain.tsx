import { createFileRoute } from '@tanstack/react-router';
import { AtlasProvider, useAtlas } from '~/atlas/context';
import { AtlasShell } from '~/components/atlas/AtlasShell';
import { CortexPicker, ViewsPicker } from '~/components/atlas/ExploreExtras';
import type { ModeDef } from '~/components/atlas/Toolbar';
import { BrainControllers, BrainModePanel } from '~/components/brain/BrainModes';
import { NeuronStageView } from '~/components/brain/NeuronMode';
import { siteUrl } from '~/lib/site';
import { seo } from '~/utils/seo';

const description =
  'Explore a 3D human brain: strip the meninges, colour the cortex by lobe, function or arterial territory, follow CSF, fire a neuron and place lesions on the visual and motor pathways.';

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

const modes: ModeDef[] = [
  { id: 'explore', label: 'Explore', short: 'Explore' },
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
      modes={modes}
      intro={<BrainIntro />}
      leftExtra={
        mode === 'explore' ? (
          <>
            <ViewsPicker />
            <CortexPicker />
          </>
        ) : null
      }
      modePanel={<BrainModePanel />}
      stage={mode === 'neuron' ? <NeuronStageView /> : undefined}
      controllers={<BrainControllers />}
    />
  );
}

function BrainIntro() {
  return (
    <div>
      <p className='lm-eyebrow'>Brain · Explore</p>
      <h1 className='mt-1 text-[1.375rem] font-semibold leading-tight'>The human brain, from dura to ventricles</h1>
      <p className='lm-serif mt-2 text-[0.9375rem] leading-relaxed'>
        Peel the dura mater with its venous sinuses, the arachnoid and the pia to reach the cortex, the white matter, the deep nuclei and the ventricles. Colour the cortex by lobe, by functional area or by arterial territory, or cut an axial, coronal or sagittal section.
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
