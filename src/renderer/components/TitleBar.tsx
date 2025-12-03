interface TitleBarProps {
  ollamaStatus: 'checking' | 'online' | 'offline'
  currentModel?: string
}

export function TitleBar({ ollamaStatus, currentModel }: TitleBarProps) {
  const isMac = window.taskstack?.platform?.isMac ?? false

  // 判断当前是否使用本地模型
  const isLocalModel = currentModel?.startsWith('Ollama')

  // 确定状态指示器的颜色和状态
  const getStatusColor = () => {
    if (isLocalModel) {
      // 本地模型：根据 Ollama 状态
      if (ollamaStatus === 'online') return 'bg-green-600'
      if (ollamaStatus === 'offline') return 'bg-red-500'
      return 'bg-yellow-600 animate-pulse'
    }
    // 云端模型：默认绿色（已配置）
    return 'bg-blue-500'
  }

  return (
    <header
      className={`drag-region h-12 flex items-center justify-between px-4 border-b border-paper-400 bg-paper-100/90 backdrop-blur-sm ${
        isMac ? 'pl-20' : ''
      }`}
    >
      {/* Logo / 标题 */}
      <div className="flex items-center gap-3 no-drag">
        <div className="w-6 h-6 rounded-lg bg-gradient-to-br from-primary-400 to-primary-600 flex items-center justify-center">
          <span className="text-xs font-bold text-white">T</span>
        </div>
        <h1 className="text-sm font-medium text-ink-700">TaskStack</h1>
      </div>

      {/* 状态指示器 */}
      <div className="flex items-center gap-4 no-drag">
        {/* 模型状态 */}
        <div className="flex items-center gap-2 text-xs">
          <span className={`w-2 h-2 rounded-full ${getStatusColor()}`} />
          <span className="text-ink-500">
            {currentModel || (ollamaStatus === 'checking' ? '检查中...' : '未配置')}
            {isLocalModel && ollamaStatus === 'offline' && ' (离线)'}
          </span>
        </div>
      </div>
    </header>
  )
}
