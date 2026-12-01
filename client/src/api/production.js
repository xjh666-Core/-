import request from './request'

/** 跨项目生产与出货只读聚合 */
export function fetchProductionOverview() {
  return request.get('/production/overview')
}
