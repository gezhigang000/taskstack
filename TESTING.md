# TaskStack 测试文档

本项目包含完整的自动化测试套件，涵盖单元测试、组件测试和 E2E 测试。

## 测试框架

- **Vitest**: 用于单元测试和组件测试
- **@testing-library/react**: 用于 React 组件测试
- **Playwright**: 用于端到端（E2E）测试

## 目录结构

```
taskstack/
├── src/
│   ├── main/
│   │   └── services/
│   │       └── __tests__/           # 服务层单元测试
│   │           └── formula-engine.test.ts
│   ├── renderer/
│   │   └── components/
│   │       └── __tests__/           # 组件测试
│   │           └── ChatMessage.test.tsx
│   └── test/
│       ├── setup.ts                 # 测试环境设置
│       └── e2e/                     # E2E 测试
│           └── app.spec.ts
├── vitest.config.ts                 # Vitest 配置
├── playwright.config.ts             # Playwright 配置
└── TESTING.md                       # 本文档
```

## 运行测试

### 单元测试和组件测试

```bash
# 运行所有单元测试和组件测试
npm test

# 运行测试（监听模式）
npm test

# 运行测试（单次）
npm run test:run

# 运行测试并生成覆盖率报告
npm run test:coverage

# 运行测试 UI 界面
npm run test:ui
```

### E2E 测试

```bash
# 运行 E2E 测试
npm run test:e2e

# 运行 E2E 测试（UI 模式）
npm run test:e2e:ui

# 运行 E2E 测试（调试模式）
npm run test:e2e:debug
```

## 测试示例

### 单元测试示例

服务层测试示例（`formula-engine.test.ts`）：

```typescript
describe('FormulaEngine', () => {
  it('SUM - 求和', () => {
    const result = FormulaEngine.evaluate('=SUM(10, 20, 30)', mockContext)
    expect(result.value).toBe(60)
  })
})
```

### 组件测试示例

React 组件测试示例（`ChatMessage.test.tsx`）：

```typescript
describe('ChatMessage', () => {
  it('渲染用户消息', () => {
    const message = { role: 'user', content: 'Hello!' }
    render(<ChatMessage message={message} />)
    expect(screen.getByText('Hello!')).toBeInTheDocument()
  })
})
```

### E2E 测试示例

端到端测试示例（`app.spec.ts`）：

```typescript
test('应用成功启动并显示主窗口', async () => {
  const electronApp = await electron.launch({ args: [...] })
  const window = await electronApp.firstWindow()
  expect(await window.isVisible()).toBe(true)
  await electronApp.close()
})
```

## 编写测试

### 单元测试指南

1. 在 `src/main/services/__tests__/` 或相应服务目录下创建 `*.test.ts` 文件
2. 使用 `describe` 和 `it` 组织测试用例
3. 使用 `beforeEach` 设置测试前置条件
4. 使用 `expect` 进行断言

### 组件测试指南

1. 在组件目录下创建 `__tests__/` 文件夹
2. 创建 `ComponentName.test.tsx` 文件
3. 使用 `@testing-library/react` 的 `render` 和 `screen` API
4. 测试用户交互、渲染结果和状态变化

### E2E 测试指南

1. 在 `src/test/e2e/` 目录下创建 `*.spec.ts` 文件
2. 使用 Playwright API 模拟用户操作
3. 测试完整的用户流程和应用交互
4. 注意：E2E 测试需要先构建应用（`npm run build`）

## 测试覆盖率

生成测试覆盖率报告：

```bash
npm run test:coverage
```

覆盖率报告会生成在 `coverage/` 目录下，包括：
- HTML 报告（可在浏览器中查看）
- JSON 报告（供 CI/CD 使用）
- 文本摘要（在终端显示）

## 持续集成

测试可以集成到 CI/CD 流程中：

```yaml
# GitHub Actions 示例
- name: Run tests
  run: npm run test:run

- name: Run E2E tests
  run: npm run test:e2e
```

## 调试测试

### 调试单元测试

使用 VS Code 调试：

1. 在测试文件中设置断点
2. 使用"JavaScript Debug Terminal"运行 `npm test`
3. 测试会在断点处暂停

### 调试 E2E 测试

```bash
# 使用调试模式运行
npm run test:e2e:debug

# 使用 UI 模式查看测试执行过程
npm run test:e2e:ui
```

## 最佳实践

1. **测试隔离**: 每个测试应该独立运行，不依赖其他测试
2. **测试命名**: 使用清晰的描述性名称，说明测试的内容和预期结果
3. **模拟数据**: 使用 mock 数据和函数，避免依赖外部服务
4. **测试覆盖**: 关注关键业务逻辑和边缘情况
5. **快速反馈**: 单元测试应该快速运行，E2E 测试可以较慢但要全面

## 常见问题

### Q: 测试运行缓慢怎么办？

A:
- 使用 `test.only()` 运行单个测试
- 检查是否有不必要的异步等待
- 考虑并行运行测试

### Q: 组件测试找不到元素？

A:
- 使用 `screen.debug()` 查看渲染的 HTML
- 确认选择器正确
- 使用 `waitFor` 等待异步渲染

### Q: E2E 测试不稳定？

A:
- 增加适当的等待时间
- 使用 `page.waitForLoadState()` 等待页面加载
- 检查选择器是否准确

## 参考资源

- [Vitest 文档](https://vitest.dev/)
- [Testing Library 文档](https://testing-library.com/)
- [Playwright 文档](https://playwright.dev/)
