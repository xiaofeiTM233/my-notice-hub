// components/site/ViewSwitch.tsx
'use client'
import { AppstoreOutlined, BarsOutlined, FieldTimeOutlined } from '@ant-design/icons'
import { Segmented } from 'antd'
import { LIST_VIEW_LABEL, type ListView } from '@/lib/shared/constants'

export function ViewSwitch({
  value,
  onChange,
}: {
  value: ListView
  onChange: (value: ListView) => void
}) {
  return (
    <Segmented
      className="view-switch"
      aria-label="切换列表视图"
      value={value}
      onChange={(next) => onChange(next as ListView)}
      options={[
        {
          value: 'card',
          icon: <AppstoreOutlined />,
          tooltip: `${LIST_VIEW_LABEL.card}视图`,
        },
        {
          value: 'list',
          icon: <BarsOutlined />,
          tooltip: `${LIST_VIEW_LABEL.list}视图`,
        },
        {
          value: 'feed',
          icon: <FieldTimeOutlined />,
          tooltip: `${LIST_VIEW_LABEL.feed}视图`,
        },
      ]}
    />
  )
}
