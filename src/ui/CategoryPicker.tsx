import { useMemo, useState } from 'react';
import { categoryOptions, findCategory, type CatArea, type CatGroup } from '../core/categories';
import { IconChevronRight } from './icons';

/**
 * Kategorie wählen statt tippen: ein Feld, das darunter eine gruppierte Auswahl aufklappt.
 * Eigene Texte gibt es bewusst nicht, damit die Liste kurz bleibt.
 */
export const CategoryPicker = ({ value, onChange, group, area, label = 'Kategorie' }: {
  value: string; onChange: (v: string) => void; group: CatGroup; area: CatArea; label?: string;
}) => {
  const [open, setOpen] = useState(false);
  const [q, setQ] = useState('');
  const sections = useMemo(() => categoryOptions(group, area), [group, area]);
  const def = findCategory(value);
  const filtered = sections
    .map((s) => ({ ...s, items: s.items.filter((c) => !q.trim() || c.name.toLowerCase().includes(q.trim().toLowerCase())) }))
    .filter((s) => s.items.length > 0);
  return (
    <>
      <button type="button" onClick={() => { setQ(''); setOpen(!open); }} aria-expanded={open} aria-label={`${label}: ${value || 'wählen'}`}
        className="field w-full flex items-center gap-2 text-left">
        <span className="text-[18px] w-6 text-center" aria-hidden>{def?.emoji || (value ? '🏷️' : '＋')}</span>
        <span className={`flex-1 truncate ${value ? '' : 'text-ink-muted'}`}>{value || 'Kategorie wählen'}</span>
        <IconChevronRight className={`text-ink-faint transition-transform ${open ? 'rotate-90' : ''}`} />
      </button>
      {open && (
      <div className="flex flex-col gap-3 rounded-[18px] bg-white/[.04] border border-white/[.08] p-3 -mt-1">
        <input className="field" placeholder="Suchen …" value={q} onChange={(e) => setQ(e.target.value)} />
        {filtered.map((s) => (
          <div key={s.section} className="flex flex-col gap-2">
            <div className="eyebrow text-ink-muted text-xs mx-1">{s.section}</div>
            <div className="grid grid-cols-2 gap-2">
              {s.items.map((c) => {
                const on = c.name === value;
                return (
                  <button key={c.name} type="button" onClick={() => { onChange(c.name); setOpen(false); }} aria-pressed={on}
                    className={`min-h-[48px] rounded-[14px] px-3 flex items-center gap-2 text-left text-[14px] font-semibold border ${on ? 'bg-white/90 text-black border-white' : 'bg-white/[.06] border-white/[.10] hover:bg-white/[.12]'}`}>
                    <span className="text-[17px]" aria-hidden>{c.emoji}</span>
                    <span className="leading-tight">{c.name}</span>
                  </button>
                );
              })}
            </div>
          </div>
        ))}
        {filtered.length === 0 && <div className="text-sm text-ink-muted mx-1">Nichts gefunden. Nimm die nächstpassende oder „Sonstiges“.</div>}
      </div>
      )}
    </>
  );
};
