/**
 * 左侧导航栏组件。
 *
 * 提供总览、同步、配置、日志四个导航项，
 * 支持高亮当前激活项和点击切换。
 */
export interface NavItem {
  key: string
  label: string
  icon: string
}

interface SidebarProps {
  items: NavItem[]
  activeKey: string
  onNavigate: (key: string) => void
}

export function Sidebar({ items, activeKey, onNavigate }: SidebarProps) {
  return (
    <nav style={styles.nav}>
      <div style={styles.logo}>⚙️ 管理后台</div>
      <ul style={styles.list}>
        {items.map(item => (
          <li
            key={item.key}
            style={{
              ...styles.item,
              ...(activeKey === item.key ? styles.activeItem : {}),
            }}
            onClick={() => onNavigate(item.key)}
            onKeyDown={e => e.key === 'Enter' && onNavigate(item.key)}
          >
            <span style={styles.icon}>{item.icon}</span>
            <span>{item.label}</span>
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
  item: {
    display: 'flex',
    alignItems: 'center',
    gap: '10px',
    padding: '12px 16px',
    cursor: 'pointer',
    fontSize: '14px',
    transition: 'background-color 0.15s',
    userSelect: 'none',
  },
  activeItem: {
    backgroundColor: '#16213e',
    borderRight: '3px solid #4fc3f7',
    fontWeight: 600,
  },
  icon: {
    fontSize: '18px',
    width: '24px',
    textAlign: 'center',
  },
}
