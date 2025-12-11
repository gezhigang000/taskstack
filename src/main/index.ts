import { app, BrowserWindow, ipcMain, dialog, clipboard, Menu } from 'electron'
import path from 'path'
import fs from 'fs/promises'
import { AIService } from './services/ai-service'
import { ConfigStore } from './services/config-store'
import { ProjectService } from './services/project-service'
import { WorkspaceAgent } from './services/workspace-agent'
import { DocumentParser } from './services/document-parser'
import { SpreadsheetService } from './services/spreadsheet-service'
import { ExportService } from './services/export-service'
import { getPythonBridge, closePythonBridge } from './services/python-bridge'
import { WhisperService } from './services/whisper-service'
import { CredentialManager } from './services/credential-manager'
import { ToolManager } from './services/tool-manager'
import { IntegrationManager } from './services/integration-manager'
import { UnifiedConfigManager } from './services/unified-config-manager'
import { SyncService } from './services/sync-service'
import { SceneManager } from './services/scene-manager'
import { getLogger } from './services/logger'

let mainWindow: BrowserWindow | null = null
let aiService: AIService | null = null
let projectService: ProjectService | null = null
let workspaceAgent: WorkspaceAgent | null = null
let documentParser: DocumentParser | null = null
let spreadsheetService: SpreadsheetService | null = null
let whisperService: WhisperService | null = null
let sceneManager: SceneManager | null = null
const configStore = new ConfigStore()
const exportService = new ExportService()
const credentialManager = new CredentialManager()
const toolManager = new ToolManager()
const integrationManager = new IntegrationManager()
const unifiedConfigManager = new UnifiedConfigManager(
  configStore,
  toolManager,
  integrationManager,
  credentialManager
)
const syncService = new SyncService()

function createWindow() {
  mainWindow = new BrowserWindow({
    width: 1400,
    height: 900,
    minWidth: 1000,
    minHeight: 700,
    titleBarStyle: 'hiddenInset',
    trafficLightPosition: { x: 16, y: 16 },
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
    },
    backgroundColor: '#fdf8eb',
  })

  // 处理媒体权限请求（麦克风、摄像头等）
  mainWindow.webContents.session.setPermissionRequestHandler((_webContents, permission, callback) => {
    const allowedPermissions = ['media', 'microphone', 'audioCapture']
    if (allowedPermissions.includes(permission)) {
      callback(true) // 允许权限
    } else {
      callback(false)
    }
  })

  // 处理权限检查
  mainWindow.webContents.session.setPermissionCheckHandler((_webContents, permission) => {
    const allowedPermissions = ['media', 'microphone', 'audioCapture']
    return allowedPermissions.includes(permission)
  })

  if (process.env.NODE_ENV === 'development') {
    mainWindow.loadURL('http://localhost:5173')
    mainWindow.webContents.openDevTools()
  } else {
    mainWindow.loadFile(path.join(__dirname, '../renderer/index.html'))
  }

  mainWindow.on('closed', () => {
    mainWindow = null
  })
}

// 创建应用菜单
function createMenu() {
  const isMac = process.platform === 'darwin'

  const template: any[] = [
    // macOS 应用菜单
    ...(isMac
      ? [
          {
            label: app.name,
            submenu: [
              { role: 'about' },
              { type: 'separator' },
              { role: 'services' },
              { type: 'separator' },
              { role: 'hide' },
              { role: 'hideOthers' },
              { role: 'unhide' },
              { type: 'separator' },
              { role: 'quit' },
            ],
          },
        ]
      : []),
    // 编辑菜单
    {
      label: '编辑',
      submenu: [
        { role: 'undo', label: '撤销', accelerator: undefined },
        { role: 'redo', label: '重做', accelerator: undefined },
        { type: 'separator' },
        { role: 'cut', label: '剪切', registerAccelerator: false },
        { role: 'copy', label: '复制', registerAccelerator: false },
        { role: 'paste', label: '粘贴', registerAccelerator: false },
        ...(isMac
          ? [
              { role: 'pasteAndMatchStyle', label: '粘贴并匹配样式', registerAccelerator: false },
              { role: 'delete', label: '删除' },
              { role: 'selectAll', label: '全选' },
              { type: 'separator' },
              {
                label: '语音',
                submenu: [{ role: 'startSpeaking', label: '开始朗读' }, { role: 'stopSpeaking', label: '停止朗读' }],
              },
            ]
          : [
              { role: 'delete', label: '删除' },
              { type: 'separator' },
              { role: 'selectAll', label: '全选' },
            ]),
      ],
    },
    // 视图菜单
    {
      label: '视图',
      submenu: [
        { role: 'reload', label: '重新加载' },
        { role: 'forceReload', label: '强制重新加载' },
        { role: 'toggleDevTools', label: '切换开发者工具' },
        { type: 'separator' },
        { role: 'resetZoom', label: '实际大小' },
        { role: 'zoomIn', label: '放大' },
        { role: 'zoomOut', label: '缩小' },
        { type: 'separator' },
        { role: 'togglefullscreen', label: '切换全屏' },
      ],
    },
    // 窗口菜单
    {
      label: '窗口',
      submenu: [
        { role: 'minimize', label: '最小化' },
        { role: 'zoom', label: '缩放' },
        ...(isMac
          ? [
              { type: 'separator' },
              { role: 'front', label: '全部置于顶层' },
              { type: 'separator' },
              { role: 'window', label: '窗口' },
            ]
          : [{ role: 'close', label: '关闭' }]),
      ],
    },
  ]

  const menu = Menu.buildFromTemplate(template)
  Menu.setApplicationMenu(menu)
}

