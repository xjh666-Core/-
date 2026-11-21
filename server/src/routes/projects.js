const express = require('express')
const { Op } = require('sequelize')
const {
  sequelize,
  Project,
  Customer,
  SysUser,
  SysRole,
  ProjectStage,
  ProjectTask,
  ProjectIssue,
  ProjectMember,
} = require('../models')
const { ok, fail } = require('../utils/response')
const { serialize } = require('../utils/serialize')
const { requireRoles } = require('../middleware/permission')

const router = express.Router()

/** 项目状态分组：列表页 Tab 与后端筛选共用一套口径 */
const STATUS_GROUPS = {
  IN_PROGRESS: ['DRAFT', 'IN_PROGRESS', 'NOT_STARTED'],
  COMPLETED: ['COMPLETED'],
  DELAYED: ['DELAYED'],
  CLOSED: ['CLOSED'],
}

const STAGE_TPL = [
  { code: 'INITIATION', name: '项目立项', weight: 0.05 },
  { code: 'DESIGN', name: '技术设计', weight: 0.25 },
  { code: 'PURCHASE', name: '物料采购', weight: 0.3 },
  { code: 'PRODUCTION', name: '生产制造', weight: 0.25 },
  { code: 'DELIVERY', name: '交付验收', weight: 0.15 },
]

const listInclude = [
  { model: Customer, as: 'customer', attributes: ['id', 'customer_code', 'customer_name'] },
  { model: SysUser, as: 'manager', attributes: ['id', 'real_name'] },
  {
    model: ProjectStage,
    as: 'stages',
    attributes: ['id', 'stage_name', 'sequence_no', 'progress', 'stage_status'],
  },
]

/** DRAFT / IN_PROGRESS / NOT_STARTED 归入"进行中" */
function statusGroup(status) {
  if (STATUS_GROUPS.IN_PROGRESS.includes(status)) return 'IN_PROGRESS'
  return STATUS_GROUPS[status] ? status : 'IN_PROGRESS'
}

function progressOf(stages = []) {
  if (!stages.length) return 0
  return Math.round(stages.reduce((sum, s) => sum + Number(s.progress || 0), 0) / stages.length)
}

/** 当前所处阶段：按顺序找第一个未完成的阶段，全完成则视为已交付 */
function currentStageOf(stages = []) {
  const sorted = [...stages].sort((a, b) => Number(a.sequence_no) - Number(b.sequence_no))
  const running = sorted.find((s) => Number(s.progress) < 100)
  return running ? running.stage_name : '已交付'
}

function mapListItem(row) {
  const obj = row.toJSON()
  const stages = obj.stages || []
  return {
    id: obj.id,
    projectCode: obj.project_code,
    projectName: obj.project_name,
    customerName: obj.customer ? obj.customer.customer_name : null,
    projectType: obj.project_type,
    projectStatus: obj.project_status,
    statusGroup: statusGroup(obj.project_status),
    plannedDeliveryDate: obj.planned_delivery_date,
    actualDeliveryDate: obj.actual_delivery_date,
    progress: progressOf(stages),
    currentStage: currentStageOf(stages),
    managerName: obj.manager ? obj.manager.real_name : null,
    stageCount: stages.length,
  }
}

function formatDate(d) {
  const y = d.getFullYear()
  const m = String(d.getMonth() + 1).padStart(2, '0')
  const day = String(d.getDate()).padStart(2, '0')
  return `${y}-${m}-${day}`
}

function daysBetween(fromDate, toDate) {
  const a = Date.parse(`${fromDate}T00:00:00Z`)
  const b = Date.parse(`${toDate}T00:00:00Z`)
  if (Number.isNaN(a) || Number.isNaN(b)) return 0
  return Math.round((b - a) / 86400000)
}

function addDays(dateStr, days) {
  const d = new Date(`${dateStr}T00:00:00Z`)
  d.setUTCDate(d.getUTCDate() + days)
  return d.toISOString().slice(0, 10)
}

