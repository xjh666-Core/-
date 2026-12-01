import request from './request'

/** 物料与采购跨项目汇总：后端路由见 server/src/routes/materialCenter.js */
export function fetchMaterialOverview() {
  return request.get('/material/overview')
}
