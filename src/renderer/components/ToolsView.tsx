import { useState } from 'react'
import { ToolsSettings } from './ToolsSettings'
import { DataConnectorsSettings } from './DataConnectorsSettings'
import { AutomationScriptsSettings } from './AutomationScriptsSettings'
import { FileProcessorsSettings } from './FileProcessorsSettings'
import { AIAgentsSettings } from './AIAgentsSettings'
import { IntegrationsSettings } from './IntegrationsSettings'

/**
 * 工具分类定义
 */
interface ToolCategory {
  id: string
  name: string
  description: string
  icon: string
  color: string
  status: 'available' | 'coming_soon'
}

/**
 * 工具分类列表
 */
const TOOL_CATEGORIES: ToolCategory[] = [
  {
    id: 'http-tools',
    name: 'HTTP 工具',
    description: '配置外部 API 接口，在对话中获取实时数据',
    icon: '🌐',
    color: 'from-blue-500 to-cyan-500',
    status: 'available',
  },
  {
    id: 'data-connectors',
    name: '数据连接器',
    description: '连接数据库、数据仓库，直接查询和分析数据',
    icon: '🔌',
    color: 'from-purple-500 to-pink-500',
    status: 'available',
  },
  {
    id: 'automation',
    name: '自动化脚本',
    description: '运行自定义脚本，执行复杂的数据处理任务',
    icon: '⚡',
    color: 'from-amber-500 to-orange-500',
    status: 'available',
  },
  {
    id: 'file-processors',
    name: '文件处理器',
    description: '批量处理文件，支持格式转换、数据提取等',
    icon: '📁',
    color: 'from-green-500 to-emerald-500',
    status: 'available',
  },
  {
    id: 'ai-agents',
    name: 'AI 智能体',
    description: '配置专属 AI 助手，处理特定领域任务',
    icon: '🤖',
    color: 'from-indigo-500 to-violet-500',
    status: 'available',
  },
  {
    id: 'integrations',
    name: '第三方集成',
    description: '集成 Notion、飞书、钉钉等常用办公工具',
    icon: '🔗',
    color: 'from-rose-500 to-red-500',
    status: 'available',
  },
]

type ActiveView = 'home' | 'http-tools' | 'data-connectors' | 'automation' | 'file-processors' | 'ai-agents' | 'integrations'

