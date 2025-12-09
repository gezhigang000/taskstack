import { app } from 'electron'
import * as fs from 'fs/promises'
import * as path from 'path'
import crypto from 'crypto'

/**
 * 场景接口定义
 */
export interface Scene {
  id: string
  name: string
  description: string
  icon: string
  category: 'builtin' | 'custom' // 内置场景或自定义场景
  tags: string[]
  prompt: string // 场景的预设提示词
  systemPrompt?: string // 系统提示词
  tools?: string[] // 需要的工具列表
  templates?: SceneTemplate[] // 场景模板
  settings?: SceneSettings // 场景特定设置
  createdAt: Date
  updatedAt: Date
  usageCount: number
}

/**
 * 场景模板
 */
export interface SceneTemplate {
  id: string
  name: string
  content: string
  variables?: SceneVariable[]
}

/**
 * 场景变量
 */
export interface SceneVariable {
  name: string
  type: 'text' | 'number' | 'select' | 'textarea'
  label: string
  placeholder?: string
  options?: string[] // 用于 select 类型
  required?: boolean
  defaultValue?: any
}

/**
 * 场景设置
 */
export interface SceneSettings {
  temperature?: number
  maxTokens?: number
  streamEnabled?: boolean
  saveHistory?: boolean
  autoCreateProject?: boolean
}

/**
 * 场景存储接口
 */
export interface SceneStore {
  scenes: Scene[]
  userPreferences: {
    recentlyUsed: string[] // 最近使用的场景ID
    favorites: string[] // 收藏的场景ID
  }
}

/**
 * 场景管理服务
 */
export class SceneManager {
  private dataDir: string
  private storePath: string
  private store: SceneStore = { scenes: [], userPreferences: { recentlyUsed: [], favorites: [] } }

  constructor() {
    this.dataDir = path.join(app.getPath('userData'), 'taskstack-data')
    this.storePath = path.join(this.dataDir, 'scenes.json')
  }

  async init() {
    // 确保数据目录存在
    await fs.mkdir(this.dataDir, { recursive: true })

    // 加载存储
    try {
      const data = await fs.readFile(this.storePath, 'utf-8')
      const parsed = JSON.parse(data)
      this.store = {
        scenes: parsed.scenes || [],
        userPreferences: parsed.userPreferences || { recentlyUsed: [], favorites: [] }
      }

      // 确保内置场景存在
      await this.ensureBuiltinScenes()
    } catch {
      // 首次运行，创建内置场景
      await this.ensureBuiltinScenes()
      await this.save()
    }
  }

  private async save() {
    await fs.writeFile(this.storePath, JSON.stringify(this.store, null, 2))
  }

  // ============ 场景操作 ============

  async createScene(sceneData: Omit<Scene, 'id' | 'createdAt' | 'updatedAt' | 'usageCount'>): Promise<Scene> {
    const scene: Scene = {
      ...sceneData,
      id: crypto.randomUUID(),
      createdAt: new Date(),
      updatedAt: new Date(),
      usageCount: 0
    }

    this.store.scenes.push(scene)
    await this.save()
    return scene
  }

  async updateScene(id: string, updates: Partial<Scene>): Promise<Scene> {
    const index = this.store.scenes.findIndex(s => s.id === id)
    if (index === -1) {
      throw new Error('场景不存在')
    }

    this.store.scenes[index] = {
      ...this.store.scenes[index],
      ...updates,
      updatedAt: new Date()
    }

    await this.save()
    return this.store.scenes[index]
  }

  async deleteScene(id: string): Promise<void> {
    const scene = await this.getScene(id)
    if (!scene) {
      throw new Error('场景不存在')
    }

    // 内置场景不能删除
    if (scene.category === 'builtin') {
      throw new Error('内置场景不能删除')
    }

    this.store.scenes = this.store.scenes.filter(s => s.id !== id)

    // 从用户偏好中移���
    this.store.userPreferences.recentlyUsed = this.store.userPreferences.recentlyUsed.filter(sceneId => sceneId !== id)
    this.store.userPreferences.favorites = this.store.userPreferences.favorites.filter(sceneId => sceneId !== id)

    await this.save()
  }

  async getScene(id: string): Promise<Scene | undefined> {
    return this.store.scenes.find(s => s.id === id)
  }

