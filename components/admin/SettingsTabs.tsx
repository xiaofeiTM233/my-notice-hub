// components/admin/SettingsTabs.tsx
'use client'
import {
  App,
  Button,
  Form,
  Input,
  InputNumber,
  Radio,
  Select,
  Skeleton,
  Switch,
  Tabs,
} from 'antd'
import { signOut } from 'next-auth/react'
import { useState } from 'react'
import { ErrorState } from '@/components/common/ErrorState'
import { PageHeader } from '@/components/common/PageHeader'
import { AccessSettings } from '@/components/admin/AccessSettings'
import { AutoImportSettings } from '@/components/admin/AutoImportSettings'
import { useSiteConfig } from '@/components/providers/SiteConfigProvider'
import { useApiQuery } from '@/hooks/useApiQuery'
import { apiFetch } from '@/lib/client/api'
import {
  MEDIA_TYPES,
  MEDIA_TYPE_LABEL,
  STORAGE_FIELD_LABEL,
  STORAGE_TYPE_FIELDS,
  type MediaType,
} from '@/lib/shared/constants'
import type { SettingDto, StorageTestResultDto } from '@/lib/shared/types'

interface PasswordValues {
  currentPassword: string
  newPassword: string
  confirmPassword: string
}

function isSecretField(key: string): boolean {
  return /Token|Pass|SecretKey/i.test(key)
}

export function SettingsTabs() {
  const { data, loading, error, refresh } = useApiQuery<SettingDto>('/api/admin/settings')

  if (loading && !data) {
    return (
      <div className="admin-page">
        <Skeleton active paragraph={{ rows: 8 }} />
      </div>
    )
  }

  if (error && !data) {
    return (
      <div className="admin-page">
        <ErrorState message={error.message} onRetry={refresh} />
      </div>
    )
  }

  if (!data) return null

  return <SettingsContent data={data} refresh={refresh} />
}

