import { app, dialog } from 'electron'
import fs from 'fs/promises'
import path from 'path'
import crypto from 'crypto'
import { createWriteStream } from 'fs'
import archiver from 'archiver'

function uuidv4(): string {
  return crypto.randomUUID()
}

export interface Project {
  id: string
  name: string
  description?: string
  createdAt: Date
  updatedAt: Date
}

export interface Category {
  id: string
  projectId: string
  name: string
  color?: string
  order: number
  createdAt: Date
}

export interface Document {
  id: string
  projectId: string
  categoryId?: string  // 可选的分类ID
  name: string
  type: 'spreadsheet' | 'document' | 'report' | 'conversation'
  filePath: string
  createdAt: Date
  updatedAt: Date
  metadata?: Record<string, any>
}

export interface ProjectStore {
  projects: Project[]
  categories: Category[]
  documents: Document[]
}

/**
 * 项目管理服务
 * 管理项目、分类和文档的元数据和存储
 */
export class ProjectService {
  private dataDir: string
  private storePath: string
  private store: ProjectStore = { projects: [], categories: [], documents: [] }

  constructor() {
    this.dataDir = path.join(app.getPath('userData'), 'taskstack-data')
    this.storePath = path.join(this.dataDir, 'projects.json')
  }

  async init() {
    // 确保数据目录存在
    await fs.mkdir(this.dataDir, { recursive: true })
    await fs.mkdir(path.join(this.dataDir, 'projects'), { recursive: true })
    await fs.mkdir(path.join(this.dataDir, 'uploads'), { recursive: true })

    // 加载存储
    try {
      const data = await fs.readFile(this.storePath, 'utf-8')
      const parsed = JSON.parse(data)
      // 兼容旧版本数据
      this.store = {
        projects: parsed.projects || [],
        categories: parsed.categories || [],
        documents: parsed.documents || [],
      }
    } catch {
      // 首次运行，使用空存储
      await this.save()
    }
  }

  private async save() {
    await fs.writeFile(this.storePath, JSON.stringify(this.store, null, 2))
  }

  // ============ 项目操作 ============

  async createProject(name: string, description?: string): Promise<Project> {
    const project: Project = {
      id: uuidv4(),
      name,
      description,
      createdAt: new Date(),
      updatedAt: new Date(),
    }

    // 创建项目目录
    const projectDir = path.join(this.dataDir, 'projects', project.id)
    await fs.mkdir(projectDir, { recursive: true })
    await fs.mkdir(path.join(projectDir, 'spreadsheets'), { recursive: true })
    await fs.mkdir(path.join(projectDir, 'documents'), { recursive: true })
    await fs.mkdir(path.join(projectDir, 'conversations'), { recursive: true })

    this.store.projects.push(project)
    await this.save()

    return project
  }

  async listProjects(): Promise<Project[]> {
    return this.store.projects
  }

  async getProject(id: string): Promise<Project | undefined> {
    return this.store.projects.find(p => p.id === id)
  }

  async updateProject(id: string, updates: Partial<Project>): Promise<Project> {
    const index = this.store.projects.findIndex(p => p.id === id)
    if (index === -1) {
      throw new Error('项目不存在')
    }

    this.store.projects[index] = {
      ...this.store.projects[index],
      ...updates,
      updatedAt: new Date(),
    }
    await this.save()

    return this.store.projects[index]
  }

  async deleteProject(id: string): Promise<void> {
    const projectDir = path.join(this.dataDir, 'projects', id)
    await fs.rm(projectDir, { recursive: true, force: true })

    this.store.projects = this.store.projects.filter(p => p.id !== id)
    this.store.categories = this.store.categories.filter(c => c.projectId !== id)
    this.store.documents = this.store.documents.filter(d => d.projectId !== id)
    await this.save()
  }

  // ============ 分类操作 ============

