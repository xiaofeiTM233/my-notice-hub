// components/admin/MediaEditModal.tsx
'use client'
import { App, Form, Modal } from 'antd'
import { useEffect, useState } from 'react'
import { MediaForm, type MediaFormValues } from '@/components/admin/MediaForm'
import { apiFetch } from '@/lib/client/api'
import type { MediaDto } from '@/lib/shared/types'

interface MediaEditModalProps {
  media: MediaDto | null
  onClose: () => void
  onSaved?: (media: MediaDto) => void
}

// 编辑弹窗与媒体库页共用，保存后依赖页面刷新拿到最新记录
export function MediaEditModal({ media, onClose, onSaved }: MediaEditModalProps) {
  const { message } = App.useApp()
  const [form] = Form.useForm<MediaFormValues>()
  const [saving, setSaving] = useState(false)
  const open = Boolean(media)

  // 弹窗挂载后才能回填表单，重复编辑同一条记录时也要重置为最新值
  useEffect(() => {
    if (!media || !open) return
    form.setFieldsValue({
      type: media.type,
      name: media.name ?? '',
      authorName: media.author?.name ?? '',
      authorAvatar: media.author?.avatar ?? '',
      src: media.src,
      format: media.format,
    })
  }, [media, open, form])

  const handleSave = async () => {
    const values = await form.validateFields().catch(() => null)
    if (!values || !media) return

    setSaving(true)
    try {
      const updated = await apiFetch<MediaDto>(`/api/admin/media/${media.id}`, {
        method: 'PATCH',
        body: {
          name: values.name?.trim() ?? '',
          src: values.src?.trim(),
          format: values.format?.trim(),
          author: {
            name: values.authorName?.trim() ?? '',
            avatar: values.authorAvatar?.trim() ?? '',
          },
        },
      })
      message.success('媒体信息已更新')
      onSaved?.(updated)
      onClose()
    } catch (error) {
      message.error(error instanceof Error ? error.message : '保存失败')
    } finally {
      setSaving(false)
    }
  }

  return (
    <Modal
      title="编辑媒体"
      open={open}
      width={580}
      okText="保存"
      cancelText="取消"
      confirmLoading={saving}
      closable={!saving}
      mask={{ closable: !saving }}
      cancelButtonProps={{ disabled: saving }}
      afterClose={() => form.resetFields()}
      onCancel={() => {
        if (!saving) onClose()
      }}
      onOk={handleSave}
    >
      <MediaForm form={form} lockType />
    </Modal>
  )
}
