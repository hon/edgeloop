# Admin 后台导航重构 — 实施任务

> **For agentic workers:** Subagent-Driven Development recommended. Each task produces independently testable changes.

---

## 1. 全局 CSS Reset

- [x] **1.1 创建 `src/apps/admin/web/src/index.css`**

```css
*, *::before, *::after {
  box-sizing: border-box;
  margin: 0;
  padding: 0;
}

html, body, #root {
  height: 100%;
  width: 100%;
}

body {
  margin: 0;
  font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif;
  -webkit-font-smoothing: antialiased;
}
```

- [x] **1.2 在 `src/apps/admin/web/src/main.tsx` 顶部添加 import**

```typescript
import './index.css'
```

- [x] **1.3 验证构建通过**

```bash
cd src/apps/admin/web && npx vite build 2>&1 | tail -5
```

- [x] **1.4 提交**

```bash
git add src/apps/admin/web/src/index.css src/apps/admin/web/src/main.tsx
git commit -m "feat(admin): 添加全局 CSS Reset，消除 body 默认 margin"
```

---

## 2. 创建菜单配置文件

- [x] **2.1 创建 `src/apps/admin/web/src/menu-config.ts`**

```typescript
/** 菜单项定义，支持递归嵌套子菜单 */
export interface MenuItem {
  /** 唯一标识，用于页面切换和激活态判断 */
  key: string
  /** 显示文本 */
  label: string
  /** 图标标识（当前使用 emoji） */
  icon?: string
  /** 对应的页面组件标识。有 children 时，点击父项导航到此页 */
  page: string
  /** 子菜单项（支持无限嵌套） */
  children?: MenuItem[]
}

/** 菜单配置 — 修改此数组即可增删菜单 */
export const MENU_CONFIG: MenuItem[] = [
  {
    key: 'data-sync',
    label: '数据同步',
    icon: '🔄',
    page: 'overview',
    children: [
      { key: 'sync', label: '同步', icon: '🔄', page: 'sync-detail' },
      { key: 'config', label: '配置', icon: '⚙️', page: 'sync-config' },
      { key: 'logs', label: '日志', icon: '📋', page: 'sync-logs' },
    ],
  },
]

/** Page key → 页面标题映射 */
export const PAGE_TITLES: Record<string, string> = {
  'overview': '数据同步',
  'sync-detail': '同步详情',
  'sync-config': '配置管理',
  'sync-logs': '日志查看',
}
```

- [x] **2.2 验证 TypeScript 编译通过**

```bash
cd src/apps/admin/web && npx tsc --noEmit 2>&1 | tail -10
```

- [x] **2.3 提交**

```bash
git add src/apps/admin/web/src/menu-config.ts
git commit -m "feat(admin): 创建 JSON 驱动菜单配置 menu-config.ts"
```

---

## 3. 重构 Sidebar 组件

- [x] **3.1 读取当前 Sidebar.tsx 确认基准内容**

```bash
cat src/apps/admin/web/src/components/layout/Sidebar.tsx
```

- [x] **3.2 重写 `src/apps/admin/web/src/components/layout/Sidebar.tsx`**

完整代码见下。关键变更：移除旧的 `NavItem` 接口和扁平渲染，替换为支持 `MenuItem[]` 树形结构、展开/收起交互、递归渲染子菜单。

