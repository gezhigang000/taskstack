import { useState, useEffect } from 'react'

/**
 * AI 智能体类型
 */
type AgentRole = 'assistant' | 'analyst' | 'writer' | 'coder' | 'researcher' | 'custom'

/**
 * AI 智能体接口
 */
interface AIAgent {
  id: string
  name: string
  description: string
  role: AgentRole
  avatar: string
  systemPrompt: string
  model?: string
  temperature?: number
  enabled: boolean
  createdAt: number
  updatedAt: number
}

/**
 * 智能体模板
 */
interface AgentTemplate {
  id: string
  role: AgentRole
  name: string
  description: string
  avatar: string
  color: string
  systemPrompt: string
}

/**
 * 预定义的智能体模板
 */
const AGENT_TEMPLATES: AgentTemplate[] = [
  {
    id: 'data-analyst',
    role: 'analyst',
    name: '数据分析师',
    description: '专注于数据分析、可视化和洞察发现',
    avatar: '📊',
    color: 'from-blue-500 to-blue-600',
    systemPrompt: `你是一位专业的数据分析师。你的职责是：
- 帮助用户理解和分析数据
- 发现数据中的模式和趋势
- 提供数据可视化建议
- 解释统计概念和分析结果
请始终基于数据给出结论，并清晰解释你的分析过程。`,
  },
  {
    id: 'content-writer',
    role: 'writer',
    name: '内容创作者',
    description: '擅长撰写各类文案、文章和营销内容',
    avatar: '✍️',
    color: 'from-purple-500 to-purple-600',
    systemPrompt: `你是一位专业的内容创作者。你的职责是：
- 撰写高质量的文章和文案
- 根据目标受众调整写作风格
- 确保内容结构清晰、逻辑通顺
- 提供 SEO 优化建议
请根据用户需求创作引人入胜的内容。`,
  },
  {
    id: 'code-assistant',
    role: 'coder',
    name: '编程助手',
    description: '帮助编写、调试和优化代码',
    avatar: '💻',
    color: 'from-green-500 to-green-600',
    systemPrompt: `你是一位经验丰富的编程助手。你的职责是：
- 帮助用户编写高质量的代码
- 调试和修复代码问题
- 解释编程概念和最佳实践
- 建议代码优化和重构方案
请提供清晰的代码示例和详细的解释。`,
  },
  {
    id: 'research-assistant',
    role: 'researcher',
    name: '研究助手',
    description: '协助进行信息收集、整理和分析',
    avatar: '🔬',
    color: 'from-amber-500 to-amber-600',
    systemPrompt: `你是一位专业的研究助手。你的职责是：
- 帮助用户收集和整理信息
- 分析和总结研究资料
- 提供多角度的观点和见解
- 确保信息的准确性和可靠性
请以严谨的态度进行研究工作。`,
  },
  {
    id: 'general-assistant',
    role: 'assistant',
    name: '通用助手',
    description: '万能助手，处理各类日常任务',
    avatar: '🤖',
    color: 'from-indigo-500 to-indigo-600',
    systemPrompt: `你是一位全能的智能助手。你的职责是：
- 回答用户的各类问题
- 帮助完成日常任务
- 提供建议和解决方案
- 以友好、专业的态度服务
请尽可能详细地帮助用户解决问题。`,
  },
  {
    id: 'translator',
    role: 'assistant',
    name: '翻译专家',
    description: '专业的多语言翻译，保持原文风格',
    avatar: '🌍',
    color: 'from-cyan-500 to-cyan-600',
    systemPrompt: `你是一位专业的翻译专家。你的职责是：
- 提供准确、流畅的翻译
- 保持原文的语气和风格
- 处理专业术语和惯用语
- 必要时提供文化背景解释
请确保翻译准确且自然流畅。`,
  },
]

const ROLE_LABELS: Record<AgentRole, string> = {
  assistant: '通用助手',
  analyst: '数据分析',
  writer: '内容创作',
  coder: '编程开发',
  researcher: '研究调研',
  custom: '自定义',
}

