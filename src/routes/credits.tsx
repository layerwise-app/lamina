import { createFileRoute } from '@tanstack/react-router';
import type { ReactNode } from 'react';
import { PageShell } from '~/components/site/SiteChrome';
import { config } from '~/config/lamina.config';
import { seo } from '~/utils/seo';

export const Route = createFileRoute('/credits')({
  head: () =>
    seo({
      title: 'Credits and licences · Lamina',
      description: 'Sources and licences of the anatomical models, fonts and software used by Lamina.',
      path: '/credits'
    }),
  component: Credits
});

function Credits() {
  return (
    <PageShell>
      <p className='lm-eyebrow'>Credits</p>
      <h1 className='mt-2 text-[2rem] font-semibold leading-tight'>Credits and licences</h1>

      <Section title='Anatomical models'>
        <Entry name='BodyParts3D' href='https://lifesciencedb.jp/bp3d/' licence='CC BY 4.0'>
          <p className='lm-serif'>{config.attribution.bodyParts3D}</p>
          <p className='mt-1 text-lm-muted'>Used for the heart, the cerebral arteries, the optic nerves and the retinae. Meshes were cleaned, re-registered onto the reference brain, given new layers (pericardium, epicardium and fat, endocardium, chordae, conduction system) and compressed.</p>
        </Entry>
        <Entry name='Human Reference Atlas: 3D reference brain (female, v1.4)' href='https://humanatlas.io/' licence='CC BY 4.0'>
          <p className='lm-serif'>{config.attribution.hra}</p>
          <p className='mt-1 text-lm-muted'>Used for the cerebral cortex, white matter, deep nuclei, brainstem, cerebellum, ventricles, optic chiasm and tracts, and olfactory tracts. Mirrored so that left is the patient’s left; the meninges, venous sinuses, choroid plexus and optic radiation were built around it.</p>
        </Entry>
      </Section>

      <Section title='Fonts'>
        <Entry name='Instrument Sans' href='https://github.com/Instrument/instrument-sans' licence='SIL Open Font License 1.1'>
          <p className='text-lm-muted'>Labels and interface.</p>
        </Entry>
        <Entry name='Source Serif 4' href='https://github.com/adobe-fonts/source-serif' licence='SIL Open Font License 1.1'>
          <p className='text-lm-muted'>Descriptions and reading text.</p>
        </Entry>
        <Entry name='IBM Plex Mono' href='https://github.com/IBM/plex' licence='SIL Open Font License 1.1'>
          <p className='text-lm-muted'>Numbers and measurements.</p>
        </Entry>
      </Section>

      <Section title='Software'>
        <ul className='grid gap-x-6 gap-y-1 text-[0.9375rem] sm:grid-cols-2'>
          <Lib name='three.js' licence='MIT' href='https://threejs.org/' />
          <Lib name='three-mesh-bvh' licence='MIT' href='https://github.com/gkjohnson/three-mesh-bvh' />
          <Lib name='meshoptimizer' licence='MIT' href='https://github.com/zeux/meshoptimizer' />
          <Lib name='Basis Universal' licence='Apache 2.0' href='https://github.com/BinomialLLC/basis_universal' />
          <Lib name='glTF Transform' licence='MIT' href='https://gltf-transform.dev/' />
          <Lib name='Blender (pipeline only)' licence='GPL 3' href='https://www.blender.org/' />
          <Lib name='React' licence='MIT' href='https://react.dev/' />
          <Lib name='TanStack Start' licence='MIT' href='https://tanstack.com/start' />
          <Lib name='Tailwind CSS' licence='MIT' href='https://tailwindcss.com/' />
          <Lib name='Radix UI and shadcn/ui' licence='MIT' href='https://ui.shadcn.com/' />
        </ul>
      </Section>

      <Section title='Content'>
        <p className='lm-serif leading-relaxed'>
          Structure descriptions, tours and quiz questions were written for Lamina from standard anatomy and physiology references and follow Terminologia Anatomica. Physiological values are textbook values for a healthy adult at rest. Lamina is for education only.
        </p>
      </Section>
    </PageShell>
  );
}

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className='mt-10'>
      <h2 className='border-b border-lm-line pb-2 text-[1.125rem] font-semibold'>{title}</h2>
      <div className='mt-4 space-y-6'>{children}</div>
    </section>
  );
}

function Entry({ name, href, licence, children }: { name: string; href: string; licence: string; children: ReactNode }) {
  return (
    <div className='text-[0.9375rem] leading-relaxed'>
      <div className='flex flex-wrap items-baseline justify-between gap-x-3'>
        <a href={href} target='_blank' rel='noopener' className='font-medium underline underline-offset-4'>
          {name}
        </a>
        <span className='lm-num text-[0.75rem] text-lm-muted'>{licence}</span>
      </div>
      <div className='mt-1'>{children}</div>
    </div>
  );
}

function Lib({ name, licence, href }: { name: string; licence: string; href: string }) {
  return (
    <li className='flex items-baseline justify-between gap-3 border-b border-lm-line py-1.5'>
      <a href={href} target='_blank' rel='noopener' className='hover:underline'>
        {name}
      </a>
      <span className='lm-num text-[0.75rem] text-lm-muted'>{licence}</span>
    </li>
  );
}
