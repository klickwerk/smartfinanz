import { ReactNode, useEffect, useState } from 'react';
import { Backdrop, FARBWELTEN, Farbwelt, useFarbwelt } from '../ui/Farbwelt';
import { IconBriefcase, IconCheck, IconGoal, IconHome, IconPlus, IconYears } from '../ui/icons';
import { useAuth } from '../context/AuthContext';
import { initials } from '../ui/format';
import { useFinance } from './FinanceContext';

export type Route = 'heute' | 'forecast' | 'planung' | 'klickwerk' | 'zukunft' | 'pruefen' | 'profil';

const NAV: { id: Exclude<Route, 'profil'>; label: string; Icon: (p: { size?: number }) => JSX.Element }[] = [
  { id: 'heute', label: 'Heute', Icon: IconHome },
  { id: 'forecast', label: 'Forecast', Icon: IconYears },
  { id: 'planung', label: 'Planung', Icon: IconGoal },
  { id: 'klickwerk', label: 'Klickwerk', Icon: IconBriefcase },
];

const ROUTES: Route[] = ['heute', 'forecast', 'planung', 'klickwerk', 'zukunft', 'pruefen', 'profil'];
// Alte Adressen aus Version 1 landen im neuen Bereich
const LEGACY: Record<string, Route> = { monat: 'forecast', toepfe: 'forecast', ringe: 'forecast', firma: 'klickwerk', ziele: 'planung', jahre: 'zukunft' };

