// components/admin/settings/ApiKeysModal.tsx
'use client'
import { CopyOutlined, DeleteOutlined, EditOutlined, PlusOutlined } from '@ant-design/icons'
import {
  Alert,
  App,
  Button,
  Checkbox,
  DatePicker,
  Form,
  Input,
  Modal,
  Radio,
  Space,
  Switch,
  Table,
  Tag,
  type TableColumnsType,
} from 'antd'
import dayjs, { type Dayjs } from 'dayjs'
import { useState } from 'react'
import { apiFetch } from '@/lib/client/api'
import {
  API_KEY_CHANNEL_MODE_LABEL,
  API_KEY_CHANNEL_MODES,
  API_KEY_PERMISSION_LABEL,
  API_KEY_PERMISSIONS,
  type ApiKeyChannelMode,
  type ApiKeyPermission,
} from '@/lib/shared/constants'
import { formatDate } from '@/lib/shared/format'
import type { AccessOverviewDto, ApiKeyDto, ApiKeySecretDto } from '@/lib/shared/types'

interface ApiKeysModalProps {
  open: boolean
  access: AccessOverviewDto
  onClose: () => void
  onRefresh: () => void
}

interface ApiKeyFormValues {
  name: string
  permission: ApiKeyPermission
  channelMode: ApiKeyChannelMode
  channels?: string[]
  enabled: boolean
  expiresAt?: Dayjs | null
}

type KeysView = 'list' | 'form' | 'secret' | 'confirm'