// 初始化服务
async function initServices() {
  const config = configStore.get('ai') || {}
  aiService = new AIService(config)

  projectService = new ProjectService()
  await projectService.init()

  sceneManager = new SceneManager()
  await sceneManager.init()

  workspaceAgent = new WorkspaceAgent(aiService, projectService)
  documentParser = new DocumentParser()
  spreadsheetService = new SpreadsheetService()
  whisperService = new WhisperService()
}

function reinitAIService() {
  const config = configStore.get('ai') || {}
  aiService = new AIService(config)
  if (projectService) {
    workspaceAgent = new WorkspaceAgent(aiService, projectService)
  }
}

// ============ IPC 处理器 - AI 相关 ============

ipcMain.handle('ai:chat', async (_event, messages, options) => {
  if (!aiService) throw new Error('AI Service not initialized')
  return aiService.chat(messages, options)
})

ipcMain.handle('ai:stream', async (_event, messages, options) => {
  if (!aiService) throw new Error('AI Service not initialized')
  const stream = aiService.streamChat(messages, options)
  for await (const chunk of stream) {
    mainWindow?.webContents.send('ai:stream-chunk', chunk)
  }
  mainWindow?.webContents.send('ai:stream-end')
})

ipcMain.handle('ai:check-ollama', async () => {
  if (!aiService) return false
  return aiService.checkOllamaAvailable()
})

ipcMain.handle('ai:list-local-models', async () => {
  if (!aiService) return []
  return aiService.listLocalModels()
})

// ============ IPC 处理器 - 配置相关 ============

ipcMain.handle('config:get', (_event, key) => {
  return configStore.get(key)
})

ipcMain.handle('config:set', (_event, key, value) => {
  configStore.set(key, value)
  if (key === 'ai' || key.startsWith('ai.')) {
    reinitAIService()
  }
})

// ============ IPC 处理器 - 统一配置管理 ============

ipcMain.handle('config:export', async (_event, filePath?: string, includeCredentials: boolean = false) => {
  try {
    const exportPath = filePath || unifiedConfigManager.getDefaultExportPath()
    await unifiedConfigManager.exportAllConfig(exportPath, includeCredentials)
    return { success: true, path: exportPath }
  } catch (error: any) {
    console.error('导出配置失败:', error)
    return { success: false, error: error.message }
  }
})

ipcMain.handle('config:import', async (_event, filePath: string, options: {
  importCredentials?: boolean
  conflictResolution?: 'skip' | 'overwrite' | 'merge'
} = {}) => {
  try {
    const result = await unifiedConfigManager.importAllConfig(filePath, options)

    if (result.success) {
      // 重新初始化 AI 服务以应用新配置
      reinitAIService()
    }

    return result
  } catch (error: any) {
    console.error('导入配置失败:', error)
    return { success: false, error: error.message }
  }
})

ipcMain.handle('config:importFromDialog', async (_event, options: {
  importCredentials?: boolean
  conflictResolution?: 'skip' | 'overwrite' | 'merge'
} = {}) => {
  try {
    const result = await dialog.showOpenDialog({
      title: '选择要导入的配置文件',
      filters: [
        { name: 'JSON 配置文件', extensions: ['json'] },
        { name: '所有文件', extensions: ['*'] }
      ],
      properties: ['openFile']
    })

    if (result.canceled || result.filePaths.length === 0) {
      return { success: false, error: '用户取消' }
    }

    const importResult = await unifiedConfigManager.importAllConfig(result.filePaths[0], options)

    if (importResult.success) {
      // 重新初始化 AI 服务以应用新配置
      reinitAIService()
    }

    return importResult
  } catch (error: any) {
    console.error('导入配置失败:', error)
    return { success: false, error: error.message }
  }
})

ipcMain.handle('config:getPaths', () => {
  return unifiedConfigManager.getConfigPaths()
})

ipcMain.handle('config:selectExportPath', async () => {
  const result = await dialog.showSaveDialog({
    title: '导出配置文件',
    defaultPath: unifiedConfigManager.getDefaultExportPath(),
    filters: [{ name: 'JSON Files', extensions: ['json'] }],
  })
  return result.canceled ? null : result.filePath
})

ipcMain.handle('config:selectImportPath', async () => {
  const result = await dialog.showOpenDialog({
    title: '导入配置文件',
    filters: [{ name: 'JSON Files', extensions: ['json'] }],
    properties: ['openFile'],
  })
  return result.canceled ? null : result.filePaths[0]
})

// ============ IPC 处理器 - 场景相关 ============

ipcMain.handle('scene:create', async (_event, sceneData) => {
  if (!sceneManager) throw new Error('Scene manager not initialized')
  return sceneManager.createScene(sceneData)
})

ipcMain.handle('scene:list', async (_event, category) => {
  if (!sceneManager) throw new Error('Scene manager not initialized')
  return sceneManager.listScenes(category)
})

ipcMain.handle('scene:get', async (_event, id) => {
  if (!sceneManager) throw new Error('Scene manager not initialized')
  return sceneManager.getScene(id)
})

