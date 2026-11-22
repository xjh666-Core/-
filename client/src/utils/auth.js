const TOKEN_KEY = 'pd_token'
const USER_KEY = 'pd_user'
const PERM_KEY = 'pd_permissions'

export const getToken = () => localStorage.getItem(TOKEN_KEY)

export function setAuth({ token, user, permissions }) {
  if (token) localStorage.setItem(TOKEN_KEY, token)
  if (user) localStorage.setItem(USER_KEY, JSON.stringify(user))
  if (permissions) localStorage.setItem(PERM_KEY, JSON.stringify(permissions))
}

export function getUser() {
  try {
    return JSON.parse(localStorage.getItem(USER_KEY) || 'null')
  } catch {
    return null
  }
}

export function getPermissions() {
  try {
    return JSON.parse(localStorage.getItem(PERM_KEY) || '[]')
  } catch {
    return []
  }
}

export function hasPermission(code) {
  return getPermissions().includes(code)
}

/** 是否拥有任一角色编码：登录接口返回的 user.roles[].roleCode */
export function hasRole(...codes) {
  const roles = getUser()?.roles || []
  return roles.some((r) => codes.includes(r.roleCode || r.role_code))
}

export function clearAuth() {
  localStorage.removeItem(TOKEN_KEY)
  localStorage.removeItem(USER_KEY)
  localStorage.removeItem(PERM_KEY)
}
