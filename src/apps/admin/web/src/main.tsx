import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { HashRouter, Routes, Route, Navigate } from 'react-router-dom'
import { isAuthenticated } from './auth/token'
import App from './App'
import Login from './pages/Login'
import './index.css'

const root = document.getElementById('root')
if (!root) throw new Error('Root element not found')

/**
 * 认证守卫 — 未登录时重定向到 /login。
 */
function AuthGuard({ children }: { children: React.ReactNode }) {
  if (!isAuthenticated()) {
    return <Navigate to="/login" replace />
  }
  return <>{children}</>
}

createRoot(root).render(
  <StrictMode>
    <HashRouter>
      <Routes>
        <Route path="/login" element={<Login />} />
        <Route
          path="/*"
          element={
            <AuthGuard>
              <App />
            </AuthGuard>
          }
        />
      </Routes>
    </HashRouter>
  </StrictMode>,
)
