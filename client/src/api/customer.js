import request from './request'

/** 客户下拉数据：新建项目时选择客户 */
export function fetchCustomers(params) {
  return request.get('/customers', { params })
}
