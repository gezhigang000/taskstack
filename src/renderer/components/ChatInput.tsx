import { useState, useRef, useEffect, KeyboardEvent } from 'react'

interface ChatInputProps {
  onSend: (content: string) => void
  disabled?: boolean
}

export function ChatInput({ onSend, disabled }: ChatInputProps) {
  const [content, setContent] = useState('')
  const [isRecording, setIsRecording] = useState(false)
  const [isTranscribing, setIsTranscribing] = useState(false)
  const textareaRef = useRef<HTMLTextAreaElement>(null)
  const mediaRecorderRef = useRef<MediaRecorder | null>(null)
  const audioChunksRef = useRef<Blob[]>([])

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

  // 开始录音
  const startRecording = async () => {
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true })
      const mediaRecorder = new MediaRecorder(stream)
      mediaRecorderRef.current = mediaRecorder
      audioChunksRef.current = []

      mediaRecorder.ondataavailable = (event) => {
        if (event.data.size > 0) {
          audioChunksRef.current.push(event.data)
        }
      }

      mediaRecorder.onstop = async () => {
        const audioBlob = new Blob(audioChunksRef.current, { type: 'audio/wav' })
        await transcribeAudio(audioBlob)

        // 停止所有音轨
        stream.getTracks().forEach(track => track.stop())
      }

      mediaRecorder.start()
      setIsRecording(true)
    } catch (error) {
      console.error('启动录音失败:', error)
      alert('无法访问麦克风，请检查权限设置')
    }
  }

  // 停止录音
  const stopRecording = () => {
    if (mediaRecorderRef.current && isRecording) {
      mediaRecorderRef.current.stop()
      setIsRecording(false)
    }
  }

  // 转录音频
  const transcribeAudio = async (audioBlob: Blob) => {
    setIsTranscribing(true)
    try {
      const text = await window.taskstack.voice.transcribe(audioBlob)
      if (text) {
        // 将识别的文字追加到输入框
        setContent(prev => prev ? prev + ' ' + text : text)
      }
    } catch (error) {
      console.error('语音识别失败:', error)
      alert('语音识别失败，请重试')
    } finally {
      setIsTranscribing(false)
    }
  }

  // 切换录音状态
  const toggleRecording = () => {
    if (isRecording) {
      stopRecording()
    } else {
      startRecording()
    }
  }

  // 处理文件上传
  const handleFileUpload = async () => {
    try {
      const filePath = await window.taskstack.file.select()
      if (filePath) {
        // 解析文件内容以获取大小信息
        const parsedDoc = await window.taskstack.file.parse(filePath)

        // 从解析结果中提取文本内容
        let fileContent = ''
        if (typeof parsedDoc === 'object' && parsedDoc !== null) {
          fileContent = parsedDoc.content || ''
        } else {
          fileContent = String(parsedDoc)
        }

        // 计算文件大小(字符数)
        const fileSize = fileContent.length
        const fileSizeKB = (fileSize / 1024).toFixed(2)

        // 获取文件名
        const fileName = filePath.split('/').pop() || filePath.split('\\').pop() || '文件'

        // 将文件内容添加到输入框,包含文件名、大小和完整内容
        const fileInfo = `📎 已上传文件: ${fileName} (${fileSizeKB} KB)\n\n文件内容:\n${fileContent}\n\n请问关于这个文件你想了解什么？\n`
        setContent(prev => prev ? prev + fileInfo : fileInfo)
      }
    } catch (error) {
      console.error('文件上传失败:', error)
      alert('文件��传失败，请重试')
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
              onClick={handleFileUpload}
              disabled={disabled}
              className="p-1.5 rounded-lg text-ink-400 hover:text-ink-600 hover:bg-paper-300 transition-colors disabled:opacity-50"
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

            {/* 语音输入按钮 */}
            <button
              type="button"
              onClick={toggleRecording}
              disabled={disabled || isTranscribing}
              className={`p-1.5 rounded-lg transition-all ${
                isRecording
                  ? 'text-red-500 bg-red-50 hover:bg-red-100 animate-pulse'
                  : isTranscribing
                  ? 'text-blue-500 bg-blue-50'
                  : 'text-ink-400 hover:text-ink-600 hover:bg-paper-300'
              } disabled:opacity-50`}
              title={isRecording ? '点击停止录音' : isTranscribing ? '正在识别...' : '语音输入'}
            >
              {isTranscribing ? (
                <svg className="w-5 h-5 animate-spin" fill="none" viewBox="0 0 24 24">
                  <circle
                    className="opacity-25"
                    cx="12"
                    cy="12"
                    r="10"
                    stroke="currentColor"
                    strokeWidth="4"
                  />
                  <path
                    className="opacity-75"
                    fill="currentColor"
                    d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"
                  />
                </svg>
              ) : (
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
                    d="M19 11a7 7 0 01-7 7m0 0a7 7 0 01-7-7m7 7v4m0 0H8m4 0h4m-4-8a3 3 0 01-3-3V5a3 3 0 116 0v6a3 3 0 01-3 3z"
                  />
                </svg>
              )}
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
