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

export type AIProvider = 'ollama' | 'openai' | 'claude'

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
  defaultProvider?: AIProvider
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
