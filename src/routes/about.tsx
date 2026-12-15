import { createFileRoute, Link } from '@tanstack/react-router';
import { PageShell } from '~/components/site/SiteChrome';
import { seo } from '~/utils/seo';

export const Route = createFileRoute('/about')({
  head: () =>
    seo({
      title: 'About · Lamina',
      description: 'What Lamina is for, how its models work, and what it is not: an educational atlas, not a medical device or a diagnostic tool.',
      path: '/about'
    }),
  component: About
});

function About() {
  return (
    <PageShell>
      <article className='lm-prose'>
        <p className='lm-eyebrow'>About</p>
        <h1 className='mt-2 text-[2rem] font-semibold leading-tight'>A lab bench for two organs</h1>
        <p className='lm-serif mt-4 text-[1.0625rem] leading-relaxed'>
          Lamina is an interactive atlas and physiology lab of the human heart and brain, made for second-year medical students. It runs in the browser, needs no account and stores nothing about you on a server; your best quiz scores stay in this browser.
        </p>

        <div role='note' className='mt-6 border-l-2 border-lm-accent bg-lm-accent-soft px-4 py-3 text-[0.9375rem]'>
          <strong>For education only.</strong> Lamina is not a medical device. Do not use it to diagnose, treat or make decisions about any patient. Its models are simplified for teaching and its anatomy is one reference body, not the variation you will meet in people.
        </div>

        <h2 className='mt-10 text-[1.25rem] font-semibold'>The anatomy</h2>
        <p className='lm-serif mt-2 leading-relaxed'>
          The heart and the brain’s vessels and nerves come from BodyParts3D, a set of anatomical meshes segmented from the cross-sections of one adult male. The brain is the Human Reference Atlas female reference brain. Layers the sources do not contain, such as the pericardium, the epicardial fat, the endocardium, the meninges and the subarachnoid space, were built from the source surfaces with a scripted Blender pipeline, then checked in renders. Names follow Terminologia Anatomica, in English with the Latin term beneath.
        </p>

        <h2 className='mt-8 text-[1.25rem] font-semibold'>The physiology</h2>
        <ul className='lm-serif mt-2 list-disc space-y-2 pl-5 leading-relaxed'>
          <li>
            <span className='font-medium'>Cardiac cycle.</span> Four chambers with time-varying elastance, four valves driven by pressure differences, and resistance–compliance compartments for the systemic and pulmonary arteries and veins. Default values are those of a healthy adult at rest: an LV end-diastolic volume of about 120 mL, an ejection fraction near 58% and an aortic pressure of about 120/80 mmHg. The same numbers move the 3D walls and valves, draw the Wiggers diagram and the pressure–volume loop, and set the speed of the blood cells.
          </li>
          <li>
            <span className='font-medium'>Electrical activation.</span> An activation-time map over the atria, conduction system and ventricles, timed to a synthetic lead II ECG, with first-degree AV block, left bundle branch block and atrial fibrillation.
          </li>
          <li>
            <span className='font-medium'>Neuron.</span> A Hodgkin–Huxley cable model of a myelinated motor axon: it rests near −70 mV, peaks above +30 mV, has absolute and relative refractory periods and conducts saltatorily between nodes of Ranvier.
          </li>
          <li>
            <span className='font-medium'>Pathways.</span> Lesions on the visual and corticospinal pathways are looked up in tables of the classic deficits, and automated tests check every entry.
          </li>
        </ul>
        <p className='lm-serif mt-3 leading-relaxed text-lm-muted'>Where a value or a statement could not be checked against standard textbooks it was left out rather than guessed.</p>

        <h2 className='mt-8 text-[1.25rem] font-semibold'>Using it</h2>
        <p className='lm-serif mt-2 leading-relaxed'>
          Everything works with a mouse, a trackpad, touch or the keyboard; press <kbd className='lm-num rounded border border-lm-line px-1 text-[0.8125rem]'>?</kbd> in the atlas for the shortcuts. Any view can be shared: <em>Copy link</em> saves the organ, mode, layers, section, selection, preset and camera in the address. The 3D view uses WebGPU where the browser has it and WebGL 2 otherwise; the two look the same apart from the number of particles.
        </p>
        <p className='mt-8 text-[0.9375rem]'>
          <Link to='/credits' className='underline underline-offset-4'>Credits and licences</Link>
        </p>
      </article>
    </PageShell>
  );
}
