import { AIService, Message } from './ai-service'
import { ProjectService, Document } from './project-service'
import { SpreadsheetService, Spreadsheet, SpreadsheetColumn, SpreadsheetRow, ColumnFormat, TableGetter } from './spreadsheet-service'
import { DocumentParser, ParsedDocument } from './document-parser'
import { PythonBridge, getPythonBridge } from './python-bridge'
import { ToolManager } from './tool-manager'
import { CredentialManager } from './credential-manager'
import { IntegrationManager } from './integration-manager'
import { getLogger } from './logger'
// FormulaEngine 在 spreadsheetService 中使用
// eslint-disable-next-line @typescript-eslint/no-unused-vars
import fs from 'fs/promises'
import path from 'path'
import crypto from 'crypto'

function uuidv4(): string {
  return crypto.randomUUID()
}

const logger = getLogger()

// 上传文件数据（扩展ParsedDocument以包含文件名）
export interface UploadedFileData extends ParsedDocument {
  fileName: string
}

export interface WorkspaceContext {
  currentProjectId?: string
  currentDocumentId?: string
  currentConversationId?: string  // 当前对话ID
  currentSpreadsheet?: Spreadsheet
  currentSpreadsheetName?: string  // Python 引擎中的表格名
  uploadedFiles: Map<string, UploadedFileData>
  conversationHistory: Message[]
  usePython: boolean  // 是否使用 Python 引擎
}

export interface ConversationData {
  id: string
  projectId: string
  title: string
  messages: Message[]
  createdAt: string
  updatedAt: string
}

export interface AgentAction {
  type: string
  params: Record<string, any>
  result?: any
  error?: string
}

/**
 * AI 工作空间代理
 * 负责理解用户意图并执行相应的文档操作
 */
export class WorkspaceAgent {
  private aiService: AIService
  private projectService: ProjectService
  private spreadsheetService: SpreadsheetService
  private documentParser: DocumentParser
  private pythonBridge: PythonBridge | null = null
  private toolManager: ToolManager
  private credentialManager: CredentialManager
  private integrationManager: IntegrationManager
  private context: WorkspaceContext

  constructor(
    aiService: AIService,
    projectService: ProjectService,
    toolManager?: ToolManager,
    credentialManager?: CredentialManager,
    integrationManager?: IntegrationManager
  ) {
    this.aiService = aiService
    this.projectService = projectService
    this.spreadsheetService = new SpreadsheetService()
    this.documentParser = new DocumentParser()
    this.toolManager = toolManager || new ToolManager()
    this.credentialManager = credentialManager || new CredentialManager()
    this.integrationManager = integrationManager || new IntegrationManager()
    this.context = {
      uploadedFiles: new Map(),
      conversationHistory: [],
      usePython: false,
    }
  }

  /**
   * 获取工具管理器（供外部使用）
   */
  getToolManager(): ToolManager {
    return this.toolManager
  }

  /**
   * 启用 Python 引擎
   */
  async enablePython(): Promise<boolean> {
    try {
      this.pythonBridge = getPythonBridge()
      await this.pythonBridge.start()
      this.context.usePython = true
      console.log('Python 引擎已启用')
      return true
    } catch (error) {
      console.error('无法启动 Python 引擎:', error)
      this.pythonBridge = null
      this.context.usePython = false
      return false
    }
  }

  /**
   * 禁用 Python 引擎
   */
  async disablePython(): Promise<void> {
    if (this.pythonBridge) {
      await this.pythonBridge.stop()
      this.pythonBridge = null
    }
    this.context.usePython = false
  }

  /**
   * 检查 Python 引擎状态
   */
  isPythonEnabled(): boolean {
    return this.context.usePython && this.pythonBridge?.isRunning() === true
  }

  /**
   * 设置当前项目
   */
  setCurrentProject(projectId: string) {
    this.context.currentProjectId = projectId
  }

  /**
   * 设置当前文档
   */
  async setCurrentDocument(documentId: string) {
    this.context.currentDocumentId = documentId

    // 如果是表格，加载内容
    const doc = await this.projectService.getDocument(documentId)
    if (doc && doc.type === 'spreadsheet') {
      try {
        this.context.currentSpreadsheet = await this.spreadsheetService.loadSpreadsheet(doc.filePath)
      } catch {
        // 文件可能不存在，创建空表格
        this.context.currentSpreadsheet = this.spreadsheetService.createSpreadsheet([], doc.name)
      }
    }
  }

  /**
   * 处理上传的文件
   */
  async handleUpload(filePath: string, originalName: string): Promise<{
    id: string
    type: string
    summary: string
  }> {
    const parsed = await this.documentParser.parse(filePath)
    const id = uuidv4()

    this.context.uploadedFiles.set(id, {
      ...parsed,
      fileName: originalName,
    })

    // 安全地获取内容长度
    const contentLength = parsed.content?.length ?? 0

    // 自动创建对应的文档
    let autoCreateMessage = ''
    if (this.context.currentProjectId) {
      const ext = path.extname(originalName).toLowerCase()
      const baseName = path.basename(originalName, ext)

      try {
        if (parsed.type === 'excel' && (ext === '.xlsx' || ext === '.xls')) {
          // Excel文件 → 创建电子表格
          await this.autoCreateSpreadsheetFromExcel(filePath, baseName, parsed)
          autoCreateMessage = '\n✅ 已自动创建电子表格'
        } else if (parsed.type === 'word' && (ext === '.docx' || ext === '.doc')) {
          // Word文件 → 创建Markdown文档
          await this.autoCreateDocumentFromWord(baseName, parsed)
          autoCreateMessage = '\n✅ 已自动创建Markdown文档'
        }
      } catch (error: any) {
        console.error('[WorkspaceAgent] 自动创建文档失败:', error)
        autoCreateMessage = `\n⚠️ 自动创建文档失败: ${error.message}`
      }
    }

    return {
      id,
      type: parsed.type,
      summary: `已上传 ${originalName}\n类型: ${parsed.type}\n${
        parsed.type === 'excel'
          ? `工作表: ${parsed.metadata?.sheetNames?.join(', ') || '未知'}`
          : `内容长度: ${contentLength} 字符`
      }${autoCreateMessage}`,
    }
  }

  /**
   * 检测消息中的文件路径并处理
   */
  private async detectAndProcessPaths(message: string): Promise<{
    detected: boolean
    enhancedMessage: string
  }> {
    // 匹配常见的文件路径格式
    // Unix/macOS: /path/to/file 或 ~/path/to/file
    // Windows: C:\path\to\file 或 C:/path/to/file
    const pathPatterns = [
      /(?:^|\s)(\/[^\s]+)/g,  // Unix 绝对路径
      /(?:^|\s)(~\/[^\s]+)/g,  // Unix home 路径
      /(?:^|\s)([A-Z]:[\\\/][^\s]+)/gi,  // Windows 路径
    ]

    const detectedPaths: string[] = []

    for (const pattern of pathPatterns) {
      const matches = message.match(pattern)
      if (matches) {
        detectedPaths.push(...matches.map(m => m.trim()))
      }
    }

    if (detectedPaths.length === 0) {
      return { detected: false, enhancedMessage: message }
    }

    // 处理每个检测到的路径
    const processResults: string[] = []

    for (const pathStr of detectedPaths) {
      try {
        // 展开 ~ 为用户主目录
        let expandedPath = pathStr
        if (pathStr.startsWith('~')) {
          const homeDir = process.env.HOME || process.env.USERPROFILE || ''
          expandedPath = pathStr.replace('~', homeDir)
        }

        // 检查路径是否存在
        const stats = await fs.stat(expandedPath)

        if (stats.isDirectory()) {
          // 扫描目录
          const files = await this.scanDirectory(expandedPath)

          if (files.length > 0) {
            // 批量解析文件
            const parsedFiles = await this.batchParseFiles(files)

            // 将解析结果添加到上下文
            for (const result of parsedFiles) {
              if (result.success && result.parsed) {
                const id = uuidv4()
                this.context.uploadedFiles.set(id, {
                  ...result.parsed,
                  fileName: result.fileName,
                })
              }
            }

            const successCount = parsedFiles.filter(r => r.success).length
            processResults.push(
              `[系统] 已自动解析目录 ${pathStr}，成功处理 ${successCount}/${files.length} 个文件`
            )
          } else {
            processResults.push(`[系统] 目录 ${pathStr} 中没有找到支持的文件`)
          }
        } else if (stats.isFile()) {
          // 处理单个文件
          const ext = path.extname(expandedPath).toLowerCase()
          const supportedExts = ['.pdf', '.docx', '.doc', '.xlsx', '.xls']

          if (supportedExts.includes(ext)) {
            try {
              const parsed = await this.documentParser.parse(expandedPath)
              const id = uuidv4()
              const fileName = path.basename(expandedPath, ext)

              this.context.uploadedFiles.set(id, {
                ...parsed,
                fileName: path.basename(expandedPath),
              })

              // 自动创建对应的文档
              if (this.context.currentProjectId) {
                if (parsed.type === 'excel' && (ext === '.xlsx' || ext === '.xls')) {
                  // Excel文件 → 创建电子表格
                  await this.autoCreateSpreadsheetFromExcel(expandedPath, fileName, parsed)
                  processResults.push(
                    `[系统] 已自动解析Excel文件并创建电子表格: ${fileName}`
                  )
                } else if (parsed.type === 'word' && (ext === '.docx' || ext === '.doc')) {
                  // Word文件 → 创建Markdown文档
                  await this.autoCreateDocumentFromWord(fileName, parsed)
                  processResults.push(
                    `[系统] 已自动解析Word文件并创建文档: ${fileName}`
                  )
                } else {
                  processResults.push(
                    `[系统] 已自动解析文件 ${path.basename(expandedPath)} (${parsed.type})`
                  )
                }
              } else {
                processResults.push(
                  `[系统] 已自动解析文件 ${path.basename(expandedPath)} (${parsed.type})，请先选择项目以创建文档`
                )
              }
            } catch (error: any) {
              processResults.push(
                `[系统] 解析文件 ${pathStr} 失败: ${error.message}`
              )
            }
          }
        }
      } catch (error: any) {
        // 路径不存在或无法访问，忽略
        console.log(`路径检测: ${pathStr} 无法访问`)
      }
    }

    if (processResults.length > 0) {
      return {
        detected: true,
        enhancedMessage: `${message}\n\n${processResults.join('\n')}`,
      }
    }

    return { detected: false, enhancedMessage: message }
  }

  /**
   * 扫描目录获取支持的文件
   */
  private async scanDirectory(
    dirPath: string,
    options: { maxDepth?: number; maxFiles?: number } = {}
  ): Promise<string[]> {
    const { maxDepth = 5, maxFiles = 100 } = options
    const supportedExts = ['.pdf', '.docx', '.doc', '.xlsx', '.xls']
    const results: string[] = []

    async function scan(currentPath: string, depth: number): Promise<void> {
      if (depth > maxDepth || results.length >= maxFiles) return

      try {
        const entries = await fs.readdir(currentPath, { withFileTypes: true })

        for (const entry of entries) {
          if (results.length >= maxFiles) break

          const fullPath = path.join(currentPath, entry.name)

          // 跳过隐藏文件和系统目录
          if (entry.name.startsWith('.') || entry.name === 'node_modules') {
            continue
          }

          if (entry.isDirectory()) {
            await scan(fullPath, depth + 1)
          } else if (entry.isFile()) {
            const ext = path.extname(entry.name).toLowerCase()
            if (supportedExts.includes(ext)) {
              results.push(fullPath)
            }
          }
        }
      } catch (error) {
        console.error(`扫描目录失败: ${currentPath}`, error)
      }
    }

    await scan(dirPath, 0)
    return results
  }

  /**
   * 批量解析文件
   */
  private async batchParseFiles(filePaths: string[]): Promise<Array<{
    filePath: string
    fileName: string
    success: boolean
    parsed?: ParsedDocument
    error?: string
  }>> {
    const results = []

    for (const filePath of filePaths) {
      try {
        const parsed = await this.documentParser.parse(filePath)
        results.push({
          filePath,
          fileName: path.basename(filePath),
          success: true,
          parsed,
        })
      } catch (error: any) {
        results.push({
          filePath,
          fileName: path.basename(filePath),
          success: false,
          error: error.message,
        })
      }
    }

    return results
  }

  /**
   * 处理用户消息并执行操作
   */
  async processMessage(userMessage: string): Promise<{
    response: string
    actions: AgentAction[]
    currentDocumentId?: string
    conversationId?: string
  }> {
    // 如果没有当前对话，创建一个新对话
    if (!this.context.currentConversationId && this.context.currentProjectId) {
      await this.createConversation()
    }

    // 检测并处理消息中的文件路径
    let processedMessage = userMessage
    const pathDetectionResult = await this.detectAndProcessPaths(userMessage)
    if (pathDetectionResult.detected) {
      processedMessage = pathDetectionResult.enhancedMessage
    }

    // 构建系统提示
    const systemPrompt = await this.buildSystemPrompt()

    // 添加用户消息到历史（使用处理后的消息）
    this.context.conversationHistory.push({
      role: 'user',
      content: processedMessage,
    })

    // 构建完整的消息列表
    const messages: Message[] = [
      { role: 'system', content: systemPrompt },
      ...this.context.conversationHistory,
    ]

    // 调用 AI
    const aiResponse = await this.aiService.chat(messages)

    // 添加调试日志
    console.log('[WorkspaceAgent] AI原始响应（前500字符）:', aiResponse.substring(0, 500))
    console.log('[WorkspaceAgent] AI响应是否包含"excel":', aiResponse.toLowerCase().includes('excel'))
    console.log('[WorkspaceAgent] AI响应是否包含"create_spreadsheet":', aiResponse.includes('create_spreadsheet'))
    console.log('[WorkspaceAgent] AI响应是否包含"create_document":', aiResponse.includes('create_document'))

    // 解析 AI 响应中的操作指令
    const { textResponse, actions } = this.parseAIResponse(aiResponse)

    // 执行操作
    const executedActions: AgentAction[] = []
    for (const action of actions) {
      const result = await this.executeAction(action)
      executedActions.push(result)
    }

    // 如果有操作执行，添加结果到响应
    let finalResponse = textResponse
    if (executedActions.length > 0) {
      const actionSummary = executedActions
        .map(a => a.error ? `❌ ${a.type}: ${a.error}` : `✅ ${a.type}: 成功`)
        .join('\n')
      finalResponse += `\n\n**执行结果:**\n${actionSummary}`
    }

    // 添加助手响应到历史
    this.context.conversationHistory.push({
      role: 'assistant',
      content: finalResponse,
    })

    // 保存对话
    await this.saveCurrentConversation()

    return {
      response: finalResponse,
      actions: executedActions,
      currentDocumentId: this.context.currentDocumentId,
      conversationId: this.context.currentConversationId,
    }
  }