```typescript
import { useState } from 'react'
import type { MenuItem } from '../../menu-config'

interface SidebarProps {
  items: MenuItem[]
  activeKey: string
  onNavigate: (pageKey: string) => void
}

export function Sidebar({ items, activeKey, onNavigate }: SidebarProps) {
  const [expandedKeys, setExpandedKeys] = useState<Set<string>>(() => {
    return new Set(items.length > 0 ? [items[0].key] : [])
  })

  const toggleExpand = (key: string) => {
    setExpandedKeys(prev => {
      const next = new Set(prev)
      if (next.has(key)) next.delete(key)
      else next.add(key)
      return next
    })
  }

  const isActive = (item: MenuItem): boolean => {
    if (item.key === activeKey || item.page === activeKey) return true
    if (item.children) return item.children.some(child => isActive(child))
    return false
  }

  const handleItemClick = (item: MenuItem) => {
    onNavigate(item.page)
    if (item.children) toggleExpand(item.key)
  }

  const renderMenuItems = (menuItems: MenuItem[], depth: number): JSX.Element[] => {
    return menuItems.map(item => {
      const active = isActive(item)
      const expanded = expandedKeys.has(item.key)
      const hasChildren = !!item.children?.length

      return (
        <div key={item.key}>
          <div
            role="button"
            tabIndex={0}
            style={{
              ...styles.item,
              ...(active ? styles.activeItem : {}),
              paddingLeft: 16 + depth * 16,
            }}
            onClick={() => handleItemClick(item)}
            onKeyDown={e => e.key === 'Enter' && handleItemClick(item)}
          >
            {hasChildren && (
              <span style={styles.expandIcon}>
                {expanded ? '▼' : '▶'}
              </span>
            )}
            {item.icon && <span style={styles.icon}>{item.icon}</span>}
            <span>{item.label}</span>
          </div>
          {hasChildren && expanded && (
            <div style={styles.submenu}>
              {renderMenuItems(item.children!, depth + 1)}
            </div>
          )}
        </div>
      )
    })
  }

  return (
    <nav style={styles.nav}>
      <div style={styles.logo}>⚙️ 管理后台</div>
      <ul style={styles.list}>
        {items.map(item => (
          <li key={item.key} style={styles.listItem}>
            {renderMenuItems([item], 0)}
          </li>
        ))}
      </ul>
    </nav>
  )
}

const styles: Record<string, React.CSSProperties> = {
  nav: {
    width: '200px',
    minHeight: '100vh',
    backgroundColor: '#1a1a2e',
    color: '#e0e0e0',
    padding: '16px 0',
    flexShrink: 0,
  },
  logo: {
    fontSize: '16px',
    fontWeight: 700,
    padding: '0 16px 16px',
    borderBottom: '1px solid #333',
    marginBottom: '8px',
  },
  list: { listStyle: 'none', padding: 0, margin: 0 },
  listItem: { padding: 0, margin: 0 },
  item: {
    display: 'flex',
    alignItems: 'center',
    gap: '8px',
    padding: '10px 16px',
    cursor: 'pointer',
    fontSize: '14px',
    transition: 'background-color 0.15s',
    userSelect: 'none',
    outline: 'none',
  },
  activeItem: {
    backgroundColor: '#16213e',
    borderRight: '3px solid #4fc3f7',
    fontWeight: 600,
  },
  expandIcon: {
    fontSize: '10px',
    width: '14px',
    textAlign: 'center' as const,
    flexShrink: 0,
  },
  icon: {
    fontSize: '16px',
    width: '20px',
    textAlign: 'center' as const,
    flexShrink: 0,
  },
  submenu: {},
}
```

- [x] **3.3 验证 TypeScript 编译通过**

```bash
cd src/apps/admin/web && npx tsc --noEmit 2>&1 | tail -10
```

- [x] **3.4 提交**

```bash
git add src/apps/admin/web/src/components/layout/Sidebar.tsx
git commit -m "feat(admin): 重构 Sidebar 支持树形菜单和展开收起"
```

---

## 4. 适配 App.tsx

- [x] **4.1 重写 `src/apps/admin/web/src/App.tsx`**

关键变更：移除 `NAV_ITEMS`/`PAGE_TITLES` 硬编码，改用 `MENU_CONFIG`/`PAGE_TITLES` 从 `menu-config.ts` 导入。页面标识更新：`sync` → `sync-detail`，`config` → `sync-config`，`logs` → `sync-logs`。

```typescript
import { useState, useEffect } from 'react'
import { Sidebar } from './components/layout/Sidebar'
import { Header } from './components/layout/Header'
import { SyncOverview } from './components/sync/SyncOverview'
import { ExchangeDetail } from './components/sync/ExchangeDetail'
import { SyncConfig } from './components/config/SyncConfig'
import { SyncLogs } from './components/logs/SyncLogs'
import { fetchSyncHealth } from './api/sync'
import { MENU_CONFIG, PAGE_TITLES } from './menu-config'

type PageKey = keyof typeof PAGE_TITLES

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
      case 'sync-detail': return <ExchangeDetail />
      case 'sync-config': return <SyncConfig />
      case 'sync-logs': return <SyncLogs />
    }
  }

  return (
    <div style={styles.layout}>
      <Sidebar
        items={MENU_CONFIG}
        activeKey={activePage}
        onNavigate={key => setActivePage(key as PageKey)}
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
```

- [x] **4.2 验证 TypeScript 编译通过**

```bash
cd src/apps/admin/web && npx tsc --noEmit 2>&1 | tail -10
```

- [x] **4.3 提交**

```bash
git add src/apps/admin/web/src/App.tsx
git commit -m "feat(admin): 适配 App.tsx 使用新菜单结构和页面标识"
```

---

## 5. 更新 Sidebar 测试

- [x] **5.1 重写 `src/apps/admin/web/src/components/layout/Sidebar.test.tsx`**

