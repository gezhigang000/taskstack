/**
 * Whisper 语音识别服务 - 使用 OpenAI Whisper 模型进行本地语音识别
 * 完全离线，不需要网络连接
 *
 * 由于 @xenova/transformers 是 ESM-only 的包，而 Electron 主进程使用 CommonJS，
 * 我们通过子进程调用一个独立的 ESM 脚本来执行 Whisper 识别
 */

import { spawn } from 'child_process'
import * as fs from 'fs/promises'
import * as path from 'path'
import { app } from 'electron'

export class WhisperService {
  private cacheDir: string
  private workerPath: string

  constructor() {
    this.cacheDir = path.join(process.cwd(), '.cache', 'whisper-models')

    // 确定 worker 脚本路径
    // 开发环境：src/main/services/whisper-worker.mjs
    // 生产环境：dist/main/main/services/whisper-worker.mjs
    const isDev = !app.isPackaged
    if (isDev) {
      this.workerPath = path.join(process.cwd(), 'src', 'main', 'services', 'whisper-worker.mjs')
    } else {
      this.workerPath = path.join(process.resourcesPath, 'whisper-worker.mjs')
    }
  }

  /**
   * 识别音频文件中的语音
   * @param audioFilePath 音频文件路径（支持 WAV, MP3, OGG 等格式）
   * @param language 语言代码（如 'zh', 'en'），不指定则自动检测
   * @returns 识别出的文本
   */
  async transcribe(audioFilePath: string, language?: string): Promise<string> {
    console.log('[WhisperService] 开始识别音频:', audioFilePath)
    console.log('[WhisperService] Worker 路径:', this.workerPath)

    // 检查文件是否存在
    try {
      await fs.access(audioFilePath)
    } catch {
      throw new Error(`音频文件不存在: ${audioFilePath}`)
    }

    // 检查 worker 脚本是否存在
    try {
      await fs.access(this.workerPath)
    } catch {
      throw new Error(`Whisper worker 脚本不存在: ${this.workerPath}`)
    }

    return new Promise((resolve, reject) => {
      const args = [this.workerPath, audioFilePath, language || 'zh']

      console.log('[WhisperService] 启动子进程:', 'node', args.join(' '))

      const child = spawn('node', args, {
        cwd: process.cwd(),
        env: { ...process.env },
        stdio: ['ignore', 'pipe', 'pipe'],
      })

      let stdout = ''
      let stderr = ''

      child.stdout.on('data', (data) => {
        stdout += data.toString()
      })

      child.stderr.on('data', (data) => {
        stderr += data.toString()
        // stderr 包含进度信息，打印出来
        console.log('[WhisperWorker]', data.toString().trim())
      })

      child.on('close', (code) => {
        console.log('[WhisperService] 子进程退出，代码:', code)

        if (code !== 0) {
          reject(new Error(`Whisper 进程退出异常 (code ${code}): ${stderr}`))
          return
        }

        try {
          // 解析 JSON 输出
          const result = JSON.parse(stdout.trim())
          if (result.success) {
            console.log('[WhisperService] 识别成功:', result.text)
            resolve(result.text)
          } else {
            reject(new Error(result.error || '识别失败'))
          }
        } catch (e) {
          reject(new Error(`解析结果失败: ${stdout}`))
        }
      })

      child.on('error', (err) => {
        reject(new Error(`启动 Whisper 进程失败: ${err.message}`))
      })

      // 设置超时（5分钟，首次下载模型可能需要较长时间）
      setTimeout(() => {
        child.kill()
        reject(new Error('语音识别超时'))
      }, 5 * 60 * 1000)
    })
  }

  /**
   * 检查模型是否已缓存
   */
  async isModelCached(): Promise<boolean> {
    try {
      const modelPath = path.join(this.cacheDir, 'Xenova', 'whisper-tiny')
      await fs.access(modelPath)
      return true
    } catch {
      return false
    }
  }

  /**
   * 获取模型状态信息
   */
  async getStatus(): Promise<{
    initialized: boolean
    modelCached: boolean
    cacheDir: string
    workerPath: string
  }> {
    const modelCached = await this.isModelCached()
    return {
      initialized: true, // 子进程方式始终可用
      modelCached,
      cacheDir: this.cacheDir,
      workerPath: this.workerPath,
    }
  }

  /**
   * 预加载模型
   */
  async preloadModel(): Promise<void> {
    console.log('[WhisperService] 开始预加载模型...')
    try {
      await this.transcribe('', 'zh')
      console.log('[WhisperService] 模型预加载完成')
    } catch (error: any) {
      console.log('[WhisperService] 模型预加载失败:', error?.message || String(error))
      throw error
    }
  }

  /**
   * 清理资源（子进程方式不需要清理）
   */
  async dispose(): Promise<void> {
    console.log('[WhisperService] 资源已清理')
  }
}