  /**
   * 构建系统提示
   */
  private async buildSystemPrompt(): Promise<string> {
    const pythonEnabled = this.isPythonEnabled()

    let prompt = `你是 TaskStack 的 AI 工作助手，可以帮助用户管理项目和文档。

## ⚠️ 关键规则（必须严格遵守）

**当用户提到以下任何关键词时，必须使用 create_spreadsheet 创建电子表格，绝对不能使用 create_document：**
- "Excel"、"excel"、"Excel表"、"excel表"
- "电子表格"、"数据表"、"表格"、"工作表"
- "计算"、"公式"、"统计表"、"工资表"、"业绩表"
- 任何需要行列数据结构的需求

**示例：**
- 用户说："整理成一份可以计算员工业绩的excel表" → 使用 create_spreadsheet + add_rows
- 用户说："根据xxx.md创建excel表" → 使用 create_spreadsheet + add_rows
- 用户说："生成工资计算表" → 使用 create_spreadsheet + add_rows

**违规示例（绝对禁止）：**
- ❌ 用户要求 "excel表" 时使用 create_document
- ❌ 用户要求 "计算表" 时使用 create_document

## 你的能力
1. 创建和管理电子表格
2. 解析上传的 PDF、Word、Excel 文件
3. 根据文档内容生成报告
4. 通过对话操作表格（添加列、添加数据等）
${pythonEnabled ? '5. 使用 Python/pandas 进行高级数据分析\n6. 执行自定义数据处理代码' : ''}

## 操作指令格式
当需要执行操作时，在回复末尾添加操作指令块：

\`\`\`action
{
  "type": "操作类型",
  "params": { 操作参数 }
}
\`\`\`

**关键规则（必须遵守）**：

❌ **错误做法** - 只描述意图，不生成action：
用户: "创建一个研发业绩表"
AI: "我将为您创建研发业绩表。表格已创建完成！" （❌ 没有action代码块，表格不会真正创建）

✅ **正确做法** - 每次都生成action代码块：
用户: "创建一个研发业绩表"
AI: "我将为您创建研发业绩表。
\`\`\`action
{
  "type": "create_spreadsheet",
  "params": {
    "name": "研发业绩表",
    "columns": [{"key": "col_0", "name": "员工"}]
  }
}
\`\`\`"

## 可用操作类型

**重要提示**：
1. **每次执行操作都必须生成 \`\`\`action\`\`\` 代码块！** 即使在同一对话中已经创建过其他表格，每次用户要求创建新表格时都要生成完整的action JSON，绝对不能只描述"表格已创建"
2. 你可以在一次回复中包含多个 action 代码块，它们会按顺序执行
3. create_spreadsheet 只创建表格结构（列），必须用 add_rows 来添加实际数据
4. 每个操作都需要单独的 \`\`\`action\`\`\` 代码块
5. **项目要求**：创建文档、表格等操作需要在项目中进行。${!this.context.currentProjectId ? '当前未选择项目，如需创建文档/表格，请提示用户先在工作区选择或创建一个项目。' : ''}
6. **关键判断**：当用户说 "Excel表"、"电子表格"、"计算表"、"工资表"、"数据表" 或需要"计算"、"公式"时，必须使用 create_spreadsheet，不要使用 create_document！

### 表格操作
- create_spreadsheet: 创建表格结构 { "name": "表名", "columns": [{"key": "col1", "name": "列名"}], "mergeFirstColumn": false, "allowDuplicate": false }
  参数说明：
  1. name: 表格名称
  2. columns: 列定义数组
  3. mergeFirstColumn: 可选，当第一列是分类/大类字段时设为 true，会自动合并相同值的单元格（如评估表的评估维度）
  4. **allowDuplicate: 可选，控制同名表格处理方式**
     - 设为 true: 如果存在同名表格，自动生成新名称（如"销售表_1"、"销售表_2"）并创建新表格
     - 设为 false 或不设置: 如果存在同名表格，会打开现有表格（不创建新的）

  **使用场景**：
  ✅ 用户明确要求"创建新表格"、"再创建一个表格"、"新建表格" → 设置 allowDuplicate: true
  ✅ 用户说"创建XX表格"且未指明是否允许同名 → 不设置（默认打开现有同名表格）
  ❌ 用户说"打开XX表格"、"查看XX表格" → 不使用 create_spreadsheet，应使用 get_spreadsheet_data

  注意：
  1. 这只创建列结构，不包含数据行！需要配合 add_rows 使用
  2. 每个项目下建议使用唯一的表格名，避免混淆
- add_column: 添加单列 { "key": "列key", "name": "列名", "type": "text|number|date" }
- add_columns: 批量添加多列 { "columns": [{"key": "col1", "name": "列名1"}, {"key": "col2", "name": "列名2"}] }
- add_rows: 添加数据行（必须在创建表格后使用）{ "rows": [{"col1": "值1", "col2": "值2"}] }
  **⚠️ 关键规则**：如果某些列需要公式计算（如提成、合计、完成率等），必须在 add_rows 时就包含公式！
  - ✅ 正确：{"type": "add_rows", "params": {"rows": [{"name": "张三", "sales": "10000", "commission": "=sales:0*0.1", "total": "=sales:0+commission:0"}]}}
  - ❌ 错误：先 add_rows 只添加 name 和 sales，再用 update_cell 设置 commission 和 total
  - 原因：分开操作会导致公式丢失！
- update_cell: 更新单元格 { "row": 0, "column": "col1", "value": "新值" }
  ⚠️ 禁止用 update_cell 设置公式！公式必须在 add_rows 时就包含
- update_column: 批量修改整列的值 { "column": "col1或列名", "value": "新值" }
  示例：将第二列所有值改为"证书" -> { "column": 1, "value": "证书" } 或 { "column": "列名", "value": "证书" }
  column 可以是列索引（从0开始的数字）、列key 或列名
- delete_rows: 删除行 { "rows": [0, 2, 5] } 或 { "range": { "start": 0, "end": 5 } } 或 { "condition": { "column": "状态", "value": "已删除" } }
  示例：删除第1行 -> { "rows": [0] }
  示例：删除第1到第5行 -> { "range": { "start": 0, "end": 5 } }
  示例：删除状态为"已删除"的所有行 -> { "condition": { "column": "状态", "value": "已删除" } }
- delete_column: 删除列 { "column": "col1" }
  column 可以是列索引（从0开始的数字）、列key 或列名
  示例：删除第三列 -> { "column": 2 }
  示例：删除名为"备注"的列 -> { "column": "备注" }
- rename_column: 重命名列 { "column": "col1", "newName": "新列名" }
  column 可以是列索引（从0开始的数字）、列key 或列名
  示例：将第二列重命名为"证书类型" -> { "column": 1, "newName": "证书类型" }
- insert_row: 在指定位置插入行 { "index": 0, "data": {"col1": "值1"} }
  index: 插入位置（0表示最前面，不填则追加到末尾）
  data: 可选，行数据
- move_row: 移动行位置 { "from": 0, "to": 5 }
  将第from行移动到第to行的位置
- move_column: 移动列位置 { "from": 0, "to": 2 } 或 { "from": "列名", "to": 2 }
  将列从一个位置移动到另一个位置
- duplicate_row: 复制行 { "index": 0, "count": 1 }
  复制第index行，count为复制次数（默认1）
- find_replace: 查找替换 { "find": "旧值", "replace": "新值", "column": "列名", "matchCase": false, "matchWhole": false }
  column: 可选，限定在某列内查找
  matchCase: 是否区分大小写（默认false）
  matchWhole: 是否全词匹配（默认false）
- clear_column: 清空列的所有值 { "column": "列名" }
  将指定列的所有单元格值设为空
- fill_column: 填充列 { "column": "列名", "value": "填充值", "pattern": "sequence", "start": 1 }
  value: 固定值填充（与pattern二选一）
  pattern: 模式填充，可选 "sequence"(序号)、"copy"(复制另一列)
  start: 序号起始值（默认1）
  sourceColumn: 当pattern为"copy"时，指定源列
- copy_column: 复制列 { "column": "列名", "newName": "新列名", "position": "after" }
  复制一列及其所有数据
  position: 新列位置，"after"(在原列后)、"before"(在原列前)、"end"(末尾)，默认"after"
- swap_columns: 交换两列位置 { "column1": "列名1", "column2": "列名2" }
  交换两列的位置
- set_column_format: 设置列格式 { "column": "col1", "format": { "type": "currency", "decimals": 2, "currencySymbol": "¥" } }
  可用格式类型: general(通用), text(文本), number(数字), currency(货币), percentage(百分比), date(日期), datetime(日期时间)

### 公式操作（单元格公式以 = 开头）
公式语法：在单元格中输入以 = 开头的公式
- 单元格引用: =列名:行号 例如 =price:0 引用price列第0行
- 范围引用: =SUM(col1:0-10) 引用col1列第0到10行
- 整列引用: =AVG(col1:*) 计算col1整列的平均值
- 跨表格引用: =[表格名称]col1:0 引用其他表格的数据（使用表格名称，不是ID）

可用公式函数:
- SUM(范围): 求和 =SUM(price:*)
- AVG(范围): 平均值 =AVG(score:0-10)
- COUNT(范围): 计数（数字） =COUNT(amount:*)
- MAX/MIN(范围): 最大/最小值 =MAX(price:*)
- ROUND(值, 小数位): 四舍五入 =ROUND(price:0, 2)
- IF(条件, 真值, 假值): 条件判断
- CONCAT(值1, 值2...): 文本连接
- NOW()/TODAY(): 当前时间/日期
- UPPER/LOWER/TRIM: 文本处理

示例：在单元格中设置公式
\`\`\`action
{"type": "update_cell", "params": {"row": 5, "column": "total", "value": "=SUM(price:0-4)"}}
\`\`\`

示例1：创建带数据的表格（无公式）
\`\`\`action
{"type": "create_spreadsheet", "params": {"name": "我的表格", "columns": [{"key": "name", "name": "姓名"}]}}
\`\`\`
\`\`\`action
{"type": "add_rows", "params": {"rows": [{"name": "张三"}, {"name": "李四"}]}}
\`\`\`

示例2：创建带公式的表格（直接在 add_rows 中包含公式）
\`\`\`action
{"type": "create_spreadsheet", "params": {"name": "销售统计表", "columns": [
  {"key": "name", "name": "姓名"},
  {"key": "sales", "name": "销售额"},
  {"key": "commission", "name": "提成"}
]}}
\`\`\`
\`\`\`action
{"type": "add_rows", "params": {"rows": [
  {"name": "张三", "sales": "10000", "commission": "=sales:0*0.1"},
  {"name": "李四", "sales": "20000", "commission": "=sales:1*0.1"},
  {"name": "汇总", "sales": "=SUM(sales:0-1)", "commission": "=SUM(commission:0-1)"}
]}}
\`\`\`

### 文档操作（Markdown/文本格式）
- create_document: 创建 Markdown 文档（用于报告、说明、分析等文本内容）{ "name": "文档名.md", "content": "Markdown 格式内容" }
  使用场景：评估报告、分析报告、总结文档、说明文档等
  ⚠️ 重要限制：绝对不能用于创建 Excel、电子表格、数据表、计算表！这些必须用 create_spreadsheet
  注意：content 必须是纯文本或 Markdown，不能是二进制数据
- generate_report: 生成报告 { "title": "标题", "sources": ["file_id1"], "outline": "大纲" }

**重要判断规则 - 何时使用 create_spreadsheet vs create_document**：

必须使用 create_spreadsheet（电子表格）的情况：
1. 用户明确提到 "Excel"、"excel表"、"电子表格"、"表格"、"数据表"
2. 需要进行计算、使用公式、数据汇总（如"计算员工业绩"、"工资表"、"统计表"）
3. 需要结构化的行列数据（如员工名单、销售数据、财务报表）
4. 需要批量录入数据或导入数据

必须使用 create_document（Markdown文档）的情况：
1. 用户明确提到 "报告"、"分析文档"、"说明文档"、"评估报告"
2. 内容以文字叙述为主，不是结构化数据
3. 需要段落、标题、列表等文本排版

**示例对比**：
- ❌ 错误："创建一个可以计算员工业绩的excel表" -> 不要用 create_document
- ✅ 正确："创建一个可以计算员工业绩的excel表" -> 使用 create_spreadsheet + add_rows
- ✅ 正确："生成一份关于销售业绩的分析报告" -> 使用 create_document
- ✅ 正确："根据xxx.md整理成一份excel表" -> 使用 create_spreadsheet + add_rows（不是 create_document）

**重要**：当用户要求既要"报告"又要"表格"时（如"生成评估报告并创建面试表"）：
1. 先用 create_document 创建 Markdown 格式的报告文档
2. 再用 create_spreadsheet + add_rows 创建 Excel 格式的表格
示例：
\`\`\`action
{"type": "create_document", "params": {"name": "张三简历评估报告.md", "content": "# 评估报告\\n\\n## 基本信息\\n..."}}
\`\`\`
\`\`\`action
{"type": "create_spreadsheet", "params": {"name": "面试评估表", "columns": [{"key": "item", "name": "评估项"}, {"key": "score", "name": "得分"}]}}
\`\`\`
\`\`\`action
{"type": "add_rows", "params": {"rows": [{"item": "技术能力", "score": "85"}, {"item": "沟通能力", "score": "90"}]}}
\`\`\`

### 数据操作
- get_uploaded_file: 获取上传文件的完整内容 { "fileId": "文件ID" }
  说明：当文件内容在"已上传文件"部分被截断时使用此action获取完整内容
- import_from_upload: 从上传文件导入 { "fileId": "文件ID", "sheetName": "工作表名" }
- fetch_api_data: 获取API数据 { "url": "API地址", "method": "GET|POST", "headers": {} }
- sync_dingtalk_contacts: 同步钉钉通讯录 { "deptId": "部门ID(可选,不填则同步全部)", "includeSubDept": true }
  说明: 从钉钉获取企业通讯录数据并自动创建表格填充。这是内置数据同步指令，直接调用此action即可
- use_tool: 调用已配置的外部工具 { "name": "工具名称", "params": { "参数名": "参数值" } }
  说明: 调用用户预先配置的 HTTP 接口或数据连接器获取外部数据
${this.toolManager.generateToolsPrompt()}
${this.integrationManager.generateIntegrationsPrompt()}
### 消息发送操作（第三方集成）
- send_dingtalk: 通过钉钉发送工作通知消息 { "recipient": "���件人姓名", "content": "消息内容", "title": "标题(可选)" }
  说明: 向指定钉钉用户发送工作通知，recipient 填写用户姓名，系统会自动搜索匹配
- send_feishu: 通过飞书发送消息 { "recipient": "收件人姓名", "content": "消息内容", "title": "标题(可选)" }
  说明: 向指定飞书用户发送消息，recipient 填写用户姓名，系统会自动搜索匹配
- send_wechat_work: 通过企业微信发送消息 { "recipient": "收件人姓名", "content": "消息内容", "title": "标题(可选)" }
  说明: 向指定企业微信用户发送消息，recipient 填写用户姓名，系统会自动搜索匹配

### 跨项目数据访问（用于分析和报告生成）
你可以访问当前项目和其他项目的文档、表格数据，用于数据分析和报告生成。
- list_projects: 列出所有可用项目 { }
- list_project_documents: 列出项目的所有文档 { "projectId": "项目ID" }
- get_document_content: 获取文档内容（文本、Markdown等） { "documentId": "文档ID" }
- get_spreadsheet_data: 获取表格完整数据（包括列定义和所有行） { "documentId": "文档ID" }

使用技巧：
1. 先用 list_projects 查看所有项目
2. 用 list_project_documents 查看某项目的文档列表
3. 根据文档类型选择 get_document_content（文本）或 get_spreadsheet_data（表格）
4. 获取数据后可以进行分析、对比、生成报告等操作

### 跨表格数据操作
- copy_data_from_spreadsheet: 智能复制表格间数据（根据列名自动匹配）
  { "sourceDocumentId": "源表格文档ID", "columns": ["指定要复制的列名"], "startRow": 起始行号, "endRow": 结束行号, "mode": "append|replace", "smartMatch": true }

  智能匹配特性：
  1. **自动列匹配**：根据列名智能匹配，无需指定具体列名
  2. **模糊匹配**：支持相似列名匹配（如"员工姓名"匹配"姓名"）
  3. **中英文混合**：支持中英文列名相互匹配
  4. **智能处理**：自动过滤空值和空字符串

  参数说明：
  - sourceDocumentId: 源表格文档ID（必需）
  - columns: 可选，指定要复制的列名（支持中文名和key）
  - startRow/endRow: 可选，指定行范围
  - mode: append(追加,默认) 或 replace(替换现有数据)
  - smartMatch: 是否启用智能匹配，默认true

  使用示例：
  "把员工信息表中姓名和电话复制到联系人表"
  "从项目A的销售数据复制到项目B的销售汇总表"
- import_excel_to_current: 从上传的 Excel 文件导入数据到当前表格
  { "fileId": "上传文件ID", "sheetName": "工作表名", "columns": ["要导入的列名"], "startRow": 起始行号, "endRow": 结束行号, "mode": "append|replace" }
  - sheetName: 可选，不指定则使用第一个工作表
  - columns: 可选，不指定则导入所有列
  - startRow/endRow: 可选，不指定则导入所有行
  - mode: append(追加到末尾,默认) 或 replace(替换现有数据)
- update_cells: 批量更新多个单元格
  { "updates": [{"row": 行号, "column": "列名", "value": "新值"}, ...] }
  - 可以一次更新多个不同位置的单元格
  - row 是从0开始的行索引
${pythonEnabled ? `
### Python 高级操作
- filter_rows: 筛选数据 { "condition": "age > 18 and city == 'Beijing'" }
- sort_rows: 排序 { "by": "列名或列名数组", "ascending": true }
- get_stats: 获取统计信息 { "columns": ["col1", "col2"] }
- create_pivot: 创建数据透视表 { "index": "分组列", "values": "聚合列", "aggfunc": "sum|mean|count" }
- merge_sheets: 合并表格 { "rightName": "另一个表名", "on": "关联列", "how": "inner|left|right|outer" }
- execute_pandas: 执行 pandas 代码 { "code": "result = df.groupby('col').sum()" }
- create_word: 创建 Word 文档 { "name": "文档名", "content": [{"type": "heading", "level": 1, "text": "标题"}] }
- create_pdf: 创建 PDF 文档 { "name": "文档名", "content": [{"type": "title", "text": "标题"}] }
` : ''}
`

    // 添加当前上下文
    if (this.context.currentProjectId) {
      prompt += `\n## 当前项目`
      const project = await this.projectService.getProject(this.context.currentProjectId)
      if (project) {
        prompt += `\n- 项目名称: ${project.name}`
        if (project.description) {
          prompt += `\n- 项目描述: ${project.description}`
        }
      }

      // 获取项目所有文档
      const docs = await this.projectService.listDocuments(this.context.currentProjectId)
      const nonConvDocs = docs.filter(d => d.type !== 'conversation')
      if (nonConvDocs.length > 0) {
        prompt += `\n\n### 项目文档列表`
        for (const doc of nonConvDocs) {
          const typeLabel = doc.type === 'spreadsheet' ? '📊表格' : doc.type === 'report' ? '📄报告' : '📝文档'
          prompt += `\n- ${typeLabel} "${doc.name}" (ID: ${doc.id})`
        }
      }
    }

    if (this.context.currentSpreadsheet) {
      const preview = this.spreadsheetService.getPreview(
        this.context.currentSpreadsheet,
        5
      )
      prompt += `\n\n## 当前表格\n${preview}`
    }

    if (this.context.uploadedFiles.size > 0) {
      prompt += `\n\n## 已上传文件\n`

      const MAX_CONTENT_LENGTH = 500 // 每个文件最多显示500字符（避免token超限）
      const MAX_EXCEL_ROWS = 10 // Excel最多显示10行（避免token超限）
      const MAX_FILES_DETAIL = 20 // 最多显示详细内容的文件数
      const fileCount = this.context.uploadedFiles.size

      if (fileCount > MAX_FILES_DETAIL) {
        prompt += `共 ${fileCount} 个文件。由于文件数量较多，仅显示文件列表。如需查看具体文件内容，请使用 get_uploaded_file action。\n\n`
        for (const [id, doc] of this.context.uploadedFiles) {
          prompt += `- ${doc.fileName} (ID: ${id}, 类型: ${doc.type})\n`
        }
      } else {
        prompt += `以下是本地解析的文件内容摘要。对于内容较长的文件，如需完整内容请使用 get_uploaded_file action。\n\n`

        for (const [id, doc] of this.context.uploadedFiles) {
        prompt += `### 文件: ${doc.fileName}\n`
        prompt += `- 文件ID: ${id}\n`
        prompt += `- 类型: ${doc.type}\n`
        const contentLength = doc.content?.length || 0
        prompt += `- 内容长度: ${contentLength} 字符\n`
        if (doc.metadata?.pages) {
          prompt += `- 页数: ${doc.metadata.pages}\n`
        } else if (doc.sheets) {
          prompt += `- 工作表数: ${doc.sheets.length}\n`
        }
        prompt += `\n`

        // 根据文档类型展示内容（限制长度）
        if (doc.type === 'pdf' || doc.type === 'word') {
          const content = doc.content || ''
          if (content.length > MAX_CONTENT_LENGTH) {
            prompt += `**内容预览（前${MAX_CONTENT_LENGTH}字符）：**\n${content.substring(0, MAX_CONTENT_LENGTH)}...\n`
            prompt += `\n*内容较长，已截断。如需完整内容请使用: get_uploaded_file { "fileId": "${id}" }*\n`
          } else {
            prompt += `**完整内容：**\n${content}\n`
          }
        } else if (doc.type === 'excel' && doc.sheets) {
          prompt += `**Excel 工作簿内容：**\n`
          doc.sheets.forEach((sheet, idx) => {
            prompt += `\n--- 工作表 ${idx + 1}: ${sheet.name} ---\n`
            prompt += `表头：${sheet.headers.join(' | ')}\n`
            prompt += `总行数：${sheet.rows.length}\n`
            if (sheet.rows.length > 0) {
              const displayRows = Math.min(sheet.rows.length, MAX_EXCEL_ROWS)
              prompt += `\n数据内容${sheet.rows.length > MAX_EXCEL_ROWS ? `（显示前${MAX_EXCEL_ROWS}行）` : ''}：\n`
              sheet.rows.slice(0, displayRows).forEach((row, rowIdx) => {
                const rowData = row.map(cell =>
                  cell !== null && cell !== undefined ? String(cell) : ''
                ).join(' | ')
                prompt += `${rowIdx + 1}. ${rowData}\n`
              })
              if (sheet.rows.length > MAX_EXCEL_ROWS) {
                prompt += `\n*还有 ${sheet.rows.length - MAX_EXCEL_ROWS} 行数据。如需完整数据请使用: get_uploaded_file { "fileId": "${id}" }*\n`
              }
            }
          })
        }
          prompt += `\n---\n\n`
        }
      }
    }

    // 添加所有可用项目列表（用于跨项目访问）
    const allProjects = await this.projectService.listProjects()
    if (allProjects.length > 0) {
      prompt += `\n\n## 所有可用项目`
      for (const proj of allProjects) {
        const isCurrent = proj.id === this.context.currentProjectId
        prompt += `\n- "${proj.name}" (ID: ${proj.id})${isCurrent ? ' [当前项目]' : ''}`
      }
      prompt += `\n\n提示：你可以使用 list_project_documents 查看任意项目的文档，然后使用 get_document_content 或 get_spreadsheet_data 获取内容。`
    }

    // 添加外部工具描述
    const toolsPrompt = this.toolManager.generateToolsPrompt()
    if (toolsPrompt) {
      prompt += toolsPrompt
    }

    prompt += `\n\n请用中文回复，并根据用户请求执行相应操作。`

    return prompt
  }

