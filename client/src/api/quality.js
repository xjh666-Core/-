import request from './request'

/** 跨项目质量与检验只读聚合 */
export function fetchQualityOverview() {
  return request.get('/quality/overview')
}