// ---------- 项目统计（列表页指标卡 / 图表 / 风险预警） ----------
router.get('/stats', async (req, res, next) => {
  try {
    const projects = await Project.findAll({
      attributes: [
        'id',
        'project_code',
        'project_name',
        'project_status',
        'project_type',
        'start_date',
        'planned_delivery_date',
        'actual_delivery_date',
      ],
    })

    const tabCounts = { ALL: projects.length, IN_PROGRESS: 0, COMPLETED: 0, DELAYED: 0, CLOSED: 0 }
    const typeMap = {}
    const today = formatDate(new Date())
    const months = []
    for (let i = 5; i >= 0; i -= 1) {
      const d = new Date()
      d.setDate(1)
      d.setMonth(d.getMonth() - i)
      months.push({
        key: `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`,
        label: `${d.getMonth() + 1}月`,
        completed: 0,
        inProgress: 0,
        delayed: 0,
      })
    }
    const monthIndex = Object.fromEntries(months.map((m, i) => [m.key, i]))

    let delivered = 0
    projects.forEach((p) => {
      const group = statusGroup(p.project_status)
      tabCounts[group] += 1
      if (group === 'COMPLETED' || group === 'CLOSED') delivered += 1

      const type = p.project_type || '未分类'
      typeMap[type] = (typeMap[type] || 0) + 1

      const startKey = String(p.start_date || '').slice(0, 7)
      const idx = monthIndex[startKey]
      if (idx !== undefined) {
        if (group === 'COMPLETED' || group === 'CLOSED') months[idx].completed += 1
        else if (group === 'DELAYED') months[idx].delayed += 1
        else months[idx].inProgress += 1
      }
    })

    const total = projects.length || 1
    const typeDistribution = Object.entries(typeMap)
      .map(([type, count]) => ({
        type,
        count,
        percent: Math.round((count / total) * 1000) / 10,
      }))
      .sort((a, b) => b.count - a.count)

    // 风险预警：未关闭的问题按严重程度 + 到期时间排序
    const openIssues = await ProjectIssue.findAll({
      where: { issue_status: { [Op.notIn]: ['CLOSED', 'VERIFIED', 'CANCELLED'] } },
      attributes: [
        'id',
        'issue_title',
        'severity',
        'issue_status',
        'expected_resolve_at',
        'project_id',
      ],
      include: [
        { model: Project, as: 'project', attributes: ['id', 'project_code', 'project_name'] },
      ],
    })

    const SEVERITY_RANK = { HIGH: 0, MEDIUM: 1, LOW: 2 }
    const riskAlerts = openIssues
      .map((issue) => {
        const o = issue.toJSON()
        const dueDate = String(o.expected_resolve_at || '').slice(0, 10)
        return {
          id: o.id,
          level: o.severity || 'LOW',
          levelLabel: { HIGH: '高风险', MEDIUM: '中风险', LOW: '提示' }[o.severity] || '提示',
          title: o.issue_title,
          status: o.issue_status,
          projectCode: o.project ? o.project.project_code : null,
          projectName: o.project ? o.project.project_name : null,
          dueDate,
          daysLeft: dueDate ? daysBetween(today, dueDate) : null,
        }
      })
      .sort((a, b) => {
        const r = (SEVERITY_RANK[a.level] ?? 3) - (SEVERITY_RANK[b.level] ?? 3)
        if (r !== 0) return r
        return (a.daysLeft ?? 999) - (b.daysLeft ?? 999)
      })
      .slice(0, 6)

    ok(res, {
      tabCounts,
      total: projects.length,
      deliveryRate: Math.round((delivered / total) * 1000) / 10,
      deliveredCount: delivered,
      typeDistribution,
      monthlyProgress: months,
      riskAlerts,
      riskTotal: openIssues.length,
    })
  } catch (err) {
    next(err)
  }
})

