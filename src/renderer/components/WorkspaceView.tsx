import { useState, useEffect, useRef } from 'react'

interface Project {
  id: string
  name: string
  description?: string
  createdAt: Date
}

interface Category {
  id: string
  projectId: string
  name: string
  color?: string
  order: number
}

interface Document {
  id: string
  projectId: string
  categoryId?: string
  name: string
  type: 'spreadsheet' | 'document' | 'report' | 'conversation'
}

interface ColumnFormat {
  type: 'general' | 'text' | 'number' | 'currency' | 'percentage' | 'date' | 'datetime'
  decimals?: number
  currencySymbol?: string
  dateFormat?: string
  thousandSeparator?: boolean
}

interface SpreadsheetColumn {
  key: string
  name: string
  type?: 'text' | 'number' | 'date' | 'formula'
  format?: ColumnFormat
}

interface SpreadsheetData {
  columns: SpreadsheetColumn[]
  rows: Record<string, any>[]
}

interface FormattedCell {
  raw: any
  formatted: string
  isFormula: boolean
  error?: string
}

interface FormattedSpreadsheet {
  columns: SpreadsheetColumn[]
  rows: Array<Record<string, FormattedCell>>
}

interface Message {
  id: string
  role: 'user' | 'assistant'
  content: string
}

interface EditingCell {
  rowIndex: number
  columnKey: string
}

const CATEGORY_COLORS = [
  '#ef4444', '#f97316', '#eab308', '#22c55e', '#14b8a6',
  '#3b82f6', '#8b5cf6', '#ec4899', '#6b7280'
]