  async createCategory(projectId: string, name: string, color?: string): Promise<Category> {
    const project = await this.getProject(projectId)
    if (!project) {
      throw new Error('项目不存在')
    }

    // 计算排序顺序
    const projectCategories = this.store.categories.filter(c => c.projectId === projectId)
    const maxOrder = projectCategories.reduce((max, c) => Math.max(max, c.order), -1)

    const category: Category = {
      id: uuidv4(),
      projectId,
      name,
      color,
      order: maxOrder + 1,
      createdAt: new Date(),
    }

    this.store.categories.push(category)
    await this.save()

    return category
  }

  async listCategories(projectId: string): Promise<Category[]> {
    return this.store.categories
      .filter(c => c.projectId === projectId)
      .sort((a, b) => a.order - b.order)
  }

  async getCategory(id: string): Promise<Category | undefined> {
    return this.store.categories.find(c => c.id === id)
  }

  async updateCategory(id: string, updates: Partial<Category>): Promise<Category> {
    const index = this.store.categories.findIndex(c => c.id === id)
    if (index === -1) {
      throw new Error('分类不存在')
    }

    this.store.categories[index] = {
      ...this.store.categories[index],
      ...updates,
    }
    await this.save()

    return this.store.categories[index]
  }

  async deleteCategory(id: string): Promise<void> {
    // 将该分类下的文档移到"未分类"
    this.store.documents = this.store.documents.map(d => {
      if (d.categoryId === id) {
        return { ...d, categoryId: undefined }
      }
      return d
    })

    this.store.categories = this.store.categories.filter(c => c.id !== id)
    await this.save()
  }

  async reorderCategories(projectId: string, categoryIds: string[]): Promise<void> {
    categoryIds.forEach((id, index) => {
      const category = this.store.categories.find(c => c.id === id && c.projectId === projectId)
      if (category) {
        category.order = index
      }
    })
    await this.save()
  }

  // ============ 文档操作 ============

  async createDocument(
    projectId: string,
    name: string,
    type: Document['type'],
    categoryId?: string
  ): Promise<Document> {
    const project = await this.getProject(projectId)
    if (!project) {
      throw new Error('项目不存在')
    }

    // 检查同一项目下是否已存在同名文档
    const existingDoc = this.store.documents.find(
      d => d.projectId === projectId && d.name === name
    )
    if (existingDoc) {
      throw new Error(`文档"${name}"已存在，请使用不同的名称`)
    }

    const doc: Document = {
      id: uuidv4(),
      projectId,
      categoryId,
      name,
      type,
      filePath: '',
      createdAt: new Date(),
      updatedAt: new Date(),
    }

    // 确定文件路径
    const subDir = type === 'spreadsheet' ? 'spreadsheets' : type === 'conversation' ? 'conversations' : 'documents'
    const ext = type === 'spreadsheet' ? '.xlsx' : '.json'
    const docDir = path.join(this.dataDir, 'projects', projectId, subDir)

    // 确保目录存在（为旧项目补创建目录）
    await fs.mkdir(docDir, { recursive: true })

    doc.filePath = path.join(docDir, `${doc.id}${ext}`)

    this.store.documents.push(doc)
    await this.save()

    return doc
  }

  async listDocuments(projectId?: string, categoryId?: string): Promise<Document[]> {
    let docs = this.store.documents

    if (projectId) {
      docs = docs.filter(d => d.projectId === projectId)
    }

    if (categoryId !== undefined) {
      // categoryId 为 null 表示未分类
      if (categoryId === null || categoryId === '') {
        docs = docs.filter(d => !d.categoryId)
      } else {
        docs = docs.filter(d => d.categoryId === categoryId)
      }
    }

    return docs
  }

  async getDocument(id: string): Promise<Document | undefined> {
    return this.store.documents.find(d => d.id === id)
  }

  async updateDocument(id: string, updates: Partial<Document>): Promise<Document> {
    const index = this.store.documents.findIndex(d => d.id === id)
    if (index === -1) {
      throw new Error('文档不存在')
    }

    this.store.documents[index] = {
      ...this.store.documents[index],
      ...updates,
      updatedAt: new Date(),
    }
    await this.save()

    return this.store.documents[index]
  }

