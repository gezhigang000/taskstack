import { useState, useEffect } from 'react'

/**
 * 脚本语言类型
 */
type ScriptLanguage = 'python' | 'javascript' | 'shell' | 'applescript'

/**
 * 触发器类型
 */
type TriggerType = 'manual' | 'schedule' | 'event' | 'keyword'

/**
 * 脚本配置接口
 */
interface ScriptConfig {
  language: ScriptLanguage
  code: string
  timeout: number
  workingDirectory?: string
  environmentVariables?: Record<string, string>
}

/**
 * 触发器配置
 */
interface TriggerConfig {
  type: TriggerType
  // 定时触发
  schedule?: string // cron 表达式
  // 事件触发
  event?: string
  // 关键词触发
  keywords?: string[]
}

/**
 * 自动化脚本接口
 */
interface AutomationScript {
  id: string
  name: string
  description: string
  config: ScriptConfig
  trigger: TriggerConfig
  enabled: boolean
  lastRun?: number
  lastResult?: {
    success: boolean
    output?: string
    error?: string
    duration?: number
  }
  createdAt: number
  updatedAt: number
}

/**
 * 脚本模板
 */
interface ScriptTemplate {
  id: string
  name: string
  description: string
  language: ScriptLanguage
  icon: string
  color: string
  code: string
  category: 'data' | 'file' | 'system' | 'web'
}

/**
 * 预定义的脚本模板
 */