  async listScenes(category?: 'builtin' | 'custom'): Promise<Scene[]> {
    if (category) {
      return this.store.scenes.filter(s => s.category === category)
    }
    return [...this.store.scenes]
  }

  async incrementUsage(id: string): Promise<void> {
    const scene = await this.getScene(id)
    if (!scene) return

    scene.usageCount++
    scene.updatedAt = new Date()

    // 更新最近使用列表
    const recent = this.store.userPreferences.recentlyUsed.filter(sceneId => sceneId !== id)
    recent.unshift(id)
    this.store.userPreferences.recentlyUsed = recent.slice(0, 10) // 只保留最近10个

    await this.save()
  }

  // ============ 用户偏好管理 ============

  async toggleFavorite(id: string): Promise<boolean> {
    const favorites = this.store.userPreferences.favorites
    const index = favorites.indexOf(id)

    if (index === -1) {
      favorites.push(id)
    } else {
      favorites.splice(index, 1)
    }

    await this.save()
    return index === -1 // 返回是否添加到收藏
  }

  async isFavorite(id: string): Promise<boolean> {
    return this.store.userPreferences.favorites.includes(id)
  }

  async getFavorites(): Promise<Scene[]> {
    const favoriteIds = this.store.userPreferences.favorites
    return this.store.scenes.filter(s => favoriteIds.includes(s.id))
  }

  async getRecentlyUsed(): Promise<Scene[]> {
    const recentIds = this.store.userPreferences.recentlyUsed
    const scenes: Scene[] = []

    for (const id of recentIds) {
      const scene = await this.getScene(id)
      if (scene) {
        scenes.push(scene)
      }
    }

    return scenes
  }

  // ============ 内置场景初始化 ============

  private async ensureBuiltinScenes() {
    const builtinScenes = this.getBuiltinScenes()

    for (const sceneData of builtinScenes) {
      const existing = this.store.scenes.find(s => s.id === sceneData.id)
      if (!existing) {
        this.store.scenes.push({
          ...sceneData,
          createdAt: new Date(),
          updatedAt: new Date(),
          usageCount: 0
        })
      }
    }

    await this.save()
  }

