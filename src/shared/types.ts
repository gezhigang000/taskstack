/**
 * 共享类型定义
 * 主进程和渲染进程共用
 */

// AI 相关类型
export interface Message {
  role: 'user' | 'assistant' | 'system'
  content: string
}

export interface ChatOptions {
  provider?: AIProvider
  model?: string
  temperature?: number
  maxTokens?: number
}

export type AIProvider = 'ollama' | 'openai' | 'claude' | 'qwen' | 'deepseek' | 'custom'

// 自定义 AI 配置支持的提供商
export type CustomAIProvider = 'anthropic' | 'openai' | 'ollama' | 'qwen' | 'deepseek' | 'other'

// 自定义 AI 配置接口
export interface CustomAIConfig {
  id: string
  name: string
  provider: CustomAIProvider
  apiKey: string
  modelId: string
  baseUrl: string
  enabled: boolean
  createdAt: number
  updatedAt: number
}

// 配置类型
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
  defaultCustomConfigId?: string  // 当 defaultProvider 为 'custom' 时使用
  customConfigs?: CustomAIConfig[]
}

export interface UIConfig {
  theme: 'light' | 'dark' | 'system'
  language: string
  fontSize: number
}

export interface FeatureFlags {
  enableLocalModels: boolean
  enableCloudModels: boolean
  smartRouting: boolean
}

// 应用状态
export interface AppState {
  isInitialized: boolean
  ollamaStatus: 'checking' | 'online' | 'offline'
  activeProvider: AIProvider | null
}

// API 凭据类型
export interface ApiCredential {
  id: string
  name: string
  type: 'bearer' | 'basic' | 'api-key' | 'oauth'
  metadata?: {
    baseUrl?: string
    headers?: Record<string, string>
    description?: string
  }
  createdAt: number
  lastUsedAt?: number
}
