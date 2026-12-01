import request from './request'

/** 系统概览：用户、角色、部门与权限规模 */
export const fetchSystemOverview = () => request.get('/system/overview')

/** 用户分页列表 */
export const fetchSystemUsers = (params) => request.get('/system/users', { params })

/** 用户表单下拉：部门与角色 */
export const fetchSystemOptions = () => request.get('/system/options')

/** 角色与菜单权限矩阵 */
export const fetchSystemRoles = () => request.get('/system/roles')

/** 部门与在岗成员 */
export const fetchSystemDepartments = () => request.get('/system/departments')

/** 新增账号 */
export const createSystemUser = (data) => request.post('/system/users', data)

/** 编辑账号资料、角色与主部门 */
export const updateSystemUser = (id, data) => request.put(`/system/users/${id}`, data)

/** 启用 / 停用账号 */
export const updateSystemUserStatus = (id, status) =>
  request.put(`/system/users/${id}/status`, { status })

/** 重置账号密码 */
export const resetSystemUserPassword = (id, data) =>
  request.post(`/system/users/${id}/reset-password`, data)
