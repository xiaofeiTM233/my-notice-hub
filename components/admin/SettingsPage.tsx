// components/admin/SettingsPage.tsx
'use client'
import {
  CloudOutlined,
  PlayCircleOutlined,
  QuestionCircleOutlined,
  SlidersOutlined,
  UserOutlined,
} from '@ant-design/icons'
import { App, Button, Form, Input, Modal, Segmented, Select, Skeleton, Switch, Tooltip } from 'antd'
import { signOut } from 'next-auth/react'
import { useState } from 'react'
import { ErrorState } from '@/components/common/ErrorState'
import { PageHeader } from '@/components/common/PageHeader'
import { useSiteConfig } from '@/components/providers/SiteConfigProvider'
import { useApiQuery } from '@/hooks/useApiQuery'
import { apiFetch } from '@/lib/client/api'
import {
  CHANNEL_VISIBILITY_LABEL,
  MEDIA_TYPES,
  MEDIA_TYPE_LABEL,
  STORAGE_TYPE_FIELDS,
  type ChannelVisibility,
} from '@/lib/shared/constants'
import { formatDate } from '@/lib/shared/format'
import type {
  AccessOverviewDto,
  ImportAdapterInfo,
  SettingDto,
} from '@/lib/shared/types'
import { ApiKeysModal } from '@/components/admin/settings/ApiKeysModal'
import { ImportModal } from '@/components/admin/settings/ImportModal'
import { ImportSourcesModal } from '@/components/admin/settings/ImportSourcesModal'
import { StorageConfigModal } from '@/components/admin/settings/StorageConfigModal'

interface PasswordValues {
  currentPassword: string
  newPassword: string
  confirmPassword: string
}

type ChannelDraftValue = 'default' | ChannelVisibility

export function SettingsPage() {
  const { data, loading, error, refresh } = useApiQuery<SettingDto>('/api/admin/settings')
  const accessQuery = useApiQuery<AccessOverviewDto>('/api/admin/access')
  const adaptersQuery = useApiQuery<ImportAdapterInfo[]>('/api/admin/import/adapters')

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

  if (accessQuery.error && !accessQuery.data) {
    return (
      <div className="admin-page">
        <ErrorState message={accessQuery.error.message} onRetry={accessQuery.refresh} />
      </div>
    )
  }

  if (adaptersQuery.error && !adaptersQuery.data) {
    return (
      <div className="admin-page">
        <ErrorState message={adaptersQuery.error.message} onRetry={adaptersQuery.refresh} />
      </div>
    )
  }

  if (!accessQuery.data || !adaptersQuery.data) {
    return (
      <div className="admin-page">
        <Skeleton active paragraph={{ rows: 8 }} />
      </div>
    )
  }

  return (
    <SettingsContent
      data={data}
      access={accessQuery.data}
      adapters={adaptersQuery.data}
      refresh={refresh}
      refreshAccess={accessQuery.refresh}
    />
  )
}

