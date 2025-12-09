import { useState, useRef, useEffect } from 'react'
import { ChatMessage, Message } from './ChatMessage'
import { ChatInput } from './ChatInput'

interface ChatViewProps {
  initialPrompt?: string | null
  onPromptUsed?: () => void
}

export function ChatView({ initialPrompt, onPromptUsed }: ChatViewProps = {}) {
  const [messages, setMessages] = useState<Message[]>([
    {
      id: '1',
      role: 'assistant',
      content: '你好！我是 TaskStack，一个构建在大模型之上的智能助手。\n\n我可以帮助你：\n- 💬 智能对话与问答\n- 📝 文档写作与编辑\n- 💻 代码编写与解释\n- 🔍 信息检索与分析\n\n有什么我可以帮助你的吗？',
      timestamp: new Date(),
    },
  ])
  const [isStreaming, setIsStreaming] = useState(false)
  const [streamingContent, setStreamingContent] = useState('')
  const messagesEndRef = useRef<HTMLDivElement>(null)

  // 自动滚动到底部
  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' })
  }, [messages, streamingContent])

  // 监听流式响应
  useEffect(() => {
    const removeChunkListener = window.taskstack.ai.onStreamChunk((chunk) => {
      setStreamingContent(prev => prev + chunk)
    })

    const removeEndListener = window.taskstack.ai.onStreamEnd(() => {
      setMessages(prev => [
        ...prev,
        {
          id: Date.now().toString(),
          role: 'assistant',
          content: streamingContent,
          timestamp: new Date(),
        },
      ])
      setStreamingContent('')
      setIsStreaming(false)
    })

    return () => {
      removeChunkListener()
      removeEndListener()
    }
  }, [streamingContent])

  // 处理从场景传来的初始 prompt
  useEffect(() => {
    if (initialPrompt && !isStreaming) {
      handleSend(initialPrompt)
      onPromptUsed?.()
    }
  }, [initialPrompt])

  const handleSend = async (content: string) => {
    // 添加用户消息
    const userMessage: Message = {
      id: Date.now().toString(),
      role: 'user',
      content,
      timestamp: new Date(),
    }
    setMessages(prev => [...prev, userMessage])

    // 准备 AI 请求
    const chatMessages = [...messages, userMessage].map(m => ({
      role: m.role,
      content: m.content,
    }))

    setIsStreaming(true)
    setStreamingContent('')

    try {
      // 使用流式响应
      await window.taskstack.ai.stream(chatMessages)
    } catch (error) {
      console.error('AI request failed:', error)
      setIsStreaming(false)
      setMessages(prev => [
        ...prev,
        {
          id: Date.now().toString(),
          role: 'assistant',
          content: '抱歉，发生了一些错误。请检查 AI 服务是否正常运行。',
          timestamp: new Date(),
        },
      ])
    }
  }

  return (
    <div className="h-full flex flex-col">
      {/* 消息列表 */}
      <div className="flex-1 overflow-y-auto p-4 space-y-4">
        {messages.map(message => (
          <ChatMessage key={message.id} message={message} />
        ))}

        {/* 流式响应中的消息 */}
        {isStreaming && streamingContent && (
          <ChatMessage
            message={{
              id: 'streaming',
              role: 'assistant',
              content: streamingContent,
              timestamp: new Date(),
            }}
          />
        )}

        {/* AI 思考中 */}
        {isStreaming && !streamingContent && (
          <div className="flex items-center gap-3 text-ink-500">
            <div className="w-8 h-8 rounded-full bg-primary-200 flex items-center justify-center">
              <span className="text-sm">🤖</span>
            </div>
            <div className="thinking-dots">
              <span></span>
              <span></span>
              <span></span>
            </div>
          </div>
        )}

        <div ref={messagesEndRef} />
      </div>

      {/* 输入区 */}
      <ChatInput onSend={handleSend} disabled={isStreaming} />
    </div>
  )
}
