# 目录批量分析功能使用指南

## 功能概述

现在你可以直接在对话框中输入本地目录路径，系统会自动：
1. 检测消息中的文件/目录路径
2. 扫描目录下的所有支持的文件（PDF、Word、Excel）
3. 批量解析文件内容
4. 将内容提供给 AI 进行分析

## 使用方法

### 方式 1：直接输入目录路径

在对话框中直接输入包含目录路径的消息：

```
帮我分析 /Users/well/Documents/reports 这个目录下的所有报告
```

```
请总结一下 ~/Desktop/sales_data 中的销售数据
```

```
分析 C:\Users\Admin\data 目录中的文件
```

### 方式 2：输入文件路径

也可以直接输入单个文件路径：

```
分析这个文件 /Users/well/Documents/report.pdf
```

## 支持的路径格式

- **macOS/Linux 绝对路径**: `/Users/username/path/to/directory`
- **macOS/Linux home 路径**: `~/Documents/data`
- **Windows 路径**: `C:\Users\username\data` 或 `C:/Users/username/data`

## 支持的文件格式

- PDF 文件 (`.pdf`)
- Word 文档 (`.docx`, `.doc`)
- Excel 表格 (`.xlsx`, `.xls`)

## 功能特性

### 智能路径检测
系统会自动检测消息中的文件路径，无需特殊语法或命令。

### 批量处理
- 自动递归扫描子目录（最大深度 5 层）
- 单次最多处理 100 个文件
- 自动跳过隐藏文件和系统目录（如 `.git`、`node_modules`）

### 实时反馈
系统会在消息中添加处理结果：
```
[系统] 已自动解析目录 /Users/well/data，成功处理 15/20 个文件
```

### 容错处理
- 如果路径不存在，会静默忽略
- 如果文件解析失败，会继续处理其他文件
- 不会因为个别文件失败而中断整个流程

## 使用示例

### 示例 1：分析销售数据目录
```
用户: 帮我分析 ~/Documents/sales_2024 这个目录，生成一份月度销售报告

系统: [系统] 已自动解析目录 ~/Documents/sales_2024，成功处理 12/12 个文件

AI: 我已经分析了该目录下的 12 个销售数据文件，以下是月度销售报告：
    - 1月销售额: ¥128,000
    - 2月销售额: ¥145,000
    ...
```

### 示例 2：对比多个报告
```
用户: 对比分析 /Users/well/reports/Q1 和 /Users/well/reports/Q2 两个季度的数据

系统: [系统] 已自动解析目录 /Users/well/reports/Q1，成功处理 5/5 个文件
      [系统] 已自动解析目录 /Users/well/reports/Q2，成功处理 5/5 个文件

AI: 我已经对比分析了两个季度的数据...
```

### 示例 3：数据汇总
```
用户: 把 ~/Desktop/data 目录下的所有 Excel 文件汇总成一个总表

系统: [系统] 已自动解析目录 ~/Desktop/data，成功处理 8/10 个文件

AI: 我已经汇总了 8 个 Excel 文件的数据，创建了一个总表...
```

## API 接口（开发者）

如果需要在代码中直接调用，可以使用以下 API：

```typescript
// 扫描目录
const files = await window.api.file.scanDirectory(
  '/path/to/directory',
  { maxDepth: 5, maxFiles: 100 }
)

// 批量解析
const results = await window.api.file.batchParse(files)

// 监听解析进度
const unsubscribe = window.api.file.onParseProgress((progress) => {
  console.log(`正在解析: ${progress.fileName} (${progress.current}/${progress.total})`)
})
```

## 限制和注意事项

1. **文件数量限制**: 单次最多处理 100 个文件，防止性能问题
2. **目录深度限制**: 最大递归深度为 5 层
3. **文件大小**: 建议单个文件不超过 50MB
4. **路径权限**: 确保应用有权限访问指定目录
5. **解析时间**: 大量文件可能需要较长时间，请耐心等待

## 故障排除

### 路径未被识别
- 确保路径格式正确
- 使用绝对路径而不是相对路径
- 检查路径中是否有特殊字符

### 文件未被处理
- 检查文件扩展名是否在支持列表中
- 确保文件未损坏
- 检查应用是否有文件读取权限

### 性能问题
- 减少单次处理的文件数量
- 使用更具体的子目录而不是根目录
- 考虑分批次处理大量文件

## 未来改进计划

- [ ] 支持更多文件格式（PPT、TXT、CSV 等）
- [ ] 添加文件过滤选项（按日期、大小、名称模式）
- [ ] 提供可视化的文件选择界面
- [ ] 支持拖拽目录到对话框
- [ ] 添加进度条显示
- [ ] 缓存已解析的文件以提高性能
