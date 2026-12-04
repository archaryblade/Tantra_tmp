import fs from 'node:fs';
import path from 'node:path';
import { expect, test, type APIRequestContext, type Page } from '@playwright/test';

const FIXTURES_DIR = path.resolve(process.cwd(), 'scripts', 'fixtures');
const seedDbRaw = JSON.parse(fs.readFileSync(path.join(FIXTURES_DIR, 'seed-db.json'), 'utf8'));
const planRaw = JSON.parse(fs.readFileSync(path.join(FIXTURES_DIR, 'plan.json'), 'utf8'));
const syllabusRaw = JSON.parse(fs.readFileSync(path.join(FIXTURES_DIR, 'syllabus.json'), 'utf8'));

const FIXED_TIME = new Date('2026-12-02T10:00:00+05:30');

async function seedWorkspace(
  request: APIRequestContext,
  opts: { themeId: string; language: 'en' | 'si' }
) {
  const dataCopy = structuredClone(seedDbRaw);
  dataCopy.tourCompleted = true;
  dataCopy.language = opts.language;
  dataCopy.appearance = {
    ...(dataCopy.appearance || {}),
    themeId: opts.themeId,
    animations: 'reduced',
    clickSpark: { ...(dataCopy.appearance?.clickSpark || {}), enabled: false },
    snapCursor: { ...(dataCopy.appearance?.snapCursor || {}), enabled: false },
    cursorStyle: 'system',
  };

  const res = await request.post('/api/import', {
    data: {
      mode: 'import_bundle',
      bundle: {
        dataRaw: dataCopy,
        planRaw,
        syllabusRaw,
        markSetupCompleted: true,
      },
    },
  });
  expect(res.ok()).toBeTruthy();
}

function attachConsoleGuards(page: Page, errors: string[]) {
  page.on('pageerror', (err) => {
    errors.push(`[pageerror] ${err.message}`);
  });
  page.on('console', (msg) => {
    if (msg.type() === 'error') {
      errors.push(`[console.error] ${msg.text()}`);
    }
  });
}

async function preparePage(page: Page, hash = '#/planner') {
  await page.clock.install({ time: FIXED_TIME });
  await page.goto(`/${hash}`);
  await page.waitForSelector('[data-testid="nav-planner"]', { timeout: 15_000 });
  await page.addStyleTag({
    content: `
      [data-testid="wallpaper-backdrop"] *,
      [data-testid="wallpaper-backdrop"] {
        animation: none !important;
        transition: none !important;
      }
      [data-testid="wallpaper-backdrop"] canvas {
        visibility: hidden !important;
      }
      .animate-pulse, .animate-spin, .animate-bounce {
        animation: none !important;
      }
    `,
  });
  await page.evaluate(() => document.fonts?.ready);
}

const CORE_MATRIX: Array<{
  name: string;
  themeId: string;
  language: 'en' | 'si';
}> = [
  { name: 'obsidian-en', themeId: 'obsidian', language: 'en' },
  { name: 'obsidian-si', themeId: 'obsidian', language: 'si' },
  { name: 'daylight-en', themeId: 'daylight', language: 'en' },
  { name: 'daylight-si', themeId: 'daylight', language: 'si' },
];

for (const combo of CORE_MATRIX) {
  test.describe(`Visual & console baseline (${combo.name})`, () => {
    test(`views, settings drawer, and setup modal match baseline [${combo.name}]`, async ({
      page,
      request,
    }) => {
      const errors: string[] = [];
      attachConsoleGuards(page, errors);

      await seedWorkspace(request, { themeId: combo.themeId, language: combo.language });
      await preparePage(page, '#/planner');

      // 1. Planner
      await expect(page).toHaveScreenshot(`${combo.name}-planner.png`, {
        animations: 'disabled',
        maxDiffPixelRatio: 0.002,
      });

      // 2. Syllabus
      await page.getByTestId('nav-syllabus').click();
      await page.waitForTimeout(200);
      await expect(page).toHaveScreenshot(`${combo.name}-syllabus.png`, {
        animations: 'disabled',
        maxDiffPixelRatio: 0.002,
      });

      // 3. Progress
      await page.getByTestId('nav-progress').click();
      await page.waitForTimeout(200);
      await expect(page).toHaveScreenshot(`${combo.name}-progress.png`, {
        animations: 'disabled',
        maxDiffPixelRatio: 0.002,
      });

      // 4. Tools
      await page.getByTestId('nav-tools').click();
      await page.waitForTimeout(200);
      await expect(page).toHaveScreenshot(`${combo.name}-tools.png`, {
        animations: 'disabled',
        maxDiffPixelRatio: 0.002,
      });

      // 5. Settings Drawer (from Planner)
      await page.getByTestId('nav-planner').click();
      await page.waitForTimeout(150);
      await page.getByTestId('btn-settings').click();
      await page.waitForSelector('[data-testid="settings-drawer"]');
      await page.waitForTimeout(200);
      await expect(page).toHaveScreenshot(`${combo.name}-settings.png`, {
        animations: 'disabled',
        maxDiffPixelRatio: 0.002,
      });
      await page.keyboard.press('Escape');
      await page.waitForSelector('[data-testid="settings-drawer"]', { state: 'detached' });

      // 6. Academic Setup Modal
      await page.getByTestId('btn-account-menu').click();
      await page.getByTestId('btn-open-setup').click();
      await page.waitForSelector('[data-testid="academic-setup-modal"]');
      await page.waitForTimeout(200);
      await expect(page).toHaveScreenshot(`${combo.name}-setup.png`, {
        animations: 'disabled',
        maxDiffPixelRatio: 0.002,
      });

      expect(errors, `Console/page errors in ${combo.name}`).toEqual([]);
    });
  });
}

test('Custom theme (nord) baseline matches cleanly with zero console errors', async ({
  page,
  request,
}) => {
  const errors: string[] = [];
  attachConsoleGuards(page, errors);

  await seedWorkspace(request, { themeId: 'nord', language: 'en' });
  await preparePage(page, '#/planner');

  await expect(page).toHaveScreenshot('nord-en-planner.png', {
    animations: 'disabled',
    maxDiffPixelRatio: 0.002,
  });

  expect(errors, 'Console/page errors in nord custom theme').toEqual([]);
});
