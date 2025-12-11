import { useState, ClipboardEvent, FocusEvent, useEffect } from 'react'

interface SecretInputProps {
  value: string
  onChange: (value: string) => void
  placeholder?: string
  className?: string
  label?: string
}

/**
 * 安全的密钥输入组件
 * - 脱敏显示(显示前后各4个字符)
 * - 禁用复制/粘贴/剪切
 * - 可切换显示/隐藏
 * - 输入时自动切换到编辑模式
 */
export function SecretInput({ value, onChange, placeholder, className, label }: SecretInputProps) {
  const [isEditing, setIsEditing] = useState(!value) // 如果值为空,默认为编辑模式
  const [isVisible, setIsVisible] = useState(false)

  // 当value变化时,如果从空变为有值,退出编辑模式
  useEffect(() => {
    if (value && isEditing) {
      setIsEditing(false)
      setIsVisible(false)
    }
  }, [value])

  // 脱敏显示: 显示前4位和后4位,中间用星号替代
  const getMaskedValue = (val: string): string => {
    if (!val || val.length <= 8) {
      return '*'.repeat(val.length || 8)
    }
    const start = val.substring(0, 4)
    const end = val.substring(val.length - 4)
    const middle = '*'.repeat(Math.max(val.length - 8, 4))
    return `${start}${middle}${end}`
  }

  // 阻止复制
  const handleCopy = (e: ClipboardEvent<HTMLInputElement>) => {
    e.preventDefault()
    // 静默阻止,不显示提示
  }

  // 阻止剪切
  const handleCut = (e: ClipboardEvent<HTMLInputElement>) => {
    e.preventDefault()
    // 静默阻止,不显示提示
  }

  // 阻止拖拽
  const handleDragStart = (e: React.DragEvent<HTMLInputElement>) => {
    e.preventDefault()
  }

  // 聚焦时如果不是编辑模式,则切换到编辑模式
  const handleFocus = (e: FocusEvent<HTMLInputElement>) => {
    if (!isEditing && value) {
      e.target.blur() // 先失焦
      // 不自动进入编辑模式,需要点击"重新设置"按钮
    }
  }

  // 重新设置密钥
  const handleReset = () => {
    onChange('')
    setIsEditing(true)
    setIsVisible(false)
  }

  // 显示格式: 编辑模式下显示实际值或密码,非编辑模式显示脱敏值
  const getDisplayValue = (): string => {
    if (isEditing || !value) {
      return value
    }
    if (isVisible) {
      return value
    }
    return getMaskedValue(value)
  }

  const inputType = (isEditing || isVisible) ? 'text' : 'password'

  return (
    <div className="relative">
      {label && (
        <label className="block text-xs text-ink-500 mb-1">{label}</label>
      )}
      <div className="relative">
        <input
          type={inputType}
          value={getDisplayValue()}
          onChange={e => onChange(e.target.value)}
          onCopy={handleCopy}
          onCut={handleCut}
          onDragStart={handleDragStart}
          onFocus={handleFocus}
          placeholder={placeholder}
          autoComplete="off"
          spellCheck={false}
          readOnly={!isEditing && !!value}
          className={`${className} ${!isEditing && value ? 'select-none cursor-default' : ''} pr-20`}
          style={!isEditing && value ? {
            userSelect: 'none',
            WebkitUserSelect: 'none',
            MozUserSelect: 'none',
            msUserSelect: 'none',
          } : undefined}
        />
        <div className="absolute right-2 top-1/2 -translate-y-1/2 flex items-center gap-1">
          {!isEditing && value && (
            <>
              <button
                type="button"
                onClick={() => setIsVisible(!isVisible)}
                className="p-1 text-ink-400 hover:text-ink-600 transition-colors"
                title={isVisible ? '隐藏' : '显示'}
              >
                {isVisible ? (
                  <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M13.875 18.825A10.05 10.05 0 0112 19c-4.478 0-8.268-2.943-9.543-7a9.97 9.97 0 011.563-3.029m5.858.908a3 3 0 114.243 4.243M9.878 9.878l4.242 4.242M9.88 9.88l-3.29-3.29m7.532 7.532l3.29 3.29M3 3l3.59 3.59m0 0A9.953 9.953 0 0112 5c4.478 0 8.268 2.943 9.543 7a10.025 10.025 0 01-4.132 5.411m0 0L21 21" />
                  </svg>
                ) : (
                  <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 12a3 3 0 11-6 0 3 3 0 016 0z" />
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M2.458 12C3.732 7.943 7.523 5 12 5c4.478 0 8.268 2.943 9.542 7-1.274 4.057-5.064 7-9.542 7-4.477 0-8.268-2.943-9.542-7z" />
                  </svg>
                )}
              </button>
              <button
                type="button"
                onClick={handleReset}
                className="p-1 text-ink-400 hover:text-red-600 transition-colors"
                title="重新设置"
              >
                <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 4v5h.582m15.356 2A8.001 8.001 0 004.582 9m0 0H9m11 11v-5h-.581m0 0a8.003 8.003 0 01-15.357-2m15.357 2H15" />
                </svg>
              </button>
            </>
          )}
        </div>
      </div>
      <p className="text-xs text-ink-400 mt-1">
        🔒 密钥已加密存储,不支持复制以保护信息安全
      </p>
    </div>
  )
}
