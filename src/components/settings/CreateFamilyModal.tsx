import { useState } from 'react';
import { usePermissions } from '../../context/PermissionsContext';
import { FieldLabel, PrimaryButton, Sheet } from '../../ui/Glass';

/** Profil → Haushalt anlegen. Wer anlegt, ist Admin und kann danach Mitglieder einladen. */
export const CreateFamilyModal = ({ isOpen, onClose }: { isOpen: boolean; onClose: () => void }) => {
  const { createFamily } = usePermissions();
  const [name, setName] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const create = async () => {
    if (!name.trim()) { setError('Bitte gib dem Haushalt einen Namen.'); return; }
    setBusy(true);
    setError(null);
    try {
      const r = await createFamily(name.trim());
      if (r.success) { setName(''); onClose(); } else setError(r.error || 'Das Anlegen hat nicht geklappt.');
    } catch {
      setError('Das Anlegen hat nicht geklappt. Bitte später noch einmal versuchen.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <Sheet open={isOpen} onClose={onClose} title="Haushalt anlegen">
      <label><FieldLabel>Name des Haushalts</FieldLabel>
        <input className="field" autoFocus value={name} placeholder="z. B. Woodrydas" onChange={(e) => setName(e.target.value)} /></label>
      <div className="text-[13px] text-ink-muted mx-1">Du bist danach Admin und kannst Mitglieder einladen. Gemeinsame Einträge sehen alle im Haushalt.</div>
      {error && <div className="text-[14px] text-firma-light mx-1">{error}</div>}
      <PrimaryButton type="button" disabled={busy} onClick={create}>{busy ? 'Wird angelegt …' : 'Anlegen'}</PrimaryButton>
    </Sheet>
  );
};
