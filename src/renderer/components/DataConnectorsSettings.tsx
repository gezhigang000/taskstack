import { useState, useEffect } from 'react'

/**
 * 数据连接器类型
 */
type ConnectorType = 'mysql' | 'postgresql' | 'mongodb' | 'redis' | 'elasticsearch' | 'sqlite'

/**
 * 连接器配置接口
 */
interface ConnectorConfig {
  type: ConnectorType
  host: string
  port: number
  database: string
  username?: string
  password?: string
  ssl?: boolean
  // SQLite 特有
  filePath?: string
  // MongoDB 特有
  authSource?: string
  // Elasticsearch 特有
  apiKey?: string
}

/**
 * 数据连接器接口
 */
interface DataConnector {
  id: string
  name: string
  description: string
  config: ConnectorConfig
  enabled: boolean
  status: 'connected' | 'disconnected' | 'error' | 'testing'
  lastConnected?: number
  createdAt: number
  updatedAt: number
}

/**
 * 连接器模板
 */
interface ConnectorTemplate {
  id: string
  type: ConnectorType
  name: string
  description: string
  icon: string
  color: string
  defaultPort: number
  fields: {
    name: string
    key: keyof ConnectorConfig
    type: 'text' | 'number' | 'password' | 'boolean' | 'file'
    placeholder?: string
    required?: boolean
    hint?: string
  }[]
}

/**
 * 预定义的连接器模板
 */
const CONNECTOR_TEMPLATES: ConnectorTemplate[] = [
  {
    id: 'mysql',
    type: 'mysql',
    name: 'MySQL',
    description: '流行的关系型数据库，适合存储结构化数据',
    icon: '🐬',
    color: 'from-blue-500 to-blue-600',
    defaultPort: 3306,
    fields: [
      { name: '主机地址', key: 'host', type: 'text', placeholder: 'localhost', required: true },
      { name: '端口', key: 'port', type: 'number', placeholder: '3306', required: true },
      { name: '数据库名', key: 'database', type: 'text', placeholder: 'mydb', required: true },
      { name: '用户名', key: 'username', type: 'text', placeholder: 'root', required: true },
      { name: '密码', key: 'password', type: 'password', placeholder: '••••••••' },
      { name: '启用 SSL', key: 'ssl', type: 'boolean', hint: '建议在生产环境启用' },
    ],
  },
  {
    id: 'postgresql',
    type: 'postgresql',
    name: 'PostgreSQL',
    description: '功能强大的开源关系型数据库，支持高级查询',
    icon: '🐘',
    color: 'from-indigo-500 to-indigo-600',
    defaultPort: 5432,
    fields: [
      { name: '主机地址', key: 'host', type: 'text', placeholder: 'localhost', required: true },
      { name: '端口', key: 'port', type: 'number', placeholder: '5432', required: true },
      { name: '数据库名', key: 'database', type: 'text', placeholder: 'postgres', required: true },
      { name: '用户名', key: 'username', type: 'text', placeholder: 'postgres', required: true },
      { name: '密码', key: 'password', type: 'password', placeholder: '••••••••' },
      { name: '启用 SSL', key: 'ssl', type: 'boolean', hint: '建议在生产环境启用' },
    ],
  },
  {
    id: 'mongodb',
    type: 'mongodb',
    name: 'MongoDB',
    description: '文档型 NoSQL 数据库，灵活存储 JSON 数据',
    icon: '🍃',
    color: 'from-green-500 to-green-600',
    defaultPort: 27017,
    fields: [
      { name: '主机地址', key: 'host', type: 'text', placeholder: 'localhost', required: true },
      { name: '端口', key: 'port', type: 'number', placeholder: '27017', required: true },
      { name: '数据库名', key: 'database', type: 'text', placeholder: 'test', required: true },
      { name: '用户名', key: 'username', type: 'text', placeholder: 'admin' },
      { name: '密码', key: 'password', type: 'password', placeholder: '••••••••' },
      { name: '认证数据库', key: 'authSource', type: 'text', placeholder: 'admin', hint: '用于身份验证的数据库' },
    ],
  },
  {
    id: 'redis',
    type: 'redis',
    name: 'Redis',
    description: '高性能键值存储，适合缓存和实时数据',
    icon: '🔴',
    color: 'from-red-500 to-red-600',
    defaultPort: 6379,
    fields: [
      { name: '主机地址', key: 'host', type: 'text', placeholder: 'localhost', required: true },
      { name: '端口', key: 'port', type: 'number', placeholder: '6379', required: true },
      { name: '数据库索引', key: 'database', type: 'text', placeholder: '0' },
      { name: '密码', key: 'password', type: 'password', placeholder: '••••••••' },
      { name: '启用 SSL/TLS', key: 'ssl', type: 'boolean' },
    ],
  },
  {
    id: 'elasticsearch',
    type: 'elasticsearch',
    name: 'Elasticsearch',
    description: '分布式搜索引擎，适合全文搜索和日志分析',
    icon: '🔍',
    color: 'from-amber-500 to-amber-600',
    defaultPort: 9200,
    fields: [
      { name: '主机地址', key: 'host', type: 'text', placeholder: 'localhost', required: true },
      { name: '端口', key: 'port', type: 'number', placeholder: '9200', required: true },
      { name: '索引名', key: 'database', type: 'text', placeholder: 'my-index' },
      { name: '用户名', key: 'username', type: 'text', placeholder: 'elastic' },
      { name: '密码', key: 'password', type: 'password', placeholder: '••••••••' },
      { name: 'API Key', key: 'apiKey', type: 'password', placeholder: '••••••••', hint: '可选，使用 API Key 认证' },
    ],
  },
  {
    id: 'sqlite',
    type: 'sqlite',
    name: 'SQLite',
    description: '轻量级嵌入式数据库，无需服务器',
    icon: '📦',
    color: 'from-sky-500 to-sky-600',
    defaultPort: 0,
    fields: [
      { name: '数据库文件', key: 'filePath', type: 'file', placeholder: '选择 .db 文件', required: true, hint: '选择本地 SQLite 数据库文件' },
    ],
  },
]

