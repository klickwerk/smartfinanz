import { useState } from 'react';
import { useFinance } from '../app/FinanceContext';
import { bankCutoff, guessAccount, importStatement, type ImportResult } from '../app/historyImport';
import { Card, PrimaryButton } from '../ui/Glass';

const ACCOUNTS = ['N26', 'Revolut Privat', 'Revolut Business', 'Revolut Gemeinschaftskonto', 'Anderes Konto'];
type Pick = { file: File; account: string; result?: ImportResult; error?: string };

/** Profil → Kontoverlauf importieren: CSV-Exporte für die Jahresübersicht. */
export const ImportSection = () => {
  const f = useFinance();
  const [picks, setPicks] = useState<Pick[]>([]);
  const [busy, setBusy] = useState(false);
  const [cutoff, setCutoff] = useState<string | null>(null);

  const choose = (files: FileList | null) => {
    setPicks([...(files || [])].map((file) => ({ file, account: guessAccount(file.name) })));
    bankCutoff().then(setCutoff);
  };
  const run = async () => {
    setBusy(true);
    const c = await bankCutoff();
    setCutoff(c);
    const out: Pick[] = [];
    for (const p of picks) {
      try {
        const result = await importStatement(await p.file.text(), p.account, f.family.userFamilyId, c);
        out.push({ ...p, result });
      } catch (e) {
        out.push({ ...p, error: (e as Error).message });
      }
    }
    setPicks(out);
    setBusy(false);
  };

  return (
    <Card className="p-4 flex flex-col gap-3">
      <div className="text-[14px] text-ink-soft leading-relaxed">
        CSV-Exporte aus MoneyMoney, N26 oder Revolut. Daraus entsteht die Seite „Jahre“. Was die Bankanbindung schon liefert{cutoff ? ` (ab ${cutoff.split('-').reverse().join('.')})` : ''}, wird übersprungen, und doppelt hochgeladene Buchungen werden erkannt.
      </div>
      <input type="file" accept=".csv,text/csv" multiple aria-label="CSV-Dateien auswählen" onChange={(e) => choose(e.target.files)}
        className="text-[14px] file:mr-3 file:rounded-xl file:border-0 file:bg-white/[.14] file:px-3 file:py-2 file:text-ink file:font-semibold" />
      {picks.map((p, i) => (
        <div key={p.file.name + i} className="glass-inset rounded-2xl px-3 py-2.5 flex flex-col gap-1.5">
          <div className="flex items-center gap-2">
            <span className="flex-1 text-[14px] font-semibold truncate">{p.file.name}</span>
            <select className="bg-transparent text-[14px] text-firma-light font-semibold" value={p.account} aria-label={`Konto für ${p.file.name}`}
              onChange={(e) => setPicks(picks.map((x, j) => (j === i ? { ...x, account: e.target.value } : x)))}>
              <option value="">Konto wählen</option>
              {ACCOUNTS.map((a) => <option key={a} value={a}>{a}</option>)}
            </select>
          </div>
          {p.result && <div className="text-[13px] text-plus">{p.result.added} neu · {p.result.duplicates} schon vorhanden · {p.result.skippedAfterCutoff} ab Bankanbindung übersprungen</div>}
          {p.error && <div className="text-[13px] text-firma-light">{p.error}</div>}
        </div>
      ))}
      {picks.length > 0 && (
        <PrimaryButton type="button" disabled={busy} className="min-h-[46px] text-[15px]" onClick={run}>
          {busy ? 'Wird importiert …' : `${picks.length} ${picks.length === 1 ? 'Datei' : 'Dateien'} importieren`}
        </PrimaryButton>
      )}
    </Card>
  );
};
