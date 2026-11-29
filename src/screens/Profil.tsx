import { useState } from 'react';
import { useAuth } from '../context/AuthContext';
import { useFinance } from '../app/FinanceContext';
import { FarbweltDots } from '../app/Shell';
import { AccountKind, ACCOUNT_LABELS } from '../hooks/useAccounts';
import { Card, Divider, FieldLabel, Row, Sheet } from '../ui/Glass';
import { IconLogout } from '../ui/icons';
import { ConnectClaude } from './ConnectClaude';
import { BankSection } from './BankSection';
import { PeopleSection } from './PeopleSection';
import { ImportSection } from './ImportSection';
import { euro, initials, parseEuro } from '../ui/format';
import { FamilyManagementModal } from '../components/settings/FamilyManagementModal';
import { CreateFamilyModal } from '../components/settings/CreateFamilyModal';

const Section = ({ title, children }: { title: string; children: React.ReactNode }) => (
  <div className="flex flex-col gap-1.5">
    <div className="eyebrow text-ink-muted mx-1 text-xs">{title}</div>
    {children}
  </div>
);

export const Profil = () => {
  const { user, signOut } = useAuth();
  const f = useFinance();
  const name = (user?.user_metadata?.full_name as string) || user?.email?.split('@')[0] || '';
  const [account, setAccount] = useState<AccountKind | null>(null);
  const [value, setValue] = useState('');
  const [familyOpen, setFamilyOpen] = useState(false);
  const members = f.family.familyMemberships.filter((m) => m.family_id === f.family.userFamilyId);

  const openAccount = (kind: AccountKind) => {
    setValue(String(f.accounts.balanceOf(kind) || ''));
    setAccount(kind);
  };
  const saveAccount = async () => {
    const v = parseEuro(value);
    if (account && Number.isFinite(v)) await f.accounts.setBalance(account, v, f.family.userFamilyId);
    setAccount(null);
  };

  return (
    <div className="flex flex-col gap-5 max-w-[640px]">
      <div className="flex items-center gap-4 pt-2">
        <span className="w-[68px] h-[68px] rounded-full bg-white text-black flex items-center justify-center text-[26px] font-extrabold">{initials(name)}</span>
        <div>
          <div className="text-[24px] font-extrabold tracking-[-.02em]">{name}</div>
          <div className="text-sm text-ink-muted">{user?.email}</div>
        </div>
      </div>

      <Section title={f.family.householdFamily ? f.householdName : 'Haushalt'}>
        <Card className="overflow-hidden">
          {members.map((m, i) => (
            <div key={m.id}>
              {i > 0 && <Divider inset={58} />}
              <Row>
                <span className="w-8 h-8 rounded-full bg-white/[.12] flex items-center justify-center text-xs font-bold">{initials(m.profile?.full_name || m.profile?.email || '?')}</span>
                <div className="flex-1">
                  <div className="text-[15px] font-semibold">{m.profile?.full_name || m.profile?.email || 'Mitglied'}{m.user_id === user?.id ? ' · du' : ''}</div>
                  <div className="text-[13px] text-ink-muted">{m.role === 'admin' ? 'Admin' : m.role === 'viewer' ? 'Nur lesen' : 'Mitglied'}</div>
                </div>
              </Row>
            </div>
          ))}
          {members.length > 0 && <Divider />}
          <Row onClick={() => setFamilyOpen(true)} chevron>
            <span className="flex-1 text-[15px] text-link font-semibold">{f.family.householdFamily ? 'Mitglieder verwalten' : 'Haushalt anlegen'}</span>
          </Row>
        </Card>
      </Section>

      <Section title="Personen & Bereiche">
        <PeopleSection />
      </Section>

      <Section title="Konten & Töpfe">
        <Card className="overflow-hidden">
          {(['konto', 'notgroschen', 'steuer'] as AccountKind[]).map((k, i) => (
            <div key={k}>
              {i > 0 && <Divider />}
              <Row onClick={() => openAccount(k)} chevron>
                <span className="flex-1 text-[15px]">{ACCOUNT_LABELS[k]}</span>
                <span className="text-ink-muted num">{f.accounts.accounts.some((a) => a.kind === k) ? euro(f.accounts.balanceOf(k)) : 'eintragen'}</span>
              </Row>
            </div>
          ))}
        </Card>
      </Section>

      <Section title="Bankkonten">
        <BankSection />
      </Section>

      <Section title="Kontoverlauf importieren">
        <ImportSection />
      </Section>

      <Section title="Ziele & Ringe">
        <Card className="overflow-hidden">
          <Row onClick={() => { window.location.hash = '/ziele'; }} chevron><span className="flex-1 text-[15px]">Ziele & Sparziele</span></Row>
          <Divider />
          <Row onClick={() => { window.location.hash = '/ringe'; }} chevron><span className="flex-1 text-[15px]">Ringe & Budgets</span></Row>
        </Card>
      </Section>

      <Section title="Mit Claude verbinden">
        <ConnectClaude />
        <div className="text-[13px] text-ink-muted mx-1 leading-relaxed">Eure Zahlen bleiben in eurer eigenen Datenbank. Claude sieht nur, was du auch in der App siehst.</div>
      </Section>

      <Section title="Allgemein">
        <Card className="p-4 flex items-center justify-between gap-3">
          <span className="text-[15px]">Farbwelt</span>
          <FarbweltDots />
        </Card>
        <Card className="overflow-hidden">
          <Row onClick={() => signOut()}>
            <IconLogout size={18} className="text-[#FF6961]" />
            <span className="flex-1 text-[15px] text-[#FF6961] font-semibold">Abmelden</span>
          </Row>
        </Card>
      </Section>

      <Sheet open={!!account} onClose={() => setAccount(null)} title={account ? ACCOUNT_LABELS[account] : ''}
        actions={<button type="button" onClick={saveAccount} className="text-link font-bold text-[16px] min-h-[44px]">Sichern</button>}>
        <label><FieldLabel>Aktueller Stand</FieldLabel>
          <input className="field num" inputMode="decimal" autoFocus value={value} placeholder="z. B. 2.400" onChange={(e) => setValue(e.target.value)} /></label>
      </Sheet>
      {f.family.householdFamily
        ? <FamilyManagementModal isOpen={familyOpen} onClose={() => setFamilyOpen(false)} />
        : <CreateFamilyModal isOpen={familyOpen} onClose={() => setFamilyOpen(false)} />}
    </div>
  );
};
