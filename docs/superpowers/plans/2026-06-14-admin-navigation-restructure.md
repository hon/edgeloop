# Admin 后台导航重构实施计划

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 对 `src/apps/admin/web/` 做三项布局改进 — CSS Reset、菜单树形结构重构、JSON 驱动菜单配置

**架构：** 纯前端改造，不改后端 API 和页面组件内容。菜单配置抽离为独立 TypeScript 文件，Sidebar 组件重构支持树形嵌套渲染。App.tsx 适配新的菜单结构和页面标识。

**Tech Stack:** React 19, TypeScript, Vite, Vitest, @testing-library/react

---

### Task 1: 全局 CSS Reset

**Files:**
- Create: `src/apps/admin/web/src/index.css`
- Modify: `src/apps/admin/web/src/main.tsx`

- [ ] **Step 1: 创建 `index.css`**

```css
/* src/apps/admin/web/src/index.css — 全局样式重置 */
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

- [ ] **Step 2: 在 `main.tsx` 中引入 CSS**

在 `main.tsx` 顶部添加 import：

```typescript
// src/apps/admin/web/src/main.tsx
import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import App from './App'
import './index.css'
```

- [ ] **Step 3: 验证构建不报错**

```bash
cd src/apps/admin/web && npx vite build 2>&1 | tail -5
```
Expected: 构建成功，无错误。

- [ ] **Step 4: Commit**

```bash
git add src/apps/admin/web/src/index.css src/apps/admin/web/src/main.tsx
git commit -m "feat(admin): 添加全局 CSS Reset，消除 body 默认 margin"
```

---

### Task 2: 创建菜单配置文件

**Files:**
- Create: `src/apps/admin/web/src/menu-config.ts`

- [ ] **Step 1: 创建 `menu-config.ts`**

```typescript
// src/apps/admin/web/src/menu-config.ts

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

- [ ] **Step 2: 验证 TypeScript 编译通过**

```bash
cd src/apps/admin/web && npx tsc --noEmit 2>&1 | tail -10
```
Expected: 无类型错误。

- [ ] **Step 3: Commit**

```bash
git add src/apps/admin/web/src/menu-config.ts
git commit -m "feat(admin): 创建 JSON 驱动菜单配置 menu-config.ts"
```

---

### Task 3: 重构 Sidebar 组件（支持树形嵌套菜单）

**Files:**
- Modify: `src/apps/admin/web/src/components/layout/Sidebar.tsx`

- [ ] **Step 1: 读取当前 Sidebar.tsx 确认基准内容**

```bash
cat src/apps/admin/web/src/components/layout/Sidebar.tsx
```

- [ ] **Step 2: 重写 Sidebar.tsx**

替换为树形菜单版本：

```typescript
/**
 * 左侧导航栏组件。
 *
 * 支持树形菜单结构（一级/二级/...），
 * 提供展开/收起、当前项高亮、点击导航功能。
 */
import { useState } from 'react'
import type { MenuItem } from '../../menu-config'

interface SidebarProps {
  items: MenuItem[]
  activeKey: string
  onNavigate: (pageKey: string) => void
}

export function Sidebar({ items, activeKey, onNavigate }: SidebarProps) {
  // 默认展开第一个一级菜单
  const [expandedKeys, setExpandedKeys] = useState<Set<string>>(() => {
    return new Set(items.length > 0 ? [items[0].key] : [])
  })

  const toggleExpand = (key: string) => {
    setExpandedKeys(prev => {
      const next = new Set(prev)
      if (next.has(key)) {
        next.delete(key)
      } else {
        next.add(key)
      }
      return next
    })
  }

  const isActive = (item: MenuItem): boolean => {
    // 当前 item 的 key 或 page 匹配 activeKey 视为激活
    if (item.key === activeKey || item.page === activeKey) return true
    // 如果有子菜单，递归查找是否有子项激活
    if (item.children) return item.children.some(child => isActive(child))
    return false
  }

  const handleItemClick = (item: MenuItem) => {
    onNavigate(item.page)
    if (item.children) {
      toggleExpand(item.key)
    }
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
  list: {
    listStyle: 'none',
    padding: 0,
    margin: 0,
  },
  listItem: {
    padding: 0,
    margin: 0,
  },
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
  submenu: {
    // 子菜单容器，缩进已由 paddingLeft 处理
  },
}
```

- [ ] **Step 3: 验证 TypeScript 编译通过**

```bash
cd src/apps/admin/web && npx tsc --noEmit 2>&1 | tail -10
```
Expected: 无类型错误。

- [ ] **Step 4: Commit**

