import { lazy, Suspense } from 'react';
import { Navigate, Route, Routes } from 'react-router-dom';
import { Spinner } from '../components/ui';
import { CLERK_PUBLISHABLE_KEY, IS_PROTOTYPE_MODE } from '../lib/config';
import { AdminLayout } from './AdminLayout';
import { ClientsPage } from './ClientsPage';
import { QuotesPage } from './QuotesPage';
import { SignInPage } from './SignInPage';

const LazyClerkBoundary = lazy(() => import('./ClerkBoundary'));

export interface AdminRootProps {
  mode: 'sign-in' | 'admin';
}

export default function AdminRoot({ mode }: AdminRootProps) {
  if (!IS_PROTOTYPE_MODE && CLERK_PUBLISHABLE_KEY) {
    return (
      <Suspense
        fallback={
          <div className="min-h-[100dvh] bg-blueprint flex items-center justify-center">
            <Spinner label="Cargando autenticación del taller" tone="dark" />
          </div>
        }
      >
        <LazyClerkBoundary publishableKey={CLERK_PUBLISHABLE_KEY} mode={mode} />
      </Suspense>
    );
  }

  if (mode === 'sign-in') {
    return <SignInPage />;
  }

  return (
    <Routes>
      <Route element={<AdminLayout />}>
        <Route index element={<Navigate to="quotes" replace />} />
        <Route path="quotes" element={<QuotesPage />} />
        <Route path="clients" element={<ClientsPage />} />
        <Route path="*" element={<Navigate to="quotes" replace />} />
      </Route>
    </Routes>
  );
}
