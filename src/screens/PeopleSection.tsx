import { useState } from 'react';
import { useFinance } from '../app/FinanceContext';
import type { PersonKind } from '../hooks/useHousehold';
import { Card, Divider, Row, Segmented, Sheet, FieldLabel } from '../ui/Glass';
import { initials } from '../ui/format';

const KIND_LABEL: Record<PersonKind, string> = { person: 'Person', firma: 'Firma', tier: 'Tier' };

/** Profil → Personen & Bereiche: Zuordnung ohne eigenes Login (Kinder, Partner, Firma, Hund). */
export const PeopleSection = () => {
  const f = useFinance();
  const [sheet, setSheet] = useState<{ id?: string; name: string; kind: PersonKind } | null>(null);
  const count = (id: string) => f.tx.transactions.filter((t) => t.personId === id).length + f.budgets.filter((b) => b.personId === id).length;

  const save = async () => {
    if (!sheet?.name.trim()) return;
    if (sheet.id) await f.people.rename(sheet.id, sheet.name);
    else await f.people.add(sheet.name, sheet.kind, f.family.userFamilyId);
    setSheet(null);
  };

  return (
    <>
      <Card className="overflow-hidden">
        {f.people.people.map((p, i) => (
          <div key={p.id}>
            {i > 0 && <Divider inset={58} />}
            <Row onClick={() => setSheet({ id: p.id, name: p.name, kind: p.kind })} chevron>
              <span className="w-8 h-8 rounded-full bg-white/[.12] flex items-center justify-center text-xs font-bold">{initials(p.name)}</span>
              <div className="flex-1">
                <div className="text-[15px] font-semibold">{p.name}</div>
                <div className="text-[13px] text-ink-muted">{KIND_LABEL[p.kind]} · {count(p.id)} Posten</div>
              </div>
            </Row>
          </div>
        ))}
        {f.people.people.length > 0 && <Divider />}
        <Row onClick={() => setSheet({ name: '', kind: 'person' })} chevron>
          <span className="flex-1 text-[15px] text-link font-semibold">Person oder Bereich hinzufügen</span>
        </Row>
      </Card>
      <div className="text-[13px] text-ink-muted mx-1 leading-relaxed">Für Kinder, Partner, Firma oder Hund, also alle ohne eigenes Login. Oben in Ringe und Planung filterst du danach.</div>

      <Sheet open={!!sheet} onClose={() => setSheet(null)} title={sheet?.id ? 'Bearbeiten' : 'Neu'}
        actions={<button type="button" disabled={!sheet?.name.trim()} onClick={save} className="text-link font-bold text-[16px] min-h-[44px] disabled:opacity-40">Sichern</button>}>
        {sheet && (
          <>
            <label><FieldLabel>Name</FieldLabel>
              <input className="field" autoFocus value={sheet.name} placeholder="z. B. Finn" onChange={(e) => setSheet({ ...sheet, name: e.target.value })} /></label>
            {!sheet.id && (
              <div><FieldLabel>Art</FieldLabel>
                <Segmented label="Art" value={sheet.kind} onChange={(kind) => setSheet({ ...sheet, kind })}
                  options={(['person', 'firma', 'tier'] as PersonKind[]).map((k) => ({ value: k, label: KIND_LABEL[k] }))} /></div>
            )}
            {sheet.id && (
              <button type="button" className="min-h-[44px] text-[#FF6961] font-semibold"
                onClick={async () => { await f.people.remove(sheet.id!); setSheet(null); }}>
                Entfernen (Posten bleiben, nur ohne Zuordnung)
              </button>
            )}
          </>
        )}
      </Sheet>
    </>
  );
};
