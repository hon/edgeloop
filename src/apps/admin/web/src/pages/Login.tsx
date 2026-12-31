import { useState, useEffect, type FormEvent } from 'react'
import { useNavigate } from 'react-router-dom'
import { setToken, setUsername as saveUsername, isAuthenticated } from '../auth/token'

interface LoginResponse {
  token: string
  user: {
    id: string
    username: string
    role: string
  }
}

/**
 * 登录页面组件。
 *
 * 已登录时自动跳转到 /overview。开发环境下预填默认账号并显示提示。
 * 登录成功后存储 token 与用户名并跳转。
 */
export default function Login() {
  const navigate = useNavigate()
  // 开发环境预填默认账号并提示；生产构建（DEV === false）不出现任何凭据
  const isDev = import.meta.env.DEV
  const [username, setUsername] = useState(isDev ? 'admin' : '')
  const [password, setPassword] = useState(isDev ? 'admin123' : '')
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(false)

  useEffect(() => {
    if (isAuthenticated()) {
      navigate('/overview', { replace: true })
    }
  }, [navigate])

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault()
    setError('')
    setLoading(true)

    try {
      const res = await fetch('/auth/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ username, password }),
      })

      if (!res.ok) {
        const body = await res.json()
        setError(body.message || '登录失败')
        return
      }

      const data: LoginResponse = await res.json()
      setToken(data.token)
      saveUsername(data.user.username)
      navigate('/overview', { replace: true })
    } catch {
      setError('网络错误，请检查服务是否运行')
    } finally {
      setLoading(false)
    }
  }

  return (
    <div style={styles.container}>
      <div style={styles.card}>
        <h1 style={styles.title}>EdgeLoop Admin</h1>
        <p style={styles.subtitle}>系统管理后台</p>
        <form onSubmit={handleSubmit} style={styles.form}>
          <div style={styles.field}>
            <label htmlFor="username" style={styles.label}>用户名</label>
            <input
              id="username"
              type="text"
              value={username}
              onChange={(e) => setUsername(e.target.value)}
              style={styles.input}
              autoFocus
              disabled={loading}
            />
          </div>
          <div style={styles.field}>
            <label htmlFor="password" style={styles.label}>密码</label>
            <input
              id="password"
              type="password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              style={styles.input}
              disabled={loading}
            />
          </div>
          {error && <div style={styles.error}>{error}</div>}
          <button type="submit" style={styles.button} disabled={loading}>
            {loading ? '登录中...' : '登录'}
          </button>
        </form>
        {isDev && (
          <div style={styles.hint}>开发环境默认账号：admin / admin123</div>
        )}
      </div>
    </div>
  )
}

const styles: Record<string, React.CSSProperties> = {
  container: {
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
    minHeight: '100vh',
    backgroundColor: '#f5f5f5',
  },
  card: {
    backgroundColor: '#fff',
    padding: '40px',
    borderRadius: '8px',
    boxShadow: '0 2px 8px rgba(0,0,0,0.1)',
    width: '360px',
  },
  title: {
    fontSize: '24px',
    fontWeight: 600,
    margin: '0 0 4px',
    textAlign: 'center',
  },
  subtitle: {
    fontSize: '14px',
    color: '#999',
    margin: '0 0 24px',
    textAlign: 'center',
  },
  form: {
    display: 'flex',
    flexDirection: 'column',
    gap: '16px',
  },
  field: {
    display: 'flex',
    flexDirection: 'column',
    gap: '4px',
  },
  label: {
    fontSize: '14px',
    fontWeight: 500,
  },
  input: {
    padding: '8px 12px',
    fontSize: '14px',
    border: '1px solid #d9d9d9',
    borderRadius: '4px',
    outline: 'none',
  },
  button: {
    padding: '10px',
    fontSize: '16px',
    fontWeight: 500,
    backgroundColor: '#1677ff',
    color: '#fff',
    border: 'none',
    borderRadius: '4px',
    cursor: 'pointer',
    marginTop: '8px',
  },
  error: {
    color: '#ff4d4f',
    fontSize: '14px',
    textAlign: 'center',
  },
  hint: {
    marginTop: '16px',
    fontSize: '12px',
    color: '#999',
    textAlign: 'center',
  },
}