function SettingsContent({ data, refresh }: { data: SettingDto; refresh: () => void }) {
  const { message } = App.useApp()
  const { refresh: refreshSiteConfig } = useSiteConfig()
  const [usernameForm] = Form.useForm<{ username: string }>()
  const [passwordForm] = Form.useForm<PasswordValues>()

  const [type, setType] = useState<MediaType>(data.media.type)
  const [maxMB, setMaxMB] = useState(
    Math.round((data.media.maxUploadSize / 1024 / 1024) * 10) / 10,
  )
  const [formats, setFormats] = useState<string[]>(data.media.allowedFormats)
  const [credentials, setCredentials] = useState<Record<string, string>>({})
  const [cleared, setCleared] = useState<string[]>([])
  const [savingStorage, setSavingStorage] = useState(false)
  const [testing, setTesting] = useState(false)
  const [proxyEnabled, setProxyEnabled] = useState(data.media.proxy.enabled)
  const [proxyBaseUrl, setProxyBaseUrl] = useState(data.media.proxy.baseUrl)
  const [proxyPathPrefix, setProxyPathPrefix] = useState(data.media.proxy.pathPrefix)
  const [savingProxy, setSavingProxy] = useState(false)

  const saveUsername = async (values: { username: string }) => {
    try {
      await apiFetch('/api/admin/settings', {
        method: 'PATCH',
        body: { admin: { username: values.username.trim() } },
      })
      message.success('用户名已更新')
      refresh()
    } catch (saveError) {
      message.error(saveError instanceof Error ? saveError.message : '保存失败')
    }
  }

  const savePassword = async (values: PasswordValues) => {
    if (values.newPassword !== values.confirmPassword) {
      message.error('两次输入的新密码不一致')
      return
    }
    try {
      await apiFetch('/api/admin/settings/password', {
        method: 'POST',
        body: { currentPassword: values.currentPassword, newPassword: values.newPassword },
      })
      message.success('密码已更新，请重新登录')
      await signOut({ callbackUrl: '/admin/login' })
    } catch (saveError) {
      message.error(saveError instanceof Error ? saveError.message : '修改失败')
    }
  }

  const saveStorage = async () => {
    setSavingStorage(true)
    try {
      const payload: Record<string, string | null> = {}
      for (const key of STORAGE_TYPE_FIELDS[type]) {
        const value = credentials[key]
        if (value !== undefined && value !== '') payload[key] = value
        else if (cleared.includes(key)) payload[key] = null
      }

      await apiFetch('/api/admin/settings', {
        method: 'PATCH',
        body: {
          media: {
            type,
            maxUploadSize: Math.round(maxMB * 1024 * 1024),
            allowedFormats: formats,
            credentials: payload,
          },
        },
      })
      message.success('存储配置已保存')
      setCredentials({})
      setCleared([])
      refresh()
    } catch (saveError) {
      message.error(saveError instanceof Error ? saveError.message : '保存失败')
    } finally {
      setSavingStorage(false)
    }
  }

  const saveProxy = async () => {
    if (proxyEnabled && !proxyBaseUrl.trim()) {
      message.error('请先填写反代地址')
      return
    }

    setSavingProxy(true)
    try {
      await apiFetch('/api/admin/settings', {
        method: 'PATCH',
        body: {
          media: {
            proxy: {
              enabled: proxyEnabled,
              baseUrl: proxyBaseUrl.trim(),
              pathPrefix: proxyPathPrefix.trim(),
            },
          },
        },
      })
      message.success('反代配置已保存')
      refresh()
      refreshSiteConfig()
    } catch (saveError) {
      message.error(saveError instanceof Error ? saveError.message : '保存失败')
    } finally {
      setSavingProxy(false)
    }
  }

  const testStorage = async () => {
    setTesting(true)
    try {
      const result = await apiFetch<StorageTestResultDto>(
        '/api/admin/settings/storage/test',
        { method: 'POST', body: { type } },
      )
      message.success(`连接正常，写入并读回耗时 ${result.tookMs} ms`)
    } catch (testError) {
      message.error(testError instanceof Error ? testError.message : '连接失败')
    } finally {
      setTesting(false)
    }
  }

  const accountTab = (
    <div className="settings-grid">
      <div className="admin-panel">
        <div className="panel-title">管理员用户名</div>
        <Form<{ username: string }>
          form={usernameForm}
          layout="vertical"
          initialValues={{ username: data.admin.username }}
          onFinish={saveUsername}
        >
          <Form.Item
            name="username"
            label="用户名"
            rules={[{ required: true, message: '请输入用户名' }]}
          >
            <Input maxLength={40} />
          </Form.Item>
          {/* 提交按钮在表单外，隐藏一个原生提交按钮保住回车提交 */}
          <Button htmlType="submit" style={{ display: 'none' }} />
        </Form>
        <div className="panel-actions">
          <Button type="primary" onClick={() => usernameForm.submit()}>
            保存用户名
          </Button>
        </div>
      </div>

      <div className="admin-panel">
        <div className="panel-title">修改密码</div>
        <p className="settings-hint">修改后当前会话立即失效。</p>
        <Form<PasswordValues> form={passwordForm} layout="vertical" onFinish={savePassword}>
          <Form.Item
            name="currentPassword"
            label="当前密码"
            rules={[{ required: true, message: '请输入当前密码' }]}
          >
            <Input.Password />
          </Form.Item>
          <Form.Item
            name="newPassword"
            label="新密码"
            rules={[{ required: true, message: '请输入新密码' }]}
          >
            <Input.Password />
          </Form.Item>
          <Form.Item
            name="confirmPassword"
            label="确认新密码"
            rules={[{ required: true, message: '请再次输入新密码' }]}
          >
            <Input.Password />
          </Form.Item>
          {/* 提交按钮在表单外，隐藏一个原生提交按钮保住回车提交 */}
          <Button htmlType="submit" style={{ display: 'none' }} />
        </Form>
        <div className="panel-actions">
          <Button type="primary" onClick={() => passwordForm.submit()}>
            更新密码
          </Button>
        </div>
      </div>
    </div>
  )

  const storageTab = (
    <div className="settings-grid">
      <div className="admin-panel">
        <div className="panel-title">存储与上传</div>

        <div className="settings-section">
          <div className="settings-section-title">存储类型</div>
          <Radio.Group
            value={type}
            onChange={(event) => {
              setType(event.target.value as MediaType)
              setCredentials({})
              setCleared([])
            }}
          >
            <div className="check-list">
              {MEDIA_TYPES.map((item) => (
                <Radio key={item} value={item}>
                  {MEDIA_TYPE_LABEL[item]}
                </Radio>
              ))}
            </div>
          </Radio.Group>
        </div>

        <div className="settings-section">
          <div className="settings-section-title">上传限制</div>
          <InputNumber
            min={0.1}
            max={4}
            step={0.1}
            value={maxMB}
            onChange={(value) => setMaxMB(typeof value === 'number' ? value : 4)}
            suffix="MB"
            style={{ width: 140 }}
          />
          <p className="settings-hint">平台请求体上限约 4 MB，Base64 类型另有 512 KB 限制。</p>
        </div>

        <div className="settings-section">
          <div className="settings-section-title">允许的格式</div>
          <Select
            mode="tags"
            style={{ width: '100%' }}
            value={formats}
            onChange={setFormats}
            placeholder="例如 png、jpg、pdf"
          />
        </div>

        <div className="panel-actions">
          <Button type="primary" loading={savingStorage} onClick={saveStorage}>
            保存存储配置
          </Button>
          <Button loading={testing} onClick={testStorage}>
            测试连接
          </Button>
        </div>
      </div>

      <div className="admin-panel">
        <div className="panel-title">{MEDIA_TYPE_LABEL[type]} 凭证</div>
        {STORAGE_TYPE_FIELDS[type].length === 0 ? (
          <p className="settings-hint">该类型无需额外凭证。</p>
        ) : (
          STORAGE_TYPE_FIELDS[type].map((key) => {
            const state = data.media.credentials[key]
            const placeholder = state?.set ? `已保存 ${state.hint}` : '未配置'
            return (
              <Form.Item key={key} label={STORAGE_FIELD_LABEL[key]}>
                <div className="row">
                  {isSecretField(key) ? (
                    <Input.Password
                      style={{ flex: 1 }}
                      value={credentials[key] ?? ''}
                      placeholder={placeholder}
                      onChange={(event) =>
                        setCredentials((prev) => ({ ...prev, [key]: event.target.value }))
                      }
                    />
                  ) : (
                    <Input
                      style={{ flex: 1 }}
                      value={credentials[key] ?? ''}
                      placeholder={placeholder}
                      onChange={(event) =>
                        setCredentials((prev) => ({ ...prev, [key]: event.target.value }))
                      }
                    />
                  )}
                  {state?.set ? (
                    <Button
                      size="small"
                      type="text"
                      danger
                      onClick={() => {
                        setCredentials((prev) => ({ ...prev, [key]: '' }))
                        setCleared((prev) => Array.from(new Set([...prev, key])))
                      }}
                    >
                      清除
                    </Button>
                  ) : null}
                </div>
              </Form.Item>
            )
          })
        )}
        <p className="settings-hint">密钥保存后只回显掩码，留空表示不修改。</p>
      </div>

      <div className="admin-panel" style={{ gridColumn: '1 / -1' }}>
        <div className="panel-title">外部图片反代</div>

        <div className="row">
          <Switch checked={proxyEnabled} onChange={setProxyEnabled} />
          <span className="switch-status">{proxyEnabled ? '已启用' : '未启用'}</span>
          <span className="settings-hint">仅对「外部链接（URL）」媒体生效</span>
        </div>

        <div className="settings-section-row">
          <Form.Item label="反代地址">
            <Input
              value={proxyBaseUrl}
              placeholder="https://cacher.example.workers.dev"
              onChange={(event) => setProxyBaseUrl(event.target.value)}
            />
          </Form.Item>
          <Form.Item label="路径前缀">
            <Input
              value={proxyPathPrefix}
              placeholder="/cache/"
              onChange={(event) => setProxyPathPrefix(event.target.value)}
            />
          </Form.Item>
        </div>

        <p className="settings-hint">
          开启后图片改走 Cloudflare 反代并关闭 Vercel 图片优化，两者不会同时生效；无防盗链校验的外链图片会
          302 到 Worker，缓存时长由 CACHE_TTL 控制。
        </p>

        <div className="panel-actions">
          <Button type="primary" loading={savingProxy} onClick={saveProxy}>
            保存反代配置
          </Button>
        </div>
      </div>
    </div>
  )

  return (
    <div className="admin-page">
      <PageHeader title="设置" description="账号、媒体存储与自动导入配置，均只对本站生效。" />
      <Tabs
        className="settings-tabs"
        items={[
          { key: 'account', label: '账号', children: accountTab },
          { key: 'storage', label: '媒体存储', children: storageTab },
          {
            key: 'auto-import',
            label: '自动导入',
            children: <AutoImportSettings autoImport={data.autoImport} onSaved={refresh} />,
          },
          {
            key: 'access',
            label: '访问控制',
            children: (
              <AccessSettings
                defaultVisibility={data.access.defaultChannelVisibility}
                onSaved={refresh}
              />
            ),
          },
        ]}
      />
    </div>
  )
}
