import { useState, useEffect } from 'react'

interface SyncSettingsProps {
  onClose?: () => void
}

type SyncProvider = 'baidu' | 'email' | 'gitee' | 'github' | 'webdav' | 'none'

interface SyncStatus {
  connected: boolean
  lastSync?: number
  provider: SyncProvider
  error?: string
}

export function SyncSettings({ onClose }: SyncSettingsProps) {
  const [provider, setProvider] = useState<SyncProvider>('none')
  const [baiduFolder, setBaiduFolder] = useState('')
  const [email, setEmail] = useState('')
  const [emailPassword, setEmailPassword] = useState('')
  const [smtpHost, setSmtpHost] = useState('')
  const [smtpPort, setSmtpPort] = useState(465)
  const [imapHost, setImapHost] = useState('')
  const [imapPort, setImapPort] = useState(993)
  const [githubToken, setGithubToken] = useState('')
  const [giteeToken, setGiteeToken] = useState('')
  const [syncStatus, setSyncStatus] = useState<SyncStatus | null>(null)
  const [autoSync, setAutoSync] = useState(false)
  const [includeCredentials, setIncludeCredentials] = useState(true)
  const [testing, setTesting] = useState(false)
  const [syncing, setSyncing] = useState(false)
  const [showBaiduSetup, setShowBaiduSetup] = useState(false)
  const [showEmailSetup, setShowEmailSetup] = useState(false)
  const [showGithubSetup, setShowGithubSetup] = useState(false)
  const [showGiteeSetup, setShowGiteeSetup] = useState(false)

  // 加载同步配置
  useEffect(() => {
    loadSyncConfig()
  }, [])

  const loadSyncConfig = async () => {
    try {
      const config = await window.taskstack.config.get('sync')
      if (config) {
        setProvider(config.provider || 'none')
        setAutoSync(config.autoSync || false)
        setIncludeCredentials(config.includeCredentials !== false)

        if (config.provider === 'baidu' && config.baiduFolder) {
          setBaiduFolder(config.baiduFolder)
          testConnection({ syncFolder: config.baiduFolder }, 'baidu')
        } else if (config.provider === 'email' && config.email) {
          setEmail(config.email)
          setEmailPassword(config.password || '')
          setSmtpHost(config.smtpHost || '')
          setSmtpPort(config.smtpPort || 465)
          setImapHost(config.imapHost || '')
          setImapPort(config.imapPort || 993)
          testConnection({
            email: config.email,
            password: config.password,
            smtpHost: config.smtpHost,
            smtpPort: config.smtpPort,
            imapHost: config.imapHost,
            imapPort: config.imapPort
          }, 'email')
        } else if (config.provider === 'github' && config.githubToken) {
          setGithubToken(config.githubToken)
          testConnection({ token: config.githubToken }, 'github')
        } else if (config.provider === 'gitee' && config.giteeToken) {
          setGiteeToken(config.giteeToken)
          testConnection({ token: config.giteeToken }, 'gitee')
        }
      }
    } catch (error) {
      console.error('加载同步配置失败:', error)
    }
  }

  const testConnection = async (config?: any, providerType?: string) => {
    setTesting(true)
    try {
      const actualConfig = config || (
        providerType === 'baidu' ? { syncFolder: baiduFolder } :
        providerType === 'email' ? { email, password: emailPassword, smtpHost, smtpPort, imapHost, imapPort } :
        providerType === 'gitee' ? { token: giteeToken } :
        { token: githubToken }
      )
      const status = await window.taskstack.sync.testConnection(
        actualConfig,
        providerType || provider
      )
      setSyncStatus(status)
    } catch (error: any) {
      setSyncStatus({
        connected: false,
        provider,
        error: error.message,
      })
    } finally {
      setTesting(false)
    }
  }

  const handleSelectBaiduFolder = async () => {
    const folder = await window.taskstack.sync.selectFolder()
    if (folder) {
      setBaiduFolder(folder)
    }
  }

  const handleSetupBaidu = async () => {
    if (!baiduFolder.trim()) {
      alert('请选择百度网盘同步文件夹')
      return
    }

    setTesting(true)
    try {
      // 保存配置
      await window.taskstack.config.set('sync', {
        provider: 'baidu',
        baiduFolder,
        autoSync,
        includeCredentials,
      })

      // 初始化同步服务
      await window.taskstack.sync.setup('baidu', { syncFolder: baiduFolder })

      // 测试连接
      const status = await window.taskstack.sync.testConnection({ syncFolder: baiduFolder }, 'baidu')
      setSyncStatus(status)

      if (status.connected) {
        setProvider('baidu')
        setShowBaiduSetup(false)
        alert('百度网盘同步配置成功!')
      } else {
        alert('文件夹不可访问: ' + (status.error || '请检查路径'))
      }
    } catch (error: any) {
      alert('配置失败: ' + error.message)
    } finally {
      setTesting(false)
    }
  }

  const handleSetupEmail = async () => {
    if (!email.trim() || !emailPassword.trim() || !smtpHost.trim() || !imapHost.trim()) {
      alert('请填写所有必填项')
      return
    }

    setTesting(true)
    try {
      const emailConfig = {
        email,
        password: emailPassword,
        smtpHost,
        smtpPort,
        imapHost,
        imapPort
      }

      // 保存配置
      await window.taskstack.config.set('sync', {
        provider: 'email',
        ...emailConfig,
        autoSync,
        includeCredentials,
      })

      // 初始化同步服务
      await window.taskstack.sync.setup('email', emailConfig)

      // 测试连接
      const status = await window.taskstack.sync.testConnection(emailConfig, 'email')
      setSyncStatus(status)

      if (status.connected) {
        setProvider('email')
        setShowEmailSetup(false)
        alert('邮箱同步配置成功!')
      } else {
        alert('邮箱连接失败: ' + (status.error || '请检查配置'))
      }
    } catch (error: any) {
      alert('配置失败: ' + error.message)
    } finally {
      setTesting(false)
    }
  }

  const handleSetupGithub = async () => {
    if (!githubToken.trim()) {
      alert('请输入 GitHub Token')
      return
    }

    setTesting(true)
    try {
      // 保存配置
      await window.taskstack.config.set('sync', {
        provider: 'github',
        githubToken,
        autoSync,
        includeCredentials,
      })

      // 初始化同步服务
      await window.taskstack.sync.setup('github', { token: githubToken })

      // 测试连接
      const status = await window.taskstack.sync.testConnection({ token: githubToken }, 'github')
      setSyncStatus(status)

      if (status.connected) {
        setProvider('github')
        setShowGithubSetup(false)
        alert('GitHub Gist 配置成功!')
      } else {
        alert('连接失败: ' + (status.error || '未知错误'))
      }
    } catch (error: any) {
      alert('配置失败: ' + error.message)
    } finally {
      setTesting(false)
    }
  }

  const handleSetupGitee = async () => {
    if (!giteeToken.trim()) {
      alert('请输入 Gitee Token')
      return
    }

    setTesting(true)
    try {
      // 保存配置
      await window.taskstack.config.set('sync', {
        provider: 'gitee',
        giteeToken,
        autoSync,
        includeCredentials,
      })

      // 初始化同步服务
      await window.taskstack.sync.setup('gitee', { token: giteeToken })

      // 测试连接
      const status = await window.taskstack.sync.testConnection({ token: giteeToken }, 'gitee')
      setSyncStatus(status)

      if (status.connected) {
        setProvider('gitee')
        setShowGiteeSetup(false)
        alert('Gitee Gist 配置成功!')
      } else {
        alert('连接失败: ' + (status.error || '未知错误'))
      }
    } catch (error: any) {
      alert('配置失败: ' + error.message)
    } finally {
      setTesting(false)
    }
  }

  const handleSyncNow = async () => {
    setSyncing(true)
    try {
      await window.taskstack.sync.syncNow(includeCredentials)
      setSyncStatus({
        ...syncStatus!,
        lastSync: Date.now(),
      })
      alert('同步成功!')
    } catch (error: any) {
      alert('同步失败: ' + error.message)
    } finally {
      setSyncing(false)
    }
  }

  const handleDisconnect = async () => {
    if (!confirm('确定要断开同步连接吗?')) return

    try {
      await window.taskstack.sync.disconnect()
      await window.taskstack.config.set('sync', {
        provider: 'none',
      })
      setProvider('none')
      setSyncStatus(null)
      setBaiduFolder('')
      setEmail('')
      setEmailPassword('')
      setSmtpHost('')
      setSmtpPort(465)
      setImapHost('')
      setImapPort(993)
      setGithubToken('')
      setGiteeToken('')
    } catch (error: any) {
      alert('断开连接失败: ' + error.message)
    }
  }

  const openGithubTokenPage = () => {
    window.open('https://github.com/settings/tokens/new?description=TaskStack%20Config%20Sync&scopes=gist', '_blank')
  }

  const openGiteeTokenPage = () => {
    window.open('https://gitee.com/profile/personal_access_tokens/new', '_blank')
  }

  return (
    <div className="space-y-6">
      <div>
        <h3 className="text-base font-medium text-ink-800 mb-4">配置同步</h3>
        <p className="text-sm text-ink-500 mb-4">
          选择一种同步方式,在多个设备间自动同步配置
        </p>
      </div>

      {/* 当前状态 */}
      {syncStatus?.connected && (
        <div className="p-4 bg-green-50 border border-green-200 rounded-lg">
          <div className="flex items-start justify-between">
            <div>
              <div className="flex items-center gap-2">
                <svg className="w-5 h-5 text-green-600" fill="currentColor" viewBox="0 0 20 20">
                  <path
                    fillRule="evenodd"
                    d="M10 18a8 8 0 100-16 8 8 0 000 16zm3.707-9.293a1 1 0 00-1.414-1.414L9 10.586 7.707 9.293a1 1 0 00-1.414 1.414l2 2a1 1 0 001.414 0l4-4z"
                    clipRule="evenodd"
                  />
                </svg>
                <span className="text-sm font-medium text-green-800">
                  已连接 {provider === 'baidu' && '百度网盘'}{provider === 'email' && '邮箱'}{provider === 'github' && 'GitHub Gist'}{provider === 'gitee' && 'Gitee Gist'}
                </span>
              </div>
              {syncStatus.lastSync && (
                <p className="text-xs text-green-600 mt-1">
                  上次同步: {new Date(syncStatus.lastSync).toLocaleString('zh-CN')}
                </p>
              )}
            </div>
            <button
              onClick={handleDisconnect}
              className="text-sm text-red-600 hover:text-red-700 transition-colors"
            >
              断开连接
            </button>
          </div>
        </div>
      )}

      {/* 百度网盘选项 */}
      <div className="border border-paper-400 rounded-lg overflow-hidden">
        <div className="p-4 bg-paper-100">
          <div className="flex items-start justify-between">
            <div className="flex items-start gap-3">
              <div className="w-10 h-10 rounded-lg bg-blue-600 flex items-center justify-center text-white">
                <svg className="w-6 h-6" fill="currentColor" viewBox="0 0 24 24">
                  <path d="M7 18c-1.1 0-1.99.9-1.99 2S5.9 22 7 22s2-.9 2-2-.9-2-2-2zM1 2v2h2l3.6 7.59-1.35 2.45c-.16.28-.25.61-.25.96 0 1.1.9 2 2 2h12v-2H7.42c-.14 0-.25-.11-.25-.25l.03-.12.9-1.63h7.45c.75 0 1.41-.41 1.75-1.03l3.58-6.49c.08-.14.12-.31.12-.48 0-.55-.45-1-1-1H5.21l-.94-2H1zm16 16c-1.1 0-1.99.9-1.99 2s.89 2 1.99 2 2-.9 2-2-.9-2-2-2z"/>
                </svg>
              </div>
              <div>
                <h4 className="text-sm font-medium text-ink-800">百度网盘</h4>
                <p className="text-xs text-ink-500 mt-1">
                  通过本地同步文件夹自动同步配置
                </p>
                <div className="flex gap-2 mt-2 text-xs text-ink-500">
                  <span>✓ 完全本地控制</span>
                  <span>✓ 自动同步</span>
                  <span>✓ 免费大容量</span>
                </div>
              </div>
            </div>
            <button
              onClick={() => setShowBaiduSetup(!showBaiduSetup)}
              className="px-3 py-1.5 bg-primary-600 hover:bg-primary-500 text-white rounded-lg text-sm font-medium transition-colors"
            >
              {provider === 'baidu' ? '修改配置' : '配置'}
            </button>
          </div>

          {/* 文件夹配置表单 */}
          {showBaiduSetup && (
            <div className="mt-4 pt-4 border-t border-paper-400">
              <div className="space-y-3">
                <div>
                  <label className="block text-sm font-medium text-ink-700 mb-2">
                    百度网盘同步文件夹
                  </label>
                  <div className="flex gap-2">
                    <input
                      type="text"
                      value={baiduFolder}
                      onChange={(e) => setBaiduFolder(e.target.value)}
                      placeholder="选择百度网盘的同步文件夹"
                      className="flex-1 bg-paper-100 border border-paper-500 rounded-lg px-3 py-2 text-sm text-ink-700 placeholder-ink-400 focus:outline-none focus:border-primary-400"
                      readOnly
                    />
                    <button
                      onClick={handleSelectBaiduFolder}
                      className="px-3 py-2 bg-paper-300 hover:bg-paper-400 text-ink-700 rounded-lg text-sm font-medium transition-colors whitespace-nowrap"
                    >
                      选择文件夹
                    </button>
                  </div>
                  <p className="text-xs text-ink-500 mt-1">
                    配置文件会保存在该文件夹中,通过百度网盘自动同步到其他设备
                  </p>
                </div>

                <div className="flex items-center gap-2">
                  <button
                    onClick={handleSetupBaidu}
                    disabled={testing || !baiduFolder.trim()}
                    className="flex-1 px-3 py-2 bg-primary-600 hover:bg-primary-500 disabled:bg-paper-400 disabled:text-ink-400 text-white rounded-lg text-sm font-medium transition-colors"
                  >
                    {testing ? '测试中...' : (provider === 'baidu' ? '保存更改' : '连接')}
                  </button>
                </div>

                <div className="p-3 bg-blue-50 border border-blue-200 rounded-lg">
                  <p className="text-xs text-blue-800">
                    <strong>使用说明:</strong>
                    <br />
                    1. 确保已安装百度网盘客户端并登录
                    <br />
                    2. 选择百度网盘的本地同步文件夹
                    <br />
                    3. 配置会自动保存到该文件夹并同步到云端
                    <br />
                    4. 其他设备使用相同文件夹即可自动同步配置
                  </p>
                </div>
              </div>
            </div>
          )}
        </div>
      </div>

      {/* 邮箱同步选项 */}
      <div className="border border-paper-400 rounded-lg overflow-hidden">
        <div className="p-4 bg-paper-100">
          <div className="flex items-start justify-between">
            <div className="flex items-start gap-3">
              <div className="w-10 h-10 rounded-lg bg-gradient-to-br from-blue-500 to-blue-600 flex items-center justify-center text-white shadow-md">
                <svg className="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M3 8l7.89 5.26a2 2 0 002.22 0L21 8M5 19h14a2 2 0 002-2V7a2 2 0 00-2-2H5a2 2 0 00-2 2v10a2 2 0 002 2z" />
                </svg>
              </div>
              <div>
                <h4 className="text-sm font-medium text-ink-800">邮箱同步</h4>
                <p className="text-xs text-ink-500 mt-1">
                  通过SMTP/IMAP协议同步配置到邮箱
                </p>
                <div className="flex gap-2 mt-2 text-xs text-ink-500">
                  <span>✓ 跨平台支持</span>
                  <span>✓ 版本历史</span>
                  <span>✓ 安全加密</span>
                </div>
              </div>
            </div>
            <button
              onClick={() => setShowEmailSetup(!showEmailSetup)}
              className="px-3 py-1.5 bg-primary-600 hover:bg-primary-500 text-white rounded-lg text-sm font-medium transition-colors"
            >
              {provider === 'email' ? '修改配置' : '配置'}
            </button>
          </div>

          {/* 邮箱配置表单 */}
          {showEmailSetup && (
            <div className="mt-4 pt-4 border-t border-paper-400">
              <div className="space-y-3">
                <div>
                  <label className="block text-sm font-medium text-ink-700 mb-2">
                    邮箱地址
                  </label>
                  <input
                    type="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="your@email.com"
                    className="w-full bg-paper-100 border border-paper-500 rounded-lg px-3 py-2 text-sm text-ink-700 placeholder-ink-400 focus:outline-none focus:border-primary-400"
                  />
                </div>

                <div>
                  <label className="block text-sm font-medium text-ink-700 mb-2">
                    邮箱密码/授权码
                  </label>
                  <input
                    type="password"
                    value={emailPassword}
                    onChange={(e) => setEmailPassword(e.target.value)}
                    placeholder="密码或应用专用密码"
                    className="w-full bg-paper-100 border border-paper-500 rounded-lg px-3 py-2 text-sm text-ink-700 placeholder-ink-400 focus:outline-none focus:border-primary-400"
                  />
                  <p className="text-xs text-ink-500 mt-1">
                    Gmail/QQ邮箱等需要使用应用专用密码
                  </p>
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-sm font-medium text-ink-700 mb-2">
                      SMTP服务器
                    </label>
                    <input
                      type="text"
                      value={smtpHost}
                      onChange={(e) => setSmtpHost(e.target.value)}
                      placeholder="smtp.gmail.com"
                      className="w-full bg-paper-100 border border-paper-500 rounded-lg px-3 py-2 text-sm text-ink-700 placeholder-ink-400 focus:outline-none focus:border-primary-400"
                    />
                  </div>
                  <div>
                    <label className="block text-sm font-medium text-ink-700 mb-2">
                      SMTP端口
                    </label>
                    <input
                      type="number"
                      value={smtpPort}
                      onChange={(e) => setSmtpPort(Number(e.target.value))}
                      placeholder="465"
                      className="w-full bg-paper-100 border border-paper-500 rounded-lg px-3 py-2 text-sm text-ink-700 placeholder-ink-400 focus:outline-none focus:border-primary-400"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-sm font-medium text-ink-700 mb-2">
                      IMAP服务器
                    </label>
                    <input
                      type="text"
                      value={imapHost}
                      onChange={(e) => setImapHost(e.target.value)}
                      placeholder="imap.gmail.com"
                      className="w-full bg-paper-100 border border-paper-500 rounded-lg px-3 py-2 text-sm text-ink-700 placeholder-ink-400 focus:outline-none focus:border-primary-400"
                    />
                  </div>
                  <div>
                    <label className="block text-sm font-medium text-ink-700 mb-2">
                      IMAP端口
                    </label>
                    <input
                      type="number"
                      value={imapPort}
                      onChange={(e) => setImapPort(Number(e.target.value))}
                      placeholder="993"
                      className="w-full bg-paper-100 border border-paper-500 rounded-lg px-3 py-2 text-sm text-ink-700 placeholder-ink-400 focus:outline-none focus:border-primary-400"
                    />
                  </div>
                </div>

                <button
                  onClick={handleSetupEmail}
                  disabled={testing || !email.trim() || !emailPassword.trim()}
                  className="w-full px-3 py-2 bg-primary-600 hover:bg-primary-500 disabled:bg-paper-400 disabled:text-ink-400 text-white rounded-lg text-sm font-medium transition-colors"
                >
                  {testing ? '测试中...' : (provider === 'email' ? '保存更改' : '连接')}
                </button>

                <div className="p-3 bg-blue-50 border border-blue-200 rounded-lg">
                  <p className="text-xs text-blue-800">
                    <strong>常用邮箱配置:</strong>
                    <br />
                    <strong>Gmail:</strong> smtp.gmail.com:465, imap.gmail.com:993
                    <br />
                    <strong>QQ邮箱:</strong> smtp.qq.com:465, imap.qq.com:993
                    <br />
                    <strong>163邮箱:</strong> smtp.163.com:465, imap.163.com:993
                  </p>
                </div>
              </div>
            </div>
          )}
        </div>
      </div>

      {/* GitHub Gist 选项 */}
      <div className="border border-paper-400 rounded-lg overflow-hidden">
        <div className="p-4 bg-paper-100">
          <div className="flex items-start justify-between">
            <div className="flex items-start gap-3">
              <div className="w-10 h-10 rounded-lg bg-ink-800 flex items-center justify-center text-white">
                <svg className="w-6 h-6" fill="currentColor" viewBox="0 0 24 24">
                  <path d="M12 0c-6.626 0-12 5.373-12 12 0 5.302 3.438 9.8 8.207 11.387.599.111.793-.261.793-.577v-2.234c-3.338.726-4.033-1.416-4.033-1.416-.546-1.387-1.333-1.756-1.333-1.756-1.089-.745.083-.729.083-.729 1.205.084 1.839 1.237 1.839 1.237 1.07 1.834 2.807 1.304 3.492.997.107-.775.418-1.305.762-1.604-2.665-.305-5.467-1.334-5.467-5.931 0-1.311.469-2.381 1.236-3.221-.124-.303-.535-1.524.117-3.176 0 0 1.008-.322 3.301 1.23.957-.266 1.983-.399 3.003-.404 1.02.005 2.047.138 3.006.404 2.291-1.552 3.297-1.23 3.297-1.23.653 1.653.242 2.874.118 3.176.77.84 1.235 1.911 1.235 3.221 0 4.609-2.807 5.624-5.479 5.921.43.372.823 1.102.823 2.222v3.293c0 .319.192.694.801.576 4.765-1.589 8.199-6.086 8.199-11.386 0-6.627-5.373-12-12-12z" />
                </svg>
              </div>
              <div>
                <h4 className="text-sm font-medium text-ink-800">GitHub Gist</h4>
                <p className="text-xs text-ink-500 mt-1">
                  使用 GitHub 账号安全存储配置
                </p>
                <div className="flex gap-2 mt-2 text-xs text-ink-500">
                  <span>✓ 免费私有存储</span>
                  <span>✓ 自动版本历史</span>
                  <span>✓ 可靠稳定</span>
                </div>
              </div>
            </div>
            <button
              onClick={() => setShowGithubSetup(!showGithubSetup)}
              className="px-3 py-1.5 bg-primary-600 hover:bg-primary-500 text-white rounded-lg text-sm font-medium transition-colors"
            >
              {provider === 'github' ? '修改配置' : '配置'}
            </button>
          </div>

          {/* Token 配置表单 */}
          {showGithubSetup && (
            <div className="mt-4 pt-4 border-t border-paper-400">
              <div className="space-y-3">
                <div>
                  <label className="block text-sm font-medium text-ink-700 mb-2">
                    GitHub Personal Access Token
                  </label>
                  <input
                    type="password"
                    value={githubToken}
                    onChange={(e) => setGithubToken(e.target.value)}
                    placeholder="ghp_xxxxxxxxxxxxxxxxxxxx"
                    className="w-full bg-paper-100 border border-paper-500 rounded-lg px-3 py-2 text-sm text-ink-700 placeholder-ink-400 focus:outline-none focus:border-primary-400"
                  />
                  <p className="text-xs text-ink-500 mt-1">
                    Token 仅存储在本地,不会上传到任何服务器
                  </p>
                </div>

                <div className="flex items-center gap-2">
                  <button
                    onClick={openGithubTokenPage}
                    className="flex-1 px-3 py-2 bg-paper-300 hover:bg-paper-400 text-ink-700 rounded-lg text-sm font-medium transition-colors"
                  >
                    创建 Token
                  </button>
                  <button
                    onClick={handleSetupGithub}
                    disabled={testing || !githubToken.trim()}
                    className="flex-1 px-3 py-2 bg-primary-600 hover:bg-primary-500 disabled:bg-paper-400 disabled:text-ink-400 text-white rounded-lg text-sm font-medium transition-colors"
                  >
                    {testing ? '测试中...' : (provider === 'github' ? '保存更改' : '连接')}
                  </button>
                </div>

                <div className="p-3 bg-blue-50 border border-blue-200 rounded-lg">
                  <p className="text-xs text-blue-800">
                    <strong>创建步骤:</strong>
                    <br />
                    1. 点击"创建 Token"打开 GitHub 设置页面
                    <br />
                    2. 勾选 <code className="bg-blue-100 px-1 rounded">gist</code> 权限
                    <br />
                    3. 生成 token 并复制粘贴到上方输入框
                  </p>
                </div>
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Gitee Gist 选项 */}
      <div className="border border-paper-400 rounded-lg overflow-hidden">
        <div className="p-4 bg-paper-100">
          <div className="flex items-start justify-between">
            <div className="flex items-start gap-3">
              <div className="w-10 h-10 rounded-lg bg-red-600 flex items-center justify-center text-white">
                <svg className="w-6 h-6" viewBox="0 0 24 24" fill="currentColor">
                  <path d="M11.984 0A12 12 0 0 0 0 12a12 12 0 0 0 12 12 12 12 0 0 0 12-12A12 12 0 0 0 12 0a12 12 0 0 0-.016 0zm6.09 5.333c.328 0 .593.266.592.593v1.482a.594.594 0 0 1-.593.592H9.777c-.982 0-1.778.796-1.778 1.778v5.63c0 .327.266.592.593.592h5.63c.982 0 1.778-.796 1.778-1.778v-.296a.593.593 0 0 0-.592-.593h-4.63a.593.593 0 0 1-.592-.592v-1.482a.593.593 0 0 1 .593-.592h6.815c.327 0 .593.265.593.592v3.408a4 4 0 0 1-4 4H6.778a.593.593 0 0 1-.593-.593V9.778a4 4 0 0 1 4-4h7.889z"/>
                </svg>
              </div>
              <div>
                <h4 className="text-sm font-medium text-ink-800">Gitee Gist</h4>
                <p className="text-xs text-ink-500 mt-1">
                  使用 Gitee 账号存储配置(国内访问快)
                </p>
                <div className="flex gap-2 mt-2 text-xs text-ink-500">
                  <span>✓ 国内高速访问</span>
                  <span>✓ 自动版本历史</span>
                  <span>✓ 免费稳定</span>
                </div>
              </div>
            </div>
            <button
              onClick={() => setShowGiteeSetup(!showGiteeSetup)}
              className="px-3 py-1.5 bg-primary-600 hover:bg-primary-500 text-white rounded-lg text-sm font-medium transition-colors"
            >
              {provider === 'gitee' ? '修改配置' : '配置'}
            </button>
          </div>

          {/* Token 配置表单 */}
          {showGiteeSetup && (
            <div className="mt-4 pt-4 border-t border-paper-400">
              <div className="space-y-3">
                <div>
                  <label className="block text-sm font-medium text-ink-700 mb-2">
                    Gitee Personal Access Token
                  </label>
                  <input
                    type="password"
                    value={giteeToken}
                    onChange={(e) => setGiteeToken(e.target.value)}
                    placeholder="输入您的 Gitee Token"
                    className="w-full bg-paper-100 border border-paper-500 rounded-lg px-3 py-2 text-sm text-ink-700 placeholder-ink-400 focus:outline-none focus:border-primary-400"
                  />
                  <p className="text-xs text-ink-500 mt-1">
                    Token 仅存储在本地,不会上传到任何服务器
                  </p>
                </div>

                <div className="flex items-center gap-2">
                  <button
                    onClick={openGiteeTokenPage}
                    className="flex-1 px-3 py-2 bg-paper-300 hover:bg-paper-400 text-ink-700 rounded-lg text-sm font-medium transition-colors"
                  >
                    创建 Token
                  </button>
                  <button
                    onClick={handleSetupGitee}
                    disabled={testing || !giteeToken.trim()}
                    className="flex-1 px-3 py-2 bg-primary-600 hover:bg-primary-500 disabled:bg-paper-400 disabled:text-ink-400 text-white rounded-lg text-sm font-medium transition-colors"
                  >
                    {testing ? '测试中...' : (provider === 'gitee' ? '保存更改' : '连接')}
                  </button>
                </div>

                <div className="p-3 bg-blue-50 border border-blue-200 rounded-lg">
                  <p className="text-xs text-blue-800">
                    <strong>创建步骤:</strong>
                    <br />
                    1. 点击"创建 Token"打开 Gitee 设置页面
                    <br />
                    2. 勾选 <code className="bg-blue-100 px-1 rounded">gists</code> 权限
                    <br />
                    3. 生成 token 并复制粘贴到上方输入框
                  </p>
                </div>
              </div>
            </div>
          )}
        </div>
      </div>

      {/* 同步选项 */}
      {(provider === 'github' || provider === 'gitee' || provider === 'email') && syncStatus?.connected && (
        <div className="space-y-4">
          <div className="border-t border-paper-400 pt-4">
            <h4 className="text-sm font-medium text-ink-800 mb-3">同步选项</h4>

            <div className="space-y-3">
              <label className="flex items-center gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={autoSync}
                  onChange={(e) => setAutoSync(e.target.checked)}
                  className="w-4 h-4 rounded border-paper-500 text-primary-600"
                />
                <span className="text-sm text-ink-700">自动同步(配置变更时)</span>
              </label>

              <label className="flex items-center gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={includeCredentials}
                  onChange={(e) => setIncludeCredentials(e.target.checked)}
                  className="w-4 h-4 rounded border-paper-500 text-primary-600"
                />
                <span className="text-sm text-ink-700">包含 API 密钥(加密存储)</span>
              </label>
            </div>
          </div>

          <div className="flex gap-2">
            <button
              onClick={handleSyncNow}
              disabled={syncing}
              className="flex-1 px-4 py-2 bg-primary-600 hover:bg-primary-500 disabled:bg-paper-400 disabled:text-ink-400 text-white rounded-lg text-sm font-medium transition-colors"
            >
              {syncing ? '同步中...' : '立即同步'}
            </button>
            <button
              onClick={() => {
                /* TODO: 打开版本历史 */
              }}
              className="px-4 py-2 bg-paper-300 hover:bg-paper-400 text-ink-700 rounded-lg text-sm font-medium transition-colors"
            >
              版本历史
            </button>
          </div>
        </div>
      )}

      {/* 其他同步方式(未来扩展) */}
      <div className="space-y-3 opacity-50">
        <div className="p-4 border border-paper-400 rounded-lg bg-paper-50">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-lg bg-paper-300 flex items-center justify-center">
                <span className="text-lg">📦</span>
              </div>
              <div>
                <h4 className="text-sm font-medium text-ink-600">坚果云 WebDAV</h4>
                <p className="text-xs text-ink-400 mt-1">即将推出</p>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  )
}
