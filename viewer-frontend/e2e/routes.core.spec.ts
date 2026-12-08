import { expect, test } from '@playwright/test';

test.describe('routes and security invariants', () => {
  test('/admin/quotes starts empty, creates a quick unregistered quote with CLOSETS.glb, persists across reload, and /v/:token renders cleanly', async ({
    page,
  }) => {
    test.slow();
    const pageErrors: Error[] = [];
    page.on('pageerror', (err) => pageErrors.push(err));

    await page.goto('/admin/quotes');
    await expect(page.getByRole('heading', { name: 'Presupuestos', exact: true })).toBeVisible({
      timeout: 15_000,
    });
    await expect(page.getByRole('heading', { name: 'Aún no hay presupuestos' })).toBeVisible({
      timeout: 15_000,
    });

    await page.getByRole('button', { name: /Nuevo presupuesto/i }).first().click();
    await page.getByLabel(/No registrar cliente/i).check();
    await page.getByLabel(/Nombre del cliente/i).fill('Elena Vargas');
    await page.getByLabel(/Título del proyecto/i).fill('Clóset Modular en Madera Oscura');
    await page
      .getByLabel(/Notas para el cliente/i)
      .fill('Clóset de piso a techo con puertas corredizas en madera oscura.');
    await page.getByRole('button', { name: 'Crear presupuesto' }).click();

    await expect(page.getByText('Clóset Modular en Madera Oscura')).toBeVisible({
      timeout: 20_000,
    });
    await expect(page.getByText('Pendiente', { exact: true })).toBeVisible();
    await expect(page.getByText('ENLACE ACTIVO')).toBeVisible();

    const shareLink = page.getByRole('link', { name: /\/v\//i }).first();
    const shareHref = await shareLink.getAttribute('href');
    expect(shareHref).toMatch(/^\/v\//);

    const storedBefore = await page.evaluate(() =>
      window.localStorage.getItem('sketchup_viewer_proto_v2'),
    );
    expect(storedBefore).not.toBeNull();
    expect(storedBefore).toContain('Clóset Modular en Madera Oscura');

    await page.reload();
    await expect(page.getByText('Clóset Modular en Madera Oscura')).toBeVisible({
      timeout: 15_000,
    });

    const storedAfter = await page.evaluate(() =>
      window.localStorage.getItem('sketchup_viewer_proto_v2'),
    );
    expect(storedAfter).toBe(storedBefore);

    const clerkRequests: string[] = [];
    const viewerConsoleErrors: string[] = [];
    page.on('request', (req) => {
      if (req.url().toLowerCase().includes('clerk')) {
        clerkRequests.push(req.url());
      }
    });
    page.on('console', (msg) => {
      if (msg.type() === 'error') {
        viewerConsoleErrors.push(msg.text());
      }
    });

    await page.goto(shareHref!);

    await expect(page.getByText('Clóset Modular en Madera Oscura')).toBeVisible({
      timeout: 15_000,
    });
    await expect(page.getByText(/^Vence en /)).toBeVisible();

    const forbiddenControls = page
      .locator('button, a')
      .filter({ hasText: /descargar|exportar|download|export/i });
    await expect(forbiddenControls).toHaveCount(0);

    expect(clerkRequests).toHaveLength(0);
    expect(pageErrors).toHaveLength(0);
    expect(viewerConsoleErrors).toHaveLength(0);
  });

  test('/v/enlace-inexistente renders the branded unavailable view', async ({ page }) => {
    await page.goto('/v/enlace-inexistente');
    await expect(
      page.getByRole('heading', { name: 'No encontramos este enlace.' }),
    ).toBeVisible();
  });
});
