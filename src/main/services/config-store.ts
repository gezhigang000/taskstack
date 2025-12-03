import Store from 'electron-store'

interface ConfigSchema {
  ai: {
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
    defaultProvider?: 'ollama' | 'openai' | 'claude'
  }
  ui: {
    theme: 'light' | 'dark' | 'system'
    language: string
    fontSize: number
  }
  features: {
    enableLocalModels: boolean
    enableCloudModels: boolean
    smartRouting: boolean
  }
}

const defaults: ConfigSchema = {
  ai: {
    ollama: {
      baseUrl: 'http://127.0.0.1:11434',
      defaultModel: 'llama3.2',
    },
    defaultProvider: 'ollama',
  },
  ui: {
    theme: 'dark',
    language: 'zh-CN',
    fontSize: 14,
  },
  features: {
    enableLocalModels: true,
    enableCloudModels: true,
    smartRouting: true,
  },
}

/**
 * 配置存储服务
 * 使用 electron-store 持久化配置
 */
export class ConfigStore {
  private store: Store<ConfigSchema>

  constructor() {
    this.store = new Store<ConfigSchema>({
      name: 'taskstack-config',
      defaults,
      encryptionKey: 'taskstack-secure-key', // 加密敏感配置
    })
  }

  get<K extends keyof ConfigSchema>(key: K): ConfigSchema[K]
  get(key: string): any {
    return this.store.get(key)
  }

  set<K extends keyof ConfigSchema>(key: K, value: ConfigSchema[K]): void
  set(key: string, value: any): void {
    this.store.set(key, value)
  }

  delete(key: keyof ConfigSchema): void {
    this.store.delete(key)
  }

  clear(): void {
    this.store.clear()
  }

  has(key: keyof ConfigSchema): boolean {
    return this.store.has(key)
  }

  // 获取所有配置
  getAll(): ConfigSchema {
    return this.store.store
  }

  // 重置为默认值
  reset(): void {
    this.store.store = defaults
  }
}
