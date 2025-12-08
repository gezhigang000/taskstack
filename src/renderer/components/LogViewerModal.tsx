import React, { useState, useEffect, useRef } from 'react'
import type { LogEntry } from '../../main/services/logger'

interface LogViewerModalProps {
  isOpen: boolean
  onClose: () => void
}

export function LogViewerModal({ isOpen, onClose }: LogViewerModalProps) {
  const [logs, setLogs] = useState<LogEntry[]>([])
  const [loading, setLoading] = useState(false)
  const [filter, setFilter] = useState<string>('')
  const [levelFilter, setLevelFilter] = useState<string>('all')
  const [logPath, setLogPath] = useState<string>('')
  const logContainerRef = useRef<HTMLDivElement>(null)

  // 滚动到底部
  const scrollToBottom = () => {
    if (logContainerRef.current) {
      logContainerRef.current.scrollTop = logContainerRef.current.scrollHeight
    }
  }

  useEffect(() => {
    if (isOpen) {
      loadLogs()
      loadLogPath()
    }
  }, [isOpen])

  // 当日志内容变化时自动滚动到底部
  useEffect(() => {
    scrollToBottom()
  }, [logs, levelFilter, filter])

  const loadLogs = async () => {
    setLoading(true)
    try {
      const result = await window.api.invoke('logger:getLogs', 1000)
      setLogs(result)
    } catch (error) {
      console.error('加载日志失败:', error)
    } finally {
      setLoading(false)
    }
  }

  const loadLogPath = async () => {
    try {
      const path = await window.api.invoke('logger:getLogPath')
      setLogPath(path)
    } catch (error) {
      console.error('获取日志路径失败:', error)
    }
  }

  const handleClearLogs = async () => {
    if (!confirm('确定要清空所有日志吗？')) return

    try {
      await window.api.invoke('logger:clearLogs')
      setLogs([])
    } catch (error) {
      console.error('清空日志失败:', error)
    }
  }

  const handleCopyPath = () => {
    window.api.invoke('clipboard:writeText', logPath)
    alert('日志路径已复制到剪贴板')
  }

  const filteredLogs = logs.filter(log => {
    if (levelFilter !== 'all' && log.level !== levelFilter) return false
    if (filter && !log.message.toLowerCase().includes(filter.toLowerCase()) &&
        !log.category.toLowerCase().includes(filter.toLowerCase())) {
      return false
    }
    return true
  })

  if (!isOpen) return null

  return (
    <div className="fixed inset-0 bg-ink-900/40 flex items-center justify-center z-50">
      <div className="bg-paper-100 rounded-2xl w-[90vw] max-w-[1200px] h-[85vh] overflow-hidden shadow-2xl border border-paper-400 flex flex-col">
        {/* 头部 */}
        <div className="flex items-center justify-between px-6 py-4 border-b border-paper-400">
          <div>
            <h2 className="text-lg font-medium text-ink-800">运行日志</h2>
            <p className="text-xs text-ink-500 mt-1">
              日志文件: {logPath}
              {logPath && (
                <button
                  onClick={handleCopyPath}
                  className="ml-2 text-primary-600 hover:text-primary-700 transition-colors"
                >
                  复制路径
                </button>
              )}
            </p>
          </div>
          <button
            onClick={onClose}
            className="p-1 rounded-lg hover:bg-paper-300 transition-colors text-ink-600"
          >
            <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
            </svg>
          </button>
        </div>

        {/* 过滤器 */}
        <div className="flex items-center gap-3 px-6 py-3 border-b border-paper-400 bg-paper-200">
          <input
            type="text"
            placeholder="搜索日志..."
            value={filter}
            onChange={(e) => setFilter(e.target.value)}
            className="flex-1 bg-paper-100 border border-paper-500 rounded-lg px-3 py-2 text-sm text-ink-700 placeholder-ink-400 focus:outline-none focus:border-primary-400 transition-colors"
          />
          <select
            value={levelFilter}
            onChange={(e) => setLevelFilter(e.target.value)}
            className="bg-paper-100 border border-paper-500 rounded-lg px-3 py-2 text-sm text-ink-700 focus:outline-none focus:border-primary-400 transition-colors"
          >
            <option value="all">全部级别</option>
            <option value="debug">调试</option>
            <option value="info">信息</option>
            <option value="warn">警告</option>
            <option value="error">错误</option>
          </select>
          <button
            onClick={loadLogs}
            className="px-4 py-2 bg-primary-600 hover:bg-primary-500 text-white rounded-lg text-sm font-medium transition-colors"
          >
            刷新
          </button>
          <button
            onClick={handleClearLogs}
            className="px-4 py-2 bg-red-600 hover:bg-red-500 text-white rounded-lg text-sm font-medium transition-colors"
          >
            清空日志
          </button>
        </div>

        {/* 日志列表 */}
        <div ref={logContainerRef} className="flex-1 overflow-auto p-4 bg-paper-200">
          {loading ? (
            <div className="flex items-center justify-center h-full">
              <div className="text-sm text-ink-500">加载中...</div>
            </div>
          ) : filteredLogs.length === 0 ? (
            <div className="flex items-center justify-center h-full">
              <div className="text-sm text-ink-500">暂无日志</div>
            </div>
          ) : (
            <div className="space-y-2">
              {filteredLogs.map((log, index) => (
                <div
                  key={index}
                  className={`p-3 rounded-lg border ${
                    log.level === 'error' ? 'bg-red-50 border-red-200' :
                    log.level === 'warn' ? 'bg-yellow-50 border-yellow-200' :
                    log.level === 'info' ? 'bg-blue-50 border-blue-200' :
                    'bg-paper-100 border-paper-400'
                  }`}
                >
                  <div className="flex items-start gap-2 font-mono">
                    <span className="text-ink-500 whitespace-nowrap text-xs">
                      {new Date(log.timestamp).toLocaleString('zh-CN', {
                        year: 'numeric',
                        month: '2-digit',
                        day: '2-digit',
                        hour: '2-digit',
                        minute: '2-digit',
                        second: '2-digit'
                      })}
                    </span>
                    <span className={`px-2 py-0.5 rounded text-xs font-medium whitespace-nowrap ${
                      log.level === 'error' ? 'bg-red-200 text-red-800' :
                      log.level === 'warn' ? 'bg-yellow-200 text-yellow-800' :
                      log.level === 'info' ? 'bg-blue-200 text-blue-800' :
                      'bg-paper-300 text-ink-700'
                    }`}>
                      {log.level.toUpperCase()}
                    </span>
                    <span className="text-primary-600 whitespace-nowrap text-xs">[{log.category}]</span>
                    <span className="flex-1 text-sm text-ink-700">{log.message}</span>
                  </div>
                  {log.data && (
                    <pre className="mt-2 p-2 bg-paper-100 rounded text-xs overflow-x-auto font-mono text-ink-600 border border-paper-400">
                      {JSON.stringify(log.data, null, 2)}
                    </pre>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>

        {/* 底部统计 */}
        <div className="px-6 py-3 border-t border-paper-400 bg-paper-200">
          <div className="text-sm text-ink-600">
            共 {logs.length} 条日志，显示 {filteredLogs.length} 条
          </div>
        </div>
      </div>
    </div>
  )
}
