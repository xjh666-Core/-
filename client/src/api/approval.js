import request from './request'

/** 审批中心：待我审批 / 已办 / 我发起（当前覆盖 CA 成本分析） */
export function fetchApprovals(params) {
  return request.get('/approvals', { params })
}

export function fetchApprovalSummary() {
  return request.get('/approvals/summary')
}
