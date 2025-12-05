import { useState, useEffect } from 'react'

/**
 * 文件处理器类型
 */
type ProcessorType = 'convert' | 'extract' | 'compress' | 'merge' | 'split' | 'watermark'

/**
 * 文件处理器接口
 */
interface FileProcessor {
  id: string
  name: string
  description: string
  type: ProcessorType
  config: {
    inputFormats: string[]
    outputFormat?: string
    options?: Record<string, any>
  }
  enabled: boolean
  createdAt: number
  updatedAt: number
}

/**
 * 处理器模板
 */
interface ProcessorTemplate {
  id: string
  type: ProcessorType
  name: string
  description: string
  icon: string
  color: string
  inputFormats: string[]
  outputFormat?: string
}

/**
 * 预定义的处理器模板
 */
const PROCESSOR_TEMPLATES: ProcessorTemplate[] = [
  {
    id: 'pdf-to-word',
    type: 'convert',
    name: 'PDF 转 Word',
    description: '将 PDF 文档转换为可编辑的 Word 文档',
    icon: '📄',
    color: 'from-blue-500 to-blue-600',
    inputFormats: ['.pdf'],
    outputFormat: '.docx',
  },
  {
    id: 'image-to-pdf',
    type: 'convert',
    name: '图片转 PDF',
    description: '将多张图片合并转换为 PDF 文档',
    icon: '🖼️',
    color: 'from-green-500 to-green-600',
    inputFormats: ['.jpg', '.jpeg', '.png', '.gif', '.bmp'],
    outputFormat: '.pdf',
  },
  {
    id: 'excel-to-csv',
    type: 'convert',
    name: 'Excel 转 CSV',
    description: '将 Excel 表格转换为 CSV 格式',
    icon: '📊',
    color: 'from-emerald-500 to-emerald-600',
    inputFormats: ['.xlsx', '.xls'],
    outputFormat: '.csv',
  },
  {
    id: 'pdf-extract-text',
    type: 'extract',
    name: 'PDF 文本提取',
    description: '从 PDF 中提取纯文本内容',
    icon: '📝',
    color: 'from-purple-500 to-purple-600',
    inputFormats: ['.pdf'],
    outputFormat: '.txt',
  },
  {
    id: 'image-extract-text',
    type: 'extract',
    name: '图片文字识别 (OCR)',
    description: '从图片中识别并提取文字',
    icon: '🔍',
    color: 'from-amber-500 to-amber-600',
    inputFormats: ['.jpg', '.jpeg', '.png', '.gif', '.bmp'],
    outputFormat: '.txt',
  },
  {
    id: 'zip-compress',
    type: 'compress',
    name: 'ZIP 压缩',
    description: '将多个文件压缩为 ZIP 包',
    icon: '📦',
    color: 'from-indigo-500 to-indigo-600',
    inputFormats: ['*'],
    outputFormat: '.zip',
  },
  {
    id: 'pdf-merge',
    type: 'merge',
    name: 'PDF 合并',
    description: '将多个 PDF 文件合并为一个',
    icon: '📑',
    color: 'from-rose-500 to-rose-600',
    inputFormats: ['.pdf'],
    outputFormat: '.pdf',
  },
  {
    id: 'pdf-split',
    type: 'split',
    name: 'PDF 拆分',
    description: '将 PDF 按页面拆分为多个文件',
    icon: '✂️',
    color: 'from-cyan-500 to-cyan-600',
    inputFormats: ['.pdf'],
    outputFormat: '.pdf',
  },
  {
    id: 'image-watermark',
    type: 'watermark',
    name: '图片水印',
    description: '为图片批量添加文字或图片水印',
    icon: '💧',
    color: 'from-sky-500 to-sky-600',
    inputFormats: ['.jpg', '.jpeg', '.png'],
    outputFormat: '.png',
  },
]

const TYPE_LABELS: Record<ProcessorType, string> = {
  convert: '格式转换',
  extract: '内容提取',
  compress: '文件压缩',
  merge: '文件合并',
  split: '文件拆分',
  watermark: '水印处理',
}

