import request from './request'

/** 项目相关接口：后端路由见 server/src/routes/projects.js */
export function fetchProjects(params) {
  return request.get('/projects', { params })
}

export function fetchProjectStats() {
  return request.get('/projects/stats')
}

export function fetchProjectDetail(id) {
  return request.get(`/projects/${id}`)
}

export function createProject(data) {
  return request.post('/projects', data)
}
