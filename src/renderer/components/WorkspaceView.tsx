import { useState, useEffect, useRef, useCallback } from 'react'
import { toPng, toJpeg } from 'html-to-image'
import MDEditor from '@uiw/react-md-editor'
import '@uiw/react-md-editor/markdown-editor.css'
import '@uiw/react-markdown-preview/markdown.css'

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
  mergeFirstColumn?: boolean  // 是否合并第一列相同值的单元格
  mergedCells?: MergedCell[]  // 合并单元格列表
  frozenRows?: number         // 冻结行数
  frozenCols?: number         // 冻结列数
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

// 单元格选择范围
interface CellSelection {
  startRow: number
  startCol: number
  endRow: number
  endCol: number
}

// 合并单元格信息
interface MergedCell {
  startRow: number
  startCol: number
  endRow: number
  endCol: number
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
  const [copiedMessageId, setCopiedMessageId] = useState<string | null>(null)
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

  // 公式显示切换
  const [showFormulas, setShowFormulas] = useState(false)

  // 对话状态
  const [currentConversationId, setCurrentConversationId] = useState<string | null>(null)
  const [conversations, setConversations] = useState<Document[]>([])

  // 排序状态
  const [sortColumn, setSortColumn] = useState<string | null>(null)
  const [sortAscending, setSortAscending] = useState(true)

  // 列宽调整状态
  const [columnWidths, setColumnWidths] = useState<Record<string, number>>({})
  const [resizingColumn, setResizingColumn] = useState<{
    key: string
    startX: number
    startWidth: number
  } | null>(null)

  // 列拖拽排序状态
  const [draggingColumn, setDraggingColumn] = useState<{
    key: string
    index: number
  } | null>(null)
  const [dropTargetIndex, setDropTargetIndex] = useState<number | null>(null)

  // 导出菜单状态
  const [showExportMenu, setShowExportMenu] = useState(false)
  const [showDocExportMenu, setShowDocExportMenu] = useState(false)

  // Markdown 预览模式 - 默认为纯预览模式
  const [mdPreviewMode, setMdPreviewMode] = useState<'edit' | 'live' | 'preview'>('preview')

  // DOM ref for exporting
  const spreadsheetRef = useRef<HTMLDivElement>(null)
  const documentRef = useRef<HTMLDivElement>(null)

  // 语音录入状态
  const [isRecording, setIsRecording] = useState(false)
  const [isTranscribing, setIsTranscribing] = useState(false)
  const mediaRecorderRef = useRef<MediaRecorder | null>(null)
  const audioChunksRef = useRef<Blob[]>([])
  const [voiceTranscript, setVoiceTranscript] = useState<string>('')
  const startInputTextRef = useRef<string>('')
  const fileInputRef = useRef<HTMLInputElement>(null)

  // 单元格选择状态
  const [selection, setSelection] = useState<CellSelection | null>(null)
  const [isSelecting, setIsSelecting] = useState(false)
  const [selectionAnchor, setSelectionAnchor] = useState<{ row: number; col: number } | null>(null)

  // 复制粘贴
  const [clipboard, setClipboard] = useState<{ data: any[][]; startRow: number; startCol: number } | null>(null)

  // 筛选状态
  const [filters, setFilters] = useState<Record<string, string>>({})
  const [showFilterMenu, setShowFilterMenu] = useState<{ columnKey: string; x: number; y: number } | null>(null)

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