export function ToolsView() {
  const [activeView, setActiveView] = useState<ActiveView>('home')

  // HTTP 工具详情页面
  if (activeView === 'http-tools') {
    return (
      <div className="h-full flex flex-col bg-paper-100">
        {/* 头部导航 */}
        <div className="flex-shrink-0 px-6 py-4 border-b border-paper-300 bg-paper-100">
          <div className="flex items-center gap-3">
            <button
              onClick={() => setActiveView('home')}
              className="p-1.5 rounded-lg hover:bg-paper-300 text-ink-500 hover:text-ink-700 transition-colors"
            >
              <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 19l-7-7 7-7" />
              </svg>
            </button>
            <div>
              <h1 className="text-lg font-semibold text-ink-800 flex items-center gap-2">
                <span>🌐</span>
                HTTP 工具
              </h1>
              <p className="text-xs text-ink-500">配置外部 API 接口，在对话中获取实时数据</p>
            </div>
          </div>
        </div>

        {/* 工具设置内容 */}
        <div className="flex-1 overflow-y-auto p-6">
          <ToolsSettings />
        </div>
      </div>
    )
  }

  // 数据连接器页面
  if (activeView === 'data-connectors') {
    return (
      <div className="h-full flex flex-col bg-paper-100">
        {/* 头部导航 */}
        <div className="flex-shrink-0 px-6 py-4 border-b border-paper-300 bg-paper-100">
          <div className="flex items-center gap-3">
            <button
              onClick={() => setActiveView('home')}
              className="p-1.5 rounded-lg hover:bg-paper-300 text-ink-500 hover:text-ink-700 transition-colors"
            >
              <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 19l-7-7 7-7" />
              </svg>
            </button>
            <div>
              <h1 className="text-lg font-semibold text-ink-800 flex items-center gap-2">
                <span>🔌</span>
                数据连接器
              </h1>
              <p className="text-xs text-ink-500">连接数据库、数据仓库，直接查询和分析数据</p>
            </div>
          </div>
        </div>

        {/* 数据连接器设置内容 */}
        <div className="flex-1 overflow-y-auto p-6">
          <DataConnectorsSettings />
        </div>
      </div>
    )
  }

  // 自动化脚本页面
  if (activeView === 'automation') {
    return (
      <div className="h-full flex flex-col bg-paper-100">
        {/* 头部导航 */}
        <div className="flex-shrink-0 px-6 py-4 border-b border-paper-300 bg-paper-100">
          <div className="flex items-center gap-3">
            <button
              onClick={() => setActiveView('home')}
              className="p-1.5 rounded-lg hover:bg-paper-300 text-ink-500 hover:text-ink-700 transition-colors"
            >
              <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 19l-7-7 7-7" />
              </svg>
            </button>
            <div>
              <h1 className="text-lg font-semibold text-ink-800 flex items-center gap-2">
                <span>⚡</span>
                自动化脚本
              </h1>
              <p className="text-xs text-ink-500">运行自定义脚本，执行复杂的数据处理任务</p>
            </div>
          </div>
        </div>

        {/* 自动化脚本设置内容 */}
        <div className="flex-1 overflow-y-auto p-6">
          <AutomationScriptsSettings />
        </div>
      </div>
    )
  }

  // 文件处理器页面
  if (activeView === 'file-processors') {
    return (
      <div className="h-full flex flex-col bg-paper-100">
        {/* 头部导航 */}
        <div className="flex-shrink-0 px-6 py-4 border-b border-paper-300 bg-paper-100">
          <div className="flex items-center gap-3">
            <button
              onClick={() => setActiveView('home')}
              className="p-1.5 rounded-lg hover:bg-paper-300 text-ink-500 hover:text-ink-700 transition-colors"
            >
              <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 19l-7-7 7-7" />
              </svg>
            </button>
            <div>
              <h1 className="text-lg font-semibold text-ink-800 flex items-center gap-2">
                <span>📁</span>
                文件处理器
              </h1>
              <p className="text-xs text-ink-500">批量处理文件，支持格式转换、数据提取等</p>
            </div>
          </div>
        </div>

        {/* 文件处理器设置内容 */}
        <div className="flex-1 overflow-y-auto p-6">
          <FileProcessorsSettings />
        </div>
      </div>
    )
  }

  // AI 智能体页面
  if (activeView === 'ai-agents') {
    return (
      <div className="h-full flex flex-col bg-paper-100">
        {/* 头部导航 */}
        <div className="flex-shrink-0 px-6 py-4 border-b border-paper-300 bg-paper-100">
          <div className="flex items-center gap-3">
            <button
              onClick={() => setActiveView('home')}
              className="p-1.5 rounded-lg hover:bg-paper-300 text-ink-500 hover:text-ink-700 transition-colors"
            >
              <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 19l-7-7 7-7" />
              </svg>
            </button>
            <div>
              <h1 className="text-lg font-semibold text-ink-800 flex items-center gap-2">
                <span>🤖</span>
                AI 智能体
              </h1>
              <p className="text-xs text-ink-500">配置专属 AI 助手，处理特定领域任务</p>
            </div>
          </div>
        </div>

        {/* AI 智能体设置内容 */}
        <div className="flex-1 overflow-y-auto p-6">
          <AIAgentsSettings />
        </div>
      </div>
    )
  }

  // 第三方集成页面
  if (activeView === 'integrations') {
    return (
      <div className="h-full flex flex-col bg-paper-100">
        {/* 头部导航 */}
        <div className="flex-shrink-0 px-6 py-4 border-b border-paper-300 bg-paper-100">
          <div className="flex items-center gap-3">
            <button
              onClick={() => setActiveView('home')}
              className="p-1.5 rounded-lg hover:bg-paper-300 text-ink-500 hover:text-ink-700 transition-colors"
            >
              <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 19l-7-7 7-7" />
              </svg>
            </button>
            <div>
              <h1 className="text-lg font-semibold text-ink-800 flex items-center gap-2">
                <span>🔗</span>
                第三方集成
              </h1>
              <p className="text-xs text-ink-500">集成 Notion、飞书、钉钉等常用办公工具</p>
            </div>
          </div>
        </div>

        {/* 第三方集成设置内容 */}
        <div className="flex-1 overflow-y-auto p-6">
          <IntegrationsSettings />
        </div>
      </div>
    )
  }

  // 备用：即将推出的功能页面（当前所有功能已实现，此分支不会触发）
  if (activeView !== 'home') {
    const category = TOOL_CATEGORIES.find(c => c.id === activeView)
    return (
      <div className="h-full flex flex-col bg-paper-100">
        {/* 头部导航 */}
        <div className="flex-shrink-0 px-6 py-4 border-b border-paper-300 bg-paper-100">
          <div className="flex items-center gap-3">
            <button
              onClick={() => setActiveView('home')}
              className="p-1.5 rounded-lg hover:bg-paper-300 text-ink-500 hover:text-ink-700 transition-colors"
            >
              <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 19l-7-7 7-7" />
              </svg>
            </button>
            <div>
              <h1 className="text-lg font-semibold text-ink-800 flex items-center gap-2">
                <span>{category?.icon}</span>
                {category?.name}
              </h1>
              <p className="text-xs text-ink-500">{category?.description}</p>
            </div>
          </div>
        </div>

        {/* 即将推出提示 */}
        <div className="flex-1 flex items-center justify-center p-6">
          <div className="text-center max-w-md">
            <div className={`w-20 h-20 mx-auto rounded-2xl bg-gradient-to-br ${category?.color} flex items-center justify-center mb-6 shadow-lg`}>
              <span className="text-4xl">{category?.icon}</span>
            </div>
            <h2 className="text-xl font-semibold text-ink-800 mb-2">{category?.name}</h2>
            <p className="text-sm text-ink-500 mb-6">{category?.description}</p>
            <div className="inline-flex items-center gap-2 px-4 py-2 bg-amber-100 text-amber-700 rounded-full text-sm">
              <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 8v4l3 3m6-3a9 9 0 11-18 0 9 9 0 0118 0z" />
              </svg>
              即将推出
            </div>
            <p className="text-xs text-ink-400 mt-4">
              此功能正在开发中，敬请期待...
            </p>
          </div>
        </div>
      </div>
    )
  }

  // 工具首页 - 分类入口
  return (
    <div className="h-full flex flex-col bg-paper-100">
      {/* 头部 */}
      <div className="flex-shrink-0 px-6 py-5 border-b border-paper-300">
        <h1 className="text-xl font-semibold text-ink-800">AI 工具集</h1>
        <p className="text-sm text-ink-500 mt-1">
          扩展 AI 能力，连接外部数据源和服务
        </p>
      </div>

      {/* 工具分类网格 */}
      <div className="flex-1 overflow-y-auto p-6">
        <div className="grid grid-cols-2 lg:grid-cols-3 gap-4">
          {TOOL_CATEGORIES.map(category => (
            <button
              key={category.id}
              onClick={() => setActiveView(category.id as ActiveView)}
              className={`group relative p-5 bg-paper-200 hover:bg-paper-300 rounded-xl text-left transition-all duration-200 ${
                category.status === 'available'
                  ? 'hover:shadow-md hover:-translate-y-0.5'
                  : 'opacity-75'
              }`}
            >
              {/* 图标 */}
              <div className={`w-12 h-12 rounded-xl bg-gradient-to-br ${category.color} flex items-center justify-center mb-4 shadow-sm group-hover:shadow transition-shadow`}>
                <span className="text-2xl">{category.icon}</span>
              </div>

              {/* 标题和描述 */}
              <h3 className="text-sm font-semibold text-ink-800 mb-1 flex items-center gap-2">
                {category.name}
                {category.status === 'coming_soon' && (
                  <span className="px-1.5 py-0.5 text-xs bg-amber-100 text-amber-600 rounded">
                    即将推出
                  </span>
                )}
              </h3>
              <p className="text-xs text-ink-500 line-clamp-2">
                {category.description}
              </p>

              {/* 箭头指示 */}
              <div className={`absolute right-4 top-1/2 -translate-y-1/2 transition-all duration-200 ${
                category.status === 'available'
                  ? 'opacity-0 group-hover:opacity-100 translate-x-0 group-hover:translate-x-1'
                  : 'opacity-0'
              }`}>
                <svg className="w-5 h-5 text-ink-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 5l7 7-7 7" />
                </svg>
              </div>
            </button>
          ))}
        </div>

        {/* 底部说明 */}
        <div className="mt-8 p-4 bg-gradient-to-r from-primary-50 to-blue-50 rounded-xl">
          <div className="flex items-start gap-3">
            <div className="w-10 h-10 rounded-lg bg-primary-100 flex items-center justify-center flex-shrink-0">
              <svg className="w-5 h-5 text-primary-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M13 16h-1v-4h-1m1-4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
              </svg>
            </div>
            <div>
              <h4 className="text-sm font-medium text-ink-700">如何使用工具？</h4>
              <p className="text-xs text-ink-500 mt-1">
                配置好的工具会自动集成到 AI 对话中。当你在对话中提出需要外部数据的问题时，AI 会自动调用相关工具获取实时信息并整合到回答中。
              </p>
            </div>
          </div>
        </div>
      </div>
    </div>
  )
}
