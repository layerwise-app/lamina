import { useNavigate } from '@tanstack/react-router';
import { useEffect, useMemo, useState } from 'react';
import { Command, CommandDialog, CommandEmpty, CommandGroup, CommandInput, CommandItem, CommandList } from '~/components/ui/command';
import { useAtlas, useAtlasStore, useViewer } from '~/atlas/context';
import { allStructures } from '~/atlas/structures';
import { config } from '~/config/lamina.config';
import { goOverview } from './actions';

/** ⌘K / Ctrl+K or "/" searches every structure; choosing one selects it and flies the camera to it. */
export function SearchDialog({ open, onOpenChange }: { open: boolean; onOpenChange: (o: boolean) => void }) {
  const store = useAtlasStore();
  const viewer = useViewer();
  const organ = useAtlas((s) => s.organ);
  const navigate = useNavigate();
  const [q, setQ] = useState('');

  useEffect(() => {
    if (!open) setQ('');
  }, [open]);

  const results = useMemo(() => {
    const ql = q.trim().toLowerCase();
    const scored = allStructures
      .map((s) => {
        if (!ql) return { s, score: s.organ === organ ? 1 : 0 };
        const name = s.name.toLowerCase();
        const latin = (s.latin ?? '').toLowerCase();
        const syn = (s.synonyms ?? []).map((x) => x.toLowerCase());
        let score = 0;
        if (name === ql) score = 100;
        else if (name.startsWith(ql)) score = 60;
        else if (name.includes(ql)) score = 40;
        else if (syn.some((x) => x.startsWith(ql))) score = 35;
        else if (latin.includes(ql) || syn.some((x) => x.includes(ql))) score = 25;
        if (score && s.organ === organ) score += 5;
        return { s, score };
      })
      .filter((r) => r.score > 0)
      .sort((a, b) => b.score - a.score || a.s.name.localeCompare(b.s.name));
    return scored.slice(0, 60).map((r) => r.s);
  }, [q, organ]);

  const choose = (id: string, structOrgan: string) => {
    onOpenChange(false);
    if (structOrgan !== organ) {
      void navigate({ to: structOrgan === 'heart' ? '/heart' : '/brain', search: { sel: id } as never });
      return;
    }
    const s = allStructures.find((x) => x.id === id)!;
    // a view that hides the structure gives way to the overview
    if (viewer && viewer.meshState(id) === 'off' && store.get().mode === 'explore') goOverview(store);
    const st = store.get();
    // make sure the structure's layer is visible
    const layers = { ...st.layers };
    if (layers[s.layer] === 'off') layers[s.layer] = 'on';
    const peelLayers = config.layers[st.organ].filter((l) => l.peel).map((l) => l.id);
    const li = peelLayers.indexOf(s.layer);
    const peel = li >= 0 && st.peel > li ? li : st.peel;
    store.set({ layers, peel, selected: id, entry: null, isolate: true, cardClosed: false, advanced: false, tour: null, cyclePhase: null });
    setTimeout(() => viewer?.flyTo([id], undefined, 1.6), 30);
  };

  return (
    <CommandDialog open={open} onOpenChange={onOpenChange} title='Search anatomy' description='Type a name, Latin term or synonym'>
      <Command shouldFilter={false}>
      <CommandInput value={q} onValueChange={setQ} placeholder='Search the heart and brain…' />
      <CommandList>
        <CommandEmpty>No structure matches “{q}”.</CommandEmpty>
        {(['heart', 'brain'] as const).map((o) => {
          const items = results.filter((s) => s.organ === o);
          if (!items.length) return null;
          return (
            <CommandGroup key={o} heading={o === 'heart' ? 'Heart' : 'Brain'}>
              {items.map((s) => (
                <CommandItem key={s.id} value={s.id} onSelect={() => choose(s.id, s.organ)}>
                  <span className='h-2 w-2 shrink-0 rounded-full' style={{ background: config.tissue[s.tissue] }} aria-hidden />
                  <span>{s.name}</span>
                  {s.latin ? <span className='lm-serif truncate text-xs italic text-muted-foreground'>{s.latin}</span> : null}
                </CommandItem>
              ))}
            </CommandGroup>
          );
        })}
      </CommandList>
      </Command>
    </CommandDialog>
  );
}
