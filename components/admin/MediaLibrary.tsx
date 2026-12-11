// components/admin/MediaLibrary.tsx
'use client'
import {
  CopyOutlined,
  DeleteOutlined,
  EditOutlined,
  EyeOutlined,
  PlusOutlined,
  SearchOutlined,
} from '@ant-design/icons'
import {
  Alert,
  App,
  Button,
  Input,
  Modal,
  Pagination,
  Popconfirm,
  Select,
  Space,
  Table,
  Tag,
  Typography,
  type TableColumnsType,
  type TableProps,
} from 'antd'
import { useEffect, useState } from 'react'
import { MediaCreateModal } from '@/components/admin/MediaCreateModal'
import { MediaEditModal } from '@/components/admin/MediaEditModal'
import { MediaPreviewModal } from '@/components/admin/MediaPreviewModal'
import { EmptyState } from '@/components/common/EmptyState'
import { ErrorState } from '@/components/common/ErrorState'
import { MediaImage } from '@/components/common/MediaImage'
import { PageHeader } from '@/components/common/PageHeader'
import { useApiQuery } from '@/hooks/useApiQuery'
import { apiFetch } from '@/lib/client/api'
import { MEDIA_SORT_FIELDS, type MediaSortField } from '@/lib/shared/contracts/media'
import { MEDIA_TYPES, type MediaType } from '@/lib/shared/constants'
import type { Paginated } from '@/lib/shared/contracts/common'
import type { MediaDto } from '@/lib/shared/types'

const CLEANUP_BATCH_SIZE = 500

interface UnusedScanResult {
  total: number
  items: MediaDto[]
}

interface UnusedDeleteResult {
  deletedIds: string[]
  failed: Array<{ id: string; error: string }>
}

