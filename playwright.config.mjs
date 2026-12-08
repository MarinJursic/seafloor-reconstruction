import { defineConfig } from "@playwright/test";
export default defineConfig({
  testDir: "./tests",
  testMatch: "**/*.spec.mjs",
  workers: 1,
  timeout: 45000,
  use: {
    baseURL: "http://127.0.0.1:4387",
    viewport: { width: 1440, height: 900 },
    channel: process.env.CHROME_CHANNEL || undefined,
    launchOptions: { args: ["--enable-unsafe-swiftshader"] },
  },
  webServer: {
    command: "npm run dev",
    url: "http://127.0.0.1:4387",
    env: { PORT: "4387" },
    reuseExistingServer: false,
  },
});
