/**
 * 第三方集成管理器
 * 管理钉钉、飞书、企业微信等第三方平台集成
 */

import Store from 'electron-store'

/**
 * 平台类型
 */
export type PlatformType = 'notion' | 'feishu' | 'dingtalk' | 'wechat_work' | 'slack' | 'github' | 'google' | 'microsoft'

/**
 * 集成配置
 */
export interface IntegrationConfig {
  accessToken?: string
  refreshToken?: string
  apiKey?: string
  webhookUrl?: string
  notionWorkspace?: string
  notionDatabaseId?: string
  appId?: string
  appSecret?: string
  corpId?: string
  githubOrg?: string
  githubRepo?: string
  clientId?: string
  clientSecret?: string
  tenantId?: string
}

/**
 * 集成定义
 */
export interface Integration {
  id: string
  name: string
  description: string
  platform: PlatformType
  config: IntegrationConfig
  enabled: boolean
  status: 'connected' | 'disconnected' | 'expired' | 'error'
  connectedAt?: string
  lastSyncAt?: string
  createdAt: number
  updatedAt: number
}

/**
 * 钉钉 Access Token 缓存
 */
interface DingTalkTokenCache {
  accessToken: string
  expiresAt: number
}

/**
 * 钉钉用户信息
 */
interface DingTalkUser {
  userid: string
  name: string
  mobile?: string
}

/**
 * 集成管理器
 */
export class IntegrationManager {
  private store: Store<{ integrations: Integration[] }>
  private dingTalkTokenCache: Map<string, DingTalkTokenCache> = new Map()

  constructor() {
    this.store = new Store<{ integrations: Integration[] }>({
      name: 'integrations',
      defaults: {
        integrations: [],
      },
    })
  }

  /**
   * 创建集成
   */
  createIntegration(integration: Omit<Integration, 'id' | 'createdAt' | 'updatedAt'>): Integration {
    const id = `integration_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`
    const now = Date.now()

    const newIntegration: Integration = {
      ...integration,
      id,
      createdAt: now,
      updatedAt: now,
    }

    const integrations = this.store.get('integrations')
    integrations.push(newIntegration)
    this.store.set('integrations', integrations)

    return newIntegration
  }

  /**
   * 获取集成
   */
  getIntegration(id: string): Integration | undefined {
    const integrations = this.store.get('integrations')
    return integrations.find(i => i.id === id)
  }

  /**
   * 根据平台获取集成
   */
  getIntegrationByPlatform(platform: PlatformType): Integration | undefined {
    const integrations = this.store.get('integrations')
    return integrations.find(i => i.platform === platform && i.enabled)
  }

  /**
   * 列出所有集成
   */
  listIntegrations(): Integration[] {
    return this.store.get('integrations')
  }

  /**
   * 列出启用的集成
   */
  listEnabledIntegrations(): Integration[] {
    return this.store.get('integrations').filter(i => i.enabled)
  }

  /**
   * 更新集成
   */
  updateIntegration(id: string, updates: Partial<Omit<Integration, 'id' | 'createdAt'>>): Integration | null {
    const integrations = this.store.get('integrations')
    const index = integrations.findIndex(i => i.id === id)

    if (index === -1) return null

    integrations[index] = {
      ...integrations[index],
      ...updates,
      updatedAt: Date.now(),
    }

    this.store.set('integrations', integrations)
    return integrations[index]
  }

  /**
   * 删除集成
   */
  deleteIntegration(id: string): boolean {
    const integrations = this.store.get('integrations')
    const index = integrations.findIndex(i => i.id === id)

    if (index === -1) return false

    integrations.splice(index, 1)
    this.store.set('integrations', integrations)
    return true
  }

