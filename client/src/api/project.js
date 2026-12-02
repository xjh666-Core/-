import request from './request'

/** 项目相关接口：后端路由见 server/src/routes/projects.js */
export function fetchProjects(params) {
  return request.get('/projects', { params })
}

export function fetchProjectStats() {
  return request.get('/projects/stats')
}

export function fetchProjectDetail(id) {
  return request.get(`/projects/${id}`)
}

export function createProject(data) {
  return request.post('/projects', data)
}

// ---------- 项目主档：编辑、状态流转、成员维护 ----------
export function updateProject(projectId, data) {
  return request.put(`/projects/${projectId}`, data)
}

export function updateProjectStatus(projectId, status) {
  return request.put(`/projects/${projectId}/status`, { status })
}

export function fetchProjectMemberOptions(projectId) {
  return request.get(`/projects/${projectId}/member-options`)
}

export function createProjectMember(projectId, data) {
  return request.post(`/projects/${projectId}/members`, data)
}

export function updateProjectMember(projectId, memberId, data) {
  return request.put(`/projects/${projectId}/members/${memberId}`, data)
}

export function removeProjectMember(projectId, memberId) {
  return request.delete(`/projects/${projectId}/members/${memberId}`)
}

// ---------- 问题闭环：登记、指派、处理、验证、关闭 ----------
export function createProjectIssue(projectId, data) {
  return request.post(`/projects/${projectId}/issues`, data)
}

export function updateProjectIssue(projectId, issueId, data) {
  return request.put(`/projects/${projectId}/issues/${issueId}`, data)
}

// ---------- CA 成本分析：草稿 → 提交 → 审批 / 驳回 ----------
export function createCostAnalysis(projectId, data) {
  return request.post(`/projects/${projectId}/cost-analyses`, data)
}

export function updateCostAnalysis(projectId, costId, data) {
  return request.put(`/projects/${projectId}/cost-analyses/${costId}`, data)
}

export function submitCostAnalysis(projectId, costId) {
  return request.post(`/projects/${projectId}/cost-analyses/${costId}/submit`)
}

export function approveCostAnalysis(projectId, costId) {
  return request.post(`/projects/${projectId}/cost-analyses/${costId}/approve`)
}

export function rejectCostAnalysis(projectId, costId, reason) {
  return request.post(`/projects/${projectId}/cost-analyses/${costId}/reject`, { reason })
}

// ---------- 生产通知单：草稿 → 下发 → 执行 → 完成 ----------
export function createProductionNotice(projectId, data) {
  return request.post(`/projects/${projectId}/production-notices`, data)
}

export function updateProductionNotice(projectId, noticeId, data) {
  return request.put(`/projects/${projectId}/production-notices/${noticeId}`, data)
}

export function productionNoticeAction(projectId, noticeId, action, data) {
  return request.post(`/projects/${projectId}/production-notices/${noticeId}/${action}`, data)
}

// ---------- BOM：草稿 → 发布 ----------
export function createBom(projectId, data) {
  return request.post(`/projects/${projectId}/bom`, data)
}

export function updateBom(projectId, bomId, data) {
  return request.put(`/projects/${projectId}/bom/${bomId}`, data)
}

export function releaseBom(projectId, bomId) {
  return request.post(`/projects/${projectId}/bom/${bomId}/release`)
}

// ---------- 采购申请：草稿 → 提交 → 审批 / 驳回 / 取消 ----------
export function createRequisition(projectId, data) {
  return request.post(`/projects/${projectId}/purchase-requisitions`, data)
}

export function updateRequisition(projectId, reqId, data) {
  return request.put(`/projects/${projectId}/purchase-requisitions/${reqId}`, data)
}

export function submitRequisition(projectId, reqId) {
  return request.post(`/projects/${projectId}/purchase-requisitions/${reqId}/submit`)
}

export function approveRequisition(projectId, reqId) {
  return request.post(`/projects/${projectId}/purchase-requisitions/${reqId}/approve`)
}

export function rejectRequisition(projectId, reqId, reason) {
  return request.post(`/projects/${projectId}/purchase-requisitions/${reqId}/reject`, { reason })
}

export function cancelRequisition(projectId, reqId) {
  return request.post(`/projects/${projectId}/purchase-requisitions/${reqId}/cancel`)
}

// ---------- 采购订单：物控下单 → 按行收货（自动生成 IQC） ----------
export function issuePurchaseOrder(projectId, poId) {
  return request.post(`/projects/${projectId}/purchase-orders/${poId}/issue`)
}

export function receivePurchaseOrder(projectId, poId, items) {
  return request.post(`/projects/${projectId}/purchase-orders/${poId}/receive`, { items })
}

export function cancelPurchaseOrder(projectId, poId) {
  return request.post(`/projects/${projectId}/purchase-orders/${poId}/cancel`)
}

// ---------- 来料检验：待检 → 品质判定 → 生成入库单 ----------
export function submitInspection(projectId, inspectionId, data) {
  return request.post(`/projects/${projectId}/inspections/${inspectionId}/submit`, data)
}

// ---------- 外购入库：待确认 → 仓库确认 ----------
export function confirmStockIn(projectId, stockInId) {
  return request.post(`/projects/${projectId}/stock-ins/${stockInId}/confirm`)
}

// ---------- 领料出库：按已发布 BOM 建单 → 仓库确认 ----------
export function createMaterialIssue(projectId, data) {
  return request.post(`/projects/${projectId}/material-issues`, data)
}

export function confirmMaterialIssue(projectId, issueId) {
  return request.post(`/projects/${projectId}/material-issues/${issueId}/confirm`)
}

