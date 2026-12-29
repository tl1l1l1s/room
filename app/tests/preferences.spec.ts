import { test, expect } from '@playwright/test';

test.beforeEach(async ({ context, baseURL }) => {
  await context.route('**/*', route => {
    const url = new URL(route.request().url());
    return url.origin === new URL(baseURL!).origin && !url.pathname.startsWith('/stats/')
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
  page.on('request', r => { if(new URL(r.url()).pathname === '/stats/hit') hits.push(r.url()); });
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

test('direct project links do not fetch the room or avatar', async ({page}) => {
  const models: string[] = [];
  page.on('request', req => {
    const path = new URL(req.url()).pathname;
    if (path.includes('/character/') || path.endsWith('.pack') || path.endsWith('.glb')) models.push(path);
  });
  await page.goto('/projects/');
  await expect(page.locator('#port-finder')).toBeVisible();
  await expect(page.locator('#boot')).toBeHidden();
  await expect(page.locator('#load')).toHaveText('');
  expect(models).toEqual([]);
});

test('unavailable avatar keeps the room closed but projects accessible', async ({page}) => {
  // 방 파일이 응답하지 않아도 아바타 오류와 프로젝트 버튼은 바로 표시돼야 한다.
  await page.route('**/room.glb*', () => {});
  await page.route('**/character/session', route => route.fulfill({status:429}));
  await page.goto('/', {waitUntil:'domcontentloaded'});
  await expect(page.locator('#boot.fail .boot-cat[data-kind="429"]')).toBeVisible();
  await expect(page.locator('#boot-b')).toBeVisible();
  await page.locator('#boot-p').click();
  await expect(page.locator('#port-finder')).toBeVisible();
});

test('a transient offline event does not interrupt valid room downloads', async ({page}) => {
  await page.goto('/?fx=0&weather=clear',{waitUntil:'domcontentloaded'});
  await page.waitForFunction(()=>window.__room);
  await page.evaluate(()=>{
    window.dispatchEvent(new Event('offline'));
    window.dispatchEvent(new Event('online'));
  });
  await expect(page.locator('#boot')).toHaveCount(0,{timeout:60000});
});

test('a failed offline session recovers when the network returns', async ({page,context})=>{
  let first=true;
  await page.route('**/character/session',async route=>{
    if(!first)return route.continue();
    first=false;
    await context.setOffline(true);
    await route.abort();
  });
  await page.goto('/',{waitUntil:'domcontentloaded'});
  await expect(page.locator('.boot-cat[data-kind="offline"]')).toBeVisible();
  const resumed=page.waitForEvent('request',{predicate:r=>r.url().endsWith('/character/session'),timeout:10000});
  await context.setOffline(false);
  await resumed;
  await expect(page.locator('#boot')).toHaveCount(0,{timeout:60000});
});

test('a failed room download can be retried', async ({page})=>{
  await page.route('**/room*.glb*',route=>route.abort());
  await page.goto('/',{waitUntil:'domcontentloaded'});
  await expect(page.locator('#boot-b')).toBeVisible({timeout:15000});
  await page.unroute('**/room*.glb*');
  await page.locator('#boot-b').click();
  await expect(page.locator('#boot')).toHaveCount(0,{timeout:60000});
});
