// components/admin/AccessSettings.tsx
'use client'
import { App, Button, Radio } from 'antd'
import { useState } from 'react'
import { apiFetch } from '@/lib/client/api'
import {
  CHANNEL_VISIBILITIES,
  CHANNEL_VISIBILITY_LABEL,
  type ChannelVisibility,
} from '@/lib/shared/constants'

interface AccessSettingsProps {
  defaultVisibility: ChannelVisibility
  onSaved: () => void
}

export function AccessSettings({ defaultVisibility, onSaved }: AccessSettingsProps) {
  const { message } = App.useApp()
  const [visibility, setVisibility] = useState<ChannelVisibility>(defaultVisibility)
  const [saving, setSaving] = useState(false)

  const save = async () => {
    setSaving(true)
    try {
      await apiFetch('/api/admin/settings', {
        method: 'PATCH',
        body: { access: { defaultChannelVisibility: visibility } },
      })
      message.success('频道默认可见性已保存')
      onSaved()
    } catch (error) {
      message.error(error instanceof Error ? error.message : '保存失败')
    } finally {
      setSaving(false)
    }
  }

  return (
    <div className="admin-panel stack">
      <p className="settings-hint">
        未单独设置策略的频道沿用该默认值。公开表示未携带凭证的访客可见，受限表示仅持有相应 API
        密钥的请求可见；单个频道的覆盖规则在「权限管理」中设置。
      </p>
      <Radio.Group
        value={visibility}
        onChange={(event) => setVisibility(event.target.value as ChannelVisibility)}
        options={CHANNEL_VISIBILITIES.map((value) => ({
          value,
          label: CHANNEL_VISIBILITY_LABEL[value],
        }))}
      />
      <div className="panel-actions">
        <Button type="primary" loading={saving} onClick={save}>
          保存访问控制
        </Button>
      </div>
    </div>
  )
}