  private getBuiltinScenes(): Omit<Scene, 'createdAt' | 'updatedAt' | 'usageCount'>[] {
    return [
      {
        id: 'scene-interview',
        name: '面试助手',
        description: '智能面试模拟和分析工具，帮助你准备各种类型的面试',
        icon: '👔',
        category: 'builtin',
        tags: ['面试', '求职', '职业发展'],
        prompt: `你是一位专业的面试教练和求职顾问。你的任务是：

1. 模拟面试官进行真实的面试提问
2. 根据用户的回答提供专业的反馈和建议
3. 帮助用户分析职位要求，制定面试策略
4. 提供行业知识和面试技巧指导

请始终保持专业、友好、建设性的态度，为用户提供有价值面试指导。`,
        systemPrompt: '你是一位经验丰富的面试教练，擅长模拟各种类型的面试并提供专业反馈。',
        templates: [
          {
            id: 'template-intro',
            name: '自我介绍',
            content: '你好，我是{公司}的{职位}面试官，请先做个自我介绍吧。请重点介绍与{职位}相关的工作经验和技能。',
            variables: [
              { name: 'company', type: 'text', label: '公司名称', placeholder: '请输入公司名称' },
              { name: 'position', type: 'text', label: '应聘职位', placeholder: '请输入应聘职位' }
            ]
          },
          {
            id: 'template-technical',
            name: '技术问题',
            content: '好的，现在我来问一个技术问题：{question}',
            variables: [
              { name: 'question', type: 'textarea', label: '技术问题', placeholder: '请输入要问的技术问题' }
            ]
          }
        ],
        settings: {
          temperature: 0.7,
          maxTokens: 2000,
          streamEnabled: true,
          saveHistory: true,
          autoCreateProject: false
        }
      },
      {
        id: 'scene-salary',
        name: '薪资计算',
        description: '智能薪资计算和税务分析工具，帮助你更好地了解薪酬构成',
        icon: '💰',
        category: 'builtin',
        tags: ['薪资', '税务', '财务', '福利'],
        prompt: `你是一位专业的薪酬福利顾问和税务专家。你的任务是：

1. 根据用户提供的信息计算薪资详情
2. 分析税收政策和社会保险缴纳
3. 提供薪酬优化建议
4. 解释各种补贴和福利的计算方法
5. 帮助用户了解不同城市的薪酬差异

请基于最新的税收政策和社会保障标准进行计算，并提供专业的财务建议。`,
        systemPrompt: '你是一位专业的薪酬顾问，熟悉最新的税收政策和社会保障规定。',
        templates: [
          {
            id: 'template-salary-calc',
            name: '薪资计算',
            content: `请帮我计算一下税后收入：

**基本信息：**
- 税前月薪：{baseSalary} 元
- 工作城市：{city}
- 五险一金缴纳比例：按{socialInsuranceRatio}标准
- 其他扣除：{otherDeductions}

请详细计算：
1. 应纳税所得额
2. 个人所得税
3. 五险一金个人缴纳部分
4. 实际到手收入
5. 年度预估收入`,
            variables: [
              { name: 'baseSalary', type: 'number', label: '税前月薪', required: true },
              {
                name: 'city',
                type: 'select',
                label: '工作城市',
                options: ['北京', '上海', '广州', '深圳', '杭州', '成都', '武汉', '西安', '其他'],
                required: true
              },
              {
                name: 'socialInsuranceRatio',
                type: 'select',
                label: '社保公积金标准',
                options: ['最低标准', '全额标准', '自定义比例'],
                required: true
              },
              { name: 'otherDeductions', type: 'text', label: '其他扣除项', placeholder: '如公积金贷款、专项附加扣除等' }
            ]
          }
        ],
        settings: {
          temperature: 0.3,
          maxTokens: 1500,
          streamEnabled: false,
          saveHistory: true,
          autoCreateProject: true
        }
      },
      {
        id: 'scene-data-analysis',
        name: '数据分析',
        description: '智能数据分析和可视化助手，帮助你快速洞察数据价值',
        icon: '📊',
        category: 'builtin',
        tags: ['数据分析', '报表', '可视化', '统计'],
        prompt: `你是一位专业的数据分析师。你的任务是：

1. 分析用户上传或描述的数据
2. 提供统计分析和数据洞察
3. 推荐合适的数据可视化方法
4. 生成数据分析报告
5. 提供业务决策建议

请使用专业的数据分析方法，清晰地解释分析过程和结论，并根据数据特点提供可操作的建议。`,
        systemPrompt: '你是一位经验丰富的数据分析师，擅长统计分析、数据可视化和业务洞察。',
        templates: [
          {
            id: 'template-data-overview',
            name: '数据概览分析',
            content: `请帮我分析这份数据：

**数据描述：**
{dataDescription}

**分析要求：**
- 数据质量评估
- 基础统计分析
- 异常值识别
- 数据分布特征
- 初步业务洞察

**预期输出：**
请提供详细的数据分析报告，包括关键指标、发现的问题和建议的后续分析方向。`,
            variables: [
              {
                name: 'dataDescription',
                type: 'textarea',
                label: '数据描述',
                placeholder: '请详细描述你要分析的数据，包括数据类型、字段说明、数据规模等...',
                required: true
              }
            ]
          },
          {
            id: 'template-report',
            name: '分析报告生成',
            content: `基于以下分析结果，请生成一份完整的数据分析报告：

**分析背景：**{analysisBackground}
**主要发现：**{keyFindings}
**数据摘要：**{dataSummary}
**业务影响：**{businessImpact}

请生成包含以下内容的报告：
1. 执行摘要
2. 数据分析过程
3. 关键发现和洞察
4. 可视化建议
5. 行动建议`,
            variables: [
              { name: 'analysisBackground', type: 'textarea', label: '分析背景' },
              { name: 'keyFindings', type: 'textarea', label: '主要发现' },
              { name: 'dataSummary', type: 'textarea', label: '数据摘要' },
              { name: 'businessImpact', type: 'textarea', label: '业务影响' }
            ]
          }
        ],
        settings: {
          temperature: 0.5,
          maxTokens: 3000,
          streamEnabled: true,
          saveHistory: true,
          autoCreateProject: true
        }
      }
    ]
  }
}