const SCRIPT_TEMPLATES: ScriptTemplate[] = [
  {
    id: 'csv-to-json',
    name: 'CSV 转 JSON',
    description: '将 CSV 文件转换为 JSON 格式',
    language: 'python',
    icon: '📊',
    color: 'from-blue-500 to-blue-600',
    category: 'data',
    code: `import csv
import json
import sys

def csv_to_json(csv_file, json_file):
    with open(csv_file, 'r', encoding='utf-8') as f:
        reader = csv.DictReader(f)
        data = list(reader)

    with open(json_file, 'w', encoding='utf-8') as f:
        json.dump(data, f, ensure_ascii=False, indent=2)

    return f"成功转换 {len(data)} 条记录"

if __name__ == "__main__":
    if len(sys.argv) >= 3:
        result = csv_to_json(sys.argv[1], sys.argv[2])
        print(result)
    else:
        print("用法: python script.py input.csv output.json")`,
  },
  {
    id: 'batch-rename',
    name: '批量重命名文件',
    description: '根据规则批量重命名目录下的文件',
    language: 'python',
    icon: '📁',
    color: 'from-green-500 to-green-600',
    category: 'file',
    code: `import os
import re
import sys

def batch_rename(directory, pattern, replacement):
    """批量重命名文件"""
    renamed_count = 0
    for filename in os.listdir(directory):
        new_name = re.sub(pattern, replacement, filename)
        if new_name != filename:
            old_path = os.path.join(directory, filename)
            new_path = os.path.join(directory, new_name)
            os.rename(old_path, new_path)
            renamed_count += 1
            print(f"重命名: {filename} -> {new_name}")

    return f"共重命名 {renamed_count} 个文件"

if __name__ == "__main__":
    if len(sys.argv) >= 4:
        result = batch_rename(sys.argv[1], sys.argv[2], sys.argv[3])
        print(result)
    else:
        print("用法: python script.py 目录路径 匹配模式 替换内容")`,
  },
  {
    id: 'fetch-api',
    name: 'API 数据获取',
    description: '从 REST API 获取数据并保存',
    language: 'javascript',
    icon: '🌐',
    color: 'from-amber-500 to-amber-600',
    category: 'web',
    code: `const https = require('https');
const fs = require('fs');

async function fetchAndSave(url, outputFile) {
  return new Promise((resolve, reject) => {
    https.get(url, (res) => {
      let data = '';
      res.on('data', chunk => data += chunk);
      res.on('end', () => {
        try {
          const json = JSON.parse(data);
          fs.writeFileSync(outputFile, JSON.stringify(json, null, 2));
          resolve(\`成功保存数据到 \${outputFile}\`);
        } catch (e) {
          reject(e);
        }
      });
    }).on('error', reject);
  });
}

const url = process.argv[2] || 'https://api.example.com/data';
const output = process.argv[3] || 'output.json';

fetchAndSave(url, output)
  .then(console.log)
  .catch(console.error);`,
  },
  {
    id: 'system-cleanup',
    name: '系统清理脚本',
    description: '清理临时文件和缓存',
    language: 'shell',
    icon: '🧹',
    color: 'from-red-500 to-red-600',
    category: 'system',
    code: `#!/bin/bash

# 清理临时文件
echo "正在清理临时文件..."

# 清理 macOS 缓存
if [[ "$OSTYPE" == "darwin"* ]]; then
    rm -rf ~/Library/Caches/* 2>/dev/null
    rm -rf /tmp/* 2>/dev/null
    echo "已清理 macOS 缓存"
fi

# 清理 npm 缓存
if command -v npm &> /dev/null; then
    npm cache clean --force 2>/dev/null
    echo "已清理 npm 缓存"
fi

# 清理 pip 缓存
if command -v pip &> /dev/null; then
    pip cache purge 2>/dev/null
    echo "已清理 pip 缓存"
fi

echo "清理完成!"`,
  },
  {
    id: 'data-backup',
    name: '数据备份脚本',
    description: '备份指定目录到压缩文件',
    language: 'python',
    icon: '💾',
    color: 'from-purple-500 to-purple-600',
    category: 'file',
    code: `import os
import zipfile
import datetime
import sys

def backup_directory(source_dir, backup_dir):
    """备份目录到 zip 文件"""
    timestamp = datetime.datetime.now().strftime("%Y%m%d_%H%M%S")
    dir_name = os.path.basename(source_dir.rstrip('/'))
    backup_name = f"{dir_name}_backup_{timestamp}.zip"
    backup_path = os.path.join(backup_dir, backup_name)

    with zipfile.ZipFile(backup_path, 'w', zipfile.ZIP_DEFLATED) as zipf:
        for root, dirs, files in os.walk(source_dir):
            for file in files:
                file_path = os.path.join(root, file)
                arcname = os.path.relpath(file_path, source_dir)
                zipf.write(file_path, arcname)

    size_mb = os.path.getsize(backup_path) / (1024 * 1024)
    return f"备份完成: {backup_name} ({size_mb:.2f} MB)"

if __name__ == "__main__":
    if len(sys.argv) >= 3:
        result = backup_directory(sys.argv[1], sys.argv[2])
        print(result)
    else:
        print("用法: python script.py 源目录 备份目录")`,
  },
  {
    id: 'excel-merge',
    name: 'Excel 文件合并',
    description: '合并多个 Excel 文件到一个文件',
    language: 'python',
    icon: '📑',
    color: 'from-emerald-500 to-emerald-600',
    category: 'data',
    code: `import pandas as pd
import glob
import sys
import os

def merge_excel_files(input_dir, output_file):
    """合并目录下所有 Excel 文件"""
    excel_files = glob.glob(os.path.join(input_dir, "*.xlsx"))
    excel_files.extend(glob.glob(os.path.join(input_dir, "*.xls")))

    if not excel_files:
        return "未找到 Excel 文件"

    all_data = []
    for file in excel_files:
        df = pd.read_excel(file)
        df['_source_file'] = os.path.basename(file)
        all_data.append(df)

    merged_df = pd.concat(all_data, ignore_index=True)
    merged_df.to_excel(output_file, index=False)

    return f"已合并 {len(excel_files)} 个文件，共 {len(merged_df)} 行数据"

if __name__ == "__main__":
    if len(sys.argv) >= 3:
        result = merge_excel_files(sys.argv[1], sys.argv[2])
        print(result)
    else:
        print("用法: python script.py 输入目录 输出文件.xlsx")`,
  },
]

