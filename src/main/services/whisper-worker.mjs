/**
 * Whisper Worker - ESM 模块，作为子进程运行
 * 用于在 CommonJS 主进程中调用 ESM-only 的 @xenova/transformers
 */

import { pipeline, env } from '@xenova/transformers';
import * as fs from 'fs/promises';
import * as path from 'path';
import { fileURLToPath } from 'url';
import pkg from 'wavefile';
const { WaveFile } = pkg;

const __dirname = path.dirname(fileURLToPath(import.meta.url));

// 设置模型缓存目录
env.cacheDir = path.join(process.cwd(), '.cache', 'whisper-models');

// 使用国内镜像源
env.remoteHost = 'https://hf-mirror.com';
env.remotePathTemplate = '{model}/resolve/{revision}';

let transcriber = null;

async function loadModel() {
  if (transcriber) return transcriber;

  console.error('[WhisperWorker] 开始加载 Whisper 模型...');
  console.error('[WhisperWorker] 模型缓存目录:', env.cacheDir);

  transcriber = await pipeline(
    'automatic-speech-recognition',
    'Xenova/whisper-tiny',
    { quantized: true }
  );

  console.error('[WhisperWorker] Whisper 模型加载完成');
  return transcriber;
}

async function transcribe(audioFilePath, language = 'zh') {
  const model = await loadModel();
  await fs.access(audioFilePath);

  // 读取 WAV 文件
  const buffer = await fs.readFile(audioFilePath);
  const wav = new WaveFile(buffer);

  // 转换为 16kHz 单声道
  wav.toSampleRate(16000);
  wav.toMono();

  // 获取 Float32Array 音频数据
  const audioData = wav.getSamples(false, Float32Array);

  const result = await model(audioData, {
    language,
    task: 'transcribe',
    return_timestamps: false,
  });

  return result.text?.trim() || '';
}

// 从标准输入读取命令
async function main() {
  const args = process.argv.slice(2);

  if (args.length < 1) {
    console.error('Usage: node whisper-worker.mjs <audio-file-path> [language]');
    process.exit(1);
  }

  const audioFilePath = args[0];
  const language = args[1] || 'zh';

  try {
    const text = await transcribe(audioFilePath, language);
    // 输出结果到标准输出（JSON格式）
    console.log(JSON.stringify({ success: true, text }));
  } catch (error) {
    console.log(JSON.stringify({
      success: false,
      error: error.message || String(error)
    }));
    process.exit(1);
  }
}

main();