  /**
   * 保存集成配置（从前端接收）
   */
  saveIntegrations(integrations: Integration[]): void {
    // 为没有 id 的集成生成 id
    const now = Date.now()
    const processedIntegrations = integrations.map((integration, index) => {
      if (!integration.id || !integration.id.startsWith('integration_')) {
        return {
          ...integration,
          id: `integration_${now}_${index}_${Math.random().toString(36).substr(2, 9)}`,
          createdAt: integration.createdAt || now,
          updatedAt: now,
        }
      }
      return {
        ...integration,
        updatedAt: now,
      }
    })

    this.store.set('integrations', processedIntegrations)
  }

  // =====================
  // 钉钉 API 相关方法
  // =====================

  /**
   * 获取钉钉 Access Token
   */
  async getDingTalkAccessToken(integrationId: string): Promise<string> {
    const integration = this.getIntegration(integrationId)
    if (!integration || integration.platform !== 'dingtalk') {
      throw new Error('未找到钉钉集成配置')
    }

    const { appId, appSecret } = integration.config
    if (!appId || !appSecret) {
      throw new Error('钉钉 AppKey 或 AppSecret 未配置')
    }

    // 检查缓存
    const cached = this.dingTalkTokenCache.get(integrationId)
    if (cached && cached.expiresAt > Date.now()) {
      return cached.accessToken
    }

    // 获取新 token
    const url = `https://oapi.dingtalk.com/gettoken?appkey=${encodeURIComponent(appId)}&appsecret=${encodeURIComponent(appSecret)}`
    const tokenResponse = await fetch(url)
    const data = (await tokenResponse.json()) as any

    if (data.errcode !== 0) {
      throw new Error(`获取钉钉 Token 失败: ${data.errmsg}`)
    }

    // 缓存 token（提前 5 分钟过期）
    this.dingTalkTokenCache.set(integrationId, {
      accessToken: data.access_token,
      expiresAt: Date.now() + (data.expires_in - 300) * 1000,
    })

    // 更新集成状态
    this.updateIntegration(integrationId, {
      status: 'connected',
      connectedAt: new Date().toISOString(),
    })

    return data.access_token
  }

