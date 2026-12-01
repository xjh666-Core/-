import request from './request'

/** 顶栏全局搜索：项目、任务、客户、问题 */
export const fetchGlobalSearch = (keyword) => request.get('/search', { params: { keyword } })

/** 顶栏通知汇总：审批待办、我的任务与问题、临期项目 */
export const fetchNotifications = () => request.get('/notifications')
