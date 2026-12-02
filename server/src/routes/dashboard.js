const express = require('express')
const { Op } = require('sequelize')
const {
  Project,
  Customer,
  SysUser,
  ProjectStage,
  ProjectTask,
  ProjectIssue,
  ProjectCostAnalysis,
  PurchaseRequisition,
} = require('../models')
const { ok } = require('../utils/response')

const router = express.Router()

const STAGE_TPL = [
  { code: 'CONCEPT', weight: 0.14 },
  { code: 'PENDING_DRAWING', weight: 0.15 },
  { code: 'PENDING_MATERIAL', weight: 0.15 },
  { code: 'ASSEMBLING', weight: 0.15 },
  { code: 'DEBUGGING', weight: 0.14 },
  { code: 'PENDING_SHIPMENT', weight: 0.14 },
  { code: 'SHIPPED_PENDING_ENTRY', weight: 0.13 },
  { code: 'SHIPPED', weight: 0.0 },
]
const STAGE_WEIGHT = Object.fromEntries(STAGE_TPL.map((s) => [s.code, s.weight]))
const STATUS_GROUPS = {
  IN_PROGRESS: [
    'DRAFT', 'IN_PROGRESS', 'NOT_STARTED', 'CONCEPT', 'PENDING_DRAWING', 'PENDING_MATERIAL',
    'ASSEMBLING', 'DEBUGGING', 'PENDING_SHIPMENT', 'SHIPPED_PENDING_ENTRY',
    '方案中', '方案', '待工程出图纸下 BOM', '待工程出图纸下BOM', '待料中', '装配中', '调试中',
    '待出货', '待客户通知出货', '待PO出货', '已出货待入区', '已出货，待入区'
  ],
  COMPLETED: ['COMPLETED', 'SHIPPED', '已完成', '已出货', '结束'],
  DELAYED: ['DELAYED'],
  CLOSED: ['CLOSED'],
}

/** 项目状态与进度映射 (0% - 100%) */
const STATUS_PROGRESS_MAP = {
  '方案中': { label: '方案中', progress: 0 },
  '方案': { label: '方案中', progress: 0 },
  '待工程出图纸下 BOM': { label: '待出图', progress: 15 },
  '待工程出图纸下BOM': { label: '待出图', progress: 15 },
  '待料中': { label: '待料中', progress: 30 },
  '装配中': { label: '装配中', progress: 45 },
  '调试中': { label: '调试中', progress: 60 },
  '待出货': { label: '待出货', progress: 75 },
  '待客户通知出货': { label: '待出货', progress: 75 },
  '待PO出货': { label: '待出货', progress: 75 },
  '已出货待入区': { label: '待入区', progress: 90 },
  '已出货，待入区': { label: '待入区', progress: 90 },
  '已出货': { label: '已出货', progress: 100 },
  '已完成': { label: '已出货', progress: 100 },
  '结束': { label: '已出货', progress: 100 },
  // 英文 Key 兼容
  CONCEPT: { label: '方案中', progress: 0 },
  PENDING_DRAWING: { label: '待出图', progress: 15 },
  PENDING_MATERIAL: { label: '待料中', progress: 30 },
  ASSEMBLING: { label: '装配中', progress: 45 },
  DEBUGGING: { label: '调试中', progress: 60 },
  PENDING_SHIPMENT: { label: '待出货', progress: 75 },
  SHIPPED_PENDING_ENTRY: { label: '待入区', progress: 90 },
  SHIPPED: { label: '已出货', progress: 100 },
  COMPLETED: { label: '已出货', progress: 100 },
}

function getStatusProgress(status) {
  const meta = STATUS_PROGRESS_MAP[status] || { label: status, progress: 0 }
  return meta
}
const APPROVER_ROLES = ['ADMIN', 'PROJECT_MANAGER']

const todayStart = () => {
  const d = new Date()
  d.setHours(0, 0, 0, 0)
  return d
}

const dayDiff = (value) => {
  if (!value) return null
  const end = new Date(value)
  end.setHours(0, 0, 0, 0)
  return Math.round((end.getTime() - todayStart().getTime()) / 86400000)
}

const dateText = (value) => String(value || '').slice(0, 10)

function statusGroup(status) {
  if (STATUS_GROUPS.IN_PROGRESS.includes(status)) return 'IN_PROGRESS'
  return STATUS_GROUPS[status] ? status : 'IN_PROGRESS'
}

