/**
 * 应用日志服务
 */
import fs from 'fs'
import path from 'path'
import { app } from 'electron'

export type LogLevel = 'debug' | 'info' | 'warn' | 'error'

export interface LogEntry {
  timestamp: string
  level: LogLevel
  category: string
  message: string
  data?: unknown
}

class Logger {
  private logDir: string
  private logFile: string
  private maxLogSize = 5 * 1024 * 1024 // 5MB
  private maxLogFiles = 5

  constructor() {
    this.logDir = path.join(app.getPath('userData'), 'logs')
    this.logFile = path.join(this.logDir, 'app.log')
    this.ensureLogDir()
  }

  private ensureLogDir(): void {
    if (!fs.existsSync(this.logDir)) {
      fs.mkdirSync(this.logDir, { recursive: true })
    }
  }

  private rotateLogIfNeeded(): void {
    try {
      if (!fs.existsSync(this.logFile)) return

      const stats = fs.statSync(this.logFile)
      if (stats.size < this.maxLogSize) return

      // 轮转日志文件
      for (let i = this.maxLogFiles - 1; i >= 0; i--) {
        const oldFile = i === 0 ? this.logFile : `${this.logFile}.${i}`
        const newFile = `${this.logFile}.${i + 1}`

        if (fs.existsSync(oldFile)) {
          if (i === this.maxLogFiles - 1) {
            fs.unlinkSync(oldFile) // 删除最老的日志
          } else {
            fs.renameSync(oldFile, newFile)
          }
        }
      }
    } catch (error) {
      console.error('日志轮转失败:', error)
    }
  }

  private writeLog(level: LogLevel, category: string, message: string, data?: unknown): void {
    try {
      this.rotateLogIfNeeded()

      const entry: LogEntry = {
        timestamp: new Date().toISOString(),
        level,
        category,
        message,
        data,
      }

      const logLine = `${entry.timestamp} [${level.toUpperCase()}] [${category}] ${message}${
        data ? '\n' + JSON.stringify(data, null, 2) : ''
      }\n`

      fs.appendFileSync(this.logFile, logLine, 'utf-8')

      // 同时输出到控制台（开发环境）
      if (process.env.NODE_ENV === 'development') {
        const consoleMethod = level === 'error' ? console.error : level === 'warn' ? console.warn : console.log
        consoleMethod(`[${category}] ${message}`, data || '')
      }
    } catch (error) {
      console.error('写入日志失败:', error)
    }
  }

  debug(category: string, message: string, data?: unknown): void {
    this.writeLog('debug', category, message, data)
  }

  info(category: string, message: string, data?: unknown): void {
    this.writeLog('info', category, message, data)
  }

  warn(category: string, message: string, data?: unknown): void {
    this.writeLog('warn', category, message, data)
  }

  error(category: string, message: string, data?: unknown): void {
    this.writeLog('error', category, message, data)
  }

  /**
   * 获取最近的日志条目
   */
  getRecentLogs(limit: number = 1000): LogEntry[] {
    try {
      if (!fs.existsSync(this.logFile)) {
        return []
      }

      const content = fs.readFileSync(this.logFile, 'utf-8')
      const lines = content.split('\n')

      const entries: LogEntry[] = []
      let currentEntry: Partial<LogEntry> | null = null
      let jsonBuffer: string[] = []

      for (let i = 0; i < lines.length; i++) {
        const line = lines[i]

        // 尝试解析日志行（时间戳开头）
        const match = line.match(/^(\S+) \[(\w+)\] \[([^\]]+)\] (.+)$/)
        if (match) {
          // 如果有之前的条目，尝试解析并保存它
          if (currentEntry) {
            if (jsonBuffer.length > 0) {
              try {
                currentEntry.data = JSON.parse(jsonBuffer.join('\n'))
              } catch {
                // JSON 解析失败，忽略
              }
              jsonBuffer = []
            }
            entries.push(currentEntry as LogEntry)
          }

          // 开始新条目
          currentEntry = {
            timestamp: match[1],
            level: match[2].toLowerCase() as LogLevel,
            category: match[3],
            message: match[4],
          }
        } else if (currentEntry && line.trim()) {
          // 这是 JSON 数据的一部分
          jsonBuffer.push(line)
        }
      }

      // 添加最后一个条目
      if (currentEntry) {
        if (jsonBuffer.length > 0) {
          try {
            currentEntry.data = JSON.parse(jsonBuffer.join('\n'))
          } catch {
            // JSON 解析失败，忽略
          }
        }
        entries.push(currentEntry as LogEntry)
      }

      // 返回最近的 N 条
      return entries.slice(-limit)
    } catch (error) {
      console.error('读取日志失败:', error)
      return []
    }
  }

  /**
   * 清空日志
   */
  clearLogs(): void {
    try {
      if (fs.existsSync(this.logFile)) {
        fs.unlinkSync(this.logFile)
      }

      // 删除轮转的日志文件
      for (let i = 1; i <= this.maxLogFiles; i++) {
        const rotatedFile = `${this.logFile}.${i}`
        if (fs.existsSync(rotatedFile)) {
          fs.unlinkSync(rotatedFile)
        }
      }
    } catch (error) {
      console.error('清空日志失败:', error)
    }
  }

  /**
   * 获取日志文件路径
   */
  getLogPath(): string {
    return this.logFile
  }
}

// 单例
let loggerInstance: Logger | null = null

export function getLogger(): Logger {
  if (!loggerInstance) {
    loggerInstance = new Logger()
  }
  return loggerInstance
}
