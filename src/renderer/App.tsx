import { useState, useEffect } from 'react'
import { ChatView } from './components/ChatView'
import { ScenesView } from './components/ScenesView'
import { WorkspaceView } from './components/WorkspaceView'
import { ToolsView } from './components/ToolsView'
import { Sidebar } from './components/Sidebar'
import { TitleBar } from './components/TitleBar'
import { SettingsModal } from './components/SettingsModal'

export type View = 'chat' | 'scenes' | 'workspace' | 'tools' | 'settings'

// Provider 名称映射
const providerNames: Record<string, string> = {
  ollama: 'Ollama',
  openai: 'OpenAI',
  claude: 'Claude',
  qwen: '通义千问',
  deepseek: 'DeepSeek',
  custom: '自定义',
}

export default function App() {
  const [currentView, setCurrentView] = useState<View>('chat')
  const [showSettings, setShowSettings] = useState(false)
  const [ollamaStatus, setOllamaStatus] = useState<'checking' | 'online' | 'offline'>('checking')
  const [currentModel, setCurrentModel] = useState<string>('')
  const [scenePrompt, setScenePrompt] = useState<string | null>(null)

  // 加载当前模型配置
  useEffect(() => {
    const loadModelConfig = async () => {
      try {
        const ai = await window.taskstack.config.get('ai')
        if (ai) {
          const provider = ai.defaultProvider || 'ollama'
          let modelName = ''

          switch (provider) {
            case 'ollama':
              modelName = ai.ollama?.defaultModel || 'llama3.2'
              break
            case 'openai':
              modelName = ai.openai?.defaultModel || 'gpt-4o'
              break
            case 'claude':
              modelName = ai.claude?.defaultModel || 'claude-sonnet-4'
              break
            case 'qwen':
              modelName = ai.qwen?.defaultModel || 'qwen-plus'
              break
            case 'deepseek':
              modelName = ai.deepseek?.defaultModel || 'deepseek-chat'
              break
            case 'custom':
              // 查找当前选中的自定义配置
              if (ai.defaultCustomConfigId && ai.customConfigs) {
                const customConfig = ai.customConfigs.find(c => c.id === ai.defaultCustomConfigId)
                if (customConfig) {
                  modelName = `${customConfig.name} (${customConfig.modelId})`
                } else {
                  modelName = '未找到配置'
                }
              } else {
                modelName = '未配置'
              }
              break
          }

          setCurrentModel(`${providerNames[provider]}: ${modelName}`)
        }
      } catch {
        setCurrentModel('未配置')
      }
    }

    loadModelConfig()
    // 监听配置变化（当设置保存后刷新）
    const interval = setInterval(loadModelConfig, 5000)
    return () => clearInterval(interval)
  }, [])

  // 检查 Ollama 状态
  useEffect(() => {
    const checkOllama = async () => {
      try {
        const available = await window.taskstack.ai.checkOllama()
        setOllamaStatus(available ? 'online' : 'offline')
      } catch {
        setOllamaStatus('offline')
      }
    }

    checkOllama()
    // 每30秒检查一次
    const interval = setInterval(checkOllama, 30000)
    return () => clearInterval(interval)
  }, [])

  // 监听场景切换到对话的事件
  useEffect(() => {
    const handleNavigateToChat = (event: CustomEvent) => {
      const { prompt } = event.detail
      setScenePrompt(prompt)
      setCurrentView('chat')
    }

    window.addEventListener('navigate-to-chat', handleNavigateToChat as EventListener)
    return () => {
      window.removeEventListener('navigate-to-chat', handleNavigateToChat as EventListener)
    }
  }, [])

  return (
    <div className="h-screen flex flex-col bg-paper-200 text-ink-800 overflow-hidden">
      {/* 标题栏 */}
      <TitleBar ollamaStatus={ollamaStatus} currentModel={currentModel} />

      {/* 主内容区 */}
      <div className="flex-1 flex overflow-hidden">
        {/* 侧边栏 */}
        <Sidebar
          currentView={currentView}
          onViewChange={setCurrentView}
          onOpenSettings={() => setShowSettings(true)}
        />

        {/* 内容区 */}
        <main className="flex-1 overflow-hidden">
          {currentView === 'chat' && <ChatView initialPrompt={scenePrompt} onPromptUsed={() => setScenePrompt(null)} />}
          {currentView === 'scenes' && <ScenesView />}
          {currentView === 'workspace' && <WorkspaceView />}
          {currentView === 'tools' && <ToolsView />}
        </main>
      </div>

      {/* 设置弹窗 */}
      {showSettings && (
        <SettingsModal onClose={() => setShowSettings(false)} />
      )}
    </div>
  )
}
