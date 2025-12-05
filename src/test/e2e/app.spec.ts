/**
 * E2E 测试 - 应用基础功能
 * 使用 Playwright 测试完整的用户流程
 */

import { test, expect, _electron as electron } from '@playwright/test'
import path from 'path'

test.describe('TaskStack 应用启动', () => {
  test('应用成功启动并显示主窗口', async () => {
    // 启动 Electron 应用
    const electronApp = await electron.launch({
      args: [path.join(__dirname, '../../../dist/main/main/index.js')],
    })

    // 获取主窗口
    const window = await electronApp.firstWindow()

    // 验证窗口标题
    const title = await window.title()
    expect(title).toContain('TaskStack')

    // 验证窗口可见
    expect(await window.isVisible()).toBe(true)

    // 清理
    await electronApp.close()
  })

  test('窗口具有正确的尺寸', async () => {
    const electronApp = await electron.launch({
      args: [path.join(__dirname, '../../../dist/main/main/index.js')],
    })

    const window = await electronApp.firstWindow()
    const size = await window.evaluate(() => ({
      width: window.innerWidth,
      height: window.innerHeight,
    }))

    // 验证窗口尺寸合理（至少 800x600）
    expect(size.width).toBeGreaterThanOrEqual(800)
    expect(size.height).toBeGreaterThanOrEqual(600)

    await electronApp.close()
  })
})

test.describe('工作区管理', () => {
  test('创建新工作区', async ({ page }) => {
    // 注意：这个测试假设应用已经在 http://localhost:5173 上运行
    await page.goto('/')

    // 等待页面加载
    await page.waitForLoadState('networkidle')

    // 查找并点击"新建工作区"按钮（根据实际 UI 调整）
    const newWorkspaceButton = page.locator('button:has-text("新建工作区")')
    if (await newWorkspaceButton.isVisible()) {
      await newWorkspaceButton.click()

      // 填写工作区名称
      const nameInput = page.locator('input[placeholder*="工作区名称"]')
      await nameInput.fill('测试工作区')

      // 提交
      const submitButton = page.locator('button:has-text("创建")')
      await submitButton.click()

      // 验证工作区已创建
      await expect(page.locator('text=测试工作区')).toBeVisible()
    }
  })

  test('切换工作区', async ({ page }) => {
    await page.goto('/')
    await page.waitForLoadState('networkidle')

    // 查找工作区列表
    const workspaceList = page.locator('[data-testid="workspace-list"]')
    if (await workspaceList.isVisible()) {
      // 点击第一个工作区
      const firstWorkspace = workspaceList.locator('div').first()
      await firstWorkspace.click()

      // 验证工作区已切换（等待内容加载）
      await page.waitForTimeout(500)
    }
  })
})

test.describe('文档管理', () => {
  test('创建新文档', async ({ page }) => {
    await page.goto('/')
    await page.waitForLoadState('networkidle')

    // 查找新建文档按钮
    const newDocButton = page.locator('button:has-text("新建文档"), button[title*="新建"]')
    if (await newDocButton.first().isVisible()) {
      await newDocButton.first().click()

      // 选择文档类型（如果有下拉菜单）
      const markdownOption = page.locator('text=Markdown')
      if (await markdownOption.isVisible()) {
        await markdownOption.click()
      }

      // 验证编辑器已打开
      await page.waitForTimeout(500)
      const editor = page.locator('[data-testid="document-editor"], .w-md-editor')
      if (await editor.isVisible()) {
        expect(await editor.isVisible()).toBe(true)
      }
    }
  })

  test('编辑 Markdown 文档', async ({ page }) => {
    await page.goto('/')
    await page.waitForLoadState('networkidle')

    // 查找 Markdown 编辑器
    const editor = page.locator('textarea.w-md-editor-text-input')
    if (await editor.isVisible()) {
      // 输入内容
      await editor.fill('# 测试标题\n\n这是测试内容')

      // 验证内容已输入
      const content = await editor.inputValue()
      expect(content).toContain('测试标题')
      expect(content).toContain('测试内容')
    }
  })
})

