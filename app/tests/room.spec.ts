import { test, expect, type Page } from '@playwright/test';

/* 날씨 요청을 막고 시계를 고정해 결과가 바뀌지 않게 한다. */
const STATES = [
  { name: 'day-clear', q: '?time=day&weather=clear&temp=18&month=5&fx=0' },
  { name: 'sunset-clear', q: '?time=sunset&weather=clear&temp=18&month=5&fx=0' },
  { name: 'night-clear', q: '?time=night&weather=clear&temp=18&month=5&fx=0' },
  { name: 'day-rain', q: '?time=day&weather=rain&temp=12&month=5&fx=0' },
  { name: 'night-snow', q: '?time=night&weather=snow&temp=-3&month=1&fx=0' }
];

async function openRoom(page: Page, q: string): Promise<string[]> {
  const errors: string[] = [];
  page.on('pageerror', e => errors.push(String(e)));
  await page.clock.setFixedTime(new Date('2026-12-17T03:00:00Z'));
  await page.route('**/api.open-meteo.com/**', r => r.abort());
  await page.goto('/' + q);
  await page.waitForFunction(() => (window as unknown as { __roomInfo?: unknown }).__roomInfo !== undefined, undefined, { timeout: 60_000 });
  const info = await page.evaluate(() => (window as unknown as { __roomInfo?: { error?: string } }).__roomInfo);
  expect(info?.error, '방 3D 파일을 불러와야 해요 (npm run models 를 했는지 확인)').toBeUndefined();
  await expect(page.locator('#load')).toHaveText('');
  await page.waitForTimeout(1500);   // 빛이 자리 잡을 때까지 기다린다
  return errors;
}

for (const s of STATES) {
  test('방 화면: ' + s.name, async ({ page }) => {
    const errors = await openRoom(page, s.q);
    await expect(page).toHaveScreenshot(s.name + '.png');
    expect(errors).toEqual([]);
  });
}

test('맥북 확대와 바탕화면 앱', async ({ page }) => {
  const errors = await openRoom(page, STATES[0].q);
  await page.locator('.kb button[data-act="laptop"]').click({ force: true });
  await expect(page.locator('body')).toHaveClass(/oncss/, { timeout: 15_000 });
  await expect(page.locator('#v-home .dk')).toHaveCount(3);
  await expect(page.locator('#wg-clock')).toBeVisible();
  await expect(page.locator('#wg-wx')).toHaveCount(0);                    // 날씨를 받지 못하면 위젯을 만들지 않는다
  await page.waitForTimeout(800);
  await expect(page).toHaveScreenshot('mac-desktop.png');
  for (const app of ['draw', 'guest', 'port']) {
    await page.locator('#v-home [data-go="' + app + '"]').click();
    await expect(page.locator('#v-' + app)).toBeVisible();
    await expect(page.locator('#v-home [data-go="' + app + '"]')).toHaveClass(/on/);
    await expect(page.locator('#mac-t')).toHaveText(/./);
    await page.locator('#v-' + app + ' .wx').click();
    await expect(page.locator('#v-' + app)).toBeHidden();
    await expect(page.locator('#v-home [data-go="' + app + '"]')).not.toHaveClass(/on/);
  }
  await page.keyboard.press('Escape');
  await expect(page.locator('body')).not.toHaveClass(/oncss/, { timeout: 15_000 });
  expect(errors).toEqual([]);
});
