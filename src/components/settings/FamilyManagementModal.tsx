import { useState } from 'react';
import { usePermissions } from '../../context/PermissionsContext';
import { Card, FieldLabel, PrimaryButton, Segmented, Sheet } from '../../ui/Glass';
import { initials } from '../../ui/format';
import type { UserRole } from '../../types';

const ROLE: Record<UserRole, string> = { admin: 'Admin', member: 'Mitglied', viewer: 'Nur lesen' };
const ROLE_HINT: Record<UserRole, string> = {
  admin: 'Darf alles, auch Mitglieder verwalten.',
  member: 'Verwaltet eigene Einträge und sieht den Haushalt.',
  viewer: 'Sieht den Haushalt, ändert nichts.',
};

/** Profil → Haushalt: Mitglieder einladen, Rollen ändern, entfernen. Im selben Glas-Look wie der Rest. */
export const FamilyManagementModal = ({ isOpen, onClose }: { isOpen: boolean; onClose: () => void }) => {
  const { currentUser, isAdmin, familyMembersData, updateMemberRole, removeFamilyMember, userFamilyId, inviteFamilyMemberByEmail } = usePermissions();
  const [invite, setInvite] = useState(false);
  const [email, setEmail] = useState('');
  const [name, setName] = useState('');
  const [role, setRole] = useState<UserRole>('member');
  const [busy, setBusy] = useState(false);
  const [status, setStatus] = useState<{ ok: boolean; text: string } | null>(null);
  const [remove, setRemove] = useState<{ id: string; name: string } | null>(null);
  const members = familyMembersData.filter((m) => m.id !== 'overall' && m.id !== 'house');

  const sendInvite = async () => {
    if (!email.trim()) return;
    setBusy(true);
    setStatus(null);
    try {
      const r = await inviteFamilyMemberByEmail(email.trim(), role, name.trim());
      setStatus(r.success ? { ok: true, text: 'Einladung ist verschickt.' } : { ok: false, text: r.error || 'Die Einladung hat nicht geklappt.' });
      if (r.success) { setEmail(''); setName(''); setRole('member'); setInvite(false); }
    } catch {
      setStatus({ ok: false, text: 'Die Einladung hat nicht geklappt. Bitte später noch einmal versuchen.' });
    } finally {
      setBusy(false);
    }
  };

  return (
    <>
      <Sheet open={isOpen && !remove} onClose={onClose} title="Haushalt">
        <Card className="overflow-hidden">
          {members.map((m, i) => (
            <div key={m.id} className={`flex items-center gap-3 px-4 py-3 ${i > 0 ? 'border-t border-white/[.08]' : ''}`}>
              <span className="w-9 h-9 rounded-full bg-white/[.12] flex items-center justify-center text-[13px] font-bold">{initials(m.name)}</span>
              <div className="flex-1 min-w-0">
                <div className="text-[15px] font-semibold truncate">{m.name}{m.id === currentUser.id ? ' · du' : ''}</div>
                <div className="text-[13px] text-ink-muted">{ROLE[m.userRole]}</div>
              </div>
              {isAdmin && m.id !== currentUser.id && (
                <div className="flex items-center gap-2">
                  <select className="bg-transparent text-[14px] text-link font-semibold min-h-[40px]" value={m.userRole} aria-label={`Rolle von ${m.name}`}
                    onChange={(e) => updateMemberRole(m.id, e.target.value as UserRole)}>
                    {(Object.keys(ROLE) as UserRole[]).map((r) => <option key={r} value={r}>{ROLE[r]}</option>)}
                  </select>
                  <button type="button" onClick={() => setRemove({ id: m.id, name: m.name })} className="text-[14px] text-[#FF6961] font-semibold min-h-[40px] px-1">Entfernen</button>
                </div>
              )}
            </div>
          ))}
        </Card>

        {status && <div className={`text-[14px] mx-1 ${status.ok ? 'text-plus' : 'text-firma-light'}`}>{status.text}</div>}

        {isAdmin && !invite && <PrimaryButton type="button" onClick={() => { setInvite(true); setStatus(null); }}>Mitglied einladen</PrimaryButton>}
        {isAdmin && invite && (
          <Card className="p-4 flex flex-col gap-3">
            <label><FieldLabel>E-Mail</FieldLabel>
              <input className="field" type="email" autoFocus value={email} placeholder="name@beispiel.at" onChange={(e) => setEmail(e.target.value)} /></label>
            <label><FieldLabel>Name (optional)</FieldLabel>
              <input className="field" value={name} placeholder="z. B. Alex" onChange={(e) => setName(e.target.value)} /></label>
            <div><FieldLabel>Rolle</FieldLabel>
              <Segmented label="Rolle" value={role} onChange={setRole} options={(Object.keys(ROLE) as UserRole[]).map((r) => ({ value: r, label: ROLE[r] }))} />
              <div className="text-[13px] text-ink-muted mt-1.5 mx-1">{ROLE_HINT[role]}</div></div>
            <div className="flex gap-2">
              <button type="button" onClick={() => setInvite(false)} className="glass rounded-2xl min-h-[48px] px-4 font-semibold flex-1">Abbrechen</button>
              <PrimaryButton type="button" disabled={busy || !email.trim()} onClick={sendInvite} className="flex-1">{busy ? 'Wird gesendet …' : 'Einladen'}</PrimaryButton>
            </div>
          </Card>
        )}
        {!isAdmin && <div className="text-[13px] text-ink-muted mx-1">Mitglieder einladen und Rollen ändern können Admins des Haushalts.</div>}
      </Sheet>

      <Sheet open={!!remove} onClose={() => setRemove(null)} title="Mitglied entfernen?">
        <div className="text-[15px] text-ink-soft leading-relaxed">{remove?.name} sieht danach die gemeinsamen Daten des Haushalts nicht mehr. Eigene Einträge bleiben erhalten.</div>
        <PrimaryButton type="button" className="bg-[#FF6961] text-white" onClick={async () => {
          if (remove && userFamilyId) await removeFamilyMember(remove.id, userFamilyId);
          setRemove(null);
        }}>Entfernen</PrimaryButton>
      </Sheet>
    </>
  );
};
