/**
 * Python 桥接服务
 * 管理 Python 子进程并提供 JSON-RPC 通信
 */

import { spawn, ChildProcess, spawnSync } from 'child_process'
import { EventEmitter } from 'events'
import * as path from 'path'
import * as fs from 'fs'

interface PythonRequest {
  id: number
  method: string
  params?: Record<string, unknown>
}

interface PythonResponse {
  id?: number
  type?: string
  result?: unknown
  error?: {
    code: number
    message: string
    data?: string
  }
}

interface PendingRequest {
  resolve: (value: unknown) => void
  reject: (error: Error) => void
  timeout: NodeJS.Timeout
}

export class PythonBridge extends EventEmitter {
  private process: ChildProcess | null = null
  private requestId = 0
  private pendingRequests: Map<number, PendingRequest> = new Map()
  private isReady = false
  private pythonPath: string
  private enginePath: string
  private buffer = ''
  private startPromise: Promise<void> | null = null

  constructor(options?: { pythonPath?: string; enginePath?: string }) {
    super()

    // 查找 Python 可执行文件
    this.pythonPath = options?.pythonPath || this.findPython()

    // Python 引擎路径
    this.enginePath = options?.enginePath || this.findEnginePath()
  }

  /**
   * 查找 Python 可执行文件
   */
  private findPython(): string {
    // 首先尝试项目中的虚拟环境
    const venvPaths = [
      path.join(process.cwd(), 'python', 'venv', 'bin', 'python3'),
      path.join(process.cwd(), 'python', 'venv', 'bin', 'python'),
      path.join(__dirname, '..', '..', '..', 'python', 'venv', 'bin', 'python3'),
    ]

    for (const venvPath of venvPaths) {
      if (fs.existsSync(venvPath)) {
        return venvPath
      }
    }

    // 如果没有虚拟环境，使用系统 Python
    const candidates = [
      'python3',
      'python',
      '/usr/bin/python3',
      '/usr/local/bin/python3',
      '/opt/homebrew/bin/python3',  // macOS ARM
      process.env.PYTHON_PATH || ''
    ].filter(Boolean)

    for (const candidate of candidates) {
      try {
        const result = spawnSync(candidate, ['--version'])
        if (result.status === 0) {
          return candidate
        }
      } catch {
        continue
      }
    }

    return 'python3'
  }

  /**
   * 查找 Python 引擎路径
   */
  private findEnginePath(): string {
    const possiblePaths = [
      // 开发环境
      path.join(process.cwd(), 'python', 'engine.py'),
      path.join(__dirname, '..', '..', '..', 'python', 'engine.py'),
      // 打包后
      path.join(process.resourcesPath || '', 'python', 'engine.py'),
      path.join(__dirname, '..', 'python', 'engine.py'),
    ]

    for (const p of possiblePaths) {
      if (fs.existsSync(p)) {
        return p
      }
    }

    // 默认返回开发路径
    return path.join(process.cwd(), 'python', 'engine.py')
  }

  /**
   * 启动 Python 进程
   */
  async start(): Promise<void> {
    if (this.isReady) {
      return
    }

    if (this.startPromise) {
      return this.startPromise
    }

    this.startPromise = new Promise((resolve, reject) => {
      try {
        // 检查引擎文件是否存在
        if (!fs.existsSync(this.enginePath)) {
          reject(new Error(`Python 引擎不存在: ${this.enginePath}`))
          return
        }

        console.log(`启动 Python 引擎: ${this.pythonPath} ${this.enginePath}`)

        this.process = spawn(this.pythonPath, [this.enginePath], {
          stdio: ['pipe', 'pipe', 'pipe'],
          cwd: path.dirname(this.enginePath),
          env: {
            ...process.env,
            PYTHONUNBUFFERED: '1',
            PYTHONIOENCODING: 'utf-8'
          }
        })

        this.process.stdout?.setEncoding('utf-8')
        this.process.stderr?.setEncoding('utf-8')

        // 处理标准输出
        this.process.stdout?.on('data', (data: string) => {
          this.handleOutput(data)
        })

        // 处理错误输出
        this.process.stderr?.on('data', (data: string) => {
          console.error('Python stderr:', data)
          this.emit('error', new Error(data))
        })

        // 处理进程退出
        this.process.on('exit', (code, signal) => {
          console.log(`Python 进程退出: code=${code}, signal=${signal}`)
          this.isReady = false
          this.process = null
          this.startPromise = null

          // 拒绝所有等待中的请求
          for (const [, pending] of this.pendingRequests) {
            clearTimeout(pending.timeout)
            pending.reject(new Error('Python 进程已退出'))
          }
          this.pendingRequests.clear()

          this.emit('exit', code, signal)
        })

        // 处理进程错误
        this.process.on('error', (err) => {
          console.error('Python 进程错误:', err)
          reject(err)
          this.emit('error', err)
        })

        // 等待就绪信号
        const readyTimeout = setTimeout(() => {
          reject(new Error('Python 引擎启动超时'))
        }, 30000)

        const onReady = (response: PythonResponse) => {
          if (response.type === 'ready') {
            clearTimeout(readyTimeout)
            this.isReady = true
            console.log('Python 引擎就绪:', response)
            resolve()
          }
        }

        this.once('response', onReady)

      } catch (err) {
        reject(err)
      }
    })

    return this.startPromise
  }