  /**
   * 根据用户名搜索钉钉用户
   */
  async searchDingTalkUser(integrationId: string, name: string): Promise<DingTalkUser[]> {
    const accessToken = await this.getDingTalkAccessToken(integrationId)

    // 使用通讯录搜索接口
    const response = await fetch(
      `https://oapi.dingtalk.com/topapi/user/search?access_token=${accessToken}`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          query: name,
          offset: 0,
          size: 10,
        }),
      }
    )

    const data = (await response.json()) as any
    if (data.errcode !== 0) {
      throw new Error(`搜索钉钉用户失败: ${data.errmsg}`)
    }

    return data.result?.list || []
  }

  /**
   * 发送钉钉工作通知消息
   */
  async sendDingTalkMessage(
    integrationId: string,
    params: {
      userId: string
      content: string
      title?: string
      messageType?: 'text' | 'markdown' | 'link'
      linkUrl?: string
    }
  ): Promise<{ success: boolean; taskId?: string; error?: string }> {
    try {
      const integration = this.getIntegration(integrationId)
      if (!integration || integration.platform !== 'dingtalk') {
        return { success: false, error: '未找到钉钉集成配置' }
      }

      const accessToken = await this.getDingTalkAccessToken(integrationId)
      const { appId } = integration.config

      // 构建消息体
      let msg: any
      switch (params.messageType) {
        case 'markdown':
          msg = {
            msgtype: 'markdown',
            markdown: {
              title: params.title || '消息',
              text: params.content,
            },
          }
          break
        case 'link':
          msg = {
            msgtype: 'link',
            link: {
              title: params.title || '消息',
              text: params.content,
              messageUrl: params.linkUrl || '',
              picUrl: '',
            },
          }
          break
        default:
          msg = {
            msgtype: 'text',
            text: {
              content: params.content,
            },
          }
      }

      // 发送工作通知
      const response = await fetch(
        `https://oapi.dingtalk.com/topapi/message/corpconversation/asyncsend_v2?access_token=${accessToken}`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            agent_id: appId,
            userid_list: params.userId,
            msg,
          }),
        }
      )

      const data = (await response.json()) as any
      if (data.errcode !== 0) {
        return { success: false, error: `发送失败: ${data.errmsg}` }
      }

      // 更新最后同步时间
      this.updateIntegration(integrationId, {
        lastSyncAt: new Date().toISOString(),
      })

      return { success: true, taskId: data.task_id }
    } catch (error: any) {
      return { success: false, error: error.message || '发送钉钉消息失败' }
    }
  }

  /**
   * 通过用户名发送钉钉消息（先搜索用户再发送）
   */
  async sendDingTalkMessageByName(
    integrationId: string,
    params: {
      userName: string
      content: string
      title?: string
      messageType?: 'text' | 'markdown' | 'link'
      linkUrl?: string
    }
  ): Promise<{ success: boolean; taskId?: string; error?: string; matchedUsers?: DingTalkUser[] }> {
    try {
      // 搜索用户
      const users = await this.searchDingTalkUser(integrationId, params.userName)

      if (users.length === 0) {
        return { success: false, error: `未找到用户: ${params.userName}` }
      }

      if (users.length > 1) {
        // 返回匹配的用户列表让用户选择
        return {
          success: false,
          error: `找到多个匹配用户，请选择具体的用户`,
          matchedUsers: users,
        }
      }

      // 发送消息
      return await this.sendDingTalkMessage(integrationId, {
        userId: users[0].userid,
        content: params.content,
        title: params.title,
        messageType: params.messageType,
        linkUrl: params.linkUrl,
      })
    } catch (error: any) {
      return { success: false, error: error.message || '发送钉钉消息失败' }
    }
  }

  /**
   * 获取钉钉部门列表
   */
  async getDingTalkDepartments(integrationId: string, deptId?: string): Promise<any[]> {
    const accessToken = await this.getDingTalkAccessToken(integrationId)
    const deptIdNum = parseInt(deptId || '1')

    const params = new URLSearchParams({
      dept_id: deptIdNum.toString(),
    })

    const response = await fetch(
      `https://oapi.dingtalk.com/topapi/v2/department/listsub?access_token=${accessToken}`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
        body: params.toString(),
      }
    )

    const data = (await response.json()) as any
    console.log('[DingTalk] 获取子部门, parent_id:', deptIdNum, '结果:', JSON.stringify(data))

    if (data.errcode !== 0) {
      throw new Error(`获取部门列表失败: ${data.errmsg}`)
    }

    return data.result || []
  }

  /**
   * 获取部门用户列表（内部应用）
   */
  async getDingTalkDepartmentUsers(integrationId: string, deptId: string): Promise<any[]> {
    const accessToken = await this.getDingTalkAccessToken(integrationId)
    const deptIdNum = parseInt(deptId)

    console.log('[DingTalk] 获取部门用户, dept_id:', deptIdNum)

    const params = new URLSearchParams({
      dept_id: deptIdNum.toString(),
      cursor: '0',
      size: '100',
    })

    const response = await fetch(
      `https://oapi.dingtalk.com/topapi/v2/user/list?access_token=${accessToken}`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
        body: params.toString(),
      }
    )

    const data = (await response.json()) as any
    console.log('[DingTalk] API响应:', JSON.stringify(data))

    if (data.errcode !== 0) {
      throw new Error(`获取部门用户失败: ${data.errmsg}`)
    }

    return data.result?.list || []
  }

  /**
   * 获取用户详细信息
   */
  async getDingTalkUserDetail(integrationId: string, userId: string): Promise<any> {
    const accessToken = await this.getDingTalkAccessToken(integrationId)

    const params = new URLSearchParams({ userid: userId })

    const response = await fetch(
      `https://oapi.dingtalk.com/topapi/v2/user/get?access_token=${accessToken}`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
        body: params.toString(),
      }
    )

    const data = (await response.json()) as any
    if (data.errcode !== 0) {
      throw new Error(`获取用户详情失败: ${data.errmsg}`)
    }

    return data.result
  }

  /**
   * 递归获取所有部门（排除无效部门）
   */
  private async getAllDepartments(
    integrationId: string,
    parentDeptId: string = '1'
  ): Promise<any[]> {
    const allDepts: any[] = []

    try {
      const depts = await this.getDingTalkDepartments(integrationId, parentDeptId)
      console.log(`[DingTalk] 获取部门 ${parentDeptId} 的子部门数:`, depts.length)

      for (const dept of depts) {
        // 跳过无效的部门ID（<= 0）
        if (dept.dept_id <= 0) {
          console.log('[DingTalk] 跳过无效部门ID:', dept.dept_id)
          continue
        }

        allDepts.push(dept)

        // 递归获取子部门
        const subDepts = await this.getAllDepartments(integrationId, dept.dept_id.toString())
        allDepts.push(...subDepts)
      }
    } catch (error) {
      console.error(`获取部门 ${parentDeptId} 的子部门失败:`, error)
    }

    return allDepts
  }

  /**
   * 同步钉钉通讯录
   * 返回: { departments: 部门数据, contacts: 人员数据 }
   */
  async syncDingTalkContacts(
    integrationId: string,
    deptId?: string,
    includeSubDept: boolean = true
  ): Promise<{ departments: any[]; contacts: any[] }> {
    // 步骤1: 查询所有部门详情（排除dept_id<=0的所有部门及子部门）
    console.log('[DingTalk] 开始同步通讯录...')
    const departments: any[] = []

    // 获取根部门信息
    const rootDeptId = deptId || '1'
    console.log('[DingTalk] 从根部门开始:', rootDeptId)

    // 递归获取所有子部门
    if (includeSubDept) {
      const allDepts = await this.getAllDepartments(integrationId, rootDeptId)
      departments.push(...allDepts)
      console.log('[DingTalk] 总共获取部门数:', departments.length)
    }

    // 步骤4: 根据部门挨个查询部门下的人员信息
    const contacts: any[] = []
    const processedUserIds = new Set<string>() // 去重

    // 先处理根部门的用户
    console.log('[DingTalk] 开始获取根部门用户...')
    const rootUsers = await this.getDingTalkDepartmentUsers(integrationId, rootDeptId)
    console.log('[DingTalk] 根部门用户数:', rootUsers.length)

    for (const user of rootUsers) {
      if (processedUserIds.has(user.userid)) continue
      processedUserIds.add(user.userid)

      try {
        const detail = await this.getDingTalkUserDetail(integrationId, user.userid)
        const contact = {
          userid: detail.userid,
          name: detail.name,
          mobile: detail.mobile || '',
          email: detail.email || '',
          job_number: detail.job_number || '',
          position: detail.title || '',
          department: detail.dept_id_list?.join(',') || '',
          hired_date: detail.hired_date ? new Date(detail.hired_date).toLocaleDateString() : '',
          active: detail.active ? '在职' : '离职',
        }
        console.log('[DingTalk] 添加联系人:', contact.name, '部门:', contact.department)
        contacts.push(contact)
      } catch (error) {
        console.error(`获取用户 ${user.userid} 详情失败:`, error)
      }
    }

    // 遍历所有部门获取用户
    for (const dept of departments) {
      console.log(`[DingTalk] 获取部门 ${dept.name} (${dept.dept_id}) 的用户...`)
      try {
        const users = await this.getDingTalkDepartmentUsers(integrationId, dept.dept_id.toString())
        console.log(`[DingTalk] 部门 ${dept.name} 用户数:`, users.length)

        for (const user of users) {
          // 去重：同一个用户可能在多个部门
          if (processedUserIds.has(user.userid)) continue
          processedUserIds.add(user.userid)

          try {
            const detail = await this.getDingTalkUserDetail(integrationId, user.userid)
            const contact = {
              userid: detail.userid,
              name: detail.name,
              mobile: detail.mobile || '',
              email: detail.email || '',
              job_number: detail.job_number || '',
              position: detail.title || '',
              department: detail.dept_id_list?.join(',') || '',
              hired_date: detail.hired_date
                ? new Date(detail.hired_date).toLocaleDateString()
                : '',
              active: detail.active ? '在职' : '离职',
            }
            console.log('[DingTalk] 添加联系人:', contact.name, '部门:', contact.department)
            contacts.push(contact)
          } catch (error) {
            console.error(`获取用户 ${user.userid} 详情失败:`, error)
          }
        }
      } catch (error) {
        console.error(`获取部门 ${dept.dept_id} 的用户失败:`, error)
      }
    }

    console.log('[DingTalk] 同步完成 - 部门数:', departments.length, '人员数:', contacts.length)
    return { departments, contacts }
  }

  /**
   * 测试钉钉连接
   */
  async testDingTalkConnection(integrationId: string): Promise<{ success: boolean; error?: string }> {
    try {
      await this.getDingTalkAccessToken(integrationId)
      return { success: true }
    } catch (error: any) {
      return { success: false, error: error.message }
    }
  }

  /**
   * 测试通用 API Key 连接（OpenAI、GitHub 等）
   */
  async testApiKeyConnection(integration: Integration): Promise<{ success: boolean; error?: string }> {
    const { accessToken, apiKey } = integration.config
    const token = accessToken || apiKey

    if (!token) {
      return { success: false, error: '未配置 API Key 或 Access Token' }
    }

    switch (integration.platform) {
      case 'github':
        // 测试 GitHub API
        try {
          const response = await fetch('https://api.github.com/user', {
            headers: {
              'Authorization': `token ${token}`,
              'Accept': 'application/vnd.github.v3+json',
            },
          })
          if (response.ok) {
            return { success: true }
          } else if (response.status === 401) {
            return { success: false, error: 'GitHub Token 无效或已过期' }
          } else {
            return { success: false, error: `GitHub API 错误: ${response.statusText}` }
          }
        } catch (error: any) {
          return { success: false, error: error.message }
        }

      case 'slack':
        // 测试 Slack API
        try {
          const response = await fetch('https://slack.com/api/auth.test', {
            method: 'POST',
            headers: {
              'Authorization': `Bearer ${token}`,
              'Content-Type': 'application/x-www-form-urlencoded',
            },
          })
          const data = (await response.json()) as any
          if (data.ok) {
            return { success: true }
          } else {
            return { success: false, error: `Slack 认证失败: ${data.error}` }
          }
        } catch (error: any) {
          return { success: false, error: error.message }
        }

      default:
        // 对于其他平台，只验证 token 不为空
        return { success: true }
    }
  }

  /**
   * 测试 OAuth 凭证连接
   */
  async testOAuthConnection(integration: Integration): Promise<{ success: boolean; error?: string }> {
    const { accessToken } = integration.config

    if (!accessToken) {
      return { success: false, error: '未配置 Access Token' }
    }

    switch (integration.platform) {
      case 'google':
        // 测试 Google API
        try {
          const response = await fetch('https://www.googleapis.com/oauth2/v2/userinfo', {
            headers: {
              'Authorization': `Bearer ${accessToken}`,
            },
          })
          if (response.ok) {
            return { success: true }
          } else if (response.status === 401) {
            return { success: false, error: 'Google Token 无效或已过期' }
          } else {
            return { success: false, error: `Google API 错误: ${response.statusText}` }
          }
        } catch (error: any) {
          return { success: false, error: error.message }
        }

      case 'notion':
        // 测试 Notion API
        try {
          const response = await fetch('https://api.notion.com/v1/users/me', {
            headers: {
              'Authorization': `Bearer ${accessToken}`,
              'Notion-Version': '2022-06-28',
            },
          })
          if (response.ok) {
            return { success: true }
          } else if (response.status === 401) {
            return { success: false, error: 'Notion Token 无效或已过期' }
          } else {
            return { success: false, error: `Notion API 错误: ${response.statusText}` }
          }
        } catch (error: any) {
          return { success: false, error: error.message }
        }

      default:
        // 对于其他平台，只验证 token 不为空
        return { success: true }
    }
  }

  /**
   * 测试应用凭证连接（飞书、企业微信等）
   */
  async testAppCredentialsConnection(integration: Integration): Promise<{ success: boolean; error?: string }> {
    const { appId, appSecret } = integration.config

    if (!appId || !appSecret) {
      return { success: false, error: '未配置 App ID 或 App Secret' }
    }

    switch (integration.platform) {
      case 'feishu':
        // 测试飞书 API
        try {
          const response = await fetch('https://open.feishu.cn/open-apis/auth/v3/tenant_access_token/internal', {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
            },
            body: JSON.stringify({
              app_id: appId,
              app_secret: appSecret,
            }),
          })
          const data = (await response.json()) as any
          if (data.code === 0) {
            return { success: true }
          } else {
            return { success: false, error: `飞书认证失败: ${data.msg}` }
          }
        } catch (error: any) {
          return { success: false, error: error.message }
        }

      case 'wechat_work':
        // 测试企业微信 API
        try {
          const response = await fetch(
            `https://qyapi.weixin.qq.com/cgi-bin/gettoken?corpid=${encodeURIComponent(integration.config.corpId || '')}&corpsecret=${encodeURIComponent(appSecret)}`
          )
          const data = (await response.json()) as any
          if (data.errcode === 0) {
            return { success: true }
          } else {
            return { success: false, error: `企业微信认证失败: ${data.errmsg}` }
          }
        } catch (error: any) {
          return { success: false, error: error.message }
        }

      default:
        // 对于其他平台，只验证凭证不为空
        return { success: true }
    }
  }

  /**
   * 通用测试连接方法
   */
  async testConnection(integrationId: string): Promise<{ success: boolean; error?: string }> {
    const integration = this.getIntegration(integrationId)
    if (!integration) {
      return { success: false, error: '集成不存在' }
    }

    switch (integration.platform) {
      case 'dingtalk':
        return await this.testDingTalkConnection(integrationId)
      case 'github':
      case 'slack':
        return await this.testApiKeyConnection(integration)
      case 'google':
      case 'notion':
        return await this.testOAuthConnection(integration)
      case 'feishu':
      case 'wechat_work':
        return await this.testAppCredentialsConnection(integration)
      default:
        return { success: false, error: '该平台暂不支持连接测试' }
    }
  }

  /**
   * 生成集成的 AI 描述
   */
  generateIntegrationsPrompt(): string {
    const enabledIntegrations = this.listEnabledIntegrations()

    if (enabledIntegrations.length === 0) {
      return ''
    }

    let prompt = `\n### 第三方集成\n可以使用以下第三方平台发送消息:\n\n`

    for (const integration of enabledIntegrations) {
      switch (integration.platform) {
        case 'dingtalk':
          prompt += `- send_dingtalk: 通过钉钉发送消息 { "recipient": "收件人姓名", "content": "消息内容" }\n`
          prompt += `  说明: 向钉钉用户发送工作通知消息\n`
          break
        case 'feishu':
          prompt += `- send_feishu: 通过飞书发送消息 { "recipient": "收件人姓名", "content": "消息内容" }\n`
          prompt += `  说明: 向飞书用户发送消息\n`
          break
        case 'wechat_work':
          prompt += `- send_wechat_work: 通过企业微信发送消息 { "recipient": "收件人姓名", "content": "消息内容" }\n`
          prompt += `  说明: 向企业微信用户发送消息\n`
          break
      }
    }

    return prompt
  }

  /**
   * 获取集成配置文件路径
   */
  getStorePath(): string {
    return this.store.path
  }
}
