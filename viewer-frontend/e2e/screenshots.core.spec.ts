import { mkdirSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { expect, test, type Page } from '@playwright/test';

const SCREENSHOT_DIR =
  process.env.SCREENSHOT_DIR || resolve(process.cwd(), '../walkthrough/screenshots');

async function waitForSettledRender(page: Page) {
  await page.evaluate(async () => {
    await document.fonts?.ready;
    const finiteAnimations = document
      .getAnimations()
      .filter((anim) => anim.effect?.getComputedTiming().iterations !== Infinity);
    await Promise.all(finiteAnimations.map((anim) => anim.finished.catch(() => undefined)));
    await new Promise<void>((resolveFrame) =>
      requestAnimationFrame(() => requestAnimationFrame(() => resolveFrame())),
    );
  });
}

async function captureIfRequested(page: Page, filename: string) {
  if (process.env.CAPTURE_SCREENSHOTS !== '1') {
    return;
  }
  mkdirSync(SCREENSHOT_DIR, { recursive: true });
  await page.screenshot({
    path: join(SCREENSHOT_DIR, filename),
    fullPage: true,
  });
}

async function createSampleQuote(page: Page): Promise<string> {
  await page.goto('/admin/quotes');
  await expect(page.getByRole('button', { name: /Nuevo presupuesto/i }).first()).toBeVisible({
    timeout: 15_000,
  });
  await page.getByRole('button', { name: /Nuevo presupuesto/i }).first().click();
  await page.getByRole('button', { name: /\+ Nuevo cliente/i }).click();
  await page.getByLabel(/Nombre del nuevo cliente/i).fill('Elena Vargas');
  await page.getByLabel(/Teléfono \(WhatsApp\)/i).fill('+58 414-555-0142');
  await page.getByRole('button', { name: 'Guardar cliente' }).click();

  await page.getByLabel(/Título del proyecto/i).fill('Clóset Modular en Madera Oscura');
  await page
    .getByLabel(/Notas para el cliente/i)
    .fill('Clóset de piso a techo con puertas corredizas en madera oscura.');
  await page.getByRole('button', { name: 'Crear presupuesto' }).click();

  const shareLink = page.getByRole('link', { name: /\/v\//i }).first();
  await expect(shareLink).toBeVisible({ timeout: 20_000 });
  const href = await shareLink.getAttribute('href');
  expect(href).toMatch(/^\/v\//);
  return href!;
}

test('captures and verifies home', async ({ page }, testInfo) => {
  const pageErrors: Error[] = [];
  const consoleErrors: string[] = [];
  const clerkRequests: string[] = [];
  page.on('pageerror', (err) => pageErrors.push(err));
  page.on('console', (msg) => {
    if (msg.type() === 'error') {
      consoleErrors.push(msg.text());
    }
  });
  page.on('request', (req) => {
    if (req.url().toLowerCase().includes('clerk')) {
      clerkRequests.push(req.url());
    }
  });

  await page.goto('/');
  await expect(
    page.getByRole('heading', { name: /Muebles,\s*visualizados\s*antes de fabricarlos\./i }),
  ).toBeVisible({ timeout: 15_000 });
  await expect(
    page.getByRole('region', { name: /Exhibición 3D del banco de carpintería/i }),
  ).toBeVisible({ timeout: 15_000 });
  await expect(page.locator('canvas').first()).toBeVisible({ timeout: 20_000 });
  await expect(page.getByText('Cargando banco de taller 3D...')).toBeHidden({
    timeout: 20_000,
  });

  await waitForSettledRender(page);
  await captureIfRequested(page, `${testInfo.project.name}-home.png`);
  expect(clerkRequests).toHaveLength(0);
  expect(pageErrors).toHaveLength(0);
  expect(consoleErrors).toHaveLength(0);
});

test('captures and verifies sign-in', async ({ page }, testInfo) => {
  const pageErrors: Error[] = [];
  page.on('pageerror', (err) => pageErrors.push(err));

  await page.goto('/sign-in');
  await expect(page.getByRole('heading', { name: 'Espacio del Taller' })).toBeVisible({
    timeout: 15_000,
  });

  await waitForSettledRender(page);
  await captureIfRequested(page, `${testInfo.project.name}-sign-in.png`);
  expect(pageErrors).toHaveLength(0);
});

test('captures and verifies admin quotes, clients, and active 3D viewer', async ({
  page,
}, testInfo) => {
  test.slow();
  const pageErrors: Error[] = [];
  page.on('pageerror', (err) => pageErrors.push(err));

  const shareHref = await createSampleQuote(page);
  await waitForSettledRender(page);
  await captureIfRequested(page, `${testInfo.project.name}-admin-quotes.png`);

  await page.getByRole('link', { name: 'Clientes' }).click();
  await expect(page.getByRole('heading', { name: 'Clientes', exact: true })).toBeVisible({
    timeout: 15_000,
  });
  await expect(page.getByText('Elena Vargas')).toBeVisible({ timeout: 15_000 });
  await waitForSettledRender(page);
  await captureIfRequested(page, `${testInfo.project.name}-admin-clients.png`);

  await page.goto(shareHref);
  await expect(page.locator('canvas')).toBeVisible({ timeout: 25_000 });
  await expect(page.getByText('Preparando escena 3D')).toBeHidden({ timeout: 25_000 });

  await expect(page.getByRole('heading', { name: /Hola, Elena\./i })).toBeVisible({
    timeout: 15_000,
  });
  await waitForSettledRender(page);
  await captureIfRequested(page, `${testInfo.project.name}-viewer-tutorial-welcome.png`);

  await page.getByRole('button', { name: 'Comenzar guía' }).click();
  await expect(page.getByText('Paso 1 de 3')).toBeVisible({ timeout: 15_000 });
  await waitForSettledRender(page);
  await captureIfRequested(page, `${testInfo.project.name}-viewer-tutorial-step.png`);

  if (testInfo.project.name === 'mobile') {
    await page.getByRole('button', { name: 'Siguiente' }).click();
    await expect(page.getByText('Paso 2 de 3')).toBeVisible({ timeout: 15_000 });
    await waitForSettledRender(page);
    await captureIfRequested(page, `${testInfo.project.name}-viewer-tutorial-pan.png`);
  }

  await page.getByRole('button', { name: 'Cerrar guía' }).click();
  await expect(page.getByTestId('viewer-tutorial')).toBeHidden();

  if (testInfo.project.name === 'mobile') {
    await expect(
      page.getByRole('button', { name: /Clóset Modular en Madera Oscura/i }),
    ).toBeVisible({ timeout: 15_000 });
  } else {
    await expect(
      page.getByRole('heading', { name: 'Clóset Modular en Madera Oscura' }),
    ).toBeVisible({ timeout: 15_000 });
  }

  await waitForSettledRender(page);
  await captureIfRequested(page, `${testInfo.project.name}-viewer-active.png`);

  if (process.env.CAPTURE_SCREENSHOTS === '1' && testInfo.project.name === 'desktop') {
    await page.getByRole('button', { name: /Cambiar a estudio oscuro/i }).click();
    await waitForSettledRender(page);
    await captureIfRequested(page, `${testInfo.project.name}-viewer-active-dark.png`);
  }

  expect(pageErrors).toHaveLength(0);
});

test('captures and verifies viewer unavailable view', async ({ page }, testInfo) => {
  const pageErrors: Error[] = [];
  page.on('pageerror', (err) => pageErrors.push(err));

  await page.goto('/v/no-existe');
  await expect(
    page.getByRole('heading', { name: 'No encontramos este enlace.' }),
  ).toBeVisible({ timeout: 15_000 });

  await waitForSettledRender(page);
  await captureIfRequested(page, `${testInfo.project.name}-viewer-unavailable.png`);
  expect(pageErrors).toHaveLength(0);
});
