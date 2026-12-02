const express = require('express')
const fs = require('fs')
const path = require('path')
const multer = require('multer')
const XLSX = require('xlsx')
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
  ProjectCostAnalysis,
  ProjectCostItem,
  ProductionNotice,
  ProjectBom,
  ProjectBomItem,
  PurchaseRequisition,
  PurchaseRequisitionItem,
  PurchaseOrder,
  PurchaseOrderItem,
  Supplier,
  IncomingInspection,
  IncomingInspectionItem,
  StockIn,
  StockInItem,
  MaterialIssue,
  MaterialIssueItem,
  ProductionExecution,
  OqcInspection,
  Shipment,
  CustomsDeclaration,
  CustomsDocument,
  CustomerAcceptance,
  ArrivalRecord,
  AcceptanceBatch,
  ProjectInvoice,
  PaymentReceipt,
} = require('../models')
const { ok, fail } = require('../utils/response')
const { serialize } = require('../utils/serialize')
const { requireRoles } = require('../middleware/permission')
const { inventoryOf } = require('../services/inventory')

const router = express.Router()

/** 项目状态分组：列表页 Tab 与后端筛选共用一套口径 */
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

/** 反向映射：Label -> 所有的 Code/Status 字符串 */
const LABEL_TO_STATUSES = {}
Object.entries(STATUS_PROGRESS_MAP).forEach(([status, meta]) => {
  if (!LABEL_TO_STATUSES[meta.label]) LABEL_TO_STATUSES[meta.label] = []
  LABEL_TO_STATUSES[meta.label].push(status)
})

function getStatusProgress(status) {
  const meta = STATUS_PROGRESS_MAP[status] || { label: status, progress: 0 }
  return meta
}

const STAGE_TPL = [
  { code: 'CONCEPT', name: '方案中', weight: 0.14 },
  { code: 'PENDING_DRAWING', name: '待工程出图纸下 BOM', weight: 0.15 },
  { code: 'PENDING_MATERIAL', name: '待料中', weight: 0.15 },
  { code: 'ASSEMBLING', name: '装配中', weight: 0.15 },
  { code: 'DEBUGGING', name: '调试中', weight: 0.14 },
  { code: 'PENDING_SHIPMENT', name: '待出货', weight: 0.14 },
  { code: 'SHIPPED_PENDING_ENTRY', name: '已出货待入区', weight: 0.13 },
  { code: 'SHIPPED', name: '已出货', weight: 0.0 }, // 100% reached
]

const listInclude = [
  { model: Customer, as: 'customer', attributes: ['id', 'customer_code', 'customer_name'] },
  { model: SysUser, as: 'manager', attributes: ['id', 'real_name'] },
  {
    model: ProjectStage,
    as: 'stages',
    attributes: ['id', 'stage_code', 'stage_name', 'sequence_no', 'progress', 'stage_status'],
  },
]

/** DRAFT / IN_PROGRESS / NOT_STARTED 等归入"进行中" */
function statusGroup(status) {
  if (STATUS_GROUPS.IN_PROGRESS.includes(status)) return 'IN_PROGRESS'
  if (STATUS_GROUPS.COMPLETED.includes(status)) return 'COMPLETED'
  if (STATUS_GROUPS.DELAYED.includes(status)) return 'DELAYED'
  if (STATUS_GROUPS.CLOSED.includes(status)) return 'CLOSED'
  return 'IN_PROGRESS'
}

const STAGE_WEIGHT = Object.fromEntries(STAGE_TPL.map((s) => [s.code, s.weight]))

/** 整体进度按阶段权重加权，未知阶段退回简单平均 */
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

/** 当前所处阶段：按顺序找第一个未完成的阶段，全完成则视为已交付 */
function currentStageOf(stages = []) {
  const sorted = [...stages].sort((a, b) => Number(a.sequence_no) - Number(b.sequence_no))
  const running = sorted.find((s) => Number(s.progress) < 100)
  return running ? running.stage_name : '已交付'
}

