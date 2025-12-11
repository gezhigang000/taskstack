import { contextBridge, ipcRenderer, IpcRendererEvent } from 'electron'

// AI API
const aiAPI = {
  chat: (messages: any[], options?: any) =>
    ipcRenderer.invoke('ai:chat', messages, options),

  stream: (messages: any[], options?: any) =>
    ipcRenderer.invoke('ai:stream', messages, options),

  onStreamChunk: (callback: (chunk: string) => void) => {
    const handler = (_event: IpcRendererEvent, chunk: string) => callback(chunk)
    ipcRenderer.on('ai:stream-chunk', handler)
    return () => ipcRenderer.removeListener('ai:stream-chunk', handler)
  },

  onStreamEnd: (callback: () => void) => {
    const handler = () => callback()
    ipcRenderer.on('ai:stream-end', handler)
    return () => ipcRenderer.removeListener('ai:stream-end', handler)
  },

  checkOllama: () => ipcRenderer.invoke('ai:check-ollama'),
  listLocalModels: () => ipcRenderer.invoke('ai:list-local-models'),
}

// 配置 API
const configAPI = {
  get: (key: string) => ipcRenderer.invoke('config:get', key),
  set: (key: string, value: any) => ipcRenderer.invoke('config:set', key, value),
  export: (filePath?: string, includeCredentials?: boolean) =>
    ipcRenderer.invoke('config:export', filePath, includeCredentials),
  import: (filePath: string, options?: {
    importCredentials?: boolean
    conflictResolution?: 'skip' | 'overwrite' | 'merge'
  }) => ipcRenderer.invoke('config:import', filePath, options),
  importFromDialog: (options?: {
    importCredentials?: boolean
    conflictResolution?: 'skip' | 'overwrite' | 'merge'
  }) => ipcRenderer.invoke('config:importFromDialog', options),
  getPaths: () => ipcRenderer.invoke('config:getPaths'),
  selectExportPath: () => ipcRenderer.invoke('config:selectExportPath'),
  selectImportPath: () => ipcRenderer.invoke('config:selectImportPath'),
}

// 场景 API
const sceneAPI = {
  create: (sceneData: any) => ipcRenderer.invoke('scene:create', sceneData),
  list: (category?: 'builtin' | 'custom') => ipcRenderer.invoke('scene:list', category),
  get: (id: string) => ipcRenderer.invoke('scene:get', id),
  update: (id: string, updates: any) => ipcRenderer.invoke('scene:update', id, updates),
  delete: (id: string) => ipcRenderer.invoke('scene:delete', id),
  incrementUsage: (id: string) => ipcRenderer.invoke('scene:increment-usage', id),
  toggleFavorite: (id: string) => ipcRenderer.invoke('scene:toggle-favorite', id),
  isFavorite: (id: string) => ipcRenderer.invoke('scene:is-favorite', id),
  getFavorites: () => ipcRenderer.invoke('scene:get-favorites'),
  getRecentlyUsed: () => ipcRenderer.invoke('scene:get-recently-used'),
}

// 项目 API
const projectAPI = {
  create: (name: string, description?: string) =>
    ipcRenderer.invoke('project:create', name, description),
  list: () => ipcRenderer.invoke('project:list'),
  get: (id: string) => ipcRenderer.invoke('project:get', id),
  delete: (id: string) => ipcRenderer.invoke('project:delete', id),
  archive: (id: string) => ipcRenderer.invoke('project:archive', id),
  import: (conflictResolution: 'skip' | 'overwrite' | 'rename' = 'skip') =>
    ipcRenderer.invoke('project:import', conflictResolution),
  importFromFile: (archivePath: string, conflictResolution: 'skip' | 'overwrite' | 'rename' = 'skip') =>
    ipcRenderer.invoke('project:import-from-file', archivePath, conflictResolution),
}

// 分类 API
const categoryAPI = {
  create: (projectId: string, name: string, color?: string) =>
    ipcRenderer.invoke('category:create', projectId, name, color),
  list: (projectId: string) => ipcRenderer.invoke('category:list', projectId),
  update: (id: string, updates: any) =>
    ipcRenderer.invoke('category:update', id, updates),
  delete: (id: string) => ipcRenderer.invoke('category:delete', id),
}

