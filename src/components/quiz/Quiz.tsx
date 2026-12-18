/**
 * Quiz: Identify (name the glowing structure, four choices) and Locate (click
 * the named structure on the model). Ten questions per round, a score, a
 * review that flies to each mistake, and best scores kept in this browser.
 */
import { Link } from '@tanstack/react-router';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AtlasProvider, useAtlasContext, useAtlasStore, useViewer, useAtlas } from '~/atlas/context';
import { ViewerCanvas } from '~/components/atlas/ViewerCanvas';
import { LogoMark } from '~/components/Logo';
import { PoweredBy } from '~/components/site/PoweredBy';
import { ThemeToggle } from '~/components/site/ThemeToggle';
import { config } from '~/config/lamina.config';
import { buildRound, quizLabel, quizSets, type QuizMode, type QuizQuestion, type QuizSet } from '~/data/quiz';
import { cn } from '~/lib/utils';

const bestKey = (set: string, mode: QuizMode) => `lamina:quiz:best:${set}:${mode}`;

function readBest(set: string, mode: QuizMode): number | null {
  try {
    const v = window.localStorage.getItem(bestKey(set, mode));
    return v === null ? null : Number(v);
  } catch {
    return null;
  }
}

function writeBest(set: string, mode: QuizMode, score: number) {
  try {
    const prev = readBest(set, mode);
    if (prev === null || score > prev) window.localStorage.setItem(bestKey(set, mode), String(score));
  } catch {
    /* storage unavailable (private mode): scores are simply not kept */
  }
}

interface Answer {
  q: QuizQuestion;
  given: string | null;
  correct: boolean;
}

type Phase = { kind: 'setup' } | { kind: 'round'; set: QuizSet; mode: QuizMode; questions: QuizQuestion[] };

export function QuizApp() {
  const [phase, setPhase] = useState<Phase>({ kind: 'setup' });
  if (phase.kind === 'setup') return <Setup onStart={(set, mode) => setPhase({ kind: 'round', set, mode, questions: buildRound(set, mode, (Date.now() ^ (Math.random() * 1e9)) >>> 0) })} />;
  return (
    <AtlasProvider organ={phase.set.organ} key={`${phase.set.id}-${phase.questions.map((q) => q.structureId).join()}`}>
      <Round
        set={phase.set}
        mode={phase.mode}
        questions={phase.questions}
        onAgain={() => setPhase({ kind: 'round', set: phase.set, mode: phase.mode, questions: buildRound(phase.set, phase.mode, (Date.now() ^ (Math.random() * 1e9)) >>> 0) })}
        onExit={() => setPhase({ kind: 'setup' })}
      />
    </AtlasProvider>
  );
}

/* -------------------------------------------------------------------------- */
/* Setup                                                                      */
/* -------------------------------------------------------------------------- */

