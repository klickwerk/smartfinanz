import { useState } from 'react';
import { useAuth } from '../context/AuthContext';
import { useFinance } from '../app/FinanceContext';
import { Aspsp, callBank } from '../hooks/useBank';
import { Card, Divider, Pill, PrimaryButton, Row, Sheet, Toggle } from '../ui/Glass';
import { euro } from '../ui/format';

const PREFERRED = ['N26', 'Revolut', 'Vivid'];
const dateLabel = (iso: string | null) => (iso ? new Date(iso).toLocaleDateString('de-AT', { day: 'numeric', month: 'short', year: 'numeric' }) : '–');
const timeLabel = (iso: string | null) =>
  iso ? new Date(iso).toLocaleString('de-AT', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }) : 'noch nie';

/** Profil → Bankkonten: Bank verbinden (nur lesen), Status, aktualisieren, trennen. */
export const BankSection = () => {
  const { user } = useAuth();
  const { bank } = useFinance();
  const [picker, setPicker] = useState(false);
  const [banks, setBanks] = useState<Aspsp[] | null>(null);
  const [query, setQuery] = useState('');
  const [busy, setBusy] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [confirm, setConfirm] = useState<string | null>(null);

  const openPicker = async () => {
    setPicker(true);
    setMessage(null);
    if (banks) return;
    try {
      const res = await callBank<{ aspsps: Aspsp[] }>({ action: 'aspsps' });
      setBanks(res.aspsps);
    } catch (e) {
      setMessage((e as Error).message === 'not_configured' ? 'Die Bankanbindung ist noch nicht eingerichtet.' : (e as Error).message);
      setBanks([]);
    }
  };

  const start = async (a: Aspsp) => {
    setBusy(a.name);
    try {
      await bank.connect(a);
    } catch (e) {
      setMessage((e as Error).message);
      setBusy(null);
    }
  };

  const q = query.trim().toLowerCase();
  const list = (banks || [])
    .filter((b) => !q || b.name.toLowerCase().includes(q))
    .sort((a, b) => {
      const pa = PREFERRED.findIndex((p) => a.name.startsWith(p));
      const pb = PREFERRED.findIndex((p) => b.name.startsWith(p));
      return (pa === -1 ? 99 : pa) - (pb === -1 ? 99 : pb) || a.name.localeCompare(b.name);
    });

  return (
    <>
      <Card className="overflow-hidden">
        {bank.connections.map((c, i) => {
          const accs = bank.accounts.filter((a) => a.connectionId === c.id);
          const mine = c.createdBy === user?.id;
          return (
            <div key={c.id}>
              {i > 0 && <Divider />}
              <div className="px-4 pt-3 pb-1 flex items-center gap-2">
                <span className="text-[15px] font-bold flex-1">{c.aspspName}</span>
                {c.status === 'active' && <Pill tone="plus">verbunden</Pill>}
                {c.status === 'expired' && <Pill>Freigabe abgelaufen</Pill>}
                {c.status === 'error' && <Pill>Fehler</Pill>}
              </div>
              <div className="px-4 text-[13px] text-ink-muted">
                Zuletzt abgerufen {timeLabel(c.lastSyncedAt)} · Freigabe bis {dateLabel(c.validUntil)}
                {c.status === 'error' && c.lastError ? <div className="text-firma-light mt-0.5">{c.lastError}</div> : null}
              </div>
              {accs.map((a) => (
                <div key={a.id} className="flex items-center gap-3 px-4 py-2">
                  <div className="flex-1 min-w-0">
                    <div className="text-[15px] truncate">{a.name || 'Konto'}{a.ibanLast4 ? <span className="text-ink-muted"> ·· {a.ibanLast4}</span> : null}</div>
                    <div className="text-[13px] text-ink-muted num">{a.balance === null ? 'kein Saldo' : `${euro(a.balance)}${a.currency !== 'EUR' ? ` ${a.currency}` : ''}`}</div>
                  </div>
                  {mine && a.currency === 'EUR' && (
                    <Toggle label={`${a.name || 'Konto'} im Kontostand mitzählen`} checked={a.includeInKonto} onChange={(v) => bank.setIncluded(a.id, v)} />
                  )}
                </div>
              ))}
              {mine && (
                <div className="flex gap-4 px-4 pb-3 pt-1 text-[14px] font-semibold">
                  {c.status === 'expired'
                    ? <button type="button" className="text-link min-h-[44px]" onClick={openPicker}>Neu freigeben</button>
                    : null}
                  <button type="button" className="text-[#FF6961] min-h-[44px]" onClick={() => setConfirm(c.id)}>Trennen</button>
                </div>
              )}
            </div>
          );
        })}
        {bank.connections.length > 0 && <Divider />}
        {bank.connections.some((c) => c.createdBy === user?.id) && (
          <>
            <Row onClick={bank.syncing ? undefined : bank.sync}>
              <span className="flex-1 text-[15px] text-link font-semibold">{bank.syncing ? 'Wird abgerufen …' : 'Jetzt aktualisieren'}</span>
            </Row>
            <Divider />
          </>
        )}
        <Row onClick={openPicker} chevron>
          <span className="flex-1 text-[15px] text-link font-semibold">Bank verbinden</span>
        </Row>
      </Card>
      {bank.error && <div className="text-[13px] text-firma-light mx-1">{bank.error}</div>}
      <div className="text-[13px] text-ink-muted mx-1 leading-relaxed">
        Nur lesen: Du meldest dich direkt bei deiner Bank an. Die App sieht Kontostand und Umsätze, kann aber nichts überweisen. Abgerufen wird beim Öffnen der App (höchstens alle 6 Stunden) und wenn du auf „Jetzt aktualisieren“ tippst.
      </div>

      <Sheet open={picker} onClose={() => setPicker(false)} title="Bank wählen">
        <input className="field" placeholder="Bank suchen" value={query} onChange={(e) => setQuery(e.target.value)} />
        {message && <div className="text-sm text-firma-light mx-1">{message}</div>}
        {banks === null && <div className="text-sm text-ink-muted mx-1">Banken werden geladen …</div>}
        <div className="flex flex-col gap-1.5 max-h-[50vh] overflow-y-auto">
          {list.map((b) => (
            <button key={`${b.name}-${b.country}`} type="button" disabled={!!busy} onClick={() => start(b)}
              className="glass-inset flex items-center gap-3 px-3.5 py-2.5 rounded-2xl text-left min-h-[48px] disabled:opacity-50">
              {b.logo ? <img src={b.logo} alt="" className="w-7 h-7 rounded-md bg-white object-contain" /> : <span className="w-7 h-7" />}
              <span className="flex-1 text-[15px] font-semibold">{b.name}</span>
              {busy === b.name && <span className="text-xs text-ink-muted">öffne Bank …</span>}
            </button>
          ))}
          {banks && banks.length > 0 && list.length === 0 && <div className="text-sm text-ink-muted mx-1">Keine Bank gefunden.</div>}
        </div>
      </Sheet>

      <Sheet open={!!confirm} onClose={() => setConfirm(null)} title="Bank trennen?">
        <div className="text-[15px] text-ink-soft leading-relaxed">
          Die Freigabe wird beendet. Die abgerufenen Konten und Bankumsätze werden aus der App gelöscht. Posten, die du schon übernommen hast, bleiben erhalten.
        </div>
        <PrimaryButton type="button" className="min-h-[48px] bg-[#FF6961]" onClick={async () => {
          const id = confirm!;
          setConfirm(null);
          await bank.disconnect(id);
        }}>Trennen</PrimaryButton>
      </Sheet>
    </>
  );
};
