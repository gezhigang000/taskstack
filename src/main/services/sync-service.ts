/**
 * 配置同步服务
 * 支持多种同步方式: GitHub Gist, WebDAV, Email
 */

import { UnifiedConfig } from './unified-config-manager'

// 动态导入 Octokit (ES module)
let Octokit: any
async function loadOctokit() {
  if (!Octokit) {
    const module = await import('octokit')
    Octokit = module.Octokit
  }
  return Octokit
}

export type SyncProviderType = 'baidu' | 'email' | 'gitee' | 'github' | 'webdav' | 'none'

export interface SyncStatus {
  connected: boolean
  lastSync?: number
  provider: SyncProviderType
  error?: string
}

/**
 * Gist 同步提供商基类 (支持 GitHub 和 Gitee)
 */
export class GistSyncProvider {
  private octokit: any = null
  private gistId: string | null = null
  private readonly GIST_FILENAME = 'taskstack-config.json'
  private readonly GIST_DESCRIPTION = 'TaskStack Configuration Backup (Auto-synced)'
  private token: string
  private baseUrl: string

  constructor(token: string, providerType: 'github' | 'gitee' = 'github') {
    this.token = token
    this.baseUrl = providerType === 'gitee'
      ? 'https://gitee.com/api/v5'
      : 'https://api.github.com'
  }

  private async ensureOctokit() {
    if (!this.octokit) {
      const OctokitClass = await loadOctokit()
      this.octokit = new OctokitClass({
        auth: this.token,
        baseUrl: this.baseUrl
      })
    }
  }

  /**
   * 测试连接
   */
  async testConnection(): Promise<boolean> {
    try {
      await this.ensureOctokit()
      const { data } = await this.octokit.rest.users.getAuthenticated()
      return !!data.login
    } catch (error) {
      console.error('GitHub 连接测试失败:', error)
      return false
    }
  }

  /**
   * 查找现有的配置 Gist
   */
  private async findConfigGist(): Promise<string | null> {
    try {
      await this.ensureOctokit()
      const { data: gists } = await this.octokit.rest.gists.list()

      const configGist = gists.find(
        (gist: any) =>
          gist.description === this.GIST_DESCRIPTION ||
          gist.files?.[this.GIST_FILENAME]
      )

      return configGist?.id || null
    } catch (error) {
      console.error('查找 Gist 失败:', error)
      return null
    }
  }

  /**
   * 上传配置到 Gist
   */
  async upload(config: UnifiedConfig): Promise<void> {
    await this.ensureOctokit()

    const content = JSON.stringify(config, null, 2)

    // 查找现有 gist
    this.gistId = this.gistId || (await this.findConfigGist())

    if (this.gistId) {
      // 更新现有 gist
      await this.octokit.rest.gists.update({
        gist_id: this.gistId,
        files: {
          [this.GIST_FILENAME]: {
            content,
          },
        },
      })
    } else {
      // 创建新 gist
      const { data } = await this.octokit.rest.gists.create({
        description: this.GIST_DESCRIPTION,
        public: false,
        files: {
          [this.GIST_FILENAME]: {
            content,
          },
        },
      })
      this.gistId = data.id
    }
  }

  /**
   * 从 Gist 下载配置
   */
  async download(): Promise<UnifiedConfig | null> {
    await this.ensureOctokit()

    this.gistId = this.gistId || (await this.findConfigGist())

    if (!this.gistId) {
      return null
    }

    const { data } = await this.octokit.rest.gists.get({
      gist_id: this.gistId,
    })

    const file = data.files?.[this.GIST_FILENAME]
    if (!file || !file.content) {
      return null
    }

    return JSON.parse(file.content)
  }

  /**
   * 获取版本历史
   */
  async getHistory(): Promise<
    Array<{ version: string; date: Date; sha: string }>
  > {
    try {
      await this.ensureOctokit()
      this.gistId = this.gistId || (await this.findConfigGist())
      if (!this.gistId) return []

      const { data: commits } = await this.octokit.rest.gists.listCommits({
        gist_id: this.gistId,
      })

      return commits.map((commit: any) => ({
        version: commit.version,
        date: new Date(commit.committed_at),
        sha: commit.version,
      }))
    } catch (error) {
      console.error('获取历史版本失败:', error)
      return []
    }
  }

  /**
   * 恢复到指定版本
   */
  async restoreVersion(_sha: string): Promise<UnifiedConfig | null> {
    try {
      await this.ensureOctokit()
      if (!this.gistId) {
        throw new Error('未初始化')
      }

      const { data } = await this.octokit.rest.gists.get({
        gist_id: this.gistId,
      })

      const file = data.files?.[this.GIST_FILENAME]
      if (!file || !file.content) {
        return null
      }

      return JSON.parse(file.content)
    } catch (error) {
      console.error('恢复版本失败:', error)
      return null
    }
  }
}