function progressOf(stages = []) {
  if (!stages.length) return 0
  const known = stages.filter((s) => STAGE_WEIGHT[s.stage_code] != null)
  if (known.length) {
    const weightSum = known.reduce((sum, s) => sum + STAGE_WEIGHT[s.stage_code], 0)
    const weighted = known.reduce((sum, s) => sum + Number(s.progress || 0) * STAGE_WEIGHT[s.stage_code], 0)
    return Math.round(weighted / weightSum)
  }
  return Math.round(stages.reduce((sum, s) => sum + Number(s.progress || 0), 0) / stages.length)
}

function currentStageOf(stages = []) {
  const sorted = [...stages].sort((a, b) => Number(a.sequence_no) - Number(b.sequence_no))
  const running = sorted.find((s) => Number(s.progress) < 100)
  return running ? running.stage_name : '已交付'
}

function taskDue(task) {
  if (!task.planned_end_at || task.task_status === 'COMPLETED') {
    return { isOverdue: false, daysLeft: null, dueText: '—' }
  }
  const daysLeft = dayDiff(task.planned_end_at)
  if (daysLeft < 0) return { isOverdue: true, daysLeft, dueText: `逾期 ${Math.abs(daysLeft)} 天` }
  if (daysLeft === 0) return { isOverdue: false, daysLeft, dueText: '今天到期' }
  return { isOverdue: false, daysLeft, dueText: `${daysLeft} 天后` }
}

