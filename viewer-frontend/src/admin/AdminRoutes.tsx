import { Navigate, Route, Routes } from 'react-router-dom';
import { AdminLayout } from './AdminLayout';
import { ClientsPage } from './ClientsPage';
import { QuotesPage } from './QuotesPage';

export function AdminRoutes() {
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