ipcMain.handle('scene:update', async (_event, id, updates) => {
  if (!sceneManager) throw new Error('Scene manager not initialized')
  return sceneManager.updateScene(id, updates)
})

ipcMain.handle('scene:delete', async (_event, id) => {
  if (!sceneManager) throw new Error('Scene manager not initialized')
  return sceneManager.deleteScene(id)
})

ipcMain.handle('scene:increment-usage', async (_event, id) => {
  if (!sceneManager) throw new Error('Scene manager not initialized')
  return sceneManager.incrementUsage(id)
})

ipcMain.handle('scene:toggle-favorite', async (_event, id) => {
  if (!sceneManager) throw new Error('Scene manager not initialized')
  return sceneManager.toggleFavorite(id)
})

ipcMain.handle('scene:is-favorite', async (_event, id) => {
  if (!sceneManager) throw new Error('Scene manager not initialized')
  return sceneManager.isFavorite(id)
})

ipcMain.handle('scene:get-favorites', async () => {
  if (!sceneManager) throw new Error('Scene manager not initialized')
  return sceneManager.getFavorites()
})

ipcMain.handle('scene:get-recently-used', async () => {
  if (!sceneManager) throw new Error('Scene manager not initialized')
  return sceneManager.getRecentlyUsed()
})

// ============ IPC 处理器 - 项目相关 ============

ipcMain.handle('project:create', async (_event, name, description) => {
  if (!projectService) throw new Error('Project service not initialized')
  return projectService.createProject(name, description)
})

ipcMain.handle('project:list', async () => {
  if (!projectService) return []
  return projectService.listProjects()
})

ipcMain.handle('project:get', async (_event, id) => {
  if (!projectService) return null
  return projectService.getProject(id)
})

ipcMain.handle('project:delete', async (_event, id) => {
  if (!projectService) throw new Error('Project service not initialized')
  return projectService.deleteProject(id)
})

ipcMain.handle('project:archive', async (_event, id) => {
  if (!projectService) throw new Error('Project service not initialized')
  return projectService.archiveProject(id)
})

ipcMain.handle('project:import', async (_event, conflictResolution = 'skip') => {
  if (!projectService) throw new Error('Project service not initialized')
  return projectService.importProjectFromDialog(conflictResolution)
})

ipcMain.handle('project:import-from-file', async (_event, archivePath, conflictResolution = 'skip') => {
  if (!projectService) throw new Error('Project service not initialized')
  return projectService.importProject(archivePath, { conflictResolution })
})

// ============ IPC 处理器 - 分类相关 ============

ipcMain.handle('category:create', async (_event, projectId, name, color) => {
  if (!projectService) throw new Error('Project service not initialized')
  return projectService.createCategory(projectId, name, color)
})

ipcMain.handle('category:list', async (_event, projectId) => {
  if (!projectService) return []
  return projectService.listCategories(projectId)
})

ipcMain.handle('category:update', async (_event, id, updates) => {
  if (!projectService) throw new Error('Project service not initialized')
  return projectService.updateCategory(id, updates)
})

ipcMain.handle('category:delete', async (_event, id) => {
  if (!projectService) throw new Error('Project service not initialized')
  return projectService.deleteCategory(id)
})

// ============ IPC 处理器 - 文档相关 ============

ipcMain.handle('document:create', async (_event, projectId, name, type, categoryId) => {
  if (!projectService) throw new Error('Project service not initialized')
  return projectService.createDocument(projectId, name, type, categoryId)
})

ipcMain.handle('document:list', async (_event, projectId, categoryId) => {
  if (!projectService) return []
  return projectService.listDocuments(projectId, categoryId)
})

ipcMain.handle('document:get', async (_event, id) => {
  if (!projectService) return null
  return projectService.getDocument(id)
})

ipcMain.handle('document:getContent', async (_event, id) => {
  if (!projectService) return null
  const doc = await projectService.getDocument(id)
  if (!doc) return null
  try {
    const content = await fs.readFile(doc.filePath, 'utf-8')
    return content
  } catch {
    return null
  }
})

ipcMain.handle('document:update', async (_event, id, updates) => {
  if (!projectService) throw new Error('Project service not initialized')
  return projectService.updateDocument(id, updates)
})

ipcMain.handle('document:move', async (_event, documentId, targetProjectId, targetCategoryId) => {
  if (!projectService) throw new Error('Project service not initialized')
  return projectService.moveDocument(documentId, targetProjectId, targetCategoryId)
})

ipcMain.handle('document:delete', async (_event, id) => {
  if (!projectService) throw new Error('Project service not initialized')
  return projectService.deleteDocument(id)
})

// ============ IPC 处理器 - 文件上传和解析 ============

ipcMain.handle('file:select', async () => {
  const result = await dialog.showOpenDialog(mainWindow!, {
    properties: ['openFile'],
    filters: [
      { name: 'Documents', extensions: ['pdf', 'docx', 'doc', 'xlsx', 'xls'] },
      { name: 'All Files', extensions: ['*'] },
    ],
  })

  if (result.canceled || result.filePaths.length === 0) {
    return null
  }

  return result.filePaths[0]
})

ipcMain.handle('file:parse', async (_event, filePath) => {
  if (!documentParser) throw new Error('Document parser not initialized')
  return documentParser.parse(filePath)
})

