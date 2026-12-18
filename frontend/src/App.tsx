import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom'
import type { ReactNode } from 'react'
import { Spin } from 'antd'
import { AuthProvider, useAuth } from './auth/AuthContext'
import AppLayout from './components/AppLayout'
import Login from './pages/Login'
import Generate from './pages/Generate'
import Resumes from './pages/Resumes'
import History from './pages/History'

/** 路由守卫:未登录跳 /login;会话恢复中显示 loading 避免闪烁 */
function RequireAuth({ children }: { children: ReactNode }) {
  const { token, initializing } = useAuth()
  if (initializing) {
    return (
      <div style={{ display: 'flex', justifyContent: 'center', paddingTop: 120 }}>
        <Spin size="large" tip="加载中...">
          <div style={{ width: 200, height: 100 }} />
        </Spin>
      </div>
    )
  }
  if (!token) {
    return <Navigate to="/login" replace />
  }
  return children
}

export default function App() {
  return (
    <AuthProvider>
      {/* basename 取 vite 的 base:子路径部署(/resume-greeter/)时路由自动挂在该前缀下 */}
      <BrowserRouter basename={import.meta.env.BASE_URL}>
        <Routes>
          <Route path="/login" element={<Login />} />
          <Route
            element={
              <RequireAuth>
                <AppLayout />
              </RequireAuth>
            }
          >
            <Route path="/" element={<Generate />} />
            <Route path="/resumes" element={<Resumes />} />
            <Route path="/history" element={<History />} />
          </Route>
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </BrowserRouter>
    </AuthProvider>
  )
}