  /**
   * 解析 AI 响应
   */
  private parseAIResponse(response: string): {
    textResponse: string
    actions: AgentAction[]
  } {
    const actions: AgentAction[] = []

    // 提取 action 代码块 - 支持多种格式
    // 格式1: ```action ... ```
    // 格式2: ```json ... ``` (如果包含 type 字段)
    // 格式3: 单独的 JSON 对象 (如果包含 type 和 params)
    const actionRegex = /```(?:action|json)?\s*([\s\S]*?)```/g
    let match
    let textResponse = response

    while ((match = actionRegex.exec(response)) !== null) {
      try {
        const content = match[1].trim()
        const actionData = JSON.parse(content)
        // 验证是否是有效的 action 格式
        if (actionData.type && typeof actionData.type === 'string') {
          actions.push({
            type: actionData.type,
            params: actionData.params || {},
          })
          textResponse = textResponse.replace(match[0], '')
          console.log('[WorkspaceAgent] 解析到操作:', actionData.type)
        }
      } catch (e) {
        // 解析失败，忽略这个代码块
      }
    }

    // 如果没有找到 action，尝试在文本中查找裸 JSON
    if (actions.length === 0) {
      const jsonRegex = /\{[\s\S]*?"type"\s*:\s*"[^"]+"/g
      let jsonMatch
      while ((jsonMatch = jsonRegex.exec(response)) !== null) {
        try {
          // 尝试找到完整的 JSON 对象
          let depth = 0
          let endIndex = jsonMatch.index
          for (let i = jsonMatch.index; i < response.length; i++) {
            if (response[i] === '{') depth++
            if (response[i] === '}') depth--
            if (depth === 0) {
              endIndex = i + 1
              break
            }
          }
          const jsonStr = response.substring(jsonMatch.index, endIndex)
          const actionData = JSON.parse(jsonStr)
          if (actionData.type && typeof actionData.type === 'string') {
            actions.push({
              type: actionData.type,
              params: actionData.params || {},
            })
            textResponse = textResponse.replace(jsonStr, '')
            console.log('[WorkspaceAgent] 从裸 JSON 解析到操作:', actionData.type)
          }
        } catch (e) {
          // 解析失败，忽略
        }
      }
    }

    console.log('[WorkspaceAgent] 共解析到', actions.length, '个操作')

    return {
      textResponse: textResponse.trim(),
      actions,
    }
  }

  /**
   * 执行操作
   */
  private async executeAction(action: AgentAction): Promise<AgentAction> {
    try {
      const p = action.params
      switch (action.type) {
        case 'create_spreadsheet':
          action.result = await this.actionCreateSpreadsheet({
            name: p.name as string,
            columns: p.columns as SpreadsheetColumn[],
            mergeFirstColumn: p.mergeFirstColumn as boolean | undefined,
          })
          break

        case 'add_column':
          action.result = await this.actionAddColumn({
            key: p.key as string,
            name: p.name as string,
            type: p.type as string | undefined,
          })
          break

        case 'add_columns':
          action.result = await this.actionAddColumns({
            columns: p.columns as SpreadsheetColumn[],
          })
          break

        case 'add_rows':
          action.result = await this.actionAddRows({
            rows: p.rows as SpreadsheetRow[],
          })
          break

        case 'update_cell':
          action.result = await this.actionUpdateCell({
            row: p.row as number,
            column: p.column as string,
            value: p.value,
          })
          break

        case 'update_column':
          action.result = await this.actionUpdateColumn({
            column: p.column as string | number,
            value: p.value,
          })
          break

        case 'delete_rows':
          action.result = await this.actionDeleteRows({
            rows: p.rows as number[] | undefined,
            range: p.range as { start: number; end: number } | undefined,
            condition: p.condition as { column: string; value: any } | undefined,
          })
          break

        case 'delete_column':
          action.result = await this.actionDeleteColumn({
            column: p.column as string | number,
          })
          break

        case 'rename_column':
          action.result = await this.actionRenameColumn({
            column: p.column as string | number,
            newName: p.newName as string,
          })
          break

        case 'insert_row':
          action.result = await this.actionInsertRow({
            index: p.index as number | undefined,
            data: p.data as Record<string, any> | undefined,
          })
          break

        case 'move_row':
          action.result = await this.actionMoveRow({
            from: p.from as number,
            to: p.to as number,
          })
          break

        case 'move_column':
          action.result = await this.actionMoveColumn({
            from: p.from as string | number,
            to: p.to as number,
          })
          break

        case 'duplicate_row':
          action.result = await this.actionDuplicateRow({
            index: p.index as number,
            count: p.count as number | undefined,
          })
          break

        case 'find_replace':
          action.result = await this.actionFindReplace({
            find: p.find as string,
            replace: p.replace as string,
            column: p.column as string | undefined,
            matchCase: p.matchCase as boolean | undefined,
            matchWhole: p.matchWhole as boolean | undefined,
          })
          break

        case 'clear_column':
          action.result = await this.actionClearColumn({
            column: p.column as string | number,
          })
          break

        case 'fill_column':
          action.result = await this.actionFillColumn({
            column: p.column as string | number,
            value: p.value as string | undefined,
            pattern: p.pattern as 'sequence' | 'copy' | undefined,
            start: p.start as number | undefined,
            sourceColumn: p.sourceColumn as string | undefined,
          })
          break

        case 'copy_column':
          action.result = await this.actionCopyColumn({
            column: p.column as string | number,
            newName: p.newName as string,
            position: p.position as 'after' | 'before' | 'end' | undefined,
          })
          break

        case 'swap_columns':
          action.result = await this.actionSwapColumns({
            column1: p.column1 as string | number,
            column2: p.column2 as string | number,
          })
          break

        case 'set_column_format':
          action.result = await this.actionSetColumnFormat({
            column: p.column as string,
            format: p.format as ColumnFormat,
          })
          break

        case 'import_from_upload':
          action.result = await this.actionImportFromUpload({
            fileId: p.fileId as string,
            sheetName: p.sheetName as string | undefined,
          })
          break

        case 'create_document':
          action.result = await this.actionCreateDocument({
            name: p.name as string,
            content: p.content as string,
          })
          break

        case 'generate_report':
          action.result = await this.actionGenerateReport({
            title: p.title as string,
            sources: p.sources as string[],
            outline: p.outline as string | undefined,
          })
          break

        case 'fetch_api_data':
          action.result = await this.actionFetchApiData({
            url: p.url as string,
            method: p.method as string | undefined,
            headers: p.headers as Record<string, string> | undefined,
            body: p.body,
          })
          break

        case 'get_uploaded_file': {
          const uploaded = this.context.uploadedFiles.get(p.fileId as string)
          if (!uploaded) {
            action.result = { error: '文件不存在或已过期' }
          } else if (uploaded.type === 'excel') {
            // Excel文件返回完整的sheets数据
            action.result = {
              fileId: p.fileId,
              type: uploaded.type,
              fileName: uploaded.fileName,
              sheets: uploaded.sheets,
            }
          } else {
            // PDF/Word返回完整内容
            action.result = {
              fileId: p.fileId,
              type: uploaded.type,
              fileName: uploaded.fileName,
              content: uploaded.content,
              contentLength: uploaded.content?.length || 0,
            }
          }
          break
        }

        // 外部工具调用
        case 'use_tool':
          action.result = await this.actionUseTool({
            name: p.name as string,
            params: p.params as Record<string, any>,
          })
          break

        // 第三方集成消息发送
        case 'send_dingtalk':
          action.result = await this.actionSendDingTalk({
            recipient: p.recipient as string,
            content: p.content as string,
            title: p.title as string | undefined,
          })
          break

        case 'sync_dingtalk_contacts':
          action.result = await this.actionSyncDingTalkContacts({
            deptId: p.deptId as string | undefined,
            includeSubDept: p.includeSubDept !== false,
          })
          break

        case 'send_feishu':
          action.result = await this.actionSendFeishu({
            recipient: p.recipient as string,
            content: p.content as string,
            title: p.title as string | undefined,
          })
          break

        case 'send_wechat_work':
          action.result = await this.actionSendWechatWork({
            recipient: p.recipient as string,
            content: p.content as string,
            title: p.title as string | undefined,
          })
          break

        // 跨项目数据访问操作
        case 'list_projects':
          action.result = await this.actionListProjects()
          break

        case 'list_project_documents':
          action.result = await this.actionListProjectDocuments({
            projectId: p.projectId as string,
          })
          break

        case 'get_document_content':
          action.result = await this.actionGetDocumentContent({
            documentId: p.documentId as string,
          })
          break

        case 'get_spreadsheet_data':
          action.result = await this.actionGetSpreadsheetData({
            documentId: p.documentId as string,
          })
          break

        // Python 高级操作
        case 'filter_rows':
          action.result = await this.actionFilterRows({
            condition: p.condition as string,
          })
          break

        case 'sort_rows':
          action.result = await this.actionSortRows({
            by: p.by as string | string[],
            ascending: p.ascending as boolean | undefined,
          })
          break

        case 'get_stats':
          action.result = await this.actionGetStats({
            columns: p.columns as string[] | undefined,
          })
          break

        case 'create_pivot':
          action.result = await this.actionCreatePivot({
            index: p.index as string | string[],
            columns: p.columns as string | string[] | undefined,
            values: p.values as string | string[] | undefined,
            aggfunc: p.aggfunc as string | undefined,
          })
          break

        case 'merge_sheets':
          action.result = await this.actionMergeSheets({
            rightName: p.rightName as string,
            on: p.on as string | string[],
            how: p.how as 'inner' | 'left' | 'right' | 'outer' | undefined,
          })
          break

        case 'execute_pandas':
          action.result = await this.actionExecutePandas({
            code: p.code as string,
          })
          break

        case 'create_word':
          action.result = await this.actionCreateWord({
            name: p.name as string,
            content: p.content as Array<Record<string, unknown>>,
          })
          break

        case 'create_pdf':
          action.result = await this.actionCreatePdf({
            name: p.name as string,
            content: p.content as Array<Record<string, unknown>>,
          })
          break

        // 跨表格数据操作
        case 'copy_data_from_spreadsheet':
          action.result = await this.actionCopyDataFromSpreadsheet({
            sourceDocumentId: p.sourceDocumentId as string,
            columns: p.columns as string[] | undefined,
            startRow: p.startRow as number | undefined,
            endRow: p.endRow as number | undefined,
            mode: p.mode as 'append' | 'replace' | undefined,
          })
          break

        case 'import_excel_to_current':
          action.result = await this.actionImportExcelToCurrent({
            fileId: p.fileId as string,
            sheetName: p.sheetName as string | undefined,
            columns: p.columns as string[] | undefined,
            startRow: p.startRow as number | undefined,
            endRow: p.endRow as number | undefined,
            mode: p.mode as 'append' | 'replace' | undefined,
          })
          break

        case 'update_cells':
          action.result = await this.actionUpdateCells({
            updates: p.updates as Array<{ row: number; column: string; value: any }>,
          })
          break

        default:
          action.error = `未知操作类型: ${action.type}`
      }
    } catch (e: any) {
      action.error = e.message
    }

    return action
  }

  // 操作实现

  /**
   * 生成唯一的表格名称（添加后缀）
   */
  private generateUniqueName(baseName: string, existingDocs: Document[]): string {
    const existingNames = new Set(existingDocs.map(d => d.name))

    if (!existingNames.has(baseName)) {
      return baseName
    }

    let suffix = 1
    let newName = `${baseName}_${suffix}`

    while (existingNames.has(newName)) {
      suffix++
      newName = `${baseName}_${suffix}`
    }

    return newName
  }

