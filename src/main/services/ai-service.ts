import Anthropic from '@anthropic-ai/sdk'
import OpenAI from 'openai'
import { Ollama } from 'ollama'

export interface Message {
  role: 'user' | 'assistant' | 'system'
  content: string
}

export type AIProvider = 'ollama' | 'openai' | 'claude' | 'qwen' | 'deepseek'

export interface ChatOptions {
  provider?: AIProvider
  model?: string
  temperature?: number
  maxTokens?: number
}

export interface AIConfig {
  ollama?: {
    baseUrl?: string
    defaultModel?: string
  }
  openai?: {
    apiKey?: string
    baseUrl?: string
    defaultModel?: string
  }
  claude?: {
    apiKey?: string
    defaultModel?: string
  }
  qwen?: {
    apiKey?: string
    defaultModel?: string
  }
  deepseek?: {
    apiKey?: string
    defaultModel?: string
  }
  defaultProvider?: AIProvider
}

/**
 * AI 服务层 - TaskStack 的核心
 *
 * 设计理念：AI-Native
 * - 本地模型优先：快速响应，隐私保护
 * - 云端模型增强：复杂任务，高质量输出
 * - 智能路由：根据任务自动选择最合适的模型
 */
export class AIService {
  private ollama: Ollama | null = null
  private openai: OpenAI | null = null
  private claude: Anthropic | null = null
  private qwen: OpenAI | null = null
  private deepseek: OpenAI | null = null
  private config: AIConfig

  constructor(config: AIConfig) {
    this.config = config
    this.initProviders()
  }

  private initProviders() {
    // 初始化 Ollama (本地模型)
    this.ollama = new Ollama({
      host: this.config.ollama?.baseUrl || 'http://127.0.0.1:11434',
    })

    // 初始化 OpenAI
    if (this.config.openai?.apiKey) {
      this.openai = new OpenAI({
        apiKey: this.config.openai.apiKey,
        baseURL: this.config.openai.baseUrl,
      })
    }

    // 初始化 Claude
    if (this.config.claude?.apiKey) {
      this.claude = new Anthropic({
        apiKey: this.config.claude.apiKey,
      })
    }

    // 初始化通义千问 (兼容 OpenAI API)
    if (this.config.qwen?.apiKey) {
      this.qwen = new OpenAI({
        apiKey: this.config.qwen.apiKey,
        baseURL: 'https://dashscope.aliyuncs.com/compatible-mode/v1',
      })
    }

    // 初始化 DeepSeek (兼容 OpenAI API)
    if (this.config.deepseek?.apiKey) {
      this.deepseek = new OpenAI({
        apiKey: this.config.deepseek.apiKey,
        baseURL: 'https://api.deepseek.com',
      })
    }
  }

  /**
   * 检查 Ollama 是否可用
   */
  async checkOllamaAvailable(): Promise<boolean> {
    if (!this.ollama) return false
    try {
      await this.ollama.list()
      return true
    } catch {
      return false
    }
  }

  /**
   * 列出本地可用模型
   */
  async listLocalModels(): Promise<string[]> {
    if (!this.ollama) return []
    try {
      const response = await this.ollama.list()
      return response.models.map(m => m.name)
    } catch {
      return []
    }
  }

  /**
   * 非流式对话
   */
  async chat(messages: Message[], options: ChatOptions = {}): Promise<string> {
    const provider = options.provider || this.config.defaultProvider || 'ollama'

    switch (provider) {
      case 'ollama':
        return this.chatWithOllama(messages, options)
      case 'openai':
        return this.chatWithOpenAI(messages, options)
      case 'claude':
        return this.chatWithClaude(messages, options)
      case 'qwen':
        return this.chatWithQwen(messages, options)
      case 'deepseek':
        return this.chatWithDeepSeek(messages, options)
      default:
        throw new Error(`Unknown provider: ${provider}`)
    }
  }