function Setup({ onStart }: { onStart: (set: QuizSet, mode: QuizMode) => void }) {
  const [mode, setMode] = useState<QuizMode>('identify');
  const [best, setBest] = useState<Record<string, number | null>>({});
  useEffect(() => {
    const out: Record<string, number | null> = {};
    for (const s of quizSets) for (const m of ['identify', 'locate'] as QuizMode[]) out[`${s.id}:${m}`] = readBest(s.id, m);
    setBest(out);
  }, []);
  return (
    <div>
      <p className='lm-eyebrow'>Quiz</p>
      <h1 className='mt-2 text-[2rem] font-semibold leading-tight'>Test yourself on the model</h1>
      <p className='lm-serif mt-3 text-[1.0625rem] leading-relaxed text-lm-muted'>Ten questions a round. Mistakes are collected at the end so you can fly to each one. Best scores stay in this browser.</p>

      <div role='radiogroup' aria-label='Question type' className='mt-6 grid gap-2 sm:grid-cols-2'>
        {(
          [
            ['identify', 'Identify', 'A structure glows: choose its name from four.'],
            ['locate', 'Locate', 'A name is given: click that structure on the model.']
          ] as const
        ).map(([id, label, text]) => (
          <button key={id} type='button' role='radio' aria-checked={mode === id} onClick={() => setMode(id)} className={cn('rounded-md border p-3 text-left', mode === id ? 'border-lm-accent bg-lm-accent-soft' : 'border-lm-line hover:border-lm-muted')}>
            <span className='block text-[0.9375rem] font-semibold'>{label}</span>
            <span className='mt-0.5 block text-[0.8125rem] text-lm-muted'>{text}</span>
          </button>
        ))}
      </div>

      {(['heart', 'brain'] as const).map((organ) => (
        <section key={organ} className='mt-8' aria-labelledby={`q-${organ}`}>
          <h2 id={`q-${organ}`} className='border-b border-lm-line pb-2 text-[1.125rem] font-semibold'>
            {organ === 'heart' ? 'Heart' : 'Brain'}
          </h2>
          <ul className='divide-y divide-lm-line'>
            {quizSets
              .filter((s) => s.organ === organ)
              .map((s) => {
                const b = best[`${s.id}:${mode}`];
                return (
                  <li key={s.id} className='flex items-center justify-between gap-3 py-2.5'>
                    <div className='min-w-0'>
                      <p className='text-[0.9375rem]'>{s.label}</p>
                      <p className='text-[0.75rem] text-lm-muted'>
                        {new Set(s.structures).size} structures{b !== null && b !== undefined ? ` · best ${b}/10` : ''}
                      </p>
                    </div>
                    <button type='button' onClick={() => onStart(s, mode)} className='shrink-0 rounded border border-lm-line px-3 py-1.5 text-[0.8125rem] hover:border-lm-accent'>
                      Start <span className='sr-only'>{s.label}</span>
                    </button>
                  </li>
                );
              })}
          </ul>
        </section>
      ))}
    </div>
  );
}

/* -------------------------------------------------------------------------- */
/* Round                                                                      */
/* -------------------------------------------------------------------------- */