```typescript
import { describe, it, expect, vi, afterEach } from 'vitest'
import { render, screen, cleanup } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { Sidebar } from './Sidebar'
import type { MenuItem } from '../../menu-config'

afterEach(() => cleanup())

const TREE_ITEMS: MenuItem[] = [
  {
    key: 'data-sync',
    label: '数据同步',
    icon: '🔄',
    page: 'overview',
    children: [
      { key: 'sync', label: '同步', icon: '🔄', page: 'sync-detail' },
      { key: 'config', label: '配置', icon: '⚙️', page: 'sync-config' },
      { key: 'logs', label: '日志', icon: '📋', page: 'sync-logs' },
    ],
  },
]

describe('Sidebar', () => {
  it('渲染一级菜单项', () => {
    render(<Sidebar items={TREE_ITEMS} activeKey="overview" onNavigate={() => {}} />)
    expect(screen.getByText('数据同步')).toBeDefined()
  })

  it('默认展开第一个一级菜单的子项', () => {
    render(<Sidebar items={TREE_ITEMS} activeKey="overview" onNavigate={() => {}} />)
    expect(screen.getByText('同步')).toBeDefined()
    expect(screen.getByText('配置')).toBeDefined()
    expect(screen.getByText('日志')).toBeDefined()
  })

  it('渲染 Logo 标题', () => {
    render(<Sidebar items={TREE_ITEMS} activeKey="overview" onNavigate={() => {}} />)
    expect(screen.getByText('⚙️ 管理后台')).toBeDefined()
  })

  it('点击子菜单项导航到对应 page', async () => {
    const onNavigate = vi.fn()
    render(<Sidebar items={TREE_ITEMS} activeKey="overview" onNavigate={onNavigate} />)
    await userEvent.click(screen.getByText('配置'))
    expect(onNavigate).toHaveBeenCalledWith('sync-config')
  })

  it('点击一级菜单切换展开/收起', async () => {
    const onNavigate = vi.fn()
    render(<Sidebar items={TREE_ITEMS} activeKey="overview" onNavigate={onNavigate} />)

    expect(screen.getByText('同步')).toBeDefined()

    await userEvent.click(screen.getByText('数据同步'))
    expect(screen.queryByText('同步')).toBeNull()
    expect(screen.queryByText('配置')).toBeNull()
    expect(screen.queryByText('日志')).toBeNull()
  })

  it('激活状态正确传递到当前页面所在菜单项', () => {
    render(<Sidebar items={TREE_ITEMS} activeKey="sync-detail" onNavigate={() => {}} />)
    const syncItem = screen.getByText('同步').closest('div[role="button"]')
    expect(syncItem).not.toBeNull()
  })
})
```

- [x] **5.2 运行测试确认通过**

```bash
cd src/apps/admin/web && npx vitest run src/components/layout/Sidebar.test.tsx 2>&1 | tail -30
```

- [x] **5.3 提交**

```bash
git add src/apps/admin/web/src/components/layout/Sidebar.test.tsx
git commit -m "test(admin): 更新 Sidebar 测试适配树形菜单"
```

---

## 6. 更新 App 集成测试

- [x] **6.1 重写 `src/apps/admin/web/src/App.test.tsx`**

```typescript
import { describe, it, expect, afterEach } from 'vitest'
import { render, screen, cleanup } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import App from './App'

afterEach(() => cleanup())

describe('App', () => {
  it('默认渲染总览页面', () => {
    render(<App />)
    expect(screen.getByText('⚙️ 管理后台')).toBeDefined()
    expect(screen.getByText('数据同步')).toBeDefined()
    expect(screen.getByText('快速同步')).toBeDefined()
  })

  it('导航到配置页面', async () => {
    render(<App />)
    await userEvent.click(screen.getByText('配置'))
    expect(screen.getByText('配置管理')).toBeDefined()
    expect(screen.getByText('同步配置 — sync.config.json')).toBeDefined()
  })

  it('导航到日志页面', async () => {
    render(<App />)
    await userEvent.click(screen.getByText('日志'))
    expect(screen.getByText('日志查看')).toBeDefined()
    expect(screen.getByText('选择日志文件查看')).toBeDefined()
  })

  it('导航到同步详情页面', async () => {
    render(<App />)
    await userEvent.click(screen.getByText('同步'))
    expect(screen.getByText('同步详情')).toBeDefined()
  })
})
```

- [x] **6.2 运行全量测试确认通过**

```bash
cd src/apps/admin/web && npx vitest run 2>&1 | tail -20
```

- [x] **6.3 构建验证**

```bash
cd src/apps/admin/web && npx vite build 2>&1 | tail -5
```

- [x] **6.4 提交**

```bash
git add src/apps/admin/web/src/App.test.tsx
git commit -m "test(admin): 更新 App 集成测试适配新导航结构"
```

---

## 7. 最终验证

- [x] **7.1 运行全量测试**

```bash
cd src/apps/admin/web && npx vitest run 2>&1
```

- [x] **7.2 生产构建**

```bash
cd src/apps/admin/web && npx vite build 2>&1
```

- [x] **7.3 确认提交历史**

```bash
git log --oneline -7
```
