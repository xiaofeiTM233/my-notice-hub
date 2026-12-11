// components/admin/MediaForm.tsx
'use client'
import { InboxOutlined } from '@ant-design/icons'
import { App, Form, Input, Select, Upload } from 'antd'
import type { FormInstance, UploadProps } from 'antd'
import { useState } from 'react'
import { MEDIA_TYPES, type MediaType } from '@/lib/shared/constants'

export interface MediaFormValues {
  type: MediaType
  name?: string
  authorName?: string
  authorAvatar?: string
  src?: string
  format?: string
}

interface StoredFile {
  src: string
  format: string
  name: string
  type?: MediaType
  deduped?: boolean
  id?: string
}

// 服务端错误体是 { error: { code, message } }，取不到消息时再退回原始字段
async function readError(response: Response): Promise<string> {
  const payload = await response.json().catch(() => null)
  const error = payload?.error
  if (typeof error === 'string') return error
  if (typeof error?.message === 'string') return error.message
  return '上传失败'
}

export function MediaForm({
  form,
  lockType,
  onUploaded,
}: {
  form: FormInstance<MediaFormValues>
  lockType: boolean
  onUploaded?: () => void
}) {
  const { message } = App.useApp()
  const [uploading, setUploading] = useState(false)
  const type = Form.useWatch('type', form)
  const isLink = type === 'url'

  const uploadProps: UploadProps = {
    accept: 'image/*,video/*,.pdf,.svg',
    showUploadList: false,
    beforeUpload: async (file) => {
      setUploading(true)
      try {
        const body = new FormData()
        body.append('file', file)
        body.append('provider', (form.getFieldValue('type') as string) ?? '')
        const response = await fetch('/api/admin/media/upload', { method: 'POST', body })
        if (!response.ok) {
          message.error(await readError(response))
          return Upload.LIST_IGNORE
        }
        const stored = (await response.json()) as StoredFile
        // 名称只在为空时用文件名补齐，避免覆盖已填写的名称
        form.setFieldsValue({
          src: stored.src,
          format: stored.format,
          name: form.getFieldValue('name') || stored.name,
        })
        if (stored.deduped) message.success('已存在相同文件，复用已有媒体')
        onUploaded?.()
      } catch {
        message.error('上传失败')
      } finally {
        setUploading(false)
      }
      return Upload.LIST_IGNORE
    },
  }

  return (
    <Form form={form} layout="vertical" initialValues={{ type: 'url' }}>
      <Form.Item
        name="type"
        label="类型"
        tooltip={lockType ? '类型决定源的解析方式，保存后不可改动' : undefined}
      >
        <Select
          options={MEDIA_TYPES.map((item) => ({ value: item, label: item }))}
          disabled={lockType}
        />
      </Form.Item>

      {isLink ? null : (
        <Form.Item label="上传文件" tooltip="上传后自动回填源、格式与名称">
          <Upload.Dragger {...uploadProps} disabled={uploading}>
            <p className="ant-upload-drag-icon">
              <InboxOutlined />
            </p>
            <p className="ant-upload-text">
              {uploading ? '正在上传，请稍候…' : '点击或拖拽文件到此处上传'}
            </p>
          </Upload.Dragger>
        </Form.Item>
      )}

      <Form.Item
        name="src"
        label="源"
        tooltip="支持外链、data: 内联与 / 开头的本地路径"
        rules={[{ required: true, message: '请输入源地址或先上传文件' }]}
      >
        <Input.TextArea
          autoSize={{ minRows: 2, maxRows: 6 }}
          placeholder="https://example.com/image.png"
        />
      </Form.Item>

      <div className="media-form-pair">
        <Form.Item name="name" label="名称">
          <Input placeholder="留空则取文件名或路径末段" />
        </Form.Item>
        <Form.Item name="format" label="格式" tooltip="留空则按源地址推断">
          <Input placeholder="png" />
        </Form.Item>
      </div>

      <div className="media-form-pair">
        <Form.Item name="authorName" label="作者">
          <Input placeholder="作者名称" />
        </Form.Item>
        <Form.Item name="authorAvatar" label="作者头像">
          <Input placeholder="头像地址" />
        </Form.Item>
      </div>
    </Form>
  )
}
