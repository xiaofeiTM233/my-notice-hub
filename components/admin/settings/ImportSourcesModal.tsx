// components/admin/settings/ImportSourcesModal.tsx
'use client'
import { App, Button, InputNumber, Modal, Select, Space, Switch, Table, type TableColumnsType } from 'antd'
import { useState } from 'react'
import { apiFetch } from '@/lib/client/api'
import type {
  AutoImportSettingDto,
  AutoImportSourceDto,
  ImportAdapterInfo,
  ImportRunReportDto,
} from '@/lib/shared/types'

interface ImportSourcesModalProps {
  open: boolean
  autoImport: AutoImportSettingDto
  adapters: ImportAdapterInfo[]
  onClose: () => void
  onSaved: () => void
}

export function ImportSourcesModal({
  open,
  autoImport,
  adapters,
  onClose,
  onSaved,
}: ImportSourcesModalProps) {
  const { message } = App.useApp()
  const [draft, setDraft] = useState<AutoImportSourceDto[]>(() =>
    autoImport.sources.map((item) => ({ ...item })),
  )
  const [pulling, setPulling] = useState<string | null>(null)
  const [saving, setSaving] = useState(false)

  const adapterMap = new Map(adapters.map((item) => [item.id, item]))

  const updateDraft = (id: string, patch: Partial<AutoImportSourceDto>) => {
    setDraft((prev) => prev.map((item) => (item.id === id ? { ...item, ...patch } : item)))
  }

  const setAllEnabled = (enabled: boolean) => {
    setDraft((prev) => prev.map((item) => ({ ...item, enabled })))
  }

  const pullOne = async (record: AutoImportSourceDto) => {
    const label = adapterMap.get(record.id)?.label ?? record.id
    if (!Number.isInteger(record.limit) || record.limit < 1 || record.limit > 200) {
      message.error(`「${label}」单次上限需为 1–200 的整数`)
      return
    }
    setPulling(record.id)
    try {
      const result = await apiFetch<ImportRunReportDto>('/api/admin/import/run', {
        method: 'POST',
        body: {
          adapter: record.id,
          limit: record.limit,
          skipExisting: record.skipExisting,
          duplicate: record.duplicate,
        },
      })
      const report = result.adapters[0]
      if (!report) throw new Error('未返回导入结果')
      if (report.error) throw new Error(report.error)
      const detail =
        report.updated > 0
          ? `新增 ${report.inserted} 条，更新 ${report.updated} 条`
          : `新增 ${report.inserted} 条`
      message.success(`「${label}」拉取完成：${detail}，跳过已收录 ${report.skipped} 条`)
      onSaved()
    } catch (error) {
      message.error(error instanceof Error ? error.message : '拉取失败')
    } finally {
      setPulling(null)
    }
  }

  const save = async () => {
    for (const item of draft) {
      if (!Number.isInteger(item.limit) || item.limit < 1 || item.limit > 200) {
        const label = adapterMap.get(item.id)?.label ?? item.id
        message.error(`「${label}」单次上限需为 1–200 的整数`)
        return
      }
    }
    setSaving(true)
    try {
      await apiFetch('/api/admin/settings', {
        method: 'PATCH',
        body: { autoImport: { sources: draft } },
      })
      message.success('导入来源配置已保存')
      onSaved()
      onClose()
    } catch (error) {
      message.error(error instanceof Error ? error.message : '保存失败')
    } finally {
      setSaving(false)
    }
  }

  const columns: TableColumnsType<AutoImportSourceDto> = [
    {
      title: '定时导入',
      key: 'enabled',
      width: 88,
      render: (_, record) => {
        const label = adapterMap.get(record.id)?.label ?? record.id
        return (
          <Switch
            checked={record.enabled}
            aria-label={`定时导入 ${label}`}
            onChange={(checked) => updateDraft(record.id, { enabled: checked })}
          />
        )
      },
    },
    {
      title: '来源',
      key: 'source',
      render: (_, record) => {
        const adapter = adapterMap.get(record.id)
        return (
          <div className="source-cell">
            <div className="source-name">{adapter?.label ?? record.id}</div>
            <div className="source-meta">
              <code>{record.id}</code>
              {adapter?.description ? <span>{adapter.description}</span> : null}
            </div>
          </div>
        )
      },
    },
    {
      title: '单次上限',
      key: 'limit',
      width: 140,
      render: (_, record) => {
        const label = adapterMap.get(record.id)?.label ?? record.id
        return (
          <div className="source-limit-cell">
            <InputNumber
              min={1}
              max={200}
              step={1}
              precision={0}
              value={record.limit}
              aria-label={`${label}单次上限`}
              onChange={(value) =>
                updateDraft(record.id, { limit: typeof value === 'number' ? value : 0 })
              }
            />
            <span>条</span>
          </div>
        )
      },
    },
    {
      title: '跳过已收录',
      key: 'skipExisting',
      width: 100,
      render: (_, record) => {
        const label = adapterMap.get(record.id)?.label ?? record.id
        return (
          <Switch
            checked={record.skipExisting}
            aria-label={`跳过已收录 ${label}`}
            onChange={(checked) => updateDraft(record.id, { skipExisting: checked })}
          />
        )
      },
    },
    {
      title: '重复处理',
      key: 'duplicate',
      width: 110,
      render: (_, record) => (
        <Select
          value={record.duplicate}
          style={{ width: 92 }}
          onChange={(value) => updateDraft(record.id, { duplicate: value })}
          options={[
            { value: 'skip', label: '跳过' },
            { value: 'overwrite', label: '覆盖' },
          ]}
        />
      ),
    },
    {
      title: '操作',
      key: 'actions',
      width: 112,
      render: (_, record) => (
        <Button loading={pulling === record.id} onClick={() => pullOne(record)}>
          立即拉取
        </Button>
      ),
    },
  ]

  const enabledItems = draft.filter((item) => item.enabled)
  const totalLimit = enabledItems.reduce(
    (sum, item) => sum + (Number.isInteger(item.limit) && item.limit > 0 ? item.limit : 0),
    0,
  )

  return (
    <Modal
      title="导入来源"
      open={open}
      onCancel={onClose}
      width={920}
      destroyOnHidden
      footer={
        <div className="source-modal-foot">
          <span className="source-total">已启用来源单次合计上限 {totalLimit} 条</span>
          <Space>
            <Button onClick={onClose}>取消</Button>
            <Button type="primary" loading={saving} onClick={save}>
              确定
            </Button>
          </Space>
        </div>
      }
    >
      <div className="settings-modal-stack">
        <div className="source-toolbar">
          <span className="setting-summary">
            已启用 {enabledItems.length} / {draft.length} 个来源参与定时拉取
          </span>
          <Space>
            <Button onClick={() => setAllEnabled(true)}>全部启用</Button>
            <Button onClick={() => setAllEnabled(false)}>全部停用</Button>
          </Space>
        </div>
        <Table<AutoImportSourceDto>
          rowKey="id"
          columns={columns}
          dataSource={draft}
          pagination={false}
          scroll={{ x: 760 }}
        />
        <p className="settings-hint">单次上限 1–200 条；未开启定时导入的来源仍可手动导入。</p>
      </div>
    </Modal>
  )
}