// 文档 API
const documentAPI = {
  create: (projectId: string, name: string, type: string, categoryId?: string) =>
    ipcRenderer.invoke('document:create', projectId, name, type, categoryId),
  list: (projectId?: string, categoryId?: string) =>
    ipcRenderer.invoke('document:list', projectId, categoryId),
  get: (id: string) => ipcRenderer.invoke('document:get', id),
  getContent: (id: string) => ipcRenderer.invoke('document:getContent', id),
  update: (id: string, updates: any) =>
    ipcRenderer.invoke('document:update', id, updates),
  move: (documentId: string, targetProjectId: string, targetCategoryId?: string) =>
    ipcRenderer.invoke('document:move', documentId, targetProjectId, targetCategoryId),
  delete: (id: string) => ipcRenderer.invoke('document:delete', id),
  onRefresh: (callback: () => void) => {
    const listener = () => callback()
    ipcRenderer.on('documents:refresh', listener)
    return () => ipcRenderer.removeListener('documents:refresh', listener)
  },
}

// 文件 API
const fileAPI = {
  select: () => ipcRenderer.invoke('file:select'),
  parse: (filePath: string) => ipcRenderer.invoke('file:parse', filePath),
  upload: (filePath: string) => ipcRenderer.invoke('file:upload', filePath),
  saveImage: (dataUrl: string, defaultName: string, format: 'png' | 'jpeg') =>
    ipcRenderer.invoke('file:saveImage', dataUrl, defaultName, format),
  stat: (filePath: string) => ipcRenderer.invoke('file:stat', filePath),
  scanDirectory: (dirPath: string, options?: { maxDepth?: number; maxFiles?: number }) =>
    ipcRenderer.invoke('file:scanDirectory', dirPath, options),
  batchParse: (filePaths: string[]) => ipcRenderer.invoke('file:batchParse', filePaths),
  onParseProgress: (callback: (progress: { current: number; total: number; fileName: string }) => void) => {
    const listener = (_event: any, progress: any) => callback(progress)
    ipcRenderer.on('file:parseProgress', listener)
    return () => ipcRenderer.removeListener('file:parseProgress', listener)
  },
}

// 工作空间 API
const workspaceAPI = {
  setProject: (projectId: string) =>
    ipcRenderer.invoke('workspace:setProject', projectId),
  setDocument: (documentId: string) =>
    ipcRenderer.invoke('workspace:setDocument', documentId),
  process: (message: string) =>
    ipcRenderer.invoke('workspace:process', message),
  getSpreadsheet: () => ipcRenderer.invoke('workspace:getSpreadsheet'),
  getSpreadsheetPreview: () =>
    ipcRenderer.invoke('workspace:getSpreadsheetPreview'),
  clearHistory: () => ipcRenderer.invoke('workspace:clearHistory'),
  updateCell: (rowIndex: number, columnKey: string, value: any) =>
    ipcRenderer.invoke('workspace:updateCell', rowIndex, columnKey, value),
  addRow: (rowData?: Record<string, any>) =>
    ipcRenderer.invoke('workspace:addRow', rowData),
  deleteRow: (rowIndex: number) =>
    ipcRenderer.invoke('workspace:deleteRow', rowIndex),
  addColumn: (columnName: string) =>
    ipcRenderer.invoke('workspace:addColumn', columnName),
  sortSpreadsheet: (columnKey: string, ascending: boolean) =>
    ipcRenderer.invoke('workspace:sortSpreadsheet', columnKey, ascending),
  // 公式和格式相关
  getFormattedSpreadsheet: () =>
    ipcRenderer.invoke('workspace:getFormattedSpreadsheet'),
  setColumnFormat: (columnKey: string, format: any) =>
    ipcRenderer.invoke('workspace:setColumnFormat', columnKey, format),
  getAvailableFunctions: () =>
    ipcRenderer.invoke('workspace:getAvailableFunctions'),
  getAvailableFormats: () =>
    ipcRenderer.invoke('workspace:getAvailableFormats'),
  // 对话管理
  createConversation: (title?: string) =>
    ipcRenderer.invoke('workspace:createConversation', title),
  loadConversation: (conversationId: string) =>
    ipcRenderer.invoke('workspace:loadConversation', conversationId),
  getCurrentConversationId: () =>
    ipcRenderer.invoke('workspace:getCurrentConversationId'),
  getConversationHistory: () =>
    ipcRenderer.invoke('workspace:getConversationHistory'),
  deleteConversation: (conversationId: string) =>
    ipcRenderer.invoke('workspace:deleteConversation', conversationId),
  // 列重排序
  reorderColumns: (fromIndex: number, toIndex: number) =>
    ipcRenderer.invoke('workspace:reorderColumns', fromIndex, toIndex),
}

