import { defineConfig, devices } from '@playwright/test';

/* 처음 한 번: npx playwright install chromium webkit, npm run models, npm run test:screens:update (기준 그림 생성).
   그 뒤로는 npm run test:screens */
export default defineConfig({
  testDir: './tests',
  timeout: 90_000,
  fullyParallel: true,
  retries: 0,
  reporter: [['list'], ['html', { open: 'never' }]],
  // 아바타가 조금씩 움직이므로 작은 픽셀 차이는 허용한다
  expect: { toHaveScreenshot: { maxDiffPixelRatio: 0.04, animations: 'disabled' } },
  use: { baseURL: 'http://localhost:4173', trace: 'retain-on-failure', timezoneId: 'Asia/Seoul', locale: 'ko-KR' },
  webServer: { command: 'npm run build && npm run preview', url: 'http://localhost:4173', reuseExistingServer: true, timeout: 120_000 },
  projects: [
    { name: 'desktop', use: { ...devices['Desktop Chrome'], viewport: { width: 1280, height: 900 } } },
    { name: 'iphone', use: { ...devices['iPhone 14'] } }
  ]
});
