/**
 * API 凭据管理器
 * 使用 Electron safeStorage 进行硬件加密，通过 electron-store 持久化存储
 */

import { safeStorage } from 'electron'
import Store from 'electron-store'

/**
 * API 凭据接口
 */
export interface ApiCredential {
  id: string
  name: string // 用户定义的凭据名称，如 "OpenWeather API"
  type: 'bearer' | 'basic' | 'api-key' | 'oauth' // 认证类型
  encryptedValue: string // 加密后的凭据值
  metadata?: {
    baseUrl?: string // API 基础 URL
    headers?: Record<string, string> // 额外的请求头
    description?: string // 凭据描述
  }
  createdAt: number // 创建时间戳
  lastUsedAt?: number // 最后使用时间戳
}

/**
 * 存储在 electron-store 中的凭据数据
 */
interface StoredCredential extends Omit<ApiCredential, 'encryptedValue'> {
  encryptedValue: Buffer // electron-store 中存储为 Buffer
}

/**
 * 凭据管理器类
 */
export class CredentialManager {
  private store: Store<{ credentials: StoredCredential[] }>

  constructor() {
    this.store = new Store<{ credentials: StoredCredential[] }>({
      name: 'credentials',
      encryptionKey: 'taskstack-credentials-v1',
      defaults: {
        credentials: [] as StoredCredential[],
      },
    })
  }

  /**
   * 保存新凭据
   */
  async saveCredential(credential: {
    name: string
    type: 'bearer' | 'basic' | 'api-key' | 'oauth'
    value: string
    metadata?: {
      baseUrl?: string
      headers?: Record<string, string>
      description?: string
    }
  }): Promise<string> {
    // 检查 safeStorage 是否可用
    if (!safeStorage.isEncryptionAvailable()) {
      throw new Error('系统不支持凭据加密，请确保系统密钥链可用')
    }

    // 生成唯一 ID
    const id = `cred_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`

    // 加密凭据值
    const encryptedValue = safeStorage.encryptString(credential.value)

    // 创建凭据对象
    const newCredential: StoredCredential = {
      id,
      name: credential.name,
      type: credential.type,
      encryptedValue,
      metadata: credential.metadata,
      createdAt: Date.now(),
    }

    // 保存到 store
    const credentials = this.store.get('credentials')
    credentials.push(newCredential)
    this.store.set('credentials', credentials)

    return id
  }

  /**
   * 获取凭据（解密）
   */
  async getCredential(id: string): Promise<string | null> {
    const credentials = this.store.get('credentials')
    const credential = credentials.find((c) => c.id === id)

    if (!credential) {
      return null
    }

    // 解密凭据值
    try {
      const decryptedValue = safeStorage.decryptString(credential.encryptedValue)

      // 更新最后使用时间
      credential.lastUsedAt = Date.now()
      this.store.set('credentials', credentials)

      return decryptedValue
    } catch (error) {
      console.error('解密凭据失败:', error)
      throw new Error('凭据解密失败，可能已损坏')
    }
  }

  /**
   * 列出所有凭据（不含实际值）
   */
  listCredentials(): Omit<ApiCredential, 'encryptedValue'>[] {
    const credentials = this.store.get('credentials')
    return credentials.map(({ encryptedValue, ...rest }) => rest)
  }

  /**
   * 删除凭据
   */
  deleteCredential(id: string): boolean {
    const credentials = this.store.get('credentials')
    const index = credentials.findIndex((c) => c.id === id)

    if (index === -1) {
      return false
    }

    credentials.splice(index, 1)
    this.store.set('credentials', credentials)
    return true
  }

  /**
   * 更新凭据元数据（不改变加密值）
   */
  updateMetadata(
    id: string,
    metadata: {
      name?: string
      baseUrl?: string
      headers?: Record<string, string>
      description?: string
    },
  ): boolean {
    const credentials = this.store.get('credentials')
    const credential = credentials.find((c) => c.id === id)

    if (!credential) {
      return false
    }

    if (metadata.name) credential.name = metadata.name
    if (metadata.baseUrl || metadata.headers || metadata.description) {
      credential.metadata = {
        ...credential.metadata,
        ...metadata,
      }
    }

    this.store.set('credentials', credentials)
    return true
  }

  /**
   * 更新凭据值（重新加密）
   */
  async updateValue(id: string, newValue: string): Promise<boolean> {
    if (!safeStorage.isEncryptionAvailable()) {
      throw new Error('系统不支持凭据加密')
    }

    const credentials = this.store.get('credentials')
    const credential = credentials.find((c) => c.id === id)

    if (!credential) {
      return false
    }

    // 重新加密
    credential.encryptedValue = safeStorage.encryptString(newValue)
    this.store.set('credentials', credentials)
    return true
  }

  /**
   * 导出所有凭据（包含加密值，用于跨设备迁移）
   */
  exportAll(): any {
    const credentials = this.store.get('credentials')
    // 将 Buffer 转换为 base64 字符串以便 JSON 序列化
    return credentials.map((cred) => ({
      ...cred,
      encryptedValue: cred.encryptedValue.toString('base64'),
    }))
  }

  /**
   * 导入凭据（从导出的数据）
   */
  importAll(data: any[]): void {
    if (!Array.isArray(data)) {
      throw new Error('导入数据格式错误')
    }

    const credentials = this.store.get('credentials')

    for (const item of data) {
      // 将 base64 字符串转换回 Buffer
      const encryptedValue = Buffer.from(item.encryptedValue, 'base64')

      // 检查是否已存在同名凭据
      const existing = credentials.find((c) => c.name === item.name)

      if (existing) {
        // 更新现有凭据
        existing.encryptedValue = encryptedValue
        existing.type = item.type
        existing.metadata = item.metadata
      } else {
        // 添加新凭据
        const newCredential: StoredCredential = {
          id: item.id || `cred_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`,
          name: item.name,
          type: item.type,
          encryptedValue,
          metadata: item.metadata,
          createdAt: item.createdAt || Date.now(),
          lastUsedAt: item.lastUsedAt,
        }
        credentials.push(newCredential)
      }
    }

    this.store.set('credentials', credentials)
  }

  /**
   * 获取凭据配置文件路径
   */
  getStorePath(): string {
    return this.store.path
  }
}