  /**
   * 处理 Python 输出
   */
  private handleOutput(data: string): void {
    this.buffer += data

    // 按行分割处理
    const lines = this.buffer.split('\n')
    this.buffer = lines.pop() || ''

    for (const line of lines) {
      if (!line.trim()) continue

      try {
        const response: PythonResponse = JSON.parse(line)
        this.emit('response', response)

        // 处理带 ID 的响应
        if (response.id !== undefined) {
          const pending = this.pendingRequests.get(response.id)
          if (pending) {
            clearTimeout(pending.timeout)
            this.pendingRequests.delete(response.id)

            if (response.error) {
              pending.reject(new Error(response.error.message))
            } else {
              pending.resolve(response.result)
            }
          }
        }
      } catch (err) {
        console.error('解析 Python 输出失败:', line, err)
      }
    }
  }

  /**
   * 发送请求到 Python
   */
  async call<T = unknown>(method: string, params?: Record<string, unknown>, timeout = 60000): Promise<T> {
    if (!this.isReady || !this.process) {
      await this.start()
    }

    const id = ++this.requestId
    const request: PythonRequest = { id, method, params }

    return new Promise((resolve, reject) => {
      const timeoutHandle = setTimeout(() => {
        this.pendingRequests.delete(id)
        reject(new Error(`请求超时: ${method}`))
      }, timeout)

      this.pendingRequests.set(id, {
        resolve: resolve as (value: unknown) => void,
        reject,
        timeout: timeoutHandle
      })

      const json = JSON.stringify(request) + '\n'
      this.process?.stdin?.write(json, 'utf-8')
    })
  }

  /**
   * 停止 Python 进程
   */
  async stop(): Promise<void> {
    if (this.process) {
      this.process.stdin?.end()
      this.process.kill('SIGTERM')

      // 等待进程退出
      await new Promise<void>((resolve) => {
        const timeout = setTimeout(() => {
          this.process?.kill('SIGKILL')
          resolve()
        }, 5000)

        this.process?.once('exit', () => {
          clearTimeout(timeout)
          resolve()
        })
      })

      this.process = null
      this.isReady = false
      this.startPromise = null
    }
  }

  /**
   * 重启 Python 进程
   */
  async restart(): Promise<void> {
    await this.stop()
    await this.start()
  }

  /**
   * 检查进程是否运行中
   */
  isRunning(): boolean {
    return this.isReady && this.process !== null
  }

  // ============ 便捷方法 ============

  /**
   * 系统 ping
   */
  async ping(): Promise<{ status: string; version: string }> {
    return this.call('system.ping')
  }

  /**
   * 获取引擎能力
   */
  async getCapabilities(): Promise<Record<string, string[]>> {
    return this.call('system.capabilities')
  }

  // ============ 表格操作 ============

  /**
   * 创建表格
   */
  async createSpreadsheet(
    name: string,
    columns: Array<{ name: string; key?: string }>,
    data?: Array<Record<string, unknown>>
  ): Promise<unknown> {
    return this.call('spreadsheet.create', { name, columns, data })
  }

  /**
   * 从文件加载表格
   */
  async loadSpreadsheet(filePath: string, sheetName?: string): Promise<unknown> {
    return this.call('spreadsheet.load', { file_path: filePath, sheet_name: sheetName })
  }

  /**
   * 保存表格到文件
   */
  async saveSpreadsheet(name: string, filePath: string, sheetName?: string): Promise<unknown> {
    return this.call('spreadsheet.save', {
      name,
      file_path: filePath,
      sheet_name: sheetName || 'Sheet1'
    })
  }

  /**
   * 添加列
   */
  async addColumn(
    name: string,
    columnName: string,
    options?: {
      defaultValue?: unknown
      dtype?: string
      formula?: string
      position?: number
    }
  ): Promise<unknown> {
    return this.call('spreadsheet.add_column', {
      name,
      column_name: columnName,
      default_value: options?.defaultValue,
      dtype: options?.dtype,
      formula: options?.formula,
      position: options?.position
    })
  }

  /**
   * 删除列
   */
  async removeColumn(name: string, columnName: string): Promise<unknown> {
    return this.call('spreadsheet.remove_column', { name, column_name: columnName })
  }

  /**
   * 添加行
   */
  async addRows(name: string, rows: Array<Record<string, unknown>>): Promise<unknown> {
    return this.call('spreadsheet.add_rows', { name, rows })
  }

  /**
   * 更新单元格
   */
  async updateCells(
    name: string,
    updates: Array<{ row: number; column: string; value: unknown }>
  ): Promise<unknown> {
    return this.call('spreadsheet.update_cells', { name, updates })
  }

  /**
   * 筛选行
   */
  async filterRows(name: string, condition: string): Promise<unknown> {
    return this.call('spreadsheet.filter', { name, condition })
  }

  /**
   * 排序
   */
  async sortRows(name: string, by: string | string[], ascending = true): Promise<unknown> {
    return this.call('spreadsheet.sort', { name, by, ascending })
  }

  /**
   * 获取统计信息
   */
  async getStats(name: string, columns?: string[]): Promise<unknown> {
    return this.call('spreadsheet.stats', { name, columns })
  }

  /**
   * 创建数据透视表
   */
  async createPivot(
    name: string,
    index: string | string[],
    options?: {
      columns?: string | string[]
      values?: string | string[]
      aggfunc?: string
    }
  ): Promise<unknown> {
    return this.call('spreadsheet.pivot', {
      name,
      index,
      columns: options?.columns,
      values: options?.values,
      aggfunc: options?.aggfunc || 'sum'
    })
  }

  /**
   * 合并表格
   */
  async mergeSheets(
    leftName: string,
    rightName: string,
    on: string | string[],
    how: 'inner' | 'left' | 'right' | 'outer' = 'inner'
  ): Promise<unknown> {
    return this.call('spreadsheet.merge', {
      left_name: leftName,
      right_name: rightName,
      on,
      how
    })
  }

  /**
   * 表格转 JSON
   */
  async spreadsheetToJson(name: string): Promise<unknown> {
    return this.call('spreadsheet.to_json', { name })
  }

  /**
   * 从 JSON 创建表格
   */
  async spreadsheetFromJson(
    name: string,
    columns: Array<{ name: string; key?: string }>,
    rows: Array<Record<string, unknown>>
  ): Promise<unknown> {
    return this.call('spreadsheet.from_json', { name, columns, rows })
  }

  // ============ 文档操作 ============

  /**
   * 解析 PDF
   */
  async parsePdf(filePath: string): Promise<unknown> {
    return this.call('document.parse_pdf', { file_path: filePath })
  }

  /**
   * 解析 Word 文档
   */
  async parseWord(filePath: string): Promise<unknown> {
    return this.call('document.parse_word', { file_path: filePath })
  }

  /**
   * 解析 Excel 文件
   */
  async parseExcel(filePath: string, sheetName?: string): Promise<unknown> {
    return this.call('document.parse_excel', { file_path: filePath, sheet_name: sheetName })
  }

  /**
   * 创建 Word 文档
   */
  async createWord(
    filePath: string,
    content: Array<{
      type: 'heading' | 'paragraph' | 'table' | 'list' | 'page_break'
      text?: string
      level?: number
      data?: string[][]
      items?: string[]
      ordered?: boolean
    }>
  ): Promise<unknown> {
    return this.call('document.create_word', { file_path: filePath, content })
  }

  /**
   * 创建 PDF 文档
   */
  async createPdf(
    filePath: string,
    content: Array<{
      type: 'title' | 'heading' | 'paragraph' | 'table' | 'page_break' | 'spacer'
      text?: string
      level?: number
      data?: string[][]
      height?: number
    }>,
    pageSize = 'A4'
  ): Promise<unknown> {
    return this.call('document.create_pdf', { file_path: filePath, content, page_size: pageSize })
  }

  /**
   * 创建 Excel 文件
   */
  async createExcel(
    filePath: string,
    sheets: Record<string, {
      columns: string[]
      data: Array<Record<string, unknown>>
    }>
  ): Promise<unknown> {
    return this.call('document.create_excel', { file_path: filePath, sheets })
  }

  // ============ 代码执行 ============

  /**
   * 执行 Python 代码
   */
  async executeCode(
    code: string,
    context?: Record<string, unknown>,
    timeout?: number
  ): Promise<unknown> {
    return this.call('code.execute', { code, context, timeout }, timeout)
  }

  /**
   * 执行 pandas 代码
   */
  async executePandas(
    code: string,
    dataframes?: Record<string, unknown>
  ): Promise<unknown> {
    return this.call('code.execute_pandas', { code, dataframes })
  }
}

// 单例实例
let pythonBridgeInstance: PythonBridge | null = null

export function getPythonBridge(): PythonBridge {
  if (!pythonBridgeInstance) {
    pythonBridgeInstance = new PythonBridge()
  }
  return pythonBridgeInstance
}

export async function initPythonBridge(): Promise<PythonBridge> {
  const bridge = getPythonBridge()
  await bridge.start()
  return bridge
}

export async function closePythonBridge(): Promise<void> {
  if (pythonBridgeInstance) {
    await pythonBridgeInstance.stop()
    pythonBridgeInstance = null
  }
}
