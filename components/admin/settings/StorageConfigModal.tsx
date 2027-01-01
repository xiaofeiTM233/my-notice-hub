// components/admin/settings/StorageConfigModal.tsx
'use client'
import { App, Button, Collapse, Input, InputNumber, Modal, Select, Tag } from 'antd'
import { useState } from 'react'
import { apiFetch } from '@/lib/client/api'
import {
  MEDIA_TYPES,
  MEDIA_TYPE_LABEL,
  STORAGE_FIELD_LABEL,
  STORAGE_TYPE_FIELDS,
  type MediaType,
} from '@/lib/shared/constants'
import type { SettingDto } from '@/lib/shared/types'

interface StorageConfigModalProps {
  open: boolean
  media: SettingDto['media']
  onClose: () => void
  onSaved: () => void
}

const CREDENTIAL_CHANNELS = MEDIA_TYPES.filter((type) => STORAGE_TYPE_FIELDS[type].length > 0)

function isSecretField(key: string): boolean {
  return /Token|Pass|SecretKey/i.test(key)
}

export function StorageConfigModal({ open, media, onClose, onSaved }: StorageConfigModalProps) {
  const { message } = App.useApp()
  const [draftType, setDraftType] = useState<MediaType>(media.type)
  const [draftMaxMB, setDraftMaxMB] = useState(
    Math.round((media.maxUploadSize / 1024 / 1024) * 10) / 10,
  )
  const [draftFormats, setDraftFormats] = useState<string[]>(media.allowedFormats.slice())
  const [credentialValues, setCredentialValues] = useState<Record<string, string>>({})
  const [clearedKeys, setClearedKeys] = useState<string[]>([])
  const [activeKey, setActiveKey] = useState<string | undefined>(
    CREDENTIAL_CHANNELS.includes(media.type) ? media.type : undefined,
  )
  const [saving, setSaving] = useState(false)

  const handleSave = async () => {
    if (!Number.isFinite(draftMaxMB) || draftMaxMB < 0.1 || draftMaxMB > 4) {
      message.error('单文件大小上限需在 0.1 到 4 MB 之间')
      return
    }
    const formats = draftFormats.map((format) => format.trim()).filter(Boolean)
    if (formats.length === 0) {
      message.error('请至少添加一种允许的文件格式')
      return
    }

    const credentials: Record<string, string | null> = {}
    for (const type of CREDENTIAL_CHANNELS) {
      for (const key of STORAGE_TYPE_FIELDS[type]) {
        const value = (credentialValues[key] ?? '').trim()
        if (value) credentials[key] = value
        else if (clearedKeys.includes(key)) credentials[key] = null
      }
    }

    setSaving(true)
    try {
      await apiFetch('/api/admin/settings', {
        method: 'PATCH',
        body: {
          media: {
            type: draftType,
            maxUploadSize: Math.round(draftMaxMB * 1024 * 1024),
            allowedFormats: formats,
            credentials,
          },
        },
      })
      message.success('存储配置已保存')
      onSaved()
      onClose()
    } catch (error) {
      message.error(error instanceof Error ? error.message : '保存失败')
    } finally {
      setSaving(false)
    }
  }

  const renderChannelStatus = (type: MediaType) => {
    const fields = STORAGE_TYPE_FIELDS[type]
    const configured = fields.filter((key) => {
      if (clearedKeys.includes(key)) return Boolean((credentialValues[key] ?? '').trim())
      return Boolean(media.credentials[key]?.set) || Boolean((credentialValues[key] ?? '').trim())
    }).length
    if (configured === fields.length) {
      return { text: `已配齐 ${configured} 项`, className: 'is-complete' }
    }
    if (configured > 0) {
      return { text: `已配 ${configured} / ${fields.length} 项`, className: 'is-partial' }
    }
    return { text: '未配置', className: 'is-empty' }
  }

  return (
    <Modal
      title="存储配置"
      open={open}
      onCancel={onClose}
      width={760}
      destroyOnHidden
      footer={
        <>
          <Button onClick={onClose}>取消</Button>
          <Button type="primary" loading={saving} onClick={handleSave}>
            确定
          </Button>
        </>
      }
    >
      <div className="settings-modal-stack">
        <section className="storage-common">
          <div className="storage-block-head">
            <span className="storage-block-title">通用设置</span>
            <span className="storage-block-note">适用于所有存储渠道</span>
          </div>
          <div className="settings-field-grid">
            <div className="field-block">
              <div className="field-block-label">默认上传渠道</div>
              <Select
                value={draftType}
                onChange={(value: MediaType) => setDraftType(value)}
                options={MEDIA_TYPES.map((type) => ({ value: type, label: MEDIA_TYPE_LABEL[type] }))}
              />
            </div>
            <div className="field-block">
              <div className="field-block-label">单文件大小上限</div>
              <InputNumber
                min={0.1}
                max={4}
                step={0.1}
                value={draftMaxMB}
                onChange={(value) => setDraftMaxMB(typeof value === 'number' ? value : 4)}
                suffix="MB"
                style={{ width: '100%' }}
              />
            </div>
          </div>
          <div className="field-block">
            <div className="field-block-label">允许的文件格式</div>
            <Select
              mode="tags"
              value={draftFormats}
              onChange={setDraftFormats}
              placeholder="输入扩展名，回车添加"
              tokenSeparators={[',', ' ']}
            />
          </div>
        </section>

        <section>
          <div className="storage-block-head">
            <span className="storage-block-title">渠道凭证</span>
            <span className="storage-block-note">各渠道独立保存，Base64 与外部链接无需凭证</span>
          </div>
          <Collapse
            accordion
            activeKey={activeKey}
            onChange={(key) => setActiveKey(Array.isArray(key) ? key[0] : key)}
            items={CREDENTIAL_CHANNELS.map((type) => {
              const status = renderChannelStatus(type)
              return {
                key: type,
                label: (
                  <span className="storage-collapse-label">
                    {MEDIA_TYPE_LABEL[type]}
                    {draftType === type ? <Tag color="blue">默认</Tag> : null}
                  </span>
                ),
                extra: <span className={`credential-state ${status.className}`}>{status.text}</span>,
                children: (
                  <div className="credential-grid">
                    {STORAGE_TYPE_FIELDS[type].map((key) => {
                      const isSet = Boolean(media.credentials[key]?.set)
                      const cleared = clearedKeys.includes(key)
                      const value = credentialValues[key] ?? ''
                      const hasInput = Boolean(value.trim())
                      const stateText = hasInput ? '待保存' : isSet && !cleared ? '已配置' : '未配置'
                      const stateClass = stateText === '未配置' ? 'credential-state' : 'credential-state is-set'
                      const placeholder = isSet && !cleared ? '留空保持原值' : `输入 ${STORAGE_FIELD_LABEL[key]}`
                      const canClear = isSet && isSecretField(key) && !cleared
                      return (
                        <div className="credential-field" key={key}>
                          <div className="credential-head">
                            <span className="credential-label">{STORAGE_FIELD_LABEL[key]}</span>
                            <span className={stateClass}>{stateText}</span>
                          </div>
                          <div className="credential-input-row">
                            {isSecretField(key) ? (
                              <Input.Password
                                value={value}
                                placeholder={placeholder}
                                onChange={(event) =>
                                  setCredentialValues((prev) => ({ ...prev, [key]: event.target.value }))
                                }
                              />
                            ) : (
                              <Input
                                value={value}
                                placeholder={placeholder}
                                onChange={(event) =>
                                  setCredentialValues((prev) => ({ ...prev, [key]: event.target.value }))
                                }
                              />
                            )}
                            {canClear ? (
                              <Button
                                type="text"
                                size="small"
                                danger
                                onClick={() => {
                                  setCredentialValues((prev) => ({ ...prev, [key]: '' }))
                                  setClearedKeys((prev) =>
                                    prev.includes(key) ? prev : [...prev, key],
                                  )
                                }}
                              >
                                清除
                              </Button>
                            ) : null}
                          </div>
                        </div>
                      )
                    })}
                  </div>
                ),
              }
            })}
          />
        </section>
      </div>
    </Modal>
  )
}
