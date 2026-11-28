import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import App from './App.tsx';
import { AuthProvider } from './context/AuthContext.tsx';
import { PermissionsProvider } from './context/PermissionsContext.tsx';
import { FamilyProvider } from './context/FamilyContext.tsx';
import './index.css';

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <AuthProvider>
      <FamilyProvider>
        <PermissionsProvider>
          <App />
        </PermissionsProvider>
      </FamilyProvider>
    </AuthProvider>
  </StrictMode>
);
