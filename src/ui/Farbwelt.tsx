import { createContext, ReactNode, useContext, useEffect, useState } from 'react';
import { supabase } from '../lib/supabaseClient';
import { useAuth } from '../context/AuthContext';

export type Farbwelt = 'Nebula' | 'Polarlicht' | 'Tiefsee' | 'Sternenstaub';

export const FARBWELTEN: Record<Farbwelt, [string, string, string]> = {
  Nebula: ['rgba(139,92,246,.55)', 'rgba(56,189,248,.32)', 'rgba(217,70,239,.22)'],
  Polarlicht: ['rgba(45,212,191,.42)', 'rgba(34,197,94,.26)', 'rgba(99,102,241,.36)'],
  Tiefsee: ['rgba(37,99,235,.52)', 'rgba(14,165,233,.34)', 'rgba(79,70,229,.32)'],
  Sternenstaub: ['rgba(148,163,184,.30)', 'rgba(129,140,248,.22)', 'rgba(226,232,240,.14)'],
};

const STORAGE_KEY = 'smartfinanz-farbwelt';
const isFarbwelt = (v: unknown): v is Farbwelt => typeof v === 'string' && v in FARBWELTEN;

const readLocal = (): Farbwelt => {
  try {
    const v = localStorage.getItem(STORAGE_KEY);
    return isFarbwelt(v) ? v : 'Nebula';
  } catch {
    return 'Nebula';
  }
};

const Ctx = createContext<{ farbwelt: Farbwelt; setFarbwelt: (f: Farbwelt) => void }>({
  farbwelt: 'Nebula',
  setFarbwelt: () => {},
});

/** Farbwelt: lokal sofort, im Konto (user_settings.theme) für alle Geräte. */
export const FarbweltProvider = ({ children }: { children: ReactNode }) => {
  const { user } = useAuth();
  const [farbwelt, setLocal] = useState<Farbwelt>(readLocal);

  useEffect(() => {
    if (!user) return;
    supabase
      .from('user_settings')
      .select('theme')
      .eq('user_id', user.id)
      .maybeSingle()
      .then(({ data }) => {
        if (data && isFarbwelt(data.theme)) setLocal(data.theme);
      });
  }, [user]);

  const setFarbwelt = (f: Farbwelt) => {
    setLocal(f);
    try {
      localStorage.setItem(STORAGE_KEY, f);
    } catch {
      /* privater Modus */
    }
    if (user) {
      supabase
        .from('user_settings')
        .upsert({ user_id: user.id, theme: f }, { onConflict: 'user_id' })
        .then(({ error }) => error && console.error('Farbwelt nicht gespeichert:', error.message));
    }
  };

  return <Ctx.Provider value={{ farbwelt, setFarbwelt }}>{children}</Ctx.Provider>;
};

export const useFarbwelt = () => useContext(Ctx);

/** Die drei weichen Lichtflecken hinter dem Glas. */
export const Backdrop = () => {
  const { farbwelt } = useFarbwelt();
  const [b1, b2, b3] = FARBWELTEN[farbwelt];
  const blob = (style: React.CSSProperties, color: string, blur: number) => (
    <div
      className="absolute rounded-full transition-[background] duration-700"
      style={{ ...style, background: `radial-gradient(closest-side, ${color}, transparent ${100 - Math.min(40, blur)}%)` }}
    />
  );
  return (
    <div aria-hidden="true" className="fixed inset-0 overflow-hidden pointer-events-none bg-black">
      {blob({ width: 520, height: 520, left: -160, top: -140 }, b1, 30)}
      {blob({ width: 560, height: 560, right: -220, top: '28%' }, b2, 36)}
      {blob({ width: 500, height: 500, left: -90, bottom: -120 }, b3, 36)}
    </div>
  );
};