  /**
   * 流式对话
   */
  async *streamChat(
    messages: Message[],
    options: ChatOptions = {}
  ): AsyncGenerator<string> {
    const provider = options.provider || this.config.defaultProvider || 'ollama'

    switch (provider) {
      case 'ollama':
        yield* this.streamWithOllama(messages, options)
        break
      case 'openai':
        yield* this.streamWithOpenAI(messages, options)
        break
      case 'claude':
        yield* this.streamWithClaude(messages, options)
        break
      case 'qwen':
        yield* this.streamWithQwen(messages, options)
        break
      case 'deepseek':
        yield* this.streamWithDeepSeek(messages, options)
        break
      default:
        throw new Error(`Unknown provider: ${provider}`)
    }
  }

  // Ollama 实现
  private async chatWithOllama(
    messages: Message[],
    options: ChatOptions
  ): Promise<string> {
    if (!this.ollama) throw new Error('Ollama not available')

    const response = await this.ollama.chat({
      model: options.model || this.config.ollama?.defaultModel || 'llama3.2',
      messages: messages.map(m => ({
        role: m.role,
        content: m.content,
      })),
      options: {
        temperature: options.temperature ?? 0.7,
      },
    })

    return response.message.content
  }

  private async *streamWithOllama(
    messages: Message[],
    options: ChatOptions
  ): AsyncGenerator<string> {
    if (!this.ollama) throw new Error('Ollama not available')

    const response = await this.ollama.chat({
      model: options.model || this.config.ollama?.defaultModel || 'llama3.2',
      messages: messages.map(m => ({
        role: m.role,
        content: m.content,
      })),
      stream: true,
      options: {
        temperature: options.temperature ?? 0.7,
      },
    })

    for await (const chunk of response) {
      yield chunk.message.content
    }
  }

  // OpenAI 实现
  private async chatWithOpenAI(
    messages: Message[],
    options: ChatOptions
  ): Promise<string> {
    if (!this.openai) throw new Error('OpenAI not configured')

    const response = await this.openai.chat.completions.create({
      model: options.model || this.config.openai?.defaultModel || 'gpt-4o',
      messages: messages.map(m => ({
        role: m.role,
        content: m.content,
      })),
      temperature: options.temperature ?? 0.7,
      max_tokens: options.maxTokens,
    })

    return response.choices[0]?.message?.content || ''
  }

  private async *streamWithOpenAI(
    messages: Message[],
    options: ChatOptions
  ): AsyncGenerator<string> {
    if (!this.openai) throw new Error('OpenAI not configured')

    const stream = await this.openai.chat.completions.create({
      model: options.model || this.config.openai?.defaultModel || 'gpt-4o',
      messages: messages.map(m => ({
        role: m.role,
        content: m.content,
      })),
      temperature: options.temperature ?? 0.7,
      max_tokens: options.maxTokens,
      stream: true,
    })

    for await (const chunk of stream) {
      const content = chunk.choices[0]?.delta?.content
      if (content) yield content
    }
  }

  // Claude 实现
  private async chatWithClaude(
    messages: Message[],
    options: ChatOptions
  ): Promise<string> {
    if (!this.claude) throw new Error('Claude not configured')

    // 提取 system message
    const systemMessage = messages.find(m => m.role === 'system')
    const chatMessages = messages.filter(m => m.role !== 'system')

    const response = await this.claude.messages.create({
      model: options.model || this.config.claude?.defaultModel || 'claude-sonnet-4-20250514',
      max_tokens: options.maxTokens || 4096,
      system: systemMessage?.content,
      messages: chatMessages.map(m => ({
        role: m.role as 'user' | 'assistant',
        content: m.content,
      })),
    })

    const textBlock = response.content.find(block => block.type === 'text')
    return textBlock && 'text' in textBlock ? textBlock.text : ''
  }

  private async *streamWithClaude(
    messages: Message[],
    options: ChatOptions
  ): AsyncGenerator<string> {
    if (!this.claude) throw new Error('Claude not configured')

    const systemMessage = messages.find(m => m.role === 'system')
    const chatMessages = messages.filter(m => m.role !== 'system')

    const stream = this.claude.messages.stream({
      model: options.model || this.config.claude?.defaultModel || 'claude-sonnet-4-20250514',
      max_tokens: options.maxTokens || 4096,
      system: systemMessage?.content,
      messages: chatMessages.map(m => ({
        role: m.role as 'user' | 'assistant',
        content: m.content,
      })),
    })

    for await (const event of stream) {
      if (
        event.type === 'content_block_delta' &&
        event.delta.type === 'text_delta'
      ) {
        yield event.delta.text
      }
    }
  }

