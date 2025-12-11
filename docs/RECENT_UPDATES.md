# 近期更新快速参考

> 最后更新: 2024-12-11

## 快速导航

- [新功能](#新功能)
- [Bug 修复](#bug-修复)
- [使用示例](#使用示例)
- [技术细节](#技术细节)
- [故障排查](#故障排查)

---

## 新功能

### 1️⃣ Excel/Word 文件自动创建文档

**功能描述**:
上传文件后自动创建对应的文档类型，无需手动操作。

**支持的转换**:
- `.xlsx`, `.xls` → 电子表格文档
- `.docx`, `.doc` → Markdown 文档

**使用方式**:
1. 打开任意项目
2. 点击上传按钮
3. 选择 Excel 或 Word 文件
4. ✨ 系统自动创建文档并刷新列表

**技术实现**: `src/main/services/workspace-agent.ts:autoCreateSpreadsheetFromExcel()`

---

### 2️⃣ HyperFormula 公式引擎集成

**功能描述**:
集成 HyperFormula 引擎，支持 450+ Excel 函数的公式计算。

**支持的函数类别**:
- 数学: `SUM`, `AVERAGE`, `COUNT`, `MIN`, `MAX`, `ROUND`, `ABS`
- 逻辑: `IF`, `AND`, `OR`, `NOT`, `IFS`
- 文本: `CONCATENATE`, `UPPER`, `LOWER`, `TRIM`, `LEN`
- 日期: `DATE`, `TODAY`, `YEAR`, `MONTH`, `DAY`
- 查找: `VLOOKUP`, `HLOOKUP`, `INDEX`, `MATCH`
- 统计: `MEDIAN`, `STDEV`, `VAR`, `CORREL`
- 财务: `PMT`, `PV`, `FV`, `RATE`, `IRR`, `NPV`

**示例公式**:
```excel
=SUM(A1:A10)                    # 求和
=AVERAGE(B1:B20)                # 平均值
=IF(C1>100, "High", "Low")      # 条件判断
=A1*30+B1*25                    # 算术运算
=VLOOKUP(E2, A1:C10, 3, FALSE)  # 查找
```

**技术实现**: `src/main/services/spreadsheet-service.ts`

---

### 3️⃣ 文档列表自动刷新

**功能描述**:
文件上传、文档创建等操作后，左侧文档列表自动刷新，无需手动刷新页面。

**触发场景**:
- ✅ 上传文件
- ✅ 创建文档
- ✅ 删除文档
- ✅ 重命名文档

**技术实现**:
采用事件驱动架构:
```
Backend → webContents.send('documents:refresh')
  ↓
Preload → ipcRenderer.on('documents:refresh')
  ↓
Frontend → useEffect 监听 → 重新加载文档列表
```

**代码位置**:
- Backend: `src/main/index.ts:503-520`
- Preload: `src/main/preload.ts:97-101`
- Frontend: `src/renderer/components/WorkspaceView.tsx:230-242`

---

### 4️⃣ 同名文档智能处理

**功能描述**:
上传同名文件时，自动添加后缀避免覆盖。

**命名规则**:
```
原文件: 销售数据.xlsx
第一次: 销售数据
第二次: 销售数据(2)
第三次: 销售数据(3)
...
```

**技术实现**: `src/main/services/workspace-agent.ts:generateUniqueName()`

---

## Bug 修复

### 🐛 修复 1: 公式计算结果为 0

**问题描述**:
```
公式: =(col_6:0*30)+(col_9:0*25)+(col_11:0*0.25)+(col_12:0*0.2)
数据: col_6:0 = 100, col_9:0 = 200, col_11:0 = 50, col_12:0 = 30
期望结果: 100*30 + 200*25 + 50*0.25 + 30*0.2 = 8018.5
实际结果: 0 ❌
```

**根本原因**:
Excel 导入时，数值被错误地存储为字符串类型 (`"100"` 而非 `100`)，HyperFormula 无法对字符串进行算术运算。

**解决方案**:
1. **导入端**: 检查 Excel 单元格类型，将数字类型保持为 `number`
2. **导出端**: 导出时保留数字类型，不转换为字符串

**修复位置**:
- `src/main/services/spreadsheet-service.ts:384-410` (导入)
- `src/main/services/spreadsheet-service.ts:492-506` (导出)

**验证方法**:
```typescript
// 检查数据类型
console.log(typeof spreadsheet.rows[0].col_0)  // 应该是 "number"
```

---

### 🐛 修复 2: 同一对话中多次创建表格失败

**问题描述**:
在同一对话中，第一次创建表格成功，后续创建虽然提示成功，但表格不出现在菜单中。

**根本原因**:
文档列表没有自动刷新，用户看不到新创建的表格。

**解决方案**:
实现事件驱动的自动刷新机制（见上方"文档列表自动刷新"功能）。

---

### 🐛 修复 3: UUID 导入错误

**问题描述**:
```
Error [ERR_REQUIRE_ESM]: require() of ES Module .../uuid/...
```

**原因**:
`uuid` 包是 ES Module，在 CommonJS 环境中无法使用 `require()` 导入。

**解决方案**:
使用 Node.js 内置的 `crypto.randomUUID()` 替代第三方 `uuid` 包。

**修复代码**:
```typescript
// Before
import { v4 as uuidv4 } from 'uuid'

// After
import crypto from 'crypto'
function uuidv4(): string {
  return crypto.randomUUID()
}
```

**修复位置**: `src/main/services/spreadsheet-service.ts:12-16`

---

## 使用示例

### 示例 1: 上传 Excel 并自动创建表格

```
1. 打开项目 "销售分析"
2. 点击上传按钮
3. 选择文件 "2024年销售数据.xlsx"
4. ✅ 系统自动:
   - 解析 Excel 文件
   - 创建电子表格文档 "2024年销售数据"
   - 导入数据和公式
   - 刷新文档列表
5. 在左侧菜单看到新创建的表格
```

---

### 示例 2: 使用公式计算

**场景**: 计算加权总分

**步骤**:
1. 创建表格，包含以下列:
   - `成绩1` (col_0)
   - `成绩2` (col_1)
   - `成绩3` (col_2)
   - `总分` (col_3)

2. 在总分列输入公式:
   ```
   =col_0:0*0.3+col_1:0*0.5+col_2:0*0.2
   ```

3. 公式自动计算结果:
   ```
   成绩1: 80, 成绩2: 90, 成绩3: 85
   总分: 80*0.3 + 90*0.5 + 85*0.2 = 86
   ```

---

### 示例 3: 同名文件上传

```
第一次上传 "月度报告.xlsx":
  → 创建文档 "月度报告"

第二次上传 "月度报告.xlsx":
  → 创建文档 "月度报告(2)"  ✅ 自动去重

第三次上传 "月度报告.xlsx":
  → 创建文档 "月度报告(3)"  ✅ 继续去重
```

---

## 技术细节

### 数据类型转换逻辑

```typescript
// Excel 导入时
if (cell.t === 'n') {
  // Excel 数字类型 → JavaScript number
  value = typeof cell.v === 'number' ? cell.v : parseFloat(String(cell.v))
} else if (cell.t === 's' && typeof cell.v === 'string') {
  // 字符串类型，检查是否为数字字符串
  const trimmed = cell.v.trim()
  if (trimmed !== '' && !isNaN(Number(trimmed))) {
    // "123" → 123
    value = parseFloat(trimmed)
  }
}
```

### 公式格式转换

```typescript
// Excel 格式 → 内部格式
convertExcelFormulaToInternal('=SUM(A1:A10)')
// → "=SUM(col_0:0..col_0:9)"

convertExcelFormulaToInternal('=A1*30+B1*25')
// → "=col_0:0*30+col_1:0*25"
```

### 事件驱动刷新

```typescript
// Backend
mainWindow?.webContents.send('documents:refresh')

// Preload
onRefresh: (callback: () => void) => {
  const listener = () => callback()
  ipcRenderer.on('documents:refresh', listener)
  return () => ipcRenderer.removeListener('documents:refresh', listener)
}

// Frontend
useEffect(() => {
  const unsubscribe = window.taskstack.document.onRefresh(() => {
    loadDocuments(currentProject.id)
  })
  return () => unsubscribe()
}, [currentProject])
```

---

## 故障排查

### Q1: 公式计算结果还是 0，怎么办？

**检查步骤**:
1. 打开开发者工具 (Cmd+Option+I / Ctrl+Shift+I)
2. 查看控制台日志:
   ```
   [Spreadsheet] ❌ 无公式: B1, type=s, value = "100"
   ```
3. 如果看到 `type=s` 且值是数字，说明类型转换失败
4. 检查是否使用最新代码（已修复）

**临时解决方案**:
手动将数据转换为数字类型后重新导入。

---

### Q2: 上传文件后看不到新文档？

**检查步骤**:
1. 查看控制台是否有错误
2. 检查是否收到刷新事件:
   ```javascript
   // 在 WorkspaceView.tsx 中添加调试日志
   window.taskstack.document.onRefresh(() => {
     console.log('收到刷新事件！')
     loadDocuments(currentProject.id)
   })
   ```
3. 手动刷新页面（Cmd+R / Ctrl+R）

---

### Q3: 同名文件被覆盖了？

**检查步骤**:
1. 查看控制台日志:
   ```
   [WorkspaceAgent] 检测到同名，重命名: 销售数据 → 销售数据(2)
   ```
2. 如果没有看到此日志，说明去重逻辑未执行
3. 检查是否使用最新代码（已修复）

---

### Q4: 如何查看调试日志？

**方法 1**: 开发者工具控制台
- 快捷键: `Cmd+Option+I` (macOS) / `Ctrl+Shift+I` (Windows/Linux)
- 查看 `[Spreadsheet]`, `[WorkspaceAgent]` 等前缀的日志

**方法 2**: 终端输出
- 运行 `npm run dev` 时，终端会输出主进程日志

**方法 3**: 日志文件
- macOS: `~/Library/Logs/taskstack/`
- Windows: `%APPDATA%/taskstack/logs/`
- Linux: `~/.config/taskstack/logs/`

---

## 更多信息

- **完整更新日志**: [CHANGELOG.md](../CHANGELOG.md)
- **技术文档**: [SPREADSHEET_TECHNICAL.md](./SPREADSHEET_TECHNICAL.md)
- **开发指南**: [CLAUDE.md](../CLAUDE.md)
- **用户指南**: [USER_GUIDE.md](./USER_GUIDE.md)

---

**有问题？** 请查看完整的技术文档或提交 Issue。