  async moveDocument(documentId: string, targetProjectId: string, targetCategoryId?: string): Promise<Document> {
    const doc = await this.getDocument(documentId)
    if (!doc) {
      throw new Error('文档不存在')
    }

    const targetProject = await this.getProject(targetProjectId)
    if (!targetProject) {
      throw new Error('目标项目不存在')
    }

    // 如果跨项目移动，需要移动文件
    if (doc.projectId !== targetProjectId) {
      const oldPath = doc.filePath
      const subDir = doc.type === 'spreadsheet' ? 'spreadsheets' : 'documents'
      const ext = doc.type === 'spreadsheet' ? '.xlsx' : '.md'
      const newPath = path.join(
        this.dataDir,
        'projects',
        targetProjectId,
        subDir,
        `${doc.id}${ext}`
      )

      try {
        await fs.rename(oldPath, newPath)
        doc.filePath = newPath
      } catch (e) {
        // 如果移动失败，尝试复制后删除
        try {
          await fs.copyFile(oldPath, newPath)
          await fs.unlink(oldPath)
          doc.filePath = newPath
        } catch {
          throw new Error('移动文件失败')
        }
      }
    }

    doc.projectId = targetProjectId
    doc.categoryId = targetCategoryId
    doc.updatedAt = new Date()

    await this.save()
    return doc
  }

  async deleteDocument(id: string): Promise<void> {
    const doc = await this.getDocument(id)
    if (doc) {
      try {
        await fs.unlink(doc.filePath)
      } catch {
        // 文件可能不存在
      }
    }

    this.store.documents = this.store.documents.filter(d => d.id !== id)
    await this.save()
  }

  // ============ 辅助方法 ============

  // 获取上传目录
  getUploadsDir(): string {
    return path.join(this.dataDir, 'uploads')
  }

  // 获取项目目录
  getProjectDir(projectId: string): string {
    return path.join(this.dataDir, 'projects', projectId)
  }

  // 获取数据目录
  getDataDir(): string {
    return this.dataDir
  }

  // ============ 文件管理 ============

  // 列出已上传的文件
  async listUploadedFiles(): Promise<Array<{
    name: string
    path: string
    size: number
    uploadedAt: Date
  }>> {
    const uploadsDir = this.getUploadsDir()
    try {
      const files = await fs.readdir(uploadsDir)
      const fileInfos = await Promise.all(
        files.map(async (fileName) => {
          const filePath = path.join(uploadsDir, fileName)
          const stat = await fs.stat(filePath)
          // 从文件名中提取原始名称（去掉时间戳前缀）
          const originalName = fileName.replace(/^\d+_/, '')
          return {
            name: originalName,
            path: filePath,
            size: stat.size,
            uploadedAt: stat.birthtime || stat.mtime,
          }
        })
      )
      return fileInfos.sort((a, b) => b.uploadedAt.getTime() - a.uploadedAt.getTime())
    } catch {
      return []
    }
  }

  // 删除已上传的文件
  async deleteUploadedFile(filePath: string): Promise<void> {
    // 确保只能删除 uploads 目录中的文件
    const uploadsDir = this.getUploadsDir()
    if (!filePath.startsWith(uploadsDir)) {
      throw new Error('无效的文件路径')
    }
    await fs.unlink(filePath)
  }

  // ============ 数据备份与恢复 ============

  // 导出所有数据
  async exportAllData(): Promise<{
    projects: Project[]
    categories: Category[]
    documents: Document[]
    exportedAt: string
    version: string
  }> {
    return {
      ...this.store,
      exportedAt: new Date().toISOString(),
      version: '1.0.0',
    }
  }

