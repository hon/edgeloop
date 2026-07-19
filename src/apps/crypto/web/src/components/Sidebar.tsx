import { useState } from 'react'
import { useLocation, Link } from 'react-router-dom'

/** 侧边导航项定义 */
interface NavItem {
  /** 显示名称 */
  label: string
  /** 导航路径（无 children 时必填） */
  path?: string
  /** 子菜单项 */
  children?: { label: string; path: string }[]
}

const navItems: NavItem[] = [
  { label: '首页', path: '/' },
  { label: '策略管理', path: '/strategies' },
  {
    label: '盘前检查',
    path: '/pretrade-check/templates',
    children: [
      { label: '模版列表', path: '/pretrade-check/templates' },
      { label: '检查列表', path: '/pretrade-check/checks' },
    ],
  },
  { label: '扫描器', path: '/scanner' },
  {
    label: '交易记录',
    path: '/trading-journal',
    children: [
      { label: '新增', path: '/trading-journal/ledger' },
      { label: '历史', path: '/trading-journal/list' },
    ],
  },
  {
    label: '总结复盘',
    path: '/summary/templates',
    children: [
      { label: '模版列表', path: '/summary/templates' },
      { label: '总结列表', path: '/summary' },
    ],
  },
]

/**
 * 侧边导航栏。
 *
 * 根据 navItems 配置渲染导航菜单，支持一级菜单和可展开子菜单。
 * 当前路由高亮对应的导航项，子页面激活时父菜单同步高亮。
 */
const Sidebar = () => {
  const location = useLocation()
  const [expanded, setExpanded] = useState<Set<string>>(() => {
    const parents = navItems
      .filter(item => item.children?.some(c => location.pathname.startsWith(c.path)))
      .map(item => item.label)
    return new Set(parents)
  })

  const toggleExpand = (label: string) => {
    setExpanded(prev => {
      const next = new Set(prev)
      if (next.has(label)) next.delete(label)
      else next.add(label)
      return next
    })
  }

  // 段边界匹配：/summary 匹配 /summary、/summary/create，但不匹配 /summary/templates。
  // siblings 用于排除被更具体的兄弟项劫持（如 /summary 不被 /summary/templates 触发）。
  const isActive = (path: string, siblings: string[] = []) => {
    if (path === '/') return location.pathname === '/'
    const matches = (p: string) =>
      location.pathname === p || location.pathname.startsWith(`${p}/`)
    if (!matches(path)) return false
    return !siblings.some(s => s !== path && s.length > path.length && matches(s))
  }
  const hasActiveChild = (children: { path: string }[]) =>
    children.some(c => isActive(c.path, children.map(ch => ch.path)))

  return (
    <nav className="sidebar">
      <div className="sidebar-header">Edgeloop</div>
      <ul className="sidebar-list">
        {navItems.map(item => {
          if (item.children) {
            const open = expanded.has(item.label)
            const parentActive = item.path ? isActive(item.path) : false
            const childActive = hasActiveChild(item.children)
            const active = parentActive || childActive
            return (
              <li key={item.label}>
                <div className={`sidebar-item sidebar-parent ${active ? 'active' : ''}`}>
                  <Link to={item.path!} style={{ textDecoration: 'none', color: 'inherit' }}>
                    {item.label}
                  </Link>
                  <span className={`sidebar-arrow ${open ? 'open' : ''}`} onClick={() => toggleExpand(item.label)} style={{ cursor: 'pointer' }}>▶</span>
                </div>
                {open && (
                  <ul className="sidebar-sublist">
                    {item.children.map(child => (
                      <li key={child.path}>
                        <Link
                          className={`sidebar-item sidebar-child ${isActive(child.path, item.children!.map(c => c.path)) ? 'active' : ''}`}
                          to={child.path}
                        >
                          {child.label}
                        </Link>
                      </li>
                    ))}
                  </ul>
                )}
              </li>
            )
          }
          return (
            <li key={item.path}>
              <Link
                className={`sidebar-item ${isActive(item.path!) ? 'active' : ''}`}
                to={item.path!}
              >
                {item.label}
              </Link>
            </li>
          )
        })}
      </ul>
    </nav>
  )
}

export default Sidebar
