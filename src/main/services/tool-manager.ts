/**
 * 工具模块管理器
 * 为 AI 对话提供外部数据获取能力
 */

import Store from 'electron-store'

/**
 * 工具类型
 */
export type ToolType = 'http' | 'connector' | 'script'

/**
 * HTTP 请求方法
 */
export type HttpMethod = 'GET' | 'POST' | 'PUT' | 'DELETE' | 'PATCH'

/**
 * HTTP 工具配置
 */
export interface HttpToolConfig {
  type: 'http'
  baseUrl: string
  method: HttpMethod
  headers?: Record<string, string>
  queryParams?: Record<string, string>
  bodyTemplate?: string // JSON 模板，支持 {{变量}} 占位符
  responseMapping?: {
    // 响应字段映射
    dataPath?: string // JSON path，如 "data.items"
    fields?: Record<string, string> // 字段映射 { "显示名": "json.path" }
  }
  timeout?: number // 超时时间（毫秒）
  credentialId?: string // 关联的凭据 ID
}

/**
 * 数据连接器配置（预留）
 */
export interface ConnectorToolConfig {
  type: 'connector'
  connectorType: 'mysql' | 'postgres' | 'mongodb' | 'redis' | 'elasticsearch'
  host: string
  port: number
  database?: string
  credentialId?: string // 关联的凭据 ID
  queryTemplate?: string
}

/**
 * 脚本工具配置（预留）
 */
export interface ScriptToolConfig {
  type: 'script'
  language: 'javascript' | 'python'
  code: string
  inputSchema?: Record<string, string>
  outputSchema?: Record<string, string>
}

/**
 * 工具配置联合类型
 */
export type ToolConfig = HttpToolConfig | ConnectorToolConfig | ScriptToolConfig

/**
 * 工具定义
 */
export interface Tool {
  id: string
  name: string // 用户定义的工具名称
  description: string // 工具描述，用于 AI 理解何时使用
  config: ToolConfig
  enabled: boolean
  createdAt: number
  updatedAt: number
  // 输入参数定义（供 AI 调用时使用）
  parameters?: {
    name: string
    type: 'string' | 'number' | 'boolean' | 'object'
    description: string
    required?: boolean
    default?: any
  }[]
}

/**
 * 工具执行结果
 */
export interface ToolResult {
  success: boolean
  data?: any
  error?: string
  executionTime?: number
}

/**
 * 工具管理器
 */
export class ToolManager {
  private store: Store<{ tools: Tool[] }>

  constructor() {
    this.store = new Store<{ tools: Tool[] }>({
      name: 'tools',
      defaults: {
        tools: [],
      },
    })
  }

  /**
   * 创建工具
   */
  createTool(tool: Omit<Tool, 'id' | 'createdAt' | 'updatedAt'>): Tool {
    const id = `tool_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`
    const now = Date.now()

    const newTool: Tool = {
      ...tool,
      id,
      createdAt: now,
      updatedAt: now,
    }

    const tools = this.store.get('tools')
    tools.push(newTool)
    this.store.set('tools', tools)

    return newTool
  }

  /**
   * 获取工具
   */
  getTool(id: string): Tool | undefined {
    const tools = this.store.get('tools')
    return tools.find(t => t.id === id)
  }

  /**
   * 根据名称获取工具
   */
  getToolByName(name: string): Tool | undefined {
    const tools = this.store.get('tools')
    return tools.find(t => t.name === name)
  }

  /**
   * 列出所有工具
   */
  listTools(): Tool[] {
    return this.store.get('tools')
  }

  /**
   * 列出启用的工具
   */
  listEnabledTools(): Tool[] {
    return this.store.get('tools').filter(t => t.enabled)
  }

  /**
   * 更新工具
   */
  updateTool(id: string, updates: Partial<Omit<Tool, 'id' | 'createdAt'>>): Tool | null {
    const tools = this.store.get('tools')
    const index = tools.findIndex(t => t.id === id)

    if (index === -1) return null

    tools[index] = {
      ...tools[index],
      ...updates,
      updatedAt: Date.now(),
    }

    this.store.set('tools', tools)
    return tools[index]
  }

  /**
   * 删除工具
   */
  deleteTool(id: string): boolean {
    const tools = this.store.get('tools')
    const index = tools.findIndex(t => t.id === id)

    if (index === -1) return false

    tools.splice(index, 1)
    this.store.set('tools', tools)
    return true
  }

  /**
   * 启用/禁用工具
   */
  toggleTool(id: string, enabled: boolean): boolean {
    const tool = this.updateTool(id, { enabled })
    return tool !== null
  }

