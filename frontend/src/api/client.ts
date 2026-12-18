import axios from 'axios'
import { getToken, clearToken } from './token'

// 后端错误码的兜底中文文案(detail 缺失时使用)
const FALLBACK_MESSAGES: Record<number, string> = {
  400: '请求参数有误',
  401: '未登录或登录已过期,请重新登录',
  404: '资源不存在',
  429: '请求过于频繁,请稍后再试',
  500: '服务器内部错误',
  502: 'AI 服务返回错误,请重试',
  504: 'AI 服务响应超时,请重试',
}

// BASE_URL 为 vite base:根路径部署时是 '/',子路径部署时是 '/resume-greeter/'
// 拼接后 API 请求与 401 跳转都挂在同一前缀下,nginx 统一反代即可
const BASE = import.meta.env.BASE_URL

export const api = axios.create({
  baseURL: BASE + 'api',
  timeout: 30000,
})

api.interceptors.request.use((config) => {
  const token = getToken()
  if (token) {
    config.headers.Authorization = `Bearer ${token}`
  }
  return config
})

api.interceptors.response.use(
  (response) => response,
  (error) => {
    const status = error?.response?.status
    // 401:token 失效,清掉并回登录页(路径带部署前缀)
    const loginPath = BASE + 'login'
    if (status === 401 && getToken() && !location.pathname.startsWith(loginPath)) {
      clearToken()
      location.href = loginPath
    }
    const detail = error?.response?.data?.detail
    error.friendlyMessage =
      detail || FALLBACK_MESSAGES[status as number] || '网络异常,请稍后重试'
    return Promise.reject(error)
  },
)

/** 从拦截器处理过的错误里取出可直接展示的中文消息 */
export function errMsg(e: unknown): string {
  const anyErr = e as { friendlyMessage?: string; message?: string }
  return anyErr?.friendlyMessage || anyErr?.message || '操作失败,请重试'
}
