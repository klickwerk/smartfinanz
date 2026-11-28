import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import App from './App.tsx';
import { AuthProvider } from './context/AuthContext.tsx';
import { PermissionsProvider } from './context/PermissionsContext.tsx';
import { FamilyProvider } from './context/FamilyContext.tsx';
import '@fontsource-variable/inter';
import './index.css';
import { PublicLegalEntry } from './legal/PublicLegalPage';

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <PublicLegalEntry pathname={window.location.pathname}>
      <AuthProvider>
        <FamilyProvider>
          <PermissionsProvider>
            <App />
          </PermissionsProvider>
        </FamilyProvider>
      </AuthProvider>
    </PublicLegalEntry>
  </StrictMode>
);