  // 通义千问实现 (兼容 OpenAI API)
  private async chatWithQwen(
    messages: Message[],
    options: ChatOptions
  ): Promise<string> {
    if (!this.qwen) throw new Error('通义千问未配置')

    const response = await this.qwen.chat.completions.create({
      model: options.model || this.config.qwen?.defaultModel || 'qwen-plus',
      messages: messages.map(m => ({
        role: m.role,
        content: m.content,
      })),
      temperature: options.temperature ?? 0.7,
      max_tokens: options.maxTokens,
    })

    return response.choices[0]?.message?.content || ''
  }

  private async *streamWithQwen(
    messages: Message[],
    options: ChatOptions
  ): AsyncGenerator<string> {
    if (!this.qwen) throw new Error('通义千问未配置')

    const stream = await this.qwen.chat.completions.create({
      model: options.model || this.config.qwen?.defaultModel || 'qwen-plus',
      messages: messages.map(m => ({
        role: m.role,
        content: m.content,
      })),
      temperature: options.temperature ?? 0.7,
      max_tokens: options.maxTokens,
      stream: true,
    })

    for await (const chunk of stream) {
      const content = chunk.choices[0]?.delta?.content
      if (content) yield content
    }
  }

  // DeepSeek 实现 (兼容 OpenAI API)
  private async chatWithDeepSeek(
    messages: Message[],
    options: ChatOptions
  ): Promise<string> {
    if (!this.deepseek) throw new Error('DeepSeek 未配置')

    const response = await this.deepseek.chat.completions.create({
      model: options.model || this.config.deepseek?.defaultModel || 'deepseek-chat',
      messages: messages.map(m => ({
        role: m.role,
        content: m.content,
      })),
      temperature: options.temperature ?? 0.7,
      max_tokens: options.maxTokens,
    })

    return response.choices[0]?.message?.content || ''
  }

  private async *streamWithDeepSeek(
    messages: Message[],
    options: ChatOptions
  ): AsyncGenerator<string> {
    if (!this.deepseek) throw new Error('DeepSeek 未配置')

    const stream = await this.deepseek.chat.completions.create({
      model: options.model || this.config.deepseek?.defaultModel || 'deepseek-chat',
      messages: messages.map(m => ({
        role: m.role,
        content: m.content,
      })),
      temperature: options.temperature ?? 0.7,
      max_tokens: options.maxTokens,
      stream: true,
    })

    for await (const chunk of stream) {
      const content = chunk.choices[0]?.delta?.content
      if (content) yield content
    }
  }

  /**
   * 智能路由 - 根据任务复杂度自动选择模型
   *
   * 简单任务 -> 本地模型 (快速、免费)
   * 复杂任务 -> 云端模型 (准确、强大)
   */
  async smartChat(
    messages: Message[],
    options: ChatOptions = {}
  ): Promise<string> {
    // 分析任务复杂度
    const lastMessage = messages[messages.length - 1]
    const complexity = this.analyzeComplexity(lastMessage.content)

    // 检查本地模型是否可用
    const ollamaAvailable = await this.checkOllamaAvailable()

    // 智能选择
    if (complexity === 'simple' && ollamaAvailable) {
      return this.chat(messages, { ...options, provider: 'ollama' })
    } else if (this.claude) {
      return this.chat(messages, { ...options, provider: 'claude' })
    } else if (this.openai) {
      return this.chat(messages, { ...options, provider: 'openai' })
    } else if (ollamaAvailable) {
      return this.chat(messages, { ...options, provider: 'ollama' })
    }

    throw new Error('No AI provider available')
  }

  private analyzeComplexity(content: string): 'simple' | 'medium' | 'complex' {
    // 简单的复杂度分析逻辑
    const wordCount = content.split(/\s+/).length
    const hasCode = /```[\s\S]*```/.test(content)
    const hasComplexKeywords = /分析|设计|优化|重构|架构|strategy|analyze|design/.test(content)

    if (wordCount > 200 || hasCode || hasComplexKeywords) {
      return 'complex'
    } else if (wordCount > 50) {
      return 'medium'
    }
    return 'simple'
  }
}
