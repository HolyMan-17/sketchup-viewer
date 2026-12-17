import { lazy, Suspense } from 'react';
import type { RouteObject } from 'react-router-dom';
import { Spinner } from './components/ui';
import { HomePage } from './pages/HomePage';
import { NotFoundPage } from './pages/NotFoundPage';
import { PublicViewerPage } from './pages/PublicViewerPage';

const AdminRoot = lazy(() => import('./admin/AdminRoot'));

function AdminSuspense({ mode }: { mode: 'sign-in' | 'admin' }) {
  return (
    <Suspense
      fallback={
        <div className="min-h-[100dvh] bg-blueprint flex items-center justify-center">
          <Spinner label="Cargando espacio del taller" tone="light" />
        </div>
      }
    >
      <AdminRoot mode={mode} />
    </Suspense>
  );
}

export const routes: RouteObject[] = [
  { path: '/', element: <HomePage /> },
  { path: '/v/:token', element: <PublicViewerPage /> },
  { path: '/sign-in/*', element: <AdminSuspense mode="sign-in" /> },
  { path: '/admin/*', element: <AdminSuspense mode="admin" /> },
  { path: '*', element: <NotFoundPage /> },
];
