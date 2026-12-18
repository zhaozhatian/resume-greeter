import { createContext, useContext, useEffect, useState } from 'react'
import type { ReactNode } from 'react'
import { fetchMe } from '../api/auth'
import { getToken, clearToken, setToken as saveToken } from '../api/token'
import type { User } from '../types'

interface AuthState {
  token: string | null
  user: User | null
  /** 会话恢复中(刷新后 /me 校验),路由守卫据此避免误跳登录页 */
  initializing: boolean
  login: (token: string, user: User) => void
  logout: () => void
}

const AuthContext = createContext<AuthState>({
  token: null,
  user: null,
  initializing: true,
  login: () => undefined,
  logout: () => undefined,
})

export function AuthProvider({ children }: { children: ReactNode }) {
  const [token, setTokenState] = useState<string | null>(getToken())
  const [user, setUser] = useState<User | null>(null)
  const [initializing, setInitializing] = useState<boolean>(true)

  useEffect(() => {
    const t = getToken()
    if (!t) {
      setInitializing(false)
      return
    }
    // 刷新页面:用已有 token 恢复会话
    fetchMe()
      .then((u) => setUser(u))
      .catch(() => {
        clearToken()
        setTokenState(null)
      })
      .finally(() => setInitializing(false))
  }, [])

  const login = (newToken: string, newUser: User) => {
    saveToken(newToken)
    setTokenState(newToken)
    setUser(newUser)
  }

  const logout = () => {
    clearToken()
    setTokenState(null)
    setUser(null)
  }

  return (
    <AuthContext.Provider value={{ token, user, initializing, login, logout }}>
      {children}
    </AuthContext.Provider>
  )
}

// eslint-disable-next-line react-refresh/only-export-components
export function useAuth(): AuthState {
  return useContext(AuthContext)
}
