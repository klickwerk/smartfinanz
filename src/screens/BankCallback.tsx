import { useEffect, useRef, useState } from 'react';
import { callBank } from '../hooks/useBank';
import { Card, PrimaryButton } from '../ui/Glass';

/** Rückkehr von der Bank: Freigabe abschließen, erste Daten holen, dann zurück zu Heute. */
export const BankCallback = () => {
  const [state, setState] = useState<{ phase: 'working' | 'done' | 'error'; text: string }>({ phase: 'working', text: 'Deine Bank ist gleich verbunden …' });
  const started = useRef(false);

  useEffect(() => {
    if (started.current) return;
    started.current = true;
    const p = new URLSearchParams(window.location.search);
    callBank<{ accounts: number; imported: number; matched: number }>({
      action: 'callback', code: p.get('code'), state: p.get('state'), error: p.get('error'), error_description: p.get('error_description'),
    })
      .then((r) => {
        setState({ phase: 'done', text: `${r.accounts} ${r.accounts === 1 ? 'Konto' : 'Konten'} verbunden, ${r.imported} Umsätze geholt, ${r.matched} geplante Posten automatisch abgehakt.` });
        setTimeout(() => window.location.replace('/#/heute'), 2500);
      })
      .catch((e) => setState({ phase: 'error', text: (e as Error).message }));
  }, []);

  return (
    <div className="min-h-screen flex items-center justify-center p-4">
      <Card className="max-w-[420px] w-full p-6 flex flex-col gap-4 text-center">
        <div className="text-[22px] font-extrabold">{state.phase === 'error' ? 'Das hat nicht geklappt' : state.phase === 'done' ? 'Verbunden' : 'Einen Moment'}</div>
        <div className="text-[15px] text-ink-soft leading-relaxed">{state.text}</div>
        {state.phase !== 'working' && (
          <PrimaryButton type="button" onClick={() => window.location.replace(state.phase === 'error' ? '/#/profil' : '/#/heute')}>
            {state.phase === 'error' ? 'Zurück zum Profil' : 'Weiter'}
          </PrimaryButton>
        )}
      </Card>
    </div>
  );
};
