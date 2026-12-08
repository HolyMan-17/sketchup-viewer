import { expect, test } from '@playwright/test';

const NOTES_TEXT =
  'Clóset de piso a techo con puertas corredizas en madera oscura, gavetas con cierre suave y módulos interiores.';

test.describe('public 3D viewer E2E', () => {
  test('creates a quote with default CLOSETS.glb and renders encrypted 3D viewer with compliant Spanish HUD and viewport-adapted tutorial', async ({
    page,
  }, testInfo) => {
    test.slow();
    await page.goto('/admin/quotes');
    await expect(page.getByRole('button', { name: /Nuevo presupuesto/i }).first()).toBeVisible({
      timeout: 15_000,
    });

    await page.getByRole('button', { name: /Nuevo presupuesto/i }).first().click();
    await page.getByLabel(/^Cliente$/i).fill('Elena Vargas');
    await page.getByLabel(/Título del proyecto/i).fill('Clóset Modular en Madera Oscura');
    await page.getByLabel(/Notas para el cliente/i).fill(NOTES_TEXT);
    await page.getByRole('button', { name: 'Crear presupuesto' }).click();

    const shareLink = page.getByRole('link', { name: /\/v\//i }).first();
    await expect(shareLink).toBeVisible({ timeout: 20_000 });
    const shareHref = await shareLink.getAttribute('href');
    expect(shareHref).toMatch(/^\/v\//);

    const clerkRequests: string[] = [];
    const pageErrors: Error[] = [];
    const consoleErrors: string[] = [];

    page.on('request', (req) => {
      if (req.url().toLowerCase().includes('clerk')) {
        clerkRequests.push(req.url());
      }
    });
    page.on('pageerror', (err) => pageErrors.push(err));
    page.on('console', (msg) => {
      if (msg.type() === 'error') {
        consoleErrors.push(msg.text());
      }
    });

    await page.goto(shareHref!);

    const canvas = page.locator('canvas');
    await expect(canvas).toBeVisible({ timeout: 25_000 });
    await expect(page.getByText('Preparando escena 3D')).toBeHidden({ timeout: 25_000 });

    const box = await canvas.boundingBox();
    expect(box).not.toBeNull();
    expect(box!.width).toBeGreaterThan(200);
    expect(box!.height).toBeGreaterThan(200);

    // Verify viewport-adapted animated tutorial appears, meets 44x44px close target, and can be dismissed & re-opened
    const tutorial = page.getByTestId('viewer-tutorial');
    await expect(tutorial).toBeVisible();
    if (testInfo.project.name === 'mobile') {
      await expect(tutorial).toHaveAttribute('data-tutorial-mode', 'mobile');
      await expect(page.getByTestId('tutorial-mobile-touch')).toBeVisible();
    } else {
      await expect(tutorial).toHaveAttribute('data-tutorial-mode', 'desktop');
      await expect(page.getByTestId('tutorial-desktop-mouse')).toBeVisible();
    }
    const closeTutorialBtn = page.getByRole('button', { name: 'Cerrar guía' });
    const closeTutorialBox = await closeTutorialBtn.boundingBox();
    expect(closeTutorialBox).not.toBeNull();
    expect(closeTutorialBox!.width).toBeGreaterThanOrEqual(44);
    expect(closeTutorialBox!.height).toBeGreaterThanOrEqual(44);

    await closeTutorialBtn.click();
    await expect(tutorial).toBeHidden();
    await page.getByRole('button', { name: 'Mostrar guía de navegación' }).click();
    await expect(tutorial).toBeVisible();
    await page.getByRole('button', { name: 'Cerrar guía' }).click();

    // Verify touch-action and overscroll-behavior on canvas host container
    const touchStyles = await canvas.evaluate((el) => {
      const parent = el.parentElement;
      const computed = parent ? window.getComputedStyle(parent) : null;
      return {
        touchAction: computed?.touchAction ?? '',
        overscrollBehavior: computed?.overscrollBehavior ?? '',
      };
    });
    expect(touchStyles.touchAction).toBe('none');
    expect(touchStyles.overscrollBehavior).toContain('none');

    // Right-click context menu must be prevented on the 3D canvas
    const contextPrevented = await canvas.evaluate((el) => {
      const ev = new MouseEvent('contextmenu', { bubbles: true, cancelable: true });
      el.dispatchEvent(ev);
      return ev.defaultPrevented;
    });
    expect(contextPrevented).toBe(true);

    // Every HUD toolbar button must be at least 44x44px
    const toolbarButtons = page
      .getByRole('toolbar', { name: 'Controles del visor 3D' })
      .locator('button');
    const buttonCount = await toolbarButtons.count();
    expect(buttonCount).toBeGreaterThanOrEqual(3);
    for (let i = 0; i < buttonCount; i += 1) {
      const btnBox = await toolbarButtons.nth(i).boundingBox();
      expect(btnBox).not.toBeNull();
      expect(btnBox!.width).toBeGreaterThanOrEqual(44);
      expect(btnBox!.height).toBeGreaterThanOrEqual(44);
    }

    if (testInfo.project.name === 'mobile') {
      await expect(page.getByText(NOTES_TEXT)).toBeHidden();
      await page.getByRole('button', { name: /Clóset Modular en Madera Oscura/i }).click();
      await expect(page.getByText(NOTES_TEXT)).toBeVisible();
    } else {
      await expect(page.getByText(NOTES_TEXT)).toBeVisible();
      await page.keyboard.press('i');
      await expect(page.getByText(NOTES_TEXT)).toBeHidden();
      await page.keyboard.press('i');
      await expect(page.getByText(NOTES_TEXT)).toBeVisible();

      await page.getByRole('button', { name: /Cambiar a estudio claro/i }).click();
      await expect(page.getByRole('button', { name: /Cambiar a estudio oscuro/i })).toBeVisible();

      await page.keyboard.press('r');
    }

    // Zero downloads/exports or dimensions UI
    await expect(
      page.locator('button, a').filter({ hasText: /descargar|exportar|download|export/i }),
    ).toHaveCount(0);
    await expect(page.getByText(/\b(dimensiones?|medidas?|dimensions?)\b/i)).toHaveCount(0);

    expect(clerkRequests).toHaveLength(0);
    expect(pageErrors).toHaveLength(0);
    expect(consoleErrors).toHaveLength(0);
  });

  test('renders +58414666703 WhatsApp CTA on /v/no-existe', async ({ page }) => {
    await page.goto('/v/no-existe');
    const cta = page.getByRole('link', { name: /Escribir al taller por WhatsApp/i });
    await expect(cta).toBeVisible();
    await expect(cta).toHaveAttribute('href', /^https:\/\/wa\.me\/58414666703\?text=/);
  });
});
