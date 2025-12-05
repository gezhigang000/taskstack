import { defineConfig, devices } from '@playwright/test'

/**
 * Playwright E2E 测试配置
 * 用于测试完整的用户流程
 */
export default defineConfig({
  // 测试文件目录
  testDir: './src/test/e2e',

  // 完全并行运行测试
  fullyParallel: true,

  // CI 环境下禁止重试
  forbidOnly: !!process.env.CI,

  // 失败时重试次数
  retries: process.env.CI ? 2 : 0,

  // 并发执行的测试数量
  workers: process.env.CI ? 1 : undefined,

  // 测试报告配置
  reporter: [
    ['html'],
    ['list'],
  ],

  // 共享配置
  use: {
    // 基础 URL
    baseURL: 'http://localhost:5173',

    // 测试失败时截图
    screenshot: 'only-on-failure',

    // 测试失败时录制视频
    video: 'retain-on-failure',

    // 追踪模式
    trace: 'on-first-retry',
  },

  // 配置不同的浏览器环境
  projects: [
    {
      name: 'chromium',
      use: { ...devices['Desktop Chrome'] },
    },
  ],

  // 开发服务器配置（可选）
  webServer: {
    command: 'npm run dev:renderer',
    url: 'http://localhost:5173',
    reuseExistingServer: !process.env.CI,
    timeout: 120 * 1000,
  },
})
