import request from './request'

export function login(data) {
  return request.post('/auth/login', data)
}

export function fetchProfile() {
  return request.get('/auth/profile')
}

export function fetchOrganization() {
  return request.get('/auth/organization')
}

export function updateProfile(data) {
  return request.put('/auth/profile', data)
}

export function logout() {
  return request.post('/auth/logout')
}

export function changePassword(data) {
  return request.put('/auth/password', data)
}