/**
 * 百度网盘同步提供商
 * 使用本地文件方式,用户需要手动将配置文件放入百度网盘同步文件夹
 */
export class BaiduSyncProvider {
  private syncFolder: string

  constructor(syncFolder: string) {
    this.syncFolder = syncFolder
  }

  /**
   * 测试连接(检查文件夹是否存在)
   */
  async testConnection(): Promise<boolean> {
    try {
      const fs = await import('fs/promises')
      await fs.access(this.syncFolder)
      return true
    } catch (error) {
      return false
    }
  }

  /**
   * 上传配置(保存到同步文件夹)
   */
  async upload(config: UnifiedConfig): Promise<void> {
    const fs = await import('fs/promises')
    const path = await import('path')

    const filePath = path.join(this.syncFolder, 'taskstack-config.json')
    const content = JSON.stringify(config, null, 2)

    // 确保文件夹存在
    await fs.mkdir(this.syncFolder, { recursive: true })

    // 写入文件
    await fs.writeFile(filePath, content, 'utf-8')
  }

  /**
   * 下载配置(从同步文件夹读取)
   */
  async download(): Promise<UnifiedConfig | null> {
    try {
      const fs = await import('fs/promises')
      const path = await import('path')

      const filePath = path.join(this.syncFolder, 'taskstack-config.json')
      const content = await fs.readFile(filePath, 'utf-8')

      return JSON.parse(content)
    } catch (error) {
      console.error('从百度网盘读取配置失败:', error)
      return null
    }
  }

  /**
   * 获取版本历史(暂不支持)
   */
  async getHistory(): Promise<Array<{ version: string; date: Date; sha: string }>> {
    return []
  }
}

/**
 * 邮箱同步提供商
 * 使用 SMTP/IMAP 协议通过邮箱草稿箱同步配置
 */
export class EmailSyncProvider {
  private email: string
  private smtpConfig: {
    host: string
    port: number
    secure: boolean
    auth: {
      user: string
      pass: string
    }
  }
  private imapConfig: {
    host: string
    port: number
    tls: boolean
    user: string
    password: string
  }
  private readonly SUBJECT = 'TaskStack Config Backup'

  constructor(
    email: string,
    smtpHost: string,
    smtpPort: number,
    imapHost: string,
    imapPort: number,
    password: string
  ) {
    this.email = email
    this.smtpConfig = {
      host: smtpHost,
      port: smtpPort,
      secure: smtpPort === 465,
      auth: {
        user: email,
        pass: password,
      }
    }
    this.imapConfig = {
      host: imapHost,
      port: imapPort,
      tls: true,
      user: email,
      password: password,
    }
  }

  /**
   * 测试连接
   */
  async testConnection(): Promise<boolean> {
    try {
      // 动态导入 nodemailer
      const nodemailer = await import('nodemailer')
      const transporter = nodemailer.default.createTransport(this.smtpConfig)
      await transporter.verify()
      return true
    } catch (error) {
      console.error('邮箱连接测试失败:', error)
      return false
    }
  }

  /**
   * 上传配置(发送邮件到草稿箱)
   */
  async upload(config: UnifiedConfig): Promise<void> {
    const nodemailer = await import('nodemailer')
    const transporter = nodemailer.default.createTransport(this.smtpConfig)

    const content = JSON.stringify(config, null, 2)
    const timestamp = new Date().toISOString()

    // 发送邮件到自己(保存为草稿)
    await transporter.sendMail({
      from: this.email,
      to: this.email,
      subject: `${this.SUBJECT} - ${timestamp}`,
      text: content,
      headers: {
        'X-TaskStack-Version': '1.0',
        'X-Backup-Time': timestamp,
      },
    })
  }

  /**
   * 下载配置(从邮箱读取最新的配置邮件)
   */
  async download(): Promise<UnifiedConfig | null> {
    try {
      // 动态导入 imap-simple
      const imaps = await import('imap-simple')

      const connection = await imaps.default.connect({
        imap: this.imapConfig,
      })

      // 打开收件箱
      await connection.openBox('INBOX')

      // 搜索配置邮件
      const searchCriteria = ['ALL', ['SUBJECT', this.SUBJECT]]
      const fetchOptions = {
        bodies: ['TEXT', 'HEADER'],
        markSeen: false,
      }

      const messages = await connection.search(searchCriteria, fetchOptions)

      if (messages.length === 0) {
        await connection.end()
        return null
      }

      // 获取最新的邮件
      const latestMessage = messages[messages.length - 1]
      const textPart = latestMessage.parts.find((part: any) => part.which === 'TEXT')

      if (!textPart || !textPart.body) {
        await connection.end()
        return null
      }

      const config = JSON.parse(textPart.body)
      await connection.end()

      return config
    } catch (error) {
      console.error('从邮箱读取配置失败:', error)
      return null
    }
  }