// ---------- 项目列表：关键字 / 状态分组 / 类型 / 客户 / 分页 ----------
router.get('/', async (req, res, next) => {
  try {
    const page = Math.max(1, Number(req.query.page) || 1)
    const pageSize = Math.min(100, Math.max(1, Number(req.query.pageSize) || 10))
    const keyword = (req.query.keyword || '').trim()
    const status = req.query.status || req.query.projectStatus || 'ALL'
    const projectType = (req.query.projectType || '').trim()
    const customerId = req.query.customerId

    const where = {}
    const and = []

    if (status !== 'ALL') {
      const group = STATUS_GROUPS[status]
      if (group) and.push({ project_status: { [Op.in]: group } })
      else and.push({ project_status: status })
    }

    if (projectType) and.push({ project_type: projectType })
    if (customerId) and.push({ customer_id: customerId })

    if (keyword) {
      const matchedCustomers = await Customer.findAll({
        where: { customer_name: { [Op.like]: `%${keyword}%` } },
        attributes: ['id'],
      })
      const or = [
        { project_code: { [Op.like]: `%${keyword}%` } },
        { project_name: { [Op.like]: `%${keyword}%` } },
      ]
      if (matchedCustomers.length) {
        or.push({ customer_id: { [Op.in]: matchedCustomers.map((c) => c.id) } })
      }
      and.push({ [Op.or]: or })
    }

    if (and.length) where[Op.and] = and

    const { rows, count } = await Project.findAndCountAll({
      where,
      include: listInclude,
      order: [['project_code', 'ASC']],
      limit: pageSize,
      offset: (page - 1) * pageSize,
      distinct: true,
    })

    ok(res, { list: rows.map(mapListItem), total: count, page, pageSize })
  } catch (err) {
    next(err)
  }
})

// ---------- 新建项目（项目经理 / 管理员） ----------
router.post('/', requireRoles('ADMIN', 'PROJECT_MANAGER'), async (req, res, next) => {
  const t = await sequelize.transaction()
  try {
    const body = req.body || {}
    const projectName = String(body.projectName || '').trim()
    const customerId = body.customerId
    const startDate = String(body.startDate || '')
    const plannedDeliveryDate = String(body.plannedDeliveryDate || '')
    const DATE_RE = /^\d{4}-\d{2}-\d{2}$/

    if (!projectName) {
      await t.rollback()
      return fail(res, '项目名称不能为空', 400, 400)
    }
    if (!customerId) {
      await t.rollback()
      return fail(res, '请选择客户', 400, 400)
    }
    if (!DATE_RE.test(startDate) || !DATE_RE.test(plannedDeliveryDate)) {
      await t.rollback()
      return fail(res, '请填写正确的计划开始与交付日期', 400, 400)
    }
    if (plannedDeliveryDate <= startDate) {
      await t.rollback()
      return fail(res, '计划交付日期必须晚于开始日期', 400, 400)
    }

    const customer = await Customer.findByPk(customerId, { transaction: t })
    if (!customer) {
      await t.rollback()
      return fail(res, '客户不存在', 404, 404)
    }

    // 项目编号：PRJ-YYYYMM-序号
    const now = new Date()
    const ym = `${now.getFullYear()}${String(now.getMonth() + 1).padStart(2, '0')}`
    const last = await Project.findOne({
      where: { project_code: { [Op.like]: `PRJ-${ym}-%` } },
      order: [['project_code', 'DESC']],
      transaction: t,
    })
    const seq = last ? Number(String(last.project_code).split('-').pop()) + 1 : 1
    const projectCode = `PRJ-${ym}-${String(seq).padStart(3, '0')}`

    const status = ['DRAFT', 'IN_PROGRESS'].includes(body.projectStatus)
      ? body.projectStatus
      : 'DRAFT'

    const project = await Project.create(
      {
        project_code: projectCode,
        project_name: projectName,
        customer_id: customerId,
        project_manager_id: body.projectManagerId || req.user.id,
        project_engineer_id: body.projectEngineerId || null,
        project_type: body.projectType || null,
        project_status: status,
        start_date: startDate,
        planned_delivery_date: plannedDeliveryDate,
        contract_no: body.contractNo || null,
        contract_amount: body.contractAmount || null,
        currency_code: 'CNY',
        project_description: body.projectDescription || null,
        created_by: req.user.id,
      },
      { transaction: t },
    )

    // 自动生成 5 个阶段（计划日期按权重分摊）
    const totalDays = Math.max(1, daysBetween(startDate, plannedDeliveryDate))
    let cursor = 0
    for (let i = 0; i < STAGE_TPL.length; i += 1) {
      const tpl = STAGE_TPL[i]
      const span =
        i === STAGE_TPL.length - 1
          ? Math.max(1, totalDays - cursor)
          : Math.max(1, Math.round(totalDays * tpl.weight))
      await ProjectStage.create(
        {
          project_id: project.id,
          stage_code: tpl.code,
          stage_name: tpl.name,
          sequence_no: i + 1,
          owner_user_id: body.projectEngineerId || req.user.id,
          planned_start_date: addDays(startDate, cursor),
          planned_end_date: addDays(startDate, cursor + span),
          progress: 0,
          stage_status: 'NOT_STARTED',
          is_milestone: i === STAGE_TPL.length - 1 ? 1 : 0,
          created_by: req.user.id,
        },
        { transaction: t },
      )
      cursor += span
    }

    // 自动带上项目经理 / 项目工程师为成员
    const memberRows = []
    if (body.projectManagerId || req.user.id) {
      const pmRole = await SysRole.findOne({
        where: { role_code: 'PROJECT_MANAGER' },
        transaction: t,
      })
      memberRows.push({
        project_id: project.id,
        user_id: body.projectManagerId || req.user.id,
        role_id: pmRole ? pmRole.id : null,
        member_duty: '项目统筹、预算与交付',
        is_lead: 1,
        joined_at: new Date(),
        status: 1,
        created_by: req.user.id,
      })
    }
    if (body.projectEngineerId) {
      const peRole = await SysRole.findOne({
        where: { role_code: 'PROJECT_ENGINEER' },
        transaction: t,
      })
      memberRows.push({
        project_id: project.id,
        user_id: body.projectEngineerId,
        role_id: peRole ? peRole.id : null,
        member_duty: '跨部门协调、进度与验收',
        is_lead: 1,
        joined_at: new Date(),
        status: 1,
        created_by: req.user.id,
      })
    }
    if (memberRows.length) await ProjectMember.bulkCreate(memberRows, { transaction: t })

    await t.commit()

    ok(
      res,
      {
        id: project.id,
        projectCode,
        projectName,
        customerName: customer.customer_name,
        projectType: project.project_type,
        projectStatus: status,
        statusGroup: statusGroup(status),
        plannedDeliveryDate,
        startDate,
        progress: 0,
      },
      '项目创建成功',
    )
  } catch (err) {
    if (!t.finished) await t.rollback()
    next(err)
  }
})