  /**
   * 执行 HTTP 工具
   */
  async executeHttpTool(
    tool: Tool,
    params: Record<string, any> = {},
    credentialManager?: { getCredential: (id: string) => Promise<string | null> }
  ): Promise<ToolResult> {
    const startTime = Date.now()

    if (tool.config.type !== 'http') {
      return { success: false, error: '不是 HTTP 工具' }
    }

    const config = tool.config as HttpToolConfig

    try {
      // 构建 URL
      let url = config.baseUrl

      // 替换 URL 中的参数占位符
      for (const [key, value] of Object.entries(params)) {
        url = url.replace(`{{${key}}}`, encodeURIComponent(String(value)))
      }

      // 添加查询参数
      if (config.queryParams) {
        const urlObj = new URL(url)
        for (const [key, value] of Object.entries(config.queryParams)) {
          let paramValue = value
          // 替换占位符
          for (const [pKey, pValue] of Object.entries(params)) {
            paramValue = paramValue.replace(`{{${pKey}}}`, String(pValue))
          }
          urlObj.searchParams.append(key, paramValue)
        }
        url = urlObj.toString()
      }

      // 构建请求头
      const headers: Record<string, string> = {
        'Content-Type': 'application/json',
        ...config.headers,
      }

      // 处理凭据
      if (config.credentialId && credentialManager) {
        const credential = await credentialManager.getCredential(config.credentialId)
        if (credential) {
          // 根据凭据类型设置认证头
          // 这里假设是 Bearer token
          headers['Authorization'] = `Bearer ${credential}`
        }
      }

      // 构建请求体
      let body: string | undefined
      if (config.method !== 'GET' && config.bodyTemplate) {
        let bodyStr = config.bodyTemplate
        for (const [key, value] of Object.entries(params)) {
          bodyStr = bodyStr.replace(
            new RegExp(`{{${key}}}`, 'g'),
            typeof value === 'string' ? value : JSON.stringify(value)
          )
        }
        body = bodyStr
      }

      // 发起请求
      const controller = new AbortController()
      const timeoutId = setTimeout(
        () => controller.abort(),
        config.timeout || 30000
      )

      const response = await fetch(url, {
        method: config.method,
        headers,
        body,
        signal: controller.signal,
      })

      clearTimeout(timeoutId)

      if (!response.ok) {
        return {
          success: false,
          error: `HTTP 请求失败: ${response.status} ${response.statusText}`,
          executionTime: Date.now() - startTime,
        }
      }

      let data = await response.json()

      // 应用响应映射
      if (config.responseMapping) {
        // 提取数据路径
        if (config.responseMapping.dataPath) {
          const paths = config.responseMapping.dataPath.split('.')
          for (const path of paths) {
            if (data && typeof data === 'object') {
              data = (data as Record<string, any>)[path]
            }
          }
        }

        // 字段映射
        if (config.responseMapping.fields && Array.isArray(data)) {
          data = data.map((item: any) => {
            const mapped: Record<string, any> = {}
            for (const [displayName, jsonPath] of Object.entries(
              config.responseMapping!.fields!
            )) {
              let value = item
              const paths = jsonPath.split('.')
              for (const p of paths) {
                if (value && typeof value === 'object') {
                  value = value[p]
                }
              }
              mapped[displayName] = value
            }
            return mapped
          })
        }
      }

      return {
        success: true,
        data,
        executionTime: Date.now() - startTime,
      }
    } catch (error: any) {
      return {
        success: false,
        error: error.message || '请求失败',
        executionTime: Date.now() - startTime,
      }
    }
  }

  /**
   * 执行工具
   */
  async executeTool(
    toolId: string,
    params: Record<string, any> = {},
    credentialManager?: { getCredential: (id: string) => Promise<string | null> }
  ): Promise<ToolResult> {
    const tool = this.getTool(toolId)

    if (!tool) {
      return { success: false, error: `找不到工具: ${toolId}` }
    }

    if (!tool.enabled) {
      return { success: false, error: `工具已禁用: ${tool.name}` }
    }

    switch (tool.config.type) {
      case 'http':
        return this.executeHttpTool(tool, params, credentialManager)

      case 'connector':
        return { success: false, error: '数据连接器功能开发中' }

      case 'script':
        return { success: false, error: '脚本工具功能开发中' }

      default:
        return { success: false, error: '未知工具类型' }
    }
  }

  /**
   * 根据名称执行工具
   */
  async executeToolByName(
    name: string,
    params: Record<string, any> = {},
    credentialManager?: { getCredential: (id: string) => Promise<string | null> }
  ): Promise<ToolResult> {
    const tool = this.getToolByName(name)

    if (!tool) {
      return { success: false, error: `找不到工具: ${name}` }
    }

    return this.executeTool(tool.id, params, credentialManager)
  }

  /**
   * 生成工具的 AI 描述
   * 供系统提示使用
   */
  generateToolsPrompt(): string {
    const enabledTools = this.listEnabledTools()

    if (enabledTools.length === 0) {
      return ''
    }

    let prompt = `\n### 外部工具\n可以使用以下外部工具获取数据:\n\n`

    for (const tool of enabledTools) {
      prompt += `- use_tool: 调用外部工具 { "name": "${tool.name}"${
        tool.parameters && tool.parameters.length > 0
          ? `, "params": { ${tool.parameters
              .map(p => `"${p.name}": ${p.type === 'string' ? '"值"' : '值'}`)
              .join(', ')} }`
          : ''
      } }\n`
      prompt += `  说明: ${tool.description}\n`

      if (tool.parameters && tool.parameters.length > 0) {
        prompt += `  参数:\n`
        for (const param of tool.parameters) {
          prompt += `    - ${param.name} (${param.type}${
            param.required ? ', 必填' : ''
          }): ${param.description}\n`
        }
      }
    }

    return prompt
  }

  /**
   * 获取工具配置文件路径
   */
  getStorePath(): string {
    return this.store.path
  }
}