  // 获取数据统计信息
  async getDataStats(): Promise<{
    projectCount: number
    documentCount: number
    uploadedFileCount: number
    totalSize: number
  }> {
    const uploadedFiles = await this.listUploadedFiles()
    const uploadedSize = uploadedFiles.reduce((sum, f) => sum + f.size, 0)

    // 计算项目文件大小
    let projectsSize = 0
    try {
      const projectsDir = path.join(this.dataDir, 'projects')
      projectsSize = await this.calculateDirSize(projectsDir)
    } catch {
      // 目录可能不存在
    }

    return {
      projectCount: this.store.projects.length,
      documentCount: this.store.documents.length,
      uploadedFileCount: uploadedFiles.length,
      totalSize: uploadedSize + projectsSize,
    }
  }

  // 计算目录大小
  private async calculateDirSize(dirPath: string): Promise<number> {
    let size = 0
    try {
      const items = await fs.readdir(dirPath, { withFileTypes: true })
      for (const item of items) {
        const itemPath = path.join(dirPath, item.name)
        if (item.isDirectory()) {
          size += await this.calculateDirSize(itemPath)
        } else {
          const stat = await fs.stat(itemPath)
          size += stat.size
        }
      }
    } catch {
      // 忽略错误
    }
    return size
  }

  // ============ 项目归档 ============

  /**
   * 归档项目到指定目录
   * 将项目文件夹压缩为 zip 文件，并导出项目元数据
   */
  async archiveProject(projectId: string): Promise<{ success: boolean; archivePath?: string; error?: string }> {
    const project = await this.getProject(projectId)
    if (!project) {
      return { success: false, error: '项目不存在' }
    }

    // 弹出保存对话框让用户选择保存位置
    const result = await dialog.showSaveDialog({
      title: '归档项目',
      defaultPath: `${project.name}_archive_${new Date().toISOString().slice(0, 10)}.zip`,
      filters: [{ name: 'ZIP 压缩文件', extensions: ['zip'] }],
    })

    if (result.canceled || !result.filePath) {
      return { success: false, error: '用户取消' }
    }

    const archivePath = result.filePath

    try {
      // 收集项目相关的元数据
      const projectCategories = this.store.categories.filter(c => c.projectId === projectId)
      const projectDocuments = this.store.documents.filter(d => d.projectId === projectId)

      const metadata = {
        project,
        categories: projectCategories,
        documents: projectDocuments,
        exportedAt: new Date().toISOString(),
        version: '1.0.0',
      }

      // 创建压缩文件
      const output = createWriteStream(archivePath)
      const archive = archiver('zip', { zlib: { level: 9 } })

      return new Promise((resolve) => {
        output.on('close', () => {
          resolve({ success: true, archivePath })
        })

        archive.on('error', (err) => {
          resolve({ success: false, error: err.message })
        })

        archive.pipe(output)

        // 添加项目元数据文件
        archive.append(JSON.stringify(metadata, null, 2), { name: 'metadata.json' })

        // 添加项目文件夹
        const projectDir = path.join(this.dataDir, 'projects', projectId)
        archive.directory(projectDir, 'project')

        archive.finalize()
      })
    } catch (error: any) {
      return { success: false, error: error.message }
    }
  }

  /**
   * 获取归档目录（默认为用户文档目录）
   */
  getArchiveDir(): string {
    return app.getPath('documents')
  }

  // ============ 项目导入 ============

