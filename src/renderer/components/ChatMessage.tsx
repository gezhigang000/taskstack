export interface Message {
  id: string
  role: 'user' | 'assistant' | 'system'
  content: string
  timestamp: Date
}

interface ChatMessageProps {
  message: Message
}

export function ChatMessage({ message }: ChatMessageProps) {
  const isUser = message.role === 'user'

  return (
    <div className={`flex ${isUser ? 'justify-end' : 'justify-start'}`}>
      <div
        className={`message-bubble ${
          isUser ? 'message-user' : 'message-assistant'
        }`}
      >
        {/* 内容 */}
        <div className="whitespace-pre-wrap text-sm leading-relaxed">
          {formatContent(message.content)}
        </div>

        {/* 时间戳 */}
        <div
          className={`text-[10px] mt-2 ${
            isUser ? 'text-primary-600/60' : 'text-ink-400'
          }`}
        >
          {formatTime(message.timestamp)}
        </div>
      </div>
    </div>
  )
}

function formatTime(date: Date): string {
  return date.toLocaleTimeString('zh-CN', {
    hour: '2-digit',
    minute: '2-digit',
  })
}

function formatContent(content: string): React.ReactNode {
  // 简单的代码块处理
  const parts = content.split(/(```[\s\S]*?```)/g)

  return parts.map((part, index) => {
    if (part.startsWith('```') && part.endsWith('```')) {
      const code = part.slice(3, -3)
      const firstLine = code.split('\n')[0]
      const language = /^[a-z]+$/i.test(firstLine) ? firstLine : ''
      const codeContent = language ? code.slice(language.length + 1) : code

      return (
        <pre
          key={index}
          className="bg-paper-400 rounded-lg p-3 my-2 overflow-x-auto text-xs border border-paper-500"
        >
          {language && (
            <div className="text-ink-500 text-[10px] mb-2">{language}</div>
          )}
          <code className="text-ink-700">{codeContent.trim()}</code>
        </pre>
      )
    }
    return <span key={index}>{part}</span>
  })
}
