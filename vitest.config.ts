import { defineConfig } from 'vitest/config'
import react from '@vitejs/plugin-react'
import path from 'path'

export default defineConfig({
  plugins: [react()],
  test: {
    // 使用 jsdom 作为测试环境，模拟浏览器环境
    environment: 'jsdom',

    // 全局设置文件
    setupFiles: ['./src/test/setup.ts'],

    // 全局 API（如 describe, it, expect）无需导入
    globals: true,

    // 覆盖率配置
    coverage: {
      provider: 'v8',
      reporter: ['text', 'json', 'html'],
      exclude: [
        'node_modules/',
        'dist/',
        'src/test/',
        '**/*.test.{ts,tsx}',
        '**/*.spec.{ts,tsx}',
      ],
    },

    // 包含的测试文件模式
    include: ['src/**/*.{test,spec}.{ts,tsx}'],

    // 排除的文件
    exclude: [
      'node_modules',
      'dist',
      '.idea',
      '.git',
      'release',
      'src/test/e2e/**', // 排除 E2E 测试（由 Playwright 运行）
    ],
  },

  resolve: {
    alias: {
      '@': path.resolve(__dirname, './src'),
    },
  },
})