  /**
   * 从归档文件导入项目
   */
  async importProject(
    archivePath: string,
    options: {
      conflictResolution: 'skip' | 'overwrite' | 'rename'
    } = { conflictResolution: 'skip' }
  ): Promise<{ success: boolean; projectId?: string; error?: string; skipped?: boolean }> {

    try {
      // 检查归档文件是否存在
      await fs.access(archivePath)
    } catch {
      return { success: false, error: '归档文件不存在' }
    }

    // 创建临时目录
    const tempDir = path.join(this.dataDir, 'temp', `import_${Date.now()}`)
    await fs.mkdir(tempDir, { recursive: true })

    try {
      // 解压缩文件
      await this.extractArchive(archivePath, tempDir)

      // 读取元数据
      const metadataPath = path.join(tempDir, 'metadata.json')
      let metadata
      try {
        const metadataContent = await fs.readFile(metadataPath, 'utf-8')
        metadata = JSON.parse(metadataContent)
      } catch {
        return { success: false, error: '无效的归档文件格式' }
      }

      // 验证元数据
      if (!metadata.project || !metadata.version) {
        return { success: false, error: '无效的归档元数据' }
      }

      // 检查项目名称冲突
      const existingProject = this.store.projects.find(p => p.name === metadata.project.name)

      if (existingProject) {
        if (options.conflictResolution === 'skip') {
          return { success: true, skipped: true, error: '项目名称冲突，已跳过' }
        } else if (options.conflictResolution === 'overwrite') {
          // 删除现有项目及其数据
          await this.deleteProject(existingProject.id)
        } else if (options.conflictResolution === 'rename') {
          // 重命名导入的项目
          metadata.project.name = `${metadata.project.name}_${new Date().toISOString().slice(0, 10)}`
        }
      }

      // 创建新项目
      const newProject = await this.createProject(
        metadata.project.name,
        metadata.project.description
      )

      // 导入分类（如果有）
      if (metadata.categories && metadata.categories.length > 0) {
        for (const category of metadata.categories) {
          await this.createCategory(
            newProject.id,
            category.name,
            category.color
          )
        }
      }

      // 导入文档（如果有）
      if (metadata.documents && metadata.documents.length > 0) {
        for (const doc of metadata.documents) {
          const oldDocPath = path.join(tempDir, 'project', path.basename(doc.filePath))

          try {
            await fs.access(oldDocPath)

            // 创建新文档
            await this.createDocument(
              newProject.id,
              doc.name,
              doc.type,
              doc.categoryId
            )

            // 复制文件内容
            const newDoc = this.store.documents.find(d =>
              d.projectId === newProject.id &&
              d.name === doc.name &&
              d.type === doc.type
            )

            if (newDoc) {
              await fs.copyFile(oldDocPath, newDoc.filePath)

              // 更新元数据
              if (doc.metadata) {
                newDoc.metadata = doc.metadata
              }
              newDoc.updatedAt = new Date(doc.updatedAt)
              newDoc.createdAt = new Date(doc.createdAt)
            }
          } catch (fileError) {
            console.warn(`[ProjectService] 无法复制文档文件: ${doc.name}`, fileError)
          }
        }
      }

      await this.save()
      return { success: true, projectId: newProject.id }

    } catch (error: any) {
      return { success: false, error: error.message }
    } finally {
      // 清理临时目录
      try {
        await fs.rm(tempDir, { recursive: true, force: true })
      } catch {
        // 忽略清理错误
      }
    }
  }

  /**
   * 解压缩文件到指定目录
   */
  private async extractArchive(archivePath: string, extractTo: string): Promise<void> {
    const { execSync } = await import('child_process')

    try {
      // 尝试使用系统自带的解压缩命令
      if (process.platform === 'win32') {
        execSync(`powershell -Command "Expand-Archive -Path '${archivePath}' -DestinationPath '${extractTo}' -Force"`)
      } else {
        execSync(`unzip -q '${archivePath}' -d '${extractTo}'`)
      }
    } catch (error: any) {
      // 如果系统解压缩失败，抛出错误
      throw new Error(`解压缩失败: ${error?.message || String(error)}`)
    }
  }

  /**
   * 从选择器导入项目
   */
  async importProjectFromDialog(
    conflictResolution: 'skip' | 'overwrite' | 'rename' = 'skip'
  ): Promise<{ success: boolean; projectId?: string; error?: string; skipped?: boolean }> {
    const result = await dialog.showOpenDialog({
      title: '选择要导入的项目归档',
      filters: [
        { name: 'ZIP 压缩文件', extensions: ['zip'] },
        { name: '所有文件', extensions: ['*'] }
      ],
      properties: ['openFile']
    })

    if (result.canceled || result.filePaths.length === 0) {
      return { success: false, error: '用户取消' }
    }

    return await this.importProject(result.filePaths[0], { conflictResolution })
  }
}