function SettingsContent({
  data,
  access,
  adapters,
  refresh,
  refreshAccess,
}: {
  data: SettingDto
  access: AccessOverviewDto
  adapters: ImportAdapterInfo[]
  refresh: () => void
  refreshAccess: () => void
}) {
  const { message } = App.useApp()
  const { refresh: refreshSiteConfig } = useSiteConfig()
  const [passwordForm] = Form.useForm<PasswordValues>()
  const [proxyForm] = Form.useForm<{ baseUrl: string; pathPrefix: string }>()

  const [username, setUsername] = useState(data.admin.username)
  const [passwordOpen, setPasswordOpen] = useState(false)
  const [savingPassword, setSavingPassword] = useState(false)
  const [channelsOpen, setChannelsOpen] = useState(false)
  const [channelDraft, setChannelDraft] = useState<Record<string, ChannelDraftValue>>({})
  const [savingChannels, setSavingChannels] = useState(false)
  const [keysOpen, setKeysOpen] = useState(false)
  const [storageOpen, setStorageOpen] = useState(false)
  const [proxyOpen, setProxyOpen] = useState(false)
  const [savingProxy, setSavingProxy] = useState(false)
  const [sourcesOpen, setSourcesOpen] = useState(false)
  const [importOpen, setImportOpen] = useState(false)

  const saveUsername = async () => {
    const value = username.trim()
    if (!value) {
      message.error('请输入管理员账号')
      setUsername(data.admin.username)
      return
    }
    if (value === data.admin.username) return
    try {
      await apiFetch('/api/admin/settings', {
        method: 'PATCH',
        body: { admin: { username: value } },
      })
      message.success('管理员账号已更新')
      refresh()
    } catch (saveError) {
      message.error(saveError instanceof Error ? saveError.message : '保存失败')
      setUsername(data.admin.username)
    }
  }

  const savePassword = async (values: PasswordValues) => {
    if (values.newPassword !== values.confirmPassword) {
      message.error('两次输入的新密码不一致')
      return
    }
    setSavingPassword(true)
    try {
      await apiFetch('/api/admin/settings/password', {
        method: 'POST',
        body: { currentPassword: values.currentPassword, newPassword: values.newPassword },
      })
      message.success('登录密码已更新')
      await signOut({ callbackUrl: '/admin/login' })
    } catch (saveError) {
      message.error(saveError instanceof Error ? saveError.message : '修改失败')
    } finally {
      setSavingPassword(false)
    }
  }

  const updateDefaultVisibility = async (value: ChannelVisibility) => {
    if (value === data.access.defaultChannelVisibility) return
    try {
      await apiFetch('/api/admin/settings', {
        method: 'PATCH',
        body: { access: { defaultChannelVisibility: value } },
      })
      message.success('默认可见范围已保存')
      refresh()
      refreshAccess()
    } catch (saveError) {
      message.error(saveError instanceof Error ? saveError.message : '保存失败')
    }
  }

  const openChannelsModal = () => {
    const next: Record<string, ChannelDraftValue> = {}
    for (const item of access.channels) {
      next[item.channel] = item.inherited ? 'default' : item.visibility
    }
    setChannelDraft(next)
    setChannelsOpen(true)
  }

  const saveChannels = async () => {
    const changed = access.channels.filter((item) => {
      const original: ChannelDraftValue = item.inherited ? 'default' : item.visibility
      return (channelDraft[item.channel] ?? 'default') !== original
    })
    if (changed.length === 0) {
      setChannelsOpen(false)
      return
    }
    setSavingChannels(true)
    try {
      for (const item of changed) {
        const value = channelDraft[item.channel] ?? 'default'
        await apiFetch('/api/admin/access/channels', {
          method: 'PATCH',
          body: { channel: item.channel, visibility: value === 'default' ? null : value },
        })
      }
      message.success('频道可见范围已保存')
      refresh()
      refreshAccess()
      setChannelsOpen(false)
    } catch (saveError) {
      message.error(saveError instanceof Error ? saveError.message : '保存失败')
    } finally {
      setSavingChannels(false)
    }
  }

  const toggleProxy = async (checked: boolean) => {
    if (checked && !data.media.proxy.baseUrl) {
      message.error('启用反代前请填写服务根地址')
      return
    }
    try {
      await apiFetch('/api/admin/settings', {
        method: 'PATCH',
        body: { media: { proxy: { enabled: checked } } },
      })
      message.success(checked ? '已启用外部图片反代' : '已关闭外部图片反代')
      refresh()
      refreshSiteConfig()
    } catch (saveError) {
      message.error(saveError instanceof Error ? saveError.message : '保存失败')
    }
  }

  const openProxyModal = () => {
    setProxyOpen(true)
  }

  const saveProxy = async (values: { baseUrl: string; pathPrefix: string }) => {
    setSavingProxy(true)
    try {
      await apiFetch('/api/admin/settings', {
        method: 'PATCH',
        body: {
          media: {
            proxy: {
              enabled: data.media.proxy.enabled,
              baseUrl: values.baseUrl.trim(),
              pathPrefix: values.pathPrefix.trim(),
            },
          },
        },
      })
      message.success('反代配置已保存')
      refresh()
      refreshSiteConfig()
      setProxyOpen(false)
    } catch (saveError) {
      message.error(saveError instanceof Error ? saveError.message : '保存失败')
    } finally {
      setSavingProxy(false)
    }
  }

  const toggleAutoImport = async (checked: boolean) => {
    try {
      await apiFetch('/api/admin/settings', {
        method: 'PATCH',
        body: { autoImport: { enabled: checked } },
      })
      message.success(checked ? '已启用自动导入' : '已关闭自动导入')
      refresh()
    } catch (saveError) {
      message.error(saveError instanceof Error ? saveError.message : '保存失败')
    }
  }

  const maxMB = Math.round((data.media.maxUploadSize / 1024 / 1024) * 10) / 10
  const credentialChannels = MEDIA_TYPES.filter((type) => STORAGE_TYPE_FIELDS[type].length > 0)
  const completeCredentialChannels = credentialChannels.filter((type) =>
    STORAGE_TYPE_FIELDS[type].every((key) => data.media.credentials[key]?.set),
  ).length
  const overriddenChannels = access.channels.filter((item) => !item.inherited).length
  const enabledKeys = access.apiKeys.filter((item) => item.enabled).length
  const enabledSources = data.autoImport.sources.filter((item) => item.enabled)
  const totalSourceLimit = enabledSources.reduce((sum, item) => sum + item.limit, 0)
  const lastRun = data.autoImport.lastRun
  const proxySummary = data.media.proxy.baseUrl
    ? `${data.media.proxy.baseUrl.replace(/^https?:\/\//, '')} · ${data.media.proxy.pathPrefix}`
    : '未配置'
  const lastRunDesc = lastRun
    ? `${formatDate(lastRun.at, true)} · ${lastRun.trigger === 'cron' ? '定时任务' : '手动导入'}`
    : '暂无执行记录'
  const lastRunSummary = lastRun
    ? `新增 ${lastRun.inserted}${lastRun.updated > 0 ? ` · 更新 ${lastRun.updated}` : ''} · 跳过 ${lastRun.skipped} · 失败 ${lastRun.failed}`
    : '—'

  return (
    <div className="admin-page">
      <PageHeader title="设置" />

      <div className="settings-bento">
        <section className="settings-card">
          <header className="settings-card-head">
            <h2 className="settings-card-title">
              <UserOutlined />
              <span>账号与访问</span>
            </h2>
          </header>
          <div className="settings-card-body">
            <div className="setting-row">
              <div className="setting-main">
                <div className="setting-label">管理员账号</div>
                <div className="setting-desc">登录管理后台的用户名，最长 40 个字符</div>
              </div>
              <div className="setting-control">
                <Input
                  value={username}
                  maxLength={40}
                  aria-label="管理员账号"
                  style={{ width: 160 }}
                  onChange={(event) => setUsername(event.target.value)}
                  onBlur={saveUsername}
                  onPressEnter={(event) => event.currentTarget.blur()}
                />
              </div>
            </div>
            <div className="setting-row">
              <div className="setting-main">
                <div className="setting-label">登录密码</div>
                <div className="setting-desc">
                  {data.admin.passwordUpdatedAt
                    ? `上次修改于 ${formatDate(data.admin.passwordUpdatedAt, true)}，修改后需重新登录`
                    : '尚未修改过密码，修改后需重新登录'}
                </div>
              </div>
              <div className="setting-control">
                <Button onClick={() => setPasswordOpen(true)}>修改</Button>
              </div>
            </div>
            <div className="setting-row">
              <div className="setting-main">
                <div className="setting-label">默认可见范围</div>
                <div className="setting-desc">未单独指定可见范围的频道沿用此设置</div>
              </div>
              <div className="setting-control">
                <Segmented
                  value={data.access.defaultChannelVisibility}
                  onChange={(value) => updateDefaultVisibility(value as ChannelVisibility)}
                  options={[
                    { label: '公开', value: 'public' },
                    { label: '受限', value: 'restricted' },
                  ]}
                />
              </div>
            </div>
            <div className="setting-row">
              <div className="setting-main">
                <div className="setting-label">
                  <span>频道可见范围</span>
                  <Tooltip title="单独指定的可见范围优先于默认设置；设为「跟随默认」的频道随默认设置同步变更。">
                    <QuestionCircleOutlined className="setting-tip-icon" />
                  </Tooltip>
                </div>
                <div className="setting-desc">为指定频道单独设置可见范围，其余频道跟随默认</div>
              </div>
              <div className="setting-control">
                <span className="setting-summary">
                  {access.channels.length} 个频道 · {overriddenChannels} 个单独指定
                </span>
                <Button onClick={openChannelsModal}>管理</Button>
              </div>
            </div>
            <div className="setting-row">
              <div className="setting-main">
                <div className="setting-label">API 密钥</div>
                <div className="setting-desc">外部系统调用接口的凭证，可限定权限与频道范围</div>
              </div>
              <div className="setting-control">
                <span className="setting-summary">
                  {access.apiKeys.length} 个密钥 · {enabledKeys} 个启用
                </span>
                <Button onClick={() => setKeysOpen(true)}>管理</Button>
              </div>
            </div>
          </div>
        </section>

        <section className="settings-card">
          <header className="settings-card-head">
            <h2 className="settings-card-title">
              <CloudOutlined />
              <span>媒体与存储</span>
            </h2>
          </header>
          <div className="settings-card-body">
            <div className="setting-row">
              <div className="setting-main">
                <div className="setting-label">存储配置</div>
                <div className="setting-desc">默认上传渠道、上传限制与各渠道凭证</div>
              </div>
              <div className="setting-control">
                <span className="setting-summary">
                  {MEDIA_TYPE_LABEL[data.media.type]} · {maxMB} MB · {data.media.allowedFormats.length} 种格式
                </span>
                <Button onClick={() => setStorageOpen(true)}>配置</Button>
              </div>
            </div>
            <div className="setting-row">
              <div className="setting-main">
                <div className="setting-label">渠道凭证</div>
                <div className="setting-desc">各渠道凭证独立保存，可提前填写</div>
              </div>
              <div className="setting-control">
                <span className="setting-summary">
                  {completeCredentialChannels} / {credentialChannels.length} 个渠道已配齐
                </span>
              </div>
            </div>
            <div className="setting-row">
              <div className="setting-main">
                <div className="setting-label">外部图片反代</div>
                <div className="setting-desc">将外部链接媒体的图片地址替换为代理地址输出</div>
              </div>
              <div className="setting-control">
                <Switch
                  checked={data.media.proxy.enabled}
                  aria-label="外部图片反代"
                  onChange={toggleProxy}
                />
              </div>
            </div>
            <div className="setting-row">
              <div className="setting-main">
                <div className="setting-label">反代服务</div>
                <div className="setting-desc">代理服务根地址与图片链接路径前缀</div>
              </div>
              <div className="setting-control">
                <span className="setting-summary mono" title={proxySummary}>
                  {proxySummary}
                </span>
                <Button onClick={openProxyModal}>编辑</Button>
              </div>
            </div>
          </div>
        </section>

        <section className="settings-card">
          <header className="settings-card-head">
            <h2 className="settings-card-title">
              <SlidersOutlined />
              <span>导入配置</span>
            </h2>
          </header>
          <div className="settings-card-body">
            <div className="setting-row">
              <div className="setting-main">
                <div className="setting-label">启用自动导入</div>
                <div className="setting-desc">开启后按调度计划自动拉取已启用的来源</div>
              </div>
              <div className="setting-control">
                <Switch
                  checked={data.autoImport.enabled}
                  aria-label="启用自动导入"
                  onChange={toggleAutoImport}
                />
              </div>
            </div>
            <div className="setting-row">
              <div className="setting-main">
                <div className="setting-label">
                  <span>调度计划</span>
                  <Tooltip title="对应 vercel.json 中的 Cron 表达式 0 1 * * *（UTC 01:00），需在部署配置中调整。">
                    <QuestionCircleOutlined className="setting-tip-icon" />
                  </Tooltip>
                </div>
                <div className="setting-desc">定时任务的触发时间，在部署平台配置</div>
              </div>
              <div className="setting-control">
                <span className="setting-summary">每天 09:00</span>
              </div>
            </div>
            <div className="setting-row">
              <div className="setting-main">
                <div className="setting-label">导入来源</div>
                <div className="setting-desc">配置各来源的定时开关、单次上限与重复处理</div>
              </div>
              <div className="setting-control">
                <span className="setting-summary">
                  已启用 {enabledSources.length} / {data.autoImport.sources.length} 个
                </span>
                <Button onClick={() => setSourcesOpen(true)}>管理</Button>
              </div>
            </div>
          </div>
        </section>

        <section className="settings-card">
          <header className="settings-card-head">
            <h2 className="settings-card-title">
              <PlayCircleOutlined />
              <span>导入执行</span>
            </h2>
          </header>
          <div className="settings-card-body">
            <div className="setting-row">
              <div className="setting-main">
                <div className="setting-label">立即导入</div>
                <div className="setting-desc">在线拉取或上传 JSON，确认后直接写入</div>
              </div>
              <div className="setting-control">
                <Button type="primary" onClick={() => setImportOpen(true)}>
                  开始导入
                </Button>
              </div>
            </div>
            <div className="setting-row">
              <div className="setting-main">
                <div className="setting-label">定时执行范围</div>
                <div className="setting-desc">定时任务拉取的已启用来源及单次上限</div>
              </div>
              <div className="setting-control">
                <span className="setting-summary">
                  {enabledSources.length
                    ? `${enabledSources.length} 个来源 · 合计上限 ${totalSourceLimit} 条`
                    : '未选择来源'}
                </span>
              </div>
            </div>
            <div className="setting-row">
              <div className="setting-main">
                <div className="setting-label">最近执行</div>
                <div className="setting-desc">{lastRunDesc}</div>
              </div>
              <div className="setting-control">
                <span className="setting-summary">{lastRunSummary}</span>
              </div>
            </div>
          </div>
        </section>
      </div>

      {passwordOpen ? (
        <Modal
          title="修改登录密码"
          open
          onCancel={() => setPasswordOpen(false)}
          onOk={() => passwordForm.submit()}
          confirmLoading={savingPassword}
          okText="确定"
          cancelText="取消"
          destroyOnHidden
        >
          <Form form={passwordForm} layout="vertical" onFinish={savePassword} preserve={false}>
            <Form.Item
              name="currentPassword"
              label="当前密码"
              rules={[{ required: true, message: '请输入当前密码' }]}
            >
              <Input.Password placeholder="输入当前密码" />
            </Form.Item>
            <Form.Item
              name="newPassword"
              label="新密码"
              extra="修改成功后当前登录会话将注销，需使用新密码重新登录。"
              rules={[{ required: true, message: '请输入新密码' }]}
            >
              <Input.Password placeholder="输入新密码" />
            </Form.Item>
            <Form.Item
              name="confirmPassword"
              label="确认新密码"
              dependencies={['newPassword']}
              rules={[
                { required: true, message: '请再次输入新密码' },
                ({ getFieldValue }) => ({
                  validator(_, value) {
                    if (!value || getFieldValue('newPassword') === value) return Promise.resolve()
                    return Promise.reject(new Error('两次输入的新密码不一致'))
                  },
                }),
              ]}
            >
              <Input.Password placeholder="再次输入新密码" />
            </Form.Item>
          </Form>
        </Modal>
      ) : null}

      {channelsOpen ? (
        <Modal
          title="频道可见范围"
          open
          onCancel={() => setChannelsOpen(false)}
          onOk={saveChannels}
          confirmLoading={savingChannels}
          okText="确定"
          cancelText="取消"
          destroyOnHidden
        >
          <div className="settings-modal-stack">
            <p className="settings-hint">
              单独指定的可见范围优先于默认设置；选择「跟随默认」的频道随默认设置同步变更。
            </p>
            {access.channels.length === 0 ? (
              <p className="settings-hint">暂无频道</p>
            ) : (
              <div className="channel-modal-list">
                {access.channels.map((item) => (
                  <div className="channel-modal-row" key={item.channel}>
                    <div className="channel-info">
                      <span className="channel-name">{item.channel}</span>
                      <span className="channel-count">{item.count} 篇</span>
                    </div>
                    <Select
                      value={channelDraft[item.channel] ?? 'default'}
                      onChange={(value) =>
                        setChannelDraft((prev) => ({ ...prev, [item.channel]: value }))
                      }
                      style={{ width: 180 }}
                      options={[
                        {
                          value: 'default',
                          label: `跟随默认（${CHANNEL_VISIBILITY_LABEL[data.access.defaultChannelVisibility]}）`,
                        },
                        { value: 'public', label: '公开' },
                        { value: 'restricted', label: '受限' },
                      ]}
                    />
                  </div>
                ))}
              </div>
            )}
          </div>
        </Modal>
      ) : null}

      {proxyOpen ? (
        <Modal
          title="反代服务"
          open
          onCancel={() => setProxyOpen(false)}
          onOk={() => proxyForm.submit()}
          confirmLoading={savingProxy}
          okText="确定"
          cancelText="取消"
          destroyOnHidden
        >
          <Form
            form={proxyForm}
            layout="vertical"
            onFinish={saveProxy}
            preserve={false}
            initialValues={{
              baseUrl: data.media.proxy.baseUrl,
              pathPrefix: data.media.proxy.pathPrefix,
            }}
          >
            <Form.Item
              name="baseUrl"
              label="服务根地址"
              extra="反代服务的完整根地址，需支持接收原图地址并返回缓存图片。"
            >
              <Input placeholder="https://cacher.example.workers.dev" />
            </Form.Item>
            <Form.Item
              name="pathPrefix"
              label="路径前缀"
              extra="外部图片替换为站内代理链接时使用的路径前缀，留空默认为 /cache/。"
            >
              <Input placeholder="/cache/" />
            </Form.Item>
          </Form>
        </Modal>
      ) : null}

      {storageOpen ? (
        <StorageConfigModal
          open
          media={data.media}
          onClose={() => setStorageOpen(false)}
          onSaved={refresh}
        />
      ) : null}
      {keysOpen ? (
        <ApiKeysModal
          open
          access={access}
          onClose={() => setKeysOpen(false)}
          onRefresh={refreshAccess}
        />
      ) : null}
      {sourcesOpen ? (
        <ImportSourcesModal
          open
          autoImport={data.autoImport}
          adapters={adapters}
          onClose={() => setSourcesOpen(false)}
          onSaved={refresh}
        />
      ) : null}
      {importOpen ? (
        <ImportModal
          open
          adapters={adapters}
          sources={data.autoImport.sources}
          onClose={() => setImportOpen(false)}
          onSaved={refresh}
        />
      ) : null}
    </div>
  )
}
