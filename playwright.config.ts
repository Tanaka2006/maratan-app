import { defineConfig, devices } from "@playwright/test";

// 画面の動きを確かめる E2E テスト（e2e/）。ビルド済みのアプリを起動して、ブラウザで操作する。
// 外部 API のキーがない状態で動かすので、寄り道探しなどは「使えないときの表示」を確かめる。
//   npm run build && npm run test:e2e
const port = Number(process.env.E2E_PORT ?? 3210);

export default defineConfig({
  testDir: "e2e",
  timeout: 30_000,
  retries: process.env.CI ? 1 : 0,
  reporter: process.env.CI ? [["github"], ["list"]] : "list",
  use: {
    baseURL: `http://localhost:${port}`,
    locale: "ja-JP",
    timezoneId: "Asia/Tokyo",
    trace: "retain-on-failure",
    // ブラウザを自分で用意している環境では E2E_CHROME_PATH で指定できる
    launchOptions: process.env.E2E_CHROME_PATH ? { executablePath: process.env.E2E_CHROME_PATH } : undefined,
  },
  projects: [
    { name: "desktop", use: { ...devices["Desktop Chrome"] } },
    { name: "mobile", use: { ...devices["Pixel 7"] } },
  ],
  webServer: {
    command: `npx next start -p ${port}`,
    port,
    reuseExistingServer: !process.env.CI,
    // 外部 API のキーを渡さない（本番のキーで課金されないように）
    env: { GOOGLE_PLACES_API_KEY: "", GOOGLE_ROUTES_API_KEY: "", GEMINI_API_KEY: "" },
  },
});