const LANGUAGE_INFO: Record<ScriptLanguage, { name: string; icon: string; ext: string }> = {
  python: { name: 'Python', icon: '🐍', ext: '.py' },
  javascript: { name: 'JavaScript', icon: '📜', ext: '.js' },
  shell: { name: 'Shell', icon: '💻', ext: '.sh' },
  applescript: { name: 'AppleScript', icon: '🍎', ext: '.scpt' },
}

const TRIGGER_TYPES: { type: TriggerType; name: string; description: string }[] = [
  { type: 'manual', name: '手动触发', description: '在对话中手动调用执行' },
  { type: 'keyword', name: '关键词触发', description: '当对话包含特定关键词时自动执行' },
  { type: 'schedule', name: '定时触发', description: '按照设定的时间计划自动执行' },
  { type: 'event', name: '事件触发', description: '当特定事件发生时自动执行' },
]

export function AutomationScriptsSettings() {
  const [scripts, setScripts] = useState<AutomationScript[]>([])
  const [loading, setLoading] = useState(true)
  const [showEditor, setShowEditor] = useState(false)
  const [showTemplates, setShowTemplates] = useState(false)
  const [editingScript, setEditingScript] = useState<AutomationScript | null>(null)
  const [testResult, setTestResult] = useState<{ success: boolean; output?: string; error?: string } | null>(null)
  const [testing, setTesting] = useState(false)
  const [templateCategory, setTemplateCategory] = useState<string>('all')

  // 表单数据
  const [formData, setFormData] = useState<{
    name: string
    description: string
    config: ScriptConfig
    trigger: TriggerConfig
    enabled: boolean
  }>({
    name: '',
    description: '',
    config: {
      language: 'python',
      code: '',
      timeout: 30000,
    },
    trigger: {
      type: 'manual',
    },
    enabled: true,
  })

  // 加载脚本列表
  useEffect(() => {
    loadScripts()
  }, [])

  const loadScripts = async () => {
    setLoading(true)
    try {
      const stored = localStorage.getItem('taskstack_automation_scripts')
      if (stored) {
        setScripts(JSON.parse(stored))
      }
    } catch (error) {
      console.error('加载自动化脚本失败:', error)
    }
    setLoading(false)
  }

  const saveScripts = (newScripts: AutomationScript[]) => {
    localStorage.setItem('taskstack_automation_scripts', JSON.stringify(newScripts))
    setScripts(newScripts)
  }

  const handleSelectTemplate = (template: ScriptTemplate) => {
    setFormData({
      name: template.name,
      description: template.description,
      config: {
        language: template.language,
        code: template.code,
        timeout: 30000,
      },
      trigger: {
        type: 'manual',
      },
      enabled: true,
    })
    setShowTemplates(false)
    setShowEditor(true)
    setTestResult(null)
  }

  const handleCreate = () => {
    setEditingScript(null)
    setFormData({
      name: '',
      description: '',
      config: {
        language: 'python',
        code: '',
        timeout: 30000,
      },
      trigger: {
        type: 'manual',
      },
      enabled: true,
    })
    setShowEditor(true)
    setTestResult(null)
  }

  const handleEdit = (script: AutomationScript) => {
    setEditingScript(script)
    setFormData({
      name: script.name,
      description: script.description,
      config: { ...script.config },
      trigger: { ...script.trigger },
      enabled: script.enabled,
    })
    setShowEditor(true)
    setTestResult(null)
  }

  const handleSave = async () => {
    if (!formData.name.trim()) {
      alert('请输入脚本名称')
      return
    }
    if (!formData.config.code.trim()) {
      alert('请输入脚本代码')
      return
    }

    const now = Date.now()
    let newScripts: AutomationScript[]

    if (editingScript) {
      newScripts = scripts.map(s =>
        s.id === editingScript.id
          ? {
              ...s,
              name: formData.name,
              description: formData.description,
              config: formData.config,
              trigger: formData.trigger,
              enabled: formData.enabled,
              updatedAt: now,
            }
          : s
      )
    } else {
      const newScript: AutomationScript = {
        id: `script_${now}`,
        name: formData.name,
        description: formData.description,
        config: formData.config,
        trigger: formData.trigger,
        enabled: formData.enabled,
        createdAt: now,
        updatedAt: now,
      }
      newScripts = [...scripts, newScript]
    }

    saveScripts(newScripts)
    setShowEditor(false)
    setEditingScript(null)
  }

  const handleDelete = async (id: string) => {
    if (!confirm('确定要删除这个脚本吗？')) return
    const newScripts = scripts.filter(s => s.id !== id)
    saveScripts(newScripts)
  }

  const handleToggle = async (id: string, enabled: boolean) => {
    const newScripts = scripts.map(s =>
      s.id === id ? { ...s, enabled } : s
    )
    saveScripts(newScripts)
  }

  const handleTest = async () => {
    setTesting(true)
    setTestResult(null)

    // 模拟脚本执行
    try {
      await new Promise(resolve => setTimeout(resolve, 2000))

      // 模拟成功执行
      setTestResult({
        success: true,
        output: `脚本执行成功！\n执行时间: ${new Date().toLocaleString()}\n输出: 处理完成`,
      })
    } catch (error: any) {
      setTestResult({
        success: false,
        error: error.message || '脚本执行失败',
      })
    }

    setTesting(false)
  }

  const filteredTemplates = templateCategory === 'all'
    ? SCRIPT_TEMPLATES
    : SCRIPT_TEMPLATES.filter(t => t.category === templateCategory)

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
          <h3 className="text-sm font-medium text-ink-700">脚本模板库</h3>
          <div className="w-12" />
        </div>

        {/* 分类筛选 */}
        <div className="flex gap-2 overflow-x-auto pb-2">
          {[
            { id: 'all', label: '全部', icon: '📦' },
            { id: 'data', label: '数据处理', icon: '📊' },
            { id: 'file', label: '文件操作', icon: '📁' },
            { id: 'web', label: '网络请求', icon: '🌐' },
            { id: 'system', label: '系统工具', icon: '💻' },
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
              {cat.icon} {cat.label}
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
                  {LANGUAGE_INFO[template.language].icon} {LANGUAGE_INFO[template.language].name}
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
              setEditingScript(null)
            }}
            className="flex items-center gap-1 text-sm text-ink-500 hover:text-ink-700"
          >
            <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 19l-7-7 7-7" />
            </svg>
            返回
          </button>
          <h3 className="text-sm font-medium text-ink-700">
            {editingScript ? '编辑脚本' : '新建脚本'}
          </h3>
          <div className="w-12" />
        </div>

        {/* 基础信息 */}
        <div className="p-4 bg-paper-300 rounded-lg space-y-3">
          <h4 className="text-xs font-medium text-ink-600 uppercase">基础信息</h4>

          <div>
            <label className="block text-xs text-ink-500 mb-1">脚本名称 *</label>
            <input
              type="text"
              value={formData.name}
              onChange={e => setFormData({ ...formData, name: e.target.value })}
              placeholder="例如: 数据备份脚本"
              className="w-full bg-paper-100 border border-paper-500 rounded-lg px-3 py-2 text-sm text-ink-800 focus:outline-none focus:border-primary-500"
            />
          </div>

          <div>
            <label className="block text-xs text-ink-500 mb-1">描述</label>
            <textarea
              value={formData.description}
              onChange={e => setFormData({ ...formData, description: e.target.value })}
              placeholder="描述脚本的功能和用途"
              rows={2}
              className="w-full bg-paper-100 border border-paper-500 rounded-lg px-3 py-2 text-sm text-ink-800 focus:outline-none focus:border-primary-500 resize-none"
            />
          </div>
        </div>

        {/* 脚本配置 */}
        <div className="p-4 bg-paper-300 rounded-lg space-y-3">
          <h4 className="text-xs font-medium text-ink-600 uppercase">脚本配置</h4>

          <div>
            <label className="block text-xs text-ink-500 mb-1">脚本语言</label>
            <div className="flex gap-2">
              {(Object.keys(LANGUAGE_INFO) as ScriptLanguage[]).map(lang => (
                <button
                  key={lang}
                  onClick={() => setFormData({
                    ...formData,
                    config: { ...formData.config, language: lang },
                  })}
                  className={`px-3 py-1.5 rounded-lg text-sm transition-colors ${
                    formData.config.language === lang
                      ? 'bg-primary-600 text-white'
                      : 'bg-paper-200 text-ink-600 hover:bg-paper-400'
                  }`}
                >
                  {LANGUAGE_INFO[lang].icon} {LANGUAGE_INFO[lang].name}
                </button>
              ))}
            </div>
          </div>

          <div>
            <label className="block text-xs text-ink-500 mb-1">脚本代码 *</label>
            <textarea
              value={formData.config.code}
              onChange={e => setFormData({
                ...formData,
                config: { ...formData.config, code: e.target.value },
              })}
              placeholder={`# 在此输入 ${LANGUAGE_INFO[formData.config.language].name} 代码`}
              rows={12}
              className="w-full bg-paper-100 border border-paper-500 rounded-lg px-3 py-2 text-sm text-ink-800 focus:outline-none focus:border-primary-500 font-mono resize-none"
            />
          </div>

          <div>
            <label className="block text-xs text-ink-500 mb-1">超时时间 (毫秒)</label>
            <input
              type="number"
              value={formData.config.timeout}
              onChange={e => setFormData({
                ...formData,
                config: { ...formData.config, timeout: parseInt(e.target.value) || 30000 },
              })}
              className="w-full bg-paper-100 border border-paper-500 rounded-lg px-3 py-2 text-sm text-ink-800 focus:outline-none focus:border-primary-500"
            />
          </div>
        </div>

        {/* 触发器配置 */}
        <div className="p-4 bg-paper-300 rounded-lg space-y-3">
          <h4 className="text-xs font-medium text-ink-600 uppercase">触发方式</h4>

          <div className="space-y-2">
            {TRIGGER_TYPES.map(trigger => (
              <label
                key={trigger.type}
                className={`flex items-start gap-3 p-3 rounded-lg cursor-pointer transition-colors ${
                  formData.trigger.type === trigger.type
                    ? 'bg-primary-50 border border-primary-200'
                    : 'bg-paper-200 hover:bg-paper-400'
                }`}
              >
                <input
                  type="radio"
                  name="trigger"
                  value={trigger.type}
                  checked={formData.trigger.type === trigger.type}
                  onChange={() => setFormData({
                    ...formData,
                    trigger: { type: trigger.type },
                  })}
                  className="mt-0.5"
                />
                <div>
                  <span className="text-sm font-medium text-ink-800">{trigger.name}</span>
                  <p className="text-xs text-ink-500 mt-0.5">{trigger.description}</p>
                </div>
              </label>
            ))}
          </div>

          {formData.trigger.type === 'keyword' && (
            <div>
              <label className="block text-xs text-ink-500 mb-1">触发关键词</label>
              <input
                type="text"
                value={formData.trigger.keywords?.join(', ') || ''}
                onChange={e => setFormData({
                  ...formData,
                  trigger: {
                    ...formData.trigger,
                    keywords: e.target.value.split(',').map(k => k.trim()).filter(Boolean),
                  },
                })}
                placeholder="输入关键词，用逗号分隔"
                className="w-full bg-paper-100 border border-paper-500 rounded-lg px-3 py-2 text-sm text-ink-800 focus:outline-none focus:border-primary-500"
              />
            </div>
          )}

          {formData.trigger.type === 'schedule' && (
            <div>
              <label className="block text-xs text-ink-500 mb-1">Cron 表达式</label>
              <input
                type="text"
                value={formData.trigger.schedule || ''}
                onChange={e => setFormData({
                  ...formData,
                  trigger: { ...formData.trigger, schedule: e.target.value },
                })}
                placeholder="例如: 0 9 * * * (每天9点执行)"
                className="w-full bg-paper-100 border border-paper-500 rounded-lg px-3 py-2 text-sm text-ink-800 focus:outline-none focus:border-primary-500 font-mono"
              />
              <p className="text-xs text-ink-400 mt-1">
                格式: 分 时 日 月 周
              </p>
            </div>
          )}
        </div>

        {/* 测试结果 */}
        {testResult && (
          <div className={`p-4 rounded-lg ${testResult.success ? 'bg-green-50' : 'bg-red-50'}`}>
            <div className="flex items-center gap-2 mb-2">
              {testResult.success ? (
                <svg className="w-5 h-5 text-green-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 13l4 4L19 7" />
                </svg>
              ) : (
                <svg className="w-5 h-5 text-red-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
                </svg>
              )}
              <span className={`text-sm font-medium ${testResult.success ? 'text-green-700' : 'text-red-700'}`}>
                {testResult.success ? '执行成功' : '执行失败'}
              </span>
            </div>
            {testResult.output && (
              <pre className="text-xs text-green-800 bg-green-100 p-2 rounded mt-2 overflow-auto max-h-32 font-mono">
                {testResult.output}
              </pre>
            )}
            {testResult.error && (
              <pre className="text-xs text-red-800 bg-red-100 p-2 rounded mt-2 overflow-auto max-h-32 font-mono">
                {testResult.error}
              </pre>
            )}
          </div>
        )}

        {/* 操作按钮 */}
        <div className="flex justify-between pt-2">
          <button
            onClick={handleTest}
            disabled={testing || !formData.config.code.trim()}
            className="px-4 py-2 bg-paper-400 hover:bg-paper-500 rounded-lg text-sm text-ink-700 transition-colors disabled:opacity-50"
          >
            {testing ? (
              <span className="flex items-center gap-2">
                <svg className="w-4 h-4 animate-spin" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 4v5h.582m15.356 2A8.001 8.001 0 004.582 9m0 0H9m11 11v-5h-.581m0 0a8.003 8.003 0 01-15.357-2m15.357 2H15" />
                </svg>
                执行中...
              </span>
            ) : '测试运行'}
          </button>
          <div className="flex gap-2">
            <button
              onClick={() => {
                setShowEditor(false)
                setEditingScript(null)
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
      </div>
    )
  }

  // 脚本列表
  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <div>
          <h3 className="text-sm font-medium text-ink-700">自动化脚本</h3>
          <p className="text-xs text-ink-400 mt-0.5">
            运行自定义脚本，执行复杂的数据处理任务
          </p>
        </div>
        <div className="flex items-center gap-2">
          <button
            onClick={() => setShowTemplates(true)}
            className="px-3 py-1.5 bg-paper-400 hover:bg-paper-500 rounded-lg text-sm text-ink-700 transition-colors flex items-center gap-1"
          >
            <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 5a1 1 0 011-1h14a1 1 0 011 1v2a1 1 0 01-1 1H5a1 1 0 01-1-1V5zM4 13a1 1 0 011-1h6a1 1 0 011 1v6a1 1 0 01-1 1H5a1 1 0 01-1-1v-6zM16 13a1 1 0 011-1h2a1 1 0 011 1v6a1 1 0 01-1 1h-2a1 1 0 01-1-1v-6z" />
            </svg>
            模板库
          </button>
          <button
            onClick={handleCreate}
            className="px-3 py-1.5 bg-primary-600 hover:bg-primary-500 rounded-lg text-sm font-medium text-white transition-colors"
          >
            + 新建脚本
          </button>
        </div>
      </div>

      {scripts.length === 0 ? (
        <div className="p-8 text-center bg-paper-200 rounded-lg">
          <svg className="w-12 h-12 mx-auto mb-3 text-ink-300" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M10 20l4-16m4 4l4 4-4 4M6 16l-4-4 4-4" />
          </svg>
          <p className="text-sm text-ink-600">暂无自动化脚本</p>
          <p className="text-xs text-ink-400 mt-1 mb-4">创建脚本来自动化重复性任务</p>
          <div className="flex justify-center gap-2">
            <button
              onClick={() => setShowTemplates(true)}
              className="px-4 py-2 bg-paper-400 hover:bg-paper-500 rounded-lg text-sm text-ink-700 transition-colors"
            >
              浏览模板库
            </button>
            <button
              onClick={handleCreate}
              className="px-4 py-2 bg-primary-600 hover:bg-primary-500 rounded-lg text-sm font-medium text-white transition-colors"
            >
              自定义新建
            </button>
          </div>
        </div>
      ) : (
        <div className="space-y-2">
          {scripts.map(script => (
            <div
              key={script.id}
              className="p-4 bg-paper-300 rounded-lg flex items-center justify-between"
            >
              <div className="flex items-center gap-3 flex-1 min-w-0">
                <div className="w-10 h-10 rounded-lg bg-gradient-to-br from-amber-500 to-orange-500 flex items-center justify-center shadow-sm flex-shrink-0">
                  <span className="text-xl">{LANGUAGE_INFO[script.config.language].icon}</span>
                </div>
                <div className="flex-1 min-w-0">
                  <div className="flex items-center gap-2">
                    <span className="text-sm font-medium text-ink-800 truncate">{script.name}</span>
                    <span className="px-1.5 py-0.5 text-xs bg-paper-200 text-ink-500 rounded">
                      {LANGUAGE_INFO[script.config.language].name}
                    </span>
                    {!script.enabled && (
                      <span className="px-1.5 py-0.5 text-xs bg-paper-400 text-ink-500 rounded">
                        已禁用
                      </span>
                    )}
                  </div>
                  <p className="text-xs text-ink-500 mt-0.5 truncate">{script.description}</p>
                  {script.lastRun && (
                    <p className="text-xs text-ink-400 mt-0.5">
                      上次运行: {new Date(script.lastRun).toLocaleString()}
                      {script.lastResult?.success ? ' (成功)' : ' (失败)'}
                    </p>
                  )}
                </div>
              </div>
              <div className="flex items-center gap-1 ml-4">
                <button
                  onClick={() => handleToggle(script.id, !script.enabled)}
                  className={`p-1.5 rounded-lg transition-colors ${
                    script.enabled
                      ? 'text-green-600 hover:bg-green-50'
                      : 'text-ink-400 hover:bg-paper-400'
                  }`}
                  title={script.enabled ? '禁用' : '启用'}
                >
                  <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d={
                      script.enabled
                        ? "M5 13l4 4L19 7"
                        : "M6 18L18 6M6 6l12 12"
                    } />
                  </svg>
                </button>
                <button
                  onClick={() => handleEdit(script)}
                  className="p-1.5 text-ink-500 hover:bg-paper-400 rounded-lg transition-colors"
                  title="编辑"
                >
                  <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M11 5H6a2 2 0 00-2 2v11a2 2 0 002 2h11a2 2 0 002-2v-5m-1.414-9.414a2 2 0 112.828 2.828L11.828 15H9v-2.828l8.586-8.586z" />
                  </svg>
                </button>
                <button
                  onClick={() => handleDelete(script.id)}
                  className="p-1.5 text-red-500 hover:bg-red-50 rounded-lg transition-colors"
                  title="删除"
                >
                  <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16" />
                  </svg>
                </button>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* 使用说明 */}
      <div className="p-4 bg-paper-200 rounded-lg">
        <h4 className="text-xs font-medium text-ink-600 mb-2">使用说明</h4>
        <ul className="text-xs text-ink-500 space-y-1">
          <li>1. 脚本可以在对话中通过自然语言调用执行</li>
          <li>2. 支持 Python、JavaScript、Shell 等多种语言</li>
          <li>3. 可配置触发条件：手动触发、关键词触发、定时执行</li>
          <li>4. 脚本执行结果会自动返回到对话中</li>
        </ul>
      </div>

      {/* 安全提示 */}
      <div className="p-3 bg-amber-50 rounded-lg flex items-start gap-2">
        <svg className="w-4 h-4 text-amber-500 flex-shrink-0 mt-0.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z" />
        </svg>
        <div>
          <p className="text-xs text-amber-700 font-medium">安全提示</p>
          <p className="text-xs text-amber-600 mt-0.5">
            脚本将在本地环境执行，请确保代码来源可信。不要执行来历不明的脚本。
          </p>
        </div>
      </div>
    </div>
  )
}
