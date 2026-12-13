// components/admin/AccessManager.tsx
'use client'
import {
  CopyOutlined,
  DeleteOutlined,
  EditOutlined,
  PlusOutlined,
} from '@ant-design/icons'
import {
  Alert,
  App,
  Button,
  DatePicker,
  Form,
  Input,
  Modal,
  Radio,
  Select,
  Skeleton,
  Space,
  Switch,
  Table,
  Tabs,
  Tag,
  type TableColumnsType,
} from 'antd'
import dayjs, { type Dayjs } from 'dayjs'
import { useState } from 'react'
import { ErrorState } from '@/components/common/ErrorState'
import { PageHeader } from '@/components/common/PageHeader'
import { useApiQuery } from '@/hooks/useApiQuery'
import { apiFetch } from '@/lib/client/api'
import {
  API_KEY_CHANNEL_MODE_LABEL,
  API_KEY_CHANNEL_MODES,
  API_KEY_PERMISSION_LABEL,
  API_KEY_PERMISSIONS,
  CHANNEL_VISIBILITY_LABEL,
  type ApiKeyChannelMode,
  type ApiKeyPermission,
  type ChannelVisibility,
} from '@/lib/shared/constants'
import { formatDate } from '@/lib/shared/format'
import type {
  AccessOverviewDto,
  ApiKeyDto,
  ApiKeySecretDto,
  ChannelAccessDto,
} from '@/lib/shared/types'

interface ApiKeyFormValues {
  name: string
  permission: ApiKeyPermission
  channelMode: ApiKeyChannelMode
  channels?: string[]
  enabled: boolean
  expiresAt?: Dayjs | null
}

type ChannelPolicyValue = 'default' | ChannelVisibility

export function AccessManager() {
  const { data, loading, error, refresh } = useApiQuery<AccessOverviewDto>('/api/admin/access')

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

  return (
    <div className="admin-page">
      <PageHeader
        title="权限管理"
        description="API 密钥决定程序化访问的读写权限与频道范围；频道可见性决定未授权请求能看到哪些频道。"
      />
      <Tabs
        items={[
          {
            key: 'keys',
            label: 'API 密钥',
            children: <ApiKeysPanel data={data} refresh={refresh} />,
          },
          {
            key: 'channels',
            label: '频道可见性',
            children: <ChannelsPanel data={data} refresh={refresh} />,
          },
        ]}
      />
    </div>
  )
}

