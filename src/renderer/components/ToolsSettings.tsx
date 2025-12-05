import { useState, useEffect } from 'react'

/**
 * 工具类型
 */
type HttpMethod = 'GET' | 'POST' | 'PUT' | 'DELETE' | 'PATCH'

/**
 * 工具模板定义
 */
interface ToolTemplate {
  id: string
  name: string
  description: string
  category: 'weather' | 'finance' | 'data' | 'ai' | 'utility'
  categoryLabel: string
  icon: string
  config: {
    type: 'http'
    baseUrl: string
    method: HttpMethod
    headers?: Record<string, string>
    queryParams?: Record<string, string>
    bodyTemplate?: string
    responseMapping?: {
      dataPath?: string
      fields?: Record<string, string>
    }
    timeout?: number
  }
  parameters?: {
    name: string
    type: 'string' | 'number' | 'boolean' | 'object'
    description: string
    required?: boolean
    default?: any
  }[]
  requiresCredential?: boolean
  credentialHint?: string
}

/**
 * 预配置的工具模板库
 */
const TOOL_TEMPLATES: ToolTemplate[] = [
  {
    id: 'weather-openweather',
    name: '天气查询 (OpenWeather)',
    description: '查询指定城市的实时天气信息',
    category: 'weather',
    categoryLabel: '天气',
    icon: '🌤️',
    config: {
      type: 'http',
      baseUrl: 'https://api.openweathermap.org/data/2.5/weather',
      method: 'GET',
      queryParams: {
        q: '{{city}}',
        units: 'metric',
        lang: 'zh_cn',
        appid: '{{api_key}}',
      },
      responseMapping: {
        dataPath: '',
        fields: {
          '城市': 'name',
          '温度': 'main.temp',
          '体感温度': 'main.feels_like',
          '湿度': 'main.humidity',
          '天气': 'weather.0.description',
        },
      },
      timeout: 10000,
    },
    parameters: [
      { name: 'city', type: 'string', description: '城市名称（英文或中文拼音）', required: true },
      { name: 'api_key', type: 'string', description: 'OpenWeather API Key', required: true },
    ],
    requiresCredential: true,
    credentialHint: '需要 OpenWeather API Key，可在 https://openweathermap.org/api 免费获取',
  },
  {
    id: 'finance-exchange',
    name: '汇率查询',
    description: '查询货币之间的实时汇率',
    category: 'finance',
    categoryLabel: '金融',
    icon: '💱',
    config: {
      type: 'http',
      baseUrl: 'https://api.exchangerate-api.com/v4/latest/{{base}}',
      method: 'GET',
      responseMapping: {
        dataPath: 'rates',
      },
      timeout: 10000,
    },
    parameters: [
      { name: 'base', type: 'string', description: '基准货币代码（如 USD, CNY, EUR）', required: true, default: 'USD' },
    ],
  },
  {
    id: 'data-jsonplaceholder',
    name: 'JSONPlaceholder 测试',
    description: '免费的 REST API 测试服务，可用于测试工具配置',
    category: 'data',
    categoryLabel: '数据',
    icon: '🧪',
    config: {
      type: 'http',
      baseUrl: 'https://jsonplaceholder.typicode.com/{{resource}}',
      method: 'GET',
      timeout: 10000,
    },
    parameters: [
      { name: 'resource', type: 'string', description: '资源类型：posts, users, comments, todos', required: true, default: 'posts' },
    ],
  },
  {
    id: 'data-ip-info',
    name: 'IP 信息查询',
    description: '查询 IP 地址的地理位置信息',
    category: 'data',
    categoryLabel: '数据',
    icon: '🌍',
    config: {
      type: 'http',
      baseUrl: 'https://ipapi.co/{{ip}}/json/',
      method: 'GET',
      responseMapping: {
        fields: {
          'IP': 'ip',
          '城市': 'city',
          '地区': 'region',
          '国家': 'country_name',
          '运营商': 'org',
          '时区': 'timezone',
        },
      },
      timeout: 10000,
    },
    parameters: [
      { name: 'ip', type: 'string', description: 'IP 地址（留空查询当前 IP）', required: false, default: '' },
    ],
  },
  {
    id: 'utility-qr',
    name: '二维码生成',
    description: '生成包含指定内容的二维码图片 URL',
    category: 'utility',
    categoryLabel: '工具',
    icon: '📱',
    config: {
      type: 'http',
      baseUrl: 'https://api.qrserver.com/v1/create-qr-code/',
      method: 'GET',
      queryParams: {
        size: '200x200',
        data: '{{content}}',
      },
      timeout: 10000,
    },
    parameters: [
      { name: 'content', type: 'string', description: '二维码内容（文本或 URL）', required: true },
    ],
  },
  {
    id: 'data-github-user',
    name: 'GitHub 用户信息',
    description: '查询 GitHub 用户的公开信息',
    category: 'data',
    categoryLabel: '数据',
    icon: '🐙',
    config: {
      type: 'http',
      baseUrl: 'https://api.github.com/users/{{username}}',
      method: 'GET',
      headers: {
        'Accept': 'application/vnd.github.v3+json',
      },
      responseMapping: {
        fields: {
          '用户名': 'login',
          '昵称': 'name',
          '简介': 'bio',
          '公司': 'company',
          '位置': 'location',
          '公开仓库': 'public_repos',
          '关注者': 'followers',
        },
      },
      timeout: 10000,
    },
    parameters: [
      { name: 'username', type: 'string', description: 'GitHub 用户名', required: true },
    ],
  },
  {
    id: 'ai-sentiment',
    name: '文本情感分析',
    description: '分析文本的情感倾向（示例 API）',
    category: 'ai',
    categoryLabel: 'AI',
    icon: '🤖',
    config: {
      type: 'http',
      baseUrl: 'https://api.example.com/sentiment',
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      bodyTemplate: '{"text": "{{text}}"}',
      timeout: 30000,
    },
    parameters: [
      { name: 'text', type: 'string', description: '要分析的文本', required: true },
    ],
    requiresCredential: true,
    credentialHint: '需要配置相应的 AI 服务 API Key',
  },
  {
    id: 'utility-shorten-url',
    name: 'URL 短链接',
    description: '将长 URL 转换为短链接',
    category: 'utility',
    categoryLabel: '工具',
    icon: '🔗',
    config: {
      type: 'http',
      baseUrl: 'https://is.gd/create.php',
      method: 'GET',
      queryParams: {
        format: 'json',
        url: '{{url}}',
      },
      responseMapping: {
        dataPath: '',
        fields: {
          '短链接': 'shorturl',
        },
      },
      timeout: 10000,
    },
    parameters: [
      { name: 'url', type: 'string', description: '要缩短的 URL', required: true },
    ],
  },
]

