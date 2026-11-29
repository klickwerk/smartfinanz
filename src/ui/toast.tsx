import { useEffect, useState } from 'react';

type Toast = { id: number; text: string; action?: { label: string; run: () => void } };
let listeners: ((t: Toast | null) => void)[] = [];
let seq = 0;

/** Kurze Meldung unten, optional mit "Rückgängig". */
export const showToast = (text: string, action?: Toast['action']) => {
  const t = { id: ++seq, text, action };
  listeners.forEach((l) => l(t));
};

export const Toaster = () => {
  const [t, setT] = useState<Toast | null>(null);
  useEffect(() => {
    const l = (x: Toast | null) => setT(x);
    listeners.push(l);
    return () => { listeners = listeners.filter((y) => y !== l); };
  }, []);
  useEffect(() => {
    if (!t) return;
    const h = setTimeout(() => setT((cur) => (cur?.id === t.id ? null : cur)), 7000);
    return () => clearTimeout(h);
  }, [t]);
  if (!t) return null;
  return (
    <div role="status" className="fixed left-1/2 -translate-x-1/2 bottom-[calc(max(16px,env(safe-area-inset-bottom))+84px)] tab:bottom-6 z-[60] glass-float rounded-full pl-4 pr-1.5 py-1.5 flex items-center gap-3 text-[14px] font-semibold shadow-lg max-w-[92vw]">
      <span className="truncate">{t.text}</span>
      {t.action && (
        <button type="button" onClick={() => { t.action!.run(); setT(null); }} className="min-h-[36px] px-3 rounded-full bg-white/90 text-black font-bold">{t.action.label}</button>
      )}
    </div>
  );
};
