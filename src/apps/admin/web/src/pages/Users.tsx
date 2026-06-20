import { useState, useEffect, useCallback, type FormEvent } from 'react'
import { authHeaders } from '../auth/token'

interface UserData {
  id: string
  username: string
  displayName: string | null
  role: string
  email: string | null
  isActive: boolean
  createdAt: string
  updatedAt: string
  lastLoginAt: string | null
}

interface UsersListResponse {
  users: UserData[]
}

/**
 * 用户管理页面（仅 admin 角色可访问）。
 *
 * 提供用户列表查看、新建、编辑（角色/启用状态）、删除功能。
 */
export default function Users() {
  const [users, setUsers] = useState<UserData[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  // 新建/编辑表单
  const [showForm, setShowForm] = useState(false)
  const [editingUser, setEditingUser] = useState<UserData | null>(null)
  const [formUsername, setFormUsername] = useState('')
  const [formPassword, setFormPassword] = useState('')
  const [formRole, setFormRole] = useState('trader')
  const [formDisplayName, setFormDisplayName] = useState('')
  const [formError, setFormError] = useState('')
  const [formSubmitting, setFormSubmitting] = useState(false)

  const fetchUsers = useCallback(async () => {
    setLoading(true)
    try {
      const res = await fetch('/admin/users', {
        headers: authHeaders(),
      })
      if (!res.ok) throw new Error('获取用户列表失败')
      const data: UsersListResponse = await res.json()
      setUsers(data.users)
    } catch (err) {
      setError(err instanceof Error ? err.message : '未知错误')
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    fetchUsers()
  }, [fetchUsers])

  const openCreateForm = () => {
    setEditingUser(null)
    setFormUsername('')
    setFormPassword('')
    setFormRole('trader')
    setFormDisplayName('')
    setFormError('')
    setShowForm(true)
  }

  const openEditForm = (user: UserData) => {
    setEditingUser(user)
    setFormUsername(user.username)
    setFormPassword('')
    setFormRole(user.role)
    setFormDisplayName(user.displayName ?? '')
    setFormError('')
    setShowForm(true)
  }

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault()
    setFormError('')
    setFormSubmitting(true)

    try {
      if (editingUser) {
        // 更新用户
        const res = await fetch(`/admin/users/${editingUser.id}`, {
          method: 'PUT',
          headers: { 'Content-Type': 'application/json', ...authHeaders() },
          body: JSON.stringify({
            role: formRole,
            displayName: formDisplayName || null,
            isActive: true,
          }),
        })
        if (!res.ok) {
          const body = await res.json()
          throw new Error(body.message || '更新失败')
        }
      } else {
        // 创建用户
        if (!formPassword) {
          setFormError('密码不能为空')
          setFormSubmitting(false)
          return
        }
        const res = await fetch('/admin/users', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', ...authHeaders() },
          body: JSON.stringify({
            username: formUsername,
            password: formPassword,
            role: formRole,
            displayName: formDisplayName || undefined,
          }),
        })
        if (!res.ok) {
          const body = await res.json()
          throw new Error(body.message || '创建失败')
        }
      }
      setShowForm(false)
      fetchUsers()
    } catch (err) {
      setFormError(err instanceof Error ? err.message : '操作失败')
    } finally {
      setFormSubmitting(false)
    }
  }

  const handleDelete = async (user: UserData) => {
    if (!window.confirm(`确认删除用户 "${user.username}"？`)) return
    try {
      const res = await fetch(`/admin/users/${user.id}`, {
        method: 'DELETE',
        headers: authHeaders(),
      })
      if (!res.ok) throw new Error('删除失败')
      fetchUsers()
    } catch (err) {
      alert(err instanceof Error ? err.message : '删除失败')
    }
  }

  const toggleActive = async (user: UserData) => {
    try {
      const res = await fetch(`/admin/users/${user.id}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json', ...authHeaders() },
        body: JSON.stringify({ isActive: !user.isActive }),
      })
      if (!res.ok) throw new Error('操作失败')
      fetchUsers()
    } catch (err) {
      alert(err instanceof Error ? err.message : '操作失败')
    }
  }

  if (loading) return <div style={{ padding: 20 }}>加载中...</div>
  if (error) return <div style={{ padding: 20, color: 'red' }}>{error}</div>

  return (
    <div style={{ padding: 20 }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 16 }}>
        <h2 style={{ margin: 0 }}>用户管理</h2>
        <button onClick={openCreateForm} style={styles.primaryBtn}>
          新建用户
        </button>
      </div>

      <table style={styles.table}>
        <thead>
          <tr>
            <th style={styles.th}>用户名</th>
            <th style={styles.th}>角色</th>
            <th style={styles.th}>状态</th>
            <th style={styles.th}>最后登录</th>
            <th style={styles.th}>操作</th>
          </tr>
        </thead>
        <tbody>
          {users.map((u) => (
            <tr key={u.id} style={{ opacity: u.isActive ? 1 : 0.5 }}>
              <td style={styles.td}>
                {u.displayName ? `${u.displayName} (${u.username})` : u.username}
              </td>
              <td style={styles.td}>
                <span style={roleBadgeStyle(u.role)}>{u.role}</span>
              </td>
              <td style={styles.td}>
                {u.isActive ? '✅ 启用' : '⛔ 禁用'}
              </td>
              <td style={styles.td}>
                {u.lastLoginAt ? new Date(u.lastLoginAt).toLocaleString() : '从未登录'}
              </td>
              <td style={styles.td}>
                <button onClick={() => openEditForm(u)} style={styles.linkBtn}>编辑</button>
                <button onClick={() => toggleActive(u)} style={styles.linkBtn}>
                  {u.isActive ? '禁用' : '启用'}
                </button>
                <button onClick={() => handleDelete(u)} style={{ ...styles.linkBtn, color: '#ff4d4f' }}>
                  删除
                </button>
              </td>
            </tr>
          ))}
          {users.length === 0 && (
            <tr><td colSpan={5} style={{ ...styles.td, textAlign: 'center', color: '#999' }}>暂无用户</td></tr>
          )}
        </tbody>
      </table>

      {showForm && (
        <div style={styles.modal}>
          <div style={styles.modalCard}>
            <h3>{editingUser ? '编辑用户' : '新建用户'}</h3>
            <form onSubmit={handleSubmit}>
              <div style={styles.field}>
                <label>用户名</label>
                <input
                  value={formUsername}
                  onChange={(e) => setFormUsername(e.target.value)}
                  disabled={!!editingUser}
                  style={styles.input}
                  required
                />
              </div>
              <div style={styles.field}>
                <label>密码{editingUser ? '（留空不修改）' : ''}</label>
                <input
                  type="password"
                  value={formPassword}
                  onChange={(e) => setFormPassword(e.target.value)}
                  style={styles.input}
                  required={!editingUser}
                />
              </div>
              <div style={styles.field}>
                <label>角色</label>
                <select value={formRole} onChange={(e) => setFormRole(e.target.value)} style={styles.input}>
                  <option value="admin">admin</option>
                  <option value="trader">trader</option>
                  <option value="analyst">analyst</option>
                  <option value="user">user</option>
                </select>
              </div>
              <div style={styles.field}>
                <label>显示名称</label>
                <input
                  value={formDisplayName}
                  onChange={(e) => setFormDisplayName(e.target.value)}
                  style={styles.input}
                />
              </div>
              {formError && <div style={{ color: '#ff4d4f', marginBottom: 8 }}>{formError}</div>}
              <div style={{ display: 'flex', gap: 8, marginTop: 16 }}>
                <button type="submit" style={styles.primaryBtn} disabled={formSubmitting}>
                  {formSubmitting ? '提交中...' : '保存'}
                </button>
                <button
                  type="button"
                  onClick={() => setShowForm(false)}
                  style={styles.secondaryBtn}
                >
                  取消
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  )
}

function roleBadgeStyle(role: string): React.CSSProperties {
  const colors: Record<string, string> = {
    admin: '#ff4d4f',
    trader: '#1677ff',
    analyst: '#52c41a',
    user: '#999',
  }
  return {
    display: 'inline-block',
    padding: '2px 8px',
    borderRadius: 4,
    fontSize: 12,
    fontWeight: 500,
    color: '#fff',
    backgroundColor: colors[role] || '#999',
  }
}

const styles: Record<string, React.CSSProperties> = {
  table: {
    width: '100%',
    borderCollapse: 'collapse',
    backgroundColor: '#fff',
    borderRadius: 8,
    overflow: 'hidden',
  },
  th: {
    textAlign: 'left',
    padding: '12px 16px',
    borderBottom: '2px solid #f0f0f0',
    fontSize: 14,
    fontWeight: 600,
    backgroundColor: '#fafafa',
  },
  td: {
    padding: '10px 16px',
    borderBottom: '1px solid #f0f0f0',
    fontSize: 14,
  },
  primaryBtn: {
    padding: '8px 16px',
    backgroundColor: '#1677ff',
    color: '#fff',
    border: 'none',
    borderRadius: 4,
    cursor: 'pointer',
    fontSize: 14,
  },
  secondaryBtn: {
    padding: '8px 16px',
    backgroundColor: '#fff',
    color: '#333',
    border: '1px solid #d9d9d9',
    borderRadius: 4,
    cursor: 'pointer',
    fontSize: 14,
  },
  linkBtn: {
    background: 'none',
    border: 'none',
    color: '#1677ff',
    cursor: 'pointer',
    fontSize: 13,
    marginRight: 8,
    padding: 0,
  },
  field: {
    display: 'flex',
    flexDirection: 'column' as const,
    gap: 4,
    marginBottom: 12,
  },
  input: {
    padding: '6px 10px',
    border: '1px solid #d9d9d9',
    borderRadius: 4,
    fontSize: 14,
  },
  modal: {
    position: 'fixed' as const,
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    backgroundColor: 'rgba(0,0,0,0.45)',
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
    zIndex: 1000,
  },
  modalCard: {
    backgroundColor: '#fff',
    padding: 24,
    borderRadius: 8,
    width: 400,
    maxWidth: '90vw',
  },
}
