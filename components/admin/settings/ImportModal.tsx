// components/admin/settings/ImportModal.tsx
'use client'
import { UploadOutlined } from '@ant-design/icons'
import { Alert, App, Button, Modal, Select } from 'antd'
import { useRef, useState } from 'react'
import { apiFetch } from '@/lib/client/api'
import { AUTO_IMPORT_DEFAULT_LIMIT } from '@/lib/shared/constants'
import type {
  AutoImportSourceDto,
  ImportAdapterInfo,
  ImportPreviewDto,
  ImportReportDto,
  ImportRunReportDto,
} from '@/lib/shared/types'

interface ImportModalProps {
  open: boolean
  adapters: ImportAdapterInfo[]
  sources: AutoImportSourceDto[]
  onClose: () => void
  onSaved: () => void
}

interface ImportResult {
  label: string
  method: 'online' | 'file'
  strategy: 'skip' | 'overwrite'
  inserted: number
  updated: number
  skipped: number
  failed: number
}

export function ImportModal({ open, adapters, sources, onClose, onSaved }: ImportModalProps) {
  const { message } = App.useApp()
  const [view, setView] = useState<'form' | 'result'>('form')
  const [adapterId, setAdapterId] = useState(() => adapters[0]?.id ?? '')
  const [file, setFile] = useState<File | null>(null)
  const [busy, setBusy] = useState(false)
  const [result, setResult] = useState<ImportResult | null>(null)
  const fileInputRef = useRef<HTMLInputElement>(null)

  const selectedAdapter = adapters.find((item) => item.id === adapterId)
  const selectedSource = sources.find((item) => item.id === adapterId)
  const duplicate = selectedSource?.duplicate ?? 'skip'
  const limit = selectedSource?.limit ?? AUTO_IMPORT_DEFAULT_LIMIT
  const note = `${selectedAdapter?.description ?? ''}${selectedAdapter?.description ? ' · ' : ''}重复处理：${duplicate === 'skip' ? '跳过' : '覆盖'}`

  const toggleDropzone = () => {
    if (file) {
      setFile(null)
      return
    }
    fileInputRef.current?.click()
  }

  const submit = async () => {
    if (!adapterId) {
      message.warning('请选择导入来源')
      return
    }
    setBusy(true)
    try {
      const label = selectedAdapter?.label ?? adapterId
      if (file) {
        const form = new FormData()
        form.append('adapter', adapterId)
        form.append('file', file)
        const preview = await apiFetch<ImportPreviewDto>('/api/admin/import/parse', {
          method: 'POST',
          body: form,
        })
        const report = await apiFetch<ImportReportDto>('/api/admin/import/commit', {
          method: 'POST',
          body: { jobId: preview.jobId, duplicate },
        })
        setResult({ label, method: 'file', strategy: duplicate, ...report })
      } else {
        const response = await apiFetch<ImportRunReportDto>('/api/admin/import/run', {
          method: 'POST',
          body: { adapter: adapterId },
        })
        const report = response.adapters[0]
        if (!report) throw new Error('未返回导入结果')
        if (report.error) throw new Error(report.error)
        setResult({
          label: report.label,
          method: 'online',
          strategy: duplicate,
          inserted: report.inserted,
          updated: report.updated,
          skipped: report.skipped,
          failed: report.failed,
        })
      }
      setView('result')
      onSaved()
    } catch (error) {
      message.error(error instanceof Error ? error.message : '导入失败')
    } finally {
      setBusy(false)
    }
  }

  return (
    <Modal
      title="导入"
      open={open}
      onCancel={onClose}
      width={560}
      destroyOnHidden
      footer={
        view === 'form' ? (
          <>
            <Button onClick={onClose}>取消</Button>
            <Button type="primary" loading={busy} onClick={submit}>
              开始导入
            </Button>
          </>
        ) : (
          <>
            <Button
              onClick={() => {
                setFile(null)
                setView('form')
              }}
            >
              继续导入
            </Button>
            <Button type="primary" onClick={onClose}>
              完成
            </Button>
          </>
        )
      }
    >
      {view === 'form' ? (
        <div className="settings-modal-stack">
          <div className="field-block">
            <div className="field-block-label">导入来源</div>
            <Select
              value={adapterId}
              onChange={setAdapterId}
              options={adapters.map((item) => ({ value: item.id, label: item.label }))}
            />
            <div className="settings-hint source-note-gap">{note}</div>
          </div>
          <div className="field-block">
            <div className="field-block-label">数据文件</div>
            <div
              className="import-dropzone"
              role="button"
              tabIndex={0}
              onClick={toggleDropzone}
              onKeyDown={(event) => {
                if (event.key !== 'Enter' && event.key !== ' ') return
                event.preventDefault()
                toggleDropzone()
              }}
              onDragOver={(event) => event.preventDefault()}
              onDrop={(event) => {
                event.preventDefault()
                const dropped = event.dataTransfer.files?.[0]
                if (dropped) setFile(dropped)
              }}
            >
              <UploadOutlined className="import-dropzone-icon" />
              <span className="import-dropzone-title">选择或拖入 JSON 文件</span>
              <span className="import-dropzone-hint">
                {file
                  ? `已选择 ${file.name}，点击移除`
                  : `选填；不上传则在线拉取该来源（单次上限 ${limit} 条）`}
              </span>
            </div>
            <input
              ref={fileInputRef}
              type="file"
              accept=".json,application/json"
              hidden
              onChange={(event) => {
                const picked = event.target.files?.[0]
                if (picked) setFile(picked)
                event.target.value = ''
              }}
            />
          </div>
        </div>
      ) : null}

      {view === 'result' && result ? (
        <div className="settings-modal-stack">
          <Alert
            type="success"
            showIcon
            title="导入完成"
            description={`新增 ${result.inserted} 条，${
              result.strategy === 'overwrite'
                ? `更新 ${result.updated} 条`
                : `跳过 ${result.skipped} 条`
            }，失败 ${result.failed} 条。`}
          />
          <p className="settings-hint">
            来源：{result.label} · 方式：{result.method === 'file' ? '上传 JSON' : '在线拉取'}
          </p>
        </div>
      ) : null}
    </Modal>
  )
}
