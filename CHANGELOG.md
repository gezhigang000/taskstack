# CHANGELOG

本文档记录 TaskStack 项目的重要更新和变更。

## [2024-12-11] 电子表格功能增强与Bug修复

### 🎉 新功能

#### 1. Excel/Word 文件自动创建文档功能

当在项目对话中上传 Excel 或 Word 文件时，系统会自动创建对应的文档：

- **Excel 文件** (`.xlsx`, `.xls`) → 自动创建电子表格文档
- **Word 文件** (`.docx`, `.doc`) → 自动创建 Markdown 文档

**实现位置**:
- `src/main/services/workspace-agent.ts:161-208` - `handleUpload()` 方法增强
- `src/main/services/workspace-agent.ts:4236-4281` - `autoCreateSpreadsheetFromExcel()` 新增
- `src/main/services/workspace-agent.ts:4283-4310` - `autoCreateDocumentFromWord()` 新增

**技术细节**:
- 自动检测文件扩展名 (`.xlsx`, `.xls`, `.docx`, `.doc`)
- 使用 `spreadsheetService.importFromExcel()` 直接从 Excel 文件导入
- 自动生成唯一文档名称，避免同名冲突（如 "表格(2)"）
- 创建文档记录并保存到项目目录
- 自动设置为当前工作表格

#### 2. 文档列表自动刷新功能

上传文件后，左侧文档菜单会自动刷新，无需手动刷新页面。

**实现架构** (事件驱动):
```
Backend (Main Process)
  ↓ webContents.send('documents:refresh')
Preload Script
  ↓ ipcRenderer.on('documents:refresh')
Frontend (React)
  ↓ useEffect + onRefresh listener
UI Auto-Refresh
```

**实现位置**:
- `src/main/index.ts:503-520` - IPC handler 添加事件广播
- `src/main/preload.ts:97-101` - 暴露 `onRefresh` API
- `src/renderer/components/WorkspaceView.tsx:230-242` - React 订阅刷新事件

### 🐛 Bug 修复

#### 1. 修复同一对话中多次创建表格失败的问题

**问题描述**:
在同一对话中，只有第一次创建表格成功，后续再创建表格虽然提示成功，但表格不会出现在菜单中。

**根本原因**:
文档列表没有自动刷新，用户看不到新创建的表格。

**解决方案**:
实现了事件驱动的文档列表自动刷新机制（见上方"文档列表自动刷新功能"）。

#### 2. 修复公式计算结果为 0 的问题

**问题描述**:
Excel 表格中的公式如 `=(col_6:0*30)+(col_9:0*25)+(col_11:0*0.25)+(col_12:0*0.2)` 计算结果总是 0。

**根本原因**:
- Excel 导入时，数值被错误地存储为字符串类型 (`type="s"`)
- HyperFormula 引擎在计算时，无法对字符串进行算术运算，返回 0

**解决方案**:

1. **导入端修复** (`src/main/services/spreadsheet-service.ts:384-410`)
   - 检查 Excel 单元格类型 (`cell.t === 'n'`)
   - 对于数字类型，保持为 `number` 而非转换为字符串
   - 对于字符串类型，检查是否为数字字符串并转换
   - 添加详细的调试日志

```typescript
// 类型转换：保留数字类型
if (cell.t === 'n') {
  // Excel数字类型，保持为number
  value = typeof cell.v === 'number' ? cell.v : parseFloat(String(cell.v))
} else if (cell.t === 's' && typeof cell.v === 'string') {
  // Excel字符串类型，检查是否为数字字符串
  const trimmed = cell.v.trim()
  if (trimmed !== '' && !isNaN(Number(trimmed))) {
    // 是有效数字，转换为number
    value = parseFloat(trimmed)
  }
}
```

2. **导出端修复** (`src/main/services/spreadsheet-service.ts:492-506`)
   - 导出到 Excel 时，保留数字类型而非转换为字符串
   - 确保 HyperFormula 计算结果正确写入 Excel

```typescript
// 保留数字类型，不要转换为字符串
if (typeof value === 'number') {
  return value
}
```

**影响范围**:
- 所有 Excel 文件导入/导出
- 所有涉及数值计算的公式

### 🔧 技术改进

#### 1. UUID 生成方式优化

**变更**: 从第三方 `uuid` 包迁移到 Node.js 内置 `crypto.randomUUID()`

