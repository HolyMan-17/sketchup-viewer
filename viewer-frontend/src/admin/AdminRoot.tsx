import { lazy, Suspense } from 'react';
import { Panel, Spinner } from '../components/ui';
import { CLERK_PUBLISHABLE_KEY, IS_PROTOTYPE_MODE } from '../lib/config';
import { AdminRoutes } from './AdminRoutes';
import { SignInPage } from './SignInPage';

const LazyClerkBoundary = lazy(() => import('./ClerkBoundary'));

export interface AdminRootProps {
  mode: 'sign-in' | 'admin';
}

export default function AdminRoot({ mode }: AdminRootProps) {
  if (!IS_PROTOTYPE_MODE) {
    if (!CLERK_PUBLISHABLE_KEY) {
      return (
        <div className="min-h-[100dvh] bg-blueprint flex items-center justify-center p-6">
          <Panel tone="dark" className="max-w-md p-6 text-center">
            <h1 className="font-display text-2xl text-fog-100">
              Autenticación no configurada
            </h1>
            <p className="mt-2 text-sm text-steel-400">
              El portal administrativo en modo HTTP requiere configurar{' '}
              <code className="font-mono text-xs text-fog-200">VITE_CLERK_PUBLISHABLE_KEY</code>.
            </p>
          </Panel>
        </div>
      );
    }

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

  return <AdminRoutes />;
}