export function WorkspaceView() {
  const [projects, setProjects] = useState<Project[]>([])
  const [currentProject, setCurrentProject] = useState<Project | null>(null)
  const [categories, setCategories] = useState<Category[]>([])
  const [documents, setDocuments] = useState<Document[]>([])
  const [currentDoc, setCurrentDoc] = useState<Document | null>(null)
  const [spreadsheet, setSpreadsheet] = useState<SpreadsheetData | null>(null)
  const [formattedSpreadsheet, setFormattedSpreadsheet] = useState<FormattedSpreadsheet | null>(null)
  const [documentContent, setDocumentContent] = useState<string | null>(null)
  const [messages, setMessages] = useState<Message[]>([])
  const [input, setInput] = useState('')
  const [isProcessing, setIsProcessing] = useState(false)
  const [showNewProject, setShowNewProject] = useState(false)
  const [newProjectName, setNewProjectName] = useState('')
  const messagesEndRef = useRef<HTMLDivElement>(null)

  // 编辑状态
  const [editingCell, setEditingCell] = useState<EditingCell | null>(null)
  const [editValue, setEditValue] = useState('')
  const [showAddColumn, setShowAddColumn] = useState(false)
  const [newColumnName, setNewColumnName] = useState('')
  const editInputRef = useRef<HTMLInputElement>(null)

  // 分类状态
  const [showNewCategory, setShowNewCategory] = useState(false)
  const [newCategoryName, setNewCategoryName] = useState('')
  const [selectedCategory, setSelectedCategory] = useState<string | null>(null) // null = 全部, '' = 未分类
  const [contextMenu, setContextMenu] = useState<{
    x: number
    y: number
    doc: Document
  } | null>(null)

  // 列格式设置菜单
  const [columnFormatMenu, setColumnFormatMenu] = useState<{
    x: number
    y: number
    columnKey: string
    columnName: string
  } | null>(null)

  // 文档重命名状态
  const [renamingDoc, setRenamingDoc] = useState<Document | null>(null)
  const [newDocName, setNewDocName] = useState('')

  // 对话区高度（可拖拽调整）
  const [chatHeight, setChatHeight] = useState(200)
  const [isDragging, setIsDragging] = useState(false)
  const chatContainerRef = useRef<HTMLDivElement>(null)

  // 对话状态
  const [currentConversationId, setCurrentConversationId] = useState<string | null>(null)
  const [conversations, setConversations] = useState<Document[]>([])

  // 排序状态
  const [sortColumn, setSortColumn] = useState<string | null>(null)
  const [sortAscending, setSortAscending] = useState(true)

  // 加载项目列表
  useEffect(() => {
    loadProjects()
  }, [])

  // 项目变化时加载分类和文档
  useEffect(() => {
    if (currentProject) {
      loadCategories(currentProject.id)
      loadDocuments(currentProject.id)
      window.taskstack.workspace.setProject(currentProject.id)
      setSelectedCategory(null) // 重置分类选择
      // 清除当前对话并重置消息
      window.taskstack.workspace.clearHistory()
      setMessages([])
      setCurrentConversationId(null)
      // 清空表格和文档显示区域
      setCurrentDoc(null)
      setSpreadsheet(null)
      setDocumentContent(null)
    }
  }, [currentProject])

  // 文档变化时加载内容
  useEffect(() => {
    if (currentDoc) {
      // 必须等待 setDocument 完成后再加载内容
      window.taskstack.workspace.setDocument(currentDoc.id).then(async () => {
        if (currentDoc.type === 'spreadsheet') {
          setDocumentContent(null)
          loadSpreadsheet()
        } else {
          setSpreadsheet(null)
          // 加载文档/报告内容
          const content = await window.taskstack.document.getContent(currentDoc.id)
          setDocumentContent(content)
        }
      })
    }
  }, [currentDoc])

  // 自动滚动
  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' })
  }, [messages])

  // 编辑输入框聚焦
  useEffect(() => {
    if (editingCell && editInputRef.current) {
      editInputRef.current.focus()
      editInputRef.current.select()
    }
  }, [editingCell])

  // 关闭右键菜单
  useEffect(() => {
    const handleClick = () => {
      setContextMenu(null)
      setColumnFormatMenu(null)
    }
    document.addEventListener('click', handleClick)
    return () => document.removeEventListener('click', handleClick)
  }, [])

  // 拖拽调整对话区高度
  useEffect(() => {
    const handleMouseMove = (e: MouseEvent) => {
      if (!isDragging || !chatContainerRef.current) return
      const containerRect = chatContainerRef.current.parentElement?.getBoundingClientRect()
      if (!containerRect) return
      // 从底部向上计算高度
      const newHeight = containerRect.bottom - e.clientY
      // 限制最小和最大高度
      setChatHeight(Math.max(100, Math.min(500, newHeight)))
    }

    const handleMouseUp = () => {
      setIsDragging(false)
    }

    if (isDragging) {
      document.addEventListener('mousemove', handleMouseMove)
      document.addEventListener('mouseup', handleMouseUp)
      document.body.style.cursor = 'ns-resize'
      document.body.style.userSelect = 'none'
    }

    return () => {
      document.removeEventListener('mousemove', handleMouseMove)
      document.removeEventListener('mouseup', handleMouseUp)
      document.body.style.cursor = ''
      document.body.style.userSelect = ''
    }
  }, [isDragging])

  const loadProjects = async () => {
    const list = await window.taskstack.project.list()
    setProjects(list)
  }

  const loadCategories = async (projectId: string) => {
    const list = await window.taskstack.category.list(projectId)
    setCategories(list)
  }

  const loadDocuments = async (projectId: string) => {
    const list = await window.taskstack.document.list(projectId)
    // 分离对话和其他文档
    setConversations(list.filter((d: Document) => d.type === 'conversation'))
    setDocuments(list.filter((d: Document) => d.type !== 'conversation'))
  }

  const loadConversation = async (conversationId: string) => {
    const data = await window.taskstack.workspace.loadConversation(conversationId)
    if (data) {
      setCurrentConversationId(conversationId)
      // 确保 messages 是数组
      const msgs = Array.isArray(data.messages) ? data.messages : []
      setMessages(msgs.map((m: any, i: number) => ({
        id: `${i}`,
        role: m.role,
        content: m.content,
      })))
    }
  }

  const startNewConversation = async () => {
    await window.taskstack.workspace.clearHistory()
    setMessages([])
    setCurrentConversationId(null)
  }

  const handleDeleteConversation = async (conversationId: string, conversationName: string) => {
    if (!confirm(`确定要删除对话 "${conversationName}" 吗？`)) return
    try {
      await window.taskstack.workspace.deleteConversation(conversationId)
      // 刷新对话列表
      if (currentProject) {
        loadDocuments(currentProject.id)
      }
      // 如果删除的是当前对话，清空当前对话
      if (currentConversationId === conversationId) {
        setMessages([])
        setCurrentConversationId(null)
      }
    } catch (error) {
      console.error('删除对话失败:', error)
    }
  }

  const loadSpreadsheet = async () => {
    const data = await window.taskstack.workspace.getSpreadsheet()
    setSpreadsheet(data)
    // 同时加载格式化后的数据
    const formatted = await window.taskstack.workspace.getFormattedSpreadsheet()
    setFormattedSpreadsheet(formatted)
  }

  const createProject = async () => {
    if (!newProjectName.trim()) return
    const project = await window.taskstack.project.create(newProjectName)
    setProjects([...projects, project])
    setCurrentProject(project)
    setNewProjectName('')
    setShowNewProject(false)
  }

  // 归档项目
  const handleArchiveProject = async () => {
    if (!currentProject) return
    try {
      const result = await window.taskstack.project.archive(currentProject.id)
      if (result.success) {
        alert(`项目已归档到: ${result.archivePath}`)
      } else if (result.error !== '用户取消') {
        alert(`归档失败: ${result.error}`)
      }
    } catch (error: any) {
      console.error('归档项目失败:', error)
      alert(`归档失败: ${error.message}`)
    }
  }

  // 删除项目
  const handleDeleteProject = async () => {
    if (!currentProject) return
    const confirmed = confirm(`确定要删除项目 "${currentProject.name}" 吗？\n这将删除该项目的所有分类、文档和对话记录，此操作不可恢复！`)
    if (!confirmed) return

    try {
      await window.taskstack.project.delete(currentProject.id)
      // 刷新项目列表
      const updatedProjects = projects.filter(p => p.id !== currentProject.id)
      setProjects(updatedProjects)
      setCurrentProject(null)
      setDocuments([])
      setCategories([])
      setConversations([])
      setCurrentDoc(null)
      setSpreadsheet(null)
    } catch (error: any) {
      console.error('删除项目失败:', error)
      alert(`删除失败: ${error.message}`)
    }
  }

  const createCategory = async () => {
    if (!newCategoryName.trim() || !currentProject) return
    const color = CATEGORY_COLORS[categories.length % CATEGORY_COLORS.length]
    const category = await window.taskstack.category.create(
      currentProject.id,
      newCategoryName,
      color
    )
    setCategories([...categories, category])
    setNewCategoryName('')
    setShowNewCategory(false)
  }

  const deleteCategory = async (categoryId: string) => {
    await window.taskstack.category.delete(categoryId)
    setCategories(categories.filter(c => c.id !== categoryId))
    if (selectedCategory === categoryId) {
      setSelectedCategory(null)
    }
    // 刷新文档列表
    if (currentProject) {
      loadDocuments(currentProject.id)
    }
  }

  const moveDocument = async (doc: Document, targetCategoryId?: string) => {
    if (!currentProject) return
    await window.taskstack.document.move(doc.id, currentProject.id, targetCategoryId)
    loadDocuments(currentProject.id)
    setContextMenu(null)
  }

  const handleUpload = async () => {
    const filePath = await window.taskstack.file.select()
    if (!filePath) return

    setIsProcessing(true)
    try {
      const result = await window.taskstack.file.upload(filePath)
      setMessages(prev => [
        ...prev,
        {
          id: Date.now().toString(),
          role: 'assistant',
          content: result.summary,
        },
      ])
    } catch (e: any) {
      setMessages(prev => [
        ...prev,
        {
          id: Date.now().toString(),
          role: 'assistant',
          content: `上传失败: ${e.message}`,
        },
      ])
    }
    setIsProcessing(false)
  }

  const handleSend = async () => {
    if (!input.trim() || isProcessing) return
    if (!currentProject) {
      setMessages(prev => [
        ...prev,
        {
          id: Date.now().toString(),
          role: 'assistant',
          content: '请先选择或创建一个项目',
        },
      ])
      return
    }

    const userMessage = input.trim()
    setInput('')
    setMessages(prev => [
      ...prev,
      { id: Date.now().toString(), role: 'user', content: userMessage },
    ])

    setIsProcessing(true)
    try {
      const result = await window.taskstack.workspace.process(userMessage)
      setMessages(prev => [
        ...prev,
        {
          id: (Date.now() + 1).toString(),
          role: 'assistant',
          content: result.response,
        },
      ])

      // 刷新文档列表（包含对话）
      const updatedDocs = await window.taskstack.document.list(currentProject.id)
      setConversations(updatedDocs.filter((d: Document) => d.type === 'conversation'))
      setDocuments(updatedDocs.filter((d: Document) => d.type !== 'conversation'))

      // 更新当前对话ID
      if (result.conversationId) {
        setCurrentConversationId(result.conversationId)
      }

      // 如果 AI 创建了新文档，自动选中它
      if (result.currentDocumentId) {
        const newDoc = updatedDocs.find((d: Document) => d.id === result.currentDocumentId)
        if (newDoc && newDoc.type !== 'conversation' && (!currentDoc || currentDoc.id !== newDoc.id)) {
          setCurrentDoc(newDoc)
        }
      }

      // 刷新表格数据
      await loadSpreadsheet()
    } catch (e: any) {
      setMessages(prev => [
        ...prev,
        {
          id: (Date.now() + 1).toString(),
          role: 'assistant',
          content: `处理失败: ${e.message}`,
        },
      ])
    }
    setIsProcessing(false)
  }

  const exportSpreadsheet = async () => {
    if (!spreadsheet) return
    const path = await window.taskstack.spreadsheet.export(spreadsheet)
    if (path) {
      setMessages(prev => [
        ...prev,
        {
          id: Date.now().toString(),
          role: 'assistant',
          content: `表格已导出到: ${path}`,
        },
      ])
    }
  }

  // 表格编辑功能
  const startEditing = (rowIndex: number, columnKey: string, currentValue: any) => {
    setEditingCell({ rowIndex, columnKey })
    setEditValue(String(currentValue ?? ''))
  }

  const cancelEditing = () => {
    setEditingCell(null)
    setEditValue('')
  }

  const saveCell = async () => {
    if (!editingCell) return

    // 检查是否有选中的文档
    if (!currentDoc) {
      console.error('请先选择一个文档')
      cancelEditing()
      return
    }

    try {
      const updatedSpreadsheet = await window.taskstack.workspace.updateCell(
        editingCell.rowIndex,
        editingCell.columnKey,
        editValue
      )
      if (updatedSpreadsheet) {
        setSpreadsheet(updatedSpreadsheet)
      }
    } catch (e: any) {
      console.error('保存单元格失败:', e.message)
      // 刷新表格数据以确保同步
      loadSpreadsheet()
    }

    cancelEditing()
  }

  const handleCellKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'Enter') {
      saveCell()
    } else if (e.key === 'Escape') {
      cancelEditing()
    }
  }

  const addRow = async () => {
    if (!currentDoc) {
      console.error('请先选择一个文档')
      return
    }
    try {
      const updatedSpreadsheet = await window.taskstack.workspace.addRow()
      if (updatedSpreadsheet) {
        setSpreadsheet(updatedSpreadsheet)
      }
    } catch (e: any) {
      console.error('添加行失败:', e.message)
      loadSpreadsheet()
    }
  }

  const deleteRow = async (rowIndex: number) => {
    if (!currentDoc) {
      console.error('请先选择一个文档')
      return
    }
    try {
      const updatedSpreadsheet = await window.taskstack.workspace.deleteRow(rowIndex)
      if (updatedSpreadsheet) {
        setSpreadsheet(updatedSpreadsheet)
      }
    } catch (e: any) {
      console.error('删除行失败:', e.message)
      loadSpreadsheet()
    }
  }

  const addColumn = async () => {
    if (!newColumnName.trim()) return
    if (!currentDoc) {
      console.error('请先选择一个文档')
      return
    }

    try {
      const updatedSpreadsheet = await window.taskstack.workspace.addColumn(newColumnName)
      if (updatedSpreadsheet) {
        setSpreadsheet(updatedSpreadsheet)
      }
      setNewColumnName('')
      setShowAddColumn(false)
    } catch (e: any) {
      console.error('添加列失败:', e.message)
      loadSpreadsheet()
    }
  }

  // 排序表格
  const sortByColumn = async (columnKey: string) => {
    if (!currentDoc) {
      console.error('请先选择一个文档')
      return
    }

    // 如果点击同一列，切换排序方向；否则默认升序
    const newAscending = sortColumn === columnKey ? !sortAscending : true
    setSortColumn(columnKey)
    setSortAscending(newAscending)

    try {
      const updatedSpreadsheet = await window.taskstack.workspace.sortSpreadsheet(columnKey, newAscending)
      if (updatedSpreadsheet) {
        setSpreadsheet(updatedSpreadsheet)
        loadFormattedSpreadsheet()
      }
    } catch (e: any) {
      console.error('排序失败:', e.message)
      loadSpreadsheet()
    }
  }

  // 过滤文档
  const filteredDocuments = documents.filter(doc => {
    if (selectedCategory === null) return true // 全部
    if (selectedCategory === '') return !doc.categoryId // 未分类
    return doc.categoryId === selectedCategory
  })

  // 右键菜单
  const handleDocContextMenu = (e: React.MouseEvent, doc: Document) => {
    e.preventDefault()
    setContextMenu({ x: e.clientX, y: e.clientY, doc })
  }

  // 开始重命名文档
  const startRenameDoc = (doc: Document) => {
    setRenamingDoc(doc)
    setNewDocName(doc.name)
    setContextMenu(null)
  }

  // 完成重命名
  const finishRenameDoc = async () => {
    if (!renamingDoc || !newDocName.trim()) {
      setRenamingDoc(null)
      setNewDocName('')
      return
    }

    try {
      await window.taskstack.document.update(renamingDoc.id, { name: newDocName.trim() })
      if (currentProject) {
        loadDocuments(currentProject.id)
      }
      // 如果重命名的是当前文档，更新 currentDoc
      if (currentDoc?.id === renamingDoc.id) {
        setCurrentDoc({ ...currentDoc, name: newDocName.trim() })
      }
    } catch (error) {
      console.error('重命名文档失败:', error)
    }

    setRenamingDoc(null)
    setNewDocName('')
  }

  // 复制文档名称到剪贴板
  const copyDocName = async (doc: Document) => {
    try {
      await navigator.clipboard.writeText(doc.name)
    } catch (error) {
      console.error('复制失败:', error)
    }
    setContextMenu(null)
  }

  // 列标题右键菜单
  const handleColumnContextMenu = (e: React.MouseEvent, columnKey: string, columnName: string) => {
    e.preventDefault()
    setColumnFormatMenu({ x: e.clientX, y: e.clientY, columnKey, columnName })
  }

  // 设置列格式
  const setColumnFormat = async (columnKey: string, format: ColumnFormat) => {
    if (!currentDoc) return
    try {
      const updated = await window.taskstack.workspace.setColumnFormat(columnKey, format)
      if (updated) {
        setSpreadsheet(updated)
        // 重新加载格式化数据
        const formatted = await window.taskstack.workspace.getFormattedSpreadsheet()
        setFormattedSpreadsheet(formatted)
      }
    } catch (e: any) {
      console.error('设置列格式失败:', e.message)
    }
    setColumnFormatMenu(null)
  }

  // 获取格式化后的单元格显示值
  const getFormattedCellValue = (rowIndex: number, columnKey: string): FormattedCell | null => {
    if (!formattedSpreadsheet) return null
    const row = formattedSpreadsheet.rows[rowIndex]
    if (!row) return null
    return row[columnKey] || null
  }

  // 获取单元格的原始值（用于编辑）
  const getRawCellValue = (rowIndex: number, columnKey: string): any => {
    if (!spreadsheet) return ''
    const row = spreadsheet.rows[rowIndex]
    if (!row) return ''
    return row[columnKey] ?? ''
  }

  return (
    <div className="h-full flex overflow-hidden">
      {/* 左侧 - 项目、分类和文档列表 */}
      <div className="w-56 flex-shrink-0 border-r border-paper-400 flex flex-col bg-paper-100">
        {/* 项目选择 */}
        <div className="p-2 border-b border-paper-400">
          <div className="flex items-center justify-between mb-1">
            <span className="text-xs text-ink-500 uppercase">项目</span>
            <button
              onClick={() => setShowNewProject(true)}
              className="text-xs text-primary-600 hover:text-primary-500"
            >
              +
            </button>
          </div>

          {showNewProject && (
            <div className="mb-2">
              <input
                type="text"
                value={newProjectName}
                onChange={e => setNewProjectName(e.target.value)}
                onKeyDown={e => {
                  if (e.key === 'Enter') createProject()
                  if (e.key === 'Escape') setShowNewProject(false)
                }}
                placeholder="项目名称"
                className="w-full bg-paper-200 border border-paper-500 rounded px-2 py-1 text-xs text-ink-800"
                autoFocus
              />
            </div>
          )}

          <select
            value={currentProject?.id || ''}
            onChange={e => {
              const p = projects.find(p => p.id === e.target.value)
              setCurrentProject(p || null)
            }}
            className="w-full bg-paper-200 border border-paper-500 rounded px-2 py-1 text-xs text-ink-800"
          >
            <option value="">选择项目...</option>
            {projects.map(p => (
              <option key={p.id} value={p.id}>
                {p.name}
              </option>
            ))}
          </select>
        </div>

        {/* 分类列表 */}
        {currentProject && (
          <div className="p-2 border-b border-paper-400">
            <div className="flex items-center justify-between mb-1">
              <span className="text-xs text-ink-500 uppercase">分类</span>
              <button
                onClick={() => setShowNewCategory(true)}
                className="text-xs text-primary-600 hover:text-primary-500"
              >
                +
              </button>
            </div>

            {showNewCategory && (
              <div className="mb-2">
                <input
                  type="text"
                  value={newCategoryName}
                  onChange={e => setNewCategoryName(e.target.value)}
                  onKeyDown={e => {
                    if (e.key === 'Enter') createCategory()
                    if (e.key === 'Escape') setShowNewCategory(false)
                  }}
                  placeholder="分类名称"
                  className="w-full bg-paper-200 border border-paper-500 rounded px-2 py-1 text-xs text-ink-800"
                  autoFocus
                />
              </div>
            )}

            <div className="space-y-0.5">
              <button
                onClick={() => setSelectedCategory(null)}
                className={`w-full text-left px-2 py-1 rounded text-xs ${
                  selectedCategory === null
                    ? 'bg-primary-200 text-primary-700'
                    : 'text-ink-600 hover:bg-paper-300'
                }`}
              >
                全部 ({documents.length})
              </button>
              <button
                onClick={() => setSelectedCategory('')}
                className={`w-full text-left px-2 py-1 rounded text-xs ${
                  selectedCategory === ''
                    ? 'bg-primary-200 text-primary-700'
                    : 'text-ink-600 hover:bg-paper-300'
                }`}
              >
                未分类 ({documents.filter(d => !d.categoryId).length})
              </button>
              {categories.map(cat => (
                <div key={cat.id} className="flex items-center group">
                  <button
                    onClick={() => setSelectedCategory(cat.id)}
                    className={`flex-1 text-left px-2 py-1 rounded text-xs flex items-center gap-1 ${
                      selectedCategory === cat.id
                        ? 'bg-primary-200 text-primary-700'
                        : 'text-ink-600 hover:bg-paper-300'
                    }`}
                  >
                    <span
                      className="w-2 h-2 rounded-full"
                      style={{ backgroundColor: cat.color || '#6b7280' }}
                    />
                    <span className="truncate">{cat.name}</span>
                    <span className="text-ink-400">
                      ({documents.filter(d => d.categoryId === cat.id).length})
                    </span>
                  </button>
                  <button
                    onClick={() => deleteCategory(cat.id)}
                    className="opacity-0 group-hover:opacity-100 px-1 text-red-500 hover:text-red-600 text-xs"
                    title="删除分类"
                  >
                    ×
                  </button>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* 文档列表 */}
        <div className="flex-1 overflow-y-auto p-2">
          <div className="text-xs text-ink-500 uppercase mb-1">文档</div>
          {filteredDocuments.length === 0 ? (
            <div className="text-xs text-ink-400 text-center py-2">
              暂无文档
            </div>
          ) : (
            <div className="space-y-0.5">
              {filteredDocuments.map(doc => (
                <div
                  key={doc.id}
                  onContextMenu={e => handleDocContextMenu(e, doc)}
                  className={`w-full text-left px-2 py-1 rounded text-xs flex items-center gap-1 ${
                    currentDoc?.id === doc.id
                      ? 'bg-primary-200 text-primary-700'
                      : 'text-ink-600 hover:bg-paper-300'
                  }`}
                >
                  <span>
                    {doc.type === 'spreadsheet' ? '📊' : doc.type === 'report' ? '📄' : '📝'}
                  </span>
                  {renamingDoc?.id === doc.id ? (
                    <input
                      type="text"
                      value={newDocName}
                      onChange={(e) => setNewDocName(e.target.value)}
                      onBlur={finishRenameDoc}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') {
                          finishRenameDoc()
                        } else if (e.key === 'Escape') {
                          setRenamingDoc(null)
                          setNewDocName('')
                        }
                      }}
                      autoFocus
                      className="flex-1 bg-white border border-primary-400 rounded px-1 py-0.5 text-xs outline-none"
                      onClick={(e) => e.stopPropagation()}
                    />
                  ) : (
                    <button
                      onClick={() => setCurrentDoc(doc)}
                      className="flex-1 text-left truncate"
                    >
                      {doc.name}
                    </button>
                  )}
                </div>
              ))}
            </div>
          )}

          {/* 对话历史 */}
          {currentProject && (
            <div className="mt-4">
              <div className="flex items-center justify-between mb-1">
                <span className="text-xs text-ink-500 uppercase">对话历史</span>
                <button
                  onClick={startNewConversation}
                  className="text-xs text-primary-600 hover:text-primary-500"
                  title="新建对话"
                >
                  +
                </button>
              </div>
              {conversations.length === 0 ? (
                <div className="text-xs text-ink-400 text-center py-2">
                  暂无对话记录
                </div>
              ) : (
                <div className="space-y-0.5">
                  {conversations.map(conv => (
                    <div
                      key={conv.id}
                      className={`w-full text-left px-2 py-1 rounded text-xs flex items-center gap-1 group ${
                        currentConversationId === conv.id
                          ? 'bg-primary-200 text-primary-700'
                          : 'text-ink-600 hover:bg-paper-300'
                      }`}
                    >
                      <button
                        onClick={() => loadConversation(conv.id)}
                        className="flex-1 flex items-center gap-1 min-w-0"
                      >
                        <span>💬</span>
                        <span className="truncate">{conv.name}</span>
                      </button>
                      <button
                        onClick={(e) => {
                          e.stopPropagation()
                          handleDeleteConversation(conv.id, conv.name)
                        }}
                        className="opacity-0 group-hover:opacity-100 text-red-500 hover:text-red-600 p-0.5"
                        title="删除对话"
                      >
                        ×
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>

        {/* 底部操作区 - 项目归档和删除 */}
        {currentProject && (
          <div className="p-2 border-t border-paper-400 flex gap-2">
            <button
              onClick={handleArchiveProject}
              className="flex-1 text-xs px-2 py-1.5 text-ink-600 hover:bg-paper-300 rounded border border-paper-400"
              title="归档项目"
            >
              📦 归档
            </button>
            <button
              onClick={handleDeleteProject}
              className="flex-1 text-xs px-2 py-1.5 text-red-600 hover:bg-red-50 rounded border border-red-200"
              title="删除项目"
            >
              🗑️ 删除
            </button>
          </div>
        )}
      </div>

      {/* 主内容区 - 表格 + 底部对话 */}
      <div className="flex-1 min-w-0 flex flex-col overflow-hidden">
        {/* 表格编辑区 - 占主要空间 */}
        <div className="flex-1 min-h-0 flex flex-col bg-paper-50 overflow-hidden">
          {/* 表格工具栏 */}
          <div className="p-2 border-b border-paper-400 flex items-center justify-between bg-paper-100">
            <span className="text-sm font-medium text-ink-700">
              {currentDoc ? currentDoc.name : spreadsheet ? '表格编辑' : '数据视图'}
            </span>
            <div className="flex gap-2">
              {spreadsheet && (
                <>
                  <button
                    onClick={() => setShowAddColumn(true)}
                    className="text-xs px-2 py-1 text-primary-600 hover:bg-primary-100 rounded"
                  >
                    + 列
                  </button>
                  <button
                    onClick={addRow}
                    className="text-xs px-2 py-1 text-primary-600 hover:bg-primary-100 rounded"
                  >
                    + 行
                  </button>
                  <button
                    onClick={exportSpreadsheet}
                    className="text-xs px-2 py-1 text-primary-600 hover:bg-primary-100 rounded"
                  >
                    导出
                  </button>
                </>
              )}
              <button
                onClick={handleUpload}
                disabled={isProcessing}
                className="text-xs px-2 py-1 text-ink-600 hover:bg-paper-300 rounded disabled:opacity-50"
              >
                📎 上传
              </button>
            </div>
          </div>

          {/* 添加列对话框 */}
          {showAddColumn && (
            <div className="p-2 border-b border-paper-400 bg-paper-200">
              <div className="flex gap-2">
                <input
                  type="text"
                  value={newColumnName}
                  onChange={e => setNewColumnName(e.target.value)}
                  onKeyDown={e => {
                    if (e.key === 'Enter') addColumn()
                    if (e.key === 'Escape') setShowAddColumn(false)
                  }}
                  placeholder="新列名称"
                  className="flex-1 bg-paper-100 border border-paper-500 rounded px-2 py-1 text-xs text-ink-800"
                  autoFocus
                />
                <button
                  onClick={addColumn}
                  className="px-2 py-1 bg-primary-600 text-white text-xs rounded"
                >
                  添加
                </button>
                <button
                  onClick={() => setShowAddColumn(false)}
                  className="px-2 py-1 bg-paper-400 text-ink-600 text-xs rounded"
                >
                  取消
                </button>
              </div>
            </div>
          )}

          {/* 表格内容 */}
          <div className="flex-1 min-h-0 overflow-auto p-3">
            {spreadsheet ? (
              <div className="text-xs" style={{ width: 'fit-content', minWidth: '100%' }}>
                {/* 表头 */}
                <div className="flex bg-paper-400 rounded-t sticky top-0 z-10" style={{ width: 'max-content', minWidth: '100%' }}>
                  <div className="flex-shrink-0 w-10 px-2 py-2 font-medium text-ink-500 text-center border-r border-paper-500">
                    #
                  </div>
                  {spreadsheet.columns.map(col => {
                    const formatType = col.format?.type || 'general'
                    const formatIcon = formatType === 'number' ? '#' :
                                       formatType === 'currency' ? '$' :
                                       formatType === 'percentage' ? '%' :
                                       formatType === 'date' ? '📅' :
                                       formatType === 'datetime' ? '🕐' : ''
                    const isSorted = sortColumn === col.key
                    return (
                      <div
                        key={col.key}
                        className="flex-shrink-0 px-2 py-2 font-medium text-ink-700 truncate border-r border-paper-500 last:border-r-0 cursor-pointer hover:bg-paper-500 select-none"
                        style={{ width: '128px', minWidth: '128px' }}
                        title={`${col.name}${formatType !== 'general' ? ` (${formatType})` : ''} - 点击排序，右键设置格式`}
                        onClick={() => sortByColumn(col.key)}
                        onContextMenu={(e) => handleColumnContextMenu(e, col.key, col.name)}
                      >
                        <div className="flex items-center gap-1">
                          <span className="truncate flex-1">{col.name}</span>
                          {isSorted && (
                            <span className="text-xs text-primary-600 flex-shrink-0">
                              {sortAscending ? '↑' : '↓'}
                            </span>
                          )}
                          {formatIcon && (
                            <span className="text-xs text-ink-400 flex-shrink-0">{formatIcon}</span>
                          )}
                        </div>
                      </div>
                    )
                  })}
                  <div className="flex-shrink-0 w-10 px-2 py-2 text-center" />
                </div>

                {/* 数据行 */}
                <div className="border border-paper-400 border-t-0 rounded-b bg-white" style={{ width: 'max-content', minWidth: '100%' }}>
                  {spreadsheet.rows.length === 0 ? (
                    <div className="text-center text-ink-400 py-8">
                      暂无数据
                      <br />
                      <button
                        onClick={addRow}
                        className="mt-2 text-primary-600 hover:text-primary-500"
                      >
                        + 添加第一行
                      </button>
                    </div>
                  ) : (
                    spreadsheet.rows.map((row, rowIndex) => (
                      <div
                        key={rowIndex}
                        className="flex border-b border-paper-300 last:border-b-0 hover:bg-paper-100 group"
                      >
                        {/* 行号 */}
                        <div className="flex-shrink-0 w-10 px-2 py-1.5 text-ink-400 text-center border-r border-paper-300 bg-paper-100">
                          {rowIndex + 1}
                        </div>

                        {/* 数据单元格 */}
                        {spreadsheet.columns.map(col => {
                          const formattedCell = getFormattedCellValue(rowIndex, col.key)
                          const rawValue = getRawCellValue(rowIndex, col.key)
                          const displayValue = formattedCell?.formatted ?? String(rawValue ?? '')
                          const isFormula = formattedCell?.isFormula || (typeof rawValue === 'string' && rawValue.startsWith('='))
                          const hasError = formattedCell?.error

                          return (
                            <div
                              key={col.key}
                              className="flex-shrink-0 border-r border-paper-300 last:border-r-0"
                              style={{ width: '128px', minWidth: '128px' }}
                            >
                              {editingCell?.rowIndex === rowIndex &&
                              editingCell?.columnKey === col.key ? (
                                <input
                                  ref={editInputRef}
                                  type="text"
                                  value={editValue}
                                  onChange={e => setEditValue(e.target.value)}
                                  onKeyDown={handleCellKeyDown}
                                  onBlur={saveCell}
                                  className="w-full px-2 py-1.5 text-ink-800 bg-white border-2 border-primary-500 outline-none"
                                />
                              ) : (
                                <div
                                  className={`px-2 py-1.5 truncate cursor-pointer hover:bg-primary-50 ${
                                    hasError ? 'text-red-500 bg-red-50' : 'text-ink-600'
                                  } ${isFormula ? 'relative' : ''}`}
                                  onClick={() => startEditing(rowIndex, col.key, rawValue)}
                                  title={isFormula ? `公式: ${rawValue}\n结果: ${displayValue}` : String(rawValue ?? '')}
                                >
                                  {isFormula && (
                                    <span className="absolute top-0 left-0 text-[8px] text-primary-500 leading-none">ƒ</span>
                                  )}
                                  {hasError ? (
                                    <span className="text-red-500" title={formattedCell?.error}>
                                      {formattedCell?.error}
                                    </span>
                                  ) : displayValue || (
                                    <span className="text-ink-300 italic">空</span>
                                  )}
                                </div>
                              )}
                            </div>
                          )
                        })}

                        {/* 删除按钮 */}
                        <div className="flex-shrink-0 w-10 px-2 py-1.5 text-center">
                          <button
                            onClick={() => deleteRow(rowIndex)}
                            className="opacity-0 group-hover:opacity-100 text-red-500 hover:text-red-600 transition-opacity"
                            title="删除行"
                          >
                            ×
                          </button>
                        </div>
                      </div>
                    ))
                  )}
                </div>

                {/* 底部工具栏 */}
                <div className="mt-2 flex items-center justify-between text-ink-500">
                  <span>
                    共 {spreadsheet.columns.length} 列, {spreadsheet.rows.length} 行
                  </span>
                  <div className="flex gap-2">
                    <button
                      onClick={addRow}
                      className="text-primary-600 hover:text-primary-500"
                    >
                      + 添加行
                    </button>
                  </div>
                </div>
              </div>
            ) : documentContent ? (
              <div className="h-full w-full overflow-y-auto" style={{ minWidth: '400px' }}>
                <div className="bg-white rounded-lg border border-paper-300 p-6 mx-auto" style={{ maxWidth: '100%' }}>
                  <h2 className="text-lg font-medium text-ink-800 mb-4">
                    {currentDoc?.name}
                  </h2>
                  <div className="whitespace-pre-wrap text-ink-700 text-sm leading-relaxed break-words">
                    {documentContent}
                  </div>
                </div>
              </div>
            ) : (
              <div className="text-center text-ink-400 py-16">
                <div className="text-4xl mb-4">📊</div>
                <div className="text-sm">选择或创建表格后</div>
                <div className="text-sm">数据将在这里显示</div>
                <div className="text-xs mt-4 text-ink-300">
                  通过下方对话框与 AI 交互创建表格
                </div>
              </div>
            )}
          </div>
        </div>

        {/* 底部对话区 - 可拖拽调整高度 */}
        <div
          ref={chatContainerRef}
          className="flex-shrink-0 border-t border-paper-400 bg-paper-100 flex flex-col"
          style={{ height: chatHeight }}
        >
          {/* 拖拽手柄 */}
          <div
            className="h-2 cursor-ns-resize bg-paper-200 hover:bg-paper-300 flex items-center justify-center group"
            onMouseDown={() => setIsDragging(true)}
          >
            <div className="w-8 h-0.5 bg-paper-400 group-hover:bg-paper-500 rounded" />
          </div>

          {/* 对话区头部 */}
          <div className="px-3 py-1.5 flex items-center justify-between">
            <span className="text-xs font-medium text-ink-600">
              AI 助手 {messages.length > 0 && `(${messages.length})`}
            </span>
          </div>

          {/* 消息列表 */}
          <div className="flex-1 overflow-y-auto px-3 py-1 space-y-1">
            {messages.length === 0 ? (
              <div className="text-xs text-ink-400 text-center py-2">
                输入指令创建或操作表格，如"创建一个销售数据表"
              </div>
            ) : (
              messages.slice(-10).map(msg => (
                <div
                  key={msg.id}
                  className={`flex ${msg.role === 'user' ? 'justify-end' : 'justify-start'}`}
                >
                  <div
                    className={`max-w-[85%] rounded px-2 py-1 text-xs ${
                      msg.role === 'user'
                        ? 'bg-primary-600 text-white'
                        : 'bg-paper-300 text-ink-700'
                    }`}
                  >
                    <span className="whitespace-pre-wrap">{msg.content}</span>
                  </div>
                </div>
              ))
            )}
            {isProcessing && (
              <div className="flex justify-start">
                <div className="bg-paper-300 rounded px-2 py-1 text-xs text-ink-500">
                  处理中...
                </div>
              </div>
            )}
            <div ref={messagesEndRef} />
          </div>

          {/* 输入框 */}
          <div className="px-3 py-2 border-t border-paper-300">
            <div className="flex gap-2">
              <input
                type="text"
                value={input}
                onChange={e => setInput(e.target.value)}
                onKeyDown={e => e.key === 'Enter' && handleSend()}
                placeholder={
                  currentProject
                    ? '输入指令，如：创建一个客户信息表...'
                    : '请先选择一个项目'
                }
                disabled={isProcessing}
                className="flex-1 bg-white border border-paper-400 rounded px-2 py-1 text-xs text-ink-800 focus:outline-none focus:border-primary-500 disabled:opacity-50"
              />
              <button
                onClick={handleSend}
                disabled={isProcessing || !input.trim()}
                className="px-3 py-1 bg-primary-600 hover:bg-primary-500 text-white rounded text-xs disabled:opacity-50"
              >
                发送
              </button>
            </div>
          </div>
        </div>
      </div>

      {/* 右键菜单 */}
      {contextMenu && (
        <div
          className="fixed bg-white border border-paper-400 rounded shadow-lg py-1 z-50"
          style={{ left: contextMenu.x, top: contextMenu.y }}
        >
          <div className="px-3 py-1 text-xs text-ink-500 border-b border-paper-300">
            移动到分类
          </div>
          <button
            onClick={() => moveDocument(contextMenu.doc, undefined)}
            className="w-full text-left px-3 py-1.5 text-xs text-ink-700 hover:bg-paper-200"
          >
            未分类
          </button>
          {categories.map(cat => (
            <button
              key={cat.id}
              onClick={() => moveDocument(contextMenu.doc, cat.id)}
              className="w-full text-left px-3 py-1.5 text-xs text-ink-700 hover:bg-paper-200 flex items-center gap-2"
            >
              <span
                className="w-2 h-2 rounded-full"
                style={{ backgroundColor: cat.color || '#6b7280' }}
              />
              {cat.name}
            </button>
          ))}
          <div className="border-t border-paper-300 mt-1 pt-1">
            <button
              onClick={() => startRenameDoc(contextMenu.doc)}
              className="w-full text-left px-3 py-1.5 text-xs text-ink-700 hover:bg-paper-200"
            >
              重命名
            </button>
            <button
              onClick={() => copyDocName(contextMenu.doc)}
              className="w-full text-left px-3 py-1.5 text-xs text-ink-700 hover:bg-paper-200"
            >
              复制名称
            </button>
          </div>
          <div className="border-t border-paper-300 mt-1 pt-1">
            <button
              onClick={async () => {
                await window.taskstack.document.delete(contextMenu.doc.id)
                if (currentProject) loadDocuments(currentProject.id)
                if (currentDoc?.id === contextMenu.doc.id) {
                  setCurrentDoc(null)
                  setSpreadsheet(null)
                }
                setContextMenu(null)
              }}
              className="w-full text-left px-3 py-1.5 text-xs text-red-600 hover:bg-red-50"
            >
              删除文档
            </button>
          </div>
        </div>
      )}

      {/* 列格式设置菜单 */}
      {columnFormatMenu && (
        <div
          className="fixed bg-white border border-paper-400 rounded shadow-lg py-1 z-50"
          style={{ left: columnFormatMenu.x, top: columnFormatMenu.y }}
          onClick={(e) => e.stopPropagation()}
        >
          <div className="px-3 py-1 text-xs text-ink-500 border-b border-paper-300">
            设置 "{columnFormatMenu.columnName}" 格式
          </div>
          <button
            onClick={() => setColumnFormat(columnFormatMenu.columnKey, { type: 'general' })}
            className="w-full text-left px-3 py-1.5 text-xs text-ink-700 hover:bg-paper-200 flex items-center gap-2"
          >
            <span className="w-4">-</span> 常规
          </button>
          <button
            onClick={() => setColumnFormat(columnFormatMenu.columnKey, { type: 'text' })}
            className="w-full text-left px-3 py-1.5 text-xs text-ink-700 hover:bg-paper-200 flex items-center gap-2"
          >
            <span className="w-4">Aa</span> 文本
          </button>
          <button
            onClick={() => setColumnFormat(columnFormatMenu.columnKey, { type: 'number', decimals: 2, thousandSeparator: true })}
            className="w-full text-left px-3 py-1.5 text-xs text-ink-700 hover:bg-paper-200 flex items-center gap-2"
          >
            <span className="w-4">#</span> 数字
          </button>
          <button
            onClick={() => setColumnFormat(columnFormatMenu.columnKey, { type: 'currency', decimals: 2, currencySymbol: '¥', thousandSeparator: true })}
            className="w-full text-left px-3 py-1.5 text-xs text-ink-700 hover:bg-paper-200 flex items-center gap-2"
          >
            <span className="w-4">¥</span> 货币 (¥)
          </button>
          <button
            onClick={() => setColumnFormat(columnFormatMenu.columnKey, { type: 'currency', decimals: 2, currencySymbol: '$', thousandSeparator: true })}
            className="w-full text-left px-3 py-1.5 text-xs text-ink-700 hover:bg-paper-200 flex items-center gap-2"
          >
            <span className="w-4">$</span> 货币 ($)
          </button>
          <button
            onClick={() => setColumnFormat(columnFormatMenu.columnKey, { type: 'percentage', decimals: 1 })}
            className="w-full text-left px-3 py-1.5 text-xs text-ink-700 hover:bg-paper-200 flex items-center gap-2"
          >
            <span className="w-4">%</span> 百分比
          </button>
          <button
            onClick={() => setColumnFormat(columnFormatMenu.columnKey, { type: 'date', dateFormat: 'YYYY-MM-DD' })}
            className="w-full text-left px-3 py-1.5 text-xs text-ink-700 hover:bg-paper-200 flex items-center gap-2"
          >
            <span className="w-4">📅</span> 日期
          </button>
          <button
            onClick={() => setColumnFormat(columnFormatMenu.columnKey, { type: 'datetime', dateFormat: 'YYYY-MM-DD HH:mm' })}
            className="w-full text-left px-3 py-1.5 text-xs text-ink-700 hover:bg-paper-200 flex items-center gap-2"
          >
            <span className="w-4">🕐</span> 日期时间
          </button>
        </div>
      )}
    </div>
  )
}