**原因**:
- `uuid` 包是 ES Module，在 CommonJS 环境中会报错
- Node.js 15+ 已内置 UUID 生成功能
- 减少依赖，提升稳定性

**实现位置**: `src/main/services/spreadsheet-service.ts:12-16`

```typescript
import crypto from 'crypto'

function uuidv4(): string {
  return crypto.randomUUID()
}
```

#### 2. 增强调试日志

为了方便追踪问题，在关键位置添加了详细的调试日志：

- Excel 导入时的单元格类型和值
- 公式解析和转换过程
- 文档创建流程
- 表格数据保存路径

**日志示例**:
```
[Spreadsheet] ✅ 读取公式: A1 = SUM(B1:B10) -> =SUM(col_1:0..col_1:9)
[Spreadsheet] ❌ 无公式: B1, type=n, value = 123
[Spreadsheet] 🔄 转换数字字符串 "456" -> 456
[WorkspaceAgent] Excel导入完成，行数: 25
[WorkspaceAgent] 表格数据已保存到: /path/to/file.json
```

### 📚 技术架构说明

#### HyperFormula 集成

**引擎**: HyperFormula (GPLv3)
- 无头电子表格引擎，支持 400+ Excel 函数
- 支持复杂公式、跨表引用、循环引用检测
- 自动重新计算依赖关系

**公式格式转换**:
- Excel 格式: `=SUM(A1:A10)`
- 内部格式: `=SUM(col_0:0..col_0:9)` (列key:行索引)

**实现位置**: `src/main/services/spreadsheet-service.ts`

#### 数据类型系统

**单元格数据结构**:
```typescript
{
  key: string          // 列key，如 'col_0'
  type: 'n' | 's'     // n=数字, s=字符串
  value: number | string | boolean
  formula?: string    // 公式字符串（如有）
}
```

**类型转换规则**:
1. Excel `type=n` → JavaScript `number`
2. Excel `type=s` + 数字字符串 → JavaScript `number`
3. Excel `type=s` + 非数字 → JavaScript `string`
4. Excel 公式 → 保留公式字符串 + 计算值

### 🎯 优先级实现进度

- ✅ **P0-1**: 实现同名表格后缀处理
- ✅ 修复公式计算 bug (数值类型转换)
- ✅ 实现 Excel/Word 文件自动创建文档功能
- ✅ 实现文档列表自动刷新功能
- ⏸️ **P0-2**: 实现跨表引用 UI 显示优化 (已取消)
- ⏸️ **P0-3**: 实现表格数据对比功能 (已取消)

### 📝 相关文件列表

**主要修改文件**:
- `src/main/services/spreadsheet-service.ts` - Excel 导入/导出、类型转换
- `src/main/services/workspace-agent.ts` - 自动创建文档、文件处理
- `src/main/index.ts` - IPC handler、事件广播
- `src/main/preload.ts` - API 暴露
- `src/renderer/components/WorkspaceView.tsx` - UI 刷新监听

**测试验证**:
- 手动测试 Excel 导入导出
- 手动测试公式计算
- 手动测试文件上传自动创建
- 手动测试 UI 自动刷新

### 🚀 使用方式

#### 自动创建文档

1. 打开任意项目
2. 点击上传按钮，选择 Excel 或 Word 文件
3. 系统自动创建对应文档，左侧菜单自动刷新

#### 公式计算

1. 创建或导入包含公式的 Excel 文件
2. 公式自动计算并显示结果
3. 支持的公式格式：`=SUM(A1:A10)`, `=A1*30+B1*25` 等

### 🔍 已知问题

无

### 📊 性能优化

- 批量文件解析时添加进度反馈
- Excel 导入时减少不必要的类型转换
- 使用事件驱动而非轮询来刷新 UI

### 🙏 致谢

感谢以下开源项目：
- [HyperFormula](https://github.com/handsontable/hyperformula) - 强大的电子表格引擎
- [xlsx](https://github.com/SheetJS/sheetjs) - Excel 文件解析
- [Electron](https://www.electronjs.org/) - 桌面应用框架

---

## [2024-12-10] 目录批量分析功能

详见 [DIRECTORY_ANALYSIS.md](./DIRECTORY_ANALYSIS.md)

---

## 版本说明

本项目采用日期版本号 `YYYY-MM-DD` 标识每次重要更新。

