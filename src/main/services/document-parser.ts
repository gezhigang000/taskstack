import fs from 'fs/promises'
import path from 'path'
import * as XLSX from 'xlsx'
import { getPythonBridge } from './python-bridge'

// 动态导入 ES 模块
let mammoth: any

async function loadMammoth() {
  if (!mammoth) {
    mammoth = await import('mammoth')
  }
  return mammoth
}

export interface ParsedDocument {
  type: 'pdf' | 'word' | 'excel'
  content: string
  metadata?: Record<string, any>
  sheets?: SpreadsheetData[]
}

export interface SpreadsheetData {
  name: string
  headers: string[]
  rows: any[][]
  rawData: any[]
}

/**
 * 文档解析服务
 * 支持解析 PDF、Word、Excel 文件
 */
export class DocumentParser {
  /**
   * 解析 PDF 文件 - 使用 Python 引擎
   */
  async parsePDF(filePath: string): Promise<ParsedDocument> {
    try {
      const pythonBridge = getPythonBridge()

      // 确保 Python 引擎已启动
      if (!pythonBridge.isRunning()) {
        await pythonBridge.start()
      }

      const result = await pythonBridge.parsePdf(filePath) as {
        full_text: string
        page_count: number
        metadata: Record<string, unknown>
      }

      return {
        type: 'pdf',
        content: result.full_text || '',
        metadata: {
          pages: result.page_count,
          info: result.metadata,
        },
      }
    } catch (error: any) {
      console.error('Python PDF 解析失败:', error.message)
      // 如果 Python 失败，返回一个基本的错误信息
      return {
        type: 'pdf',
        content: `[PDF 解析失败: ${error.message}]\n请确保 Python 环境已正确安装相关依赖（PyPDF2）。`,
        metadata: {
          error: error.message,
        },
      }
    }
  }

  /**
   * 解析 Word 文件 (.docx) - 优先使用 Python 引擎
   */
  async parseWord(filePath: string): Promise<ParsedDocument> {
    try {
      const pythonBridge = getPythonBridge()

      // 确保 Python 引擎已启动
      if (!pythonBridge.isRunning()) {
        await pythonBridge.start()
      }

      const result = await pythonBridge.parseWord(filePath) as {
        full_text: string
        paragraph_count: number
        properties: Record<string, unknown>
      }

      return {
        type: 'word',
        content: result.full_text || '',
        metadata: {
          paragraphs: result.paragraph_count,
          info: result.properties,
        },
      }
    } catch (error: any) {
      console.error('Python Word 解析失败，尝试 mammoth:', error.message)
      // 回退到 mammoth 解析
      try {
        const mam = await loadMammoth()
        const buffer = await fs.readFile(filePath)
        const result = await mam.extractRawText({ buffer })

        return {
          type: 'word',
          content: result.value || '',
          metadata: {
            messages: result.messages,
          },
        }
      } catch (fallbackError: any) {
        return {
          type: 'word',
          content: `[Word 解析失败: ${fallbackError.message}]`,
          metadata: {
            error: fallbackError.message,
          },
        }
      }
    }
  }

  /**
   * 解析 Excel 文件
   */
  async parseExcel(filePath: string): Promise<ParsedDocument> {
    const buffer = await fs.readFile(filePath)
    const workbook = XLSX.read(buffer, { type: 'buffer' })

    const sheets: SpreadsheetData[] = []
    let fullContent = ''

    for (const sheetName of workbook.SheetNames) {
      const sheet = workbook.Sheets[sheetName]
      const jsonData = XLSX.utils.sheet_to_json(sheet, { header: 1 }) as any[][]

      if (jsonData.length === 0) continue

      const headers = (jsonData[0] || []).map(h => String(h || ''))
      const rows = jsonData.slice(1)

      sheets.push({
        name: sheetName,
        headers,
        rows,
        rawData: XLSX.utils.sheet_to_json(sheet),
      })

      // 构建文本内容用于 AI 分析
      fullContent += `\n=== ${sheetName} ===\n`
      fullContent += `列: ${headers.join(', ')}\n`
      fullContent += `行数: ${rows.length}\n`

      // 添加前几行作为预览
      const previewRows = rows.slice(0, 5)
      for (const row of previewRows) {
        fullContent += row.join('\t') + '\n'
      }
      if (rows.length > 5) {
        fullContent += `... 还有 ${rows.length - 5} 行\n`
      }
    }

    return {
      type: 'excel',
      content: fullContent,
      sheets,
      metadata: {
        sheetCount: workbook.SheetNames.length,
        sheetNames: workbook.SheetNames,
      },
    }
  }

  /**
   * 根据文件扩展名自动选择解析器
   */
  async parse(filePath: string): Promise<ParsedDocument> {
    const ext = path.extname(filePath).toLowerCase()

    switch (ext) {
      case '.pdf':
        return this.parsePDF(filePath)
      case '.docx':
      case '.doc':
        return this.parseWord(filePath)
      case '.xlsx':
      case '.xls':
        return this.parseExcel(filePath)
      default:
        throw new Error(`不支持的文件格式: ${ext}`)
    }
  }

  /**
   * 提取文档摘要（用于 AI 处理）
   */
  extractSummary(doc: ParsedDocument, maxLength: number = 4000): string {
    let content = doc.content

    if (content.length > maxLength) {
      content = content.substring(0, maxLength) + '\n...(内容已截断)'
    }

    return content
  }
}
