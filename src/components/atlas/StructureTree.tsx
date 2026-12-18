import { useMemo, useState } from 'react';
import { useAtlas, useAtlasStore, useViewer } from '~/atlas/context';
import { groupsFor, structuresFor } from '~/atlas/structures';
import { config } from '~/config/lamina.config';
import type { Structure } from '~/data/types';
import { cn } from '~/lib/utils';

/** Indented, filterable tree of every structure, grouped as in the data files. */
export function StructureTree() {
  const store = useAtlasStore();
  const viewer = useViewer();
  const organ = useAtlas((s) => s.organ);
  const selected = useAtlas((s) => s.selected);
  const [q, setQ] = useState('');
  const [open, setOpen] = useState<Record<string, boolean>>({});
  const groups = groupsFor(organ);
  const structures = structuresFor(organ);
  const byGroup = useMemo(() => {
    const m = new Map<string, Structure[]>();
    for (const s of structures) {
      if (!m.has(s.group)) m.set(s.group, []);
      m.get(s.group)!.push(s);
    }
    return m;
  }, [structures]);
  const ql = q.trim().toLowerCase();
  const match = (s: Structure) => !ql || s.name.toLowerCase().includes(ql) || (s.latin ?? '').toLowerCase().includes(ql) || (s.synonyms ?? []).some((x) => x.toLowerCase().includes(ql));
  const tissueColor = (s: Structure) => config.tissue[s.tissue] ?? '#999';

  const pick = (id: string) => {
    store.set({ selected: id, entry: null, isolate: true, cardClosed: false });
    viewer?.flyTo([id], undefined, 1.6);
  };

  const roots = groups.filter((g) => !g.parent);
  const children = (id: string) => groups.filter((g) => g.parent === id);

  const renderGroup = (gid: string, label: string, depth: number) => {
    const items = (byGroup.get(gid) ?? []).filter(match);
    const subs = children(gid);
    const subCount = subs.reduce((n, g) => n + (byGroup.get(g.id) ?? []).filter(match).length, 0);
    if (!items.length && !subCount) return null;
    const isOpen = ql ? true : (open[gid] ?? depth === 0);
    return (
      <li key={gid}>
        <button
          type='button'
          aria-expanded={isOpen}
          onClick={() => setOpen((o) => ({ ...o, [gid]: !isOpen }))}
          className='flex w-full items-center gap-1 py-0.5 text-left text-[0.75rem] font-semibold text-lm-ink'
          style={{ paddingLeft: depth * 10 }}
        >
          <span className={cn('inline-block w-2 text-lm-muted transition-transform', isOpen && 'rotate-90')} aria-hidden>
            ›
          </span>
          {label}
          <span className='lm-num ml-auto text-[0.625rem] font-normal text-lm-muted'>{items.length + subCount}</span>
        </button>
        {isOpen ? (
          <ul>
            {subs.map((g) => renderGroup(g.id, g.label, depth + 1))}
            {items.map((s) => (
              <li key={s.id}>
                <button
                  type='button'
                  onClick={() => pick(s.id)}
                  aria-current={selected === s.id ? 'true' : undefined}
                  className={cn('flex w-full items-center gap-1.5 rounded py-[3px] pr-1 text-left text-[0.75rem] hover:bg-[var(--lm-hover)]', selected === s.id ? 'bg-lm-accent-soft text-lm-ink' : 'text-lm-muted hover:text-lm-ink')}
                  style={{ paddingLeft: depth * 10 + 14 }}
                >
                  <span className='h-2 w-2 shrink-0 rounded-full' style={{ background: tissueColor(s) }} aria-hidden />
                  <span className='truncate'>{s.name}</span>
                  {s.side ? <span className='ml-auto text-[0.625rem] uppercase text-lm-muted'>{s.side === 'left' ? 'L' : s.side === 'right' ? 'R' : ''}</span> : null}
                </button>
              </li>
            ))}
          </ul>
        ) : null}
      </li>
    );
  };

  return (
    <section aria-labelledby='tree-h' className='flex min-h-0 flex-col'>
      <h2 id='tree-h' className='lm-caps'>
        Structures
      </h2>
      <input
        type='search'
        value={q}
        onChange={(e) => setQ(e.target.value)}
        placeholder='Filter by name or Latin'
        aria-label='Filter structures'
        className='mt-2 h-8 w-full rounded-full border border-lm-line bg-transparent px-3 text-[0.8125rem] text-lm-ink placeholder:text-lm-muted/80'
      />
      <ul className='mt-1.5 min-h-0 flex-1 overflow-y-auto pr-1'>{roots.map((g) => renderGroup(g.id, g.label, 0))}</ul>
    </section>
  );
}