/** Einfaches Hash-Routing (#/ringe), damit Zurück-Button und Links funktionieren. */
export const useRoute = (fallback: Route) => {
  const read = (): Route => {
    const raw = window.location.hash.replace(/^#\/?/, '');
    const r = (LEGACY[raw] || raw) as Route;
    return ROUTES.includes(r) ? r : fallback;
  };
  const [route, setRoute] = useState<Route>(read);
  useEffect(() => {
    const onHash = () => setRoute(read());
    window.addEventListener('hashchange', onHash);
    return () => window.removeEventListener('hashchange', onHash);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  const go = (r: Route) => {
    window.location.hash = `/${r}`;
    window.scrollTo({ top: 0 });
  };
  return [route, go] as const;
};

const FabButton = ({ onClick, size = 62 }: { onClick: () => void; size?: number }) => (
  <button type="button" onClick={onClick} aria-label="Neu erfassen"
    className="rounded-full flex items-center justify-center flex-shrink-0 bg-gradient-to-b from-white/95 to-[rgba(235,235,245,.85)] text-black shadow-[inset_0_1px_0_#fff,0_10px_30px_rgba(0,0,0,.45)] active:scale-95 transition"
    style={{ width: size, height: size }}>
    <IconPlus size={26} />
  </button>
);

export const MemberChips = () => {
  const { family, person, setPerson, people } = useFinance();
  // Alle + die Personen und Bereiche des Haushalts (Henny, Alex, Finn …). Login-Konten sind hier keine eigene Ansicht mehr.
  const chips = [...family.availableMembers.filter((m) => m.id === 'overall'), ...people.people.map((p) => ({ id: p.id, name: p.name }))];
  if (chips.length <= 1) return null;
  return (
    <div className="flex gap-2 overflow-x-auto -mx-1 px-1 pb-1" role="radiogroup" aria-label="Ansicht für">
      {chips.map((m) => {
        const on = m.id === person;
        return (
          <button key={m.id} type="button" role="radio" aria-checked={on} onClick={() => setPerson(m.id)}
            className={`flex items-center gap-2 min-h-[40px] pl-1.5 pr-3.5 rounded-full text-sm font-semibold whitespace-nowrap transition-colors ${on ? 'bg-white/90 text-black' : 'glass text-ink'}`}>
            <span className={`w-7 h-7 rounded-full flex items-center justify-center text-xs font-bold ${on ? 'bg-black text-white' : 'bg-white/[.12]'}`}>
              {m.id === 'overall' ? '🏠' : initials(m.name)}
            </span>
            {m.id === 'overall' ? 'Haushalt' : m.name}
          </button>
        );
      })}
    </div>
  );
};

const FarbweltDots = () => {
  const { farbwelt, setFarbwelt } = useFarbwelt();
  return (
    <div className="flex gap-2.5" role="radiogroup" aria-label="Farbwelt">
      {(Object.keys(FARBWELTEN) as Farbwelt[]).map((f) => {
        const [a, b] = FARBWELTEN[f];
        return (
          <button key={f} type="button" role="radio" aria-checked={farbwelt === f} aria-label={f} onClick={() => setFarbwelt(f)}
            className={`w-8 h-8 rounded-full border ${farbwelt === f ? 'border-white ring-2 ring-white/40' : 'border-white/20'}`}
            style={{ background: `linear-gradient(135deg, ${a.replace(/[\d.]+\)$/, '1)')}, ${b.replace(/[\d.]+\)$/, '1)')})` }} />
        );
      })}
    </div>
  );
};

export const Shell = ({ route, go, onNew, children }: {
  route: Route; go: (r: Route) => void; onNew: () => void; children: ReactNode;
}) => {
  const { householdName } = useFinance();
  const { user } = useAuth();
  const me = initials((user?.user_metadata?.full_name as string) || user?.email || '');
  return (
    <div className="min-h-screen text-ink">
      <Backdrop />

      {/* Desktop: Seitenleiste */}
      <aside className="hidden desk:flex fixed left-0 top-0 bottom-0 w-[264px] p-5 flex-col gap-6 z-20">
        <div className="glass-float rounded-[26px] p-5 flex-1 flex flex-col gap-6">
          <div>
            <div className="text-[13px] font-semibold text-ink-muted">Financebaby</div>
            <div className="text-[22px] font-extrabold tracking-[-.02em]">{householdName}</div>
          </div>
          <nav className="flex flex-col gap-1" aria-label="Hauptnavigation">
            {[...NAV, { id: 'pruefen' as const, label: 'Buchungen prüfen', Icon: IconCheck }, { id: 'profil' as const, label: 'Profil', Icon: IconHome }].map((n) => (
              <a key={n.id} href={`#/${n.id}`} aria-current={route === n.id ? 'page' : undefined}
                className={`min-h-[44px] px-3 rounded-xl flex items-center gap-3 text-[15px] font-semibold transition-colors ${route === n.id ? 'bg-white/[.16] text-white' : 'text-ink-soft hover:bg-white/[.06]'}`}>
                {n.id !== 'profil' && <n.Icon size={20} />}
                {n.id === 'profil' && <span className="w-6 h-6 rounded-full bg-white/20 text-[12px] font-bold flex items-center justify-center">{me}</span>}
                {n.label}
              </a>
            ))}
          </nav>
          <button type="button" onClick={onNew} className="min-h-[46px] rounded-xl bg-white/95 text-black font-bold flex items-center justify-center gap-2">
            <IconPlus size={18} /> Neu erfassen
          </button>
          <div className="mt-auto flex flex-col gap-2">
            <div className="text-[13px] font-semibold text-ink-muted">Farbwelt</div>
            <FarbweltDots />
          </div>
        </div>
      </aside>

      <main className="relative z-10 desk:pl-[264px]">
        {/* Tablet: obere Navigation */}
        <div className="hidden tab:flex desk:hidden sticky top-0 z-20 px-6 pt-4 pb-2 gap-3 items-center">
          <nav className="glass-float rounded-full p-1 flex gap-1 flex-1" aria-label="Hauptnavigation">
            {NAV.map((n) => (
              <a key={n.id} href={`#/${n.id}`} aria-current={route === n.id ? 'page' : undefined}
                className={`flex-1 min-h-[44px] rounded-full flex items-center justify-center gap-2 text-sm font-semibold ${route === n.id ? 'bg-white/[.16] text-white' : 'text-ink-soft'}`}>
                <n.Icon size={18} />{n.label}
              </a>
            ))}
          </nav>
          <FabButton onClick={onNew} size={52} />
          <a href="#/profil" aria-label="Profil & Einstellungen" className="glass-float w-[52px] h-[52px] rounded-full flex items-center justify-center text-sm font-bold">{me}</a>
        </div>
        {/* Handy: Profil von jeder Seite oben rechts */}
        {route !== 'profil' && (
          <a href="#/profil" aria-label="Profil & Einstellungen"
            className="tab:hidden absolute right-[18px] top-[max(16px,env(safe-area-inset-top))] z-20 glass-float w-11 h-11 rounded-full flex items-center justify-center text-sm font-bold">{me}</a>
        )}

        <div className="mx-auto w-full max-w-[1120px] px-[18px] tab:px-6 desk:px-10 pt-4 desk:pt-8 pb-[130px] tab:pb-16">
          {children}
        </div>
      </main>

      {/* Handy: schwebende Tab-Leiste + Plus */}
      <nav className="tab:hidden fixed left-4 right-4 bottom-[max(16px,env(safe-area-inset-bottom))] z-30 flex gap-2.5 items-center" aria-label="Hauptnavigation">
        <div className="glass-float rounded-full p-[5px] flex gap-0.5 flex-1">
          {NAV.map((n) => (
            <a key={n.id} href={`#/${n.id}`} aria-current={route === n.id ? 'page' : undefined}
              onClick={() => go(n.id)}
              className={`flex-1 min-h-[52px] rounded-full flex flex-col items-center justify-center gap-0.5 text-xs font-semibold ${route === n.id ? 'bg-white/[.16] text-white' : 'text-ink-soft'}`}>
              <n.Icon size={22} />{n.label}
            </a>
          ))}
        </div>
        <FabButton onClick={onNew} />
      </nav>
    </div>
  );
};

export { FarbweltDots };
