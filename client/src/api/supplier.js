import request from './request'

// ---------- 供应商档案 ----------
export function fetchSuppliers(params) {
  return request.get('/suppliers', { params })
}

export function createSupplier(data) {
  return request.post('/suppliers', data)
}

export function updateSupplier(supplierId, data) {
  return request.put(`/suppliers/${supplierId}`, data)
}
