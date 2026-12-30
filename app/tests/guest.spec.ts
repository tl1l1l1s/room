import { test, expect, type Page } from '@playwright/test';

test('한국어 올리기 버튼과 가로 화면 인증', async ({ page }) => {
  await page.route('**/config.js', r => r.fulfill({ contentType: 'application/javascript', body: 'window.SITE_CONFIG={guestbookApi:"https://guest.test",turnstileSiteKey:"test_site_key"}' }));
  let loaded = false;
  await page.route('https://challenges.cloudflare.com/**', r => {
    loaded = true;
    return r.fulfill({ contentType: 'application/javascript', body: `window.turnstile={render(host,o){
      const b=document.createElement('button'); b.style='width:150px;height:140px'; b.onclick=()=>o.callback('test'); host.append(b); return '1'
    },remove(){}}` });
  });
  await page.setViewportSize({ width: 320, height: 640 });
  await page.goto('/projects/');
  await page.locator('.dk[data-go=draw]').dispatchEvent('click');
  const save = page.locator('#save');
  await expect(save).toBeVisible();
  expect.soft(await save.evaluate(b => b.getBoundingClientRect().right)).toBeLessThanOrEqual(320);
  await page.setViewportSize({ width: 640, height: 280 });
  const note = (await page.locator('#d-note').boundingBox())!;
  const post = (await save.boundingBox())!;
  expect(note.y + note.height).toBeLessThan(post.y);
  expect(post.y + post.height).toBeLessThanOrEqual(280);
  await page.setViewportSize({ width: 667, height: 320 });
  const rail = page.locator('.prail');
  expect(await rail.evaluate(el => el.scrollHeight <= el.clientHeight && el.scrollWidth <= el.clientWidth)).toBe(true);
  await page.locator('#cv').click();
  await expect.poll(() => loaded).toBe(true);
  await expect(save).toHaveText('방명록에 올리기');
  expect(await save.evaluate(b => b.scrollWidth <= b.clientWidth)).toBe(true);
  await save.click();
  const button = page.locator('#human button');
  await expect(button).toBeVisible();
  const b = (await button.boundingBox())!;
  expect.soft(Math.abs(b.y + b.height/2 - 160)).toBeLessThan(2);
  expect(Math.abs(b.x + b.width/2 - 333.5)).toBeLessThan(2);
  await page.locator('.human .btn').click();
  await expect(save).toBeEnabled();
  let posts = 0;
  await page.route('https://guest.test/drawings**', r => {
    if (r.request().method() === 'POST') posts++;
    return r.fulfill({ headers: { 'Access-Control-Allow-Origin': '*' }, json: { id: 'ok', items: [] } });
  });
  await save.click();
  await button.click();
  await expect(page.locator('#v-guest')).toBeVisible();
  expect(posts).toBe(1);
});

test('방명록 사진과 앱 방문 순서', async ({ page }) => {
  await page.route('**/config.js', r => r.fulfill({ contentType: 'application/javascript', body: 'window.SITE_CONFIG={}' }));
  await page.addInitScript(() => localStorage.setItem('room.drawings.v1', JSON.stringify(Array.from({ length: 61 }, (_, id) => ({
    id: String(id), title: id === 0 ? 'W'.repeat(40) : '그림'+id, at: Date.now(), src: 'data:image/svg+xml,<svg xmlns="http://www.w3.org/2000/svg"/>'
  })))));
  await page.goto('/projects/');
  await page.locator('.dk[data-go=guest]').dispatchEvent('click');
  const gallery = page.locator('.gal');
  expect(await gallery.evaluate(g => getComputedStyle(g).gridTemplateColumns.split(' ').length)).toBeGreaterThan(1);
  await page.setViewportSize({width:320,height:568});
  await page.locator('.gopen span').first().click();
  const caption = page.locator('#guest-viewer figcaption');
  await expect(caption).toContainText('W'.repeat(40));
  const box = (await caption.boundingBox())!;
  expect(box.x).toBeGreaterThanOrEqual(0);
  expect(box.x+box.width).toBeLessThanOrEqual(320);
  await page.setViewportSize({width:568,height:320});
  const image = (await page.locator('#guest-viewer img').boundingBox())!;
  expect(image.width).toBeGreaterThan(230);
  expect((await caption.boundingBox())!.y).toBeGreaterThanOrEqual(image.y+image.height-1);
  await page.locator('#guest-viewer .next').click();
  await expect(page.locator('.pvn')).toHaveText('2 / 60');
  await page.goBack();
  await expect(page.locator('.pvn')).toHaveText('1 / 60');
  await page.goBack();
  await expect(page.locator('#guest-viewer')).toBeHidden();
  await page.locator('#g-more').click();
  const write = page.locator('#go-draw');
  await expect(write).toBeInViewport({ ratio: 1 });
  const pos = (await write.boundingBox())!;
  expect(pos.x).toBeGreaterThan(470);
  expect(pos.y).toBeGreaterThan(220);
  await write.click();
  await page.goBack();
  await expect(page.locator('#v-guest')).toBeVisible();
  await expect(page.locator('.gopen')).toHaveCount(61);
  expect(await page.locator('#v-guest .wbody').evaluate(el => el.scrollTop)).toBeGreaterThan(0);
  await page.goBack();
  await expect(page.locator('#v-port')).toBeVisible();
});