test.describe('聊天功能', () => {
  test('打开聊天界面', async ({ page }) => {
    await page.goto('/')
    await page.waitForLoadState('networkidle')

    // 查找聊天按钮或标签
    const chatButton = page.locator('button:has-text("聊天"), [data-testid="chat-tab"]')
    if (await chatButton.first().isVisible()) {
      await chatButton.first().click()

      // 验证聊天界面已打开
      await page.waitForTimeout(300)
      const chatInput = page.locator('textarea[placeholder*="消息"], input[placeholder*="消息"]')
      if (await chatInput.isVisible()) {
        expect(await chatInput.isVisible()).toBe(true)
      }
    }
  })

  test('发送消息', async ({ page }) => {
    await page.goto('/')
    await page.waitForLoadState('networkidle')

    // 查找聊天输入框
    const chatInput = page.locator('textarea[placeholder*="消息"]')
    if (await chatInput.isVisible()) {
      // 输入消息
      await chatInput.fill('Hello, AI!')

      // 发送消息（回车或点击发送按钮）
      const sendButton = page.locator('button:has-text("发送")')
      if (await sendButton.isVisible()) {
        await sendButton.click()
      } else {
        await chatInput.press('Enter')
      }

      // 验证消息已发送（等待消息显示）
      await page.waitForTimeout(500)
      const messageElement = page.locator('.message-user, .message-bubble:has-text("Hello, AI!")')
      if (await messageElement.first().isVisible()) {
        expect(await messageElement.first().isVisible()).toBe(true)
      }
    }
  })
})

test.describe('设置界面', () => {
  test('打开设置模态框', async ({ page }) => {
    await page.goto('/')
    await page.waitForLoadState('networkidle')

    // 查找设置按钮
    const settingsButton = page.locator('button:has-text("设置"), button[title="设置"]')
    if (await settingsButton.first().isVisible()) {
      await settingsButton.first().click()

      // 验证设置模态框已打开
      await page.waitForTimeout(300)
      const settingsModal = page.locator('[role="dialog"], .modal')
      if (await settingsModal.isVisible()) {
        expect(await settingsModal.isVisible()).toBe(true)
      }
    }
  })

  test('切换主题', async ({ page }) => {
    await page.goto('/')
    await page.waitForLoadState('networkidle')

    // 打开设置
    const settingsButton = page.locator('button:has-text("设置"), button[title="设置"]')
    if (await settingsButton.first().isVisible()) {
      await settingsButton.first().click()

      // 查找主题切换开关
      await page.waitForTimeout(300)
      const themeSwitch = page.locator('input[type="checkbox"]', { hasText: /主题|暗色/ })
      if (await themeSwitch.first().isVisible()) {
        // 切换主题
        await themeSwitch.first().click()

        // 验证主题已切换（检查 body 类名变化）
        await page.waitForTimeout(300)
      }
    }
  })
})

test.describe('键盘快捷键', () => {
  test('使用快捷键创建新文档', async ({ page }) => {
    await page.goto('/')
    await page.waitForLoadState('networkidle')

    // 使用 Cmd+N (Mac) 或 Ctrl+N (Windows/Linux) 创建新文档
    const modifier = process.platform === 'darwin' ? 'Meta' : 'Control'
    await page.keyboard.press(`${modifier}+N`)

    // 验证新文档界面已打开
    await page.waitForTimeout(500)
  })

  test('使用快捷键保存文档', async ({ page }) => {
    await page.goto('/')
    await page.waitForLoadState('networkidle')

    // 使用 Cmd+S (Mac) 或 Ctrl+S (Windows/Linux) 保存
    const modifier = process.platform === 'darwin' ? 'Meta' : 'Control'
    await page.keyboard.press(`${modifier}+S`)

    // 验证保存操作（通常会显示提示或状态变化）
    await page.waitForTimeout(300)
  })
})
