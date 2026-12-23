import fs from 'fs';
import { test, expect } from '@playwright/test';

const systemChromium = '/usr/bin/chromium';
if (fs.existsSync(systemChromium)) {
  test.use({
    launchOptions: {
      executablePath: systemChromium,
      args: ['--no-sandbox', '--disable-dev-shm-usage', '--disable-gpu', '--in-process-gpu'],
    },
  });
}

test.describe('World Clock Browser E2E', () => {
  test('searches countries by 2/3-letter ISO codes, adds Mauritius, toggles UX options, and checks mobile overflow', async ({
    page,
  }) => {
    const consoleErrors: string[] = [];
    page.on('console', (msg) => {
      if (msg.type() === 'error') consoleErrors.push(msg.text());
    });
    page.on('pageerror', (err) => consoleErrors.push(err.message));

    await page.goto('/calculators/world-clock/', { waitUntil: 'networkidle' });

    // Default clocks visible
    await expect(page.getByRole('heading', { name: 'Mumbai' })).toBeVisible();
    await expect(page.getByRole('heading', { name: 'New York' })).toBeVisible();

    // Open Add Country / City modal
    await page.getByRole('button', { name: /Add Country \/ City/i }).click();
    const searchInput = page.getByRole('textbox', { name: /Search by city, country, or country code/i });
    await expect(searchInput).toBeVisible();

    // Search 2-letter code "IN" -> Mumbai / India first
    await searchInput.fill('IN');
    const firstIn = page.getByRole('option').first();
    await expect(firstIn).toContainText('IN · IND');

    // Search 2-letter code "MU" -> Mauritius first
    await searchInput.fill('MU');
    const firstMu = page.getByRole('option').first();
    await expect(firstMu).toContainText('Port Louis');
    await expect(firstMu).toContainText('MU · MUS');

    // Search 3-letter code "MUS" and add Mauritius
    await searchInput.fill('MUS');
    await page.getByRole('option').first().click();

    await expect(page.getByRole('heading', { name: 'Port Louis' })).toBeVisible();

    // Toggle 24H format
    await page.getByRole('button', { name: '24H', exact: true }).click();

    // Toggle Display Options -> Analog Dial
    await page.getByRole('button', { name: 'World clock display options' }).click();
    await page.getByRole('switch', { name: 'Show Analog Dial' }).click();
    await page.keyboard.press('Escape');

    // Toggle Meeting Time Planner & +3h jump + Live reset
    await page.getByRole('button', { name: 'Toggle meeting time planner' }).click();
    await page.getByRole('button', { name: '+3h', exact: true }).click();
    await expect(page.getByText('Time Travel Preview')).toBeVisible();
    await page.getByRole('button', { name: 'Live', exact: true }).click();

    // Check 320px mobile layout has zero horizontal overflow
    await page.setViewportSize({ width: 320, height: 740 });
    const overflow = await page.evaluate(
      () => document.documentElement.scrollWidth > document.documentElement.clientWidth
    );
    expect(overflow).toBe(false);

    expect(consoleErrors).toEqual([]);
  });
});
