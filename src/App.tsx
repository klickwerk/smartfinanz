import { ErrorBoundary } from './app/ErrorBoundary';
import { useState } from 'react';
import { AuthForm } from './components/auth/AuthForm';
import { LoadingScreen } from './components/auth/LoadingScreen';
import { useAuth } from './context/AuthContext';
import { FinanceProvider } from './app/FinanceContext';
import { Shell, useRoute } from './app/Shell';
import { FarbweltProvider } from './ui/Farbwelt';
import { Heute } from './screens/Heute';
import { Forecast } from './screens/Forecast';
import { Planung } from './screens/Planung';
import { Firma } from './screens/Firma';
import { Zukunft } from './screens/Zukunft';
import { Profil } from './screens/Profil';
import { Pruefen } from './screens/Pruefen';
import { Erfassen } from './screens/Erfassen';
import { Toaster } from './ui/toast';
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
        <ErrorBoundary resetKey={route}>
        {route === 'heute' && <Heute onEdit={openEdit} go={go} />}
        {route === 'forecast' && <Forecast onEdit={openEdit} />}
        {route === 'planung' && <Planung />}
        {route === 'klickwerk' && <Firma />}
        {route === 'zukunft' && <Zukunft goProfil={() => go('profil')} />}
        {route === 'pruefen' && <Pruefen />}
        {route === 'profil' && <Profil />}
        </ErrorBoundary>
      </Shell>
      <Toaster />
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
