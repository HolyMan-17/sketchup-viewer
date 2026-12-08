import { expect, test } from '@playwright/test';

test.describe('admin portal workflows E2E', () => {
  test('manages clients, creates quote with inline client & live 3D preview, and runs full quote lifecycle', async ({
    page,
  }) => {
    test.slow();
    const pageErrors: Error[] = [];
    const consoleErrors: string[] = [];

    page.on('pageerror', (err) => pageErrors.push(err));
    page.on('console', (msg) => {
      if (msg.type() === 'error') {
        consoleErrors.push(msg.text());
      }
    });

    // 1. Clients CRUD on /admin/clients
    await page.goto('/admin/clients');
    await expect(page.getByRole('heading', { name: 'Clientes', exact: true })).toBeVisible({
      timeout: 15_000,
    });
    await page.getByRole('button', { name: /Nuevo cliente/i }).first().click();

    const clientDialog = page.getByRole('dialog');
    await clientDialog.getByLabel(/^Nombre$/i).fill('Mateo Silva');
    await clientDialog.getByLabel(/Teléfono/i).fill('+58 414-222-3344');
    await clientDialog.getByRole('button', { name: 'Crear cliente' }).click();
    await expect(page.getByText('Mateo Silva')).toBeVisible();

    // 2. Create quote on /admin/quotes with inline "+ Nuevo cliente" and live 3D preview
    await page.goto('/admin/quotes');
    await page.getByRole('button', { name: /Nuevo presupuesto/i }).first().click();
    await page.getByRole('button', { name: /\+ Nuevo cliente/i }).click();
    await page.getByLabel(/Nombre del nuevo cliente/i).fill('Carlos Méndez');
    await page.getByLabel(/Teléfono \(WhatsApp\)/i).fill('+58 414-555-0199');
    await page.getByRole('button', { name: 'Guardar cliente' }).click();

    await page.getByLabel(/Título del proyecto/i).fill('Cocina Integral en Roble');
    await page.getByLabel(/Referencia/i).fill('LC-2026-301');
    await page.getByRole('button', { name: '48 horas' }).click();
    await page.getByLabel(/Modelo 3D/i).setInputFiles('public/demo/CLOSETS.glb');

    await expect(page.getByText('Vista previa 3D local')).toBeVisible();
    await page.getByRole('button', { name: 'Crear presupuesto' }).click();

    await expect(page.getByText('Cocina Integral en Roble')).toBeVisible({ timeout: 20_000 });

    // 3. Open QuoteDetailModal: verify WhatsApp share, revoke/extend, approve, reject
    await page.getByRole('button', { name: /Gestionar/i }).first().click();
    const quoteDialog = page.getByRole('dialog');
    await expect(
      quoteDialog.getByRole('link', { name: /Enviar por WhatsApp/i }),
    ).toHaveAttribute('href', /^https:\/\/wa\.me\/584145550199\?text=/);

    await quoteDialog.getByRole('button', { name: /Revocar enlace/i }).click();
    await expect(quoteDialog.getByText('ENLACE REVOCADO', { exact: true })).toBeVisible();

    await quoteDialog.getByRole('button', { name: /Extender \/ reabrir/i }).click();
    await expect(quoteDialog.getByText('ENLACE ACTIVO', { exact: true })).toBeVisible();

    await quoteDialog.getByRole('button', { name: /Aprobar presupuesto/i }).click();
    await expect(quoteDialog.getByText(/Modelo conservado/i)).toBeVisible();

    await quoteDialog.getByRole('button', { name: /Rechazar presupuesto/i }).click();
    await quoteDialog.getByRole('button', { name: /Confirmar rechazo/i }).click();
    await expect(quoteDialog.getByText('Modelo eliminado', { exact: true })).toBeVisible();

    await quoteDialog.getByRole('button', { name: 'Cerrar diálogo' }).click();

    // 4. Verify client history & delete protection on /admin/clients
    await page.goto('/admin/clients');
    const carlosRow = page.locator('article', { hasText: 'Carlos Méndez' });
    await carlosRow.getByRole('button', { name: /Historial/i }).click();
    await expect(page.getByRole('dialog').getByText('Cocina Integral en Roble')).toBeVisible();
    await page.getByRole('dialog').getByRole('button', { name: 'Cerrar diálogo' }).click();

    await carlosRow.getByRole('button', { name: /Eliminar/i }).click();
    await expect(
      page.getByText(/No se puede eliminar un cliente con presupuestos asociados/i),
    ).toBeVisible();

    expect(pageErrors).toHaveLength(0);
    expect(consoleErrors).toHaveLength(0);
  });
});
