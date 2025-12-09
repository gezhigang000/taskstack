import { View } from '../App'

interface SidebarProps {
  currentView: View
  onViewChange: (view: View) => void
  onOpenSettings: () => void
}

const navItems: { id: View; icon: string; label: string }[] = [
  { id: 'chat', icon: '💬', label: '对话' },
  { id: 'scenes', icon: '🎭', label: '场景' },
  { id: 'workspace', icon: '📊', label: '项目' },
  { id: 'tools', icon: '🛠', label: '工具' },
]

export function Sidebar({ currentView, onViewChange, onOpenSettings }: SidebarProps) {
  return (
    <aside className="w-16 flex flex-col items-center py-4 border-r border-paper-400 bg-paper-100">
      {/* 导航项 */}
      <nav className="flex-1 flex flex-col gap-2">
        {navItems.map(item => (
          <button
            key={item.id}
            onClick={() => onViewChange(item.id)}
            className={`w-12 h-12 rounded-xl flex flex-col items-center justify-center gap-1 transition-all ${
              currentView === item.id
                ? 'bg-primary-200 text-primary-700'
                : 'text-ink-500 hover:bg-paper-300 hover:text-ink-700'
            }`}
            title={item.label}
          >
            <span className="text-lg">{item.icon}</span>
            <span className="text-[10px]">{item.label}</span>
          </button>
        ))}
      </nav>

      {/* 底部设置按钮 */}
      <button
        onClick={onOpenSettings}
        className="w-12 h-12 rounded-xl flex items-center justify-center text-ink-500 hover:bg-paper-300 hover:text-ink-700 transition-colors"
        title="设置"
      >
        <span className="text-lg">⚙️</span>
      </button>
    </aside>
  )
}
