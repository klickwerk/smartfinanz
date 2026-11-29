import { useState } from 'react';
import { AuthForm } from './components/auth/AuthForm';
import { LoadingScreen } from './components/auth/LoadingScreen';
import { useAuth } from './context/AuthContext';
import { FinanceProvider } from './app/FinanceContext';
import { Shell, useRoute } from './app/Shell';
import { FarbweltProvider } from './ui/Farbwelt';
import { Heute } from './screens/Heute';
import { Ringe } from './screens/Ringe';
import { Planung } from './screens/Planung';
import { Ziele } from './screens/Ziele';
import { Profil } from './screens/Profil';
import { Toepfe } from './screens/Toepfe';
import { Firma } from './screens/Firma';
import { Jahre } from './screens/Jahre';
import { Erfassen } from './screens/Erfassen';
import { Consent } from './screens/Consent';
import { BankCallback } from './screens/BankCallback';
import type { Transaction } from './types';

const SignedInApp = () => {
  const [route, go] = useRoute('heute');
  const [sheet, setSheet] = useState<{ open: boolean; editing: Transaction | null }>({ open: false, editing: null });
  const openNew = () => setSheet({ open: true, editing: null });
  const openEdit = (t: Transaction) => setSheet({ open: true, editing: t });

  return (
    <FinanceProvider>
      <Shell route={route} go={go} onNew={openNew}>
        {route === 'heute' && <Heute onEdit={openEdit} goRinge={() => go('ringe')} goProfil={() => go('profil')} />}
        {route === 'toepfe' && <Toepfe onEdit={openEdit} />}
        {route === 'firma' && <Firma />}
        {route === 'jahre' && <Jahre goProfil={() => go('profil')} />}
        {route === 'ringe' && <Ringe />}
        {route === 'planung' && <Planung onEdit={openEdit} />}
        {route === 'ziele' && <Ziele />}
        {route === 'profil' && <Profil />}
      </Shell>
      <Erfassen open={sheet.open} editing={sheet.editing} onClose={() => setSheet({ open: false, editing: null })} />
    </FinanceProvider>
  );
};

function App() {
  const { user, loading } = useAuth();
  if (loading) return <LoadingScreen />;
  // OAuth-Zustimmung für verbundene KI-Apps (MCP): erst anmelden, dann zustimmen – die URL bleibt erhalten.
  if (window.location.pathname.startsWith('/oauth/consent')) {
    return <FarbweltProvider>{user ? <Consent /> : <AuthForm />}</FarbweltProvider>;
  }
  // Rückkehr von der Bank (Enable Banking leitet mit ?code&state hierher)
  if (window.location.pathname.startsWith('/bank/callback')) {
    return <FarbweltProvider>{user ? <BankCallback /> : <AuthForm />}</FarbweltProvider>;
  }
  return <FarbweltProvider>{user ? <SignedInApp /> : <AuthForm />}</FarbweltProvider>;
}

export default App;
