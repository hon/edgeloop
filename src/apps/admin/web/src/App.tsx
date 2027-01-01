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
import { authHeaders, clearToken, getUsername } from './auth/token'
import { MENU_CONFIG, PAGE_TITLES, PATH_TO_PAGE } from './menu-config'

type PageKey = keyof typeof PAGE_TITLES

/** 退出接口最长等待时间，超时后不再阻塞本地登出 */
const LOGOUT_TIMEOUT_MS = 3000

/**
 * 同步进行中时弹窗确认，返回是否继续该动作。
 * @param message - 确认弹窗文案
 */
function confirmIfSyncing(message: string): boolean {
  return !window.__syncRunning || window.confirm(message)
}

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
    if (!confirmIfSyncing('同步任务正在进行中，离开后后台会自动暂停同步')) return
    // 从 MENU_CONFIG 中找到对应的 path 并导航
    for (const item of MENU_CONFIG) {
      if (item.page === pageKey) { navigate(item.path); return }
      if (item.children) {
        const child = item.children.find(c => c.page === pageKey)
        if (child) { navigate(child.path); return }
      }
    }
  }

  const handleLogout = async () => {
    // 同步进行中退出时确认（与离开页面确认一致）
    if (!confirmIfSyncing('同步任务正在进行中，退出后后台会自动暂停同步')) return
    try {
      // 接口挂起时最多等 3 秒，避免阻塞本地登出
      await fetch('/auth/logout', {
        method: 'POST',
        headers: authHeaders(),
        signal: AbortSignal.timeout(LOGOUT_TIMEOUT_MS),
      })
    } catch {
      // 退出接口不可达时仍完成本地登出
    }
    clearToken()
    navigate('/login', { replace: true })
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
          username={getUsername() ?? undefined}
          onLogout={handleLogout}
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