ipcMain.handle('file:upload', async (_event, filePath) => {
  if (!workspaceAgent || !projectService) {
    throw new Error('Services not initialized')
  }

  const fileName = path.basename(filePath)
  const uploadsDir = projectService.getUploadsDir()
  const destPath = path.join(uploadsDir, `${Date.now()}_${fileName}`)

  await fs.copyFile(filePath, destPath)

  const result = await workspaceAgent.handleUpload(destPath, fileName)

  // 通知前端刷新文档列表
  mainWindow?.webContents.send('documents:refresh')

  return result
})

// 递归扫描目录，返回所有支持的文件
async function scanDirectoryRecursive(
  dirPath: string,
  supportedExts: string[],
  options: { maxDepth?: number; maxFiles?: number } = {}
): Promise<string[]> {
  const { maxDepth = 5, maxFiles = 100 } = options
  const results: string[] = []

  async function scan(currentPath: string, depth: number) {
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

ipcMain.handle('file:stat', async (_event, filePath) => {
  try {
    const stats = await fs.stat(filePath)
    return {
      isFile: stats.isFile(),
      isDirectory: stats.isDirectory(),
      size: stats.size,
      mtime: stats.mtime,
    }
  } catch (error: any) {
    throw new Error(`无法访问路径: ${error.message}`)
  }
})

ipcMain.handle('file:scanDirectory', async (_event, dirPath, options) => {
  const supportedExts = ['.pdf', '.docx', '.doc', '.xlsx', '.xls']
  return scanDirectoryRecursive(dirPath, supportedExts, options)
})

ipcMain.handle('file:batchParse', async (_event, filePaths) => {
  if (!documentParser) throw new Error('Document parser not initialized')

  const results = []
  const total = filePaths.length

  for (let i = 0; i < filePaths.length; i++) {
    try {
      const filePath = filePaths[i]
      const parsed = await documentParser.parse(filePath)
      results.push({
        filePath,
        fileName: path.basename(filePath),
        success: true,
        parsed,
      })

      // 发送进度事件
      mainWindow?.webContents.send('file:parseProgress', {
        current: i + 1,
        total,
        fileName: path.basename(filePath),
      })
    } catch (error: any) {
      results.push({
        filePath: filePaths[i],
        fileName: path.basename(filePaths[i]),
        success: false,
        error: error.message,
      })
    }
  }

  return results
})

// ============ IPC 处理器 - 工作空间代理 ============

ipcMain.handle('workspace:setProject', async (_event, projectId) => {
  if (!workspaceAgent) throw new Error('Workspace agent not initialized')
  workspaceAgent.setCurrentProject(projectId)
})

ipcMain.handle('workspace:setDocument', async (_event, documentId) => {
  if (!workspaceAgent) throw new Error('Workspace agent not initialized')
  await workspaceAgent.setCurrentDocument(documentId)
})

ipcMain.handle('workspace:process', async (_event, message) => {
  if (!workspaceAgent) throw new Error('Workspace agent not initialized')
  const result = await workspaceAgent.processMessage(message)

  // 处理完成后刷新文档列表(可能创建了新文档/表格)
  mainWindow?.webContents.send('documents:refresh')

  return result
})

ipcMain.handle('workspace:getSpreadsheet', async () => {
  if (!workspaceAgent) return null
  return workspaceAgent.getCurrentSpreadsheet()
})

ipcMain.handle('workspace:getSpreadsheetPreview', async () => {
  if (!workspaceAgent) return null
  return workspaceAgent.getCurrentSpreadsheetPreview()
})

ipcMain.handle('workspace:clearHistory', async () => {
  if (!workspaceAgent) return
  workspaceAgent.clearHistory()
})

ipcMain.handle('workspace:updateCell', async (_event, rowIndex: number, columnKey: string, value: any) => {
  if (!workspaceAgent) throw new Error('Workspace agent not initialized')
  return workspaceAgent.updateCell(rowIndex, columnKey, value)
})

ipcMain.handle('workspace:addRow', async (_event, rowData?: Record<string, any>) => {
  if (!workspaceAgent) throw new Error('Workspace agent not initialized')
  return workspaceAgent.addRow(rowData)
})

ipcMain.handle('workspace:deleteRow', async (_event, rowIndex: number) => {
  if (!workspaceAgent) throw new Error('Workspace agent not initialized')
  return workspaceAgent.deleteRow(rowIndex)
})

ipcMain.handle('workspace:addColumn', async (_event, columnName: string) => {
  if (!workspaceAgent) throw new Error('Workspace agent not initialized')
  return workspaceAgent.addColumnManual(columnName)
})

ipcMain.handle('workspace:sortSpreadsheet', async (_event, columnKey: string, ascending: boolean) => {
  if (!workspaceAgent) throw new Error('Workspace agent not initialized')
  return workspaceAgent.sortSpreadsheet(columnKey, ascending)
})

ipcMain.handle('workspace:getFormattedSpreadsheet', async () => {
  if (!workspaceAgent) return null
  return workspaceAgent.getFormattedSpreadsheet()
})

ipcMain.handle('workspace:setColumnFormat', async (_event, columnKey: string, format: any) => {
  if (!workspaceAgent) throw new Error('Workspace agent not initialized')
  return workspaceAgent.setColumnFormat(columnKey, format)
})

ipcMain.handle('workspace:getAvailableFunctions', async () => {
  if (!workspaceAgent) return []
  return workspaceAgent.getAvailableFunctions()
})

ipcMain.handle('workspace:getAvailableFormats', async () => {
  if (!workspaceAgent) return []
  return workspaceAgent.getAvailableFormats()
})

// ============ IPC 处理器 - 对话管理 ============

ipcMain.handle('workspace:createConversation', async (_event, title?: string) => {
  if (!workspaceAgent) throw new Error('Workspace agent not initialized')
  return workspaceAgent.createConversation(title)
})

ipcMain.handle('workspace:loadConversation', async (_event, conversationId: string) => {
  if (!workspaceAgent) throw new Error('Workspace agent not initialized')
  return workspaceAgent.loadConversation(conversationId)
})

ipcMain.handle('workspace:getCurrentConversationId', async () => {
  if (!workspaceAgent) return null
  return workspaceAgent.getCurrentConversationId()
})

ipcMain.handle('workspace:getConversationHistory', async () => {
  if (!workspaceAgent) return []
  return workspaceAgent.getConversationHistory()
})

ipcMain.handle('workspace:deleteConversation', async (_event, conversationId: string) => {
  if (!workspaceAgent) throw new Error('Workspace agent not initialized')
  return workspaceAgent.deleteConversation(conversationId)
})

// ============ IPC 处理器 - Python 引擎 ============

ipcMain.handle('python:enable', async () => {
  if (!workspaceAgent) throw new Error('Workspace agent not initialized')
  return workspaceAgent.enablePython()
})

ipcMain.handle('python:disable', async () => {
  if (!workspaceAgent) return
  await workspaceAgent.disablePython()
})

ipcMain.handle('python:status', async () => {
  if (!workspaceAgent) return false
  return workspaceAgent.isPythonEnabled()
})

ipcMain.handle('python:ping', async () => {
  try {
    const bridge = getPythonBridge()
    if (!bridge.isRunning()) {
      await bridge.start()
    }
    return bridge.ping()
  } catch (error: any) {
    return { error: error.message }
  }
})

ipcMain.handle('python:capabilities', async () => {
  try {
    const bridge = getPythonBridge()
    if (!bridge.isRunning()) {
      await bridge.start()
    }
    return bridge.getCapabilities()
  } catch (error: any) {
    return { error: error.message }
  }
})

// ============ IPC 处理器 - 电子表格操作 ============

ipcMain.handle('spreadsheet:load', async (_event, filePath) => {
  if (!spreadsheetService) throw new Error('Spreadsheet service not initialized')
  return spreadsheetService.loadSpreadsheet(filePath)
})

ipcMain.handle('spreadsheet:save', async (_event, spreadsheet, filePath) => {
  if (!spreadsheetService) throw new Error('Spreadsheet service not initialized')
  return spreadsheetService.saveSpreadsheet(spreadsheet, filePath)
})

ipcMain.handle('spreadsheet:export', async (_event, spreadsheet) => {
  if (!spreadsheetService) throw new Error('Spreadsheet service not initialized')

  const result = await dialog.showSaveDialog(mainWindow!, {
    defaultPath: `${spreadsheet.metadata?.name || 'spreadsheet'}.xlsx`,
    filters: [{ name: 'Excel', extensions: ['xlsx'] }],
  })

  if (result.canceled || !result.filePath) {
    return null
  }

  await spreadsheetService.saveSpreadsheet(spreadsheet, result.filePath)
  return result.filePath
})

// ============ IPC 处理器 - 数据管理 ============

ipcMain.handle('data:getDataDir', async () => {
  if (!projectService) return null
  return projectService.getDataDir()
})

ipcMain.handle('data:listUploadedFiles', async () => {
  if (!projectService) return []
  return projectService.listUploadedFiles()
})

ipcMain.handle('data:deleteUploadedFile', async (_event, filePath: string) => {
  if (!projectService) throw new Error('Project service not initialized')
  return projectService.deleteUploadedFile(filePath)
})

ipcMain.handle('data:getStats', async () => {
  if (!projectService) return null
  return projectService.getDataStats()
})

ipcMain.handle('data:export', async () => {
  if (!projectService) throw new Error('Project service not initialized')

  const result = await dialog.showSaveDialog(mainWindow!, {
    defaultPath: `taskstack-backup-${new Date().toISOString().split('T')[0]}.json`,
    filters: [{ name: 'JSON', extensions: ['json'] }],
  })

  if (result.canceled || !result.filePath) {
    return null
  }

  const data = await projectService.exportAllData()
  await fs.writeFile(result.filePath, JSON.stringify(data, null, 2))
  return result.filePath
})

ipcMain.handle('data:openInFinder', async () => {
  if (!projectService) return
  const dataDir = projectService.getDataDir()
  const { shell } = require('electron')
  shell.openPath(dataDir)
})

// ============ IPC 处理器 - API 凭据管理 ============

ipcMain.handle('credentials:save', async (_event, name, type, value, metadata) => {
  try {
    const id = await credentialManager.saveCredential({ name, type, value, metadata })
    return { success: true, id }
  } catch (error: any) {
    console.error('保存凭据失败:', error)
    return { success: false, error: error.message }
  }
})

ipcMain.handle('credentials:list', async () => {
  try {
    return credentialManager.listCredentials()
  } catch (error: any) {
    console.error('获取凭据列表失败:', error)
    return []
  }
})

ipcMain.handle('credentials:get', async (_event, id) => {
  try {
    return await credentialManager.getCredential(id)
  } catch (error: any) {
    console.error('获取凭据失败:', error)
    return null
  }
})

ipcMain.handle('credentials:delete', async (_event, id) => {
  try {
    const success = credentialManager.deleteCredential(id)
    return { success }
  } catch (error: any) {
    console.error('删除凭据失败:', error)
    return { success: false, error: error.message }
  }
})

ipcMain.handle('credentials:updateMetadata', async (_event, id, metadata) => {
  try {
    const success = credentialManager.updateMetadata(id, metadata)
    return { success }
  } catch (error: any) {
    console.error('更新凭据元数据失败:', error)
    return { success: false, error: error.message }
  }
})

ipcMain.handle('credentials:updateValue', async (_event, id, newValue) => {
  try {
    const success = await credentialManager.updateValue(id, newValue)
    return { success }
  } catch (error: any) {
    console.error('更新凭据值失败:', error)
    return { success: false, error: error.message }
  }
})

// ============ IPC 处理器 - 工具管理 ============

ipcMain.handle('tools:create', async (_event, tool) => {
  try {
    const newTool = toolManager.createTool(tool)
    return { success: true, tool: newTool }
  } catch (error: any) {
    console.error('创建工具失败:', error)
    return { success: false, error: error.message }
  }
})

ipcMain.handle('tools:list', async () => {
  try {
    return toolManager.listTools()
  } catch (error: any) {
    console.error('获取工具列表失败:', error)
    return []
  }
})

ipcMain.handle('tools:get', async (_event, id) => {
  try {
    return toolManager.getTool(id)
  } catch (error: any) {
    console.error('获取工具失败:', error)
    return null
  }
})

ipcMain.handle('tools:update', async (_event, id, updates) => {
  try {
    const tool = toolManager.updateTool(id, updates)
    return { success: tool !== null, tool }
  } catch (error: any) {
    console.error('更新工具失败:', error)
    return { success: false, error: error.message }
  }
})

ipcMain.handle('tools:delete', async (_event, id) => {
  try {
    const success = toolManager.deleteTool(id)
    return { success }
  } catch (error: any) {
    console.error('删除工具失败:', error)
    return { success: false, error: error.message }
  }
})

ipcMain.handle('tools:toggle', async (_event, id, enabled) => {
  try {
    const success = toolManager.toggleTool(id, enabled)
    return { success }
  } catch (error: any) {
    console.error('切换工具状态失败:', error)
    return { success: false, error: error.message }
  }
})

ipcMain.handle('tools:execute', async (_event, toolId, params) => {
  try {
    const result = await toolManager.executeTool(toolId, params, credentialManager)
    return result
  } catch (error: any) {
    console.error('执行工具失败:', error)
    return { success: false, error: error.message }
  }
})

// ============ IPC 处理器 - 第三方集成 ============

ipcMain.handle('integrations:list', async () => {
  try {
    return integrationManager.listIntegrations()
  } catch (error: any) {
    console.error('获取集成列表失败:', error)
    return []
  }
})

ipcMain.handle('integrations:save', async (_event, integrations) => {
  try {
    integrationManager.saveIntegrations(integrations)
    return { success: true }
  } catch (error: any) {
    console.error('保存集成配置失败:', error)
    return { success: false, error: error.message }
  }
})

ipcMain.handle('integrations:get', async (_event, id) => {
  try {
    return integrationManager.getIntegration(id)
  } catch (error: any) {
    console.error('获取集成失败:', error)
    return null
  }
})

ipcMain.handle('integrations:testConnection', async (_event, id) => {
  try {
    return await integrationManager.testConnection(id)
  } catch (error: any) {
    console.error('测试连接失败:', error)
    return { success: false, error: error.message }
  }
})

ipcMain.handle('integrations:sendDingTalkMessage', async (_event, params) => {
  try {
    const integration = integrationManager.getIntegrationByPlatform('dingtalk')
    if (!integration) {
      return { success: false, error: '未配置钉钉集成' }
    }

    return await integrationManager.sendDingTalkMessageByName(integration.id, params)
  } catch (error: any) {
    console.error('发送钉钉消息失败:', error)
    return { success: false, error: error.message }
  }
})

// ============ IPC 处理器 - 导出功能 ============

ipcMain.handle('export:spreadsheetToPDF', async (_event, spreadsheet, title) => {
  const result = await dialog.showSaveDialog(mainWindow!, {
    defaultPath: `${title || spreadsheet.metadata?.name || 'spreadsheet'}.pdf`,
    filters: [{ name: 'PDF', extensions: ['pdf'] }],
  })

  if (result.canceled || !result.filePath) return null

  try {
    await exportService.exportSpreadsheetToPDF(spreadsheet, result.filePath)
    return result.filePath
  } catch (error: any) {
    console.error('导出 PDF 失败:', error)
    throw new Error(`导出 PDF 失败: ${error.message}`)
  }
})

ipcMain.handle('export:documentToPDF', async (_event, content, title) => {
  const result = await dialog.showSaveDialog(mainWindow!, {
    defaultPath: `${title || 'document'}.pdf`,
    filters: [{ name: 'PDF', extensions: ['pdf'] }],
  })

  if (result.canceled || !result.filePath) return null

  try {
    await exportService.exportDocumentToPDF(content, result.filePath, title)
    return result.filePath
  } catch (error: any) {
    console.error('导出 PDF 失败:', error)
    throw new Error(`导出 PDF 失败: ${error.message}`)
  }
})

ipcMain.handle('export:spreadsheetToWord', async (_event, spreadsheet, title) => {
  const result = await dialog.showSaveDialog(mainWindow!, {
    defaultPath: `${title || spreadsheet.metadata?.name || 'spreadsheet'}.docx`,
    filters: [{ name: 'Word', extensions: ['docx'] }],
  })

  if (result.canceled || !result.filePath) return null

  try {
    await exportService.exportSpreadsheetToWord(spreadsheet, result.filePath)
    return result.filePath
  } catch (error: any) {
    console.error('导出 Word 失败:', error)
    throw new Error(`导出 Word 失败: ${error.message}`)
  }
})

ipcMain.handle('export:documentToWord', async (_event, content, title) => {
  const result = await dialog.showSaveDialog(mainWindow!, {
    defaultPath: `${title || 'document'}.docx`,
    filters: [{ name: 'Word', extensions: ['docx'] }],
  })

  if (result.canceled || !result.filePath) return null

  try {
    await exportService.exportDocumentToWord(content, result.filePath, title)
    return result.filePath
  } catch (error: any) {
    console.error('导出 Word 失败:', error)
    throw new Error(`导出 Word 失败: ${error.message}`)
  }
})

ipcMain.handle('file:saveImage', async (_event, dataUrl, defaultName, format) => {
  const result = await dialog.showSaveDialog(mainWindow!, {
    defaultPath: `${defaultName}.${format}`,
    filters: [
      { name: 'PNG Image', extensions: ['png'] },
      { name: 'JPEG Image', extensions: ['jpg', 'jpeg'] },
    ],
  })

  if (result.canceled || !result.filePath) return null

  try {
    await exportService.saveImageFromDataURL(dataUrl, result.filePath)
    return result.filePath
  } catch (error: any) {
    console.error('保存图片失败:', error)
    throw new Error(`保存图片失败: ${error.message}`)
  }
})

// ============ IPC 处理器 - 工作空间列操作 ============

ipcMain.handle('workspace:reorderColumns', async (_event, fromIndex, toIndex) => {
  if (!workspaceAgent) throw new Error('Workspace agent not initialized')
  try {
    return await workspaceAgent.reorderColumns(fromIndex, toIndex)
  } catch (error: any) {
    console.error('列重排序失败:', error)
    throw new Error(`列重排序失败: ${error.message}`)
  }
})

// ============ IPC 处理器 - 语音识别 (Whisper) ============

// 语音识别 - 将音频文件转换为文本
ipcMain.handle('voice:transcribe', async (_event, audioData: ArrayBuffer, language?: string) => {
  if (!whisperService) throw new Error('Whisper service not initialized')
  if (!projectService) throw new Error('Project service not initialized')

  try {
    // 将音频数据保存为临时文件
    const tempDir = path.join(projectService.getDataDir(), 'temp')
    await fs.mkdir(tempDir, { recursive: true })

    const tempFilePath = path.join(tempDir, `recording-${Date.now()}.wav`)
    await fs.writeFile(tempFilePath, Buffer.from(audioData))

    console.log('[voice:transcribe] 临时音频文件已保存:', tempFilePath)

    // 执行语音识别
    const text = await whisperService.transcribe(tempFilePath, language)

    // 清理临时文件
    try {
      await fs.unlink(tempFilePath)
    } catch {
      // 忽略清理失败
    }

    return { text }
  } catch (error: any) {
    console.error('[voice:transcribe] 语音识别失败:', error)
    throw new Error(`语音识别失败: ${error.message}`)
  }
})

// 获取 Whisper 服务状态
ipcMain.handle('voice:status', async () => {
  if (!whisperService) {
    return {
      initialized: false,
      modelCached: false,
      cacheDir: '',
    }
  }
  return whisperService.getStatus()
})

// ============ 剪贴板 API ============

// 写入文本到剪贴板
ipcMain.handle('clipboard:writeText', async (_event, text: string) => {
  try {
    clipboard.writeText(text)
    return { success: true }
  } catch (error: any) {
    console.error('剪贴板写入失败:', error)
    throw new Error(`剪贴板写入失败: ${error.message}`)
  }
})

// 从剪贴板读取文本
ipcMain.handle('clipboard:readText', async () => {
  try {
    return clipboard.readText()
  } catch (error: any) {
    console.error('剪贴板读取失败:', error)
    throw new Error(`剪贴板读取失败: ${error.message}`)
  }
})

// ============ 日志管理 ============

ipcMain.handle('logger:getLogs', async (_event, limit?: number) => {
  try {
    const logger = getLogger()
    return logger.getRecentLogs(limit)
  } catch (error: any) {
    console.error('获取日志失败:', error)
    throw new Error(`获取日志失败: ${error.message}`)
  }
})

ipcMain.handle('logger:clearLogs', async () => {
  try {
    const logger = getLogger()
    logger.clearLogs()
    return { success: true }
  } catch (error: any) {
    console.error('清空日志失败:', error)
    throw new Error(`清空日志失败: ${error.message}`)
  }
})

ipcMain.handle('logger:getLogPath', async () => {
  try {
    const logger = getLogger()
    return logger.getLogPath()
  } catch (error: any) {
    console.error('获取日志路径失败:', error)
    throw new Error(`获取日志路径失败: ${error.message}`)
  }
})

// ============ 配置同步 ============

ipcMain.handle('sync:setup', async (_event, provider: string, config: any) => {
  try {
    if (provider === 'baidu') {
      syncService.setupBaidu(config.syncFolder || config)
    } else if (provider === 'email') {
      syncService.setupEmail(
        config.email,
        config.smtpHost,
        config.smtpPort,
        config.imapHost,
        config.imapPort,
        config.password
      )
    } else if (provider === 'github') {
      syncService.setupGithub(config.token || config)
    } else if (provider === 'gitee') {
      syncService.setupGitee(config.token || config)
    }
    return { success: true }
  } catch (error: any) {
    console.error('配置同步服务失败:', error)
    throw new Error(`配置同步服务失败: ${error.message}`)
  }
})

ipcMain.handle('sync:testConnection', async (_event, config?: any, provider?: string) => {
  try {
    if (config && provider) {
      if (provider === 'baidu') {
        syncService.setupBaidu(config.syncFolder || config)
      } else if (provider === 'email') {
        syncService.setupEmail(
          config.email,
          config.smtpHost,
          config.smtpPort,
          config.imapHost,
          config.imapPort,
          config.password
        )
      } else if (provider === 'github') {
        syncService.setupGithub(config.token || config)
      } else if (provider === 'gitee') {
        syncService.setupGitee(config.token || config)
      }
    }
    return await syncService.testConnection()
  } catch (error: any) {
    console.error('测试同步连接失败:', error)
    return { connected: false, provider: syncService.getProviderType(), error: error.message }
  }
})

ipcMain.handle('sync:now', async (_event, includeCredentials: boolean = true) => {
  try {
    // 导出配置到内存
    const config = {
      version: '1.0.0',
      exportedAt: Date.now(),
      ai: configStore.get('ai'),
      ui: configStore.get('ui'),
      features: configStore.get('features'),
      tools: toolManager.listTools(),
      integrations: integrationManager.listIntegrations(),
      credentials: includeCredentials ? credentialManager.exportAll() : undefined,
    }
    await syncService.uploadConfig(config as any)
    return { success: true }
  } catch (error: any) {
    console.error('同步配置失败:', error)
    throw new Error(`同步配置失败: ${error.message}`)
  }
})

ipcMain.handle('sync:pull', async (_event, importCredentials: boolean = true) => {
  try {
    const config = await syncService.downloadConfig()
    if (config) {
      // 导入配置
      if (config.ai) configStore.set('ai', config.ai)
      if (config.ui) configStore.set('ui', config.ui)
      if (config.features) configStore.set('features', config.features)

      // 导入工具
      if (config.tools && Array.isArray(config.tools)) {
        for (const tool of config.tools) {
          const existing = toolManager.getTool(tool.id)
          if (existing) {
            toolManager.updateTool(tool.id, tool)
          } else {
            const { id, createdAt, updatedAt, ...toolData } = tool
            toolManager.createTool(toolData)
          }
        }
      }

      // 导入集成
      if (config.integrations && Array.isArray(config.integrations)) {
        for (const integration of config.integrations) {
          const existing = integrationManager.getIntegration(integration.id)
          if (existing) {
            integrationManager.updateIntegration(integration.id, integration)
          } else {
            const { id, createdAt, updatedAt, ...integrationData } = integration
            integrationManager.createIntegration(integrationData)
          }
        }
      }

      // 导入凭证
      if (importCredentials && config.credentials) {
        credentialManager.importAll(config.credentials)
      }

      return { success: true }
    }
    return { success: false, error: '没有找到云端配置' }
  } catch (error: any) {
    console.error('拉取配置失败:', error)
    throw new Error(`拉取配置失败: ${error.message}`)
  }
})

ipcMain.handle('sync:disconnect', async () => {
  try {
    syncService.disconnect()
    return { success: true }
  } catch (error: any) {
    console.error('断开同步连接失败:', error)
    throw new Error(`断开同步连接失败: ${error.message}`)
  }
})

ipcMain.handle('sync:getHistory', async () => {
  try {
    return await syncService.getHistory()
  } catch (error: any) {
    console.error('获取同步历史失败:', error)
    throw new Error(`获取同步历史失败: ${error.message}`)
  }
})

ipcMain.handle('sync:selectFolder', async () => {
  try {
    const { dialog } = await import('electron')
    const result = await dialog.showOpenDialog({
      properties: ['openDirectory'],
      title: '选择百度网盘同步文件夹',
      message: '选择百度网盘的同步文件夹(例如: /Users/your-name/BaiduNetdisk)',
    })

    if (result.canceled || result.filePaths.length === 0) {
      return null
    }

    return result.filePaths[0]
  } catch (error: any) {
    console.error('选择文件夹失败:', error)
    return null
  }
})

// ============ 应用生命周期 ============

app.whenReady().then(async () => {
  await initServices()
  createMenu()
  createWindow()

  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) {
      createWindow()
    }
  })
})

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') {
    app.quit()
  }
})

app.on('before-quit', async () => {
  // 关闭 Python 引擎
  await closePythonBridge()
})
