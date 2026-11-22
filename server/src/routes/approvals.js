const express = require('express')
const { Op } = require('sequelize')
const { ProjectCostAnalysis, PurchaseRequisition, Project, SysUser } = require('../models')
const { ok } = require('../utils/response')
const { requirePermission } = require('../middleware/permission')

const router = express.Router()

// 审批中心只对拥有「审批中心」菜单权限的角色开放
router.use(requirePermission('menu:approval'))

const APPROVER_ROLES = ['ADMIN', 'PROJECT_MANAGER']
const canApprove = (req) => (req.roles || []).some((r) => APPROVER_ROLES.includes(r.role_code))

const projectInclude = {
  model: Project,
  as: 'project',
  attributes: ['id', 'project_code', 'project_name'],
}

function mapCost(row) {
  const ca = row.toJSON ? row.toJSON() : row
  const project = ca.project || {}
  return {
    id: ca.id,
    type: 'COST',
    typeName: 'CA 成本分析',
    docNo: ca.cost_code,
    version: ca.version,
    status: ca.cost_status,
    amount: Number(ca.total_amount || 0),
    currency: ca.currency_code,
    projectId: project.id,
    projectCode: project.project_code,
    projectName: project.project_name,
    applicant: ca.preparer ? { id: ca.preparer.id, realName: ca.preparer.real_name } : null,
    approver: ca.approver ? { id: ca.approver.id, realName: ca.approver.real_name } : null,
    submittedAt: ca.submitted_at,
    approvedAt: ca.approved_at,
    createdAt: ca.created_at,
    updatedAt: ca.updated_at,
    remark: ca.remark,
  }
}

function mapRequisition(row) {
  const pr = row.toJSON ? row.toJSON() : row
  const project = pr.project || {}
  return {
    id: pr.id,
    type: 'PURCHASE',
    typeName: '采购申请',
    docNo: pr.req_code,
    version: pr.version,
    status: pr.req_status,
    amount: Number(pr.total_amount || 0),
    currency: pr.currency_code,
    projectId: project.id,
    projectCode: project.project_code,
    projectName: project.project_name,
    applicant: pr.requester ? { id: pr.requester.id, realName: pr.requester.real_name } : null,
    approver: pr.approver ? { id: pr.approver.id, realName: pr.approver.real_name } : null,
    submittedAt: pr.submitted_at,
    approvedAt: pr.approved_at,
    createdAt: pr.created_at,
    updatedAt: pr.updated_at,
    remark: pr.remark,
  }
}

function costWhere(tab, req) {
  if (tab === 'todo') return { cost_status: 'SUBMITTED' }
  if (tab === 'done') {
    return { cost_status: { [Op.in]: ['APPROVED', 'REJECTED'] }, approved_by: req.user.id }
  }
  return { [Op.or]: [{ prepared_by: req.user.id }, { submitted_by: req.user.id }] }
}

function reqWhere(tab, req) {
  if (tab === 'todo') return { req_status: 'SUBMITTED' }
  if (tab === 'done') {
    return { req_status: { [Op.in]: ['APPROVED', 'ORDERED', 'REJECTED'] }, approved_by: req.user.id }
  }
  return { requested_by: req.user.id }
}