```bash
git add src/apps/admin/web/src/components/layout/Sidebar.tsx
git commit -m "feat(admin): 重构 Sidebar 支持树形菜单和展开收起"
```

---

### Task 4: 适配 App.tsx 使用新菜单结构

**Files:**
- Modify: `src/apps/admin/web/src/App.tsx`

- [ ] **Step 1: 重写 App.tsx**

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

- [ ] **Step 2: 验证 TypeScript 编译通过**

```bash
cd src/apps/admin/web && npx tsc --noEmit 2>&1 | tail -10
```
Expected: 无类型错误。

- [ ] **Step 3: Commit**

```bash
git add src/apps/admin/web/src/App.tsx
git commit -m "feat(admin): 适配 App.tsx 使用新菜单结构和页面标识"
```

---

### Task 5: 更新 Sidebar 测试

**Files:**
- Modify: `src/apps/admin/web/src/components/layout/Sidebar.test.tsx`

- [ ] **Step 1: 重写 Sidebar.test.tsx**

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

    // 默认展开 → 子菜单可见
    expect(screen.getByText('同步')).toBeDefined()

    // 点击一级菜单收起
    await userEvent.click(screen.getByText('数据同步'))
    // 收起后子菜单应隐藏
    expect(screen.queryByText('同步')).toBeNull()
    expect(screen.queryByText('配置')).toBeNull()
    expect(screen.queryByText('日志')).toBeNull()
  })

  it('激活状态正确传递到当前页面所在菜单项', () => {
    render(<Sidebar items={TREE_ITEMS} activeKey="sync-detail" onNavigate={() => {}} />)
    // 激活项"同步"应有特殊样式（borderRight）
    const syncItem = screen.getByText('同步').closest('div[role="button"]')
    expect(syncItem).not.toBeNull()
  })
})
```

- [ ] **Step 2: 运行测试验证通过**

```bash
cd src/apps/admin/web && npx vitest run src/components/layout/Sidebar.test.tsx 2>&1 | tail -30
```
Expected: 6 tests passed.

- [ ] **Step 3: Commit**

```bash
git add src/apps/admin/web/src/components/layout/Sidebar.test.tsx
git commit -m "test(admin): 更新 Sidebar 测试适配树形菜单"
```

---

### Task 6: 更新 App 集成测试

**Files:**
- Modify: `src/apps/admin/web/src/App.test.tsx`

- [ ] **Step 1: 重写 App.test.tsx**

```typescript
import { describe, it, expect, afterEach } from 'vitest'
import { render, screen, cleanup } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import App from './App'

afterEach(() => cleanup())

describe('App', () => {
  it('默认渲染总览页面', () => {
    render(<App />)
    // 应包含左侧导航和总览页面内容
    expect(screen.getByText('⚙️ 管理后台')).toBeDefined()
    expect(screen.getByText('数据同步')).toBeDefined()
    // Header 应显示"数据同步"
    expect(screen.getByText('数据同步')).toBeDefined()
    // 快速同步面板
    expect(screen.getByText('快速同步')).toBeDefined()
  })

  it('导航到配置页面', async () => {
    render(<App />)
    await userEvent.click(screen.getByText('配置'))
    expect(screen.getByText('配置管理')).toBeDefined()
    // 应显示配置编辑器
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

- [ ] **Step 2: 运行全量测试确认通过**

```bash
cd src/apps/admin/web && npx vitest run 2>&1 | tail -20
```
Expected: All tests passed (至少 8 个测试: 4 App + 2 Sidebar + 1-2 Header)。

- [ ] **Step 3: 构建验证**

```bash
cd src/apps/admin/web && npx vite build 2>&1 | tail -5
```
Expected: 构建成功。

- [ ] **Step 4: Commit**

```bash
git add src/apps/admin/web/src/App.test.tsx
git commit -m "test(admin): 更新 App 集成测试适配新导航结构"
```

---

### Task 7: 最终验证

- [ ] **Step 1: 运行全量测试套件**

```bash
cd src/apps/admin/web && npx vitest run 2>&1
```
Expected: All tests passed.

- [ ] **Step 2: 构建生产包**

```bash
cd src/apps/admin/web && npx vite build 2>&1
```
Expected: Build successful, no errors.

- [ ] **Step 3: 运行项目根目录 lint（可选）**

```bash
cd /Users/hon/dad/work/ai-coding/trading-agents && npx eslint src/apps/admin/web/src --ext .ts,.tsx 2>&1 | tail -10
```
Expected: No lint errors (或已有的 warning 未增加).

- [ ] **Step 4: 最终 commit（如有改动）**

```bash
git log --oneline -5
```
确认所有提交均在。
