import { expect, test } from '@playwright/test';

test.describe('admin portal workflows E2E', () => {
  test('manages clients, creates registered quote with live 3D preview, runs full quote lifecycle, deletes rejected quote, and cleans up client', async ({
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

    // 4. Verify client history & delete protection while rejected quote still exists
    await page.goto('/admin/clients');
    const carlosRow = page.locator('article', { hasText: 'Carlos Méndez' });
    await carlosRow.getByRole('button', { name: /Historial/i }).click();
    await expect(page.getByRole('dialog').getByText('Cocina Integral en Roble')).toBeVisible();
    await page.getByRole('dialog').getByRole('button', { name: 'Cerrar diálogo' }).click();

    await carlosRow.getByRole('button', { name: /Eliminar/i }).click();
    await expect(
      page.getByText(/No se puede eliminar un cliente con presupuestos asociados/i),
    ).toBeVisible();

    // 5. Permanently delete the rejected quote, then delete the client cleanly
    await page.getByRole('link', { name: 'Presupuestos' }).click();
    const rejectedRow = page.locator('article', { hasText: 'Cocina Integral en Roble' });
    await rejectedRow.getByRole('button', { name: /Gestionar/i }).click();
    const cleanupDialog = page.getByRole('dialog');
    await cleanupDialog.getByRole('button', { name: /Eliminar presupuesto/i }).click();
    await cleanupDialog.getByRole('button', { name: /Confirmar eliminación/i }).click();
    await expect(page.getByText('Cocina Integral en Roble')).toBeHidden();

    await page.getByRole('link', { name: 'Clientes' }).click();
    const carlosAfterCleanup = page.locator('article', { hasText: 'Carlos Méndez' });
    await carlosAfterCleanup.getByRole('button', { name: /Eliminar/i }).click();
    await expect(page.getByText('Carlos Méndez')).toBeHidden();

    expect(pageErrors).toHaveLength(0);
    expect(consoleErrors).toHaveLength(0);
  });

  test('creates an unregistered quick quote without adding to clients, then registers the client upon approval', async ({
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

    await page.goto('/admin/quotes');
    await expect(page.getByRole('button', { name: /Nuevo presupuesto/i }).first()).toBeVisible({
      timeout: 15_000,
    });

    await page.getByRole('button', { name: /Nuevo presupuesto/i }).first().click();
    await expect(page.getByText(/No hay clientes registrados/i)).toBeVisible();

    await page.getByLabel(/No registrar cliente/i).check();
    await page.getByLabel(/Nombre del cliente/i).fill('Ana Morales');
    await page.getByLabel(/Título del proyecto/i).fill('Escritorio Minimalista');
    await page.getByRole('button', { name: 'Crear presupuesto' }).click();

    await expect(page.getByText('Escritorio Minimalista')).toBeVisible({ timeout: 20_000 });

    // Confirm /admin/clients is still empty before approval
    await page.getByRole('link', { name: 'Clientes' }).click();
    await expect(page.getByRole('heading', { name: 'Aún no hay clientes' })).toBeVisible();

    // Return to /admin/quotes, open detail modal, and register client during approval
    await page.getByRole('link', { name: 'Presupuestos' }).click();
    const anaQuoteRow = page.locator('article', { hasText: 'Escritorio Minimalista' });
    await anaQuoteRow.getByRole('button', { name: /Gestionar/i }).click();

    const quickDialog = page.getByRole('dialog');
    await expect(quickDialog.getByText('Cliente sin registrar', { exact: true })).toBeVisible();

    await quickDialog.getByRole('button', { name: /Aprobar presupuesto/i }).click();
    await expect(quickDialog.getByText(/Registrar cliente para aprobar/i)).toBeVisible();
    await quickDialog.getByLabel(/Teléfono \(WhatsApp\)/i).fill('+58 412-999-8877');
    await quickDialog.getByRole('button', { name: /Registrar y aprobar/i }).click();
    await expect(quickDialog.getByText(/Modelo conservado/i)).toBeVisible();
    await quickDialog.getByRole('button', { name: 'Cerrar diálogo' }).click();

    // Confirm Ana Morales is now persistently registered in /admin/clients
    await page.getByRole('link', { name: 'Clientes' }).click();
    await expect(page.getByText('Ana Morales')).toBeVisible();
    await expect(page.getByText('+58 412-999-8877')).toBeVisible();

    expect(pageErrors).toHaveLength(0);
    expect(consoleErrors).toHaveLength(0);
  });
});
