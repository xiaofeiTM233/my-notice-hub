// components/admin/MediaCreateModal.tsx
'use client'
import { App, Form, Modal } from 'antd'
import { useState } from 'react'
import { MediaForm, type MediaFormValues } from '@/components/admin/MediaForm'
import { apiFetch } from '@/lib/client/api'
import type { MediaDto } from '@/lib/shared/types'

interface MediaCreateModalProps {
  open: boolean
  onCancel: () => void
  onCreated: (media: MediaDto) => void
}

// 新建媒体弹窗：供媒体库与选择器共用，保存成功后把新记录交给调用方
export function MediaCreateModal({ open, onCancel, onCreated }: MediaCreateModalProps) {
  const { message } = App.useApp()
  const [form] = Form.useForm<MediaFormValues>()
  const [creating, setCreating] = useState(false)
  const [typeLocked, setTypeLocked] = useState(false)

  const close = () => {
    if (creating) return
    onCancel()
  }

  const handleCreate = async () => {
    const values = await form.validateFields().catch(() => null)
    if (!values) return

    setCreating(true)
    try {
      const created = await apiFetch<MediaDto>('/api/admin/media', {
        method: 'POST',
        body: {
          type: values.type,
          src: values.src?.trim(),
          name: values.name?.trim() || undefined,
          format: values.format?.trim() || undefined,
          author: {
            name: values.authorName?.trim() || undefined,
            avatar: values.authorAvatar?.trim() || undefined,
          },
        },
      })
      message.success('媒体已添加')
      onCreated(created)
      onCancel()
    } catch (error) {
      message.error(error instanceof Error ? error.message : '添加失败')
    } finally {
      setCreating(false)
    }
  }

  return (
    <Modal
      title="新建媒体"
      open={open}
      width={580}
      okText="保存"
      cancelText="取消"
      confirmLoading={creating}
      closable={!creating}
      mask={{ closable: !creating }}
      cancelButtonProps={{ disabled: creating }}
      afterClose={() => {
        form.resetFields()
        setTypeLocked(false)
      }}
      onCancel={close}
      onOk={handleCreate}
    >
      <MediaForm form={form} lockType={typeLocked} onUploaded={() => setTypeLocked(true)} />
    </Modal>
  )
}