async function openPortfolio(page: Page): Promise<void> {
  await page.route('**/config.js', r => r.fulfill({ contentType: 'application/javascript', body: 'window.SITE_CONFIG={guestbookApi:"https://guest.test"}' }));
  await page.route('https://guest.test/works*', r => r.fulfill({ headers: { 'Access-Control-Allow-Origin': '*' },
    json: [{ sort: 1, slug: 'sample', title: 'Sample', category: 'test', body_md: 'Test', images: ['./work/a.jpg', './work/b.jpg'] }] }));
  await page.route('**/work/*.jpg', r => r.fulfill({ contentType: 'image/svg+xml', body: '<svg xmlns="http://www.w3.org/2000/svg"/>' }));
  await page.goto('/projects/');
}

test('포트폴리오 사진 이동 기록', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await openPortfolio(page);
  await page.locator('.mrow[data-key]').first().click();
  await page.locator('button[data-id=media]').click();
  await page.locator('.mshot').first().click();
  const thumbs = page.locator('.qls button');
  await thumbs.nth(1).click();
  await page.goBack();
  await expect(thumbs.first()).toHaveAttribute('aria-selected', 'true');
  await page.goBack();
  await expect(page.locator('#port-look')).toBeHidden();
  await expect(page.locator('#port-shots')).toBeVisible();
  await page.goForward();
  await expect(thumbs.first()).toHaveAttribute('aria-selected', 'true');
});

test('지우개에서 색을 고르면 펜으로 돌아가고 채우기는 연결된 영역만 칠한다', async ({ page }) => {
  await page.route('**/config.js', r => r.fulfill({ contentType: 'application/javascript', body: 'window.SITE_CONFIG={}' }));
  await page.goto('/projects/');
  await page.locator('.dk[data-go=draw]').dispatchEvent('click');
  await page.locator('#eraser').click();
  await page.locator('#sw button').first().click();
  await expect(page.locator('#pen')).toHaveAttribute('aria-pressed', 'true');
  const canvas = page.locator('#cv');
  await canvas.evaluate((c: HTMLCanvasElement) => {
    const g = c.getContext('2d')!;
    g.fillStyle = '#000000'; g.fillRect(400, 0, 4, 600);
  });
  const pixels = () => canvas.evaluate((c: HTMLCanvasElement) => [0, 399, 400, 404, 799].map(x =>
    Array.from(c.getContext('2d')!.getImageData(x, 300, 1, 1).data.slice(0, 3))));
  const white = [255,255,255], orange = [255,107,74], black = [0,0,0];
  await page.locator('#fill').click();
  await page.locator('#sw button').nth(1).click();
  await expect(page.locator('#fill')).toHaveAttribute('aria-pressed', 'true');
  const hit = { position: { x: 20, y: 20 } };
  const fill = () => test.info().project.use.hasTouch ? canvas.tap(hit) : canvas.click(hit);
  await fill();
  expect(await pixels()).toEqual([orange, orange, black, white, white]);
  await fill();
  await page.locator('#undo').click();
  expect(await pixels()).toEqual([white, white, black, white, white]);
  await expect(page.locator('#undo')).toBeDisabled();
});

test('Chrome 넓은 화면에서 선택한 사진과 파일로 돌아간다', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 900 });
  await openPortfolio(page);
  await page.locator('#cards [data-key]').first().dblclick();
  await page.locator('#fd-i-media').click();
  await page.locator('#fd-s-0').click();
  await page.locator('#fd-s-1').click();
  await page.goBack();
  await expect(page.locator('#fd-s-0')).toHaveAttribute('aria-selected', 'true');
  await page.goBack();
  await expect(page.locator('#fd-i-media')).toHaveAttribute('aria-selected', 'true');
  await expect(page.locator('#fd-s-0')).toHaveAttribute('aria-selected', 'false');
  await page.goForward();
  await expect(page.locator('#fd-s-0')).toHaveAttribute('aria-selected', 'true');
});

test('다운로드를 기다리는 동안 문구의 점만 독립적으로 움직인다', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  await page.route('**/character/session', () => {});
  await page.route('**/room.glb*', () => {});
  await page.goto('/', {waitUntil:'domcontentloaded'});
  const title = page.locator('#boot-t');
  await expect(title).toHaveText('방을 로딩 중입니다');
  const dots = () => title.evaluate(t => {
    const s = getComputedStyle(t,'::after');
    return [s.animationName, s.clipPath, s.fontSize === getComputedStyle(t).fontSize];
  });
  const start = await dots();
  expect(start[0]).toBe('lw-dots');
  expect(start[2]).toBe(true);
  await expect.poll(dots).not.toEqual(start);
  await page.emulateMedia({ reducedMotion:'reduce' });
  expect((await dots())[0]).toBe('none');
});

test('관리자가 저장한 프로젝트와 새 사진을 표시한다', async ({ page }) => {
  const name = 'upload-12345678-1234-1234-1234-123456789012.jpg';
  await page.route('**/config.js', r => r.fulfill({ contentType: 'application/javascript', body: 'window.SITE_CONFIG={guestbookApi:"https://guest.test"}' }));
  const headers = { 'Access-Control-Allow-Origin': '*' };
  await page.route('https://guest.test/works*', r => r.fulfill({ headers,
    json: [{ sort: 1, slug: 'sample', title: '관리자 수정본', category: '작업', body_md: '소개', images: [name] }] }));
  await page.route('https://guest.test/works/img/*', r => r.fulfill({ headers, contentType: 'image/svg+xml', body: '<svg xmlns="http://www.w3.org/2000/svg"/>' }));
  await page.setViewportSize({width:390,height:844});
  await page.goto('/projects/');
  await page.getByText('관리자 수정본').first().click();
  await page.locator('button[data-id=media]').click();
  await expect(page.locator('.mshot img')).toHaveAttribute('src','https://guest.test/works/img/'+name);
});
