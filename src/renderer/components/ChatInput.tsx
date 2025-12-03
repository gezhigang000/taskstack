import { useState, useRef, useEffect, KeyboardEvent } from 'react'

interface ChatInputProps {
  onSend: (content: string) => void
  disabled?: boolean
}

export function ChatInput({ onSend, disabled }: ChatInputProps) {
  const [content, setContent] = useState('')
  const textareaRef = useRef<HTMLTextAreaElement>(null)

  // 自动调整高度
  useEffect(() => {
    const textarea = textareaRef.current
    if (textarea) {
      textarea.style.height = 'auto'
      textarea.style.height = Math.min(textarea.scrollHeight, 200) + 'px'
    }
  }, [content])

  const handleSend = () => {
    const trimmed = content.trim()
    if (trimmed && !disabled) {
      onSend(trimmed)
      setContent('')
    }
  }

  const handleKeyDown = (e: KeyboardEvent<HTMLTextAreaElement>) => {
    // Enter 发送，Shift+Enter 换行
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault()
      handleSend()
    }
  }

  return (
    <div className="p-4 border-t border-paper-400">
      <div className="input-glow bg-paper-100 rounded-2xl border border-paper-500 focus-within:border-primary-400">
        {/* 输入区域 */}
        <textarea
          ref={textareaRef}
          value={content}
          onChange={e => setContent(e.target.value)}
          onKeyDown={handleKeyDown}
          placeholder="输入消息... (Enter 发送，Shift+Enter 换行)"
          disabled={disabled}
          rows={1}
          className="w-full bg-transparent px-4 py-3 text-sm resize-none focus:outline-none placeholder-ink-400 disabled:opacity-50 text-ink-800"
        />

        {/* 底部工具栏 */}
        <div className="flex items-center justify-between px-3 pb-2">
          {/* 左侧工具按钮 */}
          <div className="flex items-center gap-2">
            <button
              type="button"
              className="p-1.5 rounded-lg text-ink-400 hover:text-ink-600 hover:bg-paper-300 transition-colors"
              title="上传文件"
            >
              <svg
                className="w-5 h-5"
                fill="none"
                stroke="currentColor"
                viewBox="0 0 24 24"
              >
                <path
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  strokeWidth={2}
                  d="M15.172 7l-6.586 6.586a2 2 0 102.828 2.828l6.414-6.586a4 4 0 00-5.656-5.656l-6.415 6.585a6 6 0 108.486 8.486L20.5 13"
                />
              </svg>
            </button>
          </div>

          {/* 发送按钮 */}
          <button
            onClick={handleSend}
            disabled={!content.trim() || disabled}
            className="px-4 py-1.5 bg-primary-600 hover:bg-primary-500 disabled:bg-paper-400 disabled:text-ink-400 rounded-lg text-sm font-medium text-white transition-colors"
          >
            发送
          </button>
        </div>
      </div>

      {/* 快捷提示 */}
      <div className="mt-2 text-center text-[10px] text-ink-400">
        TaskStack 使用 AI 生成内容，请核实重要信息
      </div>
    </div>
  )
}