// 导出 API
const exportAPI = {
  spreadsheetToPDF: (spreadsheet: any, title?: string) =>
    ipcRenderer.invoke('export:spreadsheetToPDF', spreadsheet, title),
  documentToPDF: (content: string, title?: string) =>
    ipcRenderer.invoke('export:documentToPDF', content, title),
  spreadsheetToWord: (spreadsheet: any, title?: string) =>
    ipcRenderer.invoke('export:spreadsheetToWord', spreadsheet, title),
  documentToWord: (content: string, title?: string) =>
    ipcRenderer.invoke('export:documentToWord', content, title),
}

// 电子表格 API
const spreadsheetAPI = {
  load: (filePath: string) => ipcRenderer.invoke('spreadsheet:load', filePath),
  save: (spreadsheet: any, filePath: string) =>
    ipcRenderer.invoke('spreadsheet:save', spreadsheet, filePath),
  export: (spreadsheet: any) =>
    ipcRenderer.invoke('spreadsheet:export', spreadsheet),
}

// Python 引擎 API
const pythonAPI = {
  enable: () => ipcRenderer.invoke('python:enable'),
  disable: () => ipcRenderer.invoke('python:disable'),
  status: () => ipcRenderer.invoke('python:status'),
  ping: () => ipcRenderer.invoke('python:ping'),
  capabilities: () => ipcRenderer.invoke('python:capabilities'),
}

// 平台信息
const platformAPI = {
  isMac: process.platform === 'darwin',
  isWindows: process.platform === 'win32',
  isLinux: process.platform === 'linux',
}

// 数据管理 API
const dataAPI = {
  getDataDir: () => ipcRenderer.invoke('data:getDataDir'),
  listUploadedFiles: () => ipcRenderer.invoke('data:listUploadedFiles'),
  deleteUploadedFile: (filePath: string) =>
    ipcRenderer.invoke('data:deleteUploadedFile', filePath),
  getStats: () => ipcRenderer.invoke('data:getStats'),
  export: () => ipcRenderer.invoke('data:export'),
  openInFinder: () => ipcRenderer.invoke('data:openInFinder'),
}

// 语音识别 API (Whisper)
const voiceAPI = {
  // 语音转文字 - 接收音频数据返回转录文本
  transcribe: (audioData: ArrayBuffer, language?: string) =>
    ipcRenderer.invoke('voice:transcribe', audioData, language),
  // 获取服务状态
  status: () => ipcRenderer.invoke('voice:status'),
}

// 剪贴板 API
const clipboardAPI = {
  writeText: (text: string) => ipcRenderer.invoke('clipboard:writeText', text),
  readText: () => ipcRenderer.invoke('clipboard:readText'),
}

// API 凭据管理 API
const credentialsAPI = {
  save: (name: string, type: string, value: string, metadata?: any) =>
    ipcRenderer.invoke('credentials:save', name, type, value, metadata),
  list: () => ipcRenderer.invoke('credentials:list'),
  get: (id: string) => ipcRenderer.invoke('credentials:get', id),
  delete: (id: string) => ipcRenderer.invoke('credentials:delete', id),
  updateMetadata: (id: string, metadata: any) =>
    ipcRenderer.invoke('credentials:updateMetadata', id, metadata),
  updateValue: (id: string, newValue: string) =>
    ipcRenderer.invoke('credentials:updateValue', id, newValue),
}

