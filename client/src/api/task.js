import request from './request'

/** 任务管理接口：后端路由见 server/src/routes/tasks.js */
export function fetchTaskStats() {
  return request.get('/tasks/stats')
}

export function fetchTaskMeta() {
  return request.get('/tasks/meta')
}

export function fetchTasks(params) {
  return request.get('/tasks', { params })
}

export function fetchTaskDetail(id) {
  return request.get(`/tasks/${id}`)
}

export function createTask(data) {
  return request.post('/tasks', data)
}

export function updateTask(id, data) {
  return request.put(`/tasks/${id}`, data)
}

export function taskAction(id, data) {
  return request.post(`/tasks/${id}/action`, data)
}

export function deleteTask(id) {
  return request.delete(`/tasks/${id}`)
}
