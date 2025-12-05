import { useState, useEffect } from 'react'

/**
 * 集成平台类型
 */
type PlatformType = 'notion' | 'feishu' | 'dingtalk' | 'wechat_work' | 'slack' | 'github' | 'google' | 'microsoft'

/**
 * 集成配置接口
 */
interface Integration {
  id: string
  name: string
  description: string
  platform: PlatformType
  config: IntegrationConfig
  enabled: boolean
  status: 'connected' | 'disconnected' | 'expired' | 'error'
  connectedAt?: string
  lastSyncAt?: string
}

/**
 * 集成配置
 */
interface IntegrationConfig {
  // 通用配置
  accessToken?: string
  refreshToken?: string
  apiKey?: string
  webhookUrl?: string
  // Notion 特定
  notionWorkspace?: string
  notionDatabaseId?: string
  // 飞书/钉钉特定
  appId?: string
  appSecret?: string
  corpId?: string
  // GitHub 特定
  githubOrg?: string
  githubRepo?: string
  // Google/Microsoft 特定
  clientId?: string
  clientSecret?: string
  tenantId?: string
}

/**
 * 平台信息
 */
interface PlatformInfo {
  type: PlatformType
  name: string
  icon: string
  color: string
  description: string
  authType: 'oauth' | 'api_key' | 'app_credentials'
  configFields: ConfigField[]
}

interface ConfigField {
  key: keyof IntegrationConfig
  label: string
  type: 'text' | 'password' | 'textarea'
  placeholder: string
  required: boolean
}

/**
 * 平台配置
 */
const PLATFORMS: PlatformInfo[] = [
  {
    type: 'notion',
    name: 'Notion',
    icon: '📝',
    color: 'from-gray-700 to-gray-900',
    description: '连接 Notion 工作区，同步文档和数据库',
    authType: 'oauth',
    configFields: [
      { key: 'accessToken', label: 'Access Token', type: 'password', placeholder: 'secret_xxx...', required: true },
      { key: 'notionWorkspace', label: '工作区名称', type: 'text', placeholder: '我的工作区', required: false },
      { key: 'notionDatabaseId', label: '数据库 ID', type: 'text', placeholder: 'xxx-xxx-xxx', required: false },
    ],
  },
  {
    type: 'feishu',
    name: '飞书',
    icon: '🐦',
    color: 'from-blue-500 to-blue-700',
    description: '连接飞书，发送消息、管理文档和日历',
    authType: 'app_credentials',
    configFields: [
      { key: 'appId', label: 'App ID', type: 'text', placeholder: 'cli_xxx...', required: true },
      { key: 'appSecret', label: 'App Secret', type: 'password', placeholder: 'xxx...', required: true },
    ],
  },
  {
    type: 'dingtalk',
    name: '钉钉',
    icon: '💬',
    color: 'from-blue-400 to-cyan-500',
    description: '连接钉钉，发送工作通知和消息',
    authType: 'app_credentials',
    configFields: [
      { key: 'appId', label: 'AppKey', type: 'text', placeholder: 'dingxxx...', required: true },
      { key: 'appSecret', label: 'AppSecret', type: 'password', placeholder: 'xxx...', required: true },
      { key: 'corpId', label: '企业 ID', type: 'text', placeholder: 'dingxxx...', required: false },
    ],
  },
  {
    type: 'wechat_work',
    name: '企业微信',
    icon: '💚',
    color: 'from-green-500 to-green-700',
    description: '连接企业微信，发送消息和管理应用',
    authType: 'app_credentials',
    configFields: [
      { key: 'corpId', label: '企业 ID', type: 'text', placeholder: 'ww...', required: true },
      { key: 'appId', label: '应用 AgentId', type: 'text', placeholder: '1000xxx', required: true },
      { key: 'appSecret', label: '应用 Secret', type: 'password', placeholder: 'xxx...', required: true },
    ],
  },
  {
    type: 'slack',
    name: 'Slack',
    icon: '💜',
    color: 'from-purple-500 to-purple-700',
    description: '连接 Slack 工作区，发送消息和管理频道',
    authType: 'oauth',
    configFields: [
      { key: 'accessToken', label: 'Bot Token', type: 'password', placeholder: 'xoxb-xxx...', required: true },
      { key: 'webhookUrl', label: 'Webhook URL', type: 'text', placeholder: 'https://hooks.slack.com/...', required: false },
    ],
  },
  {
    type: 'github',
    name: 'GitHub',
    icon: '🐙',
    color: 'from-gray-600 to-gray-800',
    description: '连接 GitHub，管理仓库、Issues 和 PR',
    authType: 'api_key',
    configFields: [
      { key: 'accessToken', label: 'Personal Access Token', type: 'password', placeholder: 'ghp_xxx...', required: true },
      { key: 'githubOrg', label: '组织/用户名', type: 'text', placeholder: 'my-org', required: false },
      { key: 'githubRepo', label: '仓库名', type: 'text', placeholder: 'my-repo', required: false },
    ],
  },
  {
    type: 'google',
    name: 'Google Workspace',
    icon: '🔵',
    color: 'from-blue-500 to-red-500',
    description: '连接 Google 服务，包括 Drive、Calendar、Gmail',
    authType: 'oauth',
    configFields: [
      { key: 'clientId', label: 'Client ID', type: 'text', placeholder: 'xxx.apps.googleusercontent.com', required: true },
      { key: 'clientSecret', label: 'Client Secret', type: 'password', placeholder: 'GOCSPX-xxx...', required: true },
      { key: 'accessToken', label: 'Access Token', type: 'password', placeholder: 'ya29.xxx...', required: false },
    ],
  },
  {
    type: 'microsoft',
    name: 'Microsoft 365',
    icon: '🟦',
    color: 'from-blue-600 to-blue-800',
    description: '连接 Microsoft 服务，包括 Teams、OneDrive、Outlook',
    authType: 'oauth',
    configFields: [
      { key: 'clientId', label: 'Application ID', type: 'text', placeholder: 'xxx-xxx-xxx', required: true },
      { key: 'clientSecret', label: 'Client Secret', type: 'password', placeholder: 'xxx...', required: true },
      { key: 'tenantId', label: 'Tenant ID', type: 'text', placeholder: 'xxx-xxx-xxx', required: false },
    ],
  },
]