export function FileProcessorsSettings() {
  const [processors, setProcessors] = useState<FileProcessor[]>([])
  const [loading, setLoading] = useState(true)
  const [showEditor, setShowEditor] = useState(false)
  const [showTemplates, setShowTemplates] = useState(false)
  const [editingProcessor, setEditingProcessor] = useState<FileProcessor | null>(null)
  const [selectedTemplate, setSelectedTemplate] = useState<ProcessorTemplate | null>(null)
  const [templateCategory, setTemplateCategory] = useState<string>('all')

  // 表单数据
  const [formData, setFormData] = useState<{
    name: string
    description: string
    type: ProcessorType
    config: {
      inputFormats: string[]
      outputFormat?: string
      options?: Record<string, any>
    }
    enabled: boolean
  }>({
    name: '',
    description: '',
    type: 'convert',
    config: {
      inputFormats: [],
    },
    enabled: true,
  })

  useEffect(() => {
    loadProcessors()
  }, [])

  const loadProcessors = async () => {
    setLoading(true)
    try {
      const stored = localStorage.getItem('taskstack_file_processors')
      if (stored) {
        setProcessors(JSON.parse(stored))
      }
    } catch (error) {
      console.error('加载文件处理器失败:', error)
    }
    setLoading(false)
  }

  const saveProcessors = (newProcessors: FileProcessor[]) => {
    localStorage.setItem('taskstack_file_processors', JSON.stringify(newProcessors))
    setProcessors(newProcessors)
  }

  const handleSelectTemplate = (template: ProcessorTemplate) => {
    setSelectedTemplate(template)
    setFormData({
      name: template.name,
      description: template.description,
      type: template.type,
      config: {
        inputFormats: template.inputFormats,
        outputFormat: template.outputFormat,
      },
      enabled: true,
    })
    setShowTemplates(false)
    setShowEditor(true)
  }

  const handleSave = async () => {
    if (!formData.name.trim()) {
      alert('请输入处理器名称')
      return
    }

    const now = Date.now()
    let newProcessors: FileProcessor[]

    if (editingProcessor) {
      newProcessors = processors.map(p =>
        p.id === editingProcessor.id
          ? { ...p, ...formData, updatedAt: now }
          : p
      )
    } else {
      const newProcessor: FileProcessor = {
        id: `processor_${now}`,
        ...formData,
        createdAt: now,
        updatedAt: now,
      }
      newProcessors = [...processors, newProcessor]
    }

    saveProcessors(newProcessors)
    setShowEditor(false)
    setEditingProcessor(null)
    setSelectedTemplate(null)
  }

  const handleDelete = async (id: string) => {
    if (!confirm('确定要删除这个处理器吗？')) return
    saveProcessors(processors.filter(p => p.id !== id))
  }

  const handleToggle = async (id: string, enabled: boolean) => {
    saveProcessors(processors.map(p => p.id === id ? { ...p, enabled } : p))
  }

  const filteredTemplates = templateCategory === 'all'
    ? PROCESSOR_TEMPLATES
    : PROCESSOR_TEMPLATES.filter(t => t.type === templateCategory)

  if (loading) {
    return (
      <div className="flex items-center justify-center py-8">
        <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-primary-600" />
      </div>
    )
  }

  // 模板选择页面
  if (showTemplates) {
    return (
      <div className="space-y-4">
        <div className="flex items-center justify-between">
          <button
            onClick={() => setShowTemplates(false)}
            className="flex items-center gap-1 text-sm text-ink-500 hover:text-ink-700"
          >
            <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 19l-7-7 7-7" />
            </svg>
            返回
          </button>
          <h3 className="text-sm font-medium text-ink-700">处理器模板</h3>
          <div className="w-12" />
        </div>

        {/* 分类筛选 */}
        <div className="flex gap-2 overflow-x-auto pb-2">
          {[
            { id: 'all', label: '全部' },
            { id: 'convert', label: '格式转换' },
            { id: 'extract', label: '内容提取' },
            { id: 'compress', label: '压缩' },
            { id: 'merge', label: '合并' },
            { id: 'split', label: '拆分' },
          ].map(cat => (
            <button
              key={cat.id}
              onClick={() => setTemplateCategory(cat.id)}
              className={`px-3 py-1.5 rounded-full text-sm whitespace-nowrap transition-colors ${
                templateCategory === cat.id
                  ? 'bg-primary-600 text-white'
                  : 'bg-paper-300 text-ink-600 hover:bg-paper-400'
              }`}
            >
              {cat.label}
            </button>
          ))}
        </div>

        {/* 模板网格 */}
        <div className="grid grid-cols-2 gap-3">
          {filteredTemplates.map(template => (
            <button
              key={template.id}
              onClick={() => handleSelectTemplate(template)}
              className="p-4 bg-paper-300 hover:bg-paper-400 rounded-xl text-left transition-all duration-200 hover:shadow-md hover:-translate-y-0.5"
            >
              <div className={`w-10 h-10 rounded-lg bg-gradient-to-br ${template.color} flex items-center justify-center mb-3 shadow-sm`}>
                <span className="text-xl">{template.icon}</span>
              </div>
              <h4 className="text-sm font-semibold text-ink-800">{template.name}</h4>
              <p className="text-xs text-ink-500 mt-1 line-clamp-2">{template.description}</p>
              <div className="flex items-center gap-2 mt-2">
                <span className="px-2 py-0.5 bg-paper-200 text-ink-500 rounded text-xs">
                  {TYPE_LABELS[template.type]}
                </span>
              </div>
            </button>
          ))}
        </div>
      </div>
    )
  }

  // 编辑器页面
  if (showEditor) {
    return (
      <div className="space-y-4">
        <div className="flex items-center justify-between">
          <button
            onClick={() => {
              setShowEditor(false)
              setEditingProcessor(null)
              setSelectedTemplate(null)
            }}
            className="flex items-center gap-1 text-sm text-ink-500 hover:text-ink-700"
          >
            <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 19l-7-7 7-7" />
            </svg>
            返回
          </button>
          <h3 className="text-sm font-medium text-ink-700">
            {editingProcessor ? '编辑处理器' : '新建处理器'}
          </h3>
          <div className="w-12" />
        </div>

        {/* 基础信息 */}
        <div className="p-4 bg-paper-300 rounded-lg space-y-3">
          <h4 className="text-xs font-medium text-ink-600 uppercase">基础信息</h4>

          <div>
            <label className="block text-xs text-ink-500 mb-1">处理器名称 *</label>
            <input
              type="text"
              value={formData.name}
              onChange={e => setFormData({ ...formData, name: e.target.value })}
              placeholder="例如: PDF 转 Word"
              className="w-full bg-paper-100 border border-paper-500 rounded-lg px-3 py-2 text-sm text-ink-800 focus:outline-none focus:border-primary-500"
            />
          </div>

          <div>
            <label className="block text-xs text-ink-500 mb-1">描述</label>
            <textarea
              value={formData.description}
              onChange={e => setFormData({ ...formData, description: e.target.value })}
              placeholder="描述处理器的功能"
              rows={2}
              className="w-full bg-paper-100 border border-paper-500 rounded-lg px-3 py-2 text-sm text-ink-800 focus:outline-none focus:border-primary-500 resize-none"
            />
          </div>
        </div>

        {/* 处理配置 */}
        <div className="p-4 bg-paper-300 rounded-lg space-y-3">
          <h4 className="text-xs font-medium text-ink-600 uppercase">处理配置</h4>

          <div>
            <label className="block text-xs text-ink-500 mb-1">支持的输入格式</label>
            <input
              type="text"
              value={formData.config.inputFormats.join(', ')}
              onChange={e => setFormData({
                ...formData,
                config: {
                  ...formData.config,
                  inputFormats: e.target.value.split(',').map(s => s.trim()).filter(Boolean),
                },
              })}
              placeholder=".pdf, .docx, .xlsx"
              className="w-full bg-paper-100 border border-paper-500 rounded-lg px-3 py-2 text-sm text-ink-800 focus:outline-none focus:border-primary-500 font-mono"
            />
          </div>

          {formData.config.outputFormat !== undefined && (
            <div>
              <label className="block text-xs text-ink-500 mb-1">输出格式</label>
              <input
                type="text"
                value={formData.config.outputFormat || ''}
                onChange={e => setFormData({
                  ...formData,
                  config: { ...formData.config, outputFormat: e.target.value },
                })}
                placeholder=".pdf"
                className="w-full bg-paper-100 border border-paper-500 rounded-lg px-3 py-2 text-sm text-ink-800 focus:outline-none focus:border-primary-500 font-mono"
              />
            </div>
          )}
        </div>

        {/* 操作按钮 */}
        <div className="flex justify-end gap-2 pt-2">
          <button
            onClick={() => {
              setShowEditor(false)
              setEditingProcessor(null)
              setSelectedTemplate(null)
            }}
            className="px-4 py-2 text-sm text-ink-500 hover:text-ink-700"
          >
            取消
          </button>
          <button
            onClick={handleSave}
            className="px-4 py-2 bg-primary-600 hover:bg-primary-500 rounded-lg text-sm font-medium text-white transition-colors"
          >
            保存
          </button>
        </div>
      </div>
    )
  }

  // 处理器列表
  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <div>
          <h3 className="text-sm font-medium text-ink-700">文件处理器</h3>
          <p className="text-xs text-ink-400 mt-0.5">
            批量处理文件，支持格式转换、数据提取等
          </p>
        </div>
        <button
          onClick={() => setShowTemplates(true)}
          className="px-3 py-1.5 bg-primary-600 hover:bg-primary-500 rounded-lg text-sm font-medium text-white transition-colors"
        >
          + 添加处理器
        </button>
      </div>

      {processors.length === 0 ? (
        <div className="p-8 text-center bg-paper-200 rounded-lg">
          <svg className="w-12 h-12 mx-auto mb-3 text-ink-300" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z" />
          </svg>
          <p className="text-sm text-ink-600">暂无文件处理器</p>
          <p className="text-xs text-ink-400 mt-1 mb-4">添加处理器来批量处理文件</p>
          <button
            onClick={() => setShowTemplates(true)}
            className="px-4 py-2 bg-primary-600 hover:bg-primary-500 rounded-lg text-sm font-medium text-white transition-colors"
          >
            选择模板
          </button>
        </div>
      ) : (
        <div className="space-y-2">
          {processors.map(processor => {
            const template = PROCESSOR_TEMPLATES.find(t => t.id === processor.id.split('_')[0]) ||
              PROCESSOR_TEMPLATES.find(t => t.type === processor.type)
            return (
              <div
                key={processor.id}
                className="p-4 bg-paper-300 rounded-lg flex items-center justify-between"
              >
                <div className="flex items-center gap-3 flex-1 min-w-0">
                  <div className={`w-10 h-10 rounded-lg bg-gradient-to-br ${template?.color || 'from-gray-400 to-gray-500'} flex items-center justify-center shadow-sm flex-shrink-0`}>
                    <span className="text-xl">{template?.icon || '📁'}</span>
                  </div>
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-2">
                      <span className="text-sm font-medium text-ink-800 truncate">{processor.name}</span>
                      <span className="px-1.5 py-0.5 text-xs bg-paper-200 text-ink-500 rounded">
                        {TYPE_LABELS[processor.type]}
                      </span>
                      {!processor.enabled && (
                        <span className="px-1.5 py-0.5 text-xs bg-paper-400 text-ink-500 rounded">
                          已禁用
                        </span>
                      )}
                    </div>
                    <p className="text-xs text-ink-500 mt-0.5 truncate">{processor.description}</p>
                  </div>
                </div>
                <div className="flex items-center gap-1 ml-4">
                  <button
                    onClick={() => handleToggle(processor.id, !processor.enabled)}
                    className={`p-1.5 rounded-lg transition-colors ${
                      processor.enabled
                        ? 'text-green-600 hover:bg-green-50'
                        : 'text-ink-400 hover:bg-paper-400'
                    }`}
                  >
                    <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d={
                        processor.enabled ? "M5 13l4 4L19 7" : "M6 18L18 6M6 6l12 12"
                      } />
                    </svg>
                  </button>
                  <button
                    onClick={() => handleDelete(processor.id)}
                    className="p-1.5 text-red-500 hover:bg-red-50 rounded-lg transition-colors"
                  >
                    <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16" />
                    </svg>
                  </button>
                </div>
              </div>
            )
          })}
        </div>
      )}

      {/* 使用说明 */}
      <div className="p-4 bg-paper-200 rounded-lg">
        <h4 className="text-xs font-medium text-ink-600 mb-2">使用说明</h4>
        <ul className="text-xs text-ink-500 space-y-1">
          <li>1. 在对话中上传文件时，AI 会自动识别适用的处理器</li>
          <li>2. 可以通过自然语言请求文件处理，如 "把这个 PDF 转成 Word"</li>
          <li>3. 处理后的文件会自动保存并可下载</li>
        </ul>
      </div>
    </div>
  )
}
