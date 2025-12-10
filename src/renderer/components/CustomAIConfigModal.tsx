import { useState, useEffect } from 'react'
import { CustomAIConfig, CustomAIProvider } from '@shared/types'

interface CustomAIConfigModalProps {
  isOpen: boolean
  onClose: () => void
  onSave: (config: Omit<CustomAIConfig, 'id' | 'createdAt' | 'updatedAt'>) => void
  editingConfig?: CustomAIConfig | null
}

const PROVIDER_OPTIONS: { value: CustomAIProvider; label: string }[] = [
  { value: 'anthropic', label: 'Anthropic' },
  { value: 'openai', label: 'OpenAI' },
  { value: 'ollama', label: 'Ollama' },
  { value: 'qwen', label: '通义千问' },
  { value: 'deepseek', label: 'DeepSeek' },
  { value: 'other', label: '其他' },
]

const API_KEY_LINKS: Record<CustomAIProvider, string> = {
  anthropic: 'https://console.anthropic.com/settings/keys',
  openai: 'https://platform.openai.com/api-keys',
  ollama: '',
  qwen: 'https://dashscope.console.aliyun.com/apiKey',
  deepseek: 'https://platform.deepseek.com/api_keys',
  other: '',
}

export function CustomAIConfigModal({
  isOpen,
  onClose,
  onSave,
  editingConfig
}: CustomAIConfigModalProps) {
  const [formData, setFormData] = useState({
    name: '',
    provider: 'anthropic' as CustomAIProvider,
    apiKey: '',
    modelId: '',
    baseUrl: '',
    enabled: true,
  })

  const [showApiKey, setShowApiKey] = useState(false)

  // 当编辑配置变化时，更新表单数据
  useEffect(() => {
    if (editingConfig) {
      setFormData({
        name: editingConfig.name,
        provider: editingConfig.provider,
        apiKey: editingConfig.apiKey,
        modelId: editingConfig.modelId,
        baseUrl: editingConfig.baseUrl,
        enabled: editingConfig.enabled,
      })
    } else {
      setFormData({
        name: '',
        provider: 'anthropic',
        apiKey: '',
        modelId: '',
        baseUrl: '',
        enabled: true,
      })
    }
    setShowApiKey(false)
  }, [editingConfig, isOpen])

  const handleSubmit = () => {
    // 验证表单
    if (!formData.name.trim()) {
      alert('请输入配置名称')
      return
    }
    if (!formData.apiKey.trim()) {
      alert('请输入 API Key')
      return
    }
    if (!formData.modelId.trim()) {
      alert('请输入模型 ID')
      return
    }
    if (!formData.baseUrl.trim()) {
      alert('请输入 API 地址')
      return
    }

    onSave(formData)
  }

  const handleOpenApiKeyLink = () => {
    const link = API_KEY_LINKS[formData.provider]
    if (link) {
      window.open(link, '_blank')
    }
  }

  if (!isOpen) return null

  return (
    <div className="fixed inset-0 bg-ink-900/40 flex items-center justify-center z-50">
      <div className="bg-paper-100 rounded-2xl w-[600px] max-h-[80vh] overflow-hidden shadow-2xl border border-paper-400">
        {/* 标题栏 */}
        <div className="flex items-center justify-between px-6 py-4 border-b border-paper-400">
          <h2 className="text-lg font-medium text-ink-800">
            {editingConfig ? '编辑 AI 配置' : '添加 AI 配置'}
          </h2>
          <button
            onClick={onClose}
            className="p-1 rounded-lg hover:bg-paper-300 transition-colors text-ink-600"
          >
            <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
            </svg>
          </button>
        </div>

        {/* 表单内容 */}
        <div className="p-6 space-y-4 overflow-y-auto max-h-[calc(80vh-140px)]">
          {/* 配置名称 */}
          <div>
            <label className="block text-sm font-medium text-ink-700 mb-2">
              配置名称
            </label>
            <input
              type="text"
              value={formData.name}
              onChange={e => setFormData({ ...formData, name: e.target.value })}
              placeholder="例如：我的百炼、公司 Claude"
              className="w-full bg-paper-200 border border-paper-500 rounded-lg px-4 py-2.5 text-sm text-ink-800 placeholder-ink-400 focus:outline-none focus:border-primary-500 focus:ring-2 focus:ring-primary-200"
            />
          </div>

          {/* AI 模型服务商 */}
          <div>
            <label className="block text-sm font-medium text-ink-700 mb-2">
              AI 模型服务商
            </label>
            <select
              value={formData.provider}
              onChange={e => setFormData({ ...formData, provider: e.target.value as CustomAIProvider })}
              className="w-full bg-paper-200 border border-paper-500 rounded-lg px-4 py-2.5 text-sm text-ink-800 focus:outline-none focus:border-primary-500 focus:ring-2 focus:ring-primary-200"
            >
              {PROVIDER_OPTIONS.map(option => (
                <option key={option.value} value={option.value}>
                  {option.label}
                </option>
              ))}
            </select>
          </div>

          {/* API Key */}
          <div>
            <label className="block text-sm font-medium text-ink-700 mb-2">
              API Key
            </label>
            <div className="relative">
              <input
                type={showApiKey ? 'text' : 'password'}
                value={formData.apiKey}
                onChange={e => setFormData({ ...formData, apiKey: e.target.value })}
                placeholder="sk-xxxxxxxxxxxx"
                className="w-full bg-paper-200 border border-paper-500 rounded-lg px-4 py-2.5 pr-12 text-sm text-ink-800 placeholder-ink-400 focus:outline-none focus:border-primary-500 focus:ring-2 focus:ring-primary-200"
              />
              <button
                type="button"
                onClick={() => setShowApiKey(!showApiKey)}
                className="absolute right-3 top-1/2 -translate-y-1/2 text-ink-400 hover:text-ink-600"
              >
                {showApiKey ? (
                  <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M13.875 18.825A10.05 10.05 0 0112 19c-4.478 0-8.268-2.943-9.543-7a9.97 9.97 0 011.563-3.029m5.858.908a3 3 0 114.243 4.243M9.878 9.878l4.242 4.242M9.88 9.88l-3.29-3.29m7.532 7.532l3.29 3.29M3 3l3.59 3.59m0 0A9.953 9.953 0 0112 5c4.478 0 8.268 2.943 9.543 7a10.025 10.025 0 01-4.132 5.411m0 0L21 21" />
                  </svg>
                ) : (
                  <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 12a3 3 0 11-6 0 3 3 0 016 0z" />
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M2.458 12C3.732 7.943 7.523 5 12 5c4.478 0 8.268 2.943 9.542 7-1.274 4.057-5.064 7-9.542 7-4.477 0-8.268-2.943-9.542-7z" />
                  </svg>
                )}
              </button>
            </div>
            {API_KEY_LINKS[formData.provider] && (
              <button
                type="button"
                onClick={handleOpenApiKeyLink}
                className="text-xs text-primary-600 hover:text-primary-700 mt-1.5"
              >
                获取 API Key
              </button>
            )}
          </div>

          {/* 模型ID */}
          <div>
            <label className="block text-sm font-medium text-ink-700 mb-2">
              模型ID
            </label>
            <input
              type="text"
              value={formData.modelId}
              onChange={e => setFormData({ ...formData, modelId: e.target.value })}
              placeholder="claude-sonnet-4-5-20250929"
              className="w-full bg-paper-200 border border-paper-500 rounded-lg px-4 py-2.5 text-sm text-ink-800 placeholder-ink-400 focus:outline-none focus:border-primary-500 focus:ring-2 focus:ring-primary-200"
            />
          </div>

          {/* API 地址 */}
          <div>
            <label className="block text-sm font-medium text-ink-700 mb-2">
              API 地址
            </label>
            <input
              type="text"
              value={formData.baseUrl}
              onChange={e => setFormData({ ...formData, baseUrl: e.target.value })}
              placeholder="https://renlijia.onerouter.com/api/v1/messages"
              className="w-full bg-paper-200 border border-paper-500 rounded-lg px-4 py-2.5 text-sm text-ink-800 placeholder-ink-400 focus:outline-none focus:border-primary-500 focus:ring-2 focus:ring-primary-200"
            />
          </div>
        </div>

        {/* 底部按钮 */}
        <div className="flex justify-end gap-3 px-6 py-4 border-t border-paper-400">
          <button
            onClick={onClose}
            className="px-6 py-2.5 text-sm text-ink-600 hover:text-ink-800 hover:bg-paper-200 rounded-lg transition-colors"
          >
            取消
          </button>
          <button
            onClick={handleSubmit}
            className="px-6 py-2.5 bg-primary-600 hover:bg-primary-500 rounded-lg text-sm font-medium text-white transition-colors"
          >
            {editingConfig ? '保存' : '添加'}
          </button>
        </div>
      </div>
    </div>
  )
}
