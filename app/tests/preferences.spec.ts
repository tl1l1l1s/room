import { test, expect } from '@playwright/test';

test.beforeEach(async ({ context, baseURL }) => {
  await context.route('**/*', route => {
    const url = new URL(route.request().url());
    return url.origin === new URL(baseURL!).origin && url.pathname !== '/stats'
      ? route.continue() : route.abort();
  });
});

test('display preferences follow system until selected and sync with privacy page', async ({ page, context }) => {
  await page.emulateMedia({ colorScheme: 'dark', reducedMotion: 'reduce' });
  await page.goto('/projects/');
  const finder = page.locator('#port-finder');
  await expect(finder).toHaveAttribute('data-theme', 'dark');
  await page.emulateMedia({ colorScheme: 'light' });
  await expect(finder).toHaveAttribute('data-theme', 'light');
  const width = page.viewportSize()!.width;
  await expect(finder).toHaveClass(width < 940 ? /\bm\b/ : /^fd$/);
  await expect(page.locator('#port-side')).toHaveCount(width >= 1140 ? 1 : 0);
  const notice = await context.newPage();
  await notice.goto('/privacy.html');
  await finder.locator('button[data-theme=dark]').click();
  await expect(notice.locator('html')).toHaveCSS('color-scheme', 'dark');
  await finder.locator('button[data-lang=en]').click();
  await expect(notice.locator('html')).toHaveAttribute('lang','en');
  await expect(page.locator('#mac-t')).toHaveText('Portfolio');
  await finder.locator('button[data-lang=ko]').click();
  await expect(page.locator('#mac-t')).toHaveText('포트폴리오');
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  await expect(notice.locator('html')).toHaveAttribute('lang','ko');
  await page.reload();
  await expect(finder).toHaveAttribute('data-theme','dark');
  await expect(page.locator('html')).toHaveAttribute('lang','ko');
  await expect(page.locator('#pen')).toHaveAttribute('aria-label','펜');
  await expect(page.locator('#go-draw')).toHaveAttribute('aria-label','그림판 열기');
});

test('blocked storage still allows preference changes and disables analytics', async ({ page }) => {
  await page.addInitScript(() => Object.defineProperty(window, 'localStorage', {get(){throw new Error('blocked')}}));
  const hits: string[] = [];
  page.on('request', r => { if(new URL(r.url()).pathname === '/stats') hits.push(r.url()); });
  await page.goto('/projects/');
  const finder = page.locator('#port-finder');
  await finder.locator('button[data-lang=en]').click();
  await finder.locator('button[data-theme=light]').click();
  await expect(page.locator('html')).toHaveAttribute('lang','en');
  await expect(finder).toHaveAttribute('data-theme','light');
  await expect(page.locator('#mac-t')).toHaveText('Portfolio');
  expect(hits).toEqual([]);
});


test('gallery images load from the site root after entering from the room', async ({ page }) => {
  const failed: string[] = [];
  page.on('response', r => {
    if (new URL(r.url()).pathname.includes('/work/') && !r.ok()) failed.push(r.url());
  });
  await page.goto('/');
  await page.locator('#hint').click({ timeout: 35000 });
  await expect(page.locator('#port-finder')).toBeVisible();
  if ((page.viewportSize()?.width ?? 0) < 940) {
    await page.locator('.mrow[data-key]').first().click();
    await page.locator('button[data-id=media]').click();
  }
  const images = page.locator('#port-finder img[src*="/work/"]');
  await expect(images.first()).toBeAttached();
  await images.evaluateAll(nodes => Promise.all(nodes.map(node => (node as HTMLImageElement).decode())));
  expect(failed).toEqual([]);
});