export function cancelMaterialIssue(projectId, issueId) {
  return request.post(`/projects/${projectId}/material-issues/${issueId}/cancel`)
}

// ---------- 生产执行与出货：装配 → 调试 → OQC → 出货 ----------
export function productionExecutionAction(projectId, executionId, action, data) {
  return request.post(`/projects/${projectId}/executions/${executionId}/action`, { action, ...data })
}

export function submitOqcInspection(projectId, oqcId, data) {
  return request.post(`/projects/${projectId}/oqc-inspections/${oqcId}/submit`, data)
}

export function confirmShipment(projectId, shipmentId, data) {
  return request.post(`/projects/${projectId}/shipments/${shipmentId}/confirm`, data)
}

export function cancelShipment(projectId, shipmentId) {
  return request.post(`/projects/${projectId}/shipments/${shipmentId}/cancel`)
}

// ---------- 报关单证与客户签收 ----------
export function updateCustomsDeclaration(projectId, declarationId, data) {
  return request.put(`/projects/${projectId}/customs-declarations/${declarationId}`, data)
}

export function setCustomsDocumentStatus(projectId, declarationId, documentId, status) {
  return request.post(`/projects/${projectId}/customs-declarations/${declarationId}/documents/${documentId}/status`, { status })
}

export function submitCustomsDeclaration(projectId, declarationId, data = {}) {
  return request.post(`/projects/${projectId}/customs-declarations/${declarationId}/submit`, data)
}

export function releaseCustomsDeclaration(projectId, declarationId, data = {}) {
  return request.post(`/projects/${projectId}/customs-declarations/${declarationId}/release`, data)
}

export function exemptCustomsDeclaration(projectId, declarationId, data = {}) {
  return request.post(`/projects/${projectId}/customs-declarations/${declarationId}/exempt`, data)
}

export function signCustomerAcceptance(projectId, acceptanceId, data) {
  return request.post(`/projects/${projectId}/customer-acceptances/${acceptanceId}/sign`, data)
}

// ---------- 到货现场调试 / 正式验收批次 ----------
export function fetchArrivalRecords(projectId) {
  return request.get(`/projects/${projectId}/arrival-records`)
}

export function arrivalRecordAction(projectId, arrivalId, action, data = {}) {
  return request.post(`/projects/${projectId}/arrival-records/${arrivalId}/action`, { action, ...data })
}

export function fetchAcceptanceBatches(projectId) {
  return request.get(`/projects/${projectId}/acceptance-batches`)
}

export function createAcceptanceBatch(projectId, data) {
  return request.post(`/projects/${projectId}/acceptance-batches`, data)
}

export function updateAcceptanceBatch(projectId, batchId, data) {
  return request.put(`/projects/${projectId}/acceptance-batches/${batchId}`, data)
}

export function confirmAcceptanceBatch(projectId, batchId, data) {
  return request.post(`/projects/${projectId}/acceptance-batches/${batchId}/confirm`, data)
}

export function cancelAcceptanceBatch(projectId, batchId, data = {}) {
  return request.post(`/projects/${projectId}/acceptance-batches/${batchId}/cancel`, data)
}

// ---------- 开票 / 回款 / 财务汇总 ----------
export function fetchInvoices(projectId) {
  return request.get(`/projects/${projectId}/invoices`)
}

export function createInvoice(projectId, data) {
  return request.post(`/projects/${projectId}/invoices`, data)
}

export function updateInvoice(projectId, invoiceId, data) {
  return request.put(`/projects/${projectId}/invoices/${invoiceId}`, data)
}

export function issueInvoice(projectId, invoiceId, data) {
  return request.post(`/projects/${projectId}/invoices/${invoiceId}/issue`, data)
}

export function cancelInvoice(projectId, invoiceId, data = {}) {
  return request.post(`/projects/${projectId}/invoices/${invoiceId}/cancel`, data)
}

export function fetchPaymentReceipts(projectId) {
  return request.get(`/projects/${projectId}/payment-receipts`)
}

export function createPaymentReceipt(projectId, data) {
  return request.post(`/projects/${projectId}/payment-receipts`, data)
}

export function cancelPaymentReceipt(projectId, receiptId, data = {}) {
  return request.post(`/projects/${projectId}/payment-receipts/${receiptId}/cancel`, data)
}

export function fetchFinanceSummary(projectId) {
  return request.get(`/projects/${projectId}/finance-summary`)
}

export function fetchProjectAttachments(projectId) {
  return request.get(`/projects/${projectId}/attachments`)
}

export function fetchProjectProgress(params = {}) {
  return request.get('/projects/progress', { params })
}

export function uploadProjectAttachment(projectId, file, onUploadProgress) {
  const formData = new FormData()
  formData.append('file', file)
  return request.post(`/projects/${projectId}/attachments`, formData, {
    headers: { 'Content-Type': 'multipart/form-data' },
    timeout: 300000, // 增加到 5 分钟，防止大文件超时
    onUploadProgress,
  })
}

export function deleteProjectAttachment(projectId, filename) {
  return request.delete(`/projects/${projectId}/attachments/${encodeURIComponent(filename)}`)
}

export function downloadProjectAttachment(projectId, filename) {
  return request.get(`/projects/${projectId}/attachments/${encodeURIComponent(filename)}/download`, {
    responseType: 'blob',
    timeout: 60000,
  })
}

// ---------- 项目导入与模板下载 ----------
export function importProjects(file) {
  const formData = new FormData()
  formData.append('file', file)
  return request.post('/projects/import', formData, {
    headers: { 'Content-Type': 'multipart/form-data' },
    timeout: 300000,
  })
}

export function downloadTemplate() {
  return request.get('/projects/template', {
    responseType: 'blob',
    timeout: 60000,
  })
}