// 工具管理 API
const toolsAPI = {
  create: (tool: any) => ipcRenderer.invoke('tools:create', tool),
  list: () => ipcRenderer.invoke('tools:list'),
  get: (id: string) => ipcRenderer.invoke('tools:get', id),
  update: (id: string, updates: any) =>
    ipcRenderer.invoke('tools:update', id, updates),
  delete: (id: string) => ipcRenderer.invoke('tools:delete', id),
  toggle: (id: string, enabled: boolean) =>
    ipcRenderer.invoke('tools:toggle', id, enabled),
  execute: (toolId: string, params?: any) =>
    ipcRenderer.invoke('tools:execute', toolId, params),
}

// 第三方集成 API
const integrationsAPI = {
  list: () => ipcRenderer.invoke('integrations:list'),
  save: (integrations: any[]) => ipcRenderer.invoke('integrations:save', integrations),
  get: (id: string) => ipcRenderer.invoke('integrations:get', id),
  testConnection: (id: string) => ipcRenderer.invoke('integrations:testConnection', id),
  sendDingTalkMessage: (params: { userName: string; content: string; title?: string }) =>
    ipcRenderer.invoke('integrations:sendDingTalkMessage', params),
}

// 日志 API
const loggerAPI = {
  getLogs: (limit?: number) => ipcRenderer.invoke('logger:getLogs', limit),
  clearLogs: () => ipcRenderer.invoke('logger:clearLogs'),
  getLogPath: () => ipcRenderer.invoke('logger:getLogPath'),
}

// 配置同步 API
const syncAPI = {
  setup: (provider: string, config: any) => ipcRenderer.invoke('sync:setup', provider, config),
  testConnection: (config?: any, provider?: string) => ipcRenderer.invoke('sync:testConnection', config, provider),
  syncNow: (includeCredentials?: boolean) => ipcRenderer.invoke('sync:now', includeCredentials),
  pull: (importCredentials?: boolean) => ipcRenderer.invoke('sync:pull', importCredentials),
  disconnect: () => ipcRenderer.invoke('sync:disconnect'),
  getHistory: () => ipcRenderer.invoke('sync:getHistory'),
  selectFolder: () => ipcRenderer.invoke('sync:selectFolder'),
}

// 通用 API (用于兼容性)
const apiAPI = {
  invoke: (channel: string, ...args: any[]) => ipcRenderer.invoke(channel, ...args),
}

// 暴露到渲染进程
contextBridge.exposeInMainWorld('taskstack', {
  ai: aiAPI,
  config: configAPI,
  scene: sceneAPI,
  project: projectAPI,
  category: categoryAPI,
  document: documentAPI,
  file: fileAPI,
  workspace: workspaceAPI,
  export: exportAPI,
  spreadsheet: spreadsheetAPI,
  python: pythonAPI,
  platform: platformAPI,
  data: dataAPI,
  voice: voiceAPI,
  clipboard: clipboardAPI,
  credentials: credentialsAPI,
  tools: toolsAPI,
  integrations: integrationsAPI,
  logger: loggerAPI,
  sync: syncAPI,
})

// 兼容性: 暴露 window.api
contextBridge.exposeInMainWorld('api', apiAPI)

// TypeScript 类型声明
declare global {
  interface Window {
    taskstack: {
      ai: typeof aiAPI
      config: typeof configAPI
      scene: typeof sceneAPI
      project: typeof projectAPI
      category: typeof categoryAPI
      document: typeof documentAPI
      file: typeof fileAPI
      workspace: typeof workspaceAPI
      export: typeof exportAPI
      spreadsheet: typeof spreadsheetAPI
      python: typeof pythonAPI
      platform: typeof platformAPI
      data: typeof dataAPI
      voice: typeof voiceAPI
      clipboard: typeof clipboardAPI
      credentials: typeof credentialsAPI
      tools: typeof toolsAPI
      integrations: typeof integrationsAPI
      logger: typeof loggerAPI
      sync: typeof syncAPI
    }
    api: typeof apiAPI
  }
}