export function DataConnectorsSettings() {
  const [connectors, setConnectors] = useState<DataConnector[]>([])
  const [loading, setLoading] = useState(true)
  const [showEditor, setShowEditor] = useState(false)
  const [showTemplates, setShowTemplates] = useState(false)
  const [editingConnector, setEditingConnector] = useState<DataConnector | null>(null)
  const [selectedTemplate, setSelectedTemplate] = useState<ConnectorTemplate | null>(null)
  const [testResult, setTestResult] = useState<{ success: boolean; message: string; tables?: string[] } | null>(null)
  const [testing, setTesting] = useState(false)

  // 表单数据
  const [formData, setFormData] = useState<{
    name: string
    description: string
    config: Partial<ConnectorConfig>
    enabled: boolean
  }>({
    name: '',
    description: '',
    config: {},
    enabled: true,
  })

  // 加载连接器列表
  useEffect(() => {
    loadConnectors()
  }, [])

  const loadConnectors = async () => {
    setLoading(true)
    try {
      // 从本地存储加载（后续会替换为 IPC 调用）
      const stored = localStorage.getItem('taskstack_data_connectors')
      if (stored) {
        setConnectors(JSON.parse(stored))
      }
    } catch (error) {
      console.error('加载数据连接器失败:', error)
    }
    setLoading(false)
  }

  const saveConnectors = (newConnectors: DataConnector[]) => {
    localStorage.setItem('taskstack_data_connectors', JSON.stringify(newConnectors))
    setConnectors(newConnectors)
  }

  const handleSelectTemplate = (template: ConnectorTemplate) => {
    setSelectedTemplate(template)
    setFormData({
      name: `我的 ${template.name} 连接`,
      description: template.description,
      config: {
        type: template.type,
        host: 'localhost',
        port: template.defaultPort,
        database: '',
      },
      enabled: true,
    })
    setShowTemplates(false)
    setShowEditor(true)
    setTestResult(null)
  }

  const handleEdit = (connector: DataConnector) => {
    setEditingConnector(connector)
    const template = CONNECTOR_TEMPLATES.find(t => t.type === connector.config.type)
    setSelectedTemplate(template || null)
    setFormData({
      name: connector.name,
      description: connector.description,
      config: { ...connector.config },
      enabled: connector.enabled,
    })
    setShowEditor(true)
    setTestResult(null)
  }

  const handleSave = async () => {
    if (!formData.name.trim()) {
      alert('请输入连接器名称')
      return
    }

    if (!selectedTemplate) {
      alert('请选择连接器类型')
      return
    }

    // 验证必填字段
    for (const field of selectedTemplate.fields) {
      if (field.required && !formData.config[field.key]) {
        alert(`请填写 ${field.name}`)
        return
      }
    }

    const now = Date.now()
    let newConnectors: DataConnector[]

    if (editingConnector) {
      // 更新现有连接器
      newConnectors = connectors.map(c =>
        c.id === editingConnector.id
          ? {
              ...c,
              name: formData.name,
              description: formData.description,
              config: formData.config as ConnectorConfig,
              enabled: formData.enabled,
              status: 'disconnected' as const,
              updatedAt: now,
            }
          : c
      )
    } else {
      // 创建新连接器
      const newConnector: DataConnector = {
        id: `connector_${now}`,
        name: formData.name,
        description: formData.description,
        config: formData.config as ConnectorConfig,
        enabled: formData.enabled,
        status: 'disconnected',
        createdAt: now,
        updatedAt: now,
      }
      newConnectors = [...connectors, newConnector]
    }

    saveConnectors(newConnectors)
    setShowEditor(false)
    setEditingConnector(null)
    setSelectedTemplate(null)
  }

  const handleDelete = async (id: string) => {
    if (!confirm('确定要删除这个数据连接器吗？')) return
    const newConnectors = connectors.filter(c => c.id !== id)
    saveConnectors(newConnectors)
  }

  const handleToggle = async (id: string, enabled: boolean) => {
    const newConnectors = connectors.map(c =>
      c.id === id ? { ...c, enabled, status: enabled ? c.status : 'disconnected' as const } : c
    )
    saveConnectors(newConnectors)
  }

  const handleTest = async () => {
    setTesting(true)
    setTestResult(null)

    // 模拟测试连接（后续会替换为真实的数据库连接测试）
    try {
      await new Promise(resolve => setTimeout(resolve, 1500))

      // 模拟成功的连接测试
      const mockTables = ['users', 'orders', 'products', 'categories']
      setTestResult({
        success: true,
        message: '连接成功！',
        tables: mockTables.slice(0, Math.floor(Math.random() * 4) + 1),
      })
    } catch (error: any) {
      setTestResult({
        success: false,
        message: error.message || '连接失败',
      })
    }

    setTesting(false)
  }

  const updateConfig = (key: keyof ConnectorConfig, value: any) => {
    setFormData({
      ...formData,
      config: { ...formData.config, [key]: value },
    })
  }

  const getStatusColor = (status: DataConnector['status']) => {
    switch (status) {
      case 'connected':
        return 'bg-green-100 text-green-700'
      case 'error':
        return 'bg-red-100 text-red-700'
      case 'testing':
        return 'bg-blue-100 text-blue-700'
      default:
        return 'bg-paper-400 text-ink-500'
    }
  }

  const getStatusText = (status: DataConnector['status']) => {
    switch (status) {
      case 'connected':
        return '已连接'
      case 'error':
        return '连接错误'
      case 'testing':
        return '测试中...'
      default:
        return '未连接'
    }
  }

  if (loading) {
    return (
      <div className="flex items-center justify-center py-8">
        <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-primary-600" />
      </div>
    )
  }

  // 选择连接器类型页面
  if (showTemplates) {
    return (
      <div className="space-y-4">
        {/* 头部 */}
        <div className="flex items-center justify-between">
          <button
            onClick={() => setShowTemplates(false)}
            className="flex items-center gap-1 text-sm text-ink-500 hover:text-ink-700"
          >
            <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 19l-7-7 7-7" />
            </svg>
            返回
          </button>
          <h3 className="text-sm font-medium text-ink-700">选择数据库类型</h3>
          <div className="w-12" />
        </div>

        {/* 数据库类型网格 */}
        <div className="grid grid-cols-2 gap-3">
          {CONNECTOR_TEMPLATES.map(template => (
            <button
              key={template.id}
              onClick={() => handleSelectTemplate(template)}
              className="p-4 bg-paper-300 hover:bg-paper-400 rounded-xl text-left transition-all duration-200 hover:shadow-md hover:-translate-y-0.5"
            >
              <div className={`w-12 h-12 rounded-xl bg-gradient-to-br ${template.color} flex items-center justify-center mb-3 shadow-sm`}>
                <span className="text-2xl">{template.icon}</span>
              </div>
              <h4 className="text-sm font-semibold text-ink-800">{template.name}</h4>
              <p className="text-xs text-ink-500 mt-1 line-clamp-2">{template.description}</p>
            </button>
          ))}
        </div>
      </div>
    )
  }

  // 编辑器页面
  if (showEditor && selectedTemplate) {
    return (
      <div className="space-y-4">
        {/* 头部 */}
        <div className="flex items-center justify-between">
          <button
            onClick={() => {
              setShowEditor(false)
              setEditingConnector(null)
              setSelectedTemplate(null)
            }}
            className="flex items-center gap-1 text-sm text-ink-500 hover:text-ink-700"
          >
            <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 19l-7-7 7-7" />
            </svg>
            返回
          </button>
          <h3 className="text-sm font-medium text-ink-700">
            {editingConnector ? '编辑连接器' : '新建连接器'}
          </h3>
          <div className="w-12" />
        </div>

        {/* 连接器类型标识 */}
        <div className="flex items-center gap-3 p-3 bg-paper-300 rounded-lg">
          <div className={`w-10 h-10 rounded-lg bg-gradient-to-br ${selectedTemplate.color} flex items-center justify-center shadow-sm`}>
            <span className="text-xl">{selectedTemplate.icon}</span>
          </div>
          <div>
            <h4 className="text-sm font-medium text-ink-800">{selectedTemplate.name}</h4>
            <p className="text-xs text-ink-500">{selectedTemplate.description}</p>
          </div>
        </div>

        {/* 基础信息 */}
        <div className="p-4 bg-paper-300 rounded-lg space-y-3">
          <h4 className="text-xs font-medium text-ink-600 uppercase">基础信息</h4>

          <div>
            <label className="block text-xs text-ink-500 mb-1">连接器名称 *</label>
            <input
              type="text"
              value={formData.name}
              onChange={e => setFormData({ ...formData, name: e.target.value })}
              placeholder={`我的 ${selectedTemplate.name} 连接`}
              className="w-full bg-paper-100 border border-paper-500 rounded-lg px-3 py-2 text-sm text-ink-800 focus:outline-none focus:border-primary-500"
            />
          </div>

          <div>
            <label className="block text-xs text-ink-500 mb-1">描述</label>
            <textarea
              value={formData.description}
              onChange={e => setFormData({ ...formData, description: e.target.value })}
              placeholder="描述这个连接器的用途"
              rows={2}
              className="w-full bg-paper-100 border border-paper-500 rounded-lg px-3 py-2 text-sm text-ink-800 focus:outline-none focus:border-primary-500 resize-none"
            />
          </div>
        </div>

        {/* 连接配置 */}
        <div className="p-4 bg-paper-300 rounded-lg space-y-3">
          <h4 className="text-xs font-medium text-ink-600 uppercase">连接配置</h4>

          {selectedTemplate.fields.map(field => (
            <div key={field.key}>
              <label className="block text-xs text-ink-500 mb-1">
                {field.name} {field.required && '*'}
              </label>
              {field.type === 'boolean' ? (
                <label className="flex items-center gap-2">
                  <input
                    type="checkbox"
                    checked={formData.config[field.key] as boolean || false}
                    onChange={e => updateConfig(field.key, e.target.checked)}
                    className="rounded"
                  />
                  <span className="text-sm text-ink-600">{field.hint || '启用'}</span>
                </label>
              ) : field.type === 'file' ? (
                <div className="flex gap-2">
                  <input
                    type="text"
                    value={(formData.config[field.key] as string) || ''}
                    readOnly
                    placeholder={field.placeholder}
                    className="flex-1 bg-paper-100 border border-paper-500 rounded-lg px-3 py-2 text-sm text-ink-800 focus:outline-none focus:border-primary-500"
                  />
                  <button
                    onClick={async () => {
                      try {
                        const result = await window.taskstack.file.select()
                        if (result?.filePath) {
                          updateConfig(field.key, result.filePath)
                        }
                      } catch (error) {
                        console.error('选择文件失败:', error)
                      }
                    }}
                    className="px-3 py-2 bg-paper-400 hover:bg-paper-500 rounded-lg text-sm text-ink-700 transition-colors"
                  >
                    选择
                  </button>
                </div>
              ) : (
                <input
                  type={field.type === 'password' ? 'password' : field.type === 'number' ? 'number' : 'text'}
                  value={(formData.config[field.key] as string | number) || ''}
                  onChange={e => updateConfig(field.key, field.type === 'number' ? parseInt(e.target.value) : e.target.value)}
                  placeholder={field.placeholder}
                  className="w-full bg-paper-100 border border-paper-500 rounded-lg px-3 py-2 text-sm text-ink-800 focus:outline-none focus:border-primary-500"
                />
              )}
              {field.hint && field.type !== 'boolean' && (
                <p className="text-xs text-ink-400 mt-1">{field.hint}</p>
              )}
            </div>
          ))}
        </div>

        {/* 测试结果 */}
        {testResult && (
          <div className={`p-4 rounded-lg ${testResult.success ? 'bg-green-50' : 'bg-red-50'}`}>
            <div className="flex items-center gap-2 mb-2">
              {testResult.success ? (
                <svg className="w-5 h-5 text-green-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 13l4 4L19 7" />
                </svg>
              ) : (
                <svg className="w-5 h-5 text-red-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
                </svg>
              )}
              <span className={`text-sm font-medium ${testResult.success ? 'text-green-700' : 'text-red-700'}`}>
                {testResult.message}
              </span>
            </div>
            {testResult.success && testResult.tables && testResult.tables.length > 0 && (
              <div className="mt-2">
                <p className="text-xs text-green-600 mb-1">发现 {testResult.tables.length} 个表:</p>
                <div className="flex flex-wrap gap-1">
                  {testResult.tables.map((table, idx) => (
                    <span key={idx} className="px-2 py-0.5 bg-green-100 text-green-700 rounded text-xs font-mono">
                      {table}
                    </span>
                  ))}
                </div>
              </div>
            )}
          </div>
        )}

        {/* 操作按钮 */}
        <div className="flex justify-between pt-2">
          <button
            onClick={handleTest}
            disabled={testing}
            className="px-4 py-2 bg-paper-400 hover:bg-paper-500 rounded-lg text-sm text-ink-700 transition-colors disabled:opacity-50"
          >
            {testing ? (
              <span className="flex items-center gap-2">
                <svg className="w-4 h-4 animate-spin" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 4v5h.582m15.356 2A8.001 8.001 0 004.582 9m0 0H9m11 11v-5h-.581m0 0a8.003 8.003 0 01-15.357-2m15.357 2H15" />
                </svg>
                测试中...
              </span>
            ) : '测试连接'}
          </button>
          <div className="flex gap-2">
            <button
              onClick={() => {
                setShowEditor(false)
                setEditingConnector(null)
                setSelectedTemplate(null)
              }}
              className="px-4 py-2 text-sm text-ink-500 hover:text-ink-700"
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
      </div>
    )
  }

  // 连接器列表
  return (
    <div className="space-y-4">
      {/* 头部 */}
      <div className="flex items-center justify-between">
        <div>
          <h3 className="text-sm font-medium text-ink-700">数据连接器</h3>
          <p className="text-xs text-ink-400 mt-0.5">
            连接数据库，在对话中直接查询和分析数据
          </p>
        </div>
        <button
          onClick={() => setShowTemplates(true)}
          className="px-3 py-1.5 bg-primary-600 hover:bg-primary-500 rounded-lg text-sm font-medium text-white transition-colors"
        >
          + 新建连接
        </button>
      </div>

      {/* 连接器列表 */}
      {connectors.length === 0 ? (
        <div className="p-8 text-center bg-paper-200 rounded-lg">
          <svg className="w-12 h-12 mx-auto mb-3 text-ink-300" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M4 7v10c0 2.21 3.582 4 8 4s8-1.79 8-4V7M4 7c0 2.21 3.582 4 8 4s8-1.79 8-4M4 7c0-2.21 3.582-4 8-4s8 1.79 8 4m0 5c0 2.21-3.582 4-8 4s-8-1.79-8-4" />
          </svg>
          <p className="text-sm text-ink-600">暂无数据连接器</p>
          <p className="text-xs text-ink-400 mt-1 mb-4">连接数据库以在 AI 对话中查询数据</p>
          <button
            onClick={() => setShowTemplates(true)}
            className="px-4 py-2 bg-primary-600 hover:bg-primary-500 rounded-lg text-sm font-medium text-white transition-colors"
          >
            添加第一个连接
          </button>
        </div>
      ) : (
        <div className="space-y-2">
          {connectors.map(connector => {
            const template = CONNECTOR_TEMPLATES.find(t => t.type === connector.config.type)
            return (
              <div
                key={connector.id}
                className="p-4 bg-paper-300 rounded-lg flex items-center justify-between"
              >
                <div className="flex items-center gap-3 flex-1 min-w-0">
                  <div className={`w-10 h-10 rounded-lg bg-gradient-to-br ${template?.color || 'from-gray-400 to-gray-500'} flex items-center justify-center shadow-sm flex-shrink-0`}>
                    <span className="text-xl">{template?.icon || '📦'}</span>
                  </div>
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-2">
                      <span className="text-sm font-medium text-ink-800 truncate">{connector.name}</span>
                      <span className={`px-1.5 py-0.5 text-xs rounded ${getStatusColor(connector.status)}`}>
                        {getStatusText(connector.status)}
                      </span>
                      {!connector.enabled && (
                        <span className="px-1.5 py-0.5 text-xs bg-paper-400 text-ink-500 rounded">
                          已禁用
                        </span>
                      )}
                    </div>
                    <p className="text-xs text-ink-500 mt-0.5 truncate">
                      {template?.name} - {connector.config.host}:{connector.config.port}/{connector.config.database}
                    </p>
                  </div>
                </div>
                <div className="flex items-center gap-1 ml-4">
                  <button
                    onClick={() => handleToggle(connector.id, !connector.enabled)}
                    className={`p-1.5 rounded-lg transition-colors ${
                      connector.enabled
                        ? 'text-green-600 hover:bg-green-50'
                        : 'text-ink-400 hover:bg-paper-400'
                    }`}
                    title={connector.enabled ? '禁用' : '启用'}
                  >
                    <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d={
                        connector.enabled
                          ? "M5 13l4 4L19 7"
                          : "M6 18L18 6M6 6l12 12"
                      } />
                    </svg>
                  </button>
                  <button
                    onClick={() => handleEdit(connector)}
                    className="p-1.5 text-ink-500 hover:bg-paper-400 rounded-lg transition-colors"
                    title="编辑"
                  >
                    <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M11 5H6a2 2 0 00-2 2v11a2 2 0 002 2h11a2 2 0 002-2v-5m-1.414-9.414a2 2 0 112.828 2.828L11.828 15H9v-2.828l8.586-8.586z" />
                    </svg>
                  </button>
                  <button
                    onClick={() => handleDelete(connector.id)}
                    className="p-1.5 text-red-500 hover:bg-red-50 rounded-lg transition-colors"
                    title="删除"
                  >
                    <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16" />
                    </svg>
                  </button>
                </div>
              </div>
            )
          })}
        </div>
      )}

      {/* 使用说明 */}
      <div className="p-4 bg-paper-200 rounded-lg">
        <h4 className="text-xs font-medium text-ink-600 mb-2">使用说明</h4>
        <ul className="text-xs text-ink-500 space-y-1">
          <li>1. 连接器配置后，可在对话中使用自然语言查询数据</li>
          <li>2. AI 会自动识别你的查询意图并生成相应的数据库查询</li>
          <li>3. 查询结果会自动整理成表格或图表形式呈现</li>
          <li>4. 敏感信息（如密码）会安全存储在本地</li>
        </ul>
      </div>

      {/* 安全提示 */}
      <div className="p-3 bg-amber-50 rounded-lg flex items-start gap-2">
        <svg className="w-4 h-4 text-amber-500 flex-shrink-0 mt-0.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z" />
        </svg>
        <div>
          <p className="text-xs text-amber-700 font-medium">安全提示</p>
          <p className="text-xs text-amber-600 mt-0.5">
            建议仅连接开发或测试数据库。生产数据库请确保使用只读权限账号。
          </p>
        </div>
      </div>
    </div>
  )
}
