/**
 * 左侧导航栏组件。
 *
 * 支持树形菜单结构（一级/二级/...），
 * 提供展开/收起、当前项高亮、点击导航功能。
 * 根据用户角色自动过滤 adminOnly 菜单项。
 */
import { useState, type ReactNode } from 'react'
import type { MenuItem } from '../../menu-config'
import { getUserRole } from '../../auth/token'

interface SidebarProps {
  items: MenuItem[]
  activeKey: string
  onNavigate: (pageKey: string) => void
}

export function Sidebar({ items, activeKey, onNavigate }: SidebarProps) {
  const userRole = getUserRole()
  // 过滤掉当前用户不可见的菜单项
  const visibleItems = items.filter((item) => {
    if (item.adminOnly && userRole !== 'admin') return false
    return true
  })
  // 默认展开第一个可见的一级菜单
  const defaultExpanded = visibleItems.length > 0 ? visibleItems[0].key : ''
  const [expandedKeys, setExpandedKeys] = useState<Set<string>>(() => {
    return new Set(defaultExpanded ? [defaultExpanded] : [])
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
    if (item.key === activeKey || item.page === activeKey) return true
    if (item.children) return item.children.some(child => isActive(child))
    return false
  }

  const handleItemClick = (item: MenuItem) => {
    onNavigate(item.page)
    if (item.children) {
      toggleExpand(item.key)
    }
  }

  const renderMenuItems = (menuItems: MenuItem[], depth: number): ReactNode[] => {
    return menuItems.map(item => {
      const active = isActive(item)
      const expanded = expandedKeys.has(item.key)
      const hasChildren = !!item.children?.length

      const children = item.children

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
          {children && expanded && (
            <div style={styles.submenu}>
              {renderMenuItems(children, depth + 1)}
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
        {visibleItems.map(item => (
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
  submenu: {},
}
