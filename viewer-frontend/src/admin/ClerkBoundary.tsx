import { ClerkProvider, SignIn, useAuth } from '@clerk/react';
import { useMemo, type ReactNode } from 'react';
import { Navigate, Route, Routes } from 'react-router-dom';
import { Spinner } from '../components/ui';
import { ApiProvider } from '../lib/api';
import { createHttpApiClient } from '../lib/apiClient';
import { AdminLayout } from './AdminLayout';
import { ClientsPage } from './ClientsPage';
import { QuotesPage } from './QuotesPage';

export interface ClerkBoundaryProps {
  publishableKey: string;
  mode: 'sign-in' | 'admin';
}

function ClerkApiBridge({ children }: { children: ReactNode }) {
  const { getToken } = useAuth();
  const baseUrl = import.meta.env.VITE_API_BASE_URL ?? 'http://127.0.0.1:4100';
  const client = useMemo(
    () => createHttpApiClient(baseUrl, () => getToken()),
    [baseUrl, getToken],
  );
  return <ApiProvider client={client}>{children}</ApiProvider>;
}

function ProtectedAdminRoute({ children }: { children: ReactNode }) {
  const { isLoaded, isSignedIn } = useAuth();

  if (!isLoaded) {
    return (
      <div className="min-h-[100dvh] bg-blueprint flex items-center justify-center">
        <Spinner label="Verificando sesión del taller" tone="dark" />
      </div>
    );
  }

  if (!isSignedIn) {
    return <Navigate to="/sign-in" replace />;
  }

  return <>{children}</>;
}

export default function ClerkBoundary({ publishableKey, mode }: ClerkBoundaryProps) {
  return (
    <ClerkProvider publishableKey={publishableKey}>
      <ClerkApiBridge>
        {mode === 'sign-in' ? (
          <div className="min-h-[100dvh] bg-blueprint flex items-center justify-center p-6">
            <SignIn routing="path" path="/sign-in" />
          </div>
        ) : (
          <ProtectedAdminRoute>
            <Routes>
              <Route element={<AdminLayout />}>
                <Route index element={<Navigate to="quotes" replace />} />
                <Route path="quotes" element={<QuotesPage />} />
                <Route path="clients" element={<ClientsPage />} />
              </Route>
            </Routes>
          </ProtectedAdminRoute>
        )}
      </ClerkApiBridge>
    </ClerkProvider>
  );
}
