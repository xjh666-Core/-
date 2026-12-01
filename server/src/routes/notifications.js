const express = require('express')
const { Op } = require('sequelize')
const {
  Project,
  ProjectTask,
  ProjectIssue,
  ProjectCostAnalysis,
  PurchaseRequisition,
} = require('../models')
const { ok } = require('../utils/response')
const { loadPermissionCodes } = require('../utils/permissions')

const router = express.Router()

const APPROVER_ROLES = ['ADMIN', 'PROJECT_MANAGER']
const OPEN_TASK_STATUS = ['NOT_STARTED', 'IN_PROGRESS', 'BLOCKED']

function shortDate(value) {
  if (!value) return ''
  const d = new Date(value)
  if (Number.isNaN(d.getTime())) return String(value).slice(0, 10)
  return `${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}

/**
 * 顶栏通知汇总：审批待办、我的任务、我的问题、临期交付项目。
 * 全部由实时业务数据推导，不存在“已读”状态，因此每次打开都重新计算。
 */
router.get('/', async (req, res, next) => {
  try {
    const permissions = await loadPermissionCodes(req)
    const isApprover = (req.roles || []).some((r) => APPROVER_ROLES.includes(r.role_code))
    const today = new Date()
    const riskDate = new Date(today.getTime() + 7 * 24 * 60 * 60 * 1000)
    const riskDateText = riskDate.toISOString().slice(0, 10)

    const groups = []
    let total = 0

    if (permissions.includes('menu:approval') && isApprover) {
      const [caCount, prCount, caRows, prRows] = await Promise.all([
        ProjectCostAnalysis.count({ where: { cost_status: 'SUBMITTED' } }),
        PurchaseRequisition.count({ where: { req_status: 'SUBMITTED' } }),
        ProjectCostAnalysis.findAll({
          where: { cost_status: 'SUBMITTED' },
          attributes: ['id', 'project_id', 'cost_code', 'total_amount', 'submitted_at'],
          include: [{ model: Project, as: 'project', attributes: ['id', 'project_name'], required: false }],
          order: [['submitted_at', 'DESC']],
          limit: 3,
        }),
        PurchaseRequisition.findAll({
          where: { req_status: 'SUBMITTED' },
          attributes: ['id', 'project_id', 'req_code', 'total_amount', 'submitted_at'],
          include: [{ model: Project, as: 'project', attributes: ['id', 'project_name'], required: false }],
          order: [['submitted_at', 'DESC']],
          limit: 3,
        }),
      ])

      if (caCount + prCount > 0) {
        const items = [
          ...caRows.map((r) => ({
            id: `ca-${r.id}`,
            title: `CA 成本分析待审批 · ${r.cost_code}`,
            description: `${r.project?.project_name || '未知项目'} · 金额 ${Number(r.total_amount || 0).toLocaleString('zh-CN')} 元`,
            time: shortDate(r.submitted_at),
            path: '/approval',
          })),
          ...prRows.map((r) => ({
            id: `pr-${r.id}`,
            title: `采购申请待审批 · ${r.req_code}`,
            description: `${r.project?.project_name || '未知项目'} · 金额 ${Number(r.total_amount || 0).toLocaleString('zh-CN')} 元`,
            time: shortDate(r.submitted_at),
            path: '/approval',
          })),
        ].slice(0, 4)

        total += caCount + prCount
        groups.push({
          key: 'approval',
          title: '审批待办',
          tone: 'blue',
          count: caCount + prCount,
          items,
        })
      }
    }

    if (permissions.includes('menu:task')) {
      const [taskCount, taskRows] = await Promise.all([
        ProjectTask.count({
          where: {
            responsible_user_id: req.user.id,
            is_deleted: 0,
            task_status: { [Op.in]: OPEN_TASK_STATUS },
          },
        }),
        ProjectTask.findAll({
          where: {
            responsible_user_id: req.user.id,
            is_deleted: 0,
            task_status: { [Op.in]: OPEN_TASK_STATUS },
          },
          attributes: ['id', 'project_id', 'task_name', 'task_status', 'planned_end_at', 'progress'],
          include: [{ model: Project, as: 'project', attributes: ['id', 'project_name'], required: false }],
          order: [['planned_end_at', 'ASC']],
          limit: 3,
        }),
      ])

      if (taskCount > 0) {
        const items = taskRows.map((t) => {
          const overdue = t.planned_end_at && new Date(t.planned_end_at) < today
          return {
            id: `task-${t.id}`,
            title: t.task_name,
            description: `${t.project?.project_name || '未知项目'} · 进度 ${Number(t.progress || 0)}%${overdue ? ' · 已逾期' : ''}`,
            time: t.planned_end_at ? shortDate(t.planned_end_at) : '',
            path: `/project/${t.project_id}?tab=tasks`,
            tone: overdue ? 'red' : 'amber',
          }
        })
        total += taskCount
        groups.push({ key: 'tasks', title: '我的待办任务', tone: 'amber', count: taskCount, items })
      }
    }

    if (permissions.includes('menu:project')) {
      const [issueCount, issueRows] = await Promise.all([
        ProjectIssue.count({
          where: {
            owner_user_id: req.user.id,
            issue_status: { [Op.ne]: 'CLOSED' },
          },
        }),
        ProjectIssue.findAll({
          where: {
            owner_user_id: req.user.id,
            issue_status: { [Op.ne]: 'CLOSED' },
          },
          attributes: ['id', 'project_id', 'issue_code', 'issue_title', 'issue_status', 'expected_resolve_at'],
          include: [{ model: Project, as: 'project', attributes: ['id', 'project_name'], required: false }],
          order: [['expected_resolve_at', 'ASC']],
          limit: 3,
        }),
      ])

      if (issueCount > 0) {
        const items = issueRows.map((i) => {
          const overdue = i.expected_resolve_at && new Date(i.expected_resolve_at) < today
          return {
            id: `issue-${i.id}`,
            title: i.issue_title,
            description: `${i.project?.project_name || '未知项目'} · ${i.issue_code}${overdue ? ' · 已超期望关闭日' : ''}`,
            time: i.expected_resolve_at ? shortDate(i.expected_resolve_at) : '',
            path: `/project/${i.project_id}?tab=issues`,
            tone: 'red',
          }
        })
        total += issueCount
        groups.push({ key: 'issues', title: '我负责的问题', tone: 'red', count: issueCount, items })
      }

      const [riskCount, riskRows] = await Promise.all([
        Project.count({
          where: {
            project_status: { [Op.notIn]: ['COMPLETED', 'CLOSED'] },
            planned_delivery_date: { [Op.lte]: riskDateText },
          },
        }),
        Project.findAll({
          where: {
            project_status: { [Op.notIn]: ['COMPLETED', 'CLOSED'] },
            planned_delivery_date: { [Op.lte]: riskDateText },
          },
          attributes: ['id', 'project_code', 'project_name', 'planned_delivery_date'],
          order: [['planned_delivery_date', 'ASC']],
          limit: 3,
        }),
      ])

      if (riskCount > 0) {
        const items = riskRows.map((p) => {
          const overdue = new Date(p.planned_delivery_date) < today
          return {
            id: `project-${p.id}`,
            title: p.project_name,
            description: `${p.project_code} · 计划交付 ${p.planned_delivery_date}${overdue ? ' · 已逾期' : ''}`,
            time: shortDate(p.planned_delivery_date),
            path: `/project/${p.id}`,
            tone: overdue ? 'red' : 'amber',
          }
        })
        total += riskCount
        groups.push({ key: 'delivery', title: '临期项目', tone: 'red', count: riskCount, items })
      }
    }

    ok(res, { total, groups, generatedAt: new Date().toISOString() })
  } catch (err) {
    next(err)
  }
})

module.exports = router
