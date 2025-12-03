import { app, BrowserWindow, ipcMain, dialog } from 'electron'
import path from 'path'
import fs from 'fs/promises'
import { AIService } from './services/ai-service'
import { ConfigStore } from './services/config-store'
import { ProjectService } from './services/project-service'
import { WorkspaceAgent } from './services/workspace-agent'
import { DocumentParser } from './services/document-parser'
import { SpreadsheetService } from './services/spreadsheet-service'
import { getPythonBridge, closePythonBridge } from './services/python-bridge'

let mainWindow: BrowserWindow | null = null
let aiService: AIService | null = null
let projectService: ProjectService | null = null
let workspaceAgent: WorkspaceAgent | null = null
let documentParser: DocumentParser | null = null
let spreadsheetService: SpreadsheetService | null = null
const configStore = new ConfigStore()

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

// 初始化服务
async function initServices() {
  const config = configStore.get('ai') || {}
  aiService = new AIService(config)

  projectService = new ProjectService()
  await projectService.init()

  workspaceAgent = new WorkspaceAgent(aiService, projectService)
  documentParser = new DocumentParser()
  spreadsheetService = new SpreadsheetService()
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

  return workspaceAgent.handleUpload(destPath, fileName)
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
  return workspaceAgent.processMessage(message)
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

// ============ 应用生命周期 ============

app.whenReady().then(async () => {
  await initServices()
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