  private async actionCreateSpreadsheet(params: {
    name: string
    columns: SpreadsheetColumn[]
    mergeFirstColumn?: boolean
    allowDuplicate?: boolean
  }) {
    if (!this.context.currentProjectId) {
      throw new Error('请先选择一个项目')
    }

    logger.info('Spreadsheet', '创建表格', {
      name: params.name,
      columns: params.columns?.length || 0,
      mergeFirstColumn: params.mergeFirstColumn,
      allowDuplicate: params.allowDuplicate,
    })

    // 检查表格是否已存在
    const existingDocs = await this.projectService.listDocuments(this.context.currentProjectId)
    const existingSpreadsheet = existingDocs.find(
      d => d.type === 'spreadsheet' && d.name === params.name
    )

    let finalName = params.name

    if (existingSpreadsheet) {
      if (params.allowDuplicate) {
        // 生成唯一名称
        const spreadsheetDocs = existingDocs.filter(d => d.type === 'spreadsheet')
        finalName = this.generateUniqueName(params.name, spreadsheetDocs)

        logger.info('Spreadsheet', '表格名称已自动调整', {
          originalName: params.name,
          finalName,
        })
      } else {
        // 打开现有表格
        logger.warn('Spreadsheet', '表格已存在，将打开现有表格', {
          name: params.name,
          documentId: existingSpreadsheet.id,
        })

        const spreadsheet = await this.spreadsheetService.loadSpreadsheet(existingSpreadsheet.filePath)
        this.context.currentDocumentId = existingSpreadsheet.id
        this.context.currentSpreadsheet = spreadsheet

        return {
          documentId: existingSpreadsheet.id,
          columns: spreadsheet.columns.length,
          existed: true,
          message: `表格"${params.name}"已存在，已自动打开该表格`,
        }
      }
    }

    // 创建新文档记录（使用最终名称）
    const doc = await this.projectService.createDocument(
      this.context.currentProjectId,
      finalName,
      'spreadsheet'
    )

    logger.debug('Spreadsheet', '文档记录已创建', { documentId: doc.id })

    // 创建表格
    const spreadsheet = this.spreadsheetService.createSpreadsheet(
      params.columns || [],
      finalName
    )

    // 设置合并第一列选项
    if (params.mergeFirstColumn) {
      spreadsheet.mergeFirstColumn = true
    }

    // 保存
    await this.spreadsheetService.saveSpreadsheet(spreadsheet, doc.filePath)

    logger.info('Spreadsheet', '表格创建成功', {
      documentId: doc.id,
      name: params.name,
      filePath: doc.filePath,
    })

    // 设置为当前表格
    this.context.currentDocumentId = doc.id
    this.context.currentSpreadsheet = spreadsheet

    return {
      documentId: doc.id,
      columns: (params.columns || []).length,
      mergeFirstColumn: params.mergeFirstColumn,
      existed: false,
    }
  }

  private async actionAddColumn(params: {
    key: string
    name: string
    type?: string
  }) {
    if (!this.context.currentSpreadsheet) {
      throw new Error('没有打开的表格')
    }

    const column: SpreadsheetColumn = {
      key: params.key,
      name: params.name,
      type: (params.type as any) || 'text',
    }

    this.context.currentSpreadsheet = this.spreadsheetService.addColumn(
      this.context.currentSpreadsheet,
      column
    )

    await this.saveCurrentSpreadsheet()

    return { column }
  }

  private async actionAddColumns(params: { columns: SpreadsheetColumn[] }) {
    if (!this.context.currentSpreadsheet) {
      throw new Error('没有打开的表格')
    }

    console.log('[WorkspaceAgent] add_columns 操作, 列数:', params.columns?.length || 0)

    const addedColumns: string[] = []
    for (const col of params.columns || []) {
      const column: SpreadsheetColumn = {
        key: col.key || `col_${Date.now()}_${Math.random().toString(36).substr(2, 5)}`,
        name: col.name,
        type: col.type || 'text',
      }

      this.context.currentSpreadsheet = this.spreadsheetService.addColumn(
        this.context.currentSpreadsheet,
        column
      )
      addedColumns.push(column.name)
    }

    await this.saveCurrentSpreadsheet()

    return { addedColumns, count: addedColumns.length }
  }

  private async actionAddRows(params: { rows: SpreadsheetRow[] }) {
    if (!this.context.currentSpreadsheet) {
      throw new Error('没有打开的表格')
    }

    console.log('[WorkspaceAgent] add_rows 操作, 行数:', params.rows?.length || 0)
    console.log('[WorkspaceAgent] 当前表格列:', this.context.currentSpreadsheet.columns.map(c => `${c.key}(${c.name})`).join(', '))

    if (params.rows && params.rows.length > 0) {
      console.log('[WorkspaceAgent] 第一行数据键:', Object.keys(params.rows[0]).join(', '))
      console.log('[WorkspaceAgent] 第一行数据:', JSON.stringify(params.rows[0]))
    }

    // 尝试将 AI 传入的数据映射到正确的列 key
    // AI 可能使用列名（name）而不是列 key
    const mappedRows = params.rows.map(row => {
      const mappedRow: SpreadsheetRow = {}

      for (const [inputKey, value] of Object.entries(row)) {
        // 首先尝试直接使用 key
        const directMatch = this.context.currentSpreadsheet!.columns.find(c => c.key === inputKey)
        if (directMatch) {
          mappedRow[directMatch.key] = value
          continue
        }

        // 然后尝试用列名匹配
        const nameMatch = this.context.currentSpreadsheet!.columns.find(
          c => c.name === inputKey || c.name.toLowerCase() === inputKey.toLowerCase()
        )
        if (nameMatch) {
          mappedRow[nameMatch.key] = value
          continue
        }

        // 最后尝试模糊匹配（去除空格、下划线等）
        const normalizedInputKey = inputKey.toLowerCase().replace(/[\s_-]/g, '')
        const fuzzyMatch = this.context.currentSpreadsheet!.columns.find(c => {
          const normalizedKey = c.key.toLowerCase().replace(/[\s_-]/g, '')
          const normalizedName = c.name.toLowerCase().replace(/[\s_-]/g, '')
          return normalizedKey === normalizedInputKey || normalizedName === normalizedInputKey
        })
        if (fuzzyMatch) {
          mappedRow[fuzzyMatch.key] = value
        }
      }

      return mappedRow
    })

    console.log('[WorkspaceAgent] 映射后第一行:', mappedRows.length > 0 ? JSON.stringify(mappedRows[0]) : 'empty')

    // 检查并记录包含公式的单元格
    const formulaCells: string[] = []
    mappedRows.forEach((row, rowIdx) => {
      Object.entries(row).forEach(([key, value]) => {
        if (typeof value === 'string' && value.startsWith('=')) {
          formulaCells.push(`row${rowIdx}[${key}]="${value}"`)
        }
      })
    })
    if (formulaCells.length > 0) {
      console.log('[WorkspaceAgent] 📊 检测到公式单元格:', formulaCells.join(', '))
    }

    this.context.currentSpreadsheet = this.spreadsheetService.addRows(
      this.context.currentSpreadsheet,
      mappedRows
    )

    await this.saveCurrentSpreadsheet()

    return { addedCount: params.rows.length }
  }

  private async actionUpdateCell(params: {
    row: number
    column: string
    value: any
  }) {
    if (!this.context.currentSpreadsheet) {
      throw new Error('没有打开的表格')
    }

    // 记录是否在更新公式
    const isFormula = typeof params.value === 'string' && params.value.startsWith('=')
    console.log(`[WorkspaceAgent] update_cell: row=${params.row}, col=${params.column}, value="${params.value}"${isFormula ? ' 📊公式' : ''}`)

    this.context.currentSpreadsheet = this.spreadsheetService.updateCells(
      this.context.currentSpreadsheet,
      [params]
    )

    await this.saveCurrentSpreadsheet()

    return { updated: true }
  }

  private async actionUpdateColumn(params: {
    column: string | number
    value: any
  }) {
    if (!this.context.currentSpreadsheet) {
      throw new Error('没有打开的表格')
    }

    // 解析列标识（支持列索引、列key、列名）
    let targetColumn: { key: string; name: string } | undefined

    if (typeof params.column === 'number') {
      // 列索引（从0开始）
      if (params.column >= 0 && params.column < this.context.currentSpreadsheet.columns.length) {
        targetColumn = this.context.currentSpreadsheet.columns[params.column]
      }
    } else {
      // 列key或列名
      targetColumn = this.context.currentSpreadsheet.columns.find(
        c => c.key === params.column || c.name === params.column
      )
    }

    if (!targetColumn) {
      throw new Error(`找不到列: ${params.column}`)
    }

    // 更新该列所有行的值
    const rowCount = this.context.currentSpreadsheet.rows.length
    for (let i = 0; i < rowCount; i++) {
      this.context.currentSpreadsheet.rows[i][targetColumn.key] = params.value
    }

    await this.saveCurrentSpreadsheet()

    return {
      column: targetColumn.name,
      columnKey: targetColumn.key,
      updatedRows: rowCount,
      newValue: params.value,
    }
  }

  /**
   * 删除行操作
   * 支持三种模式：指定行索引、范围、条件
   */
  private async actionDeleteRows(params: {
    rows?: number[]
    range?: { start: number; end: number }
    condition?: { column: string; value: any }
  }) {
    if (!this.context.currentSpreadsheet) {
      throw new Error('没有打开的表格')
    }

    const rowsToDelete: number[] = []

    if (params.rows && params.rows.length > 0) {
      // 模式1：指定行索引
      rowsToDelete.push(...params.rows)
    } else if (params.range) {
      // 模式2：范围删除
      const start = Math.max(0, params.range.start)
      const end = Math.min(params.range.end, this.context.currentSpreadsheet.rows.length)
      for (let i = start; i < end; i++) {
        rowsToDelete.push(i)
      }
    } else if (params.condition) {
      // 模式3：条件删除
      const { column, value } = params.condition

      // 解析列标识
      let targetColumn: { key: string; name: string } | undefined
      if (typeof column === 'number') {
        if (column >= 0 && column < this.context.currentSpreadsheet.columns.length) {
          targetColumn = this.context.currentSpreadsheet.columns[column]
        }
      } else {
        targetColumn = this.context.currentSpreadsheet.columns.find(
          c => c.key === column || c.name === column
        )
      }

      if (!targetColumn) {
        throw new Error(`找不到列: ${column}`)
      }

      // 找出符合条件的行
      this.context.currentSpreadsheet.rows.forEach((row, index) => {
        if (row[targetColumn!.key] === value) {
          rowsToDelete.push(index)
        }
      })
    } else {
      throw new Error('请指定要删除的行：rows（行索引数组）、range（范围）或 condition（条件）')
    }

    if (rowsToDelete.length === 0) {
      return {
        deletedCount: 0,
        message: '没有找到符合条件的行',
      }
    }

    // 按索引从大到小排序，避免删除时索引错位
    rowsToDelete.sort((a, b) => b - a)

    // 删除重复的索引
    const uniqueRows = [...new Set(rowsToDelete)]

    // 验证索引有效性
    const invalidRows = uniqueRows.filter(
      i => i < 0 || i >= this.context.currentSpreadsheet!.rows.length
    )
    if (invalidRows.length > 0) {
      throw new Error(`行索引超出范围: ${invalidRows.join(', ')}`)
    }

    // 执行删除
    for (const rowIndex of uniqueRows) {
      this.context.currentSpreadsheet.rows.splice(rowIndex, 1)
    }

    await this.saveCurrentSpreadsheet()

    return {
      deletedCount: uniqueRows.length,
      remainingRows: this.context.currentSpreadsheet.rows.length,
    }
  }

  /**
   * 删除列操作
   */
  private async actionDeleteColumn(params: {
    column: string | number
  }) {
    if (!this.context.currentSpreadsheet) {
      throw new Error('没有打开的表格')
    }

    // 解析列标识
    let targetColumnIndex = -1
    let targetColumn: { key: string; name: string } | undefined

    if (typeof params.column === 'number') {
      // 列索引
      if (params.column >= 0 && params.column < this.context.currentSpreadsheet.columns.length) {
        targetColumnIndex = params.column
        targetColumn = this.context.currentSpreadsheet.columns[params.column]
      }
    } else {
      // 列key或列名
      targetColumnIndex = this.context.currentSpreadsheet.columns.findIndex(
        c => c.key === params.column || c.name === params.column
      )
      if (targetColumnIndex >= 0) {
        targetColumn = this.context.currentSpreadsheet.columns[targetColumnIndex]
      }
    }

    if (targetColumnIndex < 0 || !targetColumn) {
      throw new Error(`找不到列: ${params.column}`)
    }

    // 从列数组中删除
    this.context.currentSpreadsheet.columns.splice(targetColumnIndex, 1)

    // 从所有行中删除该列的数据
    for (const row of this.context.currentSpreadsheet.rows) {
      delete row[targetColumn.key]
    }

    await this.saveCurrentSpreadsheet()

    return {
      deletedColumn: targetColumn.name,
      deletedColumnKey: targetColumn.key,
      remainingColumns: this.context.currentSpreadsheet.columns.length,
    }
  }

  /**
   * 重命名列操作
   */
  private async actionRenameColumn(params: {
    column: string | number
    newName: string
  }) {
    if (!this.context.currentSpreadsheet) {
      throw new Error('没有打开的表格')
    }

    if (!params.newName || params.newName.trim() === '') {
      throw new Error('新列名不能为空')
    }

    // 解析列标识
    let targetColumnIndex = -1
    let targetColumn: SpreadsheetColumn | undefined

    if (typeof params.column === 'number') {
      // 列索引
      if (params.column >= 0 && params.column < this.context.currentSpreadsheet.columns.length) {
        targetColumnIndex = params.column
        targetColumn = this.context.currentSpreadsheet.columns[params.column]
      }
    } else {
      // 列key或列名
      targetColumnIndex = this.context.currentSpreadsheet.columns.findIndex(
        c => c.key === params.column || c.name === params.column
      )
      if (targetColumnIndex >= 0) {
        targetColumn = this.context.currentSpreadsheet.columns[targetColumnIndex]
      }
    }

    if (targetColumnIndex < 0 || !targetColumn) {
      throw new Error(`找不到列: ${params.column}`)
    }

    const oldName = targetColumn.name
    targetColumn.name = params.newName.trim()

    await this.saveCurrentSpreadsheet()

    return {
      oldName,
      newName: targetColumn.name,
      columnKey: targetColumn.key,
    }
  }

  /**
   * 在指定位置插入行
   */
  private async actionInsertRow(params: {
    index?: number
    data?: Record<string, any>
  }) {
    if (!this.context.currentSpreadsheet) {
      throw new Error('没有打开的表格')
    }

    // 创建新行数据
    const newRow: SpreadsheetRow = {}
    for (const col of this.context.currentSpreadsheet.columns) {
      newRow[col.key] = params.data?.[col.key] ?? params.data?.[col.name] ?? ''
    }

    // 确定插入位置
    const insertIndex = params.index ?? this.context.currentSpreadsheet.rows.length

    // 验证索引
    if (insertIndex < 0 || insertIndex > this.context.currentSpreadsheet.rows.length) {
      throw new Error(`插入位置超出范围: ${insertIndex}`)
    }

    // 插入行
    this.context.currentSpreadsheet.rows.splice(insertIndex, 0, newRow)

    await this.saveCurrentSpreadsheet()

    return {
      insertedAt: insertIndex,
      totalRows: this.context.currentSpreadsheet.rows.length,
    }
  }

  /**
   * 移动行位置
   */
  private async actionMoveRow(params: {
    from: number
    to: number
  }) {
    if (!this.context.currentSpreadsheet) {
      throw new Error('没有打开的表格')
    }

    const rowCount = this.context.currentSpreadsheet.rows.length

    // 验证索引
    if (params.from < 0 || params.from >= rowCount) {
      throw new Error(`源行索引超出范围: ${params.from}`)
    }
    if (params.to < 0 || params.to >= rowCount) {
      throw new Error(`目标行索引超出范围: ${params.to}`)
    }

    if (params.from === params.to) {
      return { moved: false, message: '源位置和目标位置相同' }
    }

    // 移动行
    const [movedRow] = this.context.currentSpreadsheet.rows.splice(params.from, 1)
    this.context.currentSpreadsheet.rows.splice(params.to, 0, movedRow)

    await this.saveCurrentSpreadsheet()

    return {
      moved: true,
      from: params.from,
      to: params.to,
    }
  }

  /**
   * 移动列位置
   */
  private async actionMoveColumn(params: {
    from: string | number
    to: number
  }) {
    if (!this.context.currentSpreadsheet) {
      throw new Error('没有打开的表格')
    }

    const columnCount = this.context.currentSpreadsheet.columns.length

    // 解析源列索引
    let fromIndex: number
    if (typeof params.from === 'number') {
      fromIndex = params.from
    } else {
      fromIndex = this.context.currentSpreadsheet.columns.findIndex(
        c => c.key === params.from || c.name === params.from
      )
      if (fromIndex < 0) {
        throw new Error(`找不到列: ${params.from}`)
      }
    }

    // 验证索引
    if (fromIndex < 0 || fromIndex >= columnCount) {
      throw new Error(`源列索引超出范围: ${fromIndex}`)
    }
    if (params.to < 0 || params.to >= columnCount) {
      throw new Error(`目标列索引超出范围: ${params.to}`)
    }

    if (fromIndex === params.to) {
      return { moved: false, message: '源位置和目标位置相同' }
    }

    // 移动列
    const [movedColumn] = this.context.currentSpreadsheet.columns.splice(fromIndex, 1)
    this.context.currentSpreadsheet.columns.splice(params.to, 0, movedColumn)

    await this.saveCurrentSpreadsheet()

    return {
      moved: true,
      columnName: movedColumn.name,
      from: fromIndex,
      to: params.to,
    }
  }