  // 监听文档刷新事件
  useEffect(() => {
    const unsubscribe = window.taskstack.document.onRefresh(() => {
      // 当收到刷新事件时，重新加载文档列表
      if (currentProject) {
        loadDocuments(currentProject.id)
      }
    })

    return () => {
      unsubscribe()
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

  // 列宽拖拽调整
  useEffect(() => {
    if (resizingColumn) {
      document.addEventListener('mousemove', handleResizeMove)
      document.addEventListener('mouseup', handleResizeEnd)
      document.body.style.cursor = 'col-resize'
      document.body.style.userSelect = 'none'
    }

    return () => {
      document.removeEventListener('mousemove', handleResizeMove)
      document.removeEventListener('mouseup', handleResizeEnd)
      document.body.style.cursor = ''
      document.body.style.userSelect = ''
    }
  }, [resizingColumn])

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

  // 计算第一列的合并信息
  // 返回每行的 { isGroupStart: boolean, rowSpan: number, groupIndex: number }
  const getFirstColumnMergeInfo = (rows: Record<string, any>[], firstColumnKey: string) => {
    if (!rows || rows.length === 0) return []

    const mergeInfo: { isGroupStart: boolean; rowSpan: number; groupIndex: number }[] = []
    let currentGroupStart = 0
    let currentValue = rows[0]?.[firstColumnKey]
    let groupIndex = 0

    for (let i = 0; i < rows.length; i++) {
      const value = rows[i]?.[firstColumnKey]

      if (i === 0) {
        // 第一行总是分组开始
        mergeInfo.push({ isGroupStart: true, rowSpan: 1, groupIndex })
      } else if (value === currentValue) {
        // 值相同，继续当前分组
        mergeInfo.push({ isGroupStart: false, rowSpan: 0, groupIndex })
        // 更新分组开始行的 rowSpan
        mergeInfo[currentGroupStart].rowSpan++
      } else {
        // 值不同，开始新分组
        currentGroupStart = i
        currentValue = value
        groupIndex++
        mergeInfo.push({ isGroupStart: true, rowSpan: 1, groupIndex })
      }
    }

    return mergeInfo
  }

  // 获取规范化的选择范围（确保 start <= end）
  const getNormalizedSelection = (sel: CellSelection) => ({
    startRow: Math.min(sel.startRow, sel.endRow),
    endRow: Math.max(sel.startRow, sel.endRow),
    startCol: Math.min(sel.startCol, sel.endCol),
    endCol: Math.max(sel.startCol, sel.endCol),
  })

  // 检查��元格是否在选择范围内
  const isCellSelected = (rowIndex: number, colIndex: number) => {
    if (!selection) return false
    const norm = getNormalizedSelection(selection)
    return (
      rowIndex >= norm.startRow &&
      rowIndex <= norm.endRow &&
      colIndex >= norm.startCol &&
      colIndex <= norm.endCol
    )
  }

  // 检查单元格是否被合并（返回合并信息或 null）
  const getMergedCellInfo = (rowIndex: number, colIndex: number): MergedCell | null => {
    if (!spreadsheet?.mergedCells) return null
    for (const merged of spreadsheet.mergedCells) {
      if (
        rowIndex >= merged.startRow &&
        rowIndex <= merged.endRow &&
        colIndex >= merged.startCol &&
        colIndex <= merged.endCol
      ) {
        return merged
      }
    }
    return null
  }

  // 检查单元格是否是合并区域的主单元格（左上角）
  const isMergedCellMaster = (rowIndex: number, colIndex: number): boolean => {
    const merged = getMergedCellInfo(rowIndex, colIndex)
    return merged !== null && merged.startRow === rowIndex && merged.startCol === colIndex
  }

  // 检查单元格是否应该被隐藏（是合并区域的非主单元格）
  const isMergedCellHidden = (rowIndex: number, colIndex: number): boolean => {
    const merged = getMergedCellInfo(rowIndex, colIndex)
    return merged !== null && (merged.startRow !== rowIndex || merged.startCol !== colIndex)
  }

  // 处理单元格点击开始选择
  const handleCellMouseDown = (e: React.MouseEvent, rowIndex: number, colIndex: number) => {
    if (e.button !== 0) return // 只处理左键

    // 如果按住 Shift，扩展选择
    if (e.shiftKey && selectionAnchor) {
      setSelection({
        startRow: selectionAnchor.row,
        startCol: selectionAnchor.col,
        endRow: rowIndex,
        endCol: colIndex,
      })
    } else if ((e.ctrlKey || e.metaKey) && selection) {
      // Ctrl+点击 (Windows) 或 Cmd+点击 (macOS)：扩展选择范围
      // 将当前点击的单元格加入到选择范围中
      const newStartRow = Math.min(selection.startRow, selection.endRow, rowIndex)
      const newEndRow = Math.max(selection.startRow, selection.endRow, rowIndex)
      const newStartCol = Math.min(selection.startCol, selection.endCol, colIndex)
      const newEndCol = Math.max(selection.startCol, selection.endCol, colIndex)
      setSelection({
        startRow: newStartRow,
        startCol: newStartCol,
        endRow: newEndRow,
        endCol: newEndCol,
      })
      // 更新锚点为新的起始位置
      setSelectionAnchor({ row: newStartRow, col: newStartCol })
    } else {
      // 开始新的选择
      setSelectionAnchor({ row: rowIndex, col: colIndex })
      setSelection({
        startRow: rowIndex,
        startCol: colIndex,
        endRow: rowIndex,
        endCol: colIndex,
      })
      setIsSelecting(true)
    }
  }

  // 处理鼠标移动扩展选择
  const handleCellMouseEnter = (rowIndex: number, colIndex: number) => {
    if (!isSelecting || !selectionAnchor) return
    setSelection({
      startRow: selectionAnchor.row,
      startCol: selectionAnchor.col,
      endRow: rowIndex,
      endCol: colIndex,
    })
  }

  // 处理鼠标释放结束选择
  const handleCellMouseUp = () => {
    setIsSelecting(false)
  }

  // 选择整行
  const handleRowSelect = (rowIndex: number, e: React.MouseEvent) => {
    if (!spreadsheet) return
    const colCount = spreadsheet.columns.length
    if (e.shiftKey && selectionAnchor) {
      setSelection({
        startRow: selectionAnchor.row,
        startCol: 0,
        endRow: rowIndex,
        endCol: colCount - 1,
      })
    } else if ((e.ctrlKey || e.metaKey) && selection) {
      // Ctrl+点击：扩展选择以包含新行
      const newStartRow = Math.min(selection.startRow, selection.endRow, rowIndex)
      const newEndRow = Math.max(selection.startRow, selection.endRow, rowIndex)
      setSelection({
        startRow: newStartRow,
        startCol: 0,
        endRow: newEndRow,
        endCol: colCount - 1,
      })
      setSelectionAnchor({ row: newStartRow, col: 0 })
    } else {
      setSelectionAnchor({ row: rowIndex, col: 0 })
      setSelection({
        startRow: rowIndex,
        startCol: 0,
        endRow: rowIndex,
        endCol: colCount - 1,
      })
    }
  }

  // 选择整列
  const handleColumnSelect = (colIndex: number, e: React.MouseEvent) => {
    if (!spreadsheet) return
    const rowCount = spreadsheet.rows.length
    if (e.shiftKey && selectionAnchor) {
      setSelection({
        startRow: 0,
        startCol: selectionAnchor.col,
        endRow: rowCount - 1,
        endCol: colIndex,
      })
    } else if ((e.ctrlKey || e.metaKey) && selection) {
      // Ctrl+点击：扩展选择以包含新列
      const newStartCol = Math.min(selection.startCol, selection.endCol, colIndex)
      const newEndCol = Math.max(selection.startCol, selection.endCol, colIndex)
      setSelection({
        startRow: 0,
        startCol: newStartCol,
        endRow: rowCount - 1,
        endCol: newEndCol,
      })
      setSelectionAnchor({ row: 0, col: newStartCol })
    } else {
      setSelectionAnchor({ row: 0, col: colIndex })
      setSelection({
        startRow: 0,
        startCol: colIndex,
        endRow: rowCount - 1,
        endCol: colIndex,
      })
    }
  }

  // 复制选中的单元格
  const handleCopy = async () => {
    if (!selection || !spreadsheet) return
    const norm = getNormalizedSelection(selection)
    const data: any[][] = []
    for (let r = norm.startRow; r <= norm.endRow; r++) {
      const rowData: any[] = []
      for (let c = norm.startCol; c <= norm.endCol; c++) {
        const colKey = spreadsheet.columns[c]?.key
        // 根据 showFormulas 状态决定复制公式还是结果
        const value = getCellDisplayValue(r, colKey)
        rowData.push(value)
      }
      data.push(rowData)
    }
    setClipboard({ data, startRow: norm.startRow, startCol: norm.startCol })

    // 也复制到系统剪贴板（纯文本格式，Tab 分隔）
    const text = data.map(row => row.join('\t')).join('\n')
    try {
      await window.taskstack.clipboard.writeText(text)
    } catch (error) {
      console.error('复制失败:', error)
    }
  }

  // 粘贴
  const handlePaste = async () => {
    if (!selection || !spreadsheet) return

    const norm = getNormalizedSelection(selection)
    const startRow = norm.startRow
    const startCol = norm.startCol

    // 优先使用内部剪贴板，否则尝试读取系统剪贴板
    let pasteData: any[][] = []

    if (clipboard) {
      pasteData = clipboard.data
    } else {
      try {
        const text = await window.taskstack.clipboard.readText()
        pasteData = text.split('\n').map(row => row.split('\t'))
      } catch {
        return
      }
    }

    // 深拷贝行数据以避免引用问题
    const newRows = spreadsheet.rows.map(row => ({ ...row }))

    // 设置粘贴值（直接覆盖，无需先清空）
    for (let r = 0; r < pasteData.length; r++) {
      const targetRow = startRow + r
      if (targetRow >= newRows.length) {
        // 如果超出行数，添加新行
        const newRow: Record<string, any> = {}
        spreadsheet.columns.filter(col => col != null).forEach(col => (newRow[col.key] = ''))
        newRows.push(newRow)
      }
      for (let c = 0; c < pasteData[r].length; c++) {
        const targetCol = startCol + c
        if (targetCol < spreadsheet.columns.length) {
          const colKey = spreadsheet.columns[targetCol]?.key
          if (colKey) {
            newRows[targetRow][colKey] = pasteData[r][c]
          }
        }
      }
    }

    const updatedSpreadsheet = { ...spreadsheet, rows: newRows }

    // 先同步到后端，确保后端数据更新
    if (currentDoc) {
      await window.taskstack.document.update(currentDoc.id, { content: JSON.stringify(updatedSpreadsheet) })
    }

    // 更新本地 spreadsheet 状态
    setSpreadsheet(updatedSpreadsheet)

    // 从后端获取格式化数据（包含公式计算结果）
    const formatted = await window.taskstack.workspace.getFormattedSpreadsheet()
    if (formatted) {
      setFormattedSpreadsheet(formatted)
    }
  }

  // 合并选中的单元格
  const handleMergeCells = async () => {
    if (!selection || !spreadsheet) return

    const norm = getNormalizedSelection(selection)
    // 检查是否至少选择了2个单元格
    if (norm.startRow === norm.endRow && norm.startCol === norm.endCol) return

    const newMerge: MergedCell = {
      startRow: norm.startRow,
      startCol: norm.startCol,
      endRow: norm.endRow,
      endCol: norm.endCol,
    }

    // 检查是否与现有合并冲突
    const existingMerges = spreadsheet.mergedCells || []
    const conflicting = existingMerges.some(m =>
      !(newMerge.endRow < m.startRow || newMerge.startRow > m.endRow ||
        newMerge.endCol < m.startCol || newMerge.startCol > m.endCol)
    )

    if (conflicting) {
      alert('选择区域与已合并的单元格重叠')
      return
    }

    const updatedSpreadsheet = {
      ...spreadsheet,
      mergedCells: [...existingMerges, newMerge],
    }
    setSpreadsheet(updatedSpreadsheet)

    // 同步到后端
    if (currentDoc) {
      await window.taskstack.document.update(currentDoc.id, { content: JSON.stringify(updatedSpreadsheet) })
    }
  }

  // 取消合并单元格
  const handleUnmergeCells = async () => {
    if (!selection || !spreadsheet?.mergedCells) return

    const norm = getNormalizedSelection(selection)
    // 找到与选择区域重叠的合并单元格并移除
    const remainingMerges = spreadsheet.mergedCells.filter(m =>
      m.endRow < norm.startRow || m.startRow > norm.endRow ||
      m.endCol < norm.startCol || m.startCol > norm.endCol
    )

    if (remainingMerges.length === spreadsheet.mergedCells.length) return // 没有找到要取消的合并

    const updatedSpreadsheet = {
      ...spreadsheet,
      mergedCells: remainingMerges,
    }
    setSpreadsheet(updatedSpreadsheet)

    // 同步到后端
    if (currentDoc) {
      await window.taskstack.document.update(currentDoc.id, { content: JSON.stringify(updatedSpreadsheet) })
    }
  }

  // 冻结行列 - 支持独立切换首行和首列
  const handleFreeze = async (action: 'toggle-row' | 'toggle-col' | 'set-both' | 'clear-all', rows?: number, cols?: number) => {
    if (!spreadsheet) return

    let newFrozenRows = spreadsheet.frozenRows || 0
    let newFrozenCols = spreadsheet.frozenCols || 0

    switch (action) {
      case 'toggle-row':
        // 切换首行冻结状态
        newFrozenRows = newFrozenRows === 1 ? 0 : 1
        break
      case 'toggle-col':
        // 切换首列冻结状态
        newFrozenCols = newFrozenCols === 1 ? 0 : 1
        break
      case 'set-both':
        // 同时设置首行和首列
        newFrozenRows = rows || 0
        newFrozenCols = cols || 0
        break
      case 'clear-all':
        // 清除所有冻结
        newFrozenRows = 0
        newFrozenCols = 0
        break
    }

    const updatedSpreadsheet = {
      ...spreadsheet,
      frozenRows: newFrozenRows,
      frozenCols: newFrozenCols,
    }
    setSpreadsheet(updatedSpreadsheet)

    if (currentDoc) {
      await window.taskstack.document.update(currentDoc.id, { content: JSON.stringify(updatedSpreadsheet) })
    }
  }

  // 设置筛选
  const handleSetFilter = (columnKey: string, value: string) => {
    setFilters(prev => ({
      ...prev,
      [columnKey]: value,
    }))
    setShowFilterMenu(null)
  }

  // 清除筛选
  const handleClearFilter = (columnKey: string) => {
    setFilters(prev => {
      const newFilters = { ...prev }
      delete newFilters[columnKey]
      return newFilters
    })
    setShowFilterMenu(null)
  }

  // 获取筛选后的行
  const getFilteredRows = () => {
    if (!spreadsheet) return []
    if (Object.keys(filters).length === 0) return spreadsheet.rows

    return spreadsheet.rows.filter(row => {
      for (const [columnKey, filterValue] of Object.entries(filters)) {
        if (!filterValue) continue
        const cellValue = String(row[columnKey] ?? '').toLowerCase()
        if (!cellValue.includes(filterValue.toLowerCase())) {
          return false
        }
      }
      return true
    })
  }

  // 键盘快捷键处理
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      // 只在表格区域有焦点时处理
      if (!spreadsheet) return
      if (editingCell) return // 编辑状态不处理

      // 检查焦点是否在输入元素上，如果是则不拦截键盘事件
      const activeElement = document.activeElement
      const isInputFocused =
        activeElement?.tagName === 'INPUT' ||
        activeElement?.tagName === 'TEXTAREA' ||
        activeElement?.getAttribute('contenteditable') === 'true'
      if (isInputFocused) return // 让输入框使用默认行为

      if ((e.metaKey || e.ctrlKey) && e.key === 'c') {
        if (selection) {
          e.preventDefault()
          handleCopy()
        }
      } else if ((e.metaKey || e.ctrlKey) && e.key === 'v') {
        if (selection) {
          e.preventDefault()
          handlePaste()
        }
      } else if (e.key === 'Escape') {
        setSelection(null)
        setSelectionAnchor(null)
      } else if (e.key === 'Delete' || e.key === 'Backspace') {
        if (selection) {
          e.preventDefault()
          handleDeleteSelection()
        }
      }
    }

    window.addEventListener('keydown', handleKeyDown)
    return () => window.removeEventListener('keydown', handleKeyDown)
  }, [spreadsheet, selection, editingCell, clipboard])