function ApiKeysPanel({ data, refresh }: { data: AccessOverviewDto; refresh: () => void }) {
  const { message, modal } = App.useApp()
  const [form] = Form.useForm<ApiKeyFormValues>()
  const channelMode = Form.useWatch('channelMode', form)
  const [formOpen, setFormOpen] = useState(false)
  const [editing, setEditing] = useState<ApiKeyDto | null>(null)
  const [saving, setSaving] = useState(false)
  const [secret, setSecret] = useState<string | null>(null)

  const channelOptions = data.channels.map((item) => ({
    value: item.channel,
    label: `${item.channel}（${item.count}）`,
  }))

  const openCreate = () => {
    setEditing(null)
    form.resetFields()
    form.setFieldsValue({
      name: '',
      permission: 'read',
      channelMode: 'public',
      channels: [],
      enabled: true,
      expiresAt: null,
    })
    setFormOpen(true)
  }

  const openEdit = (record: ApiKeyDto) => {
    setEditing(record)
    form.resetFields()
    form.setFieldsValue({
      name: record.name,
      permission: record.permission,
      channelMode: record.channelMode,
      channels: record.channels,
      enabled: record.enabled,
      expiresAt: record.expiresAt ? dayjs(record.expiresAt * 1000) : null,
    })
    setFormOpen(true)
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
      } else {
        const created = await apiFetch<ApiKeySecretDto>('/api/admin/access/keys', {
          method: 'POST',
          body: payload,
        })
        setSecret(created.key)
        message.success('API 密钥已创建')
      }
      setFormOpen(false)
      refresh()
    } catch (error) {
      message.error(error instanceof Error ? error.message : '保存失败')
    } finally {
      setSaving(false)
    }
  }

  const remove = (record: ApiKeyDto) => {
    modal.confirm({
      title: '删除 API 密钥',
      content: `确定删除「${record.name}」？删除后使用该密钥的请求立即失效。`,
      okText: '删除',
      okButtonProps: { danger: true },
      async onOk() {
        try {
          await apiFetch(`/api/admin/access/keys/${record.id}`, { method: 'DELETE' })
          message.success('API 密钥已删除')
          refresh()
        } catch (error) {
          message.error(error instanceof Error ? error.message : '删除失败')
          throw error
        }
      },
    })
  }

  const columns: TableColumnsType<ApiKeyDto> = [
    { title: '名称', dataIndex: 'name' },
    {
      title: '密钥',
      dataIndex: 'prefix',
      render: (prefix: string) => <code>{prefix}…</code>,
    },
    {
      title: '权限',
      dataIndex: 'permission',
      width: 90,
      render: (permission: ApiKeyPermission) => (
        <Tag color={permission === 'write' ? 'orange' : 'blue'}>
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
      width: 110,
      render: (_, record) => {
        if (!record.enabled) return <Tag>已停用</Tag>
        if (record.expiresAt && record.expiresAt * 1000 <= Date.now()) {
          return <Tag color="red">已过期</Tag>
        }
        return <Tag color="green">启用</Tag>
      },
    },
    {
      title: '最近使用',
      dataIndex: 'lastUsedAt',
      width: 160,
      render: (value: number | null) => formatDate(value, true),
    },
    { title: '创建时间', dataIndex: 'createdAt', width: 120, render: (value: number) => formatDate(value) },
    {
      title: '操作',
      key: 'actions',
      width: 140,
      render: (_, record) => (
        <Space size={4}>
          <Button size="small" icon={<EditOutlined />} onClick={() => openEdit(record)}>
            编辑
          </Button>
          <Button
            size="small"
            danger
            icon={<DeleteOutlined />}
            onClick={() => remove(record)}
          />
        </Space>
      ),
    },
  ]

  return (
    <div>
      <Alert
        type="info"
        showIcon
        style={{ marginBottom: 16 }}
        title="调用时在请求头带 Authorization: Bearer <密钥> 或 X-API-Key: <密钥>。明文密钥只在创建时显示一次。"
      />
      <div style={{ marginBottom: 12 }}>
        <Button type="primary" icon={<PlusOutlined />} onClick={openCreate}>
          新建密钥
        </Button>
      </div>

      <Table<ApiKeyDto>
        rowKey="id"
        columns={columns}
        dataSource={data.apiKeys}
        pagination={false}
        scroll={{ x: 900 }}
      />

      <Modal
        title={editing ? '编辑 API 密钥' : '新建 API 密钥'}
        open={formOpen}
        onCancel={() => setFormOpen(false)}
        onOk={submit}
        confirmLoading={saving}
        okText="保存"
        destroyOnHidden
      >
        <Form form={form} layout="vertical" requiredMark={false}>
          <Form.Item
            name="name"
            label="名称"
            rules={[{ required: true, message: '请输入名称' }]}
          >
            <Input maxLength={60} placeholder="例如：CI 发布机器人" />
          </Form.Item>
          <Form.Item name="permission" label="权限">
            <Radio.Group
              options={API_KEY_PERMISSIONS.map((value) => ({
                value,
                label: API_KEY_PERMISSION_LABEL[value],
              }))}
            />
          </Form.Item>
          <Form.Item
            name="channelMode"
            label="频道范围"
            extra="仅公开频道跟随站点频道可见性；指定频道可以额外包含受限频道。"
          >
            <Select
              options={API_KEY_CHANNEL_MODES.map((value) => ({
                value,
                label: API_KEY_CHANNEL_MODE_LABEL[value],
              }))}
            />
          </Form.Item>
          {channelMode === 'custom' ? (
            <Form.Item
              name="channels"
              label="可见频道"
              extra="留空表示该密钥看不到任何频道。"
            >
              <Select
                mode="tags"
                allowClear
                options={channelOptions}
                placeholder="选择或输入频道名"
              />
            </Form.Item>
          ) : null}
          <Form.Item
            name="expiresAt"
            label="过期时间"
            extra="留空表示永不过期，按所选日期当天结束时间失效。"
          >
            <DatePicker style={{ width: '100%' }} placeholder="永不过期" />
          </Form.Item>
          <Form.Item name="enabled" label="启用" valuePropName="checked">
            <Switch />
          </Form.Item>
        </Form>
      </Modal>

      <Modal
        title="保存密钥"
        open={secret !== null}
        onCancel={() => setSecret(null)}
        footer={
          <Button type="primary" onClick={() => setSecret(null)}>
            我已保存
          </Button>
        }
        destroyOnHidden
      >
        <Alert
          type="warning"
          showIcon
          style={{ marginBottom: 12 }}
          title="关闭后无法再次查看完整密钥，只能删除后重新创建。"
        />
        <Input.TextArea value={secret ?? ''} readOnly autoSize onFocus={(event) => event.currentTarget.select()} />
        <Button
          style={{ marginTop: 12 }}
          icon={<CopyOutlined />}
          onClick={async () => {
            if (!secret) return
            try {
              await navigator.clipboard.writeText(secret)
              message.success('已复制到剪贴板')
            } catch {
              message.error('复制失败，请手动选中复制')
            }
          }}
        >
          复制密钥
        </Button>
      </Modal>
    </div>
  )
}

