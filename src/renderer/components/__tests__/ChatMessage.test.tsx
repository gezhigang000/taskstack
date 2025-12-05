/**
 * ChatMessage 组件测试
 * 测试聊天消息组件的渲染和功能
 */

import { describe, it, expect } from 'vitest'
import { render, screen } from '@testing-library/react'
import { ChatMessage, Message } from '../ChatMessage'

describe('ChatMessage', () => {
  const createMessage = (overrides?: Partial<Message>): Message => ({
    id: '1',
    role: 'user',
    content: 'Test message',
    timestamp: new Date('2024-01-01T12:00:00'),
    ...overrides,
  })

  describe('渲染', () => {
    it('渲染用户消息', () => {
      const message = createMessage({ role: 'user', content: 'Hello, world!' })
      render(<ChatMessage message={message} />)

      expect(screen.getByText('Hello, world!')).toBeInTheDocument()
    })

    it('渲染助手消息', () => {
      const message = createMessage({ role: 'assistant', content: 'Hello from AI!' })
      render(<ChatMessage message={message} />)

      expect(screen.getByText('Hello from AI!')).toBeInTheDocument()
    })

    it('渲染时间戳', () => {
      const message = createMessage({
        timestamp: new Date('2024-01-01T14:30:00'),
      })
      render(<ChatMessage message={message} />)

      // 时间戳应该显示为 14:30
      expect(screen.getByText(/14:30/)).toBeInTheDocument()
    })
  })

  describe('样式', () => {
    it('用户消息应用正确的 CSS 类', () => {
      const message = createMessage({ role: 'user' })
      const { container } = render(<ChatMessage message={message} />)

      const messageElement = container.querySelector('.message-user')
      expect(messageElement).toBeInTheDocument()
    })

    it('助手消息应用正确的 CSS 类', () => {
      const message = createMessage({ role: 'assistant' })
      const { container } = render(<ChatMessage message={message} />)

      const messageElement = container.querySelector('.message-assistant')
      expect(messageElement).toBeInTheDocument()
    })

    it('用户消息右对齐', () => {
      const message = createMessage({ role: 'user' })
      const { container } = render(<ChatMessage message={message} />)

      const wrapperElement = container.firstChild as HTMLElement
      expect(wrapperElement.className).toContain('justify-end')
    })

    it('助手消息左对齐', () => {
      const message = createMessage({ role: 'assistant' })
      const { container } = render(<ChatMessage message={message} />)

      const wrapperElement = container.firstChild as HTMLElement
      expect(wrapperElement.className).toContain('justify-start')
    })
  })

  describe('代码块格式化', () => {
    it('渲染简单代码块', () => {
      const message = createMessage({
        content: '这是代码：\n```\nconst x = 1\n```',
      })
      const { container } = render(<ChatMessage message={message} />)

      const codeBlock = container.querySelector('pre')
      expect(codeBlock).toBeInTheDocument()
      expect(codeBlock?.textContent).toContain('const x = 1')
    })

    it('渲染带语言标识的代码块', () => {
      const message = createMessage({
        content: '```javascript\nconst x = 1\n```',
      })
      const { container } = render(<ChatMessage message={message} />)

      const codeBlock = container.querySelector('pre')
      expect(codeBlock).toBeInTheDocument()
      expect(screen.getByText('javascript')).toBeInTheDocument()
      expect(codeBlock?.textContent).toContain('const x = 1')
    })

    it('渲染多个代码块', () => {
      const message = createMessage({
        content: '第一个：```js\ncode1\n```\n第二个：```py\ncode2\n```',
      })
      const { container } = render(<ChatMessage message={message} />)

      const codeBlocks = container.querySelectorAll('pre')
      expect(codeBlocks).toHaveLength(2)
      expect(screen.getByText('js')).toBeInTheDocument()
      expect(screen.getByText('py')).toBeInTheDocument()
    })

    it('混合文本和代码块', () => {
      const message = createMessage({
        content: '前置文本```code\ntest\n```后置文本',
      })
      render(<ChatMessage message={message} />)

      expect(screen.getByText('前置文本')).toBeInTheDocument()
      expect(screen.getByText('test')).toBeInTheDocument()
      expect(screen.getByText('后置文本')).toBeInTheDocument()
    })
  })

  describe('边缘情况', () => {
    it('渲染空消息', () => {
      const message = createMessage({ content: '' })
      const { container } = render(<ChatMessage message={message} />)

      const messageElement = container.querySelector('.message-bubble')
      expect(messageElement).toBeInTheDocument()
    })

    it('渲染包含换行的消息', () => {
      const message = createMessage({
        content: '第一行\n第二行\n第三行',
      })
      const { container } = render(<ChatMessage message={message} />)

      const contentElement = container.querySelector('.whitespace-pre-wrap')
      expect(contentElement?.textContent).toContain('第一行')
      expect(contentElement?.textContent).toContain('第二行')
      expect(contentElement?.textContent).toContain('第三行')
    })

    it('渲染特殊字符', () => {
      const message = createMessage({
        content: '特殊字符：<>&"\'',
      })
      render(<ChatMessage message={message} />)

      expect(screen.getByText(/特殊字符/)).toBeInTheDocument()
    })

    it('渲染长消息', () => {
      const longContent = 'A'.repeat(1000)
      const message = createMessage({ content: longContent })
      const { container } = render(<ChatMessage message={message} />)

      const messageElement = container.querySelector('.message-bubble')
      expect(messageElement?.textContent).toContain('AAA')
      expect(messageElement?.textContent?.length).toBeGreaterThan(500)
    })
  })

  describe('不同角色', () => {
    it('渲染系统消息', () => {
      const message = createMessage({
        role: 'system',
        content: 'System notification',
      })
      render(<ChatMessage message={message} />)

      expect(screen.getByText('System notification')).toBeInTheDocument()
    })
  })

  describe('时间格式化', () => {
    it('正确格式化上午时间', () => {
      const message = createMessage({
        timestamp: new Date('2024-01-01T09:15:00'),
      })
      render(<ChatMessage message={message} />)

      expect(screen.getByText(/09:15/)).toBeInTheDocument()
    })

    it('正确格式化下午时间', () => {
      const message = createMessage({
        timestamp: new Date('2024-01-01T15:45:00'),
      })
      render(<ChatMessage message={message} />)

      expect(screen.getByText(/15:45/)).toBeInTheDocument()
    })

    it('正确格式化午夜时间', () => {
      const message = createMessage({
        timestamp: new Date('2024-01-01T00:00:00'),
      })
      render(<ChatMessage message={message} />)

      expect(screen.getByText(/00:00/)).toBeInTheDocument()
    })
  })
})
