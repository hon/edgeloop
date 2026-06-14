import { useState, useEffect } from 'react'
import { Sidebar } from './components/layout/Sidebar'
import { Header } from './components/layout/Header'
import { SyncOverview } from './components/sync/SyncOverview'
import { ExchangeDetail } from './components/sync/ExchangeDetail'
import { SyncConfig } from './components/config/SyncConfig'
import { SyncLogs } from './components/logs/SyncLogs'
import { fetchSyncHealth } from './api/sync'

/**
 * Admin 后台应用的导航项配置。
 */
const NAV_ITEMS = [
  { key: 'overview', label: '总览', icon: '📊' },
  { key: 'sync', label: '同步', icon: '🔄' },
  { key: 'config', label: '配置', icon: '⚙️' },
  { key: 'logs', label: '日志', icon: '📋' },
] as const

type PageKey = typeof NAV_ITEMS[number]['key']

/**
 * 页面标题映射。
 */
const PAGE_TITLES: Record<PageKey, string> = {
  overview: '同步总览',
  sync: '同步详情',
  config: '配置管理',
  logs: '日志查看',
}

/**
 * Admin 后台应用入口组件。
 *
 * 负责左侧导航切换和内容区渲染，
 * 页面路由通过 React state 驱动。
 */
export default function App() {
  const [activePage, setActivePage] = useState<PageKey>('overview')
  const [healthStatus, setHealthStatus] = useState<string>()

  useEffect(() => {
    fetchSyncHealth()
      .then(res => setHealthStatus(res.status))
      .catch(() => setHealthStatus('error'))
  }, [])

  const renderPage = () => {
    switch (activePage) {
      case 'overview': return <SyncOverview />
      case 'sync': return <ExchangeDetail />
      case 'config': return <SyncConfig />
      case 'logs': return <SyncLogs />
    }
  }

  return (
    <div style={styles.layout}>
      <Sidebar
        items={NAV_ITEMS.map(i => ({ key: i.key, label: i.label, icon: i.icon }))}
        activeKey={activePage}
        onNavigate={key => setActivePage(key as PageKey)}
      />
      <div style={styles.main}>
        <Header
          title={PAGE_TITLES[activePage]}
          status={healthStatus as 'ok' | 'degraded' | 'error' | undefined}
          statusText={
            healthStatus === 'ok' ? '系统正常' :
            healthStatus === 'degraded' ? '部分降级' :
            healthStatus === 'error' ? '不可用' :
            '检测中…'
          }
        />
        <main style={styles.content}>
          {renderPage()}
        </main>
      </div>
    </div>
  )
}

const styles: Record<string, React.CSSProperties> = {
  layout: { display: 'flex', minHeight: '100vh', backgroundColor: '#f5f5f5' },
  main: { flex: 1, display: 'flex', flexDirection: 'column', overflow: 'auto' },
  content: { flex: 1 },
}
