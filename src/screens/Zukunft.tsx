import { useState } from 'react';
import { useFinance } from '../app/FinanceContext';
import { ScreenTitle, Segmented } from '../ui/Glass';
import { Ziele } from './Ziele';
import { Jahre } from './Jahre';
import { Ruecklagen } from './Ruecklagen';
import { Szenario } from './Szenario';

/** Zukunft: Wohin geht's? Polster und Ziele, Zweck-Rücklagen, Was-wäre-wenn und die Jahre als Rückblick. */
export const Zukunft = ({ goProfil }: { goProfil: () => void }) => {
  const f = useFinance();
  const [view, setView] = useState<'ziele' | 'ruecklagen' | 'szenario' | 'jahre'>('ziele');
  return (
    <div className="flex flex-col gap-3">
      <ScreenTitle eyebrow={`${f.householdName} · Wohin geht's?`} title="Zukunft" />
      <div className="max-w-[560px]">
        <Segmented label="Ansicht" value={view} onChange={setView}
          options={[{ value: 'ziele', label: 'Ziele' }, { value: 'ruecklagen', label: 'Rücklagen' }, { value: 'szenario', label: 'Was wäre wenn' }, { value: 'jahre', label: 'Jahre' }]} />
      </div>
      {view === 'ziele' && <Ziele embedded />}
      {view === 'ruecklagen' && <Ruecklagen />}
      {view === 'szenario' && <Szenario />}
      {view === 'jahre' && <Jahre goProfil={goProfil} embedded />}
    </div>
  );
};