// ---------- 项目详情：基本信息 + 阶段时间轴 + 任务 + 问题 + 成员 ----------
router.get('/:id', async (req, res, next) => {
  try {
    const detail = await Project.findByPk(req.params.id, {
      include: [
        { model: Customer, as: 'customer' },
        { model: SysUser, as: 'manager', attributes: ['id', 'real_name', 'phone'] },
        { model: SysUser, as: 'engineer', attributes: ['id', 'real_name', 'phone'] },
        { model: ProjectStage, as: 'stages', separate: true, order: [['sequence_no', 'ASC']] },
        {
          model: ProjectTask,
          as: 'tasks',
          separate: true,
          where: { is_deleted: 0 },
          required: false,
          order: [['sort_order', 'ASC']],
          include: [{ model: SysUser, as: 'responsible', attributes: ['id', 'real_name'] }],
        },
        {
          model: ProjectIssue,
          as: 'issues',
          separate: true,
          order: [['discovered_at', 'DESC']],
          include: [
            { model: SysUser, as: 'owner', attributes: ['id', 'real_name'] },
            { model: SysUser, as: 'reporter', attributes: ['id', 'real_name'] },
          ],
        },
        {
          model: ProjectMember,
          as: 'members',
          separate: true,
          include: [
            { model: SysUser, as: 'user', attributes: ['id', 'real_name', 'phone'] },
            { model: SysRole, as: 'role', attributes: ['id', 'role_code', 'role_name'] },
          ],
        },
      ],
    })

    if (!detail) return fail(res, '项目不存在', 404, 404)

    const obj = detail.toJSON()
    const stages = obj.stages || []
    const progress = progressOf(stages)

    ok(res, {
      ...serialize(obj),
      progress,
      currentStage: currentStageOf(stages),
      statusGroup: statusGroup(obj.project_status),
    })
  } catch (err) {
    next(err)
  }
})

module.exports = router
