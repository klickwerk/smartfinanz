import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import App from './App.tsx';
import { AuthProvider } from './context/AuthContext.tsx';
import { CurrencyProvider } from './context/CurrencyContext.tsx';
import { LanguageProvider } from './context/LanguageContext.tsx';
import { ThemeProvider } from './context/ThemeContext.tsx';
import { DefaultViewProvider } from './context/DefaultViewContext.tsx';
import { PermissionsProvider } from './context/PermissionsContext.tsx';
import { FamilyProvider } from './context/FamilyContext.tsx';
import './index.css';

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <DefaultViewProvider>
      <LanguageProvider>
        <CurrencyProvider>
          <ThemeProvider>
            <AuthProvider>
              <FamilyProvider>
                <PermissionsProvider>
                  <App />
                </PermissionsProvider>
              </FamilyProvider>
            </AuthProvider>
          </ThemeProvider>
        </CurrencyProvider>
      </LanguageProvider>
    </DefaultViewProvider>
  </StrictMode>
);