// ---------- 首页经营看板 ----------
router.get('/overview', async (req, res, next) => {
  try {
    const roles = (req.roles || []).map((r) => r.role_code)
    const canApprove = roles.some((r) => APPROVER_ROLES.includes(r))
    const after = todayStart()
    const plus15 = new Date(after.getTime() + 15 * 86400000)

    const [projects, tasks, openIssues, costPending, reqPending] = await Promise.all([
      Project.findAll({
        include: [
          { model: Customer, as: 'customer', attributes: ['id', 'customer_name'] },
          { model: SysUser, as: 'manager', attributes: ['id', 'real_name'] },
          { model: SysUser, as: 'engineer', attributes: ['id', 'real_name'] },
          { model: SysUser, as: 'pa', attributes: ['id', 'real_name'] },
          {
            model: ProjectStage,
            as: 'stages',
            attributes: ['id', 'stage_code', 'stage_name', 'sequence_no', 'progress', 'stage_status'],
          },
        ],
      }),
      ProjectTask.findAll({
        where: { is_deleted: 0 },
        attributes: [
          'id',
          'project_id',
          'task_code',
          'task_name',
          'task_status',
          'priority',
          'progress',
          'planned_end_at',
        ],
        include: [
          { model: Project, as: 'project', attributes: ['id', 'project_code', 'project_name'] },
          { model: SysUser, as: 'responsible', attributes: ['id', 'real_name'] },
        ],
      }),
      ProjectIssue.findAll({
        where: { issue_status: { [Op.notIn]: ['CLOSED', 'VERIFIED', 'CANCELLED'] } },
        attributes: ['id', 'issue_title', 'severity', 'issue_status', 'expected_resolve_at', 'project_id'],
        include: [{ model: Project, as: 'project', attributes: ['id', 'project_code', 'project_name'] }],
      }),
      canApprove
        ? ProjectCostAnalysis.findAll({
            where: { cost_status: 'SUBMITTED' },
            attributes: ['id', 'cost_code', 'total_amount', 'submitted_at'],
            include: [{ model: Project, as: 'project', attributes: ['id', 'project_code', 'project_name'] }],
          })
        : [],
      canApprove
        ? PurchaseRequisition.findAll({
            where: { req_status: 'SUBMITTED' },
            attributes: ['id', 'req_code', 'total_amount', 'submitted_at'],
            include: [{ model: Project, as: 'project', attributes: ['id', 'project_code', 'project_name'] }],
          })
        : [],
    ])

    let delivered = 0
    let inProgress = 0
    let contractAmount = 0
    let activeContractAmount = 0

    const projectRows = projects.map((row) => {
      const p = row.toJSON()
      const group = statusGroup(p.project_status)
      const statusMeta = getStatusProgress(p.project_status)
      const statusLabel = statusMeta.label

      // 统计口径同步：
      // 1. Label 为 "已出货" 的计入已交付
      // 2. Label 不为 "已出货" 且 Group 不为 "CLOSED" 的计入进行中
      if (statusLabel === '已出货') {
        delivered += 1
      } else if (group !== 'CLOSED') {
        inProgress += 1
      }

      contractAmount += Number(p.contract_amount || 0)
      if (statusLabel !== '已出货' && group !== 'CLOSED') {
        activeContractAmount += Number(p.contract_amount || 0)
      }

      return {
        id: p.id,
        projectCode: p.project_code,
        projectName: p.project_name,
        projectNo: p.project_no || p.contract_no || '—',
        customerName: p.customer?.customer_name || '—',
        projectStatus: p.project_status,
        statusGroup: group,
        plannedDeliveryDate: dateText(p.planned_delivery_date),
        progress: statusMeta.progress,
        currentStage: statusLabel,
        managerName: p.pm_name || p.manager?.real_name || '—',
        engineerName: p.engineer?.real_name || '—',
        paName: p.pa_name || p.pa?.real_name || '—',
        quantity: p.quantity,
        shippingLocation: p.shipping_location || '—',
        shippingCountry: p.shipping_country || '—',
        riskLevel: p.risk_level || 'LOW',
        progressStatus: p.progress_status || 'NORMAL',
        eta: p.eta, // 直接使用字符串，不再 dateText 截断，因为可能是“待定”
        currentStageDelay: p.current_stage_delay || 0,
        shippingRisk: p.shipping_risk || '—',
        deliveryDaysLeft: p.planned_delivery_date ? dayDiff(p.planned_delivery_date) : null,
      }
    })

    const taskStats = {
      total: tasks.length,
      notStarted: 0,
      inProgress: 0,
      blocked: 0,
      completed: 0,
      overdue: 0,
      highPriority: 0,
      dueSoon: 0,
    }
    const overdueTasks = []
    const upcomingTasks = []
    const taskRows = tasks.map((row) => {
      const t = row.toJSON()
      const due = taskDue(t)
      if (t.task_status === 'NOT_STARTED') taskStats.notStarted += 1
      if (t.task_status === 'IN_PROGRESS' || t.task_status === 'OVERDUE') taskStats.inProgress += 1
      if (t.task_status === 'BLOCKED') taskStats.blocked += 1
      if (t.task_status === 'COMPLETED') taskStats.completed += 1
      if (due.isOverdue) taskStats.overdue += 1
      if (!due.isOverdue && due.daysLeft !== null && due.daysLeft >= 0 && due.daysLeft <= 7) taskStats.dueSoon += 1
      if (t.priority === 'HIGH' && t.task_status !== 'COMPLETED') taskStats.highPriority += 1
      const item = {
        id: t.id,
        projectId: t.project?.id,
        projectCode: t.project?.project_code || '—',
        projectName: t.project?.project_name || '—',
        taskCode: t.task_code,
        taskName: t.task_name,
        taskStatus: t.task_status,
        priority: t.priority,
        progress: Number(t.progress || 0),
        ownerName: t.responsible?.real_name || '未指派',
        plannedEndAt: t.planned_end_at,
        isOverdue: due.isOverdue,
        daysLeft: due.daysLeft,
        dueText: due.dueText,
      }
      if (due.isOverdue) overdueTasks.push(item)
      if (
        t.task_status !== 'COMPLETED' &&
        t.planned_end_at &&
        new Date(t.planned_end_at) >= after &&
        new Date(t.planned_end_at) < plus15
      ) {
        upcomingTasks.push(item)
      }
      return item
    })

    upcomingTasks.sort((a, b) => new Date(a.plannedEndAt) - new Date(b.plannedEndAt))
    overdueTasks.sort((a, b) => (a.daysLeft ?? 0) - (b.daysLeft ?? 0))

    const risks = []
    openIssues.forEach((row) => {
      const issue = row.toJSON()
      const days = dayDiff(issue.expected_resolve_at)
      const level = issue.severity || 'LOW'
      risks.push({
        key: `ISSUE-${issue.id}`,
        kind: 'ISSUE',
        level,
        levelLabel: { HIGH: '高风险', MEDIUM: '中风险', LOW: '提醒' }[level] || '提醒',
        title: issue.issue_title,
        projectId: issue.project?.id,
        projectCode: issue.project?.project_code || '—',
        projectName: issue.project?.project_name || '—',
        note: days == null ? '未设置解决期限' : days < 0 ? `已超期 ${Math.abs(days)} 天` : `剩余 ${days} 天`,
        days,
        rank: level === 'HIGH' ? 0 : level === 'MEDIUM' ? 3 : 5,
      })
    })
    overdueTasks.forEach((task) => {
      risks.push({
        key: `TASK-${task.id}`,
        kind: 'TASK',
        level: task.daysLeft <= -14 ? 'HIGH' : 'MEDIUM',
        levelLabel: task.daysLeft <= -14 ? '任务逾期' : '任务临期',
        title: task.taskName,
        projectId: task.projectId,
        projectCode: task.projectCode,
        projectName: task.projectName,
        note: `${task.dueText} · ${task.ownerName}`,
        days: task.daysLeft,
        rank: task.daysLeft <= -14 ? 1 : 4,
      })
    })
    projectRows
      .filter((p) => p.statusGroup === 'DELAYED')
      .forEach((project) => {
        risks.push({
          key: `PROJECT-${project.id}`,
          kind: 'PROJECT',
          level: 'HIGH',
          levelLabel: '项目延期',
          title: project.projectName,
          projectId: project.id,
          projectCode: project.projectCode,
          projectName: project.customerName,
          note: project.deliveryDaysLeft == null
            ? '未设置计划交付日期'
            : `计划交付 ${project.plannedDeliveryDate} · 已过 ${Math.abs(project.deliveryDaysLeft)} 天`,
          days: project.deliveryDaysLeft,
          rank: 2,
        })
      })
    risks.sort((a, b) => a.rank - b.rank || (a.days ?? 999) - (b.days ?? 999))
    const riskMix = []
    const riskCount = {}
    for (const risk of risks) {
      if ((riskCount[risk.kind] || 0) >= 2) continue
      riskMix.push(risk)
      riskCount[risk.kind] = (riskCount[risk.kind] || 0) + 1
      if (riskMix.length === 6) break
    }

    const pendingApprovals = []
    costPending.forEach((row) => {
      const ca = row.toJSON()
      pendingApprovals.push({
        key: `CA-${ca.id}`,
        type: 'COST',
        typeName: 'CA 成本分析',
        docNo: ca.cost_code,
        amount: Number(ca.total_amount || 0),
        projectId: ca.project?.id,
        projectCode: ca.project?.project_code || '—',
        projectName: ca.project?.project_name || '—',
        submittedAt: ca.submitted_at,
      })
    })
    reqPending.forEach((row) => {
      const pr = row.toJSON()
      pendingApprovals.push({
        key: `PR-${pr.id}`,
        type: 'PURCHASE',
        typeName: '采购申请',
        docNo: pr.req_code,
        amount: Number(pr.total_amount || 0),
        projectId: pr.project?.id,
        projectCode: pr.project?.project_code || '—',
        projectName: pr.project?.project_name || '—',
        submittedAt: pr.submitted_at,
      })
    })
    pendingApprovals.sort((a, b) => new Date(a.submittedAt || 0) - new Date(b.submittedAt || 0))
    const pendingAmount = pendingApprovals.reduce((sum, item) => sum + item.amount, 0)

    const summaryTotal = delivered + inProgress
    const summary = {
      projectTotal: summaryTotal,
      activeProjects: inProgress,
      inProgressProjects: inProgress,
      delayedProjects: projectRows.filter(p => p.statusGroup === 'DELAYED').length,
      completedProjects: delivered,
      deliveryRate: summaryTotal ? Math.round((delivered / summaryTotal) * 1000) / 10 : 0,
      taskTotal: taskStats.total,
      pendingTasks: taskStats.total - taskStats.completed,
      inProgressTasks: taskStats.inProgress,
      overdueTasks: taskStats.overdue,
      completedTasks: taskStats.completed,
      dueSoonTasks: taskStats.dueSoon,
      highPriorityTasks: taskStats.highPriority,
      completionRate: taskStats.total ? Math.round((taskStats.completed / taskStats.total) * 1000) / 10 : 0,
      pendingApprovals: pendingApprovals.length,
      pendingAmount,
      openIssues: openIssues.length,
      contractAmount,
      activeContractAmount,
    }

    const mainProjects = projectRows
      .filter((p) => p.statusGroup !== 'COMPLETED' && p.statusGroup !== 'CLOSED')
      .sort(() => Math.random() - 0.5)
      .slice(0, 6)

    ok(res, {
      summary,
      projects: mainProjects,
      risks: riskMix,
      taskDistribution: [
        { key: 'NOT_STARTED', label: '未开始', count: taskStats.notStarted, color: '#98a2b3' },
        { key: 'IN_PROGRESS', label: '进行中', count: taskStats.inProgress, color: '#2f6bff' },
        { key: 'BLOCKED', label: '受阻', count: taskStats.blocked, color: '#f79009' },
        { key: 'COMPLETED', label: '已完成', count: taskStats.completed, color: '#16b364' },
      ],
      upcoming: upcomingTasks.slice(0, 6),
      approvals: pendingApprovals.slice(0, 5),
      canApprove,
      updatedAt: new Date().toISOString(),
    })
  } catch (err) {
    next(err)
  }
})

module.exports = router