// 模板分类
const TEMPLATE_CATEGORIES = [
  { id: 'all', label: '全部', icon: '📦' },
  { id: 'weather', label: '天气', icon: '🌤️' },
  { id: 'finance', label: '金融', icon: '💱' },
  { id: 'data', label: '数据', icon: '📊' },
  { id: 'ai', label: 'AI', icon: '🤖' },
  { id: 'utility', label: '工具', icon: '🔧' },
]

interface HttpToolConfig {
  type: 'http'
  baseUrl: string
  method: HttpMethod
  headers?: Record<string, string>
  queryParams?: Record<string, string>
  bodyTemplate?: string
  responseMapping?: {
    dataPath?: string
    fields?: Record<string, string>
  }
  timeout?: number
  credentialId?: string
}

interface ToolParameter {
  name: string
  type: 'string' | 'number' | 'boolean' | 'object'
  description: string
  required?: boolean
  default?: any
}

interface Tool {
  id: string
  name: string
  description: string
  config: HttpToolConfig
  enabled: boolean
  createdAt: number
  updatedAt: number
  parameters?: ToolParameter[]
}

interface Credential {
  id: string
  name: string
  type: string
}

interface ToolsSettingsProps {
  onToolsChange?: () => void
}

const HTTP_METHODS: HttpMethod[] = ['GET', 'POST', 'PUT', 'DELETE', 'PATCH']