function Round({ set, mode, questions, onAgain, onExit }: { set: QuizSet; mode: QuizMode; questions: QuizQuestion[]; onAgain: () => void; onExit: () => void }) {
  const store = useAtlasStore();
  const ctx = useAtlasContext();
  const viewer = useViewer();
  const ready = useAtlas((s) => s.loading.done);
  const [index, setIndex] = useState(0);
  const [answers, setAnswers] = useState<Answer[]>([]);
  const [review, setReview] = useState<string | null>(null);
  const q = questions[Math.min(index, questions.length - 1)];
  const answered = answers.length > index;
  const score = answers.filter((a) => a.correct).length;
  const finished = index >= questions.length;

  // the set's layers, section and hidden structures
  useEffect(() => {
    const layers = { ...store.get().layers };
    for (const l of config.layers[set.organ]) layers[l.id] = set.layers?.[l.id] ?? l.initial;
    store.set({ layers, plane: set.plane ?? null, peel: 0, selected: null, isolate: false });
  }, [set, store]);
  useEffect(() => {
    if (viewer && ready) viewer.setHidden(set.hide ?? []);
  }, [viewer, ready, set]);

  const showTarget = useCallback(
    (id: string, fly = true) => {
      if (!viewer) return;
      viewer.setGlow([id], 1);
      if (fly) viewer.flyTo([id], undefined, 1.8);
    },
    [viewer]
  );

  // present the question
  useEffect(() => {
    if (!viewer || !ready || finished) return;
    if (mode === 'identify') showTarget(q.structureId);
    else if (!answered) {
      viewer.setGlow([], 0);
      viewer.frameOrgan();
    }
  }, [viewer, ready, q, mode, finished, answered, showTarget]);

  const answer = useCallback(
    (given: string | null) => {
      if (answered || finished) return;
      const correct = given === q.structureId;
      setAnswers((a) => [...a, { q, given, correct }]);
      if (mode === 'locate') showTarget(q.structureId, !correct);
    },
    [answered, finished, q, mode, showTarget]
  );

  // Locate: clicks on the model are answers
  useEffect(() => {
    if (mode !== 'locate' || finished) return;
    const h = (id: string | null) => {
      if (!id || answered) return true;
      answer(id);
      return true;
    };
    ctx.clickHandler.current = h;
    return () => {
      if (ctx.clickHandler.current === h) ctx.clickHandler.current = null;
    };
  }, [mode, ctx, answer, answered, finished]);

  useEffect(() => {
    if (finished) {
      writeBest(set.id, mode, score);
      viewer?.setGlow([], 0);
    }
  }, [finished, set.id, mode, score, viewer]);

  const next = () => {
    setReview(null);
    setIndex((i) => i + 1);
  };
  const last = answers[index];
  const mistakes = answers.filter((a) => !a.correct);
  const best = useMemo(() => (finished ? readBest(set.id, mode) : null), [finished, set.id, mode]);
  const nextRef = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    if (answered) nextRef.current?.focus();
  }, [answered]);

  return (
    <div className='fixed inset-0 z-40 flex flex-col bg-[var(--lm-viewport-edge)] text-lm-ink'>
      <header className='lm-on-scene absolute inset-x-0 top-0 z-20 flex h-14 items-center gap-3 px-4 lg:h-[4.5rem] lg:px-10'>
        <Link to='/' className='flex items-center gap-2.5 rounded px-1 py-1' aria-label='Lamina home'>
          <LogoMark size={26} />
          <span className='lm-serif hidden text-[1.5rem] leading-none sm:inline'>Lamina</span>
        </Link>
        <span className='ml-2 truncate text-[0.875rem] text-lm-muted'>
          Quiz · {set.label} · {mode === 'identify' ? 'Identify' : 'Locate'}
        </span>
        <div className='ml-auto flex items-center gap-1'>
          <button type='button' onClick={onExit} className='rounded px-2 py-1 text-[0.875rem] text-lm-muted hover:text-lm-ink'>
            Leave
          </button>
          <ThemeToggle />
        </div>
      </header>
      <div className='absolute inset-0'>
        <div className='absolute inset-0'>
          <ViewerCanvas organ={set.organ} deepLink={false} hoverLabels={finished || answered} insets={{ desktop: [80, 460], mobileTop: 56, mobileBottom: 280 }} />
        </div>
        <div className='lm-scrim-right pointer-events-none absolute inset-y-0 right-0 hidden w-[30rem] lg:block' aria-hidden />
        <aside aria-label='Question' className='lm-popover lm-on-scene absolute inset-x-0 bottom-0 max-h-[55%] overflow-y-auto rounded-t-[1.25rem] border-x-0 border-b-0 p-5 lg:inset-x-auto lg:bottom-8 lg:right-0 lg:top-[4.5rem] lg:max-h-none lg:w-[26rem] lg:rounded-none lg:!border-0 lg:!bg-transparent lg:pl-4 lg:pr-10 lg:!shadow-none lg:![backdrop-filter:none]'>
          {!finished ? (
            <div aria-live='polite'>
              <div className='flex items-center justify-between text-[0.75rem] text-lm-muted'>
                <span className='lm-num'>
                  Question {index + 1} of {questions.length}
                </span>
                <span className='lm-num'>Score {score}</span>
              </div>
              <div className='mt-1 h-0.5 overflow-hidden rounded bg-lm-line'>
                <div className='h-full bg-lm-accent' style={{ width: `${(index / questions.length) * 100}%` }} />
              </div>
              {mode === 'identify' ? (
                <>
                  <h1 className='lm-title mt-5 text-[2rem]'>Which structure is glowing?</h1>
                  <div className='mt-3 grid gap-1.5'>
                    {(q.choices ?? []).map((c) => {
                      const isAnswer = answered && c === q.structureId;
                      const isWrong = answered && last?.given === c && !last.correct;
                      return (
                        <button key={c} type='button' disabled={answered} onClick={() => answer(c)} className={cn('rounded-lg border px-3.5 py-2.5 text-left text-[0.9375rem] transition-colors', isAnswer ? 'border-[var(--lm-series-lv)] bg-[color-mix(in_oklab,var(--lm-series-lv)_14%,transparent)]' : isWrong ? 'border-[var(--lm-series-ao)] bg-[color-mix(in_oklab,var(--lm-series-ao)_12%,transparent)]' : 'border-lm-line hover:border-lm-accent', answered && !isAnswer && !isWrong && 'opacity-60')}>
                          {quizLabel(c)}
                          {isAnswer ? <span className='ml-2 text-[0.75rem] text-lm-muted'>correct answer</span> : null}
                          {isWrong ? <span className='ml-2 text-[0.75rem] text-lm-muted'>your answer</span> : null}
                        </button>
                      );
                    })}
                  </div>
                </>
              ) : (
                <>
                  <h1 className='lm-title mt-5 text-[2rem]'>Click the {quizLabel(q.structureId).replace(/^[A-Z]/, (m) => m.toLowerCase())}</h1>
                  <p className='mt-1 text-[0.8125rem] text-lm-muted'>Rotate and zoom as you need. Names appear after you answer.</p>
                  {!answered ? (
                    <button type='button' onClick={() => answer(null)} className='mt-3 text-[0.75rem] text-lm-muted underline underline-offset-2 hover:text-lm-ink'>
                      I don’t know: show me
                    </button>
                  ) : null}
                </>
              )}
              {answered ? (
                <div className='mt-4'>
                  <p className={cn('text-[0.9375rem] font-medium')}>{last?.correct ? 'Correct.' : mode === 'locate' && last?.given ? `Not quite: you clicked the ${quizLabel(last.given).replace(/^[A-Z]/, (m) => m.toLowerCase())}.` : `The answer is the ${quizLabel(q.structureId).replace(/^[A-Z]/, (m) => m.toLowerCase())}.`}</p>
                  {mode === 'locate' && !last?.correct ? <p className='mt-1 text-[0.8125rem] text-lm-muted'>The {quizLabel(q.structureId).replace(/^[A-Z]/, (m) => m.toLowerCase())} is glowing.</p> : null}
                  <button ref={nextRef} type='button' onClick={next} className='lm-btn mt-4' data-primary>
                    {index + 1 < questions.length ? 'Next question' : 'See your score'}
                  </button>
                </div>
              ) : null}
            </div>
          ) : (
            <div aria-live='polite'>
              <p className='lm-caps'>Round complete</p>
              <h1 className='lm-title mt-2 text-[2.5rem]'>
                <span className='lm-num'>{score}</span> out of {questions.length}
              </h1>
              <p className='text-[0.8125rem] text-lm-muted'>{best !== null ? `Best for this set: ${Math.max(best, score)}/10` : ''}</p>
              {mistakes.length ? (
                <div className='mt-4'>
                  <h2 className='text-[0.875rem] font-semibold'>Review your mistakes</h2>
                  <ul className='mt-2 space-y-1'>
                    {mistakes.map((m, i) => (
                      <li key={i}>
                        <button
                          type='button'
                          aria-pressed={review === `${i}`}
                          onClick={() => {
                            setReview(`${i}`);
                            showTarget(m.q.structureId);
                            store.set({ selected: m.q.structureId, isolate: false });
                          }}
                          className='w-full rounded px-2 py-1.5 text-left text-[0.8125rem] hover:bg-lm-accent-soft aria-pressed:bg-lm-accent-soft'
                        >
                          <span className='block'>{quizLabel(m.q.structureId)}</span>
                          <span className='block text-[0.75rem] text-lm-muted'>{m.given ? `You answered: ${quizLabel(m.given)}` : 'Skipped'}</span>
                        </button>
                      </li>
                    ))}
                  </ul>
                </div>
              ) : (
                <p className='lm-serif mt-3'>No mistakes. Try the other question type, or another set.</p>
              )}
              <div className='mt-5 flex flex-wrap gap-2'>
                <button type='button' onClick={onAgain} className='lm-btn' data-primary>
                  Another round
                </button>
                <button type='button' onClick={onExit} className='lm-btn'>
                  Choose a set
                </button>
              </div>
              <div className='mt-6'>
                <PoweredBy />
              </div>
            </div>
          )}
        </aside>
      </div>
    </div>
  );
}