export function ApiKeysModal({ open, access, onClose, onRefresh }: ApiKeysModalProps) {
  const { message } = App.useApp()
  const [form] = Form.useForm<ApiKeyFormValues>()
  const channelMode = Form.useWatch('channelMode', form)
  const [view, setView] = useState<KeysView>('list')
  const [editing, setEditing] = useState<ApiKeyDto | null>(null)
  const [secret, setSecret] = useState<string | null>(null)
  const [pendingDelete, setPendingDelete] = useState<ApiKeyDto | null>(null)
  const [saving, setSaving] = useState(false)

  const openCreate = () => {
    setEditing(null)
    setView('form')
  }

  const openEdit = (record: ApiKeyDto) => {
    setEditing(record)
    setView('form')
  }

  const submit = async () => {
    const values = await form.validateFields()
    const payload = {
      name: values.name.trim(),
      permission: values.permission,
      channelMode: values.channelMode,
      channels: values.channelMode === 'custom' ? (values.channels ?? []) : [],
      enabled: values.enabled,
      expiresAt: values.expiresAt ? values.expiresAt.endOf('day').unix() : null,
    }

    setSaving(true)
    try {
      if (editing) {
        await apiFetch(`/api/admin/access/keys/${editing.id}`, { method: 'PATCH', body: payload })
        message.success('API 密钥已更新')
        onRefresh()
        setEditing(null)
        setView('list')
      } else {
        const created = await apiFetch<ApiKeySecretDto>('/api/admin/access/keys', {
          method: 'POST',
          body: payload,
        })
        setSecret(created.key)
        message.success('API 密钥已创建')
        onRefresh()
        setView('secret')
      }
    } catch (error) {
      message.error(error instanceof Error ? error.message : '保存失败')
    } finally {
      setSaving(false)
    }
  }

  const confirmDelete = async () => {
    if (!pendingDelete) return
    setSaving(true)
    try {
      await apiFetch(`/api/admin/access/keys/${pendingDelete.id}`, { method: 'DELETE' })
      message.success('API 密钥已删除')
      onRefresh()
      setPendingDelete(null)
      setView('list')
    } catch (error) {
      message.error(error instanceof Error ? error.message : '删除失败')
    } finally {
      setSaving(false)
    }
  }

  const copySecret = async () => {
    if (!secret) return
    try {
      await navigator.clipboard.writeText(secret)
      message.success('已复制到剪贴板')
    } catch {
      message.error('复制失败，请手动选中复制')
    }
  }

  const enabledCount = access.apiKeys.filter((item) => item.enabled).length
  const channelOptions = access.channels.map((item) => ({
    value: item.channel,
    label: `${item.channel}（${item.count}）`,
  }))
  const formInitialValues: ApiKeyFormValues = editing
    ? {
        name: editing.name,
        permission: editing.permission,
        channelMode: editing.channelMode,
        channels: editing.channels,
        enabled: editing.enabled,
        expiresAt: editing.expiresAt ? dayjs(editing.expiresAt * 1000) : null,
      }
    : {
        name: '',
        permission: 'read',
        channelMode: 'public',
        channels: [],
        enabled: true,
        expiresAt: null,
      }

  const columns: TableColumnsType<ApiKeyDto> = [
    {
      title: '名称',
      dataIndex: 'name',
      render: (name: string, record) => (
        <div>
          <div className="key-name">{name}</div>
          <code className="key-code">{record.prefix}…</code>
        </div>
      ),
    },
    {
      title: '权限',
      dataIndex: 'permission',
      width: 80,
      render: (permission: ApiKeyPermission) => (
        <Tag color={permission === 'write' ? 'gold' : 'blue'}>
          {API_KEY_PERMISSION_LABEL[permission]}
        </Tag>
      ),
    },
    {
      title: '频道范围',
      key: 'channels',
      render: (_, record) => {
        if (record.channelMode !== 'custom') {
          return API_KEY_CHANNEL_MODE_LABEL[record.channelMode]
        }
        if (record.channels.length === 0) return <Tag color="red">无可见频道</Tag>
        return (
          <Space size={4} wrap>
            {record.channels.map((channel) => (
              <Tag key={channel}>{channel}</Tag>
            ))}
          </Space>
        )
      },
    },
    {
      title: '状态',
      key: 'status',
      width: 90,
      render: (_, record) => (record.enabled ? <Tag color="green">启用</Tag> : <Tag>已停用</Tag>),
    },
    {
      title: '有效期',
      dataIndex: 'expiresAt',
      width: 110,
      render: (value: number | null) => (value ? formatDate(value) : '永不过期'),
    },
    {
      title: '操作',
      key: 'actions',
      width: 96,
      render: (_, record) => (
        <Space size={4}>
          <Button
            type="text"
            size="small"
            icon={<EditOutlined />}
            aria-label={`编辑密钥 ${record.name}`}
            onClick={() => openEdit(record)}
          />
          <Button
            type="text"
            size="small"
            danger
            icon={<DeleteOutlined />}
            aria-label={`删除密钥 ${record.name}`}
            onClick={() => {
              setPendingDelete(record)
              setView('confirm')
            }}
          />
        </Space>
      ),
    },
  ]

  const titleMap: Record<KeysView, string> = {
    list: 'API 密钥',
    form: editing ? '编辑 API 密钥' : '新建 API 密钥',
    secret: '保存 API 密钥',
    confirm: '删除 API 密钥',
  }

  return (
    <Modal
      title={titleMap[view]}
      open={open}
      onCancel={onClose}
      width={680}
      destroyOnHidden
      footer={
        view === 'list' ? (
          <Button onClick={onClose}>关闭</Button>
        ) : view === 'form' ? (
          <>
            <Button
              onClick={() => {
                setEditing(null)
                setView('list')
              }}
            >
              返回
            </Button>
            <Button type="primary" loading={saving} onClick={submit}>
              确定
            </Button>
          </>
        ) : view === 'secret' ? (
          <Button type="primary" onClick={() => setView('list')}>
            确定
          </Button>
        ) : (
          <>
            <Button
              onClick={() => {
                setPendingDelete(null)
                setView('list')
              }}
            >
              取消
            </Button>
            <Button danger loading={saving} onClick={confirmDelete}>
              删除
            </Button>
          </>
        )
      }
    >
      {view === 'list' ? (
        <div className="settings-modal-stack">
          <div className="keys-toolbar">
            <span className="setting-summary">
              共 {access.apiKeys.length} 个密钥，{enabledCount} 个启用
            </span>
            <Button type="primary" icon={<PlusOutlined />} onClick={openCreate}>
              新建密钥
            </Button>
          </div>
          <Table<ApiKeyDto>
            rowKey="id"
            columns={columns}
            dataSource={access.apiKeys}
            pagination={false}
            scroll={{ x: 640 }}
            size="small"
          />
          <p className="settings-hint">
            请求头：Authorization: Bearer &lt;密钥&gt; 或 X-API-Key: &lt;密钥&gt;。只读密钥仅可查询通知，可写密钥可创建、修改与删除通知。
          </p>
        </div>
      ) : null}

      {view === 'form' ? (
        <Form form={form} layout="vertical" requiredMark={false} initialValues={formInitialValues}>
          <Form.Item
            name="name"
            label="名称"
            rules={[{ required: true, message: '请输入密钥名称' }]}
          >
            <Input maxLength={60} placeholder="输入密钥名称" />
          </Form.Item>
          <Form.Item name="permission" label="权限">
            <Radio.Group
              options={API_KEY_PERMISSIONS.map((value) => ({
                value,
                label: API_KEY_PERMISSION_LABEL[value],
              }))}
            />
          </Form.Item>
          <Form.Item name="channelMode" label="可见频道">
            <Radio.Group
              options={API_KEY_CHANNEL_MODES.map((value) => ({
                value,
                label: API_KEY_CHANNEL_MODE_LABEL[value],
              }))}
            />
          </Form.Item>
          {channelMode === 'custom' ? (
            <Form.Item
              name="channels"
              label="指定频道"
              rules={[{ required: true, message: '请至少选择一个频道' }]}
            >
              <Checkbox.Group options={channelOptions} />
            </Form.Item>
          ) : null}
          <Form.Item name="expiresAt" label="过期时间">
            <DatePicker style={{ width: '100%' }} placeholder="选择过期时间" />
          </Form.Item>
          <Form.Item name="enabled" label="启用状态" valuePropName="checked">
            <Switch />
          </Form.Item>
        </Form>
      ) : null}

      {view === 'secret' ? (
        <div className="settings-modal-stack">
          <Alert
            type="warning"
            showIcon
            title="请立即保存完整密钥"
            description="完整密钥仅本次展示，返回列表或关闭弹窗后无法再次查看。"
          />
          <Input.TextArea
            value={secret ?? ''}
            readOnly
            autoSize
            onFocus={(event) => event.currentTarget.select()}
          />
          <div>
            <Button icon={<CopyOutlined />} onClick={copySecret}>
              复制密钥
            </Button>
          </div>
        </div>
      ) : null}

      {view === 'confirm' ? (
        <p className="confirm-desc">
          确定删除「{pendingDelete?.name}」？删除后使用该密钥的请求立即失效。
        </p>
      ) : null}
    </Modal>
  )
}