export function ToolsSettings({ onToolsChange }: ToolsSettingsProps) {
  const [tools, setTools] = useState<Tool[]>([])
  const [credentials, setCredentials] = useState<Credential[]>([])
  const [loading, setLoading] = useState(true)
  const [editingTool, setEditingTool] = useState<Tool | null>(null)
  const [showEditor, setShowEditor] = useState(false)
  const [showTemplates, setShowTemplates] = useState(false)
  const [templateCategory, setTemplateCategory] = useState<string>('all')
  const [testResult, setTestResult] = useState<{ success: boolean; data?: any; error?: string } | null>(null)
  const [testing, setTesting] = useState(false)

  // 新工具的初始状态
  const getEmptyTool = (): Omit<Tool, 'id' | 'createdAt' | 'updatedAt'> => ({
    name: '',
    description: '',
    config: {
      type: 'http',
      baseUrl: '',
      method: 'GET',
      headers: {},
      timeout: 30000,
    },
    enabled: true,
    parameters: [],
  })

  const [formData, setFormData] = useState<Omit<Tool, 'id' | 'createdAt' | 'updatedAt'>>(getEmptyTool())

  // 加载工具列表和凭据
  useEffect(() => {
    loadData()
  }, [])

  const loadData = async () => {
    setLoading(true)
    try {
      const [toolsList, credentialsList] = await Promise.all([
        window.taskstack.tools.list(),
        window.taskstack.credentials.list(),
      ])
      setTools(toolsList || [])
      setCredentials(credentialsList || [])
    } catch (error) {
      console.error('加载工具列表失败:', error)
    }
    setLoading(false)
  }

  const handleCreate = () => {
    setEditingTool(null)
    setFormData(getEmptyTool())
    setShowEditor(true)
    setShowTemplates(false)
    setTestResult(null)
  }

  // 使用模板创建工具
  const handleUseTemplate = (template: ToolTemplate) => {
    setEditingTool(null)
    setFormData({
      name: template.name,
      description: template.description,
      config: {
        type: 'http',
        baseUrl: template.config.baseUrl,
        method: template.config.method,
        headers: template.config.headers || {},
        queryParams: template.config.queryParams,
        bodyTemplate: template.config.bodyTemplate,
        responseMapping: template.config.responseMapping,
        timeout: template.config.timeout || 30000,
      },
      enabled: true,
      parameters: template.parameters || [],
    })
    setShowTemplates(false)
    setShowEditor(true)
    setTestResult(null)
  }

  // 过滤后的模板列表
  const filteredTemplates = templateCategory === 'all'
    ? TOOL_TEMPLATES
    : TOOL_TEMPLATES.filter(t => t.category === templateCategory)

  const handleEdit = (tool: Tool) => {
    setEditingTool(tool)
    setFormData({
      name: tool.name,
      description: tool.description,
      config: { ...tool.config },
      enabled: tool.enabled,
      parameters: tool.parameters || [],
    })
    setShowEditor(true)
    setTestResult(null)
  }

  const handleSave = async () => {
    if (!formData.name.trim()) {
      alert('请输入工具名称')
      return
    }
    if (!formData.config.baseUrl.trim()) {
      alert('请输入请求 URL')
      return
    }

    try {
      if (editingTool) {
        await window.taskstack.tools.update(editingTool.id, formData)
      } else {
        await window.taskstack.tools.create(formData)
      }
      await loadData()
      setShowEditor(false)
      onToolsChange?.()
    } catch (error: any) {
      alert('保存失败: ' + (error.message || '未知错误'))
    }
  }

  const handleDelete = async (id: string) => {
    if (!confirm('确定要删除这个工具吗？')) return
    try {
      await window.taskstack.tools.delete(id)
      await loadData()
      onToolsChange?.()
    } catch (error) {
      console.error('删除工具失败:', error)
    }
  }

  const handleToggle = async (id: string, enabled: boolean) => {
    try {
      await window.taskstack.tools.toggle(id, enabled)
      await loadData()
      onToolsChange?.()
    } catch (error) {
      console.error('切换工具状态失败:', error)
    }
  }

  const handleTest = async () => {
    setTesting(true)
    setTestResult(null)
    try {
      // 临时创建工具进行测试
      const tempTool = await window.taskstack.tools.create({
        ...formData,
        name: `_test_${Date.now()}`,
      })

      if (tempTool.success && tempTool.tool) {
        const result = await window.taskstack.tools.execute(tempTool.tool.id, {})
        setTestResult(result)
        // 删除临时工具
        await window.taskstack.tools.delete(tempTool.tool.id)
      } else {
        setTestResult({ success: false, error: '创建测试工具失败' })
      }
    } catch (error: any) {
      setTestResult({ success: false, error: error.message || '测试失败' })
    }
    setTesting(false)
  }

  const addParameter = () => {
    setFormData({
      ...formData,
      parameters: [
        ...(formData.parameters || []),
        { name: '', type: 'string', description: '', required: false },
      ],
    })
  }

  const updateParameter = (index: number, field: keyof ToolParameter, value: any) => {
    const params = [...(formData.parameters || [])]
    params[index] = { ...params[index], [field]: value }
    setFormData({ ...formData, parameters: params })
  }

  const removeParameter = (index: number) => {
    const params = [...(formData.parameters || [])]
    params.splice(index, 1)
    setFormData({ ...formData, parameters: params })
  }

  const addHeader = () => {
    const headers = { ...(formData.config.headers || {}), '': '' }
    setFormData({
      ...formData,
      config: { ...formData.config, headers },
    })
  }

  const updateHeader = (oldKey: string, newKey: string, value: string) => {
    const headers = { ...(formData.config.headers || {}) }
    if (oldKey !== newKey) {
      delete headers[oldKey]
    }
    headers[newKey] = value
    setFormData({
      ...formData,
      config: { ...formData.config, headers },
    })
  }

  const removeHeader = (key: string) => {
    const headers = { ...(formData.config.headers || {}) }
    delete headers[key]
    setFormData({
      ...formData,
      config: { ...formData.config, headers },
    })
  }

  if (loading) {
    return (
      <div className="flex items-center justify-center py-8">
        <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-primary-600" />
      </div>
    )
  }

  // 模板浏览器界面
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
          <h3 className="text-sm font-medium text-ink-700">工具模板库</h3>
          <div className="w-12" />
        </div>

        {/* 分类筛选 */}
        <div className="flex gap-2 overflow-x-auto pb-2">
          {TEMPLATE_CATEGORIES.map(cat => (
            <button
              key={cat.id}
              onClick={() => setTemplateCategory(cat.id)}
              className={`px-3 py-1.5 rounded-full text-sm whitespace-nowrap transition-colors ${
                templateCategory === cat.id
                  ? 'bg-primary-600 text-white'
                  : 'bg-paper-300 text-ink-600 hover:bg-paper-400'
              }`}
            >
              {cat.icon} {cat.label}
            </button>
          ))}
        </div>

        {/* 模板列表 */}
        <div className="space-y-3">
          {filteredTemplates.map(template => (
            <div
              key={template.id}
              className="p-4 bg-paper-300 rounded-lg hover:bg-paper-400 transition-colors"
            >
              <div className="flex items-start justify-between">
                <div className="flex-1 min-w-0">
                  <div className="flex items-center gap-2">
                    <span className="text-lg">{template.icon}</span>
                    <span className="text-sm font-medium text-ink-800">{template.name}</span>
                    <span className="px-1.5 py-0.5 text-xs bg-paper-200 text-ink-500 rounded">
                      {template.categoryLabel}
                    </span>
                  </div>
                  <p className="text-xs text-ink-500 mt-1">{template.description}</p>
                  <div className="flex items-center gap-2 mt-2 text-xs text-ink-400">
                    <span className="font-mono">{template.config.method}</span>
                    <span className="truncate max-w-[250px] font-mono">{template.config.baseUrl}</span>
                  </div>
                  {template.requiresCredential && (
                    <p className="text-xs text-amber-600 mt-2 flex items-center gap-1">
                      <svg className="w-3 h-3" fill="currentColor" viewBox="0 0 20 20">
                        <path fillRule="evenodd" d="M5 9V7a5 5 0 0110 0v2a2 2 0 012 2v5a2 2 0 01-2 2H5a2 2 0 01-2-2v-5a2 2 0 012-2zm8-2v2H7V7a3 3 0 016 0z" clipRule="evenodd" />
                      </svg>
                      {template.credentialHint}
                    </p>
                  )}
                </div>
                <button
                  onClick={() => handleUseTemplate(template)}
                  className="ml-4 px-3 py-1.5 bg-primary-600 hover:bg-primary-500 rounded-lg text-sm font-medium text-white transition-colors"
                >
                  使用
                </button>
              </div>
              {template.parameters && template.parameters.length > 0 && (
                <div className="mt-3 pt-3 border-t border-paper-400">
                  <p className="text-xs text-ink-500 mb-1">参数:</p>
                  <div className="flex flex-wrap gap-1">
                    {template.parameters.map((param, idx) => (
                      <span
                        key={idx}
                        className={`px-2 py-0.5 text-xs rounded ${
                          param.required
                            ? 'bg-primary-100 text-primary-700'
                            : 'bg-paper-200 text-ink-500'
                        }`}
                      >
                        {param.name}{param.required ? '*' : ''}
                      </span>
                    ))}
                  </div>
                </div>
              )}
            </div>
          ))}
        </div>

        {/* 提示 */}
        <div className="p-3 bg-blue-50 rounded-lg">
          <p className="text-xs text-blue-700">
            选择模板后可以根据需要修改配置。部分模板需要 API Key，请在凭据管理中添加。
          </p>
        </div>
      </div>
    )
  }

  // 工具编辑器界面
  if (showEditor) {
    return (
      <div className="space-y-4">
        {/* 编辑器头部 */}
        <div className="flex items-center justify-between">
          <button
            onClick={() => setShowEditor(false)}
            className="flex items-center gap-1 text-sm text-ink-500 hover:text-ink-700"
          >
            <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 19l-7-7 7-7" />
            </svg>
            返回
          </button>
          <h3 className="text-sm font-medium text-ink-700">
            {editingTool ? '编辑工具' : '新建工具'}
          </h3>
          <div className="w-12" />
        </div>

        {/* 基础信息 */}
        <div className="p-4 bg-paper-300 rounded-lg space-y-3">
          <h4 className="text-xs font-medium text-ink-600 uppercase">基础信息</h4>

          <div>
            <label className="block text-xs text-ink-500 mb-1">工具名称 *</label>
            <input
              type="text"
              value={formData.name}
              onChange={e => setFormData({ ...formData, name: e.target.value })}
              placeholder="如: 天气查询"
              className="w-full bg-paper-100 border border-paper-500 rounded-lg px-3 py-2 text-sm text-ink-800 focus:outline-none focus:border-primary-500"
            />
          </div>

          <div>
            <label className="block text-xs text-ink-500 mb-1">描述</label>
            <textarea
              value={formData.description}
              onChange={e => setFormData({ ...formData, description: e.target.value })}
              placeholder="描述工具的用途，帮助 AI 理解何时使用"
              rows={2}
              className="w-full bg-paper-100 border border-paper-500 rounded-lg px-3 py-2 text-sm text-ink-800 focus:outline-none focus:border-primary-500 resize-none"
            />
          </div>
        </div>

        {/* HTTP 配置 */}
        <div className="p-4 bg-paper-300 rounded-lg space-y-3">
          <h4 className="text-xs font-medium text-ink-600 uppercase">HTTP 请求配置</h4>

          <div className="flex gap-2">
            <div className="w-28">
              <label className="block text-xs text-ink-500 mb-1">方法</label>
              <select
                value={formData.config.method}
                onChange={e => setFormData({
                  ...formData,
                  config: { ...formData.config, method: e.target.value as HttpMethod },
                })}
                className="w-full bg-paper-100 border border-paper-500 rounded-lg px-3 py-2 text-sm text-ink-800 focus:outline-none focus:border-primary-500"
              >
                {HTTP_METHODS.map(m => (
                  <option key={m} value={m}>{m}</option>
                ))}
              </select>
            </div>
            <div className="flex-1">
              <label className="block text-xs text-ink-500 mb-1">请求 URL *</label>
              <input
                type="text"
                value={formData.config.baseUrl}
                onChange={e => setFormData({
                  ...formData,
                  config: { ...formData.config, baseUrl: e.target.value },
                })}
                placeholder="https://api.example.com/data/{{city}}"
                className="w-full bg-paper-100 border border-paper-500 rounded-lg px-3 py-2 text-sm text-ink-800 focus:outline-none focus:border-primary-500 font-mono"
              />
            </div>
          </div>

          {/* 请求头 */}
          <div>
            <div className="flex items-center justify-between mb-1">
              <label className="text-xs text-ink-500">请求头</label>
              <button
                onClick={addHeader}
                className="text-xs text-primary-600 hover:text-primary-700"
              >
                + 添加
              </button>
            </div>
            <div className="space-y-2">
              {Object.entries(formData.config.headers || {}).map(([key, value], index) => (
                <div key={index} className="flex gap-2 items-center">
                  <input
                    type="text"
                    value={key}
                    onChange={e => updateHeader(key, e.target.value, value)}
                    placeholder="Header 名称"
                    className="flex-1 bg-paper-100 border border-paper-500 rounded-lg px-3 py-1.5 text-sm text-ink-800 focus:outline-none focus:border-primary-500 font-mono"
                  />
                  <input
                    type="text"
                    value={value}
                    onChange={e => updateHeader(key, key, e.target.value)}
                    placeholder="值"
                    className="flex-1 bg-paper-100 border border-paper-500 rounded-lg px-3 py-1.5 text-sm text-ink-800 focus:outline-none focus:border-primary-500 font-mono"
                  />
                  <button
                    onClick={() => removeHeader(key)}
                    className="p-1 text-red-500 hover:bg-red-50 rounded"
                  >
                    <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
                    </svg>
                  </button>
                </div>
              ))}
            </div>
          </div>

          {/* 凭据选择 */}
          {credentials.length > 0 && (
            <div>
              <label className="block text-xs text-ink-500 mb-1">关联凭据</label>
              <select
                value={formData.config.credentialId || ''}
                onChange={e => setFormData({
                  ...formData,
                  config: { ...formData.config, credentialId: e.target.value || undefined },
                })}
                className="w-full bg-paper-100 border border-paper-500 rounded-lg px-3 py-2 text-sm text-ink-800 focus:outline-none focus:border-primary-500"
              >
                <option value="">无</option>
                {credentials.map(c => (
                  <option key={c.id} value={c.id}>{c.name} ({c.type})</option>
                ))}
              </select>
              <p className="text-xs text-ink-400 mt-1">选择后将自动添加 Authorization 头</p>
            </div>
          )}

          {/* 请求体模板 (非 GET 请求) */}
          {formData.config.method !== 'GET' && (
            <div>
              <label className="block text-xs text-ink-500 mb-1">请求体模板 (JSON)</label>
              <textarea
                value={formData.config.bodyTemplate || ''}
                onChange={e => setFormData({
                  ...formData,
                  config: { ...formData.config, bodyTemplate: e.target.value },
                })}
                placeholder={'{\n  "query": "{{keyword}}"\n}'}
                rows={4}
                className="w-full bg-paper-100 border border-paper-500 rounded-lg px-3 py-2 text-sm text-ink-800 focus:outline-none focus:border-primary-500 font-mono resize-none"
              />
            </div>
          )}

          {/* 响应映射 */}
          <div>
            <label className="block text-xs text-ink-500 mb-1">响应数据路径</label>
            <input
              type="text"
              value={formData.config.responseMapping?.dataPath || ''}
              onChange={e => setFormData({
                ...formData,
                config: {
                  ...formData.config,
                  responseMapping: {
                    ...formData.config.responseMapping,
                    dataPath: e.target.value,
                  },
                },
              })}
              placeholder="如: data.items (留空则使用完整响应)"
              className="w-full bg-paper-100 border border-paper-500 rounded-lg px-3 py-2 text-sm text-ink-800 focus:outline-none focus:border-primary-500 font-mono"
            />
          </div>

          {/* 超时设置 */}
          <div>
            <label className="block text-xs text-ink-500 mb-1">超时时间 (毫秒)</label>
            <input
              type="number"
              value={formData.config.timeout || 30000}
              onChange={e => setFormData({
                ...formData,
                config: { ...formData.config, timeout: parseInt(e.target.value) || 30000 },
              })}
              className="w-full bg-paper-100 border border-paper-500 rounded-lg px-3 py-2 text-sm text-ink-800 focus:outline-none focus:border-primary-500"
            />
          </div>
        </div>

        {/* 参数定义 */}
        <div className="p-4 bg-paper-300 rounded-lg space-y-3">
          <div className="flex items-center justify-between">
            <h4 className="text-xs font-medium text-ink-600 uppercase">参数定义</h4>
            <button
              onClick={addParameter}
              className="text-xs text-primary-600 hover:text-primary-700"
            >
              + 添加参数
            </button>
          </div>
          <p className="text-xs text-ink-400">
            定义工具可接收的参数，使用 {'{{参数名}}'} 在 URL 或请求体中引用
          </p>

          {(formData.parameters || []).map((param, index) => (
            <div key={index} className="p-3 bg-paper-100 rounded-lg space-y-2">
              <div className="flex gap-2">
                <input
                  type="text"
                  value={param.name}
                  onChange={e => updateParameter(index, 'name', e.target.value)}
                  placeholder="参数名"
                  className="flex-1 bg-paper-200 border border-paper-500 rounded px-2 py-1 text-sm font-mono"
                />
                <select
                  value={param.type}
                  onChange={e => updateParameter(index, 'type', e.target.value)}
                  className="w-24 bg-paper-200 border border-paper-500 rounded px-2 py-1 text-sm"
                >
                  <option value="string">string</option>
                  <option value="number">number</option>
                  <option value="boolean">boolean</option>
                </select>
                <label className="flex items-center gap-1 text-xs text-ink-500">
                  <input
                    type="checkbox"
                    checked={param.required || false}
                    onChange={e => updateParameter(index, 'required', e.target.checked)}
                    className="rounded"
                  />
                  必填
                </label>
                <button
                  onClick={() => removeParameter(index)}
                  className="p-1 text-red-500 hover:bg-red-50 rounded"
                >
                  <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
                  </svg>
                </button>
              </div>
              <input
                type="text"
                value={param.description}
                onChange={e => updateParameter(index, 'description', e.target.value)}
                placeholder="参数描述"
                className="w-full bg-paper-200 border border-paper-500 rounded px-2 py-1 text-sm"
              />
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
                {testResult.success ? '测试成功' : '测试失败'}
              </span>
            </div>
            {testResult.error && (
              <p className="text-sm text-red-600">{testResult.error}</p>
            )}
            {testResult.success && testResult.data && (
              <pre className="text-xs text-green-800 bg-green-100 p-2 rounded mt-2 overflow-auto max-h-32">
                {JSON.stringify(testResult.data, null, 2)}
              </pre>
            )}
          </div>
        )}

        {/* 操作按钮 */}
        <div className="flex justify-between pt-2">
          <button
            onClick={handleTest}
            disabled={testing || !formData.config.baseUrl}
            className="px-4 py-2 bg-paper-400 hover:bg-paper-500 rounded-lg text-sm text-ink-700 transition-colors disabled:opacity-50"
          >
            {testing ? '测试中...' : '测试请求'}
          </button>
          <div className="flex gap-2">
            <button
              onClick={() => setShowEditor(false)}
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

  // 工具列表界面
  return (
    <div className="space-y-4">
      {/* 头部 */}
      <div className="flex items-center justify-between">
        <div>
          <h3 className="text-sm font-medium text-ink-700">外部工具</h3>
          <p className="text-xs text-ink-400 mt-0.5">
            配置 HTTP 接口，在对话中获取外部数据
          </p>
        </div>
        <div className="flex items-center gap-2">
          <button
            onClick={() => setShowTemplates(true)}
            className="px-3 py-1.5 bg-paper-400 hover:bg-paper-500 rounded-lg text-sm text-ink-700 transition-colors flex items-center gap-1"
          >
            <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 5a1 1 0 011-1h14a1 1 0 011 1v2a1 1 0 01-1 1H5a1 1 0 01-1-1V5zM4 13a1 1 0 011-1h6a1 1 0 011 1v6a1 1 0 01-1 1H5a1 1 0 01-1-1v-6zM16 13a1 1 0 011-1h2a1 1 0 011 1v6a1 1 0 01-1 1h-2a1 1 0 01-1-1v-6z" />
            </svg>
            模板库
          </button>
          <button
            onClick={handleCreate}
            className="px-3 py-1.5 bg-primary-600 hover:bg-primary-500 rounded-lg text-sm font-medium text-white transition-colors"
          >
            + 新建
          </button>
        </div>
      </div>

      {/* 工具列表 */}
      {tools.length === 0 ? (
        <div className="p-8 text-center bg-paper-200 rounded-lg">
          <svg className="w-12 h-12 mx-auto mb-3 text-ink-300" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M11 4a2 2 0 114 0v1a1 1 0 001 1h3a1 1 0 011 1v3a1 1 0 01-1 1h-1a2 2 0 100 4h1a1 1 0 011 1v3a1 1 0 01-1 1h-3a1 1 0 01-1-1v-1a2 2 0 10-4 0v1a1 1 0 01-1 1H7a1 1 0 01-1-1v-3a1 1 0 00-1-1H4a2 2 0 110-4h1a1 1 0 001-1V7a1 1 0 011-1h3a1 1 0 001-1V4z" />
          </svg>
          <p className="text-sm text-ink-600">暂无工具</p>
          <p className="text-xs text-ink-400 mt-1 mb-4">配置外部工具以扩展 AI 对话能力</p>
          <div className="flex justify-center gap-2">
            <button
              onClick={() => setShowTemplates(true)}
              className="px-3 py-1.5 bg-paper-400 hover:bg-paper-500 rounded-lg text-sm text-ink-700 transition-colors"
            >
              浏览模板库
            </button>
            <button
              onClick={handleCreate}
              className="px-3 py-1.5 bg-primary-600 hover:bg-primary-500 rounded-lg text-sm font-medium text-white transition-colors"
            >
              自定义新建
            </button>
          </div>
        </div>
      ) : (
        <div className="space-y-2">
          {tools.map(tool => (
            <div
              key={tool.id}
              className="p-4 bg-paper-300 rounded-lg flex items-center justify-between"
            >
              <div className="flex-1 min-w-0">
                <div className="flex items-center gap-2">
                  <span className="text-sm font-medium text-ink-800">{tool.name}</span>
                  <span className={`px-1.5 py-0.5 text-xs rounded ${
                    tool.enabled
                      ? 'bg-green-100 text-green-700'
                      : 'bg-paper-400 text-ink-500'
                  }`}>
                    {tool.enabled ? '启用' : '禁用'}
                  </span>
                </div>
                <p className="text-xs text-ink-500 mt-0.5 truncate">
                  {tool.config.method} {tool.config.baseUrl}
                </p>
                {tool.description && (
                  <p className="text-xs text-ink-400 mt-0.5 truncate">{tool.description}</p>
                )}
              </div>
              <div className="flex items-center gap-1 ml-4">
                <button
                  onClick={() => handleToggle(tool.id, !tool.enabled)}
                  className={`p-1.5 rounded-lg transition-colors ${
                    tool.enabled
                      ? 'text-green-600 hover:bg-green-50'
                      : 'text-ink-400 hover:bg-paper-400'
                  }`}
                  title={tool.enabled ? '禁用' : '启用'}
                >
                  <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d={
                      tool.enabled
                        ? "M5 13l4 4L19 7"
                        : "M6 18L18 6M6 6l12 12"
                    } />
                  </svg>
                </button>
                <button
                  onClick={() => handleEdit(tool)}
                  className="p-1.5 text-ink-500 hover:bg-paper-400 rounded-lg transition-colors"
                  title="编辑"
                >
                  <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M11 5H6a2 2 0 00-2 2v11a2 2 0 002 2h11a2 2 0 002-2v-5m-1.414-9.414a2 2 0 112.828 2.828L11.828 15H9v-2.828l8.586-8.586z" />
                  </svg>
                </button>
                <button
                  onClick={() => handleDelete(tool.id)}
                  className="p-1.5 text-red-500 hover:bg-red-50 rounded-lg transition-colors"
                  title="删除"
                >
                  <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16" />
                  </svg>
                </button>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* 使用说明 */}
      <div className="p-4 bg-paper-200 rounded-lg">
        <h4 className="text-xs font-medium text-ink-600 mb-2">使用说明</h4>
        <ul className="text-xs text-ink-500 space-y-1">
          <li>1. 工具启用后，AI 可在对话中自动调用获取数据</li>
          <li>2. 使用 {'{{参数名}}'} 语法在 URL 或请求体中插入动态参数</li>
          <li>3. 返回的数据会自动添加到当前表格（如果匹配列名）</li>
        </ul>
      </div>
    </div>
  )
}
