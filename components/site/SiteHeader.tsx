// components/site/SiteHeader.tsx
'use client'
import { MoonOutlined, SettingOutlined, SunOutlined } from '@ant-design/icons'
import { Button } from 'antd'
import Link from 'next/link'
import { BrandMark } from '@/components/common/BrandMark'
import { useThemeMode } from '@/hooks/useThemeMode'
import { SITE_NAME } from '@/lib/shared/constants'

export function SiteHeader() {
  const { isDark, setMode } = useThemeMode()

  return (
    <header className="site-header">
      <div className="site-container site-header-inner">
        <Link href="/" className="site-brand" aria-label={`${SITE_NAME} 首页`}>
          <BrandMark />
          <span className="brand-text">
            <span className="brand-name">{SITE_NAME}</span>
            <span className="brand-sub">Notice Hub</span>
          </span>
        </Link>

        <div className="site-header-actions">
          <Button
            className="icon-btn"
            aria-label="切换主题"
            title="切换主题"
            icon={isDark ? <SunOutlined /> : <MoonOutlined />}
            onClick={() => setMode(isDark ? 'light' : 'dark')}
          />
          <Link href="/admin/notices" className="admin-btn" title="管理后台">
            <SettingOutlined />
            <span>管理后台</span>
          </Link>
        </div>
      </div>
    </header>
  )
}