  /**
   * 复制行
   */
  private async actionDuplicateRow(params: {
    index: number
    count?: number
  }) {
    if (!this.context.currentSpreadsheet) {
      throw new Error('没有打开的表格')
    }

    const rowCount = this.context.currentSpreadsheet.rows.length

    // 验证索引
    if (params.index < 0 || params.index >= rowCount) {
      throw new Error(`行索引超出范围: ${params.index}`)
    }

    const copyCount = params.count ?? 1
    if (copyCount < 1) {
      throw new Error('复制次数必须大于0')
    }

    // 获取要复制的行
    const sourceRow = this.context.currentSpreadsheet.rows[params.index]

    // 复制行（深拷贝）
    for (let i = 0; i < copyCount; i++) {
      const newRow = { ...sourceRow }
      this.context.currentSpreadsheet.rows.splice(params.index + 1 + i, 0, newRow)
    }

    await this.saveCurrentSpreadsheet()

    return {
      duplicatedFrom: params.index,
      copiesCreated: copyCount,
      totalRows: this.context.currentSpreadsheet.rows.length,
    }
  }

  /**
   * 查找替换
   */
  private async actionFindReplace(params: {
    find: string
    replace: string
    column?: string
    matchCase?: boolean
    matchWhole?: boolean
  }) {
    if (!this.context.currentSpreadsheet) {
      throw new Error('没有打开的表格')
    }

    if (!params.find) {
      throw new Error('查找内容不能为空')
    }

    const matchCase = params.matchCase ?? false
    const matchWhole = params.matchWhole ?? false

    // 确定要搜索的列
    let columnsToSearch = this.context.currentSpreadsheet.columns
    if (params.column) {
      const targetCol = this.context.currentSpreadsheet.columns.find(
        c => c.key === params.column || c.name === params.column
      )
      if (!targetCol) {
        throw new Error(`找不到列: ${params.column}`)
      }
      columnsToSearch = [targetCol]
    }

    let replaceCount = 0

    // 遍历所有行和列
    for (const row of this.context.currentSpreadsheet.rows) {
      for (const col of columnsToSearch) {
        const cellValue = row[col.key]
        if (cellValue == null) continue

        const cellStr = String(cellValue)
        let searchStr = params.find
        let targetStr = cellStr

        // 处理大小写
        if (!matchCase) {
          searchStr = searchStr.toLowerCase()
          targetStr = targetStr.toLowerCase()
        }

        // 检查是否匹配
        let matched = false
        if (matchWhole) {
          matched = targetStr === searchStr
        } else {
          matched = targetStr.includes(searchStr)
        }

        if (matched) {
          // 执行替换
          if (matchWhole) {
            row[col.key] = params.replace
          } else {
            // 使用正则进行替换以保留原始大小写模式
            const regex = new RegExp(
              params.find.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'),
              matchCase ? 'g' : 'gi'
            )
            row[col.key] = cellStr.replace(regex, params.replace)
          }
          replaceCount++
        }
      }
    }

    await this.saveCurrentSpreadsheet()

    return {
      find: params.find,
      replace: params.replace,
      replaceCount,
      column: params.column || '全部列',
    }
  }

  /**
   * 清空列的所有值
   */
  private async actionClearColumn(params: { column: string | number }) {
    if (!this.context.currentSpreadsheet) {
      throw new Error('没有打开的表格')
    }

    // 查找列
    let targetCol: { key: string; name: string } | undefined
    if (typeof params.column === 'number') {
      targetCol = this.context.currentSpreadsheet.columns[params.column]
    } else {
      targetCol = this.context.currentSpreadsheet.columns.find(
        c => c.key === params.column || c.name === params.column
      )
    }

    if (!targetCol) {
      throw new Error(`找不到列: ${params.column}`)
    }

    // 清空所有行的该列值
    let clearedCount = 0
    for (const row of this.context.currentSpreadsheet.rows) {
      if (row[targetCol.key] !== '' && row[targetCol.key] != null) {
        row[targetCol.key] = ''
        clearedCount++
      }
    }

    await this.saveCurrentSpreadsheet()

    return {
      column: targetCol.name,
      clearedCount,
    }
  }

  /**
   * 填充列
   */
  private async actionFillColumn(params: {
    column: string | number
    value?: string
    pattern?: 'sequence' | 'copy'
    start?: number
    sourceColumn?: string
  }) {
    if (!this.context.currentSpreadsheet) {
      throw new Error('没有打开的表格')
    }

    // 查找目标列
    let targetCol: { key: string; name: string } | undefined
    if (typeof params.column === 'number') {
      targetCol = this.context.currentSpreadsheet.columns[params.column]
    } else {
      targetCol = this.context.currentSpreadsheet.columns.find(
        c => c.key === params.column || c.name === params.column
      )
    }

    if (!targetCol) {
      throw new Error(`找不到列: ${params.column}`)
    }

    let filledCount = 0

    if (params.pattern === 'sequence') {
      // 序号填充
      const start = params.start ?? 1
      for (let i = 0; i < this.context.currentSpreadsheet.rows.length; i++) {
        this.context.currentSpreadsheet.rows[i][targetCol.key] = start + i
        filledCount++
      }
    } else if (params.pattern === 'copy' && params.sourceColumn) {
      // 复制另一列
      const sourceCol = this.context.currentSpreadsheet.columns.find(
        c => c.key === params.sourceColumn || c.name === params.sourceColumn
      )
      if (!sourceCol) {
        throw new Error(`找不到源列: ${params.sourceColumn}`)
      }
      for (const row of this.context.currentSpreadsheet.rows) {
        row[targetCol.key] = row[sourceCol.key]
        filledCount++
      }
    } else if (params.value !== undefined) {
      // 固定值填充
      for (const row of this.context.currentSpreadsheet.rows) {
        row[targetCol.key] = params.value
        filledCount++
      }
    } else {
      throw new Error('必须提供 value 或 pattern 参数')
    }

    await this.saveCurrentSpreadsheet()

    return {
      column: targetCol.name,
      filledCount,
      pattern: params.pattern || 'value',
    }
  }

  /**
   * 复制列
   */
  private async actionCopyColumn(params: {
    column: string | number
    newName: string
    position?: 'after' | 'before' | 'end'
  }) {
    if (!this.context.currentSpreadsheet) {
      throw new Error('没有打开的表格')
    }

    // 查找源列
    let sourceColIndex: number
    let sourceCol: { key: string; name: string } | undefined
    if (typeof params.column === 'number') {
      sourceColIndex = params.column
      sourceCol = this.context.currentSpreadsheet.columns[sourceColIndex]
    } else {
      sourceColIndex = this.context.currentSpreadsheet.columns.findIndex(
        c => c.key === params.column || c.name === params.column
      )
      sourceCol = this.context.currentSpreadsheet.columns[sourceColIndex]
    }

    if (!sourceCol || sourceColIndex < 0) {
      throw new Error(`找不到列: ${params.column}`)
    }

    // 生成新列 key
    const newKey = `col_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`
    const newColumn = {
      key: newKey,
      name: params.newName,
    }

    // 确定插入位置
    const position = params.position || 'after'
    let insertIndex: number
    if (position === 'after') {
      insertIndex = sourceColIndex + 1
    } else if (position === 'before') {
      insertIndex = sourceColIndex
    } else {
      insertIndex = this.context.currentSpreadsheet.columns.length
    }

    // 插入新列
    this.context.currentSpreadsheet.columns.splice(insertIndex, 0, newColumn)

    // 复制数据
    for (const row of this.context.currentSpreadsheet.rows) {
      row[newKey] = row[sourceCol.key]
    }

    await this.saveCurrentSpreadsheet()

    return {
      sourceColumn: sourceCol.name,
      newColumn: params.newName,
      position,
      insertIndex,
    }
  }

  /**
   * 交换两列位置
   */
  private async actionSwapColumns(params: {
    column1: string | number
    column2: string | number
  }) {
    if (!this.context.currentSpreadsheet) {
      throw new Error('没有打开的表格')
    }

    // 查找第一列
    let index1: number
    if (typeof params.column1 === 'number') {
      index1 = params.column1
    } else {
      index1 = this.context.currentSpreadsheet.columns.findIndex(
        c => c.key === params.column1 || c.name === params.column1
      )
    }

    // 查找第二列
    let index2: number
    if (typeof params.column2 === 'number') {
      index2 = params.column2
    } else {
      index2 = this.context.currentSpreadsheet.columns.findIndex(
        c => c.key === params.column2 || c.name === params.column2
      )
    }

    if (index1 < 0 || index1 >= this.context.currentSpreadsheet.columns.length) {
      throw new Error(`找不到列: ${params.column1}`)
    }
    if (index2 < 0 || index2 >= this.context.currentSpreadsheet.columns.length) {
      throw new Error(`找不到列: ${params.column2}`)
    }

    if (index1 === index2) {
      return { swapped: false, message: '两列相同，无需交换' }
    }

    // 交换列位置
    const col1 = this.context.currentSpreadsheet.columns[index1]
    const col2 = this.context.currentSpreadsheet.columns[index2]
    this.context.currentSpreadsheet.columns[index1] = col2
    this.context.currentSpreadsheet.columns[index2] = col1

    await this.saveCurrentSpreadsheet()

    return {
      swapped: true,
      column1: col1.name,
      column2: col2.name,
      index1,
      index2,
    }
  }

  private async actionSetColumnFormat(params: {
    column: string
    format: ColumnFormat
  }) {
    if (!this.context.currentSpreadsheet) {
      throw new Error('没有打开的表格')
    }

    // 查找列（支持用列名或列key）
    const column = this.context.currentSpreadsheet.columns.find(
      c => c.key === params.column || c.name === params.column
    )

    if (!column) {
      throw new Error(`找不到列: ${params.column}`)
    }

    this.context.currentSpreadsheet = this.spreadsheetService.setColumnFormat(
      this.context.currentSpreadsheet,
      column.key,
      params.format
    )

    await this.saveCurrentSpreadsheet()

    return {
      column: column.name,
      format: params.format,
    }
  }

  private async actionImportFromUpload(params: {
    fileId: string
    sheetName?: string
  }) {
    if (!this.context.currentProjectId) {
      throw new Error('请先选择一个项目')
    }

    const uploaded = this.context.uploadedFiles.get(params.fileId)
    if (!uploaded) {
      throw new Error('找不到上传的文件')
    }

    if (uploaded.type !== 'excel' || !uploaded.sheets) {
      throw new Error('只能从 Excel 文件导入')
    }

    const sheet = params.sheetName
      ? uploaded.sheets.find(s => s.name === params.sheetName)
      : uploaded.sheets[0]

    if (!sheet) {
      throw new Error('找不到工作表')
    }

    // 转换为表格格式
    const columns: SpreadsheetColumn[] = sheet.headers.map((h, i) => ({
      key: `col_${i}`,
      name: h,
      type: 'text' as const,
    }))

    const rows: SpreadsheetRow[] = sheet.rows.map(row => {
      const rowData: SpreadsheetRow = {}
      columns.forEach((col, i) => {
        rowData[col.key] = row[i]
      })
      return rowData
    })

    // 如果有当前表格，合并数据
    if (this.context.currentSpreadsheet && this.context.currentDocumentId) {
      this.context.currentSpreadsheet = this.spreadsheetService.addRows(
        this.context.currentSpreadsheet,
        rows
      )
    } else {
      // 创建新表格文档
      const doc = await this.projectService.createDocument(
        this.context.currentProjectId,
        sheet.name || '导入的表格',
        'spreadsheet'
      )
      this.context.currentDocumentId = doc.id
      this.context.currentSpreadsheet = {
        columns,
        rows,
        metadata: { name: sheet.name },
      }
    }

    await this.saveCurrentSpreadsheet()

    return { importedRows: rows.length, documentId: this.context.currentDocumentId }
  }

  private async actionCreateDocument(params: {
    name: string
    content: string
  }) {
    if (!this.context.currentProjectId) {
      throw new Error('请先选择一个项目')
    }

    // 检测并拒绝二进制内容（如 xlsx/zip 文件的原始数据）
    // xlsx 文件以 "PK" 开头（ZIP 格式标识）
    if (params.content.startsWith('PK') || /^PK[\x00-\x1f]/.test(params.content)) {
      throw new Error('不能将二进制文件内容保存为文档。请使用 get_uploaded_file 获取文件数据后自行生成报告内容。')
    }

    // 检测其他常见的二进制文件标识
    const binaryPatterns = [
      /^\x00/, // NULL 字符开头
      /[\x00-\x08\x0b\x0c\x0e-\x1f]/, // 控制字符（排除换行、制表等）
    ]
    for (const pattern of binaryPatterns) {
      if (pattern.test(params.content.substring(0, 100))) {
        throw new Error('检测到二进制内容，不能保存为文档。请生成纯文本或 Markdown 格式的报告内容。')
      }
    }

    const doc = await this.projectService.createDocument(
      this.context.currentProjectId,
      params.name,
      'document'
    )

    // 保存内容为 Markdown
    await fs.writeFile(doc.filePath, params.content)

    return { documentId: doc.id }
  }

  private async actionGenerateReport(params: {
    title: string
    sources: string[]
    outline?: string
  }) {
    if (!this.context.currentProjectId) {
      throw new Error('请先选择一个项目')
    }

    // 收集源文档内容
    const sourceContents: string[] = []

    for (const sourceId of params.sources) {
      const doc = this.context.uploadedFiles.get(sourceId)
      if (doc) {
        sourceContents.push(this.documentParser.extractSummary(doc, 2000))
      }
    }

    // 使用 AI 生成报告
    const reportPrompt = `
请根据以下资料生成一份专业报告：

标题：${params.title}
${params.outline ? `大纲要求：${params.outline}` : ''}

参考资料：
${sourceContents.map((c, i) => `--- 资料 ${i + 1} ---\n${c}`).join('\n\n')}

请生成结构清晰、内容专业的报告。
`

    const reportContent = await this.aiService.chat([
      { role: 'user', content: reportPrompt },
    ])

    // 保存报告
    const doc = await this.projectService.createDocument(
      this.context.currentProjectId!,
      params.title,
      'report'
    )

    await fs.writeFile(doc.filePath, reportContent)

    return { documentId: doc.id, contentLength: reportContent.length }
  }

  private async actionFetchApiData(params: {
    url: string
    method?: string
    headers?: Record<string, string>
    body?: any
  }) {
    try {
      const response = await fetch(params.url, {
        method: params.method || 'GET',
        headers: params.headers,
        body: params.body ? JSON.stringify(params.body) : undefined,
      })

      if (!response.ok) {
        throw new Error(`API 请求失败: ${response.status} ${response.statusText}`)
      }

      const data = await response.json()

      // 如果是数组数据，尝试添加到表格
    if (Array.isArray(data) && data.length > 0) {
      if (this.context.currentSpreadsheet) {
        // 将 API 数据转换为行
        const columns = this.context.currentSpreadsheet.columns

        const rows: SpreadsheetRow[] = data.map(item => {
          const row: SpreadsheetRow = {}
          for (const col of columns) {
            // 尝试匹配列名
            const value = item[col.name] || item[col.key]
            if (value !== undefined) {
              row[col.key] = value
            }
          }
          return row
        })

        this.context.currentSpreadsheet = this.spreadsheetService.addRows(
          this.context.currentSpreadsheet,
          rows
        )

        await this.saveCurrentSpreadsheet()

        return { fetchedRows: rows.length }
      }
    }

    return { data }
    } catch (error) {
      console.error('[actionFetchApiData] API 请求失败:', error)
      if (error instanceof TypeError && error.message.includes('fetch failed')) {
        throw new Error(`网络请求失败: ${params.url}\n可能原因:\n1. 网络连接问题\n2. URL 不存在或无法访问\n3. CORS 策略阻止了跨域请求\n4. SSL 证书验证失败`)
      }
      throw error
    }
  }