export function MediaLibrary() {
  const { message } = App.useApp()
  const [typeFilters, setTypeFilters] = useState<MediaType[]>([])
  const [formatFilters, setFormatFilters] = useState<string[]>([])
  const [keywordInput, setKeywordInput] = useState('')
  const [keyword, setKeyword] = useState('')
  const [page, setPage] = useState(1)
  const [pageSize, setPageSize] = useState(10)
  const [sort, setSort] = useState<MediaSortField | ''>('')
  const [order, setOrder] = useState<'asc' | 'desc'>('asc')
  const [uploadOpen, setUploadOpen] = useState(false)
  const [preview, setPreview] = useState<MediaDto | null>(null)
  const [editing, setEditing] = useState<MediaDto | null>(null)
  const [scanning, setScanning] = useState(false)
  const [cleanupOpen, setCleanupOpen] = useState(false)
  const [cleaning, setCleaning] = useState(false)
  const [unusedMedia, setUnusedMedia] = useState<MediaDto[]>([])
  const [mediaTotal, setMediaTotal] = useState(0)
  const [selectedUnused, setSelectedUnused] = useState<string[]>([])

  // 参考实现是输入即筛选，服务端分页下改成短暂防抖后取数
  useEffect(() => {
    const timer = setTimeout(() => {
      setPage(1)
      setKeyword(keywordInput.trim())
    }, 300)
    return () => clearTimeout(timer)
  }, [keywordInput])

  const { data, loading, error, refresh } = useApiQuery<Paginated<MediaDto>>('/api/admin/media', {
    q: keyword,
    type: typeFilters,
    format: formatFilters,
    sort: sort || undefined,
    order: sort ? order : undefined,
    page,
    pageSize,
  })

  // 格式选项独立拉取全量列表，避免随当前页数据漂移
  const { data: formatsData, refresh: refreshFormats } = useApiQuery<{ formats: string[] }>(
    '/api/admin/media/formats',
  )

  const filtering = Boolean(keyword.trim()) || typeFilters.length > 0 || formatFilters.length > 0

  const copySrc = async (media: MediaDto) => {
    // 外链类型才有原始地址，其余类型复制站内路由
    const value = media.src || `${window.location.origin}/api/media/${media.id}`
    try {
      await navigator.clipboard.writeText(value)
      message.success('已复制')
    } catch {
      message.warning('复制失败，请手动复制')
    }
  }

  const handleDelete = async (id: string) => {
    try {
      await apiFetch(`/api/admin/media/${id}`, { method: 'DELETE' })
      message.success('媒体已删除')
      refresh()
      refreshFormats()
    } catch (deleteError) {
      message.error(deleteError instanceof Error ? deleteError.message : '删除失败')
    }
  }

  // 排序走服务端，点击表头后回到第一页；取消排序时恢复默认时间序
  const handleTableChange: TableProps<MediaDto>['onChange'] = (_pagination, _filters, sorter) => {
    const next = Array.isArray(sorter) ? sorter[0] : sorter
    const field = next?.field
    if (
      !next?.order ||
      typeof field !== 'string' ||
      !MEDIA_SORT_FIELDS.includes(field as MediaSortField)
    ) {
      setSort('')
      return
    }
    setSort(field as MediaSortField)
    setOrder(next.order === 'descend' ? 'desc' : 'asc')
    setPage(1)
  }

  const openCleanup = async () => {
    setScanning(true)
    try {
      const result = await apiFetch<UnusedScanResult>('/api/admin/media/unused')
      if (result.items.length === 0) {
        message.success(`已扫描 ${result.total} 条媒体，没有未使用项`)
        return
      }
      setMediaTotal(result.total)
      setUnusedMedia(result.items)
      setSelectedUnused([])
      setCleanupOpen(true)
    } catch (scanError) {
      message.error(scanError instanceof Error ? scanError.message : '扫描失败')
    } finally {
      setScanning(false)
    }
  }

  const closeCleanup = () => {
    if (cleaning) return
    setCleanupOpen(false)
  }

  const handleCleanup = async () => {
    if (selectedUnused.length === 0) return
    setCleaning(true)
    const deletedIds: string[] = []
    const failed: Array<{ id: string; error: string }> = []

    // 服务端限制单批 500 条，超出选择时按批提交，调用方仍然只需确认一次
    for (let start = 0; start < selectedUnused.length; start += CLEANUP_BATCH_SIZE) {
      const batch = selectedUnused.slice(start, start + CLEANUP_BATCH_SIZE)
      try {
        const result = await apiFetch<UnusedDeleteResult>('/api/admin/media/unused', {
          method: 'DELETE',
          body: { ids: batch },
        })
        deletedIds.push(...result.deletedIds)
        failed.push(...result.failed)
      } catch (deleteError) {
        setCleaning(false)
        const prefix = deletedIds.length ? `已删除 ${deletedIds.length} 条，` : ''
        const detail = deleteError instanceof Error ? deleteError.message : '删除失败'
        message.error(`${prefix}${detail}`)
        return
      }
    }

    setCleaning(false)
    setCleanupOpen(false)
    setUnusedMedia([])
    setSelectedUnused([])
    refresh()
    refreshFormats()

    if (deletedIds.length === 0) {
      message.error(failed[0]?.error ?? '没有媒体被删除')
      return
    }
    if (failed.length === 0) {
      message.success(`已删除 ${deletedIds.length} 条未使用媒体`)
      return
    }
    message.warning(`已删除 ${deletedIds.length} 条，${failed.length} 条未能删除`)
  }

  const columns: TableColumnsType<MediaDto> = [
    {
      title: 'ID',
      dataIndex: 'id',
      width: 170,
      sorter: true,
      // 完整 ObjectId 超出列宽，单行截断并把全文放进 title
      ellipsis: true,
      render: (value: string) => <span className="mono media-id">{value}</span>,
    },
    {
      title: '名称',
      dataIndex: 'name',
      ellipsis: true,
      sorter: true,
    },
    {
      title: '作者',
      dataIndex: 'author',
      width: 110,
      ellipsis: true,
      sorter: true,
      render: (value: MediaDto['author']) =>
        value?.name ? (
          <Space size={4}>
            {value.avatar ? (
              <MediaImage
                mediaId={value.avatar}
                alt={value.name}
                width={18}
                height={18}
                className="media-author-avatar"
              />
            ) : null}
            <span>{value.name}</span>
          </Space>
        ) : (
          <Typography.Text type="secondary">未署名</Typography.Text>
        ),
    },
    {
      title: '类型',
      dataIndex: 'type',
      width: 96,
      sorter: true,
      render: (value: string) => <Tag>{value}</Tag>,
    },
    {
      title: '格式',
      dataIndex: 'format',
      width: 72,
      sorter: true,
    },
    {
      title: '源',
      dataIndex: 'src',
      ellipsis: true,
      // 仅外链类型下发原始地址，其余类型不暴露存储位置
      render: (value?: string) =>
        value ? <span className="mono media-src">{value}</span> : <span className="muted">—</span>,
    },
    {
      title: '操作',
      key: 'actions',
      width: 292,
      render: (_value, media) => (
        <Space size={4}>
          <Button size="small" type="text" icon={<EditOutlined />} onClick={() => setEditing(media)}>
            编辑
          </Button>
          <Button size="small" type="text" icon={<EyeOutlined />} onClick={() => setPreview(media)}>
            预览
          </Button>
          <Button size="small" type="text" icon={<CopyOutlined />} onClick={() => copySrc(media)}>
            复制
          </Button>
          <Popconfirm
            title="删除这个媒体？"
            description="记录与存储文件都会删除，无法恢复；引用它的封面与附件会被解除引用。"
            okText="删除"
            okButtonProps={{ danger: true }}
            cancelText="取消"
            onConfirm={() => handleDelete(media.id)}
          >
            <Button size="small" type="text" danger icon={<DeleteOutlined />}>
              删除
            </Button>
          </Popconfirm>
        </Space>
      ),
    },
  ]

  const cleanupColumns: TableColumnsType<MediaDto> = [
    {
      title: '名称',
      dataIndex: 'name',
      ellipsis: true,
      render: (value: string, record) => (
        <div>
          <div>{value || record.src || `媒体 ${record.id.slice(-6)}`}</div>
          <div className="table-subtitle mono">{record.id}</div>
        </div>
      ),
    },
    {
      title: '类型',
      dataIndex: 'type',
      width: 84,
      render: (value: string) => <Tag>{value}</Tag>,
    },
    {
      title: '格式',
      dataIndex: 'format',
      width: 72,
    },
  ]

  const items = data?.items ?? []

  return (
    <div className="admin-page">
      <PageHeader
        title="媒体库"
        description="媒体只通过站内路由访问，原始存储地址不会暴露。"
      />

      <div className="filter-bar">
        <Input
          allowClear
          prefix={<SearchOutlined />}
          placeholder="搜索 ID / 名称 / 作者 / 源"
          style={{ width: 260 }}
          value={keywordInput}
          onChange={(event) => setKeywordInput(event.target.value)}
        />
        <Select
          mode="multiple"
          allowClear
          maxTagCount="responsive"
          placeholder="全部类型"
          style={{ minWidth: 200 }}
          value={typeFilters}
          onChange={(value) => {
            setPage(1)
            setTypeFilters(value as MediaType[])
          }}
          options={MEDIA_TYPES.map((item) => ({ value: item, label: item }))}
        />
        <Select
          mode="multiple"
          allowClear
          maxTagCount="responsive"
          placeholder="全部格式"
          style={{ minWidth: 160 }}
          value={formatFilters}
          onChange={(value) => {
            setPage(1)
            setFormatFilters(value as string[])
          }}
          options={(formatsData?.formats ?? []).map((item) => ({
            value: item,
            label: item,
          }))}
        />
        <span className="muted">{data?.total ?? 0} 条</span>
        <div className="filter-bar__actions">
          <Button icon={<DeleteOutlined />} loading={scanning} onClick={openCleanup}>
            整理未使用媒体
          </Button>
          <Button type="primary" icon={<PlusOutlined />} onClick={() => setUploadOpen(true)}>
            添加媒体
          </Button>
        </div>
      </div>

      {error ? <ErrorState message={error.message} onRetry={refresh} /> : null}

      <div className="media-table">
        <Table<MediaDto>
          rowKey="id"
          size="small"
          columns={columns}
          dataSource={items}
          loading={loading}
          onChange={handleTableChange}
          pagination={false}
          scroll={{ x: 1100 }}
          locale={{
            emptyText: filtering ? (
              <EmptyState
                title="没有符合条件的记录"
                description="调整搜索或筛选后再试"
              />
            ) : (
              <EmptyState
                title="还没有媒体"
                description="上传图片或附件后，可在编辑器里直接选用"
                action={
                  <Button type="primary" icon={<PlusOutlined />} onClick={() => setUploadOpen(true)}>
                    立即新建
                  </Button>
                }
              />
            ),
          }}
        />
      </div>

      {data && data.total > 0 ? (
        <div className="pagination-wrap">
          <Pagination
            current={data.page}
            pageSize={data.pageSize}
            total={data.total}
            showSizeChanger
            pageSizeOptions={[10, 20, 50]}
            onChange={(next, nextSize) => {
              // 切换每页条数后当前页可能越界，直接回第一页
              if (nextSize !== pageSize) {
                setPageSize(nextSize)
                setPage(1)
                return
              }
              setPage(next)
            }}
          />
        </div>
      ) : null}

      <MediaCreateModal
        open={uploadOpen}
        onCancel={() => setUploadOpen(false)}
        onCreated={() => {
          // 新文件按创建时间倒序排在第一页，上传后回到第一页才能看到
          refreshFormats()
          if (page === 1) refresh()
          else setPage(1)
        }}
      />

      <MediaEditModal
        media={editing}
        onClose={() => setEditing(null)}
        onSaved={(updated) => {
          refresh()
          // 预览弹窗可能正开着，同步替换它持有的旧数据避免显示旧内容
          setPreview((prev) => (prev && prev.id === updated.id ? updated : prev))
        }}
      />

      <MediaPreviewModal media={preview} onClose={() => setPreview(null)} />

      <Modal
        title="整理未使用媒体"
        open={cleanupOpen}
        onCancel={closeCleanup}
        onOk={handleCleanup}
        okText={`删除选中（${selectedUnused.length}）`}
        okButtonProps={{ danger: true, disabled: selectedUnused.length === 0 }}
        cancelButtonProps={{ disabled: cleaning }}
        confirmLoading={cleaning}
        closable={!cleaning}
        mask={{ closable: !cleaning }}
        width={920}
      >
        <Alert
          type="warning"
          showIcon
          title={`共扫描 ${mediaTotal} 条媒体，发现 ${unusedMedia.length} 条未使用。`}
          description="勾选需要删除的媒体，未勾选的将保留；删除会同时移除存储文件，且无法恢复。单批最多 500 条，超出选择会自动分批处理。"
          style={{ marginBottom: 16 }}
        />
        <Typography.Text type="secondary">
          已选 {selectedUnused.length} / {unusedMedia.length} 条，表头勾选可一次全选
        </Typography.Text>
        <Table<MediaDto>
          rowKey="id"
          size="small"
          columns={cleanupColumns}
          dataSource={unusedMedia}
          rowSelection={{
            columnWidth: 48,
            selectedRowKeys: selectedUnused,
            onChange: (keys) => setSelectedUnused(keys.map(String)),
          }}
          // 不分页配合虚拟滚动，表头勾选就是全部候选，不会只作用于一页
          virtual
          pagination={false}
          locale={{ selectAll: '全选全部', selectRow: '选择该媒体', selectedRow: '已选择' }}
          scroll={{ y: 420 }}
        />
      </Modal>
    </div>
  )
}
