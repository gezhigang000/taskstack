# TaskStack 用户指南

## 快速开始

### 安装
1. 下载对应平台的安装包
   - macOS: `TaskStack-x.x.x.dmg`
   - Windows: `TaskStack Setup x.x.x.exe`
   - Linux: `TaskStack-x.x.x.AppImage`

2. 安装应用
   - macOS: 双击 DMG，拖拽到 Applications 文件夹
   - Windows: 运行安装程序，按提示完成安装
   - Linux: 给 AppImage 执行权限后运行

### 首次配置

启动应用后，点击右上角的设置图标进行 AI 配置。

## AI 提供商配置

TaskStack 支持多种 AI 提供商，您可以根据需要选择配置。

### Ollama (本地模型)

**推荐用于：** 隐私敏感场景、离线使用

1. 安装 Ollama: https://ollama.ai
2. 拉取模型: `ollama pull llama3.2` 或 `ollama pull qwen2.5`
3. 在设置中选择 "Ollama" 作为默认提供商
4. 地址默认为 `http://localhost:11434`

### OpenAI

**推荐用于：** 需要 GPT-4 级别能力的场景

1. 获取 API Key: https://platform.openai.com/api-keys
2. 在设置中填入 API Key
3. 选择模型: `gpt-4o` (推荐) 或 `gpt-3.5-turbo`

### Anthropic Claude

**推荐用于：** 长文本处理、复杂分析

1. 获取 API Key: https://console.anthropic.com
2. 在设置中填入 API Key
3. 选择模型: `claude-sonnet-4` (推荐)

### 通义千问

**推荐用于：** 中文场景

1. 获取 API Key: https://dashscope.aliyun.com
2. 在设置中填入 API Key
3. 选择模型: `qwen-plus` 或 `qwen-max`

### DeepSeek

**推荐用于：** 代码分析、经济实惠

1. 获取 API Key: https://platform.deepseek.com
2. 在设置中填入 API Key
3. 选择模型: `deepseek-chat`

## 核心功能

### 项目管理

1. **创建项目**: 点击左侧 "新建项目" 按钮
2. **切换项目**: 点击左侧项目列表中的项目名称
3. **删除项目**: 右键点击项目，选择删除

### AI 驱动的表格

通过自然语言与 AI 对话来创建和操作表格：

**创建表格**
```
创建一个员工信息表，包含姓名、部门、职位、入职日期四列
```

**添加数据**
```
添加一行：张三，技术部，工程师，2024-01-15
```

**分析数据**
```
统计各部门人数
```

### 文档上传

支持上传以下格式的文档供 AI 分析：
- PDF 文件 (`.pdf`)
- Word 文档 (`.docx`, `.doc`)
- Excel 表格 (`.xlsx`, `.xls`)

**使用方式**
1. 点击聊天输入框旁的上传按钮
2. 选择文件
3. AI 会自动解析文件内容
4. 您可以针对文件内容提问或要求分析

### 对话历史

- 对话会自动保存
- 点击左侧 "对话历史" 查看历史对话
- 点击对话标题加载历史对话
- 悬停显示删除按钮，点击可删除对话

## Python 引擎 (可选)

启用 Python 引擎可以进行高级数据分析。

### 系统要求
- Python 3.8 或更高版本
- 推荐安装 pandas, numpy, matplotlib

### 启用方式
1. 在设置中开启 "Python 引擎"
2. 等待引擎初始化完成
3. 现在 AI 可以执行 Python 代码进行数据分析

### 使用示例
```
使用 Python 分析表格数据，绘制柱状图展示各部门薪资分布
```

## 快捷键

| 操作 | macOS | Windows/Linux |
|------|-------|---------------|
| 发送消息 | Enter | Enter |
| 换行 | Shift + Enter | Shift + Enter |
| 新建对话 | Cmd + N | Ctrl + N |
| 打开设置 | Cmd + , | Ctrl + , |

## 常见问题

### Q: 为什么 AI 响应很慢？
A: 如果使用本地 Ollama 模型，响应速度取决于您的硬件。云端 API 响应时间取决于网络状况和服务器负载。

### Q: 如何保护我的 API Key？
A: API Key 仅存储在本地，不会上传到任何服务器。建议定期更换 Key 并设置使用额度限制。

### Q: 上传的文件存储在哪里？
A: 上传的文件存储在应用数据目录：
- macOS: `~/Library/Application Support/taskstack/uploads/`
- Windows: `%APPDATA%/taskstack/uploads/`

### Q: 如何导出表格数据？
A: 在表格视图中，点击右上角的 "导出" 按钮，可以将数据导出为 Excel 文件。

## 获取帮助

如遇到问题，请通过以下方式获取帮助：
- 查看应用内帮助文档
- 提交 Issue: https://github.com/taskstack/taskstack/issues
