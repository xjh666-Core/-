import request from './request'

/** 首页经营看板：项目、任务、风险、近期节点与审批待办聚合 */
export function fetchDashboard() {
  return request.get('/dashboard/overview')
}
