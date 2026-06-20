import { useState, useEffect } from 'react'
import { useLocation, useNavigate } from 'react-router-dom'
import { Sidebar } from './components/layout/Sidebar'
import { Header } from './components/layout/Header'
import { SyncOverview } from './components/sync/SyncOverview'
import { ExchangeDetail } from './components/sync/ExchangeDetail'
import { SyncConfig } from './components/config/SyncConfig'
import { SyncLogs } from './components/logs/SyncLogs'
import Users from './pages/Users'
import { fetchSyncHealth } from './api/sync'
import { MENU_CONFIG, PAGE_TITLES, PATH_TO_PAGE } from './menu-config'

type PageKey = keyof typeof PAGE_TITLES

/**
 * Admin 后台应用入口组件。
 *
 * 使用 HashRouter 驱动路由，URL 随页面切换。
 * 支持 `/admin/#/sync`、`/admin/#/config` 等路径直接访问对应页面。
 */
export default function App() {
  const location = useLocation()
  const navigate = useNavigate()
  const currentPath = location.pathname
  const activePage = (PATH_TO_PAGE[currentPath] ?? 'overview') as PageKey
  const [healthStatus, setHealthStatus] = useState<string>()

  useEffect(() => {
    fetchSyncHealth()
      .then(res => setHealthStatus(res.status))
      .catch(() => setHealthStatus('error'))
  }, [])

  // 如果当前路径无效，重定向到 overview
  useEffect(() => {
    if (!PATH_TO_PAGE[currentPath]) {
      navigate('/overview', { replace: true })
    }
  }, [currentPath, navigate])

  const handleNavigate = (pageKey: string) => {
    // 同步执行中跳转页面时弹窗确认
    if ((window as any).__syncRunning) {
      const confirmed = window.confirm('同步任务正在进行中，离开后后台会自动暂停同步')
      if (!confirmed) return
    }
    // 从 MENU_CONFIG 中找到对应的 path 并导航
    for (const item of MENU_CONFIG) {
      if (item.page === pageKey) { navigate(item.path); return }
      if (item.children) {
        const child = item.children.find(c => c.page === pageKey)
        if (child) { navigate(child.path); return }
      }
    }
  }

  const renderPage = () => {
    switch (activePage) {
      case 'overview': return <SyncOverview />
      case 'sync-detail': return <ExchangeDetail />
      case 'sync-config': return <SyncConfig />
      case 'sync-logs': return <SyncLogs />
      case 'users': return <Users />
      default: return <SyncOverview />
    }
  }

  return (
    <div style={styles.layout}>
      <Sidebar
        items={MENU_CONFIG}
        activeKey={activePage}
        onNavigate={handleNavigate}
      />
      <div style={styles.main}>
        <Header
          title={PAGE_TITLES[activePage] ?? activePage}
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