function mapListItem(row) {
  const obj = row.toJSON()
  const statusMeta = getStatusProgress(obj.project_status)
  return {
    id: obj.id,
    projectCode: obj.project_code,
    projectName: obj.project_name,
    projectNo: obj.project_no,
    quantity: obj.quantity,
    shippingLocation: obj.shipping_location,
    shippingCountry: obj.shipping_country,
    paName: obj.pa_name,
    managerName: obj.pm_name || (obj.manager ? obj.manager.real_name : null),
    projectStatus: obj.project_status,
    riskLevel: obj.risk_level,
    progressStatus: obj.progress_status,
    eta: obj.eta,
    currentStageDelay: obj.current_stage_delay,
    shippingRisk: obj.shipping_risk,
    statusGroup: statusGroup(obj.project_status),
    plannedDeliveryDate: obj.planned_delivery_date,
    actualDeliveryDate: obj.actual_delivery_date,
    progress: statusMeta.progress,
    currentStage: statusMeta.label,
    stageCount: (obj.stages || []).length,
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
    // 初始化所有预定义状态和 Label 的计数为 0
    Object.entries(STATUS_PROGRESS_MAP).forEach(([k, meta]) => {
      tabCounts[k] = 0
      if (meta.label) tabCounts[meta.label] = 0
    })

    const statusDistributionMap = {}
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
    let inProgress = 0
    projects.forEach((p) => {
      const group = statusGroup(p.project_status)
      const statusMeta = getStatusProgress(p.project_status)
      const statusLabel = statusMeta.label
      
      // 增加具体状态的计数（按 Label 聚合）
      tabCounts[statusLabel] = (tabCounts[statusLabel] || 0) + 1

      // 统计指标卡逻辑：
      // 1. 已出货标签的项目计入 "已完成" (delivered)
      // 2. 非已出货且非已关闭的项目计入 "进行中" (inProgress)
      if (statusLabel === '已出货') {
        delivered += 1
      } else if (group !== 'CLOSED') {
        inProgress += 1
      }

      // 更新状态分布
      statusDistributionMap[statusLabel] = (statusDistributionMap[statusLabel] || 0) + 1

      const startKey = String(p.start_date || '').slice(0, 7)
      const idx = monthIndex[startKey]
      if (idx !== undefined) {
        if (statusLabel === '已出货') months[idx].completed += 1
        else if (group === 'DELAYED') months[idx].delayed += 1
        else months[idx].inProgress += 1
      }
    })

    // 重新定义统计卡片数值：总数 = 进行中 + 已完成
    tabCounts.IN_PROGRESS = inProgress
    tabCounts.COMPLETED = delivered
    tabCounts.ALL = inProgress + delivered

    const total = tabCounts.ALL || 1
    const statusDistribution = Object.entries(statusDistributionMap)
      .map(([label, count]) => ({
        label,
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
      statusDistribution,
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
      const labelStatuses = LABEL_TO_STATUSES[status]
      
      if (group) {
        and.push({ project_status: { [Op.in]: group } })
      } else if (labelStatuses) {
        and.push({ project_status: { [Op.in]: labelStatuses } })
      } else {
        and.push({ project_status: status })
      }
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
    const startDate = String(body.startDate || '')
    const plannedDeliveryDate = String(body.plannedDeliveryDate || '')
    const DATE_RE = /^\d{4}-\d{2}-\d{2}$/

    if (!projectName) {
      await t.rollback()
      return fail(res, '项目名称不能为空', 400, 400)
    }
    if (!DATE_RE.test(startDate) || !DATE_RE.test(plannedDeliveryDate)) {
      await t.rollback()
      return fail(res, '请填写正确的计划开始与交付日期', 400, 400)
    }
    if (plannedDeliveryDate <= startDate) {
      await t.rollback()
      return fail(res, '计划交付日期必须晚于开始日期', 400, 400)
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
        customer_id: body.customerId || null,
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

// ---------- 项目基础信息维护、状态流转与成员维护 ----------
const PROJECT_EDITORS = requireRoles('ADMIN', 'PROJECT_MANAGER')
const PROJECT_STATUSES = ['DRAFT', 'IN_PROGRESS', 'COMPLETED', 'DELAYED', 'CLOSED']
const DATE_ONLY_RE = /^\d{4}-\d{2}-\d{2}$/

/** 仅接受 YYYY-MM-DD 或空值 */
function dateOnly(value) {
  if (value === undefined) return undefined
  if (value === null || value === '') return null
  return DATE_ONLY_RE.test(String(value)) ? String(value) : undefined
}

/** 项目负责人字段与成员角色联动 */
async function syncProjectLeader(project, member, transaction) {
  if (!member || !member.role_id) return
  const role = await SysRole.findByPk(member.role_id, { transaction })
  if (!role) return
  if (member.is_lead) {
    if (role.role_code === 'PROJECT_MANAGER') project.project_manager_id = member.user_id
    if (role.role_code === 'PROJECT_ENGINEER') project.project_engineer_id = member.user_id
  } else {
    if (role.role_code === 'PROJECT_MANAGER' && project.project_manager_id === member.user_id) {
      project.project_manager_id = null
    }
    if (role.role_code === 'PROJECT_ENGINEER' && project.project_engineer_id === member.user_id) {
      project.project_engineer_id = null
    }
  }
}

// ---------- 项目基础信息编辑 ----------
router.put('/:id', PROJECT_EDITORS, async (req, res, next) => {
  try {
    const project = await Project.findByPk(req.params.id)
    if (!project) return fail(res, '项目不存在', 404, 404)

    const body = req.body || {}
    const projectName = body.projectName !== undefined ? String(body.projectName).trim() : undefined
    if (projectName !== undefined && !projectName) return fail(res, '项目名称不能为空', 400, 400)

    let customer = null
    if (body.customerId !== undefined) {
      customer = await Customer.findByPk(body.customerId)
      if (!customer) return fail(res, '客户不存在', 404, 404)
    }

    const startDate = dateOnly(body.startDate)
    const plannedDeliveryDate = dateOnly(body.plannedDeliveryDate)
    if (body.startDate !== undefined && startDate === undefined) {
      return fail(res, '计划开始日期格式应为 YYYY-MM-DD', 400, 400)
    }
    if (body.plannedDeliveryDate !== undefined && plannedDeliveryDate === undefined) {
      return fail(res, '计划交付日期格式应为 YYYY-MM-DD', 400, 400)
    }
    const nextStart = startDate === undefined ? project.start_date : startDate
    const nextDelivery = plannedDeliveryDate === undefined ? project.planned_delivery_date : plannedDeliveryDate
    if (nextStart && nextDelivery && nextDelivery <= nextStart) {
      return fail(res, '计划交付日期必须晚于开始日期', 400, 400)
    }

    if (body.projectStatus !== undefined && !PROJECT_STATUSES.includes(body.projectStatus)) {
      return fail(res, '项目状态不合法', 400, 400)
    }

    const patch = {
      project_name: projectName === undefined ? project.project_name : projectName,
      customer_id: customer ? customer.id : project.customer_id,
      project_type: body.projectType === undefined ? project.project_type : body.projectType || null,
      start_date: startDate === undefined ? project.start_date : startDate,
      planned_delivery_date: plannedDeliveryDate === undefined ? project.planned_delivery_date : plannedDeliveryDate,
      contract_no: body.contractNo === undefined ? project.contract_no : body.contractNo || null,
      contract_amount:
        body.contractAmount === undefined
          ? project.contract_amount
          : body.contractAmount === null || body.contractAmount === ''
            ? null
            : Number(body.contractAmount),
      project_description:
        body.projectDescription === undefined ? project.project_description : body.projectDescription || null,
      updated_at: new Date(),
    }
    if (body.projectStatus !== undefined) {
      patch.project_status = body.projectStatus
      patch.archived_at = body.projectStatus === 'CLOSED' ? new Date() : null
    }
    if (body.projectManagerId !== undefined) patch.project_manager_id = body.projectManagerId || null
    if (body.projectEngineerId !== undefined) patch.project_engineer_id = body.projectEngineerId || null

    await project.update(patch)
    ok(res, serialize(await Project.findByPk(project.id, { include: listInclude })), '项目信息已更新')
  } catch (err) {
    next(err)
  }
})

// ---------- 项目关闭 / 重新开启 ----------
router.put('/:id/status', PROJECT_EDITORS, async (req, res, next) => {
  try {
    const project = await Project.findByPk(req.params.id)
    if (!project) return fail(res, '项目不存在', 404, 404)
    const status = String(req.body?.status || '')
    if (!PROJECT_STATUSES.includes(status)) return fail(res, '项目状态不合法', 400, 400)
    if (status === 'COMPLETED' && !project.actual_delivery_date) {
      return fail(res, '请先在项目信息中登记实际交付日期，再标记完成', 400, 400)
    }

    await project.update({
      project_status: status,
      archived_at: status === 'CLOSED' ? new Date() : null,
      updated_at: new Date(),
    })
    ok(res, { id: project.id, projectStatus: status }, status === 'CLOSED' ? '项目已关闭' : '项目状态已更新')
  } catch (err) {
    next(err)
  }
})

// ---------- 成员维护：可选用户 / 角色 + 新增 / 调整 / 移除 ----------
router.get('/:id/member-options', PROJECT_EDITORS, async (req, res, next) => {
  try {
    const project = await Project.findByPk(req.params.id)
    if (!project) return fail(res, '项目不存在', 404, 404)
    const [users, roles, members] = await Promise.all([
      SysUser.findAll({
        where: { status: 1 },
        attributes: ['id', 'username', 'real_name', 'phone'],
        order: [['id', 'ASC']],
        include: [{ model: SysRole, as: 'roles', attributes: ['id', 'role_code', 'role_name'], through: { attributes: [] } }],
      }),
      SysRole.findAll({
        where: { status: 1 },
        attributes: ['id', 'role_code', 'role_name', 'role_category'],
        order: [['id', 'ASC']],
      }),
      ProjectMember.findAll({ where: { project_id: project.id, status: 1 }, attributes: ['user_id'] }),
    ])
    ok(res, serialize({ users, roles, usedUserIds: members.map((m) => m.user_id) }))
  } catch (err) {
    next(err)
  }
})

router.post('/:id/members', PROJECT_EDITORS, async (req, res, next) => {
  const t = await sequelize.transaction()
  try {
    const project = await Project.findByPk(req.params.id, { transaction: t })
    if (!project) {
      await t.rollback()
      return fail(res, '项目不存在', 404, 404)
    }
    const userId = Number(req.body?.userId)
    const roleId = Number(req.body?.roleId)
    if (!userId) {
      await t.rollback()
      return fail(res, '请选择成员', 400, 400)
    }
    if (!roleId) {
      await t.rollback()
      return fail(res, '请选择项目角色', 400, 400)
    }
    const [user, role] = await Promise.all([
      SysUser.findOne({ where: { id: userId, status: 1 }, transaction: t }),
      SysRole.findOne({ where: { id: roleId, status: 1 }, transaction: t }),
    ])
    if (!user) {
      await t.rollback()
      return fail(res, '用户不存在或已停用', 404, 404)
    }
    if (!role) {
      await t.rollback()
      return fail(res, '项目角色不存在', 404, 404)
    }
    const existing = await ProjectMember.findOne({
      where: { project_id: project.id, user_id: userId },
      transaction: t,
    })
    if (existing && existing.status === 1) {
      await t.rollback()
      return fail(res, '该成员已在项目中，可直接编辑角色或职责', 400, 400)
    }
    const joinedAt = req.body?.joinedAt || new Date().toISOString().slice(0, 10)
    const payload = {
      role_id: roleId,
      member_duty: req.body?.memberDuty || null,
      is_lead: req.body?.isLead ? 1 : 0,
      joined_at: joinedAt,
      left_at: null,
      status: 1,
      created_by: req.user.id,
    }
    let member
    if (existing) {
      await existing.update(payload, { transaction: t })
      member = existing
    } else {
      member = await ProjectMember.create({ project_id: project.id, user_id: userId, ...payload }, { transaction: t })
    }
    await syncProjectLeader(project, member, t)
    await project.save({ transaction: t })
    await t.commit()
    ok(res, serialize(member), '成员已加入项目')
  } catch (err) {
    if (!t.finished) await t.rollback()
    next(err)
  }
})

router.put('/:id/members/:memberId', PROJECT_EDITORS, async (req, res, next) => {
  const t = await sequelize.transaction()
  try {
    const project = await Project.findByPk(req.params.id, { transaction: t })
    if (!project) {
      await t.rollback()
      return fail(res, '项目不存在', 404, 404)
    }
    const member = await ProjectMember.findOne({
      where: { id: req.params.memberId, project_id: project.id, status: 1 },
      transaction: t,
    })
    if (!member) {
      await t.rollback()
      return fail(res, '项目成员不存在或已移除', 404, 404)
    }
    if (req.body?.roleId !== undefined) {
      const role = await SysRole.findOne({ where: { id: req.body.roleId, status: 1 }, transaction: t })
      if (!role) {
        await t.rollback()
        return fail(res, '项目角色不存在', 404, 404)
      }
      member.role_id = role.id
    }
    if (req.body?.memberDuty !== undefined) member.member_duty = req.body.memberDuty || null
    if (req.body?.isLead !== undefined) member.is_lead = req.body.isLead ? 1 : 0
    if (req.body?.joinedAt !== undefined) member.joined_at = req.body.joinedAt || null
    await member.save({ transaction: t })
    await syncProjectLeader(project, member, t)
    await project.save({ transaction: t })
    await t.commit()
    ok(res, serialize(member), '成员信息已更新')
  } catch (err) {
    if (!t.finished) await t.rollback()
    next(err)
  }
})

router.delete('/:id/members/:memberId', PROJECT_EDITORS, async (req, res, next) => {
  const t = await sequelize.transaction()
  try {
    const project = await Project.findByPk(req.params.id, { transaction: t })
    if (!project) {
      await t.rollback()
      return fail(res, '项目不存在', 404, 404)
    }
    const member = await ProjectMember.findOne({
      where: { id: req.params.memberId, project_id: project.id, status: 1 },
      transaction: t,
    })
    if (!member) {
      await t.rollback()
      return fail(res, '项目成员不存在或已移除', 404, 404)
    }
    member.status = 0
    member.left_at = new Date()
    await member.save({ transaction: t })
    await syncProjectLeader(project, member, t)
    await project.save({ transaction: t })
    await t.commit()
    ok(res, { id: member.id }, '成员已移出项目')
  } catch (err) {
    if (!t.finished) await t.rollback()
    next(err)
  }
})

// ---------- 问题闭环：登记 / 指派 / 处理 / 验证 / 关闭 ----------
const ISSUE_ROLES = [
  'ADMIN',
  'PROJECT_MANAGER',
  'PROJECT_ENGINEER',
  'QUALITY',
  'PROCESS_ENGINEER',
  'MECHANICAL_ENGINEER',
  'ELECTRICAL_ENGINEER',
  'ELECTRONIC_ENGINEER',
  'SOFTWARE_ENGINEER',
  'TEST_ENGINEER',
  'ASSEMBLER',
  'DEBUGGER',
  'DCC',
  'PLANNER',
  'PURCHASER',
  'MATERIAL_CONTROL',
  'WAREHOUSE',
  'FINANCE',
  'CUSTOMS',
  'SALES',
]
const ISSUE_EDITORS = requireRoles(ISSUE_ROLES)
const ISSUE_TYPES = ['RISK', 'MATERIAL', 'DELIVERY', 'SCHEDULE', 'QUALITY', 'OTHER']
const ISSUE_SEVERITIES = ['HIGH', 'MEDIUM', 'LOW']
const ISSUE_STATUSES = ['OPEN', 'ASSIGNED', 'PROCESSING', 'PENDING_VERIFY', 'CLOSED']

/** 生成同项目内递增问题编号：项目编号-I01 */
async function nextIssueCode(project, transaction) {
  const last = await ProjectIssue.findOne({
    where: { project_id: project.id, issue_code: { [Op.like]: `${project.project_code}-I%` } },
    order: [['issue_code', 'DESC']],
    transaction,
  })
  const seq = last ? Number(String(last.issue_code).slice(-2)) + 1 : 1
  return `${project.project_code}-I${String(seq).padStart(2, '0')}`
}

router.get('/:id/issues', async (req, res, next) => {
  try {
    const project = await Project.findByPk(req.params.id, { attributes: ['id'] })
    if (!project) return fail(res, '项目不存在', 404, 404)
    const issues = await ProjectIssue.findAll({
      where: { project_id: project.id },
      order: [
        ['discovered_at', 'DESC'],
        ['id', 'DESC'],
      ],
      include: [
        { model: SysUser, as: 'owner', attributes: ['id', 'real_name'] },
        { model: SysUser, as: 'reporter', attributes: ['id', 'real_name'] },
      ],
    })
    return ok(res, { total: issues.length, items: serialize(issues) })
  } catch (err) {
    next(err)
  }
})

router.post('/:id/issues', ISSUE_EDITORS, async (req, res, next) => {
  const t = await sequelize.transaction()
  try {
    const project = await Project.findByPk(req.params.id, { transaction: t })
    if (!project) {
      await t.rollback()
      return fail(res, '项目不存在', 404, 404)
    }
    const title = String(req.body?.issueTitle || '').trim()
    if (!title) {
      await t.rollback()
      return fail(res, '问题标题不能为空', 400, 400)
    }
    const issueType = req.body?.issueType || 'OTHER'
    const severity = req.body?.severity || 'MEDIUM'
    if (!ISSUE_TYPES.includes(issueType)) {
      await t.rollback()
      return fail(res, '问题类型不合法', 400, 400)
    }
    if (!ISSUE_SEVERITIES.includes(severity)) {
      await t.rollback()
      return fail(res, '严重程度不合法', 400, 400)
    }
    let owner = null
    if (req.body?.ownerUserId) {
      owner = await SysUser.findOne({ where: { id: req.body.ownerUserId, status: 1 }, transaction: t })
      if (!owner) {
        await t.rollback()
        return fail(res, '责任人不存在或已停用', 404, 404)
      }
    }
    const discoveredAt = req.body?.discoveredAt || new Date()
    const expected = dateOnly(req.body?.expectedResolveAt)
    if (req.body?.expectedResolveAt !== undefined && expected === undefined) {
      await t.rollback()
      return fail(res, '期望关闭日期格式应为 YYYY-MM-DD', 400, 400)
    }
    const issue = await ProjectIssue.create(
      {
        project_id: project.id,
        stage_id: req.body?.stageId || null,
        task_id: req.body?.taskId || null,
        issue_code: await nextIssueCode(project, t),
        issue_title: title,
        issue_description: req.body?.issueDescription || null,
        issue_type: issueType,
        severity,
        issue_status: owner ? 'ASSIGNED' : 'OPEN',
        reporter_user_id: req.user.id,
        owner_user_id: owner ? owner.id : null,
        discovered_at: discoveredAt,
        expected_resolve_at: expected || null,
        customer_visible: req.body?.customerVisible ? 1 : 0,
        created_at: new Date(),
        updated_at: new Date(),
      },
      { transaction: t },
    )
    await t.commit()
    ok(res, serialize(issue), owner ? '问题已登记并指派' : '问题已登记')
  } catch (err) {
    if (!t.finished) await t.rollback()
    next(err)
  }
})

router.put('/:id/issues/:issueId', ISSUE_EDITORS, async (req, res, next) => {
  const t = await sequelize.transaction()
  try {
    const project = await Project.findByPk(req.params.id, { transaction: t })
    if (!project) {
      await t.rollback()
      return fail(res, '项目不存在', 404, 404)
    }
    const issue = await ProjectIssue.findOne({
      where: { id: req.params.issueId, project_id: project.id },
      transaction: t,
    })
    if (!issue) {
      await t.rollback()
      return fail(res, '问题不存在', 404, 404)
    }
    const body = req.body || {}
    if (body.issueTitle !== undefined) {
      const title = String(body.issueTitle).trim()
      if (!title) {
        await t.rollback()
        return fail(res, '问题标题不能为空', 400, 400)
      }
      issue.issue_title = title
    }
    if (body.issueDescription !== undefined) issue.issue_description = body.issueDescription || null
    if (body.issueType !== undefined) {
      if (!ISSUE_TYPES.includes(body.issueType)) {
        await t.rollback()
        return fail(res, '问题类型不合法', 400, 400)
      }
      issue.issue_type = body.issueType
    }
    if (body.severity !== undefined) {
      if (!ISSUE_SEVERITIES.includes(body.severity)) {
        await t.rollback()
        return fail(res, '严重程度不合法', 400, 400)
      }
      issue.severity = body.severity
    }
    if (body.ownerUserId !== undefined) {
      if (body.ownerUserId) {
        const owner = await SysUser.findOne({ where: { id: body.ownerUserId, status: 1 }, transaction: t })
        if (!owner) {
          await t.rollback()
          return fail(res, '责任人不存在或已停用', 404, 404)
        }
        issue.owner_user_id = owner.id
      } else {
        issue.owner_user_id = null
      }
    }
    if (body.expectedResolveAt !== undefined) {
      const expected = dateOnly(body.expectedResolveAt)
      if (expected === undefined) {
        await t.rollback()
        return fail(res, '期望关闭日期格式应为 YYYY-MM-DD', 400, 400)
      }
      issue.expected_resolve_at = expected
    }
    if (body.customerVisible !== undefined) issue.customer_visible = body.customerVisible ? 1 : 0
    if (body.issueStatus !== undefined) {
      if (!ISSUE_STATUSES.includes(body.issueStatus)) {
        await t.rollback()
        return fail(res, '问题状态不合法', 400, 400)
      }
      if (body.issueStatus === 'ASSIGNED' && !issue.owner_user_id) {
        await t.rollback()
        return fail(res, '指派前请先选择责任人', 400, 400)
      }
      if (body.resolution !== undefined) issue.resolution = String(body.resolution || '').trim() || null
      if (['PENDING_VERIFY', 'CLOSED'].includes(body.issueStatus) && !String(issue.resolution || '').trim()) {
        await t.rollback()
        return fail(res, '提交验证或关闭前请填写处理结果', 400, 400)
      }
      issue.issue_status = body.issueStatus
      if (['PENDING_VERIFY', 'CLOSED'].includes(body.issueStatus)) {
        issue.resolved_at = issue.resolved_at || new Date()
      } else {
        issue.resolved_at = null
      }
    }
    issue.updated_at = new Date()
    await issue.save({ transaction: t })
    await t.commit()
    ok(res, serialize(issue), '问题已更新')
  } catch (err) {
    if (!t.finished) await t.rollback()
    next(err)
  }
})

// ---------- 单据：CA 成本分析 + 生产通知单（录入 / 提交 / 审批 / 下发） ----------
const COST_EDITORS = requireRoles('ADMIN', 'SALES', 'PROJECT_MANAGER')
const COST_APPROVERS = requireRoles('ADMIN', 'PROJECT_MANAGER')
const NOTICE_EDITORS = requireRoles('ADMIN', 'PROJECT_MANAGER', 'PLANNER')
const NOTICE_EXECUTORS = requireRoles('ADMIN', 'PROJECT_MANAGER', 'PLANNER', 'ASSEMBLER')

const ITEM_CATEGORIES = ['MATERIAL', 'PROCESS', 'LABOR', 'TRAVEL', 'OUTSOURCE', 'OTHER']
const PRICE_SOURCES = ['LATEST_PURCHASE', 'QUOTE', 'ESTIMATE']

const round2 = (v) => Math.round(Number(v || 0) * 100) / 100
const dayOnly = (v) => (v ? String(v).slice(0, 10) : null)

/** 校验并归一化成本明细：金额 = 数量 × 单价，后端重算防止前端传值不一致 */
function normalizeCostItems(items) {
  if (!Array.isArray(items) || !items.length) return { error: '至少需要填写一条成本明细' }
  const rows = []
  for (const [index, raw] of items.entries()) {
    const name = String(raw?.itemName || '').trim()
    if (!name) return { error: `第 ${index + 1} 行缺少项目名称` }
    const quantity = Number(raw?.quantity)
    const unitPrice = Number(raw?.unitPrice)
    if (!Number.isFinite(quantity) || quantity <= 0) return { error: `第 ${index + 1} 行数量必须大于 0` }
    if (!Number.isFinite(unitPrice) || unitPrice < 0) return { error: `第 ${index + 1} 行单价不合法` }
    rows.push({
      item_category: ITEM_CATEGORIES.includes(raw?.itemCategory) ? raw.itemCategory : 'MATERIAL',
      item_name: name.slice(0, 200),
      spec_model: raw?.specModel ? String(raw.specModel).slice(0, 200) : null,
      quantity,
      unit: raw?.unit ? String(raw.unit).slice(0, 20) : null,
      unit_price: round2(unitPrice),
      amount: round2(quantity * unitPrice),
      price_source: PRICE_SOURCES.includes(raw?.priceSource) ? raw.priceSource : 'LATEST_PURCHASE',
      supplier_name: raw?.supplierName ? String(raw.supplierName).slice(0, 200) : null,
      remark: raw?.remark ? String(raw.remark).slice(0, 500) : null,
    })
  }
  return { rows, total: round2(rows.reduce((sum, r) => sum + r.amount, 0)) }
}

function loadCostDoc(id) {
  return ProjectCostAnalysis.findByPk(id, {
    include: [
      { model: ProjectCostItem, as: 'items', separate: true, order: [['sort_order', 'ASC']] },
      { model: SysUser, as: 'preparer', attributes: ['id', 'real_name'] },
      { model: SysUser, as: 'approver', attributes: ['id', 'real_name'] },
    ],
  })
}

function loadNoticeDoc(id) {
  return ProductionNotice.findByPk(id, {
    include: [
      { model: SysUser, as: 'planOwner', attributes: ['id', 'real_name'] },
      { model: SysUser, as: 'issuer', attributes: ['id', 'real_name'] },
    ],
  })
}

/** 新建 CA 成本分析：版本号自动递增，编号 = 项目编号-CAxx，初始为草稿 */
router.post('/:id/cost-analyses', COST_EDITORS, async (req, res, next) => {
  const t = await sequelize.transaction()
  try {
    const project = await Project.findByPk(req.params.id, { transaction: t })
    if (!project) {
      await t.rollback()
      return fail(res, '项目不存在', 404, 404)
    }
    const parsed = normalizeCostItems(req.body?.items)
    if (parsed.error) {
      await t.rollback()
      return fail(res, parsed.error, 400, 400)
    }

    const maxVersion = Number(
      (await ProjectCostAnalysis.max('version', { where: { project_id: project.id }, transaction: t })) || 0,
    )
    const version = maxVersion + 1
    const doc = await ProjectCostAnalysis.create(
      {
        project_id: project.id,
        cost_code: `${project.project_code}-CA${String(version).padStart(2, '0')}`,
        version,
        cost_status: 'DRAFT',
        total_amount: parsed.total,
        currency_code: req.body?.currencyCode === 'USD' ? 'USD' : 'CNY',
        prepared_by: req.user.id,
        valid_from: dayOnly(req.body?.validFrom),
        valid_to: dayOnly(req.body?.validTo),
        remark: req.body?.remark || null,
        created_by: req.user.id,
        created_at: new Date(),
        updated_at: new Date(),
      },
      { transaction: t },
    )

    await ProjectCostItem.bulkCreate(
      parsed.rows.map((row, index) => ({ ...row, cost_analysis_id: doc.id, sort_order: index, created_at: new Date() })),
      { transaction: t },
    )

    await t.commit()
    ok(res, serialize(await loadCostDoc(doc.id)), 'CA 成本分析已创建，状态为草稿')
  } catch (err) {
    if (!t.finished) await t.rollback()
    next(err)
  }
})

/** 修改 CA：仅草稿/已驳回可改，明细整体替换并重算合计 */
router.put('/:id/cost-analyses/:costId', COST_EDITORS, async (req, res, next) => {
  const t = await sequelize.transaction()
  try {
    const doc = await ProjectCostAnalysis.findOne({
      where: { id: req.params.costId, project_id: req.params.id },
      transaction: t,
    })
    if (!doc) {
      await t.rollback()
      return fail(res, 'CA 成本分析不存在', 404, 404)
    }
    if (!['DRAFT', 'REJECTED'].includes(doc.cost_status)) {
      await t.rollback()
      return fail(res, '只有草稿或已驳回的 CA 可以修改', 409, 409)
    }

    const parsed = req.body?.items ? normalizeCostItems(req.body.items) : null
    if (parsed?.error) {
      await t.rollback()
      return fail(res, parsed.error, 400, 400)
    }

    if (parsed) {
      await ProjectCostItem.destroy({ where: { cost_analysis_id: doc.id }, transaction: t })
      await ProjectCostItem.bulkCreate(
        parsed.rows.map((row, index) => ({ ...row, cost_analysis_id: doc.id, sort_order: index, created_at: new Date() })),
        { transaction: t },
      )
    }

    await doc.update(
      {
        total_amount: parsed ? parsed.total : doc.total_amount,
        remark: req.body?.remark !== undefined ? req.body.remark || null : doc.remark,
        valid_from: req.body?.validFrom !== undefined ? dayOnly(req.body.validFrom) : doc.valid_from,
        valid_to: req.body?.validTo !== undefined ? dayOnly(req.body.validTo) : doc.valid_to,
        updated_at: new Date(),
      },
      { transaction: t },
    )

    await t.commit()
    ok(res, serialize(await loadCostDoc(doc.id)), 'CA 成本分析已保存')
  } catch (err) {
    if (!t.finished) await t.rollback()
    next(err)
  }
})

/** 提交审批：草稿 / 已驳回 → 已提交 */
router.post('/:id/cost-analyses/:costId/submit', COST_EDITORS, async (req, res, next) => {
  try {
    const doc = await ProjectCostAnalysis.findOne({
      where: { id: req.params.costId, project_id: req.params.id },
    })
    if (!doc) return fail(res, 'CA 成本分析不存在', 404, 404)
    if (!['DRAFT', 'REJECTED'].includes(doc.cost_status)) {
      return fail(res, '当前状态不允许提交审批', 409, 409)
    }
    const count = await ProjectCostItem.count({ where: { cost_analysis_id: doc.id } })
    if (!count) return fail(res, '成本明细为空，无法提交审批', 400, 400)

    await doc.update(
      { cost_status: 'SUBMITTED', submitted_by: req.user.id, submitted_at: new Date(), updated_at: new Date() },
    )
    ok(res, serialize(await loadCostDoc(doc.id)), '已提交审批')
  } catch (err) {
    next(err)
  }
})

/** 审批通过：已提交 → 已审批 */
router.post('/:id/cost-analyses/:costId/approve', COST_APPROVERS, async (req, res, next) => {
  try {
    const doc = await ProjectCostAnalysis.findOne({
      where: { id: req.params.costId, project_id: req.params.id },
    })
    if (!doc) return fail(res, 'CA 成本分析不存在', 404, 404)
    if (doc.cost_status !== 'SUBMITTED') return fail(res, '只有已提交的 CA 可以审批', 409, 409)

    await doc.update(
      { cost_status: 'APPROVED', approved_by: req.user.id, approved_at: new Date(), updated_at: new Date() },
    )
    ok(res, serialize(await loadCostDoc(doc.id)), '审批通过')
  } catch (err) {
    next(err)
  }
})

/** 审批驳回：已提交 → 已驳回，驳回理由并入备注 */
router.post('/:id/cost-analyses/:costId/reject', COST_APPROVERS, async (req, res, next) => {
  try {
    const doc = await ProjectCostAnalysis.findOne({
      where: { id: req.params.costId, project_id: req.params.id },
    })
    if (!doc) return fail(res, 'CA 成本分析不存在', 404, 404)
    if (doc.cost_status !== 'SUBMITTED') return fail(res, '只有已提交的 CA 可以驳回', 409, 409)

    const reason = String(req.body?.reason || '').trim()
    if (!reason) return fail(res, '请填写驳回理由', 400, 400)

    const remark = `[驳回 ${new Date().toISOString().slice(0, 10)}] ${reason}${doc.remark ? `｜${doc.remark}` : ''}`
    await doc.update(
      { cost_status: 'REJECTED', approved_by: req.user.id, approved_at: new Date(), remark: remark.slice(0, 4000), updated_at: new Date() },
    )
    ok(res, serialize(await loadCostDoc(doc.id)), '已驳回，可修改后重新提交')
  } catch (err) {
    next(err)
  }
})

/** 新建生产通知单：版本自动递增，编号 = 项目编号-PNxx */
router.post('/:id/production-notices', NOTICE_EDITORS, async (req, res, next) => {
  const t = await sequelize.transaction()
  try {
    const project = await Project.findByPk(req.params.id, { transaction: t })
    if (!project) {
      await t.rollback()
      return fail(res, '项目不存在', 404, 404)
    }
    const content = String(req.body?.noticeContent || '').trim()
    if (!content) {
      await t.rollback()
      return fail(res, '请填写生产通知内容', 400, 400)
    }
    const begin = dayOnly(req.body?.plannedAssemblyStart)
    const end = dayOnly(req.body?.plannedAssemblyEnd)
    if (begin && end && begin > end) {
      await t.rollback()
      return fail(res, '计划装配开始日期不能晚于结束日期', 400, 400)
    }

    const maxVersion = Number(
      (await ProductionNotice.max('version', { where: { project_id: project.id }, transaction: t })) || 0,
    )
    const version = maxVersion + 1
    const doc = await ProductionNotice.create(
      {
        project_id: project.id,
        notice_no: `${project.project_code}-PN${String(version).padStart(2, '0')}`,
        version,
        notice_status: 'DRAFT',
        plan_owner_user_id: req.body?.planOwnerUserId || req.user.id,
        planned_kickoff_date: dayOnly(req.body?.plannedKickoffDate),
        planned_assembly_start: begin,
        planned_assembly_end: end,
        planned_debug_start: dayOnly(req.body?.plannedDebugStart),
        planned_debug_end: dayOnly(req.body?.plannedDebugEnd),
        planned_delivery_date: dayOnly(req.body?.plannedDeliveryDate),
        packaging_required: req.body?.packagingRequired === false ? 0 : 1,
        notice_content: content,
        remark: req.body?.remark || null,
        created_by: req.user.id,
        created_at: new Date(),
        updated_at: new Date(),
      },
      { transaction: t },
    )

    await t.commit()
    ok(res, serialize(await loadNoticeDoc(doc.id)), '生产通知单已创建，状态为草稿')
  } catch (err) {
    if (!t.finished) await t.rollback()
    next(err)
  }
})

/** 修改通知单：仅草稿可改 */
router.put('/:id/production-notices/:noticeId', NOTICE_EDITORS, async (req, res, next) => {
  try {
    const doc = await ProductionNotice.findOne({
      where: { id: req.params.noticeId, project_id: req.params.id },
    })
    if (!doc) return fail(res, '生产通知单不存在', 404, 404)
    if (doc.notice_status !== 'DRAFT') return fail(res, '只有草稿状态的通知单可以修改', 409, 409)

    const content = req.body?.noticeContent !== undefined ? String(req.body.noticeContent || '').trim() : doc.notice_content
    if (!content) return fail(res, '请填写生产通知内容', 400, 400)
    const begin = req.body?.plannedAssemblyStart !== undefined ? dayOnly(req.body.plannedAssemblyStart) : doc.planned_assembly_start
    const end = req.body?.plannedAssemblyEnd !== undefined ? dayOnly(req.body.plannedAssemblyEnd) : doc.planned_assembly_end
    if (begin && end && begin > end) return fail(res, '计划装配开始日期不能晚于结束日期', 400, 400)

    await doc.update({
      plan_owner_user_id: req.body?.planOwnerUserId || doc.plan_owner_user_id,
      planned_kickoff_date:
        req.body?.plannedKickoffDate !== undefined ? dayOnly(req.body.plannedKickoffDate) : doc.planned_kickoff_date,
      planned_assembly_start: begin,
      planned_assembly_end: end,
      planned_debug_start:
        req.body?.plannedDebugStart !== undefined ? dayOnly(req.body.plannedDebugStart) : doc.planned_debug_start,
      planned_debug_end: req.body?.plannedDebugEnd !== undefined ? dayOnly(req.body.plannedDebugEnd) : doc.planned_debug_end,
      planned_delivery_date:
        req.body?.plannedDeliveryDate !== undefined ? dayOnly(req.body.plannedDeliveryDate) : doc.planned_delivery_date,
      packaging_required: req.body?.packagingRequired === undefined ? doc.packaging_required : req.body.packagingRequired ? 1 : 0,
      notice_content: content,
      remark: req.body?.remark !== undefined ? req.body.remark || null : doc.remark,
      updated_at: new Date(),
    })
    ok(res, serialize(await loadNoticeDoc(doc.id)), '生产通知单已保存')
  } catch (err) {
    next(err)
  }
})

/** 动作流转：下发 / 开始执行 / 完成 / 取消 */
const NOTICE_FLOW = {
  issue: { from: ['DRAFT'], to: 'RELEASED', message: '通知单已下发' },
  start: { from: ['RELEASED'], to: 'IN_PROGRESS', message: '通知单已进入执行中' },
  complete: { from: ['RELEASED', 'IN_PROGRESS'], to: 'COMPLETED', message: '通知单已完成' },
  cancel: { from: ['DRAFT', 'RELEASED', 'IN_PROGRESS'], to: 'CANCELLED', message: '通知单已取消' },
}

router.post('/:id/production-notices/:noticeId/:action', NOTICE_EXECUTORS, async (req, res, next) => {
  try {
    const action = NOTICE_FLOW[req.params.action]
    if (!action) return fail(res, '不支持的单据动作', 400, 400)

    const doc = await ProductionNotice.findOne({
      where: { id: req.params.noticeId, project_id: req.params.id },
    })
    if (!doc) return fail(res, '生产通知单不存在', 404, 404)
    if (!action.from.includes(doc.notice_status)) {
      return fail(res, `当前状态（${doc.notice_status}）不允许执行该动作`, 409, 409)
    }

    const patch = { notice_status: action.to, updated_at: new Date() }
    if (action.to === 'RELEASED') {
      patch.issued_by = req.user.id
      patch.issued_at = new Date()
    }
    if (req.body?.remark && action.to === 'CANCELLED') {
      patch.remark = `[已取消] ${String(req.body.remark).slice(0, 480)}`
    }

    await doc.update(patch)

    let message = action.message
    if (action.to === 'RELEASED') {
      // 通知单下发后自动生成生产执行单，进入待装配
      const [execution] = await ProductionExecution.findOrCreate({
        where: { notice_id: doc.id },
        defaults: {
          project_id: doc.project_id,
          notice_id: doc.id,
          execution_code: `${doc.notice_no}-EX01`,
          production_status: 'WAITING',
          assembly_qty: 1,
          created_by: req.user.id,
          created_at: new Date(),
          updated_at: new Date(),
        },
      })
      message = `${action.message}，已生成生产执行单 ${execution.execution_code}`
    }

    ok(res, serialize(await loadNoticeDoc(doc.id)), message)
  } catch (err) {
    next(err)
  }
})

// ---------- 项目详情：基本信息 + 阶段时间轴 + 任务 + 问题 + 成员 ----------
router.get('/progress', async (req, res, next) => {
  try {
    const includeClosed = String(req.query.includeClosed || '') === '1'
    const where = {}
    if (!includeClosed) where.project_status = { [Op.ne]: 'CLOSED' }
    const projects = await Project.findAll({
      where,
      include: [
        { model: Customer, as: 'customer', attributes: ['id', 'customer_name'] },
        {
          model: ProjectStage,
          as: 'stages',
          separate: true,
          order: [['sequence_no', 'ASC']],
          attributes: [
            'id', 'stage_code', 'stage_name', 'sequence_no', 'planned_start_date', 'planned_end_date',
            'actual_start_date', 'actual_end_date', 'progress', 'stage_status',
          ],
        },
      ],
      order: [['start_date', 'ASC'], ['id', 'ASC']],
    })
    const items = projects.map((project) => {
      const stages = project.stages || []
      const statusMeta = getStatusProgress(project.project_status)
      return {
        id: project.id,
        projectCode: project.project_code,
        projectName: project.project_name,
        status: project.project_status,
        statusGroup: statusGroup(project.project_status),
        customerName: project.customer?.customer_name || '',
        startDate: dayOnly(project.start_date) || null,
        plannedDeliveryDate: dayOnly(project.planned_delivery_date) || null,
        actualDeliveryDate: dayOnly(project.actual_delivery_date) || null,
        progress: statusMeta.progress,
        stages: stages.map((stage) => ({
          id: stage.id,
          stageCode: stage.stage_code,
          stageName: stage.stage_name,
          sequenceNo: stage.sequence_no,
          plannedStartDate: dayOnly(stage.planned_start_date) || null,
          plannedEndDate: dayOnly(stage.planned_end_date) || null,
          actualStartDate: dayOnly(stage.actual_start_date) || null,
          actualEndDate: dayOnly(stage.actual_end_date) || null,
          progress: Number(stage.progress) || 0,
          status: stage.stage_status,
        })),
      }
    })
    ok(res, { total: items.length, items })
  } catch (err) {
    next(err)
  }
})

router.get('/:id', async (req, res, next) => {
  try {
    const detail = await Project.findByPk(req.params.id, {
      include: [
        { model: Customer, as: 'customer' },
        { model: SysUser, as: 'manager', attributes: ['id', 'real_name', 'phone'] },
        { model: SysUser, as: 'engineer', attributes: ['id', 'real_name', 'phone'] },
        { model: ProjectStage, as: 'stages', separate: true, order: [['sequence_no', 'ASC']], include: [{ model: SysUser, as: 'owner', attributes: ['id', 'real_name'] }] },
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
          where: { status: 1 },
          required: false,
          order: [['id', 'ASC']],
          include: [
            { model: SysUser, as: 'user', attributes: ['id', 'real_name', 'phone'] },
            { model: SysRole, as: 'role', attributes: ['id', 'role_code', 'role_name'] },
          ],
        },
        {
          model: ProjectCostAnalysis,
          as: 'costAnalyses',
          separate: true,
          order: [['version', 'DESC']],
          include: [
            { model: ProjectCostItem, as: 'items', separate: true, order: [['sort_order', 'ASC']] },
            { model: SysUser, as: 'preparer', attributes: ['id', 'real_name'] },
            { model: SysUser, as: 'approver', attributes: ['id', 'real_name'] },
          ],
        },
        {
          model: ProductionNotice,
          as: 'notices',
          separate: true,
          order: [['version', 'DESC']],
          include: [
            { model: SysUser, as: 'planOwner', attributes: ['id', 'real_name'] },
            { model: SysUser, as: 'issuer', attributes: ['id', 'real_name'] },
          ],
        },
        {
          model: ProjectBom,
          as: 'boms',
          separate: true,
          order: [
            ['bom_type', 'ASC'],
            ['version', 'DESC'],
          ],
          include: [
            { model: ProjectBomItem, as: 'items', separate: true, order: [['sort_order', 'ASC']] },
            { model: SysUser, as: 'preparer', attributes: ['id', 'real_name'] },
            { model: SysUser, as: 'releaser', attributes: ['id', 'real_name'] },
          ],
        },
        {
          model: PurchaseRequisition,
          as: 'requisitions',
          separate: true,
          order: [['version', 'DESC']],
          include: [
            { model: PurchaseRequisitionItem, as: 'items', separate: true, order: [['sort_order', 'ASC']] },
            { model: SysUser, as: 'requester', attributes: ['id', 'real_name'] },
            { model: SysUser, as: 'approver', attributes: ['id', 'real_name'] },
          ],
        },
        {
          model: PurchaseOrder,
          as: 'purchaseOrders',
          separate: true,
          order: [['id', 'DESC']],
          include: [
            { model: PurchaseOrderItem, as: 'items', separate: true, order: [['sort_order', 'ASC']] },
            { model: PurchaseRequisition, as: 'requisition', attributes: ['id', 'req_code', 'req_status'] },
            { model: Supplier, as: 'supplier', attributes: ['id', 'supplier_code', 'supplier_name', 'contact_name', 'contact_phone'] },
            { model: SysUser, as: 'issuer', attributes: ['id', 'real_name'] },
          ],
        },
        {
          model: IncomingInspection,
          as: 'inspections',
          separate: true,
          order: [['id', 'DESC']],
          include: [
            { model: IncomingInspectionItem, as: 'items', separate: true, order: [['sort_order', 'ASC']] },
            { model: PurchaseOrder, as: 'purchaseOrder', attributes: ['id', 'po_code', 'supplier_name', 'po_status'] },
            { model: SysUser, as: 'inspector', attributes: ['id', 'real_name'] },
            { model: StockIn, as: 'stockIns', separate: true, order: [['id', 'ASC']] },
          ],
        },
        {
          model: StockIn,
          as: 'stockIns',
          separate: true,
          order: [['id', 'DESC']],
          include: [
            { model: StockInItem, as: 'items', separate: true, order: [['sort_order', 'ASC']] },
            { model: PurchaseOrder, as: 'purchaseOrder', attributes: ['id', 'po_code', 'supplier_name'] },
            { model: IncomingInspection, as: 'inspection', attributes: ['id', 'inspection_code', 'inspection_status'] },
            { model: SysUser, as: 'confirmer', attributes: ['id', 'real_name'] },
          ],
        },
        {
          model: MaterialIssue,
          as: 'materialIssues',
          separate: true,
          order: [['id', 'DESC']],
          include: [
            { model: MaterialIssueItem, as: 'items', separate: true, order: [['sort_order', 'ASC']] },
            { model: ProjectBom, as: 'bom', attributes: ['id', 'bom_code', 'bom_type', 'version', 'bom_status'] },
            { model: SysUser, as: 'requester', attributes: ['id', 'real_name'] },
            { model: SysUser, as: 'confirmer', attributes: ['id', 'real_name'] },
          ],
        },
        {
          model: ProductionExecution,
          as: 'executions',
          separate: true,
          order: [['id', 'DESC']],
          include: [
            { model: ProductionNotice, as: 'notice', attributes: ['id', 'notice_no', 'notice_status', 'planned_delivery_date'] },
            { model: SysUser, as: 'assemblyOwner', attributes: ['id', 'real_name'] },
            { model: SysUser, as: 'debugOwner', attributes: ['id', 'real_name'] },
          ],
        },
        {
          model: OqcInspection,
          as: 'oqcInspections',
          separate: true,
          order: [['id', 'DESC']],
          include: [
            { model: ProductionNotice, as: 'notice', attributes: ['id', 'notice_no'] },
            { model: ProductionExecution, as: 'execution', attributes: ['id', 'execution_code', 'production_status', 'assembly_qty'] },
            { model: SysUser, as: 'inspector', attributes: ['id', 'real_name'] },
            { model: Shipment, as: 'shipment', attributes: ['id', 'shipment_code', 'shipment_status', 'etd', 'ship_date'] },
          ],
        },
        {
          model: Shipment,
          as: 'shipments',
          separate: true,
          order: [['id', 'DESC']],
          include: [
            { model: ProductionNotice, as: 'notice', attributes: ['id', 'notice_no'] },
            { model: OqcInspection, as: 'oqc', attributes: ['id', 'oqc_code', 'oqc_status', 'pass_qty'] },
            { model: SysUser, as: 'confirmer', attributes: ['id', 'real_name'] },
          ],
        },
        {
          model: CustomsDeclaration,
          as: 'customsDeclarations',
          separate: true,
          order: [['id', 'DESC']],
          include: [
            { model: Shipment, as: 'shipment', attributes: ['id', 'shipment_code', 'shipment_status', 'packing_qty', 'ship_date', 'etd', 'destination'] },
            { model: ProductionNotice, as: 'notice', attributes: ['id', 'notice_no'] },
            { model: SysUser, as: 'submitter', attributes: ['id', 'real_name'] },
            { model: SysUser, as: 'releaser', attributes: ['id', 'real_name'] },
            {
              model: CustomsDocument,
              as: 'documents',
              separate: true,
              order: [['sort_order', 'ASC']],
              include: [{ model: SysUser, as: 'readyUser', attributes: ['id', 'real_name'] }],
            },
          ],
        },
        {
          model: CustomerAcceptance,
          as: 'customerAcceptances',
          separate: true,
          order: [['id', 'DESC']],
          include: [
            { model: Shipment, as: 'shipment', attributes: ['id', 'shipment_code', 'shipment_status', 'packing_qty', 'ship_date', 'destination'] },
            { model: ProductionNotice, as: 'notice', attributes: ['id', 'notice_no'] },
            { model: SysUser, as: 'signer', attributes: ['id', 'real_name'] },
          ],
        },
        {
          model: ArrivalRecord,
          as: 'arrivalRecords',
          separate: true,
          order: [['id', 'DESC']],
          include: [
            { model: Shipment, as: 'shipment', attributes: ['id', 'shipment_code', 'shipment_status', 'packing_qty', 'ship_date', 'destination', 'carrier'] },
            { model: ProductionNotice, as: 'notice', attributes: ['id', 'notice_no'] },
            { model: SysUser, as: 'siteOwner', attributes: ['id', 'real_name'] },
            { model: SysUser, as: 'completer', attributes: ['id', 'real_name'] },
          ],
        },
        {
          model: AcceptanceBatch,
          as: 'acceptanceBatches',
          separate: true,
          order: [['id', 'DESC']],
          include: [
            { model: Shipment, as: 'shipment', attributes: ['id', 'shipment_code', 'shipment_status', 'packing_qty', 'ship_date', 'destination'] },
            { model: ProductionNotice, as: 'notice', attributes: ['id', 'notice_no'] },
            { model: SysUser, as: 'creator', attributes: ['id', 'real_name'] },
            { model: SysUser, as: 'confirmer', attributes: ['id', 'real_name'] },
          ],
        },
        {
          model: ProjectInvoice,
          as: 'invoices',
          separate: true,
          order: [['id', 'DESC']],
          include: [
            { model: AcceptanceBatch, as: 'batch', attributes: ['id', 'batch_code', 'batch_type', 'batch_status', 'actual_date'] },
            { model: SysUser, as: 'creator', attributes: ['id', 'real_name'] },
            { model: SysUser, as: 'issuer', attributes: ['id', 'real_name'] },
            {
              model: PaymentReceipt,
              as: 'receipts',
              separate: true,
              where: { receipt_status: 'CONFIRMED' },
              required: false,
              attributes: ['id', 'receipt_code', 'amount', 'received_date'],
            },
          ],
        },
        {
          model: PaymentReceipt,
          as: 'paymentReceipts',
          separate: true,
          order: [['id', 'DESC']],
          include: [
            { model: ProjectInvoice, as: 'invoice', attributes: ['id', 'invoice_code', 'invoice_no', 'amount', 'invoice_status'] },
            { model: SysUser, as: 'recorder', attributes: ['id', 'real_name'] },
          ],
        },
      ],
    })

    if (!detail) return fail(res, '项目不存在', 404, 404)

    const obj = detail.toJSON()
    const statusMeta = getStatusProgress(obj.project_status)
    const inventory = await inventoryOf(detail.id)

    ok(res, {
      ...serialize(obj),
      progress: statusMeta.progress,
      currentStage: statusMeta.label,
      statusGroup: statusGroup(obj.project_status),
      inventory,
    })
  } catch (err) {
    next(err)
  }
})

// ---------------------------------------------------------------------------
// 项目附件：文件落盘到 server/uploads/projects/<项目ID>，不新增数据表，
// 文件元信息（名称、大小、更新时间）由目录实时读取。
// ---------------------------------------------------------------------------
const UPLOAD_ROOT = path.resolve(__dirname, '../../uploads/projects')
const ATTACHMENT_ROLES = requireRoles(
  'ADMIN',
  'PROJECT_MANAGER',
  'PROJECT_ENGINEER',
  'DCC',
  'SYSTEM_DOC',
  'SALES',
  'PURCHASER',
  'CUSTOMS',
  'QUALITY',
  'PLANNER',
)
const ATTACHMENT_MAX_SIZE = 20 * 1024 * 1024
const ATTACHMENT_EXT = new Set([
  '.pdf', '.doc', '.docx', '.xls', '.xlsx', '.ppt', '.pptx', '.txt', '.csv',
  '.png', '.jpg', '.jpeg', '.webp', '.gif', '.zip', '.rar', '.7z', '.dwg', '.step', '.stp',
])

function normalizeFileName(value) {
  const raw = String(value || 'file')
  if (/[^\x00-\xff]/.test(raw)) return raw
  try {
    const decoded = Buffer.from(raw, 'latin1').toString('utf8')
    return decoded || raw
  } catch (e) {
    return raw
  }
}

function safeFileName(value) {
  return normalizeFileName(value)
    .replace(/[\\/:*?"<>|]/g, '_')
    .replace(/\.{2,}/g, '_')
    .slice(-120)
}

function projectAttachmentDir(projectId) {
  const dir = path.join(UPLOAD_ROOT, String(projectId))
  fs.mkdirSync(dir, { recursive: true })
  return dir
}

function displayAttachmentName(storedName) {
  return String(storedName).replace(/^\d{13}_[a-z0-9]{6}_/, '')
}

function attachmentItem(projectId, storedName, stat) {
  const displayName = displayAttachmentName(storedName)
  const ext = path.extname(displayName).toLowerCase()
  return {
    id: storedName,
    name: displayName,
    ext: ext.replace('.', '').toUpperCase() || 'FILE',
    size: stat.size,
    uploadedAt: stat.mtime.toISOString(),
    downloadUrl: `/api/projects/${projectId}/attachments/${encodeURIComponent(storedName)}/download`,
  }
}

const attachmentStorage = multer.diskStorage({
  destination(req, file, cb) {
    try {
      cb(null, projectAttachmentDir(req.params.id))
    } catch (err) {
      cb(err)
    }
  },
  filename(req, file, cb) {
    const original = safeFileName(file.originalname)
    const ext = path.extname(original)
    const stamp = Date.now()
    const rand = Math.random().toString(36).slice(2, 8)
    cb(null, `${stamp}_${rand}_${path.basename(original, ext)}${ext}`)
  },
})

const attachmentUpload = multer({
  storage: attachmentStorage,
  limits: { fileSize: ATTACHMENT_MAX_SIZE, files: 1 },
  fileFilter(req, file, cb) {
    const ext = path.extname(safeFileName(file.originalname)).toLowerCase()
    if (!ATTACHMENT_EXT.has(ext)) {
      return cb(new Error(`不支持的文件类型：${ext || '未知'}，请上传文档、表格、图纸、图片或压缩包`))
    }
    cb(null, true)
  },
})

router.get('/:id/attachments', async (req, res, next) => {
  try {
    const projectId = String(req.params.id)
    const dir = projectAttachmentDir(projectId)
    const items = fs
      .readdirSync(dir, { withFileTypes: true })
      .filter((entry) => entry.isFile() && !entry.name.startsWith('.'))
      .map((entry) => attachmentItem(projectId, entry.name, fs.statSync(path.join(dir, entry.name))))
      .sort((a, b) => new Date(b.uploadedAt) - new Date(a.uploadedAt))
    ok(res, { total: items.length, items })
  } catch (err) {
    next(err)
  }
})

router.post('/:id/attachments', ATTACHMENT_ROLES, (req, res, next) => {
  attachmentUpload.single('file')(req, res, (err) => {
    if (err) {
      const tooLarge = err.code === 'LIMIT_FILE_SIZE'
      return fail(res, tooLarge ? '单个附件不能超过 20MB' : err.message, 400, 400)
    }
    if (!req.file) return fail(res, '请选择要上传的文件', 400, 400)
    try {
      const projectId = String(req.params.id)
      const stat = fs.statSync(req.file.path)
      ok(res, attachmentItem(projectId, req.file.filename, stat), '附件上传成功')
    } catch (e) {
      next(e)
    }
  })
})

router.get('/:id/attachments/:filename/download', async (req, res, next) => {
  try {
    const projectId = String(req.params.id)
    const storedName = path.basename(req.params.filename)
    const filePath = path.join(projectAttachmentDir(projectId), storedName)
    if (path.dirname(filePath) !== path.resolve(UPLOAD_ROOT, projectId) || !fs.existsSync(filePath)) {
      return fail(res, '附件不存在', 404, 404)
    }
    res.download(filePath, displayAttachmentName(storedName))
  } catch (err) {
    next(err)
  }
})

router.delete('/:id/attachments/:filename', ATTACHMENT_ROLES, async (req, res, next) => {
  try {
    const projectId = String(req.params.id)
    const storedName = path.basename(req.params.filename)
    const filePath = path.join(projectAttachmentDir(projectId), storedName)
    if (path.dirname(filePath) !== path.resolve(UPLOAD_ROOT, projectId) || !fs.existsSync(filePath)) {
      return fail(res, '附件不存在', 404, 404)
    }
    fs.unlinkSync(filePath)
    ok(res, { id: storedName }, '附件已删除')
  } catch (err) {
    next(err)
  }
})

// ---------- 项目导入与模板下载 ----------
const memoryUpload = multer({ storage: multer.memoryStorage() });

router.get('/template', (req, res) => {
  const headers = [
    ['序号', '项目代号', '项目名称', '项目号', '数量', '出货地点', '出货国家', 'PA', 'PM', '计划/实际', '物料下发', '结构件/零件入库', '外购件入库', '装配完成', '调试完成', '包装完成', '计划出货', 'ETA', '项目状态', '进度状态', '风险等级', '亮点/问题']
  ];
  const sample = [
    [1, 'P25PT1110', 'P25PT1110 PVT FCT RF Cava MP Stream', 'PN12345', 2, '珠海', '中国', '张三', '李四', '计划', '2026-12-01', '2026-12-05', '2026-12-10', '2026-12-15', '2026-12-20', '2026-12-22', '2026-12-25', '2026-12-30', '方案中', '正常', '低风险', '项目启动']
  ];
  const wb = XLSX.utils.book_new();
  const ws1 = XLSX.utils.aoa_to_sheet([...headers, ...sample]);
  const ws2 = XLSX.utils.aoa_to_sheet([...headers]);
  XLSX.utils.book_append_sheet(wb, ws1, '在制项目');
  XLSX.utils.book_append_sheet(wb, ws2, '结束项目');
  const buf = XLSX.write(wb, { type: 'buffer', bookType: 'xlsx' });
  res.setHeader('Content-Disposition', 'attachment; filename=project_template.xlsx');
  res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
  res.send(buf);
});

router.post('/import', requireRoles('ADMIN', 'PROJECT_MANAGER'), memoryUpload.single('file'), async (req, res, next) => {
  if (!req.file) return fail(res, '请上传 Excel 文件', 400);
  const t = await sequelize.transaction();
  try {
    const workbook = XLSX.read(req.file.buffer, { type: 'buffer' });
    const sheetsToImport = [
      { name: '在制项目', defaultStatus: '方案中' },
      { name: '结束项目', forceStatus: '已出货' }
    ];

    const projectsToInsert = [];
    const users = await SysUser.findAll({ transaction: t });
    const userMap = {};
    users.forEach(u => { userMap[u.real_name] = u.id; });

    for (const sheetInfo of sheetsToImport) {
      const worksheet = workbook.Sheets[sheetInfo.name];
      if (!worksheet) continue;
      
      const data = XLSX.utils.sheet_to_json(worksheet, { header: 1 });
      let currentProjectCode = '';
      let currentPaName = '';
      let currentPmName = '';
      let currentShippingLocation = '';
      let currentShippingCountry = '';

      for (let i = 0; i < data.length; i++) {
        const row = data[i];
        if (!row || row.length === 0) continue;
        if (row[0] === '序号' || row[1] === '项目代号' || row[9] === '计划/实际') continue;

        if (row[1]) currentProjectCode = String(row[1]).trim();
        if (row[7]) currentPaName = String(row[7]).trim();
        if (row[8]) currentPmName = String(row[8]).trim();
        if (row[5]) currentShippingLocation = String(row[5]).trim();
        if (row[6]) currentShippingCountry = String(row[6]).trim();

        const planActual = String(row[9] || '').trim();
        if (planActual === '计划') {
          const paName = String(row[7] || currentPaName || '').trim();
          const pmName = String(row[8] || currentPmName || '').trim();
          const projectName = String(row[2] || '').trim();
          
          let rawCode = String(row[1] || currentProjectCode || '').trim();
          if (!rawCode) {
            rawCode = projectName.split(' ')[0];
          }
          let extractedCode = rawCode.split(/[\s\n\-,]/)[0];
          if (!extractedCode || extractedCode.length < 2) {
            extractedCode = rawCode.split(/[\s\n]/)[0];
          }

          let rawStatus = String(row[18] || sheetInfo.defaultStatus).trim();
          // 处理用户要求的“已出货，待入区”去逗号逻辑
          if (rawStatus.includes('已出货') && (rawStatus.includes('待入区') || rawStatus.includes('待入'))) {
            rawStatus = '已出货待入区';
          }

          projectsToInsert.push({
            project_code: extractedCode || 'UNKNOWN',
            project_name: projectName,
            project_no: String(row[3] || ''),
            quantity: parseInt(row[4]) || 1,
            shipping_location: String(row[5] || currentShippingLocation || ''),
            shipping_country: String(row[6] || currentShippingCountry || ''),
            pa_name: paName,
            pm_name: pmName,
            pa_id: userMap[paName] || null,
            project_manager_id: userMap[pmName] || null,
            project_status: sheetInfo.forceStatus || rawStatus,
            progress_status: String(row[19] || ''),
            risk_level: String(row[20] || '低风险'),
            highlight_issues: String(row[21] || ''),
            eta: row[17] ? (typeof row[17] === 'number' ? XLSX.SSF.format('YYYY-MM-DD', row[17]) : String(row[17])) : '待定',
            start_date: row[10] ? (typeof row[10] === 'number' ? XLSX.SSF.format('YYYY-MM-DD', row[10]) : String(row[10])) : formatDate(new Date()),
            planned_delivery_date: row[16] ? (typeof row[16] === 'number' ? XLSX.SSF.format('YYYY-MM-DD', row[16]) : String(row[16])) : addDays(formatDate(new Date()), 30),
            created_by: req.user.id
          });
        }
      }
    }

    if (projectsToInsert.length > 0) {
      // 用户要求“逻辑也是一样的”，脚本里是 truncate。
      await Project.destroy({ where: {}, truncate: { cascade: true }, transaction: t });
      await Project.bulkCreate(projectsToInsert, { transaction: t });
      await t.commit();
      ok(res, { count: projectsToInsert.length }, `成功导入 ${projectsToInsert.length} 个项目`);
    } else {
      await t.rollback();
      fail(res, '未在 Excel 中找到有效的项目数据', 400);
    }
  } catch (err) {
    if (!t.finished) await t.rollback();
    next(err);
  }
});

module.exports = router
