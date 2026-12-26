import { defineConfig, devices } from "@playwright/test";

const iphoneViewport = { width: 390, height: 844 };

export default defineConfig({
  testDir: "tests/e2e",
  use: {
    baseURL: "http://localhost:3000",
    viewport: iphoneViewport,
    deviceScaleFactor: 3,
    isMobile: true,
    hasTouch: true,
  },
  webServer: {
    command: "npm run dev",
    port: 3000,
    reuseExistingServer: true,
  },
  projects: [
    {
      name: "iphone-light",
      use: {
        defaultBrowserType: "chromium",
        viewport: iphoneViewport,
        deviceScaleFactor: 3,
        isMobile: true,
        hasTouch: true,
        colorScheme: "light",
      },
    },
    {
      name: "iphone-dark",
      use: {
        defaultBrowserType: "chromium",
        viewport: iphoneViewport,
        deviceScaleFactor: 3,
        isMobile: true,
        hasTouch: true,
        colorScheme: "dark",
      },
    },
    { name: "android", use: { ...devices["Pixel 7"] } },
  ],
});
