import { ConfigStore } from './config-store'
import { ToolManager } from './tool-manager'
import { IntegrationManager } from './integration-manager'
import { CredentialManager } from './credential-manager'
import * as fs from 'fs/promises'
import * as path from 'path'
import { app } from 'electron'

/**
 * 统一配置数据结构
 */
export interface UnifiedConfig {
  version: string
  exportedAt: number
  ai: any // AI配置
  ui: any // UI配置
  features: any // 功能配置
  tools: any[] // 工具配置
  integrations: any[] // 集成配置
  credentials?: any // 凭证配置(可选,因为包含敏感信息)
}

/**
 * 统一配置管理器
 * 整合所有配置到一个JSON文件,方便跨设备迁移
 */
export class UnifiedConfigManager {
  constructor(
    private configStore: ConfigStore,
    private toolManager: ToolManager,
    private integrationManager: IntegrationManager,
    private credentialManager: CredentialManager
  ) {}

  /**
   * 导出所有配置到JSON文件
   * @param filePath 导出文件路径
   * @param includeCredentials 是否包含凭证(API密钥等敏感信息)
   */
  async exportAllConfig(filePath: string, includeCredentials: boolean = false): Promise<void> {
    const config = this.configStore.getAll()
    const tools = this.toolManager.listTools()
    const integrations = this.integrationManager.listIntegrations()

    const unifiedConfig: UnifiedConfig = {
      version: '1.0.0',
      exportedAt: Date.now(),
      ai: config.ai,
      ui: config.ui,
      features: config.features,
      tools,
      integrations,
    }

    // 如果需要包含凭证
    if (includeCredentials) {
      unifiedConfig.credentials = this.credentialManager.exportAll()
    }

    await fs.writeFile(filePath, JSON.stringify(unifiedConfig, null, 2), 'utf-8')
  }

  /**
   * 从JSON文件导入所有配置
   * @param filePath 导入文件路径
   * @param importCredentials 是否导入凭证
   */
  async importAllConfig(filePath: string, importCredentials: boolean = false): Promise<void> {
    const content = await fs.readFile(filePath, 'utf-8')
    const unifiedConfig = JSON.parse(content) as UnifiedConfig

    // 导入AI配置
    if (unifiedConfig.ai) {
      this.configStore.set('ai', unifiedConfig.ai)
    }

    // 导入UI配置
    if (unifiedConfig.ui) {
      this.configStore.set('ui', unifiedConfig.ui)
    }

    // 导入功能配置
    if (unifiedConfig.features) {
      this.configStore.set('features', unifiedConfig.features)
    }

    // 导入工具配置
    if (unifiedConfig.tools && Array.isArray(unifiedConfig.tools)) {
      for (const tool of unifiedConfig.tools) {
        // 检查工具是否已存在
        const existing = this.toolManager.getTool(tool.id)
        if (existing) {
          this.toolManager.updateTool(tool.id, tool)
        } else {
          // 移除id让系统重新生成,避免ID冲突
          const { id, createdAt, updatedAt, ...toolData } = tool
          this.toolManager.createTool(toolData)
        }
      }
    }

    // 导入集成配置
    if (unifiedConfig.integrations && Array.isArray(unifiedConfig.integrations)) {
      for (const integration of unifiedConfig.integrations) {
        const existing = this.integrationManager.getIntegration(integration.id)
        if (existing) {
          this.integrationManager.updateIntegration(integration.id, integration)
        } else {
          const { id, createdAt, updatedAt, ...integrationData } = integration
          this.integrationManager.createIntegration(integrationData)
        }
      }
    }

    // 导入凭证(如果文件中包含且用户选择导入)
    if (importCredentials && unifiedConfig.credentials) {
      this.credentialManager.importAll(unifiedConfig.credentials)
    }
  }

  /**
   * 获取默认配置导出路径
   */
  getDefaultExportPath(): string {
    const downloadsPath = app.getPath('downloads')
    const timestamp = new Date().toISOString().replace(/[:.]/g, '-').slice(0, 19)
    return path.join(downloadsPath, `taskstack-config-${timestamp}.json`)
  }

  /**
   * 获取所有配置文件的路径信息
   */
  getConfigPaths(): {
    config: string
    tools: string
    integrations: string
    credentials: string
    userData: string
  } {
    return {
      config: this.configStore.getConfigPath(),
      tools: this.toolManager.getStorePath(),
      integrations: this.integrationManager.getStorePath(),
      credentials: this.credentialManager.getStorePath(),
      userData: app.getPath('userData'),
    }
  }
}
