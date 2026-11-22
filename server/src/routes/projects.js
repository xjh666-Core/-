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
  IN_PROGRESS: ['DRAFT', 'IN_PROGRESS', 'NOT_STARTED'],
  COMPLETED: ['COMPLETED'],
  DELAYED: ['DELAYED'],
  CLOSED: ['CLOSED'],
}

const STAGE_TPL = [
  { code: 'NEED', name: '需求与可行性', weight: 0.05 },
  { code: 'CONCEPT', name: '方案与原理图设计', weight: 0.1 },
  { code: 'COST', name: '成本与报价', weight: 0.05 },
  { code: 'INITIATION', name: '立项与设计细化', weight: 0.1 },
  { code: 'KICKOFF', name: '启动与文件下发', weight: 0.1 },
  { code: 'PURCHASE', name: '采购与齐料', weight: 0.2 },
  { code: 'BUILD', name: '装配与调试', weight: 0.16 },
  { code: 'SHIP', name: '发货与报关', weight: 0.08 },
  { code: 'ARRIVAL', name: '到货与现场调试', weight: 0.07 },
  { code: 'ACCEPTANCE', name: '客户验收', weight: 0.04 },
  { code: 'INVOICE', name: '开票与回款', weight: 0.03 },
  { code: 'CLOSURE', name: '项目结项', weight: 0.02 },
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

/** DRAFT / IN_PROGRESS / NOT_STARTED 归入"进行中" */
function statusGroup(status) {
  if (STATUS_GROUPS.IN_PROGRESS.includes(status)) return 'IN_PROGRESS'
  return STATUS_GROUPS[status] ? status : 'IN_PROGRESS'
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
    const stages = obj.stages || []
    const progress = progressOf(stages)
    const inventory = await inventoryOf(detail.id)

    ok(res, {
      ...serialize(obj),
      progress,
      currentStage: currentStageOf(stages),
      statusGroup: statusGroup(obj.project_status),
      inventory,
    })
  } catch (err) {
    next(err)
  }
})

module.exports = router
