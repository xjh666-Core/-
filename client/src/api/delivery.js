import request from './request'

export function fetchDeliveryOverview() {
  return request.get('/delivery/overview')
}