export function AIAgentsSettings() {
  const [agents, setAgents] = useState<AIAgent[]>([])
  const [loading, setLoading] = useState(true)
  const [showEditor, setShowEditor] = useState(false)
  const [showTemplates, setShowTemplates] = useState(false)
  const [editingAgent, setEditingAgent] = useState<AIAgent | null>(null)

  // 表单数据
  const [formData, setFormData] = useState<{
    name: string
    description: string
    role: AgentRole
    avatar: string
    systemPrompt: string
    model?: string
    temperature?: number
    enabled: boolean
  }>({
    name: '',
    description: '',
    role: 'assistant',
    avatar: '🤖',
    systemPrompt: '',
    temperature: 0.7,
    enabled: true,
  })

  useEffect(() => {
    loadAgents()
  }, [])

  const loadAgents = async () => {
    setLoading(true)
    try {
      const stored = localStorage.getItem('taskstack_ai_agents')
      if (stored) {
        setAgents(JSON.parse(stored))
      }
    } catch (error) {
      console.error('加载 AI 智能体失败:', error)
    }
    setLoading(false)
  }

  const saveAgents = (newAgents: AIAgent[]) => {
    localStorage.setItem('taskstack_ai_agents', JSON.stringify(newAgents))
    setAgents(newAgents)
  }

  const handleSelectTemplate = (template: AgentTemplate) => {
    setFormData({
      name: template.name,
      description: template.description,
      role: template.role,
      avatar: template.avatar,
      systemPrompt: template.systemPrompt,
      temperature: 0.7,
      enabled: true,
    })
    setShowTemplates(false)
    setShowEditor(true)
  }

  const handleCreate = () => {
    setEditingAgent(null)
    setFormData({
      name: '',
      description: '',
      role: 'custom',
      avatar: '🤖',
      systemPrompt: '',
      temperature: 0.7,
      enabled: true,
    })
    setShowEditor(true)
  }

  const handleEdit = (agent: AIAgent) => {
    setEditingAgent(agent)
    setFormData({
      name: agent.name,
      description: agent.description,
      role: agent.role,
      avatar: agent.avatar,
      systemPrompt: agent.systemPrompt,
      model: agent.model,
      temperature: agent.temperature || 0.7,
      enabled: agent.enabled,
    })
    setShowEditor(true)
  }

  const handleSave = async () => {
    if (!formData.name.trim()) {
      alert('请输入智能体名称')
      return
    }
    if (!formData.systemPrompt.trim()) {
      alert('请输入系统提示词')
      return
    }

    const now = Date.now()
    let newAgents: AIAgent[]

    if (editingAgent) {
      newAgents = agents.map(a =>
        a.id === editingAgent.id
          ? { ...a, ...formData, updatedAt: now }
          : a
      )
    } else {
      const newAgent: AIAgent = {
        id: `agent_${now}`,
        ...formData,
        createdAt: now,
        updatedAt: now,
      }
      newAgents = [...agents, newAgent]
    }

    saveAgents(newAgents)
    setShowEditor(false)
    setEditingAgent(null)
  }

  const handleDelete = async (id: string) => {
    if (!confirm('确定要删除这个智能体吗？')) return
    saveAgents(agents.filter(a => a.id !== id))
  }

  const handleToggle = async (id: string, enabled: boolean) => {
    saveAgents(agents.map(a => a.id === id ? { ...a, enabled } : a))
  }

  if (loading) {
    return (
      <div className="flex items-center justify-center py-8">
        <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-primary-600" />
      </div>
    )
  }

  // 模板选择页面
  if (showTemplates) {
    return (
      <div className="space-y-4">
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
          <h3 className="text-sm font-medium text-ink-700">智能体模板</h3>
          <div className="w-12" />
        </div>

        {/* 模板网格 */}
        <div className="grid grid-cols-2 gap-3">
          {AGENT_TEMPLATES.map(template => (
            <button
              key={template.id}
              onClick={() => handleSelectTemplate(template)}
              className="p-4 bg-paper-300 hover:bg-paper-400 rounded-xl text-left transition-all duration-200 hover:shadow-md hover:-translate-y-0.5"
            >
              <div className={`w-12 h-12 rounded-xl bg-gradient-to-br ${template.color} flex items-center justify-center mb-3 shadow-sm`}>
                <span className="text-2xl">{template.avatar}</span>
              </div>
              <h4 className="text-sm font-semibold text-ink-800">{template.name}</h4>
              <p className="text-xs text-ink-500 mt-1 line-clamp-2">{template.description}</p>
              <div className="flex items-center gap-2 mt-2">
                <span className="px-2 py-0.5 bg-paper-200 text-ink-500 rounded text-xs">
                  {ROLE_LABELS[template.role]}
                </span>
              </div>
            </button>
          ))}
        </div>

        {/* 自定义创建 */}
        <button
          onClick={handleCreate}
          className="w-full p-4 bg-paper-300 hover:bg-paper-400 rounded-xl text-left transition-colors border-2 border-dashed border-paper-500"
        >
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-lg bg-paper-400 flex items-center justify-center">
              <svg className="w-5 h-5 text-ink-500" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 6v6m0 0v6m0-6h6m-6 0H6" />
              </svg>
            </div>
            <div>
              <h4 className="text-sm font-medium text-ink-700">从头创建</h4>
              <p className="text-xs text-ink-500">自定义你的专属 AI 智能体</p>
            </div>
          </div>
        </button>
      </div>
    )
  }

  // 编辑器页面
  if (showEditor) {
    return (
      <div className="space-y-4">
        <div className="flex items-center justify-between">
          <button
            onClick={() => {
              setShowEditor(false)
              setEditingAgent(null)
            }}
            className="flex items-center gap-1 text-sm text-ink-500 hover:text-ink-700"
          >
            <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 19l-7-7 7-7" />
            </svg>
            返回
          </button>
          <h3 className="text-sm font-medium text-ink-700">
            {editingAgent ? '编辑智能体' : '创建智能体'}
          </h3>
          <div className="w-12" />
        </div>

        {/* 基础信息 */}
        <div className="p-4 bg-paper-300 rounded-lg space-y-3">
          <h4 className="text-xs font-medium text-ink-600 uppercase">基础信息</h4>

          <div className="flex gap-4">
            <div className="flex-shrink-0">
              <label className="block text-xs text-ink-500 mb-1">头像</label>
              <div className="w-16 h-16 rounded-xl bg-gradient-to-br from-indigo-500 to-violet-500 flex items-center justify-center shadow-sm">
                <span className="text-3xl">{formData.avatar}</span>
              </div>
              <div className="flex gap-1 mt-2">
                {['🤖', '🧠', '💡', '🎯', '📊', '✍️'].map(emoji => (
                  <button
                    key={emoji}
                    onClick={() => setFormData({ ...formData, avatar: emoji })}
                    className={`w-6 h-6 rounded text-sm ${formData.avatar === emoji ? 'bg-primary-100' : 'hover:bg-paper-400'}`}
                  >
                    {emoji}
                  </button>
                ))}
              </div>
            </div>

            <div className="flex-1 space-y-3">
              <div>
                <label className="block text-xs text-ink-500 mb-1">智能体名称 *</label>
                <input
                  type="text"
                  value={formData.name}
                  onChange={e => setFormData({ ...formData, name: e.target.value })}
                  placeholder="例如: 数据分析师"
                  className="w-full bg-paper-100 border border-paper-500 rounded-lg px-3 py-2 text-sm text-ink-800 focus:outline-none focus:border-primary-500"
                />
              </div>

              <div>
                <label className="block text-xs text-ink-500 mb-1">描述</label>
                <input
                  type="text"
                  value={formData.description}
                  onChange={e => setFormData({ ...formData, description: e.target.value })}
                  placeholder="简短描述智能体的能力"
                  className="w-full bg-paper-100 border border-paper-500 rounded-lg px-3 py-2 text-sm text-ink-800 focus:outline-none focus:border-primary-500"
                />
              </div>
            </div>
          </div>
        </div>

        {/* 角色设定 */}
        <div className="p-4 bg-paper-300 rounded-lg space-y-3">
          <h4 className="text-xs font-medium text-ink-600 uppercase">角色设定</h4>

          <div>
            <label className="block text-xs text-ink-500 mb-1">系统提示词 *</label>
            <textarea
              value={formData.systemPrompt}
              onChange={e => setFormData({ ...formData, systemPrompt: e.target.value })}
              placeholder="描述智能体的角色、能力和行为准则..."
              rows={6}
              className="w-full bg-paper-100 border border-paper-500 rounded-lg px-3 py-2 text-sm text-ink-800 focus:outline-none focus:border-primary-500 resize-none"
            />
            <p className="text-xs text-ink-400 mt-1">
              系统提示词定义了智能体的行为方式和专业领域
            </p>
          </div>
        </div>

        {/* 高级设置 */}
        <div className="p-4 bg-paper-300 rounded-lg space-y-3">
          <h4 className="text-xs font-medium text-ink-600 uppercase">高级设置</h4>

          <div>
            <label className="block text-xs text-ink-500 mb-1">
              创造性 (Temperature): {formData.temperature?.toFixed(1)}
            </label>
            <input
              type="range"
              min="0"
              max="1"
              step="0.1"
              value={formData.temperature || 0.7}
              onChange={e => setFormData({ ...formData, temperature: parseFloat(e.target.value) })}
              className="w-full"
            />
            <div className="flex justify-between text-xs text-ink-400 mt-1">
              <span>精确 (0)</span>
              <span>平衡 (0.5)</span>
              <span>创造 (1)</span>
            </div>
          </div>
        </div>

        {/* 操作按钮 */}
        <div className="flex justify-end gap-2 pt-2">
          <button
            onClick={() => {
              setShowEditor(false)
              setEditingAgent(null)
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
    )
  }

  // 智能体列表
  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <div>
          <h3 className="text-sm font-medium text-ink-700">AI 智能体</h3>
          <p className="text-xs text-ink-400 mt-0.5">
            配置专属 AI 助手，处理特定领域任务
          </p>
        </div>
        <button
          onClick={() => setShowTemplates(true)}
          className="px-3 py-1.5 bg-primary-600 hover:bg-primary-500 rounded-lg text-sm font-medium text-white transition-colors"
        >
          + 添加智能体
        </button>
      </div>

      {agents.length === 0 ? (
        <div className="p-8 text-center bg-paper-200 rounded-lg">
          <svg className="w-12 h-12 mx-auto mb-3 text-ink-300" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M9.75 17L9 20l-1 1h8l-1-1-.75-3M3 13h18M5 17h14a2 2 0 002-2V5a2 2 0 00-2-2H5a2 2 0 00-2 2v10a2 2 0 002 2z" />
          </svg>
          <p className="text-sm text-ink-600">暂无 AI 智能体</p>
          <p className="text-xs text-ink-400 mt-1 mb-4">创建专属智能体来处理特定任务</p>
          <button
            onClick={() => setShowTemplates(true)}
            className="px-4 py-2 bg-primary-600 hover:bg-primary-500 rounded-lg text-sm font-medium text-white transition-colors"
          >
            选择模板
          </button>
        </div>
      ) : (
        <div className="space-y-2">
          {agents.map(agent => {
            const template = AGENT_TEMPLATES.find(t => t.role === agent.role)
            return (
              <div
                key={agent.id}
                className="p-4 bg-paper-300 rounded-lg flex items-center justify-between"
              >
                <div className="flex items-center gap-3 flex-1 min-w-0">
                  <div className={`w-12 h-12 rounded-xl bg-gradient-to-br ${template?.color || 'from-gray-400 to-gray-500'} flex items-center justify-center shadow-sm flex-shrink-0`}>
                    <span className="text-2xl">{agent.avatar}</span>
                  </div>
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-2">
                      <span className="text-sm font-medium text-ink-800 truncate">{agent.name}</span>
                      <span className="px-1.5 py-0.5 text-xs bg-paper-200 text-ink-500 rounded">
                        {ROLE_LABELS[agent.role]}
                      </span>
                      {!agent.enabled && (
                        <span className="px-1.5 py-0.5 text-xs bg-paper-400 text-ink-500 rounded">
                          已禁用
                        </span>
                      )}
                    </div>
                    <p className="text-xs text-ink-500 mt-0.5 truncate">{agent.description}</p>
                  </div>
                </div>
                <div className="flex items-center gap-1 ml-4">
                  <button
                    onClick={() => handleToggle(agent.id, !agent.enabled)}
                    className={`p-1.5 rounded-lg transition-colors ${
                      agent.enabled
                        ? 'text-green-600 hover:bg-green-50'
                        : 'text-ink-400 hover:bg-paper-400'
                    }`}
                  >
                    <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d={
                        agent.enabled ? "M5 13l4 4L19 7" : "M6 18L18 6M6 6l12 12"
                      } />
                    </svg>
                  </button>
                  <button
                    onClick={() => handleEdit(agent)}
                    className="p-1.5 text-ink-500 hover:bg-paper-400 rounded-lg transition-colors"
                  >
                    <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M11 5H6a2 2 0 00-2 2v11a2 2 0 002 2h11a2 2 0 002-2v-5m-1.414-9.414a2 2 0 112.828 2.828L11.828 15H9v-2.828l8.586-8.586z" />
                    </svg>
                  </button>
                  <button
                    onClick={() => handleDelete(agent.id)}
                    className="p-1.5 text-red-500 hover:bg-red-50 rounded-lg transition-colors"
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
          <li>1. 在对话中 @智能体名称 即可调用特定智能体</li>
          <li>2. 每个智能体有独立的系统提示词，定义其专业领域</li>
          <li>3. 可以创建多个智能体，分别处理不同类型的任务</li>
        </ul>
      </div>
    </div>
  )
}