/** 汇总：CA 与采购申请两类单据合并统计 */
router.get('/summary', async (req, res, next) => {
  try {
    const approver = canApprove(req)
    const [
      caPending,
      prPending,
      caApproved,
      prApproved,
      caRejected,
      prRejected,
      caMine,
      prMine,
      caPendingRows,
      prPendingRows,
      caRecent,
      prRecent,
    ] = await Promise.all([
      approver ? ProjectCostAnalysis.count({ where: { cost_status: 'SUBMITTED' } }) : 0,
      approver ? PurchaseRequisition.count({ where: { req_status: 'SUBMITTED' } }) : 0,
      ProjectCostAnalysis.count({ where: { cost_status: 'APPROVED', approved_by: req.user.id } }),
      PurchaseRequisition.count({ where: { req_status: { [Op.in]: ['APPROVED', 'ORDERED'] }, approved_by: req.user.id } }),
      ProjectCostAnalysis.count({ where: { cost_status: 'REJECTED', approved_by: req.user.id } }),
      PurchaseRequisition.count({ where: { req_status: 'REJECTED', approved_by: req.user.id } }),
      ProjectCostAnalysis.count({
        where: { [Op.or]: [{ prepared_by: req.user.id }, { submitted_by: req.user.id }] },
      }),
      PurchaseRequisition.count({ where: { requested_by: req.user.id } }),
      approver
        ? ProjectCostAnalysis.findAll({ attributes: ['total_amount'], where: { cost_status: 'SUBMITTED' }, raw: true })
        : [],
      approver
        ? PurchaseRequisition.findAll({ attributes: ['total_amount'], where: { req_status: 'SUBMITTED' }, raw: true })
        : [],
      ProjectCostAnalysis.findAll({
        attributes: ['submitted_at', 'approved_at'],
        where: { cost_status: 'APPROVED', approved_at: { [Op.ne]: null }, submitted_at: { [Op.ne]: null } },
        order: [['approved_at', 'DESC']],
        limit: 60,
        raw: true,
      }),
      PurchaseRequisition.findAll({
        attributes: ['submitted_at', 'approved_at'],
        where: {
          req_status: { [Op.in]: ['APPROVED', 'ORDERED'] },
          approved_at: { [Op.ne]: null },
          submitted_at: { [Op.ne]: null },
        },
        order: [['approved_at', 'DESC']],
        limit: 60,
        raw: true,
      }),
    ])

    const pending = caPending + prPending
    const pendingAmount =
      [...caPendingRows, ...prPendingRows].reduce((sum, r) => sum + Number(r.total_amount || 0), 0)
    const hours = [...caRecent, ...prRecent]
      .map((r) => (new Date(r.approved_at) - new Date(r.submitted_at)) / 3600000)
      .filter((h) => h >= 0)
    const avgHours = hours.length ? hours.reduce((a, b) => a + b, 0) / hours.length : 0
    const approvedMine = caApproved + prApproved
    const rejectedMine = caRejected + prRejected
    const submittedMine = caMine + prMine

    ok(res, {
      pending,
      approvedMine,
      rejectedMine,
      submittedMine,
      pendingAmount,
      avgHours: Number(avgHours.toFixed(1)),
      canApprove: approver,
      mix: { costPending: caPending, purchasePending: prPending },
      tabs: { todo: pending, done: approvedMine + rejectedMine, mine: submittedMine },
    })
  } catch (err) {
    next(err)
  }
})

/**
 * 审批列表：CA 成本分析 + 采购申请合并返回
 * tab=todo（待我审批） / done（我审批过的） / mine（我发起或编制的）
 */
router.get('/', async (req, res, next) => {
  try {
    const tab = ['todo', 'done', 'mine'].includes(req.query.tab) ? req.query.tab : 'todo'
    const page = Math.max(1, Number(req.query.page) || 1)
    const pageSize = Math.min(50, Math.max(1, Number(req.query.pageSize) || 10))
    const keyword = String(req.query.keyword || '').trim().toLowerCase()

    if (tab === 'todo' && !canApprove(req)) {
      return ok(res, {
        list: [],
        total: 0,
        page,
        pageSize,
        canApprove: false,
        hint: '当前账号没有审批权限，可到「我发起」查看自己提交的单据',
      })
    }

    const [costRows, reqRows] = await Promise.all([
      ProjectCostAnalysis.findAll({
        where: costWhere(tab, req),
        include: [
          projectInclude,
          { model: SysUser, as: 'preparer', attributes: ['id', 'real_name'] },
          { model: SysUser, as: 'approver', attributes: ['id', 'real_name'] },
        ],
        limit: 500,
      }),
      PurchaseRequisition.findAll({
        where: reqWhere(tab, req),
        include: [
          projectInclude,
          { model: SysUser, as: 'requester', attributes: ['id', 'real_name'] },
          { model: SysUser, as: 'approver', attributes: ['id', 'real_name'] },
        ],
        limit: 500,
      }),
    ])

    let list = [...costRows.map(mapCost), ...reqRows.map(mapRequisition)]
    if (keyword) {
      list = list.filter(
        (r) =>
          String(r.docNo || '').toLowerCase().includes(keyword) ||
          String(r.projectName || '').toLowerCase().includes(keyword) ||
          String(r.projectCode || '').toLowerCase().includes(keyword),
      )
    }

    // 按各 Tab 的关注时间排序：待办看提交时间，已办看审批时间，我发起看更新时间
    const sortField = tab === 'done' ? 'approvedAt' : tab === 'todo' ? 'submittedAt' : 'updatedAt'
    list.sort((a, b) => new Date(b[sortField] || 0) - new Date(a[sortField] || 0))

    const total = list.length
    const start = (page - 1) * pageSize
    ok(res, {
      list: list.slice(start, start + pageSize),
      total,
      page,
      pageSize,
      canApprove: canApprove(req),
    })
  } catch (err) {
    next(err)
  }
})

module.exports = router