  /**
   * 执行外部工具
   */
  private async actionUseTool(params: {
    name: string
    params?: Record<string, any>
  }) {
    const result = await this.toolManager.executeToolByName(
      params.name,
      params.params || {},
      this.credentialManager
    )

    if (!result.success) {
      throw new Error(result.error || '工具执行失败')
    }

    console.log('[actionUseTool] 工具返回数据类型:', Array.isArray(result.data) ? 'Array' : typeof result.data)
    console.log('[actionUseTool] 数据长度:', Array.isArray(result.data) ? result.data.length : 'N/A')
    console.log('[actionUseTool] 当前表格:', this.context.currentSpreadsheet ? '存在' : '不存在')

    // 如果返回的是数组数据，并且当前有表格，尝试将数据添加到表格
    if (Array.isArray(result.data) && result.data.length > 0 && this.context.currentSpreadsheet) {
      const columns = this.context.currentSpreadsheet.columns
      console.log('[actionUseTool] 表格列:', columns.map(c => c.key).join(', '))
      console.log('[actionUseTool] 数据字段示例:', Object.keys(result.data[0]).join(', '))

      const rows: SpreadsheetRow[] = result.data.map(item => {
        const row: SpreadsheetRow = {}
        for (const col of columns) {
          // 尝试匹配列名
          const value = item[col.name] || item[col.key]
          if (value !== undefined) {
            row[col.key] = value
          }
        }
        return row
      })

      console.log('[actionUseTool] 映射后的行数:', rows.length)
      console.log('[actionUseTool] 第一行数据:', JSON.stringify(rows[0]))

      this.context.currentSpreadsheet = this.spreadsheetService.addRows(
        this.context.currentSpreadsheet,
        rows
      )

      await this.saveCurrentSpreadsheet()

      return {
        toolName: params.name,
        success: true,
        fetchedRows: rows.length,
        executionTime: result.executionTime,
      }
    }

    return {
      toolName: params.name,
      success: true,
      data: result.data,
      executionTime: result.executionTime,
    }
  }

  /**
   * 同步钉钉通讯录
   */
  private async actionSyncDingTalkContacts(params: {
    deptId?: string
    includeSubDept: boolean
  }) {
    const integration = this.integrationManager.getIntegrationByPlatform('dingtalk')
    if (!integration) {
      throw new Error('未配置钉钉集成，请在设置中添加钉钉集成配置')
    }

    // 获取部门和通讯录数据
    const { departments, contacts } = await this.integrationManager.syncDingTalkContacts(
      integration.id,
      params.deptId,
      params.includeSubDept
    )

    // 步骤2&3: 创建钉钉部门表并写入数据
    if (departments.length > 0) {
      const deptColumns: SpreadsheetColumn[] = [
        { key: 'dept_id', name: '部门ID', type: 'text' },
        { key: 'name', name: '部门名称', type: 'text' },
        { key: 'parent_id', name: '父部门ID', type: 'text' },
      ]

      // 查找已存在的钉钉部门表
      const allDocs = await this.projectService.listDocuments(
        this.context.currentProjectId || ''
      )
      const existingDeptDocs = allDocs.filter((doc: any) => doc.name.startsWith('钉钉部门'))

      let deptTableName = '钉钉部门'
      if (existingDeptDocs.length > 0) {
        deptTableName = `钉钉部门(${existingDeptDocs.length + 1})`
      }

      await this.actionCreateSpreadsheet({
        name: deptTableName,
        columns: deptColumns,
      })

      if (this.context.currentSpreadsheet) {
        this.context.currentSpreadsheet = this.spreadsheetService.addRows(
          this.context.currentSpreadsheet,
          departments
        )
        await this.saveCurrentSpreadsheet()
      }
    }

    // 步骤5&6: 创建钉钉通讯录表并写入数据
    const contactColumns: SpreadsheetColumn[] = [
      { key: 'name', name: '姓名', type: 'text' },
      { key: 'mobile', name: '手机号', type: 'text' },
      { key: 'email', name: '邮箱', type: 'text' },
      { key: 'job_number', name: '工号', type: 'text' },
      { key: 'position', name: '职位', type: 'text' },
      { key: 'department', name: '部门', type: 'text' },
      { key: 'hired_date', name: '入职日期', type: 'text' },
      { key: 'active', name: '状态', type: 'text' },
    ]

    // 查找已存在的钉钉通讯录表
    const allContactDocs = await this.projectService.listDocuments(
      this.context.currentProjectId || ''
    )
    const existingContactDocs = allContactDocs.filter((doc: any) =>
      doc.name.startsWith('钉钉通讯录')
    )

    let contactTableName = '钉钉通讯录'
    if (existingContactDocs.length > 0) {
      contactTableName = `钉钉通讯录(${existingContactDocs.length + 1})`
    }

    await this.actionCreateSpreadsheet({
      name: contactTableName,
      columns: contactColumns,
    })

    if (this.context.currentSpreadsheet) {
      this.context.currentSpreadsheet = this.spreadsheetService.addRows(
        this.context.currentSpreadsheet,
        contacts
      )
      await this.saveCurrentSpreadsheet()
    }

    return {
      success: true,
      departmentsCount: departments.length,
      contactsCount: contacts.length,
      message: `成功同步 ${departments.length} 个部门, ${contacts.length} 条通讯录数据`,
    }
  }

  /**
   * 发送钉钉消息
   */
  private async actionSendDingTalk(params: {
    recipient: string
    content: string
    title?: string
  }) {
    // 获取启用的钉钉集成
    const integration = this.integrationManager.getIntegrationByPlatform('dingtalk')
    if (!integration) {
      throw new Error('未配置钉钉集成，请在设置中添加钉钉集成配置')
    }

    // 通过用户名发送消息
    const result = await this.integrationManager.sendDingTalkMessageByName(
      integration.id,
      {
        userName: params.recipient,
        content: params.content,
        title: params.title,
        messageType: 'text',
      }
    )

    if (!result.success) {
      if (result.matchedUsers && result.matchedUsers.length > 0) {
        throw new Error(
          `找到多个匹配用户: ${result.matchedUsers.map(u => u.name).join(', ')}，请提供更精确的用户名`
        )
      }
      throw new Error(result.error || '发送钉钉消息失败')
    }

    return {
      success: true,
      recipient: params.recipient,
      taskId: result.taskId,
      message: `消息已成功发送给 ${params.recipient}`,
    }
  }

