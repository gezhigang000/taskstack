import { useState, useEffect } from 'react'
import { ChatView } from './components/ChatView'
import { WorkspaceView } from './components/WorkspaceView'
import { Sidebar } from './components/Sidebar'
import { TitleBar } from './components/TitleBar'
import { SettingsModal } from './components/SettingsModal'

export type View = 'chat' | 'workspace' | 'tools' | 'settings'

// Provider 名称映射
const providerNames: Record<string, string> = {
  ollama: 'Ollama',
  openai: 'OpenAI',
  claude: 'Claude',
  qwen: '通义千问',
  deepseek: 'DeepSeek',
}

export default function App() {
  const [currentView, setCurrentView] = useState<View>('chat')
  const [showSettings, setShowSettings] = useState(false)
  const [ollamaStatus, setOllamaStatus] = useState<'checking' | 'online' | 'offline'>('checking')
  const [currentModel, setCurrentModel] = useState<string>('')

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
          {currentView === 'chat' && <ChatView />}
          {currentView === 'workspace' && <WorkspaceView />}
          {currentView === 'tools' && (
            <div className="flex items-center justify-center h-full text-ink-400">
              AI 工具集 - 即将推出
            </div>
          )}
        </main>
      </div>

      {/* 设置弹窗 */}
      {showSettings && (
        <SettingsModal onClose={() => setShowSettings(false)} />
      )}
    </div>
  )
}
