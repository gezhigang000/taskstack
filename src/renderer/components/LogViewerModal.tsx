import React, { useState, useEffect } from 'react'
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

  useEffect(() => {
    if (isOpen) {
      loadLogs()
      loadLogPath()
    }
  }, [isOpen])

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
    <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50">
      <div className="bg-white rounded-lg shadow-xl w-[90vw] h-[90vh] flex flex-col">
        {/* 头部 */}
        <div className="flex items-center justify-between p-4 border-b">
          <div>
            <h2 className="text-lg font-semibold">运行日志</h2>
            <p className="text-xs text-gray-500 mt-1">
              日志文件: {logPath}
              {logPath && (
                <button
                  onClick={handleCopyPath}
                  className="ml-2 text-blue-600 hover:text-blue-700"
                >
                  复制路径
                </button>
              )}
            </p>
          </div>
          <button
            onClick={onClose}
            className="text-gray-500 hover:text-gray-700"
          >
            <svg className="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
            </svg>
          </button>
        </div>

        {/* 过滤器 */}
        <div className="flex items-center gap-4 p-4 border-b">
          <input
            type="text"
            placeholder="搜索日志..."
            value={filter}
            onChange={(e) => setFilter(e.target.value)}
            className="flex-1 px-3 py-2 border rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
          />
          <select
            value={levelFilter}
            onChange={(e) => setLevelFilter(e.target.value)}
            className="px-3 py-2 border rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
          >
            <option value="all">全部级别</option>
            <option value="debug">调试</option>
            <option value="info">信息</option>
            <option value="warn">警告</option>
            <option value="error">错误</option>
          </select>
          <button
            onClick={loadLogs}
            className="px-4 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700"
          >
            刷新
          </button>
          <button
            onClick={handleClearLogs}
            className="px-4 py-2 bg-red-600 text-white rounded-lg hover:bg-red-700"
          >
            清空日志
          </button>
        </div>

        {/* 日志列表 */}
        <div className="flex-1 overflow-auto p-4 bg-gray-50">
          {loading ? (
            <div className="flex items-center justify-center h-full">
              <div className="text-sm text-gray-500">加载中...</div>
            </div>
          ) : filteredLogs.length === 0 ? (
            <div className="flex items-center justify-center h-full">
              <div className="text-sm text-gray-500">暂无日志</div>
            </div>
          ) : (
            <div className="space-y-1.5 text-[11px]">
              {filteredLogs.map((log, index) => (
                <div
                  key={index}
                  className={`p-2 rounded border ${
                    log.level === 'error' ? 'bg-red-50 border-red-200' :
                    log.level === 'warn' ? 'bg-yellow-50 border-yellow-200' :
                    log.level === 'info' ? 'bg-blue-50 border-blue-200' :
                    'bg-gray-50 border-gray-200'
                  }`}
                >
                  <div className="flex items-start gap-2 font-mono">
                    <span className="text-gray-500 whitespace-nowrap text-[10px]">
                      {new Date(log.timestamp).toLocaleString('zh-CN', {
                        year: 'numeric',
                        month: '2-digit',
                        day: '2-digit',
                        hour: '2-digit',
                        minute: '2-digit',
                        second: '2-digit'
                      })}
                    </span>
                    <span className={`px-1.5 py-0.5 rounded text-[9px] font-semibold whitespace-nowrap ${
                      log.level === 'error' ? 'bg-red-200 text-red-800' :
                      log.level === 'warn' ? 'bg-yellow-200 text-yellow-800' :
                      log.level === 'info' ? 'bg-blue-200 text-blue-800' :
                      'bg-gray-200 text-gray-800'
                    }`}>
                      {log.level.toUpperCase()}
                    </span>
                    <span className="text-purple-600 whitespace-nowrap text-[10px]">[{log.category}]</span>
                    <span className="flex-1 text-[11px]">{log.message}</span>
                  </div>
                  {log.data && (
                    <pre className="mt-1.5 p-1.5 bg-white rounded text-[10px] overflow-x-auto font-mono">
                      {JSON.stringify(log.data, null, 2)}
                    </pre>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>

        {/* 底部统计 */}
        <div className="p-4 border-t bg-gray-50 text-sm text-gray-600">
          共 {logs.length} 条日志，显示 {filteredLogs.length} 条
        </div>
      </div>
    </div>
  )
}
