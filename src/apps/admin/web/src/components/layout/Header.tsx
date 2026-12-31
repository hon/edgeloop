/**
 * 顶部标题栏组件。
 *
 * 显示当前页面标题、健康状态指示，以及（传入时）当前用户名与退出按钮。
 */
interface HeaderProps {
  title: string
  status?: 'ok' | 'degraded' | 'error'
  statusText?: string
  /** 当前登录用户名，不传则不渲染用户区 */
  username?: string
  /** 退出登录回调，不传则不渲染退出按钮 */
  onLogout?: () => void
}

export function Header({ title, status, statusText, username, onLogout }: HeaderProps) {
  const statusColor =
    status === 'ok' ? '#4caf50' :
    status === 'degraded' ? '#ff9800' :
    status === 'error' ? '#f44336' :
    '#9e9e9e'

  return (
    <header style={styles.header}>
      <h1 style={styles.title}>{title}</h1>
      <div style={styles.actions}>
        {status && (
          <div style={styles.status}>
            <span style={{ ...styles.dot, backgroundColor: statusColor }} />
            <span style={styles.statusText}>{statusText ?? status}</span>
          </div>
        )}
        {username && <span style={styles.username}>{username}</span>}
        {onLogout && (
          <button type="button" style={styles.logoutButton} onClick={onLogout}>
            退出
          </button>
        )}
      </div>
    </header>
  )
}

const styles: Record<string, React.CSSProperties> = {
  header: {
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'space-between',
    padding: '16px 24px',
    borderBottom: '1px solid #e0e0e0',
    backgroundColor: '#fff',
  },
  title: {
    margin: 0,
    fontSize: '20px',
    fontWeight: 600,
    color: '#333',
  },
  actions: {
    display: 'flex',
    alignItems: 'center',
    gap: '16px',
  },
  status: {
    display: 'flex',
    alignItems: 'center',
    gap: '8px',
  },
  username: {
    fontSize: '13px',
    color: '#333',
  },
  logoutButton: {
    padding: '4px 12px',
    fontSize: '13px',
    color: '#333',
    backgroundColor: '#fff',
    border: '1px solid #d9d9d9',
    borderRadius: '4px',
    cursor: 'pointer',
  },
  dot: {
    width: '10px',
    height: '10px',
    borderRadius: '50%',
    display: 'inline-block',
  },
  statusText: {
    fontSize: '13px',
    color: '#666',
  },
}
