import { defineConfig, devices } from '@playwright/test'

// Set BROWSERS=chromium (or a comma separated list) to only run some of them
const only = process.env.BROWSERS?.split(',')
// Computers without a graphics card need these to do 3D in software
const args = ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist']
const chromium = { launchOptions: { args, executablePath: process.env.CHROMIUM_PATH } }

export default defineConfig({
  testDir: 'tests', testMatch: '*.spec.ts',
  timeout: 120_000, expect: { timeout: 30_000 },
  workers: process.env.CI ? 2 : 3, retries: 0, reporter: [['list']],
  use: { baseURL: 'http://localhost:4173', trace: 'off' },
  webServer: { command: 'npx vite preview --port 4173 --strictPort', url: 'http://localhost:4173', reuseExistingServer: true },
  projects: [
    { name: 'chromium', use: { ...devices['Desktop Chrome'], ...chromium } },
    { name: 'phone', use: { ...devices['Pixel 7'], deviceScaleFactor: 1, ...chromium } },
    { name: 'firefox', use: { ...devices['Desktop Firefox'], launchOptions: { firefoxUserPrefs: { 'webgl.force-enabled': true } } } },
    { name: 'webkit', use: { ...devices['Desktop Safari'], deviceScaleFactor: 1 } },
  ].filter((p) => !only || only.includes(p.name)),
})