  // 删除选中单元格内容
  const handleDeleteSelection = async () => {
    if (!selection || !spreadsheet) return

    const norm = getNormalizedSelection(selection)
    const newRows = [...spreadsheet.rows]

    for (let r = norm.startRow; r <= norm.endRow; r++) {
      for (let c = norm.startCol; c <= norm.endCol; c++) {
        const colKey = spreadsheet.columns[c]?.key
        if (colKey && newRows[r]) {
          newRows[r] = { ...newRows[r], [colKey]: '' }
        }
      }
    }

    const updatedSpreadsheet = { ...spreadsheet, rows: newRows }
    setSpreadsheet(updatedSpreadsheet)

    if (currentDoc) {
      await window.taskstack.document.update(currentDoc.id, { content: JSON.stringify(updatedSpreadsheet) })
    }
  }

  // 监听鼠标释放事件（在整个文档上）
  useEffect(() => {
    const handleMouseUp = () => setIsSelecting(false)
    document.addEventListener('mouseup', handleMouseUp)
    return () => document.removeEventListener('mouseup', handleMouseUp)
  }, [])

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

  // 文件上传处理 - 与右上角上传按钮功能一致
  const handleFileAttach = async () => {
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

  // 语音录入处理 - 使用 MediaRecorder + Whisper 本地识别
  const startRecording = async () => {
    try {
      console.log('[startRecording] 开始启动录音')

      // 请求麦克风权限
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true })

      // 创建 MediaRecorder 实例
      const mediaRecorder = new MediaRecorder(stream, {
        mimeType: 'audio/webm;codecs=opus'
      })

      // 保存开始录音时的输入框文本
      startInputTextRef.current = input
      audioChunksRef.current = []

      console.log('[startRecording] 保存的原始输入文本:', startInputTextRef.current)

      // 收集音频数据
      mediaRecorder.ondataavailable = (event) => {
        if (event.data.size > 0) {
          audioChunksRef.current.push(event.data)
          console.log('[ondataavailable] 收到音频数据块，大小:', event.data.size)
        }
      }

      // 录音停止时处理
      mediaRecorder.onstop = async () => {
        console.log('[onstop] 录音停止，开始处理音频')

        // 停止所有音轨
        stream.getTracks().forEach(track => track.stop())

        // 创建音频 Blob
        const audioBlob = new Blob(audioChunksRef.current, { type: 'audio/webm' })
        console.log('[onstop] 音频 Blob 大小:', audioBlob.size)

        if (audioBlob.size < 1000) {
          console.log('[onstop] 音频太短，跳过识别')
          setVoiceTranscript('')
          setIsRecording(false)
          setIsTranscribing(false)
          return
        }

        // 转换为 ArrayBuffer
        const arrayBuffer = await audioBlob.arrayBuffer()

        setIsTranscribing(true)
        setVoiceTranscript('正在识别...')

        try {
          console.log('[onstop] 调用 Whisper 服务进行识别...')
          const result = await window.taskstack.voice.transcribe(arrayBuffer, 'zh')
          console.log('[onstop] 识别结果:', result)

          if (result.text) {
            const newText = startInputTextRef.current + result.text
            setInput(newText)
            setVoiceTranscript(result.text)
          } else {
            setVoiceTranscript('')
          }
        } catch (error: any) {
          console.error('[onstop] 语音识别失败:', error)
          setMessages(prev => [
            ...prev,
            {
              id: Date.now().toString(),
              role: 'assistant',
              content: `语音识别失败: ${error.message || '未知错误'}\n\n首次使用需要下载 Whisper 模型（约 140MB），请确保网络连接正常。`,
            },
          ])
          setVoiceTranscript('')
        } finally {
          setIsTranscribing(false)
          setIsRecording(false)
        }
      }

      // 开始录音
      mediaRecorder.start(100) // 每 100ms 收集一次数据
      mediaRecorderRef.current = mediaRecorder
      setIsRecording(true)
      setVoiceTranscript('')
      console.log('[startRecording] 录音已开始')

    } catch (e: any) {
      console.error('[startRecording] 启动录音失败:', e)
      let errorMessage = `无法启动录音: ${e.message || '未知错误'}`

      if (e.name === 'NotAllowedError' || e.name === 'PermissionDeniedError') {
        if (window.taskstack.platform.isMac) {
          errorMessage = '无法访问麦克风。\n\n请在系统设置中授予麦克风权限：\n1. 打开"系统设置" > "隐私与安全性" > "麦克风"\n2. 找到并勾选 "TaskStack"\n3. 重启应用'
        } else {
          errorMessage = '无法访问麦克风，请在系统设置中允许麦克风访问。'
        }
      } else if (e.name === 'NotFoundError') {
        errorMessage = '未检测到麦克风设备，请连接麦克风后重试。'
      }

      setMessages(prev => [
        ...prev,
        {
          id: Date.now().toString(),
          role: 'assistant',
          content: errorMessage,
        },
      ])
      setIsRecording(false)
    }
  }

  const stopRecording = () => {
    console.log('[stopRecording] 被调用')
    console.log('[stopRecording] mediaRecorderRef.current:', mediaRecorderRef.current)
    console.log('[stopRecording] isRecording:', isRecording)

    if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
      try {
        mediaRecorderRef.current.stop()
        console.log('[stopRecording] 已调用 mediaRecorder.stop()')
      } catch (e) {
        console.error('[stopRecording] 停止录音失败:', e)
        setIsRecording(false)
        setIsTranscribing(false)
        setVoiceTranscript('')
      }
    } else {
      console.warn('[stopRecording] mediaRecorder 不可用或已停止')
      setIsRecording(false)
      setIsTranscribing(false)
      setVoiceTranscript('')
    }
  }

  // 复制消息内容
  const handleCopyMessage = async (messageId: string, content: string) => {
    try {
      await window.taskstack.clipboard.writeText(content)
      setCopiedMessageId(messageId)
      // 2秒后清除复制状态
      setTimeout(() => {
        setCopiedMessageId(null)
      }, 2000)
    } catch (error) {
      console.error('复制失败:', error)
    }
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
        // 同时更新格式化后的数据
        const formatted = await window.taskstack.workspace.getFormattedSpreadsheet()
        setFormattedSpreadsheet(formatted)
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
      }
    } catch (e: any) {
      console.error('排序失败:', e.message)
    }
  }

  // 列宽调整 - 开始拖拽
  const handleResizeStart = (e: React.MouseEvent, columnKey: string) => {
    e.preventDefault()
    const currentWidth = columnWidths[columnKey] || 150 // 默认宽度 150px
    setResizingColumn({
      key: columnKey,
      startX: e.clientX,
      startWidth: currentWidth,
    })
  }

  // 列宽调整 - 拖拽过程
  const handleResizeMove = (e: MouseEvent) => {
    if (!resizingColumn) return
    const diff = e.clientX - resizingColumn.startX
    const newWidth = Math.max(50, resizingColumn.startWidth + diff) // 最小宽度 50px
    setColumnWidths(prev => ({
      ...prev,
      [resizingColumn.key]: newWidth,
    }))
  }

  // 列宽调整 - 结束拖拽
  const handleResizeEnd = () => {
    setResizingColumn(null)
  }

  // 双击自适应列宽
  const handleAutoFitColumn = (columnKey: string) => {
    if (!spreadsheet) return

    // 计算该列的最大内容宽度
    let maxWidth = 100 // 最小宽度
    const column = spreadsheet.columns.filter(col => col != null).find(col => col.key === columnKey)
    if (!column) return

    // 测量表头宽度
    const headerWidth = column.name.length * 8 + 40 // 粗略估算
    maxWidth = Math.max(maxWidth, headerWidth)

    // 测量数据单元格宽度
    spreadsheet.rows.forEach((row: any) => {
      const value = String(row[columnKey] ?? '')
      const cellWidth = value.length * 8 + 20 // 粗略估算
      maxWidth = Math.max(maxWidth, cellWidth)
    })

    // 设置最大宽度上限
    maxWidth = Math.min(maxWidth, 500)

    setColumnWidths(prev => ({
      ...prev,
      [columnKey]: maxWidth,
    }))
  }

  // 列拖拽重排序 - 开始拖拽
  const handleColumnDragStart = (e: React.DragEvent, columnKey: string, index: number) => {
    setDraggingColumn({ key: columnKey, index })
    e.dataTransfer.effectAllowed = 'move'
  }

  // 列拖拽重排序 - 拖拽经过
  const handleColumnDragOver = (e: React.DragEvent, index: number) => {
    e.preventDefault()
    if (draggingColumn && draggingColumn.index !== index) {
      setDropTargetIndex(index)
    }
  }

  // 列拖拽重排序 - 放下
  const handleColumnDrop = async (e: React.DragEvent, toIndex: number) => {
    e.preventDefault()
    if (!draggingColumn || !currentDoc) return

    const fromIndex = draggingColumn.index
    if (fromIndex === toIndex) {
      setDraggingColumn(null)
      setDropTargetIndex(null)
      return
    }

    try {
      const updatedSpreadsheet = await window.taskstack.workspace.reorderColumns(fromIndex, toIndex)
      if (updatedSpreadsheet) {
        setSpreadsheet(updatedSpreadsheet)
      }
    } catch (e: any) {
      console.error('列重排序失败:', e.message)
      loadSpreadsheet()
    }

    setDraggingColumn(null)
    setDropTargetIndex(null)
  }

  // 列拖拽重排序 - 结束拖拽
  const handleColumnDragEnd = () => {
    setDraggingColumn(null)
    setDropTargetIndex(null)
  }

  // 导出表格
  const handleExportSpreadsheet = async (format: 'pdf' | 'word' | 'png' | 'jpeg') => {
    if (!spreadsheet) return
    setShowExportMenu(false)

    try {
      if (format === 'png' || format === 'jpeg') {
        // 图片导出
        if (!spreadsheetRef.current) {
          console.error('表格 DOM 未找到')
          return
        }

        const dataUrl = format === 'png'
          ? await toPng(spreadsheetRef.current, { quality: 1.0 })
          : await toJpeg(spreadsheetRef.current, { quality: 0.95 })

        const path = await window.taskstack.file.saveImage(
          dataUrl,
          currentDoc?.name || 'spreadsheet',
          format
        )

        if (path) {
          setMessages(prev => [
            ...prev,
            {
              id: Date.now().toString(),
              role: 'assistant',
              content: `表格已导出为图片: ${path}`,
            },
          ])
        }
      } else {
        // PDF 或 Word 导出
        const exportFn = format === 'pdf'
          ? window.taskstack.export.spreadsheetToPDF
          : window.taskstack.export.spreadsheetToWord

        const path = await exportFn(spreadsheet, currentDoc?.name)
        if (path) {
          setMessages(prev => [
            ...prev,
            {
              id: Date.now().toString(),
              role: 'assistant',
              content: `表格已导出为 ${format.toUpperCase()}: ${path}`,
            },
          ])
        }
      }
    } catch (e: any) {
      console.error('导出失败:', e.message)
      setMessages(prev => [
        ...prev,
        {
          id: Date.now().toString(),
          role: 'assistant',
          content: `导出失败: ${e.message}`,
        },
      ])
    }
  }

  // 导出文档
  const handleExportDocument = async (format: 'pdf' | 'word' | 'png') => {
    setShowDocExportMenu(false)

    try {
      if (format === 'png') {
        // 图片导出
        if (!documentRef.current) {
          console.error('文档 DOM 未找到')
          return
        }

        const dataUrl = await toPng(documentRef.current, { quality: 1.0 })
        const path = await window.taskstack.file.saveImage(
          dataUrl,
          currentDoc?.name || 'document',
          format
        )

        if (path) {
          setMessages(prev => [
            ...prev,
            {
              id: Date.now().toString(),
              role: 'assistant',
              content: `文档已导出为图片: ${path}`,
            },
          ])
        }
      } else {
        // PDF 或 Word 导出
        // 获取文档内容
        const content = messages
          .filter(msg => msg.role === 'assistant')
          .map(msg => msg.content)
          .join('\n\n')

        const exportFn = format === 'pdf'
          ? window.taskstack.export.documentToPDF
          : window.taskstack.export.documentToWord

        const path = await exportFn(content, currentDoc?.name)
        if (path) {
          setMessages(prev => [
            ...prev,
            {
              id: Date.now().toString(),
              role: 'assistant',
              content: `文档已导出为 ${format.toUpperCase()}: ${path}`,
            },
          ])
        }
      }
    } catch (e: any) {
      console.error('导出失败:', e.message)
      setMessages(prev => [
        ...prev,
        {
          id: Date.now().toString(),
          role: 'assistant',
          content: `导出失败: ${e.message}`,
        },
      ])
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
      await window.taskstack.clipboard.writeText(doc.name)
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

  // 获取单元格的显示值（根据 showFormulas 切换显示公式或结果）
  const getCellDisplayValue = (rowIndex: number, columnKey: string): string => {
    const formattedCell = getFormattedCellValue(rowIndex, columnKey)
    const rawValue = getRawCellValue(rowIndex, columnKey)

    // 如果显示公式模式，直接返回原始值
    if (showFormulas) {
      return rawValue !== null && rawValue !== undefined ? String(rawValue) : ''
    }

    // 否则返回格式化后的值（计算结果）
    return formattedCell?.formatted ?? (rawValue !== null && rawValue !== undefined ? String(rawValue) : '')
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

              // 切换项目时清空对话状态，防止显示错误的对话历史
              setCurrentConversationId(null)
              setMessages([])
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

          {/* 电子表格工具栏 */}
          {spreadsheet && (
            <div className="flex items-center gap-1 px-3 py-1.5 border-b border-paper-400 bg-paper-200 text-xs flex-wrap">
              {/* 复制粘贴 */}
              <button
                onClick={handleCopy}
                disabled={!selection}
                className="px-2 py-1 rounded hover:bg-paper-300 disabled:opacity-40 disabled:cursor-not-allowed"
                title="复制 (Ctrl+C)"
              >
                📋 复制
              </button>
              <button
                onClick={handlePaste}
                disabled={!selection}
                className="px-2 py-1 rounded hover:bg-paper-300 disabled:opacity-40 disabled:cursor-not-allowed"
                title="粘贴 (Ctrl+V)"
              >
                📄 粘贴
              </button>
              <div className="w-px h-4 bg-paper-400 mx-1" />

              {/* 合并单元格 */}
              <button
                onClick={handleMergeCells}
                disabled={!selection || (selection.startRow === selection.endRow && selection.startCol === selection.endCol)}
                className="px-2 py-1 rounded hover:bg-paper-300 disabled:opacity-40 disabled:cursor-not-allowed"
                title="合并单元格"
              >
                ⊞ 合并
              </button>
              <button
                onClick={handleUnmergeCells}
                disabled={!selection || !spreadsheet.mergedCells?.length}
                className="px-2 py-1 rounded hover:bg-paper-300 disabled:opacity-40 disabled:cursor-not-allowed"
                title="取消合并"
              >
                ⊟ 取消合并
              </button>
              <div className="w-px h-4 bg-paper-400 mx-1" />

              {/* 冻结 */}
              <div className="relative group">
                <button className="px-2 py-1 rounded hover:bg-paper-300">
                  ❄ 冻结 ▾
                </button>
                <div className="absolute left-0 top-full pt-1 hidden group-hover:block z-50">
                  <div className="bg-white border border-paper-300 rounded shadow-lg min-w-32">
                    <button
                      onClick={() => handleFreeze('toggle-row')}
                      className={`block w-full text-left px-3 py-1.5 hover:bg-paper-100 ${
                        spreadsheet?.frozenRows === 1 ? 'bg-paper-200 font-medium' : ''
                      }`}
                    >
                      {spreadsheet?.frozenRows === 1 ? '取消冻结首行' : '冻结首行'}
                    </button>
                    <button
                      onClick={() => handleFreeze('toggle-col')}
                      className={`block w-full text-left px-3 py-1.5 hover:bg-paper-100 ${
                        spreadsheet?.frozenCols === 1 ? 'bg-paper-200 font-medium' : ''
                      }`}
                    >
                      {spreadsheet?.frozenCols === 1 ? '取消冻结首列' : '冻结首列'}
                    </button>
                  </div>
                </div>
              </div>
              <div className="w-px h-4 bg-paper-400 mx-1" />

              {/* 公式显示切换 */}
              <button
                onClick={() => setShowFormulas(!showFormulas)}
                className={`px-2 py-1 rounded hover:bg-paper-300 ${showFormulas ? 'bg-primary-100 text-primary-600 font-medium' : ''}`}
                title={showFormulas ? '显示计算结果' : '显示公式'}
              >
                {showFormulas ? 'ƒx 公式' : '# 结果'}
              </button>
              <div className="w-px h-4 bg-paper-400 mx-1" />

              {/* 筛选状态 */}
              {Object.keys(filters).length > 0 && (
                <span className="text-primary-600">
                  已筛选 ({Object.keys(filters).length}列)
                  <button
                    onClick={() => setFilters({})}
                    className="ml-1 text-red-500 hover:text-red-600"
                  >
                    ×
                  </button>
                </span>
              )}

              {/* 选择信息 */}
              {selection && (
                <span className="ml-auto text-ink-500">
                  选中: {Math.abs(selection.endRow - selection.startRow) + 1} 行 × {Math.abs(selection.endCol - selection.startCol) + 1} 列
                </span>
              )}
            </div>
          )}

          {/* 表格内容 */}
          <div className="flex-1 min-h-0 overflow-auto">
            {spreadsheet ? (
              <div ref={spreadsheetRef} className="text-xs select-none" style={{ width: 'fit-content', minWidth: '100%' }}>
                {/* 表头 */}
                <div className="flex bg-paper-400 rounded-t sticky top-0 z-20" style={{ width: 'max-content', minWidth: '100%' }}>
                  <div className="flex-shrink-0 w-10 px-2 py-2 font-medium text-ink-500 text-center border-r border-paper-500 sticky left-0 z-30 bg-paper-400">
                    #
                  </div>
                  {spreadsheet.columns.filter(col => col != null).map((col, colIndex) => {
                    const formatType = col.format?.type || 'general'
                    const formatIcon = formatType === 'number' ? '#' :
                                       formatType === 'currency' ? '$' :
                                       formatType === 'percentage' ? '%' :
                                       formatType === 'date' ? '📅' :
                                       formatType === 'datetime' ? '🕐' : ''
                    const isSorted = sortColumn === col.key
                    const colWidth = columnWidths[col.key] || 128
                    const isDragging = draggingColumn?.key === col.key
                    const isDropTarget = dropTargetIndex === colIndex

                    // 计算冻结列的左偏移量
                    const isFrozen = colIndex < (spreadsheet.frozenCols || 0)
                    let leftOffset = 40 // 行号列宽度
                    if (isFrozen) {
                      for (let i = 0; i < colIndex; i++) {
                        const colKey = spreadsheet.columns[i]?.key
                        if (colKey) {
                          leftOffset += columnWidths[colKey] || 128
                        }
                      }
                    }

                    return (
                      <div
                        key={col.key}
                        draggable
                        onDragStart={(e) => handleColumnDragStart(e, col.key, colIndex)}
                        onDragOver={(e) => handleColumnDragOver(e, colIndex)}
                        onDrop={(e) => handleColumnDrop(e, colIndex)}
                        onDragEnd={handleColumnDragEnd}
                        className={`flex-shrink-0 px-2 py-2 font-medium text-ink-700 border-r border-paper-500 last:border-r-0 cursor-move hover:bg-paper-500 select-none relative ${isDragging ? 'opacity-50' : ''} ${isDropTarget ? 'bg-primary-100' : ''} ${isFrozen ? 'sticky z-30 bg-paper-400' : ''}`}
                        style={{
                          width: `${colWidth}px`,
                          minWidth: `${colWidth}px`,
                          ...(isFrozen ? { left: `${leftOffset}px` } : {})
                        }}
                        title={`${col.name}${formatType !== 'general' ? ` (${formatType})` : ''} - 拖拽移动，拖拽边缘调整宽度，双击自适应，点击排序`}
                        onContextMenu={(e) => handleColumnContextMenu(e, col.key, col.name)}
                      >
                        <div className="flex items-center gap-1">
                          <span className="truncate flex-1" onClick={() => sortByColumn(col.key)}>{col.name}</span>
                          {isSorted && (
                            <span className="text-xs text-primary-600 flex-shrink-0">
                              {sortAscending ? '↑' : '↓'}
                            </span>
                          )}
                          {formatIcon && (
                            <span className="text-xs text-ink-400 flex-shrink-0">{formatIcon}</span>
                          )}
                        </div>
                        {/* 调整列宽手柄 */}
                        <div
                          className="absolute right-0 top-0 bottom-0 w-1 cursor-col-resize hover:bg-primary-500 z-20"
                          onMouseDown={(e) => handleResizeStart(e, col.key)}
                          onDoubleClick={() => handleAutoFitColumn(col.key)}
                          onClick={(e) => e.stopPropagation()}
                        />
                      </div>
                    )
                  })}
                  <div className="flex-shrink-0 w-10 px-2 py-2 text-center" />
                </div>

                {/* 数据行 */}
                <div className="border border-paper-400 border-t-0 rounded-b bg-white relative" style={{ width: 'max-content', minWidth: '100%' }}>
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
                    (() => {
                      // 计算第一列合并信息（如果启用）
                      const firstColumnKey = spreadsheet.columns[0]?.key
                      const mergeInfo = spreadsheet.mergeFirstColumn && firstColumnKey
                        ? getFirstColumnMergeInfo(spreadsheet.rows, firstColumnKey)
                        : null

                      // 计算每列的起始位置（用于合并单元格的定位）
                      const colPositions: number[] = []
                      let pos = 40 // 行号列宽度
                      spreadsheet.columns.filter(col => col != null).forEach(col => {
                        colPositions.push(pos)
                        pos += columnWidths[col.key] || 128
                      })

                      const rowHeight = 32 // 每行高度

                      return (
                        <>
                          {/* 普通单元格 */}
                          {spreadsheet.rows.map((row, rowIndex) => {
                            const rowMergeInfo = mergeInfo?.[rowIndex]
                            const isGroupStart = rowMergeInfo?.isGroupStart ?? true
                            const rowSpan = rowMergeInfo?.rowSpan ?? 1
                            const isGroupEnd = mergeInfo
                              ? (rowIndex === spreadsheet.rows.length - 1 ||
                                 mergeInfo[rowIndex + 1]?.isGroupStart)
                              : true

                            // 判断是否为冻结行
                            const isFrozenRow = rowIndex < (spreadsheet.frozenRows || 0)

                            return (
                              <div
                                key={rowIndex}
                                className={`flex hover:bg-paper-100 group ${
                                  isGroupEnd ? 'border-b border-paper-400' : 'border-b border-paper-200'
                                } ${isFrozenRow ? 'sticky z-10 bg-white' : ''}`}
                                style={{
                                  height: `${rowHeight}px`,
                                  ...(isFrozenRow ? { top: `${32 + rowIndex * rowHeight}px`, flexShrink: 0 } : {})
                                }}
                              >
                                {/* 行号 - 点击选择整行 */}
                                <div
                                  className="flex-shrink-0 w-10 px-2 py-1.5 text-ink-400 text-center border-r border-paper-300 bg-paper-100 cursor-pointer hover:bg-paper-200 sticky left-0 z-20"
                                  onClick={(e) => handleRowSelect(rowIndex, e)}
                                >
                                  {rowIndex + 1}
                                </div>

                                {/* 数据单元格 */}
                                {spreadsheet.columns.filter(col => col != null).map((col, colIndex) => {
                                  const formattedCell = getFormattedCellValue(rowIndex, col.key)
                                  const rawValue = getRawCellValue(rowIndex, col.key)
                                  const displayValue = getCellDisplayValue(rowIndex, col.key)
                                  const isFormula = formattedCell?.isFormula || (typeof rawValue === 'string' && rawValue.startsWith('='))
                                  const hasError = formattedCell?.error
                                  const colWidth = columnWidths[col.key] || 128

                                  // 计算冻结列的左偏移量
                                  const isFrozenCol = colIndex < (spreadsheet.frozenCols || 0)
                                  let leftOffset = 40 // 行号列宽度
                                  if (isFrozenCol) {
                                    for (let i = 0; i < colIndex; i++) {
                                      const colKey = spreadsheet.columns[i]?.key
                                      if (colKey) {
                                        leftOffset += columnWidths[colKey] || 128
                                      }
                                    }
                                  }

                                  // 第一列特殊处理（合并显示）
                                  const isFirstColumn = colIndex === 0 && mergeInfo
                                  const shouldShowFirstColumnValue = !isFirstColumn || isGroupStart

                                  // 检查是否被选中
                                  const isSelected = isCellSelected(rowIndex, colIndex)
                                  // 检查是否是合并区域的隐藏单元格
                                  const isHiddenByMerge = isMergedCellHidden(rowIndex, colIndex)
                                  const mergedInfo = getMergedCellInfo(rowIndex, colIndex)
                                  const isMaster = isMergedCellMaster(rowIndex, colIndex)

                                  // 如果单元格是合并区域的一部分（无论主还是非主），都渲染空白占位
                                  if (mergedInfo) {
                                    return (
                                      <div
                                        key={col.key}
                                        className={`flex-shrink-0 border-r border-paper-300 last:border-r-0 ${isFrozenCol ? 'sticky z-20 bg-white' : ''}`}
                                        style={{
                                          width: `${colWidth}px`,
                                          minWidth: `${colWidth}px`,
                                          ...(isFrozenCol ? { left: `${leftOffset}px` } : {})
                                        }}
                                      />
                                    )
                                  }

                                  return (
                                    <div
                                      key={col.key}
                                      className={`flex-shrink-0 border-r border-paper-300 last:border-r-0 ${
                                        isFirstColumn && !isGroupEnd ? 'border-b-0' : ''
                                      } ${isFirstColumn && rowSpan > 1 && !isSelected ? 'bg-paper-50' : ''} ${
                                        isSelected ? 'bg-primary-100 ring-1 ring-primary-400 ring-inset' : ''
                                      } ${isFrozenCol && !isSelected ? 'bg-white sticky z-20' : isFrozenCol ? 'sticky z-20' : ''}`}
                                      style={{
                                        width: `${colWidth}px`,
                                        minWidth: `${colWidth}px`,
                                        ...(isFrozenCol ? { left: `${leftOffset}px` } : {})
                                      }}
                                      onMouseDown={(e) => handleCellMouseDown(e, rowIndex, colIndex)}
                                      onMouseEnter={() => handleCellMouseEnter(rowIndex, colIndex)}
                                      onMouseUp={handleCellMouseUp}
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
                                            hasError ? 'text-red-600 bg-red-50 ring-1 ring-red-400 ring-inset' : 'text-ink-600'
                                          } ${isFormula ? 'relative' : ''} ${
                                            isFirstColumn && isGroupStart && rowSpan > 1 ? 'font-medium' : ''
                                          }`}
                                          onDoubleClick={() => startEditing(rowIndex, col.key, rawValue)}
                                          title={hasError ? `错误: ${formattedCell?.error}\n公式: ${rawValue}` : isFormula ? `公式: ${rawValue}\n结果: ${displayValue}` : String(rawValue ?? '')}
                                        >
                                          {isFormula && (
                                            <span className="absolute top-0 left-0 text-[8px] text-primary-500 leading-none">ƒ</span>
                                          )}
                                          {shouldShowFirstColumnValue ? (
                                            hasError ? (
                                              <span className="text-red-500" title={formattedCell?.error}>
                                                {formattedCell?.error}
                                              </span>
                                            ) : displayValue || (
                                              <span className="text-ink-300 italic">空</span>
                                            )
                                          ) : (
                                            // 被合并的单元格显示空白
                                            <span className="invisible">{displayValue || '-'}</span>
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
                            )
                          })}

                          {/* 合并单元格覆盖层 - 使用绝对定位 */}
                          {spreadsheet.mergedCells?.map((merged, mergeIndex) => {
                            const mergedWidth = spreadsheet.columns
                              .slice(merged.startCol, merged.endCol + 1)
                              .filter(c => c != null)
                              .reduce((sum, c) => sum + (columnWidths[c.key] || 128), 0)
                            const mergedHeight = (merged.endRow - merged.startRow + 1) * rowHeight
                            const left = colPositions[merged.startCol]
                            const top = merged.startRow * rowHeight

                            // 获取主单元格的值
                            const masterCol = spreadsheet.columns[merged.startCol]
                            if (!masterCol) return null
                            const formattedCell = getFormattedCellValue(merged.startRow, masterCol.key)
                            const rawValue = getRawCellValue(merged.startRow, masterCol.key)
                            const displayValue = getCellDisplayValue(merged.startRow, masterCol.key)
                            const isFormula = formattedCell?.isFormula || (typeof rawValue === 'string' && rawValue.startsWith('='))
                            const hasError = formattedCell?.error
                            const isSelected = isCellSelected(merged.startRow, merged.startCol)

                            return (
                              <div
                                key={`merge-${mergeIndex}`}
                                className={`absolute bg-white border border-paper-300 ${
                                  isSelected ? 'bg-primary-100 ring-2 ring-primary-400 ring-inset z-20' : 'z-10'
                                }`}
                                style={{
                                  left: `${left}px`,
                                  top: `${top}px`,
                                  width: `${mergedWidth}px`,
                                  height: `${mergedHeight}px`,
                                }}
                                onMouseDown={(e) => handleCellMouseDown(e, merged.startRow, merged.startCol)}
                                onMouseUp={handleCellMouseUp}
                              >
                                {editingCell?.rowIndex === merged.startRow &&
                                editingCell?.columnKey === masterCol.key ? (
                                  <input
                                    ref={editInputRef}
                                    type="text"
                                    value={editValue}
                                    onChange={e => setEditValue(e.target.value)}
                                    onKeyDown={handleCellKeyDown}
                                    onBlur={saveCell}
                                    className="w-full h-full px-2 py-1.5 text-ink-800 bg-white border-2 border-primary-500 outline-none"
                                  />
                                ) : (
                                  <div
                                    className={`px-2 py-1.5 h-full flex items-center cursor-pointer hover:bg-primary-50 ${
                                      hasError ? 'text-red-500 bg-red-50' : 'text-ink-600'
                                    } ${isFormula ? 'relative' : ''}`}
                                    onDoubleClick={() => startEditing(merged.startRow, masterCol.key, rawValue)}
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
                        </>
                      )
                    })()
                  )}
                </div>

                {/* 底部工具栏 */}
                <div className="mt-2 flex items-center justify-between text-ink-500">
                  <span>
                    共 {spreadsheet.columns.length} 列, {spreadsheet.rows.length} 行
                  </span>
                  <div className="flex gap-2 items-center relative">
                    <button
                      onClick={addRow}
                      className="text-primary-600 hover:text-primary-500"
                    >
                      + 添加行
                    </button>
                    <button
                      onClick={() => setShowExportMenu(!showExportMenu)}
                      className="text-primary-600 hover:text-primary-500"
                    >
                      导出 ▾
                    </button>
                    {showExportMenu && (
                      <div className="absolute right-0 top-full mt-1 bg-white border border-paper-300 rounded shadow-lg z-50 min-w-32">
                        <button
                          onClick={() => handleExportSpreadsheet('pdf')}
                          className="block w-full text-left px-4 py-2 hover:bg-paper-100 text-ink-700"
                        >
                          PDF
                        </button>
                        <button
                          onClick={() => handleExportSpreadsheet('word')}
                          className="block w-full text-left px-4 py-2 hover:bg-paper-100 text-ink-700"
                        >
                          Word
                        </button>
                        <button
                          onClick={() => handleExportSpreadsheet('png')}
                          className="block w-full text-left px-4 py-2 hover:bg-paper-100 text-ink-700"
                        >
                          PNG 图片
                        </button>
                        <button
                          onClick={() => handleExportSpreadsheet('jpeg')}
                          className="block w-full text-left px-4 py-2 hover:bg-paper-100 text-ink-700"
                        >
                          JPEG 图片
                        </button>
                      </div>
                    )}
                  </div>
                </div>
              </div>
            ) : documentContent ? (
              <div className="h-full w-full overflow-y-auto">
                {currentDoc?.name.endsWith('.md') ? (
                  // Markdown 编辑器
                  <div className="h-full flex flex-col" data-color-mode="light">
                    {/* 模式切换工具栏 */}
                    <div className="flex items-center gap-1 px-2 py-1 bg-paper-100 border-b border-paper-300">
                      <button
                        onClick={() => setMdPreviewMode('edit')}
                        className={`px-2 py-1 text-xs rounded ${mdPreviewMode === 'edit' ? 'bg-primary-500 text-white' : 'text-ink-600 hover:bg-paper-200'}`}
                      >
                        编辑
                      </button>
                      <button
                        onClick={() => setMdPreviewMode('live')}
                        className={`px-2 py-1 text-xs rounded ${mdPreviewMode === 'live' ? 'bg-primary-500 text-white' : 'text-ink-600 hover:bg-paper-200'}`}
                      >
                        分栏
                      </button>
                      <button
                        onClick={() => setMdPreviewMode('preview')}
                        className={`px-2 py-1 text-xs rounded ${mdPreviewMode === 'preview' ? 'bg-primary-500 text-white' : 'text-ink-600 hover:bg-paper-200'}`}
                      >
                        预览
                      </button>
                    </div>
                    <div className="flex-1">
                      <MDEditor
                        value={documentContent}
                        onChange={(value) => {
                          if (value !== undefined) {
                            setDocumentContent(value)
                            // 自动保存到后端
                            if (currentDoc) {
                              window.taskstack.document.update(currentDoc.id, { content: value })
                            }
                          }
                        }}
                        height="100%"
                        preview={mdPreviewMode}
                      />
                    </div>
                  </div>
                ) : (
                  // 普通文本显示
                  <div className="bg-white w-full h-full">
                    <h2 className="text-lg font-medium text-ink-800 px-3 py-2">
                      {currentDoc?.name}
                    </h2>
                    <div className="whitespace-pre-wrap text-ink-700 text-sm leading-relaxed break-words px-3 py-2">
                      {documentContent}
                    </div>
                  </div>
                )}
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
                  <div className={`max-w-[85%] ${msg.role === 'assistant' ? 'group relative' : ''}`}>
                    <div
                      className={`rounded px-2 py-1 text-xs ${
                        msg.role === 'user'
                          ? 'bg-primary-600 text-white'
                          : 'bg-paper-300 text-ink-700'
                      }`}
                    >
                      <span className="whitespace-pre-wrap">{msg.content}</span>
                    </div>
                    {/* AI 消息的复制按钮 */}
                    {msg.role === 'assistant' && (
                      <button
                        onClick={() => handleCopyMessage(msg.id, msg.content)}
                        className="absolute -right-8 top-0 opacity-0 group-hover:opacity-100 transition-opacity bg-white hover:bg-paper-100 border border-paper-300 rounded px-1.5 py-0.5 text-[10px] text-ink-600 hover:text-ink-800"
                        title="复制"
                      >
                        {copiedMessageId === msg.id ? '✓' : '📋'}
                      </button>
                    )}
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
            {/* 语音识别状态显示 */}
            {(isRecording || isTranscribing) && (
              <div className={`mb-2 p-2 ${isRecording ? 'bg-red-50 border-red-200' : 'bg-blue-50 border-blue-200'} border rounded text-xs`}>
                <div className="flex items-center gap-2 mb-1">
                  <div className={`w-2 h-2 ${isRecording ? 'bg-red-500' : 'bg-blue-500'} rounded-full animate-pulse`} />
                  <span className={`${isRecording ? 'text-red-700' : 'text-blue-700'} font-medium`}>
                    {isRecording ? '正在录音...' : '正在识别...'}
                  </span>
                  {isTranscribing && (
                    <span className="text-blue-500 text-[10px]">(首次使用需下载模型)</span>
                  )}
                </div>
                {voiceTranscript && (
                  <div className="text-ink-700 mt-1">
                    {voiceTranscript}
                  </div>
                )}
              </div>
            )}

            <div className="flex gap-2">
              {/* 文件上传按钮 */}
              <button
                onClick={handleFileAttach}
                disabled={isProcessing || !currentProject}
                className="p-1 text-ink-500 hover:text-primary-600 disabled:opacity-50"
                title={!currentProject ? '请先选择项目' : '附加文件'}
              >
                <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15.172 7l-6.586 6.586a2 2 0 102.828 2.828l6.414-6.586a4 4 0 00-5.656-5.656l-6.415 6.585a6 6 0 108.486 8.486L20.5 13" />
                </svg>
              </button>

              {/* 语音录入按钮 */}
              <button
                onClick={() => {
                  console.log('[Button onClick] isRecording:', isRecording)
                  if (isRecording) {
                    console.log('[Button onClick] 调用 stopRecording')
                    stopRecording()
                  } else {
                    console.log('[Button onClick] 调用 startRecording')
                    startRecording()
                  }
                }}
                disabled={isProcessing || !currentProject || isTranscribing}
                className={`p-1 ${isRecording ? 'text-red-500 hover:text-red-600' : isTranscribing ? 'text-blue-500' : 'text-ink-500 hover:text-primary-600'} disabled:opacity-50`}
                title={!currentProject ? '请先选择项目' : isTranscribing ? '正在识别...' : (isRecording ? '停止录音' : '语音输入 (本地 Whisper)')}
              >
                {isRecording ? (
                  // 停止图标 (方形)
                  <svg className="w-4 h-4" fill="currentColor" viewBox="0 0 24 24">
                    <rect x="6" y="6" width="12" height="12" rx="2" />
                  </svg>
                ) : (
                  // 麦克风图标
                  <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 11a7 7 0 01-7 7m0 0a7 7 0 01-7-7m7 7v4m0 0H8m4 0h4m-4-8a3 3 0 01-3-3V5a3 3 0 116 0v6a3 3 0 01-3 3z" />
                  </svg>
                )}
              </button>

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