function ChannelsPanel({ data, refresh }: { data: AccessOverviewDto; refresh: () => void }) {
  const { message } = App.useApp()
  const [updating, setUpdating] = useState<string | null>(null)

  const updatePolicy = async (channel: string, value: ChannelPolicyValue) => {
    setUpdating(channel)
    try {
      await apiFetch('/api/admin/access/channels', {
        method: 'PATCH',
        body: { channel, visibility: value === 'default' ? null : value },
      })
      message.success('频道可见性已更新')
      refresh()
    } catch (error) {
      message.error(error instanceof Error ? error.message : '保存失败')
    } finally {
      setUpdating(null)
    }
  }

  const columns: TableColumnsType<ChannelAccessDto> = [
    { title: '频道', dataIndex: 'channel' },
    { title: '文章数', dataIndex: 'count', width: 100 },
    {
      title: '可见性',
      key: 'visibility',
      width: 260,
      render: (_, record) => (
        <Select
          style={{ width: 220 }}
          loading={updating === record.channel}
          value={record.inherited ? 'default' : record.visibility}
          onChange={(value: ChannelPolicyValue) => updatePolicy(record.channel, value)}
          options={[
            {
              value: 'default',
              label: `跟随默认（${CHANNEL_VISIBILITY_LABEL[data.defaultVisibility]}）`,
            },
            { value: 'public', label: '公开' },
            { value: 'restricted', label: '受限' },
          ]}
        />
      ),
    },
  ]

  return (
    <div>
      <Alert
        type="info"
        showIcon
        style={{ marginBottom: 16 }}
        title={`未携带有效凭证的请求只能看到标记为公开的频道。当前默认可见性为「${CHANNEL_VISIBILITY_LABEL[data.defaultVisibility]}」，可在设置页的访问控制中调整。`}
      />
      <Table<ChannelAccessDto>
        rowKey="channel"
        columns={columns}
        dataSource={data.channels}
        pagination={false}
        scroll={{ x: 500 }}
      />
    </div>
  )
}
