# 电子表格功能技术文档

## 目录

1. [架构概览](#架构概览)
2. [HyperFormula 集成](#hyperformula-集成)
3. [数据类型系统](#数据类型系统)
4. [公式引擎](#公式引擎)
5. [Excel 导入导出](#excel-导入导出)
6. [自动创建功能](#自动创建功能)
7. [UI 刷新机制](#ui-刷新机制)
8. [故障排查](#故障排查)

---

## 架构概览

### 核心组件

```
┌─────────────────────────────────────────────────────────┐
│                    Renderer Process                      │
│  ┌─────────────────────────────────────────────────┐   │
│  │          WorkspaceView.tsx                       │   │
│  │  - 表格 UI 渲染                                  │   │
│  │  - 用户交互处理                                  │   │
│  │  - 文档列表自动刷新                              │   │
│  └─────────────────────────────────────────────────┘   │
└─────────────────────────────────────────────────────────┘
                           ↕ IPC (contextBridge)
┌─────────────────────────────────────────────────────────┐
│                     Main Process                         │
│  ┌─────────────────────────────────────────────────┐   │
│  │         WorkspaceAgent                           │   │
│  │  - 文件上传处理                                  │   │
│  │  - 自动创建文档                                  │   │
│  │  - AI 对话管理                                   │   │
│  └─────────────────────────────────────────────────┘   │
│                           ↓                              │
│  ┌─────────────────────────────────────────────────┐   │
│  │       SpreadsheetService                         │   │
│  │  - Excel 导入/导出                               │   │
│  │  - 公式计算 (HyperFormula)                       │   │
│  │  - 数据持久化                                    │   │
│  └─────────────────────────────────────────────────┘   │
└─────────────────────────────────────────────────────────┘
```

### 数据流

#### 1. Excel 导入流程

```
用户上传 Excel 文件
    ↓
file:upload IPC Handler
    ↓
WorkspaceAgent.handleUpload()
    ↓
autoCreateSpreadsheetFromExcel()
    ↓
SpreadsheetService.importFromExcel()
    ↓
读取 Excel 文件 (xlsx library)
    ↓
类型转换 (string → number)
    ↓
公式转换 (Excel → Internal)
    ↓
HyperFormula 引擎计算
    ↓
保存为 JSON 格式
    ↓
发送 documents:refresh 事件
    ↓
前端自动刷新文档列表
```

#### 2. 公式计算流程

```
用户输入公式 "=SUM(A1:A10)"
    ↓
公式格式转换
Excel:   =SUM(A1:A10)
Internal: =SUM(col_0:0..col_0:9)
    ↓
HyperFormula 解析
    ↓
构建依赖图
    ↓
计算结果
    ↓
更新单元格值
    ↓
自动重算依赖单元格
```

---

## HyperFormula 集成

### 引擎初始化

```typescript
// src/main/services/spreadsheet-service.ts
this.engine = HyperFormula.buildEmpty({
  licenseKey: 'gpl-v3',
  // 450+ 内置函数
  functionPlugins: [
    // 数学函数
    SUM, AVERAGE, COUNT, MIN, MAX, ROUND, ABS,
    // 逻辑函数
    IF, AND, OR, NOT,
    // 文本函数
    CONCATENATE, UPPER, LOWER, TRIM,
    // 日期函数
    DATE, TODAY, YEAR, MONTH, DAY,
    // 查找引用
    VLOOKUP, INDEX, MATCH,
    // 统计函数
    MEDIAN, STDEV, VAR,
    // 更多...
  ],
  // 循环引用检测
  maxIterations: 100,
})
```

### 支持的函数类别

| 类别 | 示例函数 | 说明 |
|------|---------|------|
| 数学运算 | SUM, AVERAGE, COUNT, MIN, MAX | 基础统计和聚合 |
| 逻辑判断 | IF, AND, OR, NOT, IFS | 条件判断和逻辑运算 |
| 文本处理 | CONCATENATE, UPPER, LOWER, TRIM, LEN | 字符串操作 |
| 日期时间 | DATE, TODAY, YEAR, MONTH, DAY, NOW | 日期计算 |
| 查找引用 | VLOOKUP, HLOOKUP, INDEX, MATCH | 数据查找 |
| 财务函数 | PMT, PV, FV, RATE, IRR, NPV | 财务计算 |
| 统计分析 | MEDIAN, STDEV, VAR, CORREL | 高级统计 |

### 循环引用检测

HyperFormula 自动检测并报告循环引用：

```typescript
// 示例：A1 = B1, B1 = A1 (循环引用)
try {
  engine.setCellContents({ sheet: 0, col: 0, row: 0 }, '=B1')
  engine.setCellContents({ sheet: 0, col: 1, row: 0 }, '=A1')
} catch (error) {
  // Error: Circular reference detected
}
```

---

## 数据类型系统

### 单元格数据结构

```typescript
interface SpreadsheetCell {
  // Excel 类型标识
  t?: 'n' | 's' | 'b' | 'd' | 'e'
  // n = 数字 (number)
  // s = 字符串 (string)
  // b = 布尔值 (boolean)
  // d = 日期 (date)
  // e = 错误 (error)

  // 单元格值
  v: number | string | boolean | Date

  // 公式（可选）
  f?: string  // 如 "SUM(A1:A10)"

  // 格式化（可选）
  z?: string  // 如 "0.00", "yyyy-mm-dd"
}
```

### 类型转换规则

#### 导入 Excel 时

```typescript
// src/main/services/spreadsheet-service.ts:384-410

if (cell.f) {
  // 优先保留公式
  rowData[col.key] = convertExcelFormulaToInternal('=' + cell.f)
} else {
  let value = cell.v !== undefined ? cell.v : ''

  // 关键：类型转换逻辑
  if (cell.t === 'n') {
    // Excel 数字类型 → JavaScript number
    value = typeof cell.v === 'number' ? cell.v : parseFloat(String(cell.v))
  } else if (cell.t === 's' && typeof cell.v === 'string') {
    // 字符串类型，检查是否为数字字符串
    const trimmed = cell.v.trim()
    if (trimmed !== '' && !isNaN(Number(trimmed))) {
      // "123" → 123 (转为数字)
      value = parseFloat(trimmed)
      console.log(`[Spreadsheet] 🔄 转换数字字符串 "${cell.v}" → ${value}`)
    }
  }

  rowData[col.key] = value
}
```

#### 导出到 Excel 时

```typescript
// src/main/services/spreadsheet-service.ts:492-506

const rowData = spreadsheet.columns.map(c => {
  const value = row[c.key]

  // 公式单元格：先放空，后面通过 cell.f 设置
  if (typeof value === 'string' && value.startsWith('=')) {
    return ''
  }

  // 关键：保留数字类型
  if (typeof value === 'number') {
    return value  // 不转字符串！
  }
  if (typeof value === 'boolean') {
    return value
  }

  return value ?? ''
})
```

### 为什么类型转换很重要？

**问题场景**：
```typescript
// ❌ 错误：数字存为字符串
row = { col_0: "100", col_1: "200" }
formula = "=col_0:0 + col_1:0"
result = 0  // HyperFormula 无法计算字符串相加

// ✅ 正确：数字存为 number
row = { col_0: 100, col_1: 200 }
formula = "=col_0:0 + col_1:0"
result = 300  // 正确计算
```

---

## 公式引擎

### 公式格式转换

#### Excel 格式 → 内部格式

```typescript
// 列名转换映射
const columnMap = {
  'A': 'col_0',
  'B': 'col_1',
  'C': 'col_2',
  // ...
  'Z': 'col_25',
  'AA': 'col_26',
  // ...
}

// 转换示例
convertExcelFormulaToInternal('=SUM(A1:A10)')
// → "=SUM(col_0:0..col_0:9)"

convertExcelFormulaToInternal('=A1*30+B1*25')
// → "=col_0:0*30+col_1:0*25"

convertExcelFormulaToInternal('=IF(C1>100, "High", "Low")')
// → "=IF(col_2:0>100, "High", "Low")"
```

#### 内部格式 → Excel 格式

```typescript
convertInternalFormulaToExcel('=SUM(col_0:0..col_0:9)')
// → "=SUM(A1:A10)"

convertInternalFormulaToExcel('=col_0:0*30+col_1:0*25')
// → "=A1*30+B1*25"
```

### 公式引用语法

| 引用类型 | Excel 格式 | 内部格式 | 说明 |
|---------|-----------|---------|------|
| 单个单元格 | A1 | col_0:0 | 列A，第1行 |
| 区域引用 | A1:A10 | col_0:0..col_0:9 | 列A，第1-10行 |
| 跨列引用 | A1:B10 | col_0:0..col_1:9 | 列A-B，第1-10行 |
| 相对引用 | A1 | col_0:0 | 相对当前位置 |
| 绝对引用 | $A$1 | 暂不支持 | 固定行列 |

### 公式计算优化

#### 依赖图构建

```typescript
// HyperFormula 自动构建依赖关系图
// A1 = 100
// B1 = 200
// C1 = A1 + B1  // 依赖 A1, B1
// D1 = C1 * 2   // 依赖 C1

// 更新 A1 时，自动重算 C1 和 D1
engine.setCellContents({ sheet: 0, col: 0, row: 0 }, 150)
// A1 = 150
// C1 自动更新为 350
// D1 自动更新为 700
```

#### 懒计算（Lazy Evaluation）

```typescript
// HyperFormula 采用懒计算策略
// 只有在需要时才计算公式结果

// 设置公式（不立即计算）
engine.setCellContents({ sheet: 0, col: 0, row: 0 }, '=SUM(B1:B1000)')

// 获取值时才计算
const value = engine.getCellValue({ sheet: 0, col: 0, row: 0 })
```

---

## Excel 导入导出

### 导入流程

```typescript
// src/main/services/spreadsheet-service.ts:importFromExcel()

async importFromExcel(filePath: string): Promise<Spreadsheet> {
  // 1. 读取 Excel 文件
  const workbook = XLSX.readFile(filePath, { cellFormula: true })
  const worksheet = workbook.Sheets[sheetName]

  // 2. 解析单元格范围
  const range = XLSX.utils.decode_range(worksheet['!ref'] || 'A1')

  // 3. 读取表头（第一行）
  const headers = []
  for (let C = range.s.c; C <= range.e.c; C++) {
    const cellAddress = XLSX.utils.encode_cell({ r: 0, c: C })
    const cell = worksheet[cellAddress]
    headers.push(cell?.v?.toString() || `Column${C + 1}`)
  }

  // 4. 读取数据行（第二行开始）
  const rows = []
  for (let R = range.s.r + 1; R <= range.e.r; R++) {
    const rowData = {}
    for (let C = range.s.c; C <= range.e.c; C++) {
      const cellAddress = XLSX.utils.encode_cell({ r: R, c: C })
      const cell = worksheet[cellAddress]

      // 5. 处理公式和值
      if (cell?.f) {
        // 有公式：转换并保存
        rowData[col.key] = convertExcelFormulaToInternal('=' + cell.f)
      } else {
        // 无公式：类型转换后保存
        let value = cell?.v ?? ''
        if (cell?.t === 'n') {
          value = typeof cell.v === 'number' ? cell.v : parseFloat(String(cell.v))
        } else if (cell?.t === 's' && !isNaN(Number(cell.v.trim()))) {
          value = parseFloat(cell.v.trim())
        }
        rowData[col.key] = value
      }
    }
    rows.push(rowData)
  }

  // 6. 使用 HyperFormula 计算公式
  const formattedSpreadsheet = this.getFormattedSpreadsheet(spreadsheet)

  return formattedSpreadsheet
}
```

### 导出流程

```typescript
// src/main/services/spreadsheet-service.ts:exportToExcel()

async exportToExcel(spreadsheet: Spreadsheet): Promise<string> {
  // 1. 构建表头
  const headers = spreadsheet.columns.map(c => c.name || c.key)

  // 2. 构建数据行
  const data = []
  for (const row of spreadsheet.rows) {
    const rowData = spreadsheet.columns.map(c => {
      const value = row[c.key]

      // 公式单元格先放空
      if (typeof value === 'string' && value.startsWith('=')) {
        return ''
      }

      // 保留类型
      if (typeof value === 'number') return value
      if (typeof value === 'boolean') return value
      return value ?? ''
    })
    data.push(rowData)
  }

  // 3. 创建工作表
  const worksheet = XLSX.utils.aoa_to_sheet([headers, ...data])

  // 4. 设置公式
  for (let R = 0; R < spreadsheet.rows.length; R++) {
    for (let C = 0; C < spreadsheet.columns.length; C++) {
      const value = spreadsheet.rows[R][spreadsheet.columns[C].key]
      if (typeof value === 'string' && value.startsWith('=')) {
        const cellAddress = XLSX.utils.encode_cell({ r: R + 1, c: C })
        const excelFormula = convertInternalFormulaToExcel(value)
        worksheet[cellAddress] = {
          f: excelFormula.substring(1),  // 移除 '='
          t: 'n',
        }
      }
    }
  }

  // 5. 创建工作簿并保存
  const workbook = XLSX.utils.book_new()
  XLSX.utils.book_append_sheet(workbook, worksheet, sheetName)
  XLSX.writeFile(workbook, tempFilePath)

  return tempFilePath
}
```

### 支持的 Excel 特性

| 特性 | 支持状态 | 说明 |
|-----|---------|------|
| ✅ 数值 | 完全支持 | 保留数字类型 |
| ✅ 文本 | 完全支持 | 字符串值 |
| ✅ 布尔值 | 完全支持 | TRUE/FALSE |
| ✅ 公式 | 完全支持 | 450+ 函数 |
| ✅ 日期 | 部分支持 | 转为数值 |
| ⚠️ 格式化 | 部分支持 | 基础格式 |
| ❌ 图表 | 不支持 | 仅数据 |
| ❌ 宏 | 不支持 | 安全考虑 |
| ❌ 合并单元格 | 不支持 | 计划中 |

---

## 自动创建功能

### 功能概述

当用户上传 Excel 或 Word 文件时，系统自动创建对应的文档：

- **Excel** → 电子表格文档
- **Word** → Markdown 文档

### 实现细节

#### 文件上传处理

```typescript
// src/main/services/workspace-agent.ts:handleUpload()

async handleUpload(filePath: string, originalName: string): Promise<{
  id: string
  type: string
  summary: string
}> {
  // 1. 解析文件
  const parsed = await this.documentParser.parse(filePath)

  // 2. 检测文件类型
  const ext = path.extname(originalName).toLowerCase()
  const baseName = path.basename(originalName, ext)

  // 3. 根据类型自动创建文档
  if (this.context.currentProjectId) {
    try {
      if (parsed.type === 'excel' && (ext === '.xlsx' || ext === '.xls')) {
        // Excel → 创建电子表格
        await this.autoCreateSpreadsheetFromExcel(filePath, baseName, parsed)
        autoCreateMessage = '\n✅ 已自动创建电子表格'
      } else if (parsed.type === 'word' && (ext === '.docx' || ext === '.doc')) {
        // Word → 创建 Markdown 文档
        await this.autoCreateDocumentFromWord(baseName, parsed)
        autoCreateMessage = '\n✅ 已自动创建Markdown文档'
      }
    } catch (error: any) {
      autoCreateMessage = `\n⚠️ 自动创建文档失败: ${error.message}`
    }
  }

  return { id, type: parsed.type, summary: `已上传 ${originalName}${autoCreateMessage}` }
}
```

#### Excel 自动创建

```typescript
// src/main/services/workspace-agent.ts:autoCreateSpreadsheetFromExcel()

private async autoCreateSpreadsheetFromExcel(
  filePath: string,
  baseName: string,
  _parsed: any
): Promise<void> {
  console.log(`[WorkspaceAgent] 开始自动创建电子表格，文件: ${filePath}`)

  // 1. 从 Excel 文件导入
  const spreadsheet = await this.spreadsheetService.importFromExcel(filePath)
  console.log(`[WorkspaceAgent] Excel导入完成，行数: ${spreadsheet.rows.length}`)

  // 2. 生成唯一名称（避免同名冲突）
  const existingDocs = await this.projectService.listDocuments(
    this.context.currentProjectId!
  )
  const finalName = this.generateUniqueName(
    baseName,
    existingDocs.filter(d => d.type === 'spreadsheet')
  )
  console.log(`[WorkspaceAgent] 最终名称: ${finalName}`)

  // 3. 创建文档记录
  const doc = await this.projectService.createDocument(
    this.context.currentProjectId!,
    finalName,
    'spreadsheet'
  )
  console.log(`[WorkspaceAgent] 文档记录已创建，ID: ${doc.id}`)

  // 4. 保存表格数据
  spreadsheet.metadata = { ...spreadsheet.metadata, name: finalName }
  await this.spreadsheetService.saveSpreadsheet(spreadsheet, doc.filePath)
  console.log(`[WorkspaceAgent] 表格数据已保存到: ${doc.filePath}`)

  // 5. 设置为当前表格
  this.context.currentDocumentId = doc.id
  this.context.currentSpreadsheet = spreadsheet

  console.log(`[WorkspaceAgent] 自动创建电子表格完成: ${finalName}`)
}
```

#### 同名处理逻辑

```typescript
// src/main/services/workspace-agent.ts:generateUniqueName()

private generateUniqueName(baseName: string, existingDocs: any[]): string {
  const existingNames = new Set(existingDocs.map(d => d.name))

  // 如果不存在同名，直接返回
  if (!existingNames.has(baseName)) {
    return baseName
  }

  // 存在同名，添加后缀
  let counter = 2
  let newName = `${baseName}(${counter})`

  while (existingNames.has(newName)) {
    counter++
    newName = `${baseName}(${counter})`
  }

  console.log(`[WorkspaceAgent] 检测到同名，重命名: ${baseName} → ${newName}`)
  return newName
}
```

---

## UI 刷新机制

### 事件驱动架构

```
Backend (Main Process)
  ↓ 执行操作（如上传文件）
  ↓ webContents.send('documents:refresh')
  ↓
Preload Script
  ↓ ipcRenderer.on('documents:refresh', handler)
  ↓ 调用回调函数
  ↓
Frontend (React)
  ↓ useEffect 监听事件
  ↓ 触发 loadDocuments()
  ↓ 刷新文档列表
```

### 实现代码

#### Backend: 发送事件

```typescript
// src/main/index.ts:503-520

ipcMain.handle('file:upload', async (_event, filePath) => {
  const result = await workspaceAgent.handleUpload(destPath, fileName)

  // 通知前端刷新文档列表
  mainWindow?.webContents.send('documents:refresh')

  return result
})
```

#### Preload: 暴露监听 API

```typescript
// src/main/preload.ts:97-101

const documentAPI = {
  // ... 其他方法
  onRefresh: (callback: () => void) => {
    const listener = () => callback()
    ipcRenderer.on('documents:refresh', listener)
    // 返回取消订阅函数
    return () => ipcRenderer.removeListener('documents:refresh', listener)
  },
}
```

#### Frontend: 订阅事件

```typescript
// src/renderer/components/WorkspaceView.tsx:230-242

// 监听文档刷新事件
useEffect(() => {
  const unsubscribe = window.taskstack.document.onRefresh(() => {
    // 当收到刷新事件时，重新加载文档列表
    if (currentProject) {
      loadDocuments(currentProject.id)
    }
  })

  // 组件卸载时取消订阅
  return () => {
    unsubscribe()
  }
}, [currentProject])
```

### 其他触发刷新的场景

可以在以下场景触发刷新：

```typescript
// 创建文档后
mainWindow?.webContents.send('documents:refresh')

// 删除文档后
mainWindow?.webContents.send('documents:refresh')

// 重命名文档后
mainWindow?.webContents.send('documents:refresh')

// 移动文档后
mainWindow?.webContents.send('documents:refresh')
```

---

## 故障排查

### 问题 1: 公式计算结果为 0

**现象**:
```typescript
公式: =A1*30+B1*25
A1 = 100, B1 = 200
结果: 0 (期望: 8000)
```

**原因**: 数值被存储为字符串

**检查方法**:
```typescript
console.log(typeof row.col_0)  // "string" ❌ 应该是 "number"
```

**解决方案**: 确保 Excel 导入时正确转换类型（已修复）

### 问题 2: 同名表格无法创建

**现象**: 上传同名 Excel 文件时，提示创建成功但看不到表格

**原因**: 没有自动添加后缀，文档被覆盖

**解决方案**: 使用 `generateUniqueName()` 自动添加后缀（已修复）

### 问题 3: 文档列表不刷新

**现象**: 上传文件后，左侧菜单不显示新文档

**原因**: 前端没有监听刷新事件

**解决方案**: 实现事件驱动的自动刷新机制（已修复）

### 问题 4: 公式引用错误

**现象**:
```typescript
公式: =SUM(A1:A10)
错误: Invalid reference
```

**原因**: 公式格式转换错误

**检查方法**:
```typescript
console.log(convertExcelFormulaToInternal('=SUM(A1:A10)'))
// 应该输出: "=SUM(col_0:0..col_0:9)"
```

**解决方案**: 检查公式转换逻辑

### 调试技巧

#### 启用详细日志

```typescript
// 在 SpreadsheetService 中已添加大量日志
console.log(`[Spreadsheet] ✅ 读取公式: ${cellAddress} = ${cell.f}`)
console.log(`[Spreadsheet] ❌ 无公式: ${cellAddress}, type=${cell.t}, value =`, value)
console.log(`[Spreadsheet] 🔄 转换数字字符串 "${cell.v}" -> ${value}`)
```

#### 检查 HyperFormula 状态

```typescript
// 获取所有公式
const formulas = this.engine.getAllFormulas()
console.log('所有公式:', formulas)

// 获取单元格值
const value = this.engine.getCellValue({ sheet: 0, col: 0, row: 0 })
console.log('单元格值:', value)

// 检查循环引用
const hasCircularRef = this.engine.hasCircularReference()
console.log('是否有循环引用:', hasCircularRef)
```

#### 验证数据类型

```typescript
// 检查行数据
console.log('行数据:', spreadsheet.rows[0])
console.log('列0类型:', typeof spreadsheet.rows[0].col_0)  // 应该是 "number"

// 检查 HyperFormula 接收的数据
const sheetData = this.engine.getSheetSerialized(0)
console.log('HyperFormula 数据:', sheetData)
```

---

## 性能优化

### 大文件处理

```typescript
// 分批处理大型 Excel 文件
const BATCH_SIZE = 1000

for (let i = 0; i < rows.length; i += BATCH_SIZE) {
  const batch = rows.slice(i, i + BATCH_SIZE)
  await processBatch(batch)
}
```

### 懒加载

```typescript
// 只加载可见区域的数据
const visibleRows = spreadsheet.rows.slice(startIndex, endIndex)
```

### 缓存计算结果

```typescript
// HyperFormula 自动缓存计算结果
// 只有依赖变化时才重新计算
```

---

## 测试建议

### 单元测试

```typescript
// src/main/services/__tests__/spreadsheet-service.test.ts

describe('SpreadsheetService', () => {
  it('should convert Excel formula to internal format', () => {
    const result = convertExcelFormulaToInternal('=SUM(A1:A10)')
    expect(result).toBe('=SUM(col_0:0..col_0:9)')
  })

  it('should preserve number types on import', async () => {
    const spreadsheet = await service.importFromExcel('test.xlsx')
    expect(typeof spreadsheet.rows[0].col_0).toBe('number')
  })
})
```

### 集成测试

```typescript
// 测试完整的导入导出流程
it('should import and export Excel without data loss', async () => {
  const original = await service.importFromExcel('input.xlsx')
  const exportPath = await service.exportToExcel(original)
  const reimported = await service.importFromExcel(exportPath)

  expect(reimported).toEqual(original)
})
```

### E2E 测试

```typescript
// 测试用户完整流程
test('user can upload Excel and create spreadsheet', async ({ page }) => {
  await page.click('[data-testid="upload-button"]')
  await page.setInputFiles('input[type="file"]', 'test.xlsx')
  await page.waitForSelector('[data-testid="spreadsheet-created"]')

  const docList = await page.textContent('[data-testid="document-list"]')
  expect(docList).toContain('test')
})
```

---

## 相关资源

- [HyperFormula 官方文档](https://hyperformula.handsontable.com/)
- [xlsx 库文档](https://docs.sheetjs.com/)
- [Electron IPC 通信](https://www.electronjs.org/docs/latest/tutorial/ipc)
- [项目 CHANGELOG](../CHANGELOG.md)

---

## 更新日志

- **2024-12-11**: 初始版本，包含架构概览、类型系统、公式引擎、导入导出、自动创建和 UI 刷新