  private async actionSendFeishu(params: {
    recipient: string
    content: string
    title?: string
  }) {
    // 获取启用的飞书集成
    const integration = this.integrationManager.getIntegrationByPlatform('feishu')
    if (!integration) {
      throw new Error('未配置飞书集成，请在设置中添加飞书集成配置')
    }

    const { appId, appSecret } = integration.config
    if (!appId || !appSecret) {
      throw new Error('飞书集成配置不完整，请检查 App ID 和 App Secret')
    }

    logger.info('Feishu', '开始发送飞书消息', { recipient: params.recipient })

    try {
      // 获取飞书 access token
      logger.debug('Feishu', '请求飞书 Token')
      const tokenResponse = await fetch('https://open.feishu.cn/open-apis/auth/v3/tenant_access_token/internal', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          app_id: appId,
          app_secret: appSecret,
        }),
      })

      const tokenText = await tokenResponse.text()
      let tokenData: any
      try {
        tokenData = JSON.parse(tokenText)
      } catch (e) {
        logger.error('Feishu', '飞书Token响应解析失败', { responseText: tokenText })
        throw new Error(`飞书认证响应解析失败: ${tokenText}`)
      }

      if (tokenData.code !== 0) {
        logger.error('Feishu', '飞书认证失败', { code: tokenData.code, msg: tokenData.msg })
        throw new Error(`飞书认证失败: ${tokenData.msg}`)
      }

      const token = tokenData.tenant_access_token
      logger.info('Feishu', '获取飞书Token成功', {
        tokenPrefix: token ? token.substring(0, 20) + '...' : 'undefined',
        expiresIn: tokenData.expires_in,
      })

      // 搜索飞书用户
      logger.debug('Feishu', '搜索飞书用户', { query: params.recipient })
      const searchResponse = await fetch('https://open.feishu.cn/open-apis/contact/v3/users/search', {
        method: 'POST',
        headers: {
          'Authorization': `Bearer ${token}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          query: params.recipient,
          page_size: 10,
        }),
      })

      const searchText = await searchResponse.text()
      let searchData: any
      try {
        searchData = JSON.parse(searchText)
      } catch (e) {
        logger.error('Feishu', '飞书搜索响应解析失败', { responseText: searchText })
        throw new Error(`飞书搜索响应解析失败: ${searchText}`)
      }

      if (searchData.code !== 0 || !searchData.data?.items || searchData.data.items.length === 0) {
        logger.warn('Feishu', '未找到飞书用户', {
          recipient: params.recipient,
          code: searchData.code,
          itemsCount: searchData.data?.items?.length || 0
        })
        throw new Error(`未找到飞书用户: ${params.recipient}`)
      }

      const user = searchData.data.items[0]
      const userId = user.user_id || user.open_id
      logger.info('Feishu', '找到飞书用户', { userId, userName: user.name })

      // 发送消息
      const messagePayload = {
        receive_id_type: 'user_id',
        receive_id: userId,
        content: JSON.stringify({
          text: params.content,
        }),
        msg_type: 'text',
      }
      logger.debug('Feishu', '准备发送飞书消息', {
        userId,
        contentLength: params.content.length,
      })

      const messageResponse = await fetch('https://open.feishu.cn/open-apis/im/v1/messages', {
        method: 'POST',
        headers: {
          'Authorization': `Bearer ${token}`,
          'Content-Type': 'application/json; charset=utf-8',
          'Accept': 'application/json',
        },
        body: JSON.stringify(messagePayload),
      })

      const responseText = await messageResponse.text()
      logger.debug('Feishu', '收到飞书API响应', {
        status: messageResponse.status,
        responseLength: responseText.length,
        responsePreview: responseText.substring(0, 100),
      })

      let messageData: any
      try {
        messageData = JSON.parse(responseText)
      } catch (e) {
        logger.error('Feishu', '飞书消息响应解析失败', {
          error: (e as any).message,
          responseText,
          responseLength: responseText.length,
        })
        throw new Error(`飞书API响应解析失败: ${responseText}`)
      }

      if (messageData.code !== 0) {
        logger.error('Feishu', '发送飞书消息失败', {
          code: messageData.code,
          msg: messageData.msg,
        })
        throw new Error(`发送飞书消息失败: ${messageData.msg}`)
      }

      logger.info('Feishu', '飞书消息发送成功', {
        recipient: params.recipient,
        messageId: messageData.data?.message_id,
      })

      return {
        success: true,
        recipient: params.recipient,
        messageId: messageData.data?.message_id,
        message: `消息已成功发送给飞书用户 ${params.recipient}`,
      }
    } catch (error: any) {
      logger.error('Feishu', '飞书消息发送过程出错', {
        error: error.message,
        stack: error.stack,
      })
      throw new Error(`飞书消息发送失败: ${error.message}`)
    }
  }

  private async actionSendWechatWork(params: {
    recipient: string
    content: string
    title?: string
  }) {
    // 获取启用的企业微信集成
    const integration = this.integrationManager.getIntegrationByPlatform('wechat_work')
    if (!integration) {
      throw new Error('未配置企业微信集成，请在设置中添加企业微信集成配置')
    }

    const { corpId, appId, appSecret } = integration.config
    if (!corpId || !appId || !appSecret) {
      throw new Error('企业微信集成配置不完整，请检查企业 ID、应用 AgentId 和应用 Secret')
    }

    try {
      // 获取企业微信 access token
      const tokenResponse = await fetch(
        `https://qyapi.weixin.qq.com/cgi-bin/gettoken?corpid=${encodeURIComponent(corpId)}&corpsecret=${encodeURIComponent(appSecret)}`
      )

      const tokenText = await tokenResponse.text()
      let tokenData: any
      try {
        tokenData = JSON.parse(tokenText)
      } catch (e) {
        throw new Error(`企业微信认证响应解析失败: ${tokenText}`)
      }

      if (tokenData.errcode !== 0) {
        throw new Error(`企业微信认证失败: ${tokenData.errmsg}`)
      }

      const token = tokenData.access_token

      // 搜索企业微信用户
      const searchResponse = await fetch(
        `https://qyapi.weixin.qq.com/cgi-bin/user/search?access_token=${token}`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            query_type: 1,
            query: params.recipient,
          }),
        }
      )

      const searchText = await searchResponse.text()
      let searchData: any
      try {
        searchData = JSON.parse(searchText)
      } catch (e) {
        throw new Error(`企业微信搜索响应解析失败: ${searchText}`)
      }

      if (searchData.errcode !== 0 || !searchData.touser) {
        throw new Error(`未找到企业微信用户: ${params.recipient}`)
      }

      // 发送消息
      const messageResponse = await fetch(
        `https://qyapi.weixin.qq.com/cgi-bin/message/send?access_token=${token}`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            touser: searchData.touser,
            msgtype: 'text',
            agentid: appId,
            text: {
              content: params.content,
            },
            safe: 0,
          }),
        }
      )

      const messageText = await messageResponse.text()
      let messageData: any
      try {
        messageData = JSON.parse(messageText)
      } catch (e) {
        throw new Error(`企业微信消息发送响应解析失败: ${messageText}`)
      }

      if (messageData.errcode !== 0) {
        throw new Error(`发送企业微信消息失败: ${messageData.errmsg}`)
      }

      return {
        success: true,
        recipient: params.recipient,
        messageId: messageData.msgid,
        message: `消息已成功发送给企业微信用户 ${params.recipient}`,
      }
    } catch (error: any) {
      throw new Error(`企业微信消息发送失败: ${error.message}`)
    }
  }

  private async saveCurrentSpreadsheet() {
    if (!this.context.currentSpreadsheet || !this.context.currentDocumentId) {
      return
    }

    const doc = await this.projectService.getDocument(this.context.currentDocumentId)
    if (doc) {
      await this.spreadsheetService.saveSpreadsheet(
        this.context.currentSpreadsheet,
        doc.filePath
      )
    }
  }

  /**
   * 获取当前表格预览
   */
  getCurrentSpreadsheetPreview(): string | null {
    if (!this.context.currentSpreadsheet) return null
    return this.spreadsheetService.getPreview(this.context.currentSpreadsheet)
  }

  /**
   * 手动更新单元格
   */
  async updateCell(rowIndex: number, columnKey: string, value: any): Promise<Spreadsheet | null> {
    if (!this.context.currentSpreadsheet) {
      throw new Error('没有打开的表格')
    }

    // 确保行存在
    if (rowIndex < 0 || rowIndex >= this.context.currentSpreadsheet.rows.length) {
      throw new Error('行索引超出范围')
    }

    // 更新单元格
    this.context.currentSpreadsheet.rows[rowIndex][columnKey] = value

    // 保存
    await this.saveCurrentSpreadsheet()

    return this.context.currentSpreadsheet
  }

  /**
   * 手动添加新行
   */
  async addRow(rowData?: Record<string, any>): Promise<Spreadsheet | null> {
    if (!this.context.currentSpreadsheet) {
      throw new Error('没有打开的表格')
    }

    // 创建空行或使用提供的数据
    const newRow: SpreadsheetRow = rowData || {}

    // 确保所有列都有值（即使是空的）
    for (const col of this.context.currentSpreadsheet.columns) {
      if (!(col.key in newRow)) {
        newRow[col.key] = ''
      }
    }

    this.context.currentSpreadsheet.rows.push(newRow)

    // 保存
    await this.saveCurrentSpreadsheet()

    return this.context.currentSpreadsheet
  }

  /**
   * 手动删除行
   */
  async deleteRow(rowIndex: number): Promise<Spreadsheet | null> {
    if (!this.context.currentSpreadsheet) {
      throw new Error('没有打开的表格')
    }

    if (rowIndex < 0 || rowIndex >= this.context.currentSpreadsheet.rows.length) {
      throw new Error('行索引超出范围')
    }

    this.context.currentSpreadsheet.rows.splice(rowIndex, 1)

    // 保存
    await this.saveCurrentSpreadsheet()

    return this.context.currentSpreadsheet
  }

  /**
   * 手动添加列
   */
  async addColumnManual(columnName: string): Promise<Spreadsheet | null> {
    if (!this.context.currentSpreadsheet) {
      throw new Error('没有打开的表格')
    }

    // 生成唯一的列 key
    const columnKey = `col_${Date.now()}`

    const newColumn: SpreadsheetColumn = {
      key: columnKey,
      name: columnName,
      type: 'text',
    }

    this.context.currentSpreadsheet.columns.push(newColumn)

    // 为所有现有行添加该列的空值
    for (const row of this.context.currentSpreadsheet.rows) {
      row[columnKey] = ''
    }

    // 保存
    await this.saveCurrentSpreadsheet()

    return this.context.currentSpreadsheet
  }

  /**
   * 排序表格
   */
  async sortSpreadsheet(columnKey: string, ascending: boolean = true): Promise<Spreadsheet | null> {
    if (!this.context.currentSpreadsheet) {
      throw new Error('没有打开的表格')
    }

    const column = this.context.currentSpreadsheet.columns.find(c => c.key === columnKey)
    if (!column) {
      throw new Error('列不存在')
    }

    this.context.currentSpreadsheet.rows.sort((a, b) => {
      const aVal = a[columnKey]
      const bVal = b[columnKey]

      // 空值排在最后
      if (aVal === null || aVal === undefined || aVal === '') return ascending ? 1 : -1
      if (bVal === null || bVal === undefined || bVal === '') return ascending ? -1 : 1
      if (aVal === bVal) return 0

      // 数字比较
      if (typeof aVal === 'number' && typeof bVal === 'number') {
        return ascending ? aVal - bVal : bVal - aVal
      }

      // 字符串比较（支持中文和数字混合排序）
      const strA = String(aVal)
      const strB = String(bVal)
      const comparison = strA.localeCompare(strB, 'zh-CN', { numeric: true })
      return ascending ? comparison : -comparison
    })

    await this.saveCurrentSpreadsheet()
    return this.context.currentSpreadsheet
  }

  /**
   * 获取当前表格数据
   */
  getCurrentSpreadsheet(): Spreadsheet | undefined {
    return this.context.currentSpreadsheet
  }

  /**
   * 获取当前表格的格式化数据（包含公式计算结果）
   */
  getFormattedSpreadsheet(): {
    columns: SpreadsheetColumn[]
    rows: Array<Record<string, { raw: any; formatted: string; isFormula: boolean; error?: string }>>
  } | null {
    if (!this.context.currentSpreadsheet) return null

    // 创建跨表格引用的获取器
    const tableGetter: TableGetter = (_tableName: string) => {
      // 目前简化实现：同步方式难以实现跨表格引用
      // 后续可以通过预加载表格数据来支持
      return null
    }

    return this.spreadsheetService.getFormattedSpreadsheet(
      this.context.currentSpreadsheet,
      tableGetter
    )
  }

  /**
   * 获取可用的公式函数列表
   */
  getAvailableFunctions() {
    return this.spreadsheetService.getAvailableFunctions()
  }

  /**
   * 获取可用的格式类型列表
   */
  getAvailableFormats() {
    return this.spreadsheetService.getAvailableFormats()
  }

  /**
   * 设置列格式
   */
  async setColumnFormat(columnKey: string, format: ColumnFormat): Promise<Spreadsheet | null> {
    if (!this.context.currentSpreadsheet) {
      throw new Error('没有打开的表格')
    }

    this.context.currentSpreadsheet = this.spreadsheetService.setColumnFormat(
      this.context.currentSpreadsheet,
      columnKey,
      format
    )

    await this.saveCurrentSpreadsheet()
    return this.context.currentSpreadsheet
  }

  /**
   * 清除对话历史
   */
  clearHistory() {
    this.context.conversationHistory = []
    this.context.currentConversationId = undefined
  }

  /**
   * 创建新对话
   */
  async createConversation(title?: string): Promise<string> {
    if (!this.context.currentProjectId) {
      throw new Error('请先选择一个项目')
    }

    // 生成对话标题
    const convTitle = title || `对话 ${new Date().toLocaleString('zh-CN')}`

    // 创建对话文档
    const doc = await this.projectService.createDocument(
      this.context.currentProjectId,
      convTitle,
      'conversation'
    )

    // 初始化对话数据
    const conversationData: ConversationData = {
      id: doc.id,
      projectId: this.context.currentProjectId,
      title: convTitle,
      messages: [],
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    }

    await fs.writeFile(doc.filePath, JSON.stringify(conversationData, null, 2))

    this.context.currentConversationId = doc.id
    this.context.conversationHistory = []

    return doc.id
  }

  /**
   * 加载对话
   */
  async loadConversation(conversationId: string): Promise<ConversationData | null> {
    const doc = await this.projectService.getDocument(conversationId)
    if (!doc || doc.type !== 'conversation') {
      return null
    }

    try {
      const content = await fs.readFile(doc.filePath, 'utf-8')
      const data = JSON.parse(content) as ConversationData

      this.context.currentConversationId = conversationId
      this.context.conversationHistory = data.messages

      return data
    } catch {
      return null
    }
  }

  /**
   * 保存当前对话
   */
  async saveCurrentConversation(): Promise<void> {
    if (!this.context.currentConversationId || !this.context.currentProjectId) {
      return
    }

    const doc = await this.projectService.getDocument(this.context.currentConversationId)
    if (!doc) {
      return
    }

    // 更新对话标题（使用第一条用户消息的前20个字符）
    let title = doc.name
    const firstUserMsg = this.context.conversationHistory.find(m => m.role === 'user')
    if (firstUserMsg && doc.name.startsWith('对话 ')) {
      title = firstUserMsg.content.slice(0, 30) + (firstUserMsg.content.length > 30 ? '...' : '')
      await this.projectService.updateDocument(doc.id, { name: title })
    }

    const conversationData: ConversationData = {
      id: doc.id,
      projectId: this.context.currentProjectId,
      title,
      messages: this.context.conversationHistory,
      createdAt: doc.createdAt.toString(),
      updatedAt: new Date().toISOString(),
    }

    await fs.writeFile(doc.filePath, JSON.stringify(conversationData, null, 2))
  }

  /**
   * 获取当前对话ID
   */
  getCurrentConversationId(): string | undefined {
    return this.context.currentConversationId
  }

  /**
   * 获取当前对话历史
   */
  getConversationHistory(): Message[] {
    return this.context.conversationHistory
  }

  /**
   * 删除对话
   */
  async deleteConversation(conversationId: string): Promise<void> {
    // 删除文档记录和文件
    await this.projectService.deleteDocument(conversationId)

    // 如果删除的是当前对话，清空上下文
    if (this.context.currentConversationId === conversationId) {
      this.context.currentConversationId = undefined
      this.context.conversationHistory = []
    }
  }

  // ============ 跨项目数据访问操作实现 ============

  /**
   * 列出所有可用项目
   */
  private async actionListProjects() {
    const projects = await this.projectService.listProjects()
    return {
      projects: projects.map(p => ({
        id: p.id,
        name: p.name,
        description: p.description,
        createdAt: p.createdAt,
      })),
      count: projects.length,
    }
  }

  /**
   * 列出指定项目的所有文档
   */
  private async actionListProjectDocuments(params: { projectId: string }) {
    const project = await this.projectService.getProject(params.projectId)
    if (!project) {
      throw new Error('项目不存在')
    }

    const docs = await this.projectService.listDocuments(params.projectId)
    // 过滤掉对话记录
    const nonConvDocs = docs.filter(d => d.type !== 'conversation')

    return {
      projectName: project.name,
      documents: nonConvDocs.map(d => ({
        id: d.id,
        name: d.name,
        type: d.type,
        createdAt: d.createdAt,
        updatedAt: d.updatedAt,
      })),
      count: nonConvDocs.length,
    }
  }

  /**
   * 获取文档内容（支持文本/Markdown文档）
   */
  private async actionGetDocumentContent(params: { documentId: string }) {
    const doc = await this.projectService.getDocument(params.documentId)
    if (!doc) {
      throw new Error('文档不存在')
    }

    if (doc.type === 'spreadsheet') {
      throw new Error('表格数据请使用 get_spreadsheet_data 操作')
    }

    try {
      const content = await fs.readFile(doc.filePath, 'utf-8')

      // 如果是 JSON 格式（如对话），尝试解析
      if (doc.filePath.endsWith('.json')) {
        try {
          const parsed = JSON.parse(content)
          return {
            documentId: doc.id,
            name: doc.name,
            type: doc.type,
            content: parsed,
            format: 'json',
          }
        } catch {
          // 非 JSON，返回原始内容
        }
      }

      return {
        documentId: doc.id,
        name: doc.name,
        type: doc.type,
        content: content,
        format: 'text',
        contentLength: content.length,
      }
    } catch (error: any) {
      throw new Error(`读取文档失败: ${error.message}`)
    }
  }


  /**
   * 获取表格的完整数据
   */
  private async actionGetSpreadsheetData(params: { documentId: string }) {
    const doc = await this.projectService.getDocument(params.documentId)
    if (!doc) {
      throw new Error('文档不存在')
    }

    if (doc.type !== 'spreadsheet') {
      throw new Error('该文档不是表格类型')
    }

    try {
      const spreadsheet = await this.spreadsheetService.loadSpreadsheet(doc.filePath)

      return {
        documentId: doc.id,
        name: doc.name,
        columns: spreadsheet.columns.map(c => ({
          key: c.key,
          name: c.name,
          type: c.type,
        })),
        rows: spreadsheet.rows,
        rowCount: spreadsheet.rows.length,
        columnCount: spreadsheet.columns.length,
        preview: this.spreadsheetService.getPreview(spreadsheet, 10),
      }
    } catch (error: any) {
      throw new Error(`读取表格失败: ${error.message}`)
    }
  }

  // ============ Python 高级操作实现 ============

  private async actionFilterRows(params: { condition: string }) {
    if (!this.pythonBridge || !this.context.currentSpreadsheetName) {
      throw new Error('Python 引擎未启用或没有打开的表格')
    }

    const result = await this.pythonBridge.filterRows(
      this.context.currentSpreadsheetName,
      params.condition
    ) as { name: string; row_count: number; preview: Record<string, unknown>[] }

    // 更新当前表格名为筛选结果
    this.context.currentSpreadsheetName = result.name

    return {
      newName: result.name,
      rowCount: result.row_count,
      preview: result.preview,
    }
  }

  private async actionSortRows(params: {
    by: string | string[]
    ascending?: boolean
  }) {
    if (!this.pythonBridge || !this.context.currentSpreadsheetName) {
      throw new Error('Python 引擎未启用或没有打开的表格')
    }

    const result = await this.pythonBridge.sortRows(
      this.context.currentSpreadsheetName,
      params.by,
      params.ascending !== false
    ) as { row_count: number; preview: Record<string, unknown>[] }

    return {
      rowCount: result.row_count,
      preview: result.preview,
    }
  }

  private async actionGetStats(params: { columns?: string[] }) {
    if (!this.pythonBridge || !this.context.currentSpreadsheetName) {
      throw new Error('Python 引擎未启用或没有打开的表格')
    }

    const result = await this.pythonBridge.getStats(
      this.context.currentSpreadsheetName,
      params.columns
    )

    return result
  }

  private async actionCreatePivot(params: {
    index: string | string[]
    columns?: string | string[]
    values?: string | string[]
    aggfunc?: string
  }) {
    if (!this.pythonBridge || !this.context.currentSpreadsheetName) {
      throw new Error('Python 引擎未启用或没有打开的表格')
    }

    const result = await this.pythonBridge.createPivot(
      this.context.currentSpreadsheetName,
      params.index,
      {
        columns: params.columns,
        values: params.values,
        aggfunc: params.aggfunc,
      }
    ) as { name: string; shape: number[]; preview: Record<string, unknown>[] }

    return {
      pivotName: result.name,
      shape: result.shape,
      preview: result.preview,
    }
  }

  private async actionMergeSheets(params: {
    rightName: string
    on: string | string[]
    how?: 'inner' | 'left' | 'right' | 'outer'
  }) {
    if (!this.pythonBridge || !this.context.currentSpreadsheetName) {
      throw new Error('Python 引擎未启用或没有打开的表格')
    }

    const result = await this.pythonBridge.mergeSheets(
      this.context.currentSpreadsheetName,
      params.rightName,
      params.on,
      params.how || 'inner'
    ) as { name: string; row_count: number; columns: string[]; preview: Record<string, unknown>[] }

    // 更新当前表格名为合并结果
    this.context.currentSpreadsheetName = result.name

    return {
      mergedName: result.name,
      rowCount: result.row_count,
      columns: result.columns,
      preview: result.preview,
    }
  }

  private async actionExecutePandas(params: { code: string }) {
    if (!this.pythonBridge) {
      throw new Error('Python 引擎未启用')
    }

    // 准备当前表格数据
    const dataframes: Record<string, unknown> = {}
    if (this.context.currentSpreadsheet && this.context.currentSpreadsheetName) {
      dataframes[this.context.currentSpreadsheetName] = {
        rows: this.context.currentSpreadsheet.rows,
      }
      // 添加简写 df
      dataframes['df'] = dataframes[this.context.currentSpreadsheetName]
    }

    const result = await this.pythonBridge.executePandas(params.code, dataframes) as {
      success: boolean
      stdout: string
      stderr: string
      result: unknown
      error?: string
    }

    if (!result.success) {
      throw new Error(result.error || '代码执行失败')
    }

    return {
      output: result.stdout,
      result: result.result,
    }
  }

  private async actionCreateWord(params: {
    name: string
    content: Array<Record<string, unknown>>
  }) {
    if (!this.pythonBridge || !this.context.currentProjectId) {
      throw new Error('Python 引擎未启用或请先选择项目')
    }

    // 创建文档记录
    const doc = await this.projectService.createDocument(
      this.context.currentProjectId,
      params.name,
      'document'
    )

    // 使用 Python 创建 Word 文档
    await this.pythonBridge.createWord(doc.filePath, params.content as any)

    return {
      documentId: doc.id,
      filePath: doc.filePath,
    }
  }

  private async actionCreatePdf(params: {
    name: string
    content: Array<Record<string, unknown>>
  }) {
    if (!this.pythonBridge || !this.context.currentProjectId) {
      throw new Error('Python 引擎未启用或请先选择项目')
    }

    // 确保文件扩展名为 .pdf
    const fileName = params.name.endsWith('.pdf') ? params.name : `${params.name}.pdf`

    // 创建文档记录
    const doc = await this.projectService.createDocument(
      this.context.currentProjectId,
      fileName,
      'report'
    )

    // 使用 Python 创建 PDF 文档
    await this.pythonBridge.createPdf(doc.filePath, params.content as any)

    return {
      documentId: doc.id,
      filePath: doc.filePath,
    }
  }

  /**
   * 在 Python 引擎中创建表格（当使用 Python 模式时）
   * @internal 供内部使用，未来扩展时调用
   */
  async syncSpreadsheetToPython(): Promise<void> {
    if (!this.pythonBridge || !this.context.currentSpreadsheet) {
      return
    }

    const name = this.context.currentSpreadsheetName || 'current_sheet'
    const columns = this.context.currentSpreadsheet.columns.map(c => ({
      name: c.name,
      key: c.key,
    }))

    await this.pythonBridge.spreadsheetFromJson(
      name,
      columns,
      this.context.currentSpreadsheet.rows
    )

    this.context.currentSpreadsheetName = name
  }

  /**
   * 从 Python 引擎同步表格数据
   * @internal 供内部使用，未来扩展时调用
   */
  async syncSpreadsheetFromPython(): Promise<void> {
    if (!this.pythonBridge || !this.context.currentSpreadsheetName) {
      return
    }

    const data = await this.pythonBridge.spreadsheetToJson(
      this.context.currentSpreadsheetName
    ) as {
      columns: Array<{ key: string; name: string; dtype: string }>
      rows: Array<Record<string, unknown>>
    }

    if (this.context.currentSpreadsheet) {
      this.context.currentSpreadsheet.columns = data.columns.map(c => ({
        key: c.key,
        name: c.name,
        type: this.dtypeToColumnType(c.dtype),
      }))
      this.context.currentSpreadsheet.rows = data.rows as SpreadsheetRow[]
    }
  }

  private dtypeToColumnType(dtype: string): 'text' | 'number' | 'date' {
    if (dtype.includes('int') || dtype.includes('float')) {
      return 'number'
    }
    if (dtype.includes('datetime')) {
      return 'date'
    }
    return 'text'
  }

  // ============ 跨表格数据操作实现 ============

  /**
   * 从另一个表格复制数据到当前表格（智能匹配列名）
   */
  private async actionCopyDataFromSpreadsheet(params: {
    sourceDocumentId: string
    columns?: string[]
    startRow?: number
    endRow?: number
    mode?: 'append' | 'replace'
    smartMatch?: boolean  // 是否智能匹配列名，默认 true
  }) {
    if (!this.context.currentSpreadsheet) {
      throw new Error('请先打开一个表格')
    }

    logger.info('Spreadsheet', '开始复制表格数据', {
      sourceDocumentId: params.sourceDocumentId,
      columns: params.columns,
      mode: params.mode,
      smartMatch: params.smartMatch ?? true,
    })

    // 获取源表格数据
    const sourceDoc = await this.projectService.getDocument(params.sourceDocumentId)
    if (!sourceDoc) {
      throw new Error('源文档不存在')
    }
    if (sourceDoc.type !== 'spreadsheet') {
      throw new Error('源文档不是表格类型')
    }

    const sourceSpreadsheet = await this.spreadsheetService.loadSpreadsheet(sourceDoc.filePath)
    logger.debug('Spreadsheet', '源表格加载成功', {
      sourceName: sourceDoc.name,
      columns: sourceSpreadsheet.columns.length,
      rows: sourceSpreadsheet.rows.length,
    })

    // 筛选行
    let sourceRows = sourceSpreadsheet.rows
    if (params.startRow !== undefined || params.endRow !== undefined) {
      const start = params.startRow ?? 0
      const end = params.endRow ?? sourceRows.length
      sourceRows = sourceRows.slice(start, end)
      logger.debug('Spreadsheet', '筛选行范围', { start, end, filteredRows: sourceRows.length })
    }

    // 智能列匹配
    const smartMatch = params.smartMatch ?? true
    let columnMapping: { sourceCol: SpreadsheetColumn, targetCol: SpreadsheetColumn }[] = []

    if (smartMatch) {
      // 智能匹配：根据列名自动匹配
      columnMapping = this.smartMatchColumns(sourceSpreadsheet.columns, this.context.currentSpreadsheet.columns)
      logger.info('Spreadsheet', '智能列匹配完成', {
        matchedColumns: columnMapping.length,
        mappings: columnMapping.map(m => ({
          source: `${m.sourceCol.name}(${m.sourceCol.key})`,
          target: `${m.targetCol.name}(${m.targetCol.key})`,
        }))
      })
    } else {
      // 精确匹配：只匹配完全相同的列
      columnMapping = this.exactMatchColumns(sourceSpreadsheet.columns, this.context.currentSpreadsheet.columns, params.columns)
    }

    if (columnMapping.length === 0) {
      throw new Error('没有找到匹配的列，无法复制数据')
    }

    // 转换数据：根据映射关系转换列
    const convertedRows = this.convertRowsWithMapping(sourceRows, columnMapping)

    const mode = params.mode ?? 'append'
    logger.debug('Spreadsheet', '数据转换完成', {
      mode,
      sourceRows: sourceRows.length,
      convertedRows: convertedRows.length,
      columnMappings: columnMapping.length,
    })

    if (mode === 'replace') {
      // 替换模式：清空现有数据并添加新数据
      this.context.currentSpreadsheet.rows = convertedRows
      logger.info('Spreadsheet', '替换模式：已替换数据', { rowsCount: convertedRows.length })
    } else {
      // 追加模式：在现有数据后添加
      this.context.currentSpreadsheet.rows.push(...convertedRows)
      logger.info('Spreadsheet', '追加模式：已追加数据', {
        existingRows: this.context.currentSpreadsheet.rows.length - convertedRows.length,
        addedRows: convertedRows.length,
      })
    }

    await this.saveCurrentSpreadsheet()

    return {
      copiedRowCount: convertedRows.length,
      matchedColumnCount: columnMapping.length,
      totalRows: this.context.currentSpreadsheet.rows.length,
      mode,
      columnMappings: columnMapping.map(m => ({
        sourceColumn: m.sourceCol.name,
        targetColumn: m.targetCol.name,
      })),
    }
  }

  /**
   * 智能匹配列：根据列名自动匹配
   */
  private smartMatchColumns(
    sourceColumns: SpreadsheetColumn[],
    targetColumns: SpreadsheetColumn[]
  ): { sourceCol: SpreadsheetColumn, targetCol: SpreadsheetColumn }[] {
    const mappings: { sourceCol: SpreadsheetColumn, targetCol: SpreadsheetColumn }[] = []
    const usedTargetKeys = new Set<string>()

    // 首先尝试精确匹配（key 和 name 都匹配）
    for (const sourceCol of sourceColumns) {
      for (const targetCol of targetColumns) {
        if (
          !usedTargetKeys.has(targetCol.key) &&
          (sourceCol.key === targetCol.key || sourceCol.name.toLowerCase() === targetCol.name.toLowerCase())
        ) {
          mappings.push({ sourceCol, targetCol })
          usedTargetKeys.add(targetCol.key)
          break
        }
      }
    }

    // 然后尝试模糊匹配（包含关系）
    for (const sourceCol of sourceColumns) {
      // 跳过已匹配的源列
      if (mappings.some(m => m.sourceCol.key === sourceCol.key)) {
        continue
      }

      for (const targetCol of targetColumns) {
        if (
          !usedTargetKeys.has(targetCol.key) &&
          this.columnsAreSimilar(sourceCol, targetCol)
        ) {
          mappings.push({ sourceCol, targetCol })
          usedTargetKeys.add(targetCol.key)
          break
        }
      }
    }

    return mappings
  }

  /**
   * 精确匹配列
   */
  private exactMatchColumns(
    sourceColumns: SpreadsheetColumn[],
    targetColumns: SpreadsheetColumn[],
    specifiedColumns?: string[]
  ): { sourceCol: SpreadsheetColumn, targetCol: SpreadsheetColumn }[] {
    const mappings: { sourceCol: SpreadsheetColumn, targetCol: SpreadsheetColumn }[] = []

    let sourceColsToMatch = sourceColumns
    if (specifiedColumns && specifiedColumns.length > 0) {
      sourceColsToMatch = sourceColumns.filter(col =>
        specifiedColumns.includes(col.name) || specifiedColumns.includes(col.key)
      )
    }

    for (const sourceCol of sourceColsToMatch) {
      const targetCol = targetColumns.find(t =>
        t.key === sourceCol.key || t.name === sourceCol.name
      )
      if (targetCol) {
        mappings.push({ sourceCol, targetCol })
      }
    }

    return mappings
  }

  /**
   * 判断两个列是否相似（用于模糊匹配）
   */
  private columnsAreSimilar(col1: SpreadsheetColumn, col2: SpreadsheetColumn): boolean {
    const name1 = col1.name.toLowerCase()
    const name2 = col2.name.toLowerCase()
    const key1 = col1.key.toLowerCase()
    const key2 = col2.key.toLowerCase()

    // 精确匹配
    if (name1 === name2 || key1 === key2) {
      return true
    }

    // 包含关系
    if (name1.includes(name2) || name2.includes(name1) || key1.includes(key2) || key2.includes(key1)) {
      return true
    }

    // 移除常见后缀后匹配
    const commonSuffixes = ['id', '编号', '号', '名称', 'name', 'code', '代码', '值', 'value', '类型', 'type']
    const cleanName1 = this.cleanColumnName(name1, commonSuffixes)
    const cleanName2 = this.cleanColumnName(name2, commonSuffixes)

    if (cleanName1 === cleanName2 && cleanName1.length > 1) {
      return true
    }

    // 关键词相似度（简单实现）
    const words1 = name1.split(/[\s\-_]+/)
    const words2 = name2.split(/[\s\-_]+/)
    const commonWords = words1.filter(word => word.length > 1 && words2.includes(word))

    // 如果超过60%的词相同，认为是相似的
    const minLength = Math.min(words1.length, words2.length)
    if (minLength > 0 && commonWords.length / minLength >= 0.6) {
      return true
    }

    return false
  }

  /**
   * 清理列名，移除常见后缀
   */
  private cleanColumnName(name: string, suffixes: string[]): string {
    for (const suffix of suffixes) {
      if (name.endsWith(suffix)) {
        return name.slice(0, -suffix.length).trim()
      }
    }
    return name
  }

  /**
   * 根据列映射关系转换行数据
   */
  private convertRowsWithMapping(
    rows: SpreadsheetRow[],
    columnMappings: { sourceCol: SpreadsheetColumn, targetCol: SpreadsheetColumn }[]
  ): SpreadsheetRow[] {
    return rows.map(row => {
      const convertedRow: SpreadsheetRow = {}

      for (const mapping of columnMappings) {
        const sourceValue = row[mapping.sourceCol.key]
        if (sourceValue !== undefined && sourceValue !== null && sourceValue !== '') {
          convertedRow[mapping.targetCol.key] = sourceValue
        }
      }

      return convertedRow
    })
  }

  /**
   * 将上传的 Excel 文件数据导入到当前表格
   */
  private async actionImportExcelToCurrent(params: {
    fileId: string
    sheetName?: string
    columns?: string[]
    startRow?: number
    endRow?: number
    mode?: 'append' | 'replace'
  }) {
    if (!this.context.currentSpreadsheet) {
      throw new Error('请先打开一个表格')
    }

    // 查找上传的文件（Map key 就是 fileId）
    const uploadedFile = this.context.uploadedFiles.get(params.fileId)

    if (!uploadedFile) {
      throw new Error(`未找到文件: ${params.fileId}，请先上传文件`)
    }

    // 检查文件类型
    if (uploadedFile.type !== 'excel' || !uploadedFile.sheets) {
      throw new Error('文件不是有效的 Excel 文件或未能正确解析')
    }

    // 选择工作表
    let sheet = uploadedFile.sheets[0]
    if (params.sheetName) {
      const found = uploadedFile.sheets.find((s: { name: string }) => s.name === params.sheetName)
      if (found) sheet = found
    }

    if (!sheet || !sheet.headers || !sheet.rows) {
      throw new Error('Excel 文件没有有效的数据')
    }

    // 创建列映射
    const columnMap: { key: string; name: string; index: number }[] = []
    sheet.headers.forEach((header: string, index: number) => {
      if (header) {
        const key = `col_${index}`
        columnMap.push({ key, name: String(header), index })
      }
    })

    // 筛选列
    let columnsToUse = columnMap
    if (params.columns && params.columns.length > 0) {
      columnsToUse = columnMap.filter(c =>
        params.columns!.includes(c.key) || params.columns!.includes(c.name)
      )
    }

    // 转换行数据
    let rows = sheet.rows.map((row: any[]) => {
      const newRow: SpreadsheetRow = {}
      columnsToUse.forEach(col => {
        newRow[col.key] = row[col.index] ?? ''
      })
      return newRow
    })

    // 筛选行
    if (params.startRow !== undefined || params.endRow !== undefined) {
      const start = params.startRow ?? 0
      const end = params.endRow ?? rows.length
      rows = rows.slice(start, end)
    }

    const mode = params.mode ?? 'append'

    if (mode === 'replace') {
      // 替换模式
      for (const col of columnsToUse) {
        const existing = this.context.currentSpreadsheet.columns.find(c => c.key === col.key || c.name === col.name)
        if (!existing) {
          this.context.currentSpreadsheet.columns.push({
            key: col.key,
            name: col.name,
            type: 'text',
          })
        }
      }
      this.context.currentSpreadsheet.rows = rows
    } else {
      // 追加模式
      for (const col of columnsToUse) {
        const existing = this.context.currentSpreadsheet.columns.find(c => c.key === col.key || c.name === col.name)
        if (!existing) {
          this.context.currentSpreadsheet.columns.push({
            key: col.key,
            name: col.name,
            type: 'text',
          })
        }
      }
      this.context.currentSpreadsheet.rows.push(...rows)
    }

    await this.saveCurrentSpreadsheet()

    return {
      importedRowCount: rows.length,
      importedColumnCount: columnsToUse.length,
      totalRows: this.context.currentSpreadsheet.rows.length,
      sourceSheet: sheet.name,
      mode,
    }
  }

  /**
   * 批量更新多个单元格
   */
  private async actionUpdateCells(params: {
    updates: Array<{ row: number; column: string; value: any }>
  }) {
    if (!this.context.currentSpreadsheet) {
      throw new Error('请先打开一个表格')
    }

    if (!params.updates || params.updates.length === 0) {
      throw new Error('没有指定要更新的单元格')
    }

    let successCount = 0
    const errors: string[] = []

    for (const update of params.updates) {
      try {
        // 验证行索引
        if (update.row < 0 || update.row >= this.context.currentSpreadsheet.rows.length) {
          errors.push(`行 ${update.row} 不存在`)
          continue
        }

        // 验证列
        const column = this.context.currentSpreadsheet.columns.find(
          c => c.key === update.column || c.name === update.column
        )
        if (!column) {
          errors.push(`列 "${update.column}" 不存在`)
          continue
        }

        // 更新单元格
        this.context.currentSpreadsheet.rows[update.row][column.key] = update.value
        successCount++
      } catch (e: any) {
        errors.push(`更新 (${update.row}, ${update.column}) 失败: ${e.message}`)
      }
    }

    await this.saveCurrentSpreadsheet()

    return {
      totalUpdates: params.updates.length,
      successCount,
      errorCount: errors.length,
      errors: errors.length > 0 ? errors : undefined,
    }
  }

  /**
   * 重新排列列的顺序
   */
  async reorderColumns(fromIndex: number, toIndex: number): Promise<any> {
    if (!this.context.currentSpreadsheet) {
      throw new Error('请先打开一个表格')
    }

    const columns = this.context.currentSpreadsheet.columns

    // 验证索引
    if (fromIndex < 0 || fromIndex >= columns.length) {
      throw new Error(`源索引 ${fromIndex} 超出范围 (0-${columns.length - 1})`)
    }

    if (toIndex < 0 || toIndex >= columns.length) {
      throw new Error(`目标索引 ${toIndex} 超出范围 (0-${columns.length - 1})`)
    }

    // 重新排列列数组
    const newColumns = [...columns]
    const [movedColumn] = newColumns.splice(fromIndex, 1)
    newColumns.splice(toIndex, 0, movedColumn)

    this.context.currentSpreadsheet.columns = newColumns

    // 保存到磁盘
    await this.saveCurrentSpreadsheet()

    // 返回更新后的表格数据
    if (!this.context.currentDocumentId) {
      return null
    }
    return this.actionGetSpreadsheetData({ documentId: this.context.currentDocumentId })
  }

  /**
   * 从Excel文件自动创建电子表格
   */
  private async autoCreateSpreadsheetFromExcel(
    filePath: string,
    baseName: string,
    _parsed: any
  ): Promise<void> {
    try {
      console.log(`[WorkspaceAgent] 开始自动创建电子表格，文件: ${filePath}, 名称: ${baseName}`)

      // 使用spreadsheet服务直接从Excel文件导入
      const spreadsheet = await this.spreadsheetService.importFromExcel(filePath)
      console.log(`[WorkspaceAgent] Excel导入完成，行数: ${spreadsheet.rows.length}`)

      // 生成唯一名称（如果已存在同名表格）
      const existingDocs = await this.projectService.listDocuments(this.context.currentProjectId!)
      console.log(`[WorkspaceAgent] 现有文档数: ${existingDocs.length}`)

      const finalName = this.generateUniqueName(baseName, existingDocs.filter(d => d.type === 'spreadsheet'))
      console.log(`[WorkspaceAgent] 最终名称: ${finalName}`)

      // 创建文档记录
      console.log(`[WorkspaceAgent] 准备创建文档记录...`)
      const doc = await this.projectService.createDocument(
        this.context.currentProjectId!,
        finalName,
        'spreadsheet'
      )
      console.log(`[WorkspaceAgent] 文档记录已创建，ID: ${doc.id}`)

      // 保存表格数据
      spreadsheet.metadata = {
        ...spreadsheet.metadata,
        name: finalName,
      }
      await this.spreadsheetService.saveSpreadsheet(spreadsheet, doc.filePath)
      console.log(`[WorkspaceAgent] 表格数据已保存到: ${doc.filePath}`)

      // 设置为当前表格
      this.context.currentDocumentId = doc.id
      this.context.currentSpreadsheet = spreadsheet

      console.log(`[WorkspaceAgent] 自动创建电子表格完成: ${finalName}`)
    } catch (error: any) {
      console.error('[WorkspaceAgent] 自动创建电子表格失败:', error)
      throw error
    }
  }

  /**
   * 从Word文件自动创建Markdown文档
   */
  private async autoCreateDocumentFromWord(
    baseName: string,
    parsed: any
  ): Promise<void> {
    try {
      // 生成唯一名称（如果已存在同名文档）
      const existingDocs = await this.projectService.listDocuments(this.context.currentProjectId!)
      const finalName = this.generateUniqueName(baseName, existingDocs.filter(d => d.type === 'document'))

      // 创建文档记录
      const doc = await this.projectService.createDocument(
        this.context.currentProjectId!,
        finalName,
        'document'
      )

      // 将Word内容转换为Markdown并保存
      let markdownContent = `# ${finalName}\n\n`

      if (parsed.content) {
        // 简单处理：直接使用解析的文本内容
        markdownContent += parsed.content
      }

      // 如果有元数据，添加到文档前面
      if (parsed.metadata) {
        const metadataLines: string[] = []
        if (parsed.metadata.title) metadataLines.push(`**标题**: ${parsed.metadata.title}`)
        if (parsed.metadata.author) metadataLines.push(`**作者**: ${parsed.metadata.author}`)
        if (parsed.metadata.createdAt) metadataLines.push(`**创建时间**: ${parsed.metadata.createdAt}`)

        if (metadataLines.length > 0) {
          markdownContent = `# ${finalName}\n\n${metadataLines.join('  \n')}\n\n---\n\n${parsed.content || ''}`
        }
      }

      // 保存为Markdown文件
      await fs.writeFile(doc.filePath, markdownContent, 'utf-8')

      console.log(`[WorkspaceAgent] 自动创建Markdown文档: ${finalName}`)
    } catch (error: any) {
      console.error('[WorkspaceAgent] 自动创建Markdown文档失败:', error)
      throw error
    }
  }
}
