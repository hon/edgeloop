/**
 * 顶部标题栏组件。
 *
 * 显示当前页面标题和健康状态指示。
 */
interface HeaderProps {
  title: string
  status?: 'ok' | 'degraded' | 'error'
  statusText?: string
}

export function Header({ title, status, statusText }: HeaderProps) {
  const statusColor =
    status === 'ok' ? '#4caf50' :
    status === 'degraded' ? '#ff9800' :
    status === 'error' ? '#f44336' :
    '#9e9e9e'

  return (
    <header style={styles.header}>
      <h1 style={styles.title}>{title}</h1>
      {status && (
        <div style={styles.status}>
          <span style={{ ...styles.dot, backgroundColor: statusColor }} />
          <span style={styles.statusText}>{statusText ?? status}</span>
        </div>
      )}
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
  status: {
    display: 'flex',
    alignItems: 'center',
    gap: '8px',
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
