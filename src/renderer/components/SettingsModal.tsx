import { useState, useEffect } from 'react'
import { LogViewerModal } from './LogViewerModal'
import { SyncSettings } from './SyncSettings'
import { CustomAIConfigModal } from './CustomAIConfigModal'
import { CustomAIConfig } from '@shared/types'

interface SettingsModalProps {
  onClose: () => void
}

type Tab = 'ai' | 'general' | 'sync' | 'about'

interface UploadedFile {
  name: string
  path: string
  size: number
  uploadedAt: Date
}

interface DataStats {
  projectCount: number
  documentCount: number
  uploadedFileCount: number
  totalSize: number
}

function formatFileSize(bytes: number): string {
  if (bytes < 1024) return bytes + ' B'
  if (bytes < 1024 * 1024) return (bytes / 1024).toFixed(1) + ' KB'
  if (bytes < 1024 * 1024 * 1024) return (bytes / (1024 * 1024)).toFixed(1) + ' MB'
  return (bytes / (1024 * 1024 * 1024)).toFixed(2) + ' GB'
}

function formatDate(date: Date | string): string {
  const d = new Date(date)
  return d.toLocaleDateString('zh-CN', {
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
  })
}

export function SettingsModal({ onClose }: SettingsModalProps) {
  const [activeTab, setActiveTab] = useState<Tab>('ai')
  const [localModels, setLocalModels] = useState<string[]>([])
  const [settings, setSettings] = useState({
    ollamaModel: 'llama3.2',
    openaiKey: '',
    claudeKey: '',
    qwenKey: '',
    deepseekKey: '',
    defaultProvider: 'ollama',
    defaultCustomConfigId: '',
  })

  // 数据管理状态
  const [dataDir, setDataDir] = useState<string>('')
  const [uploadedFiles, setUploadedFiles] = useState<UploadedFile[]>([])
  const [dataStats, setDataStats] = useState<DataStats | null>(null)
  const [deletingFile, setDeletingFile] = useState<string | null>(null)

  // 日志查看器状态
  const [showLogViewer, setShowLogViewer] = useState(false)

  // 配置导入导出状态
  const [includeCredentials, setIncludeCredentials] = useState(false)
  const [exportingConfig, setExportingConfig] = useState(false)
  const [importingConfig, setImportingConfig] = useState(false)

  // 自定义 AI 配置状态
  const [customConfigs, setCustomConfigs] = useState<CustomAIConfig[]>([])
  const [showCustomConfigModal, setShowCustomConfigModal] = useState(false)
  const [editingCustomConfig, setEditingCustomConfig] = useState<CustomAIConfig | null>(null)

  // 加载本地模型列表
  useEffect(() => {
    const loadModels = async () => {
      const models = await window.taskstack.ai.listLocalModels()
      setLocalModels(models)
    }
    loadModels()
  }, [])

  // 加载数据管理相关信息
  useEffect(() => {
    if (activeTab === 'general') {
      loadDataInfo()
    }
  }, [activeTab])

  const loadDataInfo = async () => {
    const [dir, files, stats] = await Promise.all([
      window.taskstack.data.getDataDir(),
      window.taskstack.data.listUploadedFiles(),
      window.taskstack.data.getStats(),
    ])
    setDataDir(dir || '')
    setUploadedFiles(files || [])
    setDataStats(stats)
  }

  const handleDeleteFile = async (filePath: string) => {
    setDeletingFile(filePath)
    try {
      await window.taskstack.data.deleteUploadedFile(filePath)
      await loadDataInfo()
    } catch (error) {
      console.error('删除文件失败:', error)
    }
    setDeletingFile(null)
  }

  const handleExportData = async () => {
    const result = await window.taskstack.data.export()
    if (result) {
      alert(`数据已导出到: ${result}`)
    }
  }

  const handleOpenInFinder = () => {
    window.taskstack.data.openInFinder()
  }

  // 配置导出
  const handleExportConfig = async () => {
    setExportingConfig(true)
    try {
      const filePath = await window.taskstack.config.selectExportPath()
      if (filePath) {
        const result = await window.taskstack.config.export(filePath, includeCredentials)
        if (result.success) {
          alert(`配置已导出到: ${result.path}`)
        } else {
          alert(`导出失败: ${result.error}`)
        }
      }
    } catch (error: any) {
      console.error('导出配置失败:', error)
      alert(`导出失败: ${error.message}`)
    } finally {
      setExportingConfig(false)
    }
  }

  // 配置导入
  const handleImportConfig = async () => {
    setImportingConfig(true)
    try {
      const filePath = await window.taskstack.config.selectImportPath()
      if (filePath) {
        const result = await window.taskstack.config.import(filePath, includeCredentials)
        if (result.success) {
          alert('配置导入成功!部分配置需要重启应用后生效')
          // 重新加载配置显示
          const ai = await window.taskstack.config.get('ai')
          if (ai) {
            setSettings({
              ollamaModel: ai.ollama?.defaultModel || 'llama3.2',
              openaiKey: ai.openai?.apiKey || '',
              claudeKey: ai.claude?.apiKey || '',
              qwenKey: ai.qwen?.apiKey || '',
              deepseekKey: ai.deepseek?.apiKey || '',
              defaultProvider: ai.defaultProvider || 'ollama',
              defaultCustomConfigId: ai.defaultCustomConfigId || '',
            })
            setCustomConfigs(ai.customConfigs || [])
          }
        } else {
          alert(`导入失败: ${result.error}`)
        }
      }
    } catch (error: any) {
      console.error('导入配置失败:', error)
      alert(`导入失败: ${error.message}`)
    } finally {
      setImportingConfig(false)
    }
  }

  // 加载已保存的配置
  useEffect(() => {
    const loadConfig = async () => {
      const ai = await window.taskstack.config.get('ai')
      if (ai) {
        setSettings({
          ollamaModel: ai.ollama?.defaultModel || 'llama3.2',
          openaiKey: ai.openai?.apiKey || '',
          claudeKey: ai.claude?.apiKey || '',
          qwenKey: ai.qwen?.apiKey || '',
          deepseekKey: ai.deepseek?.apiKey || '',
          defaultProvider: ai.defaultProvider || 'ollama',
          defaultCustomConfigId: ai.defaultCustomConfigId || '',
        })
        // 加载自定义配置
        setCustomConfigs(ai.customConfigs || [])
      }
    }
    loadConfig()
  }, [])

  const handleSave = async () => {
    await window.taskstack.config.set('ai', {
      ollama: {
        baseUrl: 'http://127.0.0.1:11434',
        defaultModel: settings.ollamaModel,
      },
      openai: settings.openaiKey
        ? { apiKey: settings.openaiKey, defaultModel: 'gpt-4o' }
        : undefined,
      claude: settings.claudeKey
        ? { apiKey: settings.claudeKey, defaultModel: 'claude-sonnet-4-20250514' }
        : undefined,
      qwen: settings.qwenKey
        ? { apiKey: settings.qwenKey, defaultModel: 'qwen-plus' }
        : undefined,
      deepseek: settings.deepseekKey
        ? { apiKey: settings.deepseekKey, defaultModel: 'deepseek-chat' }
        : undefined,
      defaultProvider: settings.defaultProvider as any,
      defaultCustomConfigId: settings.defaultCustomConfigId || undefined,
      customConfigs: customConfigs,
    })
    onClose()
  }

  // 处理自定义配置的添加
  const handleAddCustomConfig = () => {
    setEditingCustomConfig(null)
    setShowCustomConfigModal(true)
  }

  // 处理自定义配置的编辑
  const handleEditCustomConfig = (config: CustomAIConfig) => {
    setEditingCustomConfig(config)
    setShowCustomConfigModal(true)
  }

  // 处理自定义配置的保存
  const handleSaveCustomConfig = (configData: Omit<CustomAIConfig, 'id' | 'createdAt' | 'updatedAt'>) => {
    const now = Date.now()

    if (editingCustomConfig) {
      // 编辑现有配置
      setCustomConfigs(configs =>
        configs.map(c =>
          c.id === editingCustomConfig.id
            ? { ...c, ...configData, updatedAt: now }
            : c
        )
      )
    } else {
      // 添加新配置
      const newConfig: CustomAIConfig = {
        id: `custom_${now}`,
        ...configData,
        createdAt: now,
        updatedAt: now,
      }
      setCustomConfigs(configs => [...configs, newConfig])
    }

    setShowCustomConfigModal(false)
    setEditingCustomConfig(null)
  }

  // 处理自定义配置的删除
  const handleDeleteCustomConfig = (id: string) => {
    if (confirm('确定要删除这个配置吗？')) {
      setCustomConfigs(configs => configs.filter(c => c.id !== id))
    }
  }

  // 处理自定义配置的启用/禁用
  const handleToggleCustomConfig = (id: string) => {
    setCustomConfigs(configs =>
      configs.map(c =>
        c.id === id ? { ...c, enabled: !c.enabled } : c
      )
    )
  }

  const tabs: { id: Tab; label: string }[] = [
    { id: 'ai', label: 'AI 设置' },
    { id: 'general', label: '通用' },
    { id: 'sync', label: '配置同步' },
    { id: 'about', label: '关于' },
  ]

  return (
    <div className="fixed inset-0 bg-ink-900/40 flex items-center justify-center z-50">
      <div className="bg-paper-100 rounded-2xl w-[720px] max-h-[80vh] overflow-hidden shadow-2xl border border-paper-400">
        {/* 标题栏 */}
        <div className="flex items-center justify-between px-6 py-4 border-b border-paper-400">
          <h2 className="text-lg font-medium text-ink-800">设置</h2>
          <button
            onClick={onClose}
            className="p-1 rounded-lg hover:bg-paper-300 transition-colors text-ink-600"
          >
            <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
            </svg>
          </button>
        </div>

        <div className="flex h-[500px]">
          {/* 侧边 Tab */}
          <div className="w-40 border-r border-paper-400 p-2 bg-paper-200">
            {tabs.map(tab => (
              <button
                key={tab.id}
                onClick={() => setActiveTab(tab.id)}
                className={`w-full text-left px-4 py-2 rounded-lg text-sm transition-colors ${
                  activeTab === tab.id
                    ? 'bg-primary-200 text-primary-700'
                    : 'text-ink-500 hover:bg-paper-300 hover:text-ink-700'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>

          {/* 内容区 */}
          <div className="flex-1 p-6 overflow-y-auto">
            {activeTab === 'ai' && (
              <div className="space-y-6">
                {/* 默认提供者 */}
                <div>
                  <label className="block text-sm font-medium text-ink-700 mb-2">
                    默认 AI 提供者
                  </label>
                  <select
                    value={settings.defaultProvider === 'custom' ? `custom:${settings.defaultCustomConfigId}` : settings.defaultProvider}
                    onChange={e => {
                      const value = e.target.value
                      if (value.startsWith('custom:')) {
                        const configId = value.substring(7)
                        setSettings(s => ({ ...s, defaultProvider: 'custom', defaultCustomConfigId: configId }))
                      } else {
                        setSettings(s => ({ ...s, defaultProvider: value, defaultCustomConfigId: '' }))
                      }
                    }}
                    className="w-full bg-paper-200 border border-paper-500 rounded-lg px-3 py-2 text-sm text-ink-800 focus:outline-none focus:border-primary-500"
                  >
                    <optgroup label="内置提供者">
                      <option value="ollama">Ollama (本地)</option>
                      <option value="openai">OpenAI</option>
                      <option value="claude">Claude</option>
                      <option value="qwen">通义千问</option>
                      <option value="deepseek">DeepSeek</option>
                    </optgroup>
                    {customConfigs.filter(c => c.enabled).length > 0 && (
                      <optgroup label="自定义配置">
                        {customConfigs.filter(c => c.enabled).map(config => (
                          <option key={config.id} value={`custom:${config.id}`}>
                            {config.name} ({config.provider})
                          </option>
                        ))}
                      </optgroup>
                    )}
                  </select>
                  {settings.defaultProvider === 'custom' && settings.defaultCustomConfigId && (
                    <p className="text-xs text-ink-500 mt-1">
                      使用自定义配置: {customConfigs.find(c => c.id === settings.defaultCustomConfigId)?.name}
                    </p>
                  )}
                </div>

                {/* Ollama 设置 */}
                <div className="p-4 bg-paper-300 rounded-lg">
                  <h3 className="text-sm font-medium text-ink-700 mb-3">
                    🏠 Ollama (本地模型)
                  </h3>
                  <div>
                    <label className="block text-xs text-ink-500 mb-1">默认模型</label>
                    <select
                      value={settings.ollamaModel}
                      onChange={e => setSettings(s => ({ ...s, ollamaModel: e.target.value }))}
                      className="w-full bg-paper-100 border border-paper-500 rounded-lg px-3 py-2 text-sm text-ink-800 focus:outline-none focus:border-primary-500"
                    >
                      {localModels.length > 0 ? (
                        localModels.map(model => (
                          <option key={model} value={model}>{model}</option>
                        ))
                      ) : (
                        <option value="llama3.2">llama3.2 (默认)</option>
                      )}
                    </select>
                    {localModels.length === 0 && (
                      <p className="text-xs text-primary-600 mt-1">
                        未检测到本地模型，请先安装 Ollama 并下载模型
                      </p>
                    )}
                  </div>
                </div>

                {/* OpenAI 设置 */}
                <div className="p-4 bg-paper-300 rounded-lg">
                  <h3 className="text-sm font-medium text-ink-700 mb-3">
                    🌐 OpenAI
                  </h3>
                  <div>
                    <label className="block text-xs text-ink-500 mb-1">API Key</label>
                    <input
                      type="password"
                      value={settings.openaiKey}
                      onChange={e => setSettings(s => ({ ...s, openaiKey: e.target.value }))}
                      placeholder="sk-..."
                      className="w-full bg-paper-100 border border-paper-500 rounded-lg px-3 py-2 text-sm text-ink-800 focus:outline-none focus:border-primary-500"
                    />
                  </div>
                </div>

                {/* Claude 设置 */}
                <div className="p-4 bg-paper-300 rounded-lg">
                  <h3 className="text-sm font-medium text-ink-700 mb-3">
                    🤖 Claude
                  </h3>
                  <div>
                    <label className="block text-xs text-ink-500 mb-1">API Key</label>
                    <input
                      type="password"
                      value={settings.claudeKey}
                      onChange={e => setSettings(s => ({ ...s, claudeKey: e.target.value }))}
                      placeholder="sk-ant-..."
                      className="w-full bg-paper-100 border border-paper-500 rounded-lg px-3 py-2 text-sm text-ink-800 focus:outline-none focus:border-primary-500"
                    />
                  </div>
                </div>

                {/* 通义千问设置 */}
                <div className="p-4 bg-paper-300 rounded-lg">
                  <h3 className="text-sm font-medium text-ink-700 mb-3">
                    🌟 通义千问
                  </h3>
                  <div>
                    <label className="block text-xs text-ink-500 mb-1">API Key</label>
                    <input
                      type="password"
                      value={settings.qwenKey}
                      onChange={e => setSettings(s => ({ ...s, qwenKey: e.target.value }))}
                      placeholder="sk-..."
                      className="w-full bg-paper-100 border border-paper-500 rounded-lg px-3 py-2 text-sm text-ink-800 focus:outline-none focus:border-primary-500"
                    />
                    <p className="text-xs text-ink-400 mt-1">
                      从阿里云 DashScope 控制台获取
                    </p>
                  </div>
                </div>

                {/* DeepSeek 设置 */}
                <div className="p-4 bg-paper-300 rounded-lg">
                  <h3 className="text-sm font-medium text-ink-700 mb-3">
                    🔮 DeepSeek
                  </h3>
                  <div>
                    <label className="block text-xs text-ink-500 mb-1">API Key</label>
                    <input
                      type="password"
                      value={settings.deepseekKey}
                      onChange={e => setSettings(s => ({ ...s, deepseekKey: e.target.value }))}
                      placeholder="sk-..."
                      className="w-full bg-paper-100 border border-paper-500 rounded-lg px-3 py-2 text-sm text-ink-800 focus:outline-none focus:border-primary-500"
                    />
                    <p className="text-xs text-ink-400 mt-1">
                      从 DeepSeek 开放平台获取
                    </p>
                  </div>
                </div>

                {/* 自定义 AI 配置列表 */}
                <div className="p-4 bg-paper-200 rounded-lg border-2 border-paper-400">
                  <div className="flex items-center justify-between mb-4">
                    <div>
                      <h3 className="text-sm font-medium text-ink-700">AI 配置列表</h3>
                      <p className="text-xs text-ink-400 mt-0.5">
                        添加自定义 AI 模型配置，支持代理和自建服务
                      </p>
                    </div>
                    <button
                      onClick={handleAddCustomConfig}
                      className="px-3 py-1.5 bg-primary-600 hover:bg-primary-500 rounded-lg text-sm font-medium text-white transition-colors flex items-center gap-1"
                    >
                      <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 4v16m8-8H4" />
                      </svg>
                      添加配置
                    </button>
                  </div>

                  {customConfigs.length === 0 ? (
                    <div className="text-center py-6 bg-paper-100 rounded-lg">
                      <svg className="w-10 h-10 mx-auto mb-2 text-ink-300" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M19 11H5m14 0a2 2 0 012 2v6a2 2 0 01-2 2H5a2 2 0 01-2-2v-6a2 2 0 012-2m14 0V9a2 2 0 00-2-2M5 11V9a2 2 0 012-2m0 0V5a2 2 0 012-2h6a2 2 0 012 2v2M7 7h10" />
                      </svg>
                      <p className="text-sm text-ink-500">暂无自定义配置</p>
                      <p className="text-xs text-ink-400 mt-1">点击上方按钮添加配置</p>
                    </div>
                  ) : (
                    <div className="space-y-2">
                      {customConfigs.map(config => (
                        <div
                          key={config.id}
                          className="p-3 bg-paper-100 rounded-lg border border-paper-400 hover:border-paper-500 transition-colors"
                        >
                          <div className="flex items-start justify-between">
                            <div className="flex-1 min-w-0">
                              <div className="flex items-center gap-2">
                                <h4 className="text-sm font-medium text-ink-800">{config.name}</h4>
                                <span className="px-1.5 py-0.5 text-xs bg-paper-300 text-ink-600 rounded">
                                  {config.provider}
                                </span>
                                {!config.enabled && (
                                  <span className="px-1.5 py-0.5 text-xs bg-red-100 text-red-600 rounded">
                                    已禁用
                                  </span>
                                )}
                              </div>
                              <div className="mt-1 space-y-0.5">
                                <p className="text-xs text-ink-500">
                                  <span className="text-ink-400">模型: </span>
                                  {config.modelId}
                                </p>
                                <p className="text-xs text-ink-500 truncate">
                                  <span className="text-ink-400">地址: </span>
                                  {config.baseUrl}
                                </p>
                              </div>
                            </div>
                            <div className="flex items-center gap-1 ml-3">
                              <button
                                onClick={() => handleToggleCustomConfig(config.id)}
                                className={`p-1.5 rounded-lg transition-colors ${
                                  config.enabled
                                    ? 'text-green-600 hover:bg-green-50'
                                    : 'text-ink-400 hover:bg-paper-300'
                                }`}
                                title={config.enabled ? '禁用' : '启用'}
                              >
                                <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d={
                                    config.enabled ? "M5 13l4 4L19 7" : "M6 18L18 6M6 6l12 12"
                                  } />
                                </svg>
                              </button>
                              <button
                                onClick={() => handleEditCustomConfig(config)}
                                className="p-1.5 text-ink-500 hover:bg-paper-300 rounded-lg transition-colors"
                                title="编辑"
                              >
                                <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M11 5H6a2 2 0 00-2 2v11a2 2 0 002 2h11a2 2 0 002-2v-5m-1.414-9.414a2 2 0 112.828 2.828L11.828 15H9v-2.828l8.586-8.586z" />
                                </svg>
                              </button>
                              <button
                                onClick={() => handleDeleteCustomConfig(config.id)}
                                className="p-1.5 text-red-500 hover:bg-red-50 rounded-lg transition-colors"
                                title="删除"
                              >
                                <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16" />
                                </svg>
                              </button>
                            </div>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            )}

            {activeTab === 'sync' && (
              <SyncSettings />
            )}

            {activeTab === 'general' && (
              <div className="space-y-6">
                {/* 数据统计 */}
                {dataStats && (
                  <div className="p-4 bg-paper-300 rounded-lg">
                    <h3 className="text-sm font-medium text-ink-700 mb-3">数据统计</h3>
                    <div className="grid grid-cols-2 gap-4">
                      <div className="text-center p-3 bg-paper-100 rounded-lg">
                        <div className="text-2xl font-bold text-primary-600">{dataStats.projectCount}</div>
                        <div className="text-xs text-ink-500">项目</div>
                      </div>
                      <div className="text-center p-3 bg-paper-100 rounded-lg">
                        <div className="text-2xl font-bold text-primary-600">{dataStats.documentCount}</div>
                        <div className="text-xs text-ink-500">文档</div>
                      </div>
                      <div className="text-center p-3 bg-paper-100 rounded-lg">
                        <div className="text-2xl font-bold text-primary-600">{dataStats.uploadedFileCount}</div>
                        <div className="text-xs text-ink-500">上传文件</div>
                      </div>
                      <div className="text-center p-3 bg-paper-100 rounded-lg">
                        <div className="text-2xl font-bold text-primary-600">{formatFileSize(dataStats.totalSize)}</div>
                        <div className="text-xs text-ink-500">总大小</div>
                      </div>
                    </div>
                  </div>
                )}

                {/* 存储位置 */}
                <div className="p-4 bg-paper-300 rounded-lg">
                  <h3 className="text-sm font-medium text-ink-700 mb-3">存储位置</h3>
                  <div className="flex items-center gap-2">
                    <input
                      type="text"
                      value={dataDir}
                      readOnly
                      className="flex-1 bg-paper-100 border border-paper-500 rounded-lg px-3 py-2 text-sm text-ink-600 font-mono"
                    />
                    <button
                      onClick={handleOpenInFinder}
                      className="px-3 py-2 bg-paper-400 hover:bg-paper-500 rounded-lg text-sm text-ink-700 transition-colors whitespace-nowrap"
                    >
                      打开文件夹
                    </button>
                  </div>
                  <p className="text-xs text-ink-400 mt-2">
                    所有项目数据和上传文件都存储在此目录
                  </p>
                </div>

                {/* 已上传文件管理 */}
                <div className="p-4 bg-paper-300 rounded-lg">
                  <h3 className="text-sm font-medium text-ink-700 mb-3">
                    已上传文件 ({uploadedFiles.length})
                  </h3>
                  {uploadedFiles.length === 0 ? (
                    <p className="text-sm text-ink-400 text-center py-4">暂无上传文件</p>
                  ) : (
                    <div className="max-h-48 overflow-y-auto space-y-2">
                      {uploadedFiles.map((file) => (
                        <div
                          key={file.path}
                          className="flex items-center justify-between p-2 bg-paper-100 rounded-lg"
                        >
                          <div className="flex-1 min-w-0">
                            <div className="text-sm text-ink-700 truncate">{file.name}</div>
                            <div className="text-xs text-ink-400">
                              {formatFileSize(file.size)} · {formatDate(file.uploadedAt)}
                            </div>
                          </div>
                          <button
                            onClick={() => handleDeleteFile(file.path)}
                            disabled={deletingFile === file.path}
                            className="ml-2 p-1.5 text-red-500 hover:bg-red-50 rounded-lg transition-colors disabled:opacity-50"
                            title="删除文件"
                          >
                            {deletingFile === file.path ? (
                              <svg className="w-4 h-4 animate-spin" fill="none" viewBox="0 0 24 24">
                                <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
                                <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z" />
                              </svg>
                            ) : (
                              <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16" />
                              </svg>
                            )}
                          </button>
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                {/* 数据导出 */}
                <div className="p-4 bg-paper-300 rounded-lg">
                  <h3 className="text-sm font-medium text-ink-700 mb-3">数据备份</h3>
                  <p className="text-xs text-ink-500 mb-3">
                    导出所有项目元数据为 JSON 文件，可用于备份或迁移
                  </p>
                  <button
                    onClick={handleExportData}
                    className="px-4 py-2 bg-primary-600 hover:bg-primary-500 rounded-lg text-sm font-medium text-white transition-colors"
                  >
                    导出数据
                  </button>
                </div>

                {/* 配置导入导出 */}
                <div className="p-4 bg-paper-300 rounded-lg">
                  <h3 className="text-sm font-medium text-ink-700 mb-3">配置迁移</h3>
                  <p className="text-xs text-ink-500 mb-3">
                    导出或导入所有配置(AI、工具、集成等)，方便跨设备迁移
                  </p>

                  {/* 凭证选项 */}
                  <div className="mb-4">
                    <label className="flex items-center gap-2 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={includeCredentials}
                        onChange={(e) => setIncludeCredentials(e.target.checked)}
                        className="w-4 h-4 rounded border-paper-500 text-primary-600 focus:ring-primary-400"
                      />
                      <span className="text-sm text-ink-600">包含 API 密钥和凭证</span>
                    </label>
                    <p className="text-xs text-ink-400 ml-6 mt-1">
                      勾选后将包含敏感信息，请妥善保管导出文件
                    </p>
                  </div>

                  {/* 操作按钮 */}
                  <div className="flex gap-2">
                    <button
                      onClick={handleExportConfig}
                      disabled={exportingConfig}
                      className="flex-1 px-4 py-2 bg-primary-600 hover:bg-primary-500 disabled:bg-paper-400 disabled:text-ink-400 rounded-lg text-sm font-medium text-white transition-colors"
                    >
                      {exportingConfig ? '导出中...' : '导出配置'}
                    </button>
                    <button
                      onClick={handleImportConfig}
                      disabled={importingConfig}
                      className="flex-1 px-4 py-2 bg-blue-600 hover:bg-blue-500 disabled:bg-paper-400 disabled:text-ink-400 rounded-lg text-sm font-medium text-white transition-colors"
                    >
                      {importingConfig ? '导入中...' : '导入配置'}
                    </button>
                  </div>
                </div>
              </div>
            )}

            {activeTab === 'about' && (
              <div className="space-y-4">
                <div className="text-center py-8">
                  <div className="w-16 h-16 mx-auto rounded-2xl bg-gradient-to-br from-primary-400 to-primary-600 flex items-center justify-center mb-4">
                    <span className="text-2xl font-bold text-white">T</span>
                  </div>
                  <h3 className="text-xl font-bold text-ink-800">TaskStack</h3>
                  <p className="text-sm text-ink-500 mt-1">v1.0.0</p>
                  <p className="text-xs text-ink-400 mt-4">
                    AI-Native Desktop Application
                    <br />
                    构建在大模型之上的智能桌面应用
                  </p>
                  <p className="text-xs text-ink-400 mt-4">
                    Copyright © 2024 TaskStack Team
                  </p>

                  {/* 日志查看按钮 */}
                  <div className="mt-8">
                    <button
                      onClick={() => setShowLogViewer(true)}
                      className="px-6 py-2 bg-blue-600 hover:bg-blue-700 text-white rounded-lg text-sm font-medium transition-colors"
                    >
                      查看运行日志
                    </button>
                  </div>
                </div>
              </div>
            )}
          </div>
        </div>

        {/* 底部按钮 */}
        <div className="flex justify-end gap-3 px-6 py-4 border-t border-paper-400">
          <button
            onClick={onClose}
            className="px-4 py-2 text-sm text-ink-500 hover:text-ink-700 transition-colors"
          >
            取消
          </button>
          <button
            onClick={handleSave}
            className="px-4 py-2 bg-primary-600 hover:bg-primary-500 rounded-lg text-sm font-medium text-white transition-colors"
          >
            保存
          </button>
        </div>
      </div>

      {/* 日志查看器弹窗 */}
      <LogViewerModal
        isOpen={showLogViewer}
        onClose={() => setShowLogViewer(false)}
      />

      {/* 自定义 AI 配置对话框 */}
      <CustomAIConfigModal
        isOpen={showCustomConfigModal}
        onClose={() => {
          setShowCustomConfigModal(false)
          setEditingCustomConfig(null)
        }}
        onSave={handleSaveCustomConfig}
        editingConfig={editingCustomConfig}
      />
    </div>
  )
}
