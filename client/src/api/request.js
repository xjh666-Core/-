import axios from 'axios'
import { message } from 'antd'
import { getToken, clearAuth } from '@/utils/auth'

/**
 * 统一请求实例
 * - 后端约定返回 { code, message, data }，code === 0 表示成功
 * - 请求头自动携带 JWT
 */
const request = axios.create({
  baseURL: '/api',
  timeout: 15000,
})

request.interceptors.request.use((config) => {
  const token = getToken()
  if (token) config.headers.Authorization = `Bearer ${token}`
  return config
})

request.interceptors.response.use(
  (response) => {
    const body = response.data
    if (body && typeof body.code !== 'undefined') {
      if (body.code === 0) return body.data
      message.error(body.message || '请求失败')
      return Promise.reject(body)
    }
    return body
  },
  (error) => {
    const status = error.response?.status
    const msg = error.response?.data?.message || error.message || '网络异常'

    // 登录态失效：清理本地凭证并回到登录页（登录页自身的 401 只提示不跳转）
    if (status === 401 && !location.pathname.startsWith('/login')) {
      clearAuth()
      message.error('登录已过期，请重新登录')
      location.replace('/login')
      return Promise.reject(error)
    }

    message.error(msg)
    return Promise.reject(error)
  },
)

export default request