/**
 * 第三方集成设置组件
 */
export function IntegrationsSettings() {
  const [integrations, setIntegrations] = useState<Integration[]>([])
  const [showEditor, setShowEditor] = useState(false)
  const [editingIntegration, setEditingIntegration] = useState<Integration | null>(null)
  const [selectedPlatform, setSelectedPlatform] = useState<PlatformType | null>(null)
  const [formData, setFormData] = useState<Partial<Integration>>({})

  // 从主进程加载集成配置
  useEffect(() => {
    const loadIntegrations = async () => {
      try {
        const saved = await window.taskstack.integrations.list()
        if (saved && Array.isArray(saved)) {
          setIntegrations(saved)
        }
      } catch (e) {
        console.error('Failed to load integrations:', e)
      }
    }
    loadIntegrations()
  }, [])

  // 保存到主进程
  const saveIntegrations = async (newIntegrations: Integration[]) => {
    setIntegrations(newIntegrations)
    try {
      await window.taskstack.integrations.save(newIntegrations)
    } catch (e) {
      console.error('Failed to save integrations:', e)
    }
  }

  // 获取平台信息
  const getPlatformInfo = (type: PlatformType): PlatformInfo => {
    return PLATFORMS.find(p => p.type === type) || PLATFORMS[0]
  }

  // 打开添加集成面板
  const handleAddIntegration = (platformType: PlatformType) => {
    const platform = getPlatformInfo(platformType)
    setSelectedPlatform(platformType)
    setEditingIntegration(null)
    setFormData({
      name: platform.name,
      description: '',
      platform: platformType,
      config: {},
      enabled: true,
      status: 'disconnected',
    })
    setShowEditor(true)
  }

  // 编辑集成
  const handleEditIntegration = (integration: Integration) => {
    setSelectedPlatform(integration.platform)
    setEditingIntegration(integration)
    setFormData({ ...integration })
    setShowEditor(true)
  }

  // 保存集成
  const handleSaveIntegration = () => {
    if (!formData.name || !selectedPlatform) return

    const integration: Integration = {
      id: editingIntegration?.id || `integration_${Date.now()}`,
      name: formData.name,
      description: formData.description || '',
      platform: selectedPlatform,
      config: formData.config || {},
      enabled: formData.enabled ?? true,
      status: 'disconnected',
      connectedAt: editingIntegration?.connectedAt,
      lastSyncAt: editingIntegration?.lastSyncAt,
    }

    let newIntegrations: Integration[]
    if (editingIntegration) {
      newIntegrations = integrations.map(i =>
        i.id === editingIntegration.id ? integration : i
      )
    } else {
      newIntegrations = [...integrations, integration]
    }

    saveIntegrations(newIntegrations)
    setShowEditor(false)
    setFormData({})
    setSelectedPlatform(null)
    setEditingIntegration(null)
  }

  // 删除集成
  const handleDeleteIntegration = (id: string) => {
    saveIntegrations(integrations.filter(i => i.id !== id))
  }

  // 切换启用状态
  const handleToggleIntegration = (id: string) => {
    saveIntegrations(
      integrations.map(i =>
        i.id === id ? { ...i, enabled: !i.enabled } : i
      )
    )
  }

  // 测试连接
  const handleTestConnection = async (id: string) => {
    try {
      const result = await window.taskstack.integrations.testConnection(id)
      if (result.success) {
        saveIntegrations(
          integrations.map(i =>
            i.id === id ? { ...i, status: 'connected', connectedAt: new Date().toISOString() } : i
          )
        )
      } else {
        saveIntegrations(
          integrations.map(i =>
            i.id === id ? { ...i, status: 'error' } : i
          )
        )
        console.error('连接测试失败:', result.error)
      }
    } catch (e) {
      console.error('连接测试失败:', e)
      saveIntegrations(
        integrations.map(i =>
          i.id === id ? { ...i, status: 'error' } : i
        )
      )
    }
  }

  // 获取状态样式
  const getStatusStyle = (status: Integration['status']) => {
    switch (status) {
      case 'connected':
        return 'bg-green-100 text-green-700'
      case 'disconnected':
        return 'bg-gray-100 text-gray-600'
      case 'expired':
        return 'bg-amber-100 text-amber-700'
      case 'error':
        return 'bg-red-100 text-red-700'
      default:
        return 'bg-gray-100 text-gray-600'
    }
  }

  const getStatusText = (status: Integration['status']) => {
    switch (status) {
      case 'connected':
        return '已连接'
      case 'disconnected':
        return '未连接'
      case 'expired':
        return '已过期'
      case 'error':
        return '连接错误'
      default:
        return '未知'
    }
  }

  // 平台编辑器视图
  if (showEditor && selectedPlatform) {
    const platform = getPlatformInfo(selectedPlatform)

    return (
      <div className="space-y-6">
        {/* 头部 */}
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-3">
            <button
              onClick={() => {
                setShowEditor(false)
                setSelectedPlatform(null)
                setFormData({})
              }}
              className="p-1.5 rounded-lg hover:bg-paper-300 text-ink-500 hover:text-ink-700 transition-colors"
            >
              <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 19l-7-7 7-7" />
              </svg>
            </button>
            <div className={`w-10 h-10 rounded-xl bg-gradient-to-br ${platform.color} flex items-center justify-center`}>
              <span className="text-xl">{platform.icon}</span>
            </div>
            <div>
              <h3 className="font-semibold text-ink-800">
                {editingIntegration ? '编辑' : '添加'} {platform.name} 集成
              </h3>
              <p className="text-xs text-ink-500">{platform.description}</p>
            </div>
          </div>
        </div>

        {/* 表单 */}
        <div className="space-y-4">
          {/* 基本信息 */}
          <div className="bg-paper-200 rounded-xl p-4 space-y-4">
            <h4 className="text-sm font-medium text-ink-700">基本信息</h4>

            <div>
              <label className="block text-xs text-ink-500 mb-1">集成名称 *</label>
              <input
                type="text"
                value={formData.name || ''}
                onChange={e => setFormData({ ...formData, name: e.target.value })}
                className="w-full px-3 py-2 text-sm bg-paper-100 border border-paper-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-primary-500"
                placeholder="输入集成名称"
              />
            </div>

            <div>
              <label className="block text-xs text-ink-500 mb-1">描述</label>
              <textarea
                value={formData.description || ''}
                onChange={e => setFormData({ ...formData, description: e.target.value })}
                className="w-full px-3 py-2 text-sm bg-paper-100 border border-paper-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-primary-500 resize-none"
                rows={2}
                placeholder="描述此集成的用途"
              />
            </div>
          </div>

          {/* 认证配置 */}
          <div className="bg-paper-200 rounded-xl p-4 space-y-4">
            <h4 className="text-sm font-medium text-ink-700">认证配置</h4>

            {platform.configFields.map(field => (
              <div key={field.key}>
                <label className="block text-xs text-ink-500 mb-1">
                  {field.label} {field.required && '*'}
                </label>
                {field.type === 'textarea' ? (
                  <textarea
                    value={(formData.config as any)?.[field.key] || ''}
                    onChange={e =>
                      setFormData({
                        ...formData,
                        config: { ...formData.config, [field.key]: e.target.value },
                      })
                    }
                    className="w-full px-3 py-2 text-sm bg-paper-100 border border-paper-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-primary-500 resize-none font-mono"
                    rows={3}
                    placeholder={field.placeholder}
                  />
                ) : (
                  <input
                    type={field.type}
                    value={(formData.config as any)?.[field.key] || ''}
                    onChange={e =>
                      setFormData({
                        ...formData,
                        config: { ...formData.config, [field.key]: e.target.value },
                      })
                    }
                    className="w-full px-3 py-2 text-sm bg-paper-100 border border-paper-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-primary-500 font-mono"
                    placeholder={field.placeholder}
                  />
                )}
              </div>
            ))}
          </div>

          {/* 提示信息 */}
          <div className="bg-blue-50 rounded-xl p-4">
            <div className="flex items-start gap-3">
              <div className="w-8 h-8 rounded-lg bg-blue-100 flex items-center justify-center flex-shrink-0">
                <svg className="w-4 h-4 text-blue-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M13 16h-1v-4h-1m1-4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
                </svg>
              </div>
              <div>
                <h5 className="text-sm font-medium text-blue-800">如何获取凭证？</h5>
                <p className="text-xs text-blue-600 mt-1">
                  {platform.authType === 'oauth'
                    ? '请在平台的开发者设置中创建应用，获取 OAuth 凭证。'
                    : platform.authType === 'api_key'
                    ? '请在平台的账户设置中生成 API Key 或 Personal Access Token。'
                    : '请在平台的开发者控制台创建应用，获取 App ID 和 Secret。'}
                </p>
              </div>
            </div>
          </div>
        </div>

        {/* 操作按钮 */}
        <div className="flex items-center justify-end gap-3 pt-4 border-t border-paper-300">
          <button
            onClick={() => {
              setShowEditor(false)
              setSelectedPlatform(null)
              setFormData({})
            }}
            className="px-4 py-2 text-sm text-ink-600 hover:text-ink-800 hover:bg-paper-300 rounded-lg transition-colors"
          >
            取消
          </button>
          <button
            onClick={handleSaveIntegration}
            disabled={!formData.name}
            className="px-4 py-2 text-sm bg-primary-500 text-white rounded-lg hover:bg-primary-600 transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
          >
            {editingIntegration ? '保存更改' : '添加集成'}
          </button>
        </div>
      </div>
    )
  }

  return (
    <div className="space-y-6">
      {/* 已配置的集成 */}
      {integrations.length > 0 && (
        <div className="space-y-3">
          <h3 className="text-sm font-medium text-ink-700">已配置的集成</h3>
          <div className="space-y-2">
            {integrations.map(integration => {
              const platform = getPlatformInfo(integration.platform)
              return (
                <div
                  key={integration.id}
                  className="flex items-center justify-between p-4 bg-paper-200 rounded-xl hover:bg-paper-300 transition-colors"
                >
                  <div className="flex items-center gap-3">
                    <div className={`w-10 h-10 rounded-xl bg-gradient-to-br ${platform.color} flex items-center justify-center`}>
                      <span className="text-xl">{platform.icon}</span>
                    </div>
                    <div>
                      <div className="flex items-center gap-2">
                        <span className="font-medium text-ink-800">{integration.name}</span>
                        <span className={`px-2 py-0.5 text-xs rounded-full ${getStatusStyle(integration.status)}`}>
                          {getStatusText(integration.status)}
                        </span>
                      </div>
                      <p className="text-xs text-ink-500">{platform.name}</p>
                    </div>
                  </div>

                  <div className="flex items-center gap-2">
                    {integration.status !== 'connected' && (
                      <button
                        onClick={() => handleTestConnection(integration.id)}
                        className="p-2 rounded-lg hover:bg-paper-400 text-ink-500 hover:text-green-600 transition-colors"
                        title="测试连接"
                      >
                        <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M13 10V3L4 14h7v7l9-11h-7z" />
                        </svg>
                      </button>
                    )}
                    <button
                      onClick={() => handleToggleIntegration(integration.id)}
                      className={`p-2 rounded-lg transition-colors ${
                        integration.enabled
                          ? 'bg-green-100 text-green-600'
                          : 'bg-paper-300 text-ink-400'
                      }`}
                      title={integration.enabled ? '已启用' : '已禁用'}
                    >
                      <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                        {integration.enabled ? (
                          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 13l4 4L19 7" />
                        ) : (
                          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
                        )}
                      </svg>
                    </button>
                    <button
                      onClick={() => handleEditIntegration(integration)}
                      className="p-2 rounded-lg hover:bg-paper-400 text-ink-500 hover:text-primary-600 transition-colors"
                      title="编辑"
                    >
                      <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M11 5H6a2 2 0 00-2 2v11a2 2 0 002 2h11a2 2 0 002-2v-5m-1.414-9.414a2 2 0 112.828 2.828L11.828 15H9v-2.828l8.586-8.586z" />
                      </svg>
                    </button>
                    <button
                      onClick={() => handleDeleteIntegration(integration.id)}
                      className="p-2 rounded-lg hover:bg-red-100 text-ink-500 hover:text-red-600 transition-colors"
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
        </div>
      )}

      {/* 可用平台 */}
      <div className="space-y-3">
        <h3 className="text-sm font-medium text-ink-700">
          {integrations.length > 0 ? '添加更多集成' : '选择要连接的平台'}
        </h3>
        <div className="grid grid-cols-2 gap-3">
          {PLATFORMS.map(platform => {
            const isConnected = integrations.some(i => i.platform === platform.type && i.status === 'connected')
            return (
              <button
                key={platform.type}
                onClick={() => handleAddIntegration(platform.type)}
                className="group flex items-center gap-3 p-4 bg-paper-200 hover:bg-paper-300 rounded-xl text-left transition-all duration-200 hover:shadow-sm"
              >
                <div className={`w-12 h-12 rounded-xl bg-gradient-to-br ${platform.color} flex items-center justify-center shadow-sm group-hover:shadow transition-shadow`}>
                  <span className="text-2xl">{platform.icon}</span>
                </div>
                <div className="flex-1 min-w-0">
                  <div className="flex items-center gap-2">
                    <span className="font-medium text-ink-800">{platform.name}</span>
                    {isConnected && (
                      <span className="px-1.5 py-0.5 text-xs bg-green-100 text-green-600 rounded">
                        已连接
                      </span>
                    )}
                  </div>
                  <p className="text-xs text-ink-500 truncate">{platform.description}</p>
                </div>
                <svg className="w-5 h-5 text-ink-400 opacity-0 group-hover:opacity-100 transition-opacity" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 4v16m8-8H4" />
                </svg>
              </button>
            )
          })}
        </div>
      </div>

      {/* 使用说明 */}
      <div className="bg-gradient-to-r from-rose-50 to-pink-50 rounded-xl p-4">
        <div className="flex items-start gap-3">
          <div className="w-10 h-10 rounded-lg bg-rose-100 flex items-center justify-center flex-shrink-0">
            <span className="text-xl">🔗</span>
          </div>
          <div>
            <h4 className="text-sm font-medium text-ink-700">关于第三方集成</h4>
            <p className="text-xs text-ink-500 mt-1">
              连接第三方平台后，AI 可以直接读取和操作这些平台的数据。例如，你可以让 AI 帮你总结 Notion 文档、发送飞书消息、创建 GitHub Issue 等。
            </p>
          </div>
        </div>
      </div>
    </div>
  )
}