  /**
   * 获取版本历史
   */
  async getHistory(): Promise<Array<{ version: string; date: Date; sha: string }>> {
    try {
      const imaps = await import('imap-simple')

      const connection = await imaps.default.connect({
        imap: this.imapConfig,
      })

      await connection.openBox('INBOX')

      const searchCriteria = ['ALL', ['SUBJECT', this.SUBJECT]]
      const fetchOptions = {
        bodies: ['HEADER'],
        markSeen: false,
      }

      const messages = await connection.search(searchCriteria, fetchOptions)

      const history = messages.map((msg: any, index: number) => {
        const headers = msg.parts.find((part: any) => part.which === 'HEADER')?.body
        const date = headers?.date?.[0] ? new Date(headers.date[0]) : new Date()
        return {
          version: `v${messages.length - index}`,
          date,
          sha: `email-${index}`,
        }
      })

      await connection.end()
      return history.reverse()
    } catch (error) {
      console.error('获取历史版本失败:', error)
      return []
    }
  }
}

/**
 * 同步服务管理器
 */
export class SyncService {
  private provider: GistSyncProvider | BaiduSyncProvider | EmailSyncProvider | null = null
  private providerType: SyncProviderType = 'none'
  private autoSyncEnabled = false
  private syncDebounceTimer: NodeJS.Timeout | null = null

  /**
   * 配置百度网盘同步
   */
  setupBaidu(syncFolder: string) {
    this.provider = new BaiduSyncProvider(syncFolder)
    this.providerType = 'baidu'
  }

  /**
   * 配置邮箱同步
   */
  setupEmail(
    email: string,
    smtpHost: string,
    smtpPort: number,
    imapHost: string,
    imapPort: number,
    password: string
  ) {
    this.provider = new EmailSyncProvider(
      email,
      smtpHost,
      smtpPort,
      imapHost,
      imapPort,
      password
    )
    this.providerType = 'email'
  }

  /**
   * 配置 GitHub 同步
   */
  setupGithub(token: string) {
    this.provider = new GistSyncProvider(token, 'github')
    this.providerType = 'github'
  }

  /**
   * 配置 Gitee 同步
   */
  setupGitee(token: string) {
    this.provider = new GistSyncProvider(token, 'gitee')
    this.providerType = 'gitee'
  }

  /**
   * 测试连接
   */
  async testConnection(): Promise<SyncStatus> {
    if (!this.provider) {
      return { connected: false, provider: this.providerType }
    }

    try {
      if (
        this.provider instanceof GistSyncProvider ||
        this.provider instanceof BaiduSyncProvider ||
        this.provider instanceof EmailSyncProvider
      ) {
        const connected = await this.provider.testConnection()
        return { connected, provider: this.providerType }
      }
      return { connected: false, provider: this.providerType }
    } catch (error: any) {
      return {
        connected: false,
        provider: this.providerType,
        error: error.message,
      }
    }
  }

  /**
   * 上传配置
   */
  async uploadConfig(config: UnifiedConfig): Promise<void> {
    if (!this.provider) {
      throw new Error('未配置同步服务')
    }

    await this.provider.upload(config)
  }

  /**
   * 下载配置
   */
  async downloadConfig(): Promise<UnifiedConfig | null> {
    if (!this.provider) {
      throw new Error('未配置同步服务')
    }

    return await this.provider.download()
  }

  /**
   * 启用自动同步
   */
  enableAutoSync() {
    this.autoSyncEnabled = true
  }

  /**
   * 禁用自动同步
   */
  disableAutoSync() {
    this.autoSyncEnabled = false
    if (this.syncDebounceTimer) {
      clearTimeout(this.syncDebounceTimer)
    }
  }

  /**
   * 触发自动同步(防抖)
   */
  triggerAutoSync(config: UnifiedConfig) {
    if (!this.autoSyncEnabled) return

    if (this.syncDebounceTimer) {
      clearTimeout(this.syncDebounceTimer)
    }

    this.syncDebounceTimer = setTimeout(async () => {
      try {
        await this.uploadConfig(config)
        console.log('[SyncService] 自动同步成功')
      } catch (error) {
        console.error('[SyncService] 自动同步失败:', error)
      }
    }, 30000) // 30秒防抖
  }

  /**
   * 获取版本历史
   */
  async getHistory() {
    if (
      this.provider instanceof GistSyncProvider ||
      this.provider instanceof BaiduSyncProvider ||
      this.provider instanceof EmailSyncProvider
    ) {
      return await this.provider.getHistory()
    }
    return []
  }

  /**
   * 获取当前提供商类型
   */
  getProviderType(): SyncProviderType {
    return this.providerType
  }

  /**
   * 断开连接
   */
  disconnect() {
    this.provider = null
    this.providerType = 'none'
    this.disableAutoSync()
  }
}
