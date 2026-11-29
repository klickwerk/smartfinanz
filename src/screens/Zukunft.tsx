import { useState } from 'react';
import { useFinance } from '../app/FinanceContext';
import { ScreenTitle, Segmented } from '../ui/Glass';
import { Ziele } from './Ziele';
import { Jahre } from './Jahre';

/** Zukunft: Wohin geht's? Polster und Ziele, dazu die Jahre als Rückblick. */
export const Zukunft = ({ goProfil }: { goProfil: () => void }) => {
  const f = useFinance();
  const [view, setView] = useState<'ziele' | 'jahre'>('ziele');
  return (
    <div className="flex flex-col gap-3">
      <ScreenTitle eyebrow={`${f.householdName} · Wohin geht's?`} title="Zukunft" />
      <div className="max-w-[360px]">
        <Segmented label="Ansicht" value={view} onChange={setView}
          options={[{ value: 'ziele', label: 'Polster & Ziele' }, { value: 'jahre', label: 'Jahre' }]} />
      </div>
      {view === 'ziele' ? <Ziele embedded /> : <Jahre goProfil={goProfil} embedded />}
    </div>
  );
};
