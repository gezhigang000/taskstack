/**
 * Vitest 测试环境设置
 * 在所有测试运行前执行
 */

import '@testing-library/jest-dom'
import { cleanup } from '@testing-library/react'
import { afterEach, vi } from 'vitest'

// 每个测试后自动清理
afterEach(() => {
  cleanup()
})

// Mock Electron API
global.window = global.window || {}
;(global.window as any).taskstack = {
  // Document API
  document: {
    getAll: vi.fn(),
    getById: vi.fn(),
    create: vi.fn(),
    update: vi.fn(),
    delete: vi.fn(),
    search: vi.fn(),
  },

  // Workspace API
  workspace: {
    getAll: vi.fn(),
    getCurrent: vi.fn(),
    create: vi.fn(),
    update: vi.fn(),
    delete: vi.fn(),
    setCurrent: vi.fn(),
  },

  // Spreadsheet API
  spreadsheet: {
    load: vi.fn(),
    save: vi.fn(),
    export: vi.fn(),
  },

  // LLM API
  llm: {
    chat: vi.fn(),
    getProviders: vi.fn(),
    getCurrentProvider: vi.fn(),
    setCurrentProvider: vi.fn(),
  },

  // Dialog API
  dialog: {
    showOpenDialog: vi.fn(),
    showSaveDialog: vi.fn(),
  },

  // System API
  system: {
    platform: 'darwin',
    version: '1.0.0',
  },
}

// Mock console 方法避免测试输出混乱
global.console = {
  ...console,
  error: vi.fn(),
  warn: vi.fn(),
}
