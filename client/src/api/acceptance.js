import request from './request'

export function fetchAcceptanceOverview() {
  return request.get('/acceptance/overview')
}

/** 客户签收登记：result=ACCEPTED|CONDITIONAL|REJECTED */
export function signCustomerAcceptance(projectId, acceptanceId, data) {
  return request.post(`/projects/${projectId}/customer-acceptances/${acceptanceId}/sign`, data)
}
