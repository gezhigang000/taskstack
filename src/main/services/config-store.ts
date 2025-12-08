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

  // 导出配置到JSON文件
  async exportConfig(filePath: string): Promise<void> {
    const fs = await import('fs/promises')
    const config = this.getAll()
    await fs.writeFile(filePath, JSON.stringify(config, null, 2), 'utf-8')
  }

  // 从JSON文件导入配置
  async importConfig(filePath: string): Promise<void> {
    const fs = await import('fs/promises')
    const content = await fs.readFile(filePath, 'utf-8')
    const config = JSON.parse(content) as ConfigSchema

    // 合并导入的配置(保留当前未在导入文件中的配置)
    this.store.store = { ...this.store.store, ...config }
  }

  // 获取配置文件路径
  getConfigPath(): string {
    return this.store.path
  }
}
