import { useState, useEffect } from 'react'

interface Scene {
  id: string
  name: string
  description: string
  icon: string
  category: 'builtin' | 'custom'
  tags: string[]
  prompt: string
  systemPrompt?: string
  tools?: string[]
  templates?: SceneTemplate[]
  settings?: SceneSettings
  createdAt: Date
  updatedAt: Date
  usageCount: number
}

interface SceneTemplate {
  id: string
  name: string
  content: string
  variables?: SceneVariable[]
}

interface SceneVariable {
  name: string
  type: 'text' | 'number' | 'select' | 'textarea'
  label: string
  placeholder?: string
  options?: string[]
  required?: boolean
  defaultValue?: any
}

interface SceneSettings {
  temperature?: number
  maxTokens?: number
  streamEnabled?: boolean
  saveHistory?: boolean
  autoCreateProject?: boolean
}

export function ScenesView() {
  const [scenes, setScenes] = useState<Scene[]>([])
  const [favorites, setFavorites] = useState<Scene[]>([])
  const [selectedCategory, setSelectedCategory] = useState<'all' | 'builtin' | 'custom'>('all')
  const [selectedScene, setSelectedScene] = useState<Scene | null>(null)
  const [selectedTemplate, setSelectedTemplate] = useState<SceneTemplate | null>(null)
  const [templateVariables, setTemplateVariables] = useState<Record<string, any>>({})
  const [loading, setLoading] = useState(true)
  const [searchTerm, setSearchTerm] = useState('')
  const [showCreateModal, setShowCreateModal] = useState(false)
  const [newScene, setNewScene] = useState({
    name: '',
    description: '',
    icon: '📝',
    tags: [] as string[],
    prompt: '',
    systemPrompt: '',
  })
  const [tagInput, setTagInput] = useState('')

  useEffect(() => {
    loadData()
  }, [])

  const loadData = async () => {
    try {
      setLoading(true)

      // 加载所有场景
      const allScenes = await window.taskstack.scene.list()
      setScenes(allScenes)

      // 加载收藏的场景
      const favoriteScenes = await window.taskstack.scene.getFavorites()
      setFavorites(favoriteScenes)
    } catch (error) {
      console.error('加载场景数据失败:', error)
    } finally {
      setLoading(false)
    }
  }

  const filteredScenes = scenes.filter(scene => {
    const matchesCategory = selectedCategory === 'all' || scene.category === selectedCategory
    const matchesSearch = searchTerm === '' ||
      scene.name.toLowerCase().includes(searchTerm.toLowerCase()) ||
      scene.description.toLowerCase().includes(searchTerm.toLowerCase()) ||
      scene.tags.some(tag => tag.toLowerCase().includes(searchTerm.toLowerCase()))
    return matchesCategory && matchesSearch
  })

  const handleSceneSelect = async (scene: Scene) => {
    setSelectedScene(scene)
    setSelectedTemplate(null)
    setTemplateVariables({})

    // 增加使用次数
    await window.taskstack.scene.incrementUsage(scene.id)
    loadData() // 重新加载数据以更新使用次数
  }

  const handleTemplateSelect = (template: SceneTemplate) => {
    setSelectedTemplate(template)

    // 初始化变量
    const variables: Record<string, any> = {}
    if (template.variables) {
      template.variables.forEach(variable => {
        variables[variable.name] = variable.defaultValue || ''
      })
    }
    setTemplateVariables(variables)
  }

  const handleVariableChange = (name: string, value: any) => {
    setTemplateVariables(prev => ({
      ...prev,
      [name]: value
    }))
  }

  const generatePrompt = () => {
    if (!selectedTemplate) return selectedScene?.prompt || ''

    let prompt = selectedTemplate.content
    if (selectedTemplate.variables) {
      selectedTemplate.variables.forEach(variable => {
        const value = templateVariables[variable.name] || ''
        prompt = prompt.replace(new RegExp(`{${variable.name}}`, 'g'), value)
      })
    }

    return prompt
  }

  const startChatWithScene = async () => {
    if (!selectedScene) return

    const finalPrompt = generatePrompt()

    try {
      // 切换到聊天视图
      const event = new CustomEvent('navigate-to-chat', {
        detail: {
          prompt: finalPrompt,
          systemPrompt: selectedScene.systemPrompt,
          sceneName: selectedScene.name,
          settings: selectedScene.settings
        }
      })
      window.dispatchEvent(event)
    } catch (error) {
      console.error('启动场景聊天失败:', error)
    }
  }

  const toggleFavorite = async (sceneId: string) => {
    try {
      await window.taskstack.scene.toggleFavorite(sceneId)
      loadData()
    } catch (error) {
      console.error('切换收藏失败:', error)
    }
  }

  const handleCreateScene = async () => {
    try {
      if (!newScene.name || !newScene.prompt) {
        alert('请填写场景名称和提示词')
        return
      }

      await window.taskstack.scene.create({
        name: newScene.name,
        description: newScene.description,
        icon: newScene.icon,
        category: 'custom',
        tags: newScene.tags,
        prompt: newScene.prompt,
        systemPrompt: newScene.systemPrompt || undefined,
      })

      // 重置表单
      setNewScene({
        name: '',
        description: '',
        icon: '📝',
        tags: [],
        prompt: '',
        systemPrompt: '',
      })
      setTagInput('')
      setShowCreateModal(false)
      loadData()
    } catch (error) {
      console.error('创建场景失败:', error)
      alert('创建场景失败，请重试')
    }
  }

  const handleAddTag = () => {
    if (tagInput.trim() && !newScene.tags.includes(tagInput.trim())) {
      setNewScene(prev => ({
        ...prev,
        tags: [...prev.tags, tagInput.trim()]
      }))
      setTagInput('')
    }
  }

  const handleRemoveTag = (tag: string) => {
    setNewScene(prev => ({
      ...prev,
      tags: prev.tags.filter(t => t !== tag)
    }))
  }

  const renderVariableInput = (variable: SceneVariable) => {
    const value = templateVariables[variable.name] || ''

    switch (variable.type) {
      case 'select':
        return (
          <select
            value={value}
            onChange={(e) => handleVariableChange(variable.name, e.target.value)}
            className="w-full px-3 py-2 border border-paper-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-primary-500"
            required={variable.required}
          >
            <option value="">请选择...</option>
            {variable.options?.map(option => (
              <option key={option} value={option}>{option}</option>
            ))}
          </select>
        )
      case 'textarea':
        return (
          <textarea
            value={value}
            onChange={(e) => handleVariableChange(variable.name, e.target.value)}
            placeholder={variable.placeholder}
            className="w-full px-3 py-2 border border-paper-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-primary-500 resize-none"
            rows={3}
            required={variable.required}
          />
        )
      case 'number':
        return (
          <input
            type="number"
            value={value}
            onChange={(e) => handleVariableChange(variable.name, e.target.value)}
            placeholder={variable.placeholder}
            className="w-full px-3 py-2 border border-paper-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-primary-500"
            required={variable.required}
          />
        )
      default: // text
        return (
          <input
            type="text"
            value={value}
            onChange={(e) => handleVariableChange(variable.name, e.target.value)}
            placeholder={variable.placeholder}
            className="w-full px-3 py-2 border border-paper-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-primary-500"
            required={variable.required}
          />
        )
    }
  }

  if (loading) {
    return (
      <div className="flex-1 flex items-center justify-center">
        <div className="text-center">
          <div className="text-2xl mb-2">⏳</div>
          <div className="text-ink-500">加载场景中...</div>
        </div>
      </div>
    )
  }

  return (
    <div className="flex-1 flex">
      {/* 左侧场景列表 */}
      <div className="w-80 border-r border-paper-400 bg-paper-50 flex flex-col">
        {/* 搜索和筛选 */}
        <div className="p-4 border-b border-paper-200">
          <div className="flex items-center gap-2 mb-3">
            <input
              type="text"
              placeholder="搜索场景..."
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              className="flex-1 px-3 py-2 border border-paper-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-primary-500"
            />
            <button
              onClick={() => setShowCreateModal(true)}
              className="px-3 py-2 bg-primary-500 text-white rounded-lg hover:bg-primary-600 transition-colors"
              title="创建场景"
            >
              ＋
            </button>
          </div>

          <div className="flex gap-2">
            <button
              onClick={() => setSelectedCategory('all')}
              className={`flex-1 px-3 py-1 rounded-lg text-sm font-medium transition-colors ${
                selectedCategory === 'all'
                  ? 'bg-primary-200 text-primary-700'
                  : 'text-ink-600 hover:bg-paper-200'
              }`}
            >
              全部
            </button>
            <button
              onClick={() => setSelectedCategory('builtin')}
              className={`flex-1 px-3 py-1 rounded-lg text-sm font-medium transition-colors ${
                selectedCategory === 'builtin'
                  ? 'bg-primary-200 text-primary-700'
                  : 'text-ink-600 hover:bg-paper-200'
              }`}
            >
              内置
            </button>
            <button
              onClick={() => setSelectedCategory('custom')}
              className={`flex-1 px-3 py-1 rounded-lg text-sm font-medium transition-colors ${
                selectedCategory === 'custom'
                  ? 'bg-primary-200 text-primary-700'
                  : 'text-ink-600 hover:bg-paper-200'
              }`}
            >
              自定义
            </button>
          </div>
        </div>

        {/* 收藏 */}
        {favorites.length > 0 && (
          <div className="p-4 border-b border-paper-200">
            <div className="text-sm font-medium text-ink-700 mb-2">⭐ 收藏</div>
            <div className="space-y-1">
              {favorites.map(scene => (
                <div
                  key={scene.id}
                  onClick={() => handleSceneSelect(scene)}
                  className={`p-2 rounded-lg cursor-pointer transition-colors ${
                    selectedScene?.id === scene.id
                      ? 'bg-primary-200 text-primary-700'
                      : 'hover:bg-paper-200'
                  }`}
                >
                  <div className="flex items-center gap-2">
                    <span className="text-lg">{scene.icon}</span>
                    <div className="flex-1 min-w-0">
                      <div className="font-medium text-sm truncate">{scene.name}</div>
                      <div className="text-xs text-ink-500 truncate">{scene.description}</div>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* 场景列表 */}
        <div className="flex-1 overflow-y-auto p-4">
          <div className="space-y-2">
            {filteredScenes.map(scene => (
              <div
                key={scene.id}
                onClick={() => handleSceneSelect(scene)}
                className={`p-3 rounded-lg cursor-pointer transition-colors ${
                  selectedScene?.id === scene.id
                    ? 'bg-primary-200 text-primary-700'
                    : 'hover:bg-paper-200'
                }`}
              >
                <div className="flex items-start gap-3">
                  <span className="text-xl">{scene.icon}</span>
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center justify-between">
                      <div className="font-medium">{scene.name}</div>
                      <div className="flex items-center gap-1">
                        {scene.category === 'builtin' && (
                          <span className="px-1.5 py-0.5 bg-blue-100 text-blue-700 text-xs rounded">
                            内置
                          </span>
                        )}
                        <button
                          onClick={(e) => {
                            e.stopPropagation()
                            toggleFavorite(scene.id)
                          }}
                          className="text-ink-400 hover:text-yellow-500 transition-colors"
                        >
                          {favorites.find(f => f.id === scene.id) ? '⭐' : '☆'}
                        </button>
                      </div>
                    </div>
                    <div className="text-sm text-ink-600 mt-1">{scene.description}</div>
                    <div className="flex items-center gap-2 mt-2">
                      <div className="flex flex-wrap gap-1">
                        {scene.tags.map(tag => (
                          <span
                            key={tag}
                            className="px-1.5 py-0.5 bg-paper-200 text-ink-600 text-xs rounded"
                          >
                            {tag}
                          </span>
                        ))}
                      </div>
                      {scene.usageCount > 0 && (
                        <span className="text-xs text-ink-500">使用 {scene.usageCount} 次</span>
                      )}
                    </div>
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* 右侧场景详情 */}
      <div className="flex-1 bg-white flex flex-col overflow-hidden">
        {selectedScene ? (
          <div className="flex-1 flex flex-col overflow-hidden">
            {/* 场景头部 - 固定 */}
            <div className="p-6 border-b border-paper-200 flex-shrink-0">
              <div className="flex items-center gap-4">
                <span className="text-3xl">{selectedScene.icon}</span>
                <div className="flex-1">
                  <h1 className="text-2xl font-bold text-ink-900">{selectedScene.name}</h1>
                  <p className="text-ink-600 mt-1">{selectedScene.description}</p>
                  <div className="flex items-center gap-2 mt-2">
                    {selectedScene.tags.map(tag => (
                      <span
                        key={tag}
                        className="px-2 py-1 bg-paper-200 text-ink-600 text-sm rounded"
                      >
                        {tag}
                      </span>
                    ))}
                    {selectedScene.category === 'builtin' && (
                      <span className="px-2 py-1 bg-blue-100 text-blue-700 text-sm rounded">
                        内置场景
                      </span>
                    )}
                  </div>
                </div>
                <button
                  onClick={() => toggleFavorite(selectedScene.id)}
                  className="p-2 rounded-lg hover:bg-paper-100 transition-colors"
                >
                  {favorites.find(f => f.id === selectedScene.id) ? '⭐' : '☆'}
                </button>
              </div>
            </div>

            {/* 中间内容区域 - 可滚动 */}
            <div className="flex-1 overflow-y-auto" style={{ minHeight: 0 }}>
              {/* 场景模板 */}
              {selectedScene.templates && selectedScene.templates.length > 0 && (
                <div className="p-6 border-b border-paper-200">
                <h2 className="text-lg font-semibold text-ink-900 mb-4">选择模板</h2>
                <div className="grid grid-cols-2 gap-3">
                  <button
                    onClick={() => setSelectedTemplate(null)}
                    className={`p-3 rounded-lg border transition-colors text-left ${
                      !selectedTemplate
                        ? 'border-primary-500 bg-primary-50 text-primary-700'
                        : 'border-paper-300 hover:border-primary-300'
                    }`}
                  >
                    <div className="font-medium">自定义对话</div>
                    <div className="text-sm text-ink-600">使用场景默认提示词</div>
                  </button>
                  {selectedScene.templates.map(template => (
                    <button
                      key={template.id}
                      onClick={() => handleTemplateSelect(template)}
                      className={`p-3 rounded-lg border transition-colors text-left ${
                        selectedTemplate?.id === template.id
                          ? 'border-primary-500 bg-primary-50 text-primary-700'
                          : 'border-paper-300 hover:border-primary-300'
                      }`}
                    >
                      <div className="font-medium">{template.name}</div>
                      <div className="text-sm text-ink-600">
                        {template.variables ? `${template.variables.length} 个参数` : '无参数'}
                      </div>
                    </button>
                  ))}
                </div>
              </div>
            )}

              {/* 模板变量 */}
              {selectedTemplate && selectedTemplate.variables && selectedTemplate.variables.length > 0 && (
                <div className="p-6 border-b border-paper-200">
                <h2 className="text-lg font-semibold text-ink-900 mb-4">填写参数</h2>
                <div className="space-y-4">
                  {selectedTemplate.variables.map(variable => (
                    <div key={variable.name}>
                      <label className="block text-sm font-medium text-ink-700 mb-1">
                        {variable.label}
                        {variable.required && <span className="text-red-500">*</span>}
                      </label>
                      {renderVariableInput(variable)}
                    </div>
                  ))}
                </div>
              </div>
            )}

              {/* 提示词预览 */}
              <div className="p-6">
              <h2 className="text-lg font-semibold text-ink-900 mb-4">提示词预览</h2>
              <div className="bg-paper-50 rounded-lg p-4">
                <pre className="whitespace-pre-wrap text-sm text-ink-700 font-mono">
                  {generatePrompt()}
                </pre>
              </div>

              {selectedScene.systemPrompt && (
                <div className="mt-4">
                  <h3 className="text-md font-medium text-ink-900 mb-2">系统提示词</h3>
                  <div className="bg-blue-50 rounded-lg p-4">
                    <pre className="whitespace-pre-wrap text-sm text-blue-700 font-mono">
                      {selectedScene.systemPrompt}
                    </pre>
                  </div>
                </div>
              )}
              </div>
            </div>

            {/* 底部操作按钮 - 固定 */}
            <div className="p-6 border-t border-paper-200 bg-paper-50 flex-shrink-0">
              <button
                onClick={startChatWithScene}
                className="w-full px-6 py-3 bg-primary-500 text-white rounded-lg hover:bg-primary-600 transition-colors font-medium"
              >
                开始对话
              </button>
            </div>
          </div>
        ) : (
          <div className="flex-1 flex items-center justify-center">
            <div className="text-center">
              <div className="text-6xl mb-4">🎭</div>
              <h2 className="text-xl font-semibold text-ink-900 mb-2">选择一个场景</h2>
              <p className="text-ink-600">从左侧选择一个场景开始智能对话</p>
            </div>
          </div>
        )}
      </div>

      {/* 创建场景弹窗 */}
      {showCreateModal && (
        <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50">
          <div className="bg-white rounded-lg shadow-xl w-full max-w-2xl max-h-[90vh] overflow-y-auto m-4">
            <div className="sticky top-0 bg-white border-b border-paper-200 p-6 z-10">
              <div className="flex items-center justify-between">
                <h2 className="text-xl font-bold text-ink-900">创建自定义场景</h2>
                <button
                  onClick={() => setShowCreateModal(false)}
                  className="text-ink-500 hover:text-ink-700 text-2xl leading-none"
                >
                  ×
                </button>
              </div>
            </div>

            <div className="p-6 space-y-4">
              {/* 场景名称 */}
              <div>
                <label className="block text-sm font-medium text-ink-700 mb-1">
                  场景名称 <span className="text-red-500">*</span>
                </label>
                <input
                  type="text"
                  value={newScene.name}
                  onChange={(e) => setNewScene({ ...newScene, name: e.target.value })}
                  placeholder="例如：客户服务、翻译助手..."
                  className="w-full px-3 py-2 border border-paper-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-primary-500"
                />
              </div>

              {/* 场景描述 */}
              <div>
                <label className="block text-sm font-medium text-ink-700 mb-1">
                  场景描述
                </label>
                <textarea
                  value={newScene.description}
                  onChange={(e) => setNewScene({ ...newScene, description: e.target.value })}
                  placeholder="简短描述这个场景的用途..."
                  className="w-full px-3 py-2 border border-paper-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-primary-500 resize-none"
                  rows={2}
                />
              </div>

              {/* 场景图标 */}
              <div>
                <label className="block text-sm font-medium text-ink-700 mb-1">
                  场景图标
                </label>
                <div className="flex items-center gap-2">
                  <input
                    type="text"
                    value={newScene.icon}
                    onChange={(e) => setNewScene({ ...newScene, icon: e.target.value })}
                    placeholder="输入 emoji..."
                    className="w-20 px-3 py-2 border border-paper-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-primary-500 text-center text-2xl"
                    maxLength={2}
                  />
                  <span className="text-sm text-ink-500">建议使用 emoji 表情</span>
                </div>
              </div>

              {/* 标签 */}
              <div>
                <label className="block text-sm font-medium text-ink-700 mb-1">
                  标签
                </label>
                <div className="flex items-center gap-2 mb-2">
                  <input
                    type="text"
                    value={tagInput}
                    onChange={(e) => setTagInput(e.target.value)}
                    onKeyPress={(e) => e.key === 'Enter' && handleAddTag()}
                    placeholder="输入标签后按回车添加..."
                    className="flex-1 px-3 py-2 border border-paper-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-primary-500"
                  />
                  <button
                    onClick={handleAddTag}
                    className="px-4 py-2 bg-paper-200 text-ink-700 rounded-lg hover:bg-paper-300 transition-colors"
                  >
                    添加
                  </button>
                </div>
                {newScene.tags.length > 0 && (
                  <div className="flex flex-wrap gap-2">
                    {newScene.tags.map(tag => (
                      <span
                        key={tag}
                        className="px-2 py-1 bg-primary-100 text-primary-700 rounded text-sm flex items-center gap-1"
                      >
                        {tag}
                        <button
                          onClick={() => handleRemoveTag(tag)}
                          className="hover:text-red-600"
                        >
                          ×
                        </button>
                      </span>
                    ))}
                  </div>
                )}
              </div>

              {/* 提示词 */}
              <div>
                <label className="block text-sm font-medium text-ink-700 mb-1">
                  提示词 <span className="text-red-500">*</span>
                </label>
                <textarea
                  value={newScene.prompt}
                  onChange={(e) => setNewScene({ ...newScene, prompt: e.target.value })}
                  placeholder="输入场景的主要提示词，这将发送给 AI..."
                  className="w-full px-3 py-2 border border-paper-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-primary-500 resize-none font-mono text-sm"
                  rows={5}
                />
              </div>

              {/* 系统提示词 */}
              <div>
                <label className="block text-sm font-medium text-ink-700 mb-1">
                  系统提示词（可选）
                </label>
                <textarea
                  value={newScene.systemPrompt}
                  onChange={(e) => setNewScene({ ...newScene, systemPrompt: e.target.value })}
                  placeholder="定义 AI 的角色和行为规则..."
                  className="w-full px-3 py-2 border border-paper-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-primary-500 resize-none font-mono text-sm"
                  rows={4}
                />
              </div>
            </div>

            <div className="sticky bottom-0 bg-white border-t border-paper-200 p-6 flex gap-3 justify-end">
              <button
                onClick={() => setShowCreateModal(false)}
                className="px-6 py-2 border border-paper-300 text-ink-700 rounded-lg hover:bg-paper-100 transition-colors"
              >
                取消
              </button>
              <button
                onClick={handleCreateScene}
                className="px-6 py-2 bg-primary-500 text-white rounded-lg hover:bg-primary-600 transition-colors"
              >
                创建场景
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}