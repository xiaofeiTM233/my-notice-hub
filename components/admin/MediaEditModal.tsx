// components/admin/MediaEditModal.tsx
'use client'
import { App, Button, Form, Input, Modal } from 'antd'
import { useEffect, useState } from 'react'
import { MediaPicker } from '@/components/admin/MediaPicker'
import { MediaImage } from '@/components/common/MediaImage'
import { apiFetch } from '@/lib/client/api'
import { MEDIA_TYPE_LABEL } from '@/lib/shared/constants'
import { formatBytes } from '@/lib/shared/format'
import type { MediaDto } from '@/lib/shared/types'

interface MediaEditValues {
  name?: string
  authorName?: string
  avatarId?: string
}

interface MediaEditModalProps {
  open: boolean
  media: MediaDto | null
  onCancel: () => void
  onSaved: (media: MediaDto) => void
}

export function MediaEditModal({ open, media, onCancel, onSaved }: MediaEditModalProps) {
  const { message } = App.useApp()
  const [form] = Form.useForm<MediaEditValues>()
  const [saving, setSaving] = useState(false)
  const [pickerOpen, setPickerOpen] = useState(false)
  const avatarId = Form.useWatch('avatarId', form) ?? ''

  // 等弹窗挂载后再回填，form 未连接时 setFieldsValue 会抛警告；头像存的是媒体 id，同样走表单以便回填与提交共用一套数据源
  useEffect(() => {
    if (!open || !media) return
    form.setFieldsValue({
      name: media.name,
      authorName: media.author?.name ?? '',
      avatarId: media.author?.avatar ?? '',
    })
  }, [open, media, form])

  const close = () => {
    if (saving) return
    onCancel()
  }

  const submit = async () => {
    if (!media) return
    const values = await form.validateFields().catch(() => null)
    if (!values) return

    setSaving(true)
    try {
      const updated = await apiFetch<MediaDto>(`/api/admin/media/${media.id}`, {
        method: 'PATCH',
        body: {
          name: values.name?.trim() ?? '',
          author: {
            name: values.authorName?.trim() ?? '',
            avatar: (values.avatarId ?? '').trim(),
          },
        },
      })
      message.success('媒体信息已更新')
      onSaved(updated)
      onCancel()
    } catch (error) {
      message.error(error instanceof Error ? error.message : '保存失败')
    } finally {
      setSaving(false)
    }
  }

  return (
    <Modal
      open={open}
      title="编辑媒体"
      width={520}
      okText="保存"
      cancelText="取消"
      confirmLoading={saving}
      closable={!saving}
      mask={{ closable: !saving }}
      cancelButtonProps={{ disabled: saving }}
      afterClose={() => form.resetFields()}
      onCancel={close}
      onOk={submit}
    >
      {media ? (
        <div className="media-edit-head">
          <div className="media-edit-thumb">
            <MediaImage mediaId={media.id} alt={media.name || media.format} fill sizes="48px" />
          </div>
          <div className="media-edit-meta">
            <span className="media-edit-name">{media.name || '未命名'}</span>
            <span className="muted">
              {media.format.toUpperCase()} · {MEDIA_TYPE_LABEL[media.type]}
              {media.size ? ` · ${formatBytes(media.size)}` : ''}
            </span>
          </div>
        </div>
      ) : null}

      <Form form={form} layout="vertical">
        <Form.Item
          name="name"
          label="名称"
          rules={[{ max: 120, message: '名称最多 120 字' }]}
        >
          <Input placeholder="留空则显示为未命名" maxLength={120} />
        </Form.Item>

        <div className="media-form-pair">
          <Form.Item
            name="authorName"
            label="作者"
            rules={[{ max: 60, message: '作者最多 60 字' }]}
          >
            <Input placeholder="可选" maxLength={60} />
          </Form.Item>
          <Form.Item label="作者头像">
            <div className="row">
              {avatarId ? (
                <div className="avatar-preview media-edit-avatar">
                  <MediaImage mediaId={avatarId} alt="作者头像" fill sizes="40px" />
                </div>
              ) : null}
              <Button size="small" onClick={() => setPickerOpen(true)}>
                {avatarId ? '更换' : '选择'}
              </Button>
              {avatarId ? (
                <Button
                  size="small"
                  type="text"
                  danger
                  onClick={() => form.setFieldValue('avatarId', '')}
                >
                  清除
                </Button>
              ) : null}
            </div>
          </Form.Item>
        </div>

        {/* 头像无可见输入控件，注册进表单才能被回填、useWatch 与提交取值 */}
        <Form.Item name="avatarId" hidden>
          <Input />
        </Form.Item>
      </Form>

      <MediaPicker
        open={pickerOpen}
        onCancel={() => setPickerOpen(false)}
        onConfirm={(selected) => {
          form.setFieldValue('avatarId', selected[0]?.id ?? '')
          setPickerOpen(false)
        }}
      />
    </Modal>
  )
}
