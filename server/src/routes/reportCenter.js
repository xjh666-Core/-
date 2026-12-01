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
  PurchaseOrder,
  ProjectInvoice,
  PaymentReceipt,
  IncomingInspection,
  OqcInspection,
  AcceptanceBatch,
  Shipment,
  CustomsDeclaration,
  CustomerAcceptance,
} = require('../models')
const { serialize } = require('../utils/serialize')
const { ok } = require('../utils/response')

const router = express.Router()

const STAGE_TPL = [
  { code: 'NEED', weight: 0.05 },
  { code: 'CONCEPT', weight: 0.1 },
  { code: 'COST', weight: 0.05 },
  { code: 'INITIATION', weight: 0.1 },
  { code: 'KICKOFF', weight: 0.1 },
  { code: 'PURCHASE', weight: 0.2 },
  { code: 'BUILD', weight: 0.16 },
  { code: 'SHIP', weight: 0.08 },
  { code: 'ARRIVAL', weight: 0.07 },
  { code: 'ACCEPTANCE', weight: 0.04 },
  { code: 'INVOICE', weight: 0.03 },
  { code: 'CLOSURE', weight: 0.02 },
]
const STAGE_WEIGHT = Object.fromEntries(STAGE_TPL.map((item) => [item.code, item.weight]))
const STATUS_GROUPS = {
  IN_PROGRESS: ['DRAFT', 'IN_PROGRESS', 'NOT_STARTED'],
  COMPLETED: ['COMPLETED'],
  DELAYED: ['DELAYED'],
  CLOSED: ['CLOSED'],
}
const ISSUE_CLOSED = ['CLOSED', 'VERIFIED', 'CANCELLED']
const QUALITY_FAIL = ['FAILED']
const QUALITY_PASS = ['PASSED']
const QUALITY_PENDING = ['PENDING']

const round1 = (value) => Math.round(Number(value || 0) * 10) / 10
const pct = (part, total) => (Number(total) ? round1((Number(part || 0) / Number(total)) * 100) : 0)
const num = (value) => Number(value || 0)
const dateText = (value) => String(value || '').slice(0, 10)
const todayStart = () => {
  const date = new Date()
  date.setHours(0, 0, 0, 0)
  return date
}

function statusGroup(status) {
  if (STATUS_GROUPS.IN_PROGRESS.includes(status)) return 'IN_PROGRESS'
  return STATUS_GROUPS[status] ? status : 'IN_PROGRESS'
}

function progressOf(stages = []) {
  if (!stages.length) return 0
  const known = stages.filter((stage) => STAGE_WEIGHT[stage.stage_code] != null)
  if (!known.length) {
    return Math.round(stages.reduce((sum, stage) => sum + num(stage.progress), 0) / stages.length)
  }
  const weight = known.reduce((sum, stage) => sum + STAGE_WEIGHT[stage.stage_code], 0)
  const weighted = known.reduce((sum, stage) => sum + num(stage.progress) * STAGE_WEIGHT[stage.stage_code], 0)
  return Math.round(weighted / weight)
}

function currentStageOf(stages = []) {
  const sorted = [...stages].sort((a, b) => num(a.sequence_no) - num(b.sequence_no))
  const running = sorted.find((stage) => num(stage.progress) < 100)
  return running ? running.stage_name : '已交付'
}

function deliveryStageOf(shipmentStatus, customsStatus, acceptanceStatus) {
  if (['ACCEPTED', 'CONDITIONAL'].includes(acceptanceStatus)) return 'CLOSED'
  if (acceptanceStatus === 'REJECTED') return 'AFTER_SALES'
  if (shipmentStatus === 'DRAFT') return 'PREPARING'
  if (shipmentStatus === 'CANCELLED') return 'CANCELLED'
  if (shipmentStatus === 'SHIPPED' && !['RELEASED', 'EXEMPT'].includes(customsStatus)) return 'CUSTOMS'
  if (shipmentStatus === 'SHIPPED') return 'SIGNING'
  return 'PREPARING'
}

function monthSequence(count = 4) {
  const base = new Date()
  const months = []
  for (let i = count - 1; i >= 0; i -= 1) {
    const date = new Date(base.getFullYear(), base.getMonth() - i, 1)
    months.push(`${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}`)
  }
  return months
}

function qualityStatusOf(incoming, oqc, batch) {
  if (num(incoming.failed) + num(oqc.failed) + num(batch.failed) > 0) return 'FAIL'
  if (num(incoming.pending) + num(oqc.pending) + num(batch.pending) > 0) return 'PENDING'
  if (num(incoming.passed) + num(oqc.passed) + num(batch.passed) > 0) return 'PASS'
  return 'NONE'
}

function ensureMap(map, key) {
  if (!map.has(key)) {
    map.set(key, {
      issuedAmount: 0,
      draftAmount: 0,
      invoiceCount: 0,
      receivedAmount: 0,
      receiptCount: 0,
      purchaseAmount: 0,
      taskTotal: 0,
      taskCompleted: 0,
      taskInProgress: 0,
      taskNotStarted: 0,
      taskOverdue: 0,
      openIssue: 0,
      highIssue: 0,
      incomingTotal: 0,
      incomingPassed: 0,
      incomingPending: 0,
      incomingFailed: 0,
      incomingConcession: 0,
      incomingQty: 0,
      incomingNgQty: 0,
      oqcTotal: 0,
      oqcPassed: 0,
      oqcPending: 0,
      oqcFailed: 0,
      oqcConcession: 0,
      oqcQty: 0,
      oqcNgQty: 0,
      batchTotal: 0,
      batchPassed: 0,
      batchPending: 0,
      batchFailed: 0,
      batchIssue: 0,
      shipmentCount: 0,
    })
  }
  return map.get(key)
}

router.get('/overview', async (req, res, next) => {
  try {
    const today = todayStart()
    const [projects, tasks, issues, costs, invoices, receipts, purchaseOrders, incomingRows, oqcRows, batchRows, shipments, acceptances] =
      await Promise.all([
        Project.findAll({
          include: [
            { model: Customer, as: 'customer', attributes: ['id', 'customer_name'] },
            { model: SysUser, as: 'manager', attributes: ['id', 'real_name'] },
            {
              model: ProjectStage,
              as: 'stages',
              attributes: ['id', 'stage_code', 'stage_name', 'sequence_no', 'progress', 'stage_status'],
            },
          ],
        }),
        ProjectTask.findAll({
          where: { is_deleted: 0 },
          attributes: ['id', 'project_id', 'task_status', 'planned_end_at', 'responsible_user_id'],
          include: [{ model: SysUser, as: 'responsible', attributes: ['id', 'real_name'] }],
        }),
        ProjectIssue.findAll({
          where: { issue_status: { [Op.notIn]: ISSUE_CLOSED } },
          attributes: ['id', 'project_id', 'severity', 'issue_status'],
        }),
        ProjectCostAnalysis.findAll({
          where: { cost_status: { [Op.in]: ['APPROVED', 'SUBMITTED'] } },
          attributes: ['id', 'project_id', 'version', 'cost_status', 'total_amount', 'approved_at', 'submitted_at'],
        }),
        ProjectInvoice.findAll({
          attributes: ['id', 'project_id', 'invoice_status', 'amount', 'invoice_date'],
        }),
        PaymentReceipt.findAll({
          where: { receipt_status: 'CONFIRMED' },
          attributes: ['id', 'project_id', 'amount', 'received_date'],
        }),
        PurchaseOrder.findAll({
          where: { po_status: { [Op.ne]: 'CANCELLED' } },
          attributes: ['id', 'project_id', 'total_amount', 'po_status'],
        }),
        IncomingInspection.findAll({
          attributes: ['id', 'project_id', 'inspection_status', 'total_qty', 'pass_qty', 'ng_qty'],
        }),
        OqcInspection.findAll({
          attributes: ['id', 'project_id', 'oqc_status', 'inspection_qty', 'pass_qty', 'ng_qty'],
        }),
        AcceptanceBatch.findAll({
          attributes: ['id', 'project_id', 'batch_status', 'issue_count'],
        }),
        Shipment.findAll({
          attributes: [
            'id',
            'project_id',
            'shipment_code',
            'shipment_status',
            'etd',
            'ship_date',
            'package_count',
            'gross_weight',
            'carrier',
            'destination',
          ],
          include: [
            { model: Project, as: 'project', attributes: ['id', 'project_code', 'project_name'] },
            { model: CustomsDeclaration, as: 'declaration', attributes: ['id', 'customs_status'] },
          ],
        }),
        CustomerAcceptance.findAll({
          attributes: ['id', 'project_id', 'shipment_id', 'acceptance_status', 'sign_date', 'issue_count'],
        }),
      ])

    const metrics = new Map()
    const costMap = new Map()
    costs.forEach((row) => {
      const item = serialize(row)
      const current = costMap.get(item.projectId)
      if (!current || num(item.version) > num(current.version)) costMap.set(item.projectId, item)
    })
    invoices.forEach((row) => {
      const item = serialize(row)
      const bucket = ensureMap(metrics, item.projectId)
      if (item.invoiceStatus === 'ISSUED') {
        bucket.issuedAmount += num(item.amount)
        bucket.invoiceCount += 1
      }
      if (item.invoiceStatus === 'DRAFT') bucket.draftAmount += num(item.amount)
    })
    receipts.forEach((row) => {
      const item = serialize(row)
      const bucket = ensureMap(metrics, item.projectId)
      bucket.receivedAmount += num(item.amount)
      bucket.receiptCount += 1
    })
    purchaseOrders.forEach((row) => {
      const item = serialize(row)
      ensureMap(metrics, item.projectId).purchaseAmount += num(item.totalAmount)
    })
    tasks.forEach((row) => {
      const item = serialize(row)
      const bucket = ensureMap(metrics, item.projectId)
      bucket.taskTotal += 1
      if (item.taskStatus === 'COMPLETED') bucket.taskCompleted += 1
      if (item.taskStatus === 'IN_PROGRESS' || item.taskStatus === 'OVERDUE') bucket.taskInProgress += 1
      if (item.taskStatus === 'NOT_STARTED') bucket.taskNotStarted += 1
      if (item.taskStatus !== 'COMPLETED' && item.plannedEndAt && new Date(item.plannedEndAt) < today) {
        bucket.taskOverdue += 1
      }
    })
    issues.forEach((row) => {
      const item = serialize(row)
      const bucket = ensureMap(metrics, item.projectId)
      bucket.openIssue += 1
      if (item.severity === 'HIGH') bucket.highIssue += 1
    })
    incomingRows.forEach((row) => {
      const item = serialize(row)
      const bucket = ensureMap(metrics, item.projectId)
      bucket.incomingTotal += 1
      bucket.incomingQty += num(item.totalQty)
      bucket.incomingNgQty += num(item.ngQty)
      if (QUALITY_PASS.includes(item.inspectionStatus)) bucket.incomingPassed += 1
      if (QUALITY_PENDING.includes(item.inspectionStatus)) bucket.incomingPending += 1
      if (QUALITY_FAIL.includes(item.inspectionStatus)) bucket.incomingFailed += 1
      if (item.inspectionStatus === 'CONCESSION') bucket.incomingConcession += 1
    })
    oqcRows.forEach((row) => {
      const item = serialize(row)
      const bucket = ensureMap(metrics, item.projectId)
      bucket.oqcTotal += 1
      bucket.oqcQty += num(item.inspectionQty)
      bucket.oqcNgQty += num(item.ngQty)
      if (QUALITY_PASS.includes(item.oqcStatus)) bucket.oqcPassed += 1
      if (QUALITY_PENDING.includes(item.oqcStatus)) bucket.oqcPending += 1
      if (QUALITY_FAIL.includes(item.oqcStatus)) bucket.oqcFailed += 1
      if (item.oqcStatus === 'CONCESSION') bucket.oqcConcession += 1
    })
    batchRows.forEach((row) => {
      const item = serialize(row)
      const bucket = ensureMap(metrics, item.projectId)
      bucket.batchTotal += 1
      bucket.batchIssue += num(item.issueCount)
      if (QUALITY_PASS.includes(item.batchStatus)) bucket.batchPassed += 1
      if (QUALITY_PENDING.includes(item.batchStatus)) bucket.batchPending += 1
      if (QUALITY_FAIL.includes(item.batchStatus)) bucket.batchFailed += 1
    })

    const acceptanceByShipment = new Map()
    acceptances.forEach((row) => {
      const item = serialize(row)
      acceptanceByShipment.set(item.shipmentId, item)
    })

    const shipmentRows = shipments
      .map((row) => {
        const item = serialize(row)
        const acceptance = acceptanceByShipment.get(item.id)
        const stage = deliveryStageOf(
          item.shipmentStatus,
          item.declaration?.customsStatus,
          acceptance?.acceptanceStatus,
        )
        ensureMap(metrics, item.projectId).shipmentCount += 1
        return {
          id: item.id,
          projectId: item.project?.id,
          projectCode: item.project?.projectCode || '—',
          projectName: item.project?.projectName || '—',
          shipmentCode: item.shipmentCode,
          shipmentStatus: item.shipmentStatus,
          customsStatus: item.declaration?.customsStatus || '',
          acceptanceStatus: acceptance?.acceptanceStatus || '',
          signDate: acceptance?.signDate || null,
          issueCount: num(acceptance?.issueCount),
          deliveryStage: stage,
          etd: dateText(item.etd),
          shipDate: dateText(item.shipDate),
          packageCount: num(item.packageCount),
          grossWeight: num(item.grossWeight),
          carrier: item.carrier || '—',
          destination: item.destination || '—',
        }
      })
      .sort((a, b) => {
        const rank = { PREPARING: 0, CUSTOMS: 1, SIGNING: 2, AFTER_SALES: 3, CLOSED: 4, CANCELLED: 5 }
        return (rank[a.deliveryStage] ?? 9) - (rank[b.deliveryStage] ?? 9) || b.id - a.id
      })

    const projectRows = projects
      .map((row) => {
        const item = serialize(row)
        const bucket = ensureMap(metrics, item.id)
        const cost = costMap.get(item.id)
        const group = statusGroup(item.projectStatus)
        const quality = qualityStatusOf(
          { passed: bucket.incomingPassed, pending: bucket.incomingPending, failed: bucket.incomingFailed },
          { passed: bucket.oqcPassed, pending: bucket.oqcPending, failed: bucket.oqcFailed },
          { passed: bucket.batchPassed, pending: bucket.batchPending, failed: bucket.batchFailed },
        )
        const judgedQuality = bucket.incomingPassed + bucket.incomingFailed + bucket.oqcPassed + bucket.oqcFailed
        const qualityPassRate = pct(bucket.incomingPassed + bucket.oqcPassed, judgedQuality)
        const shipment = shipmentRows
          .filter((ship) => ship.projectId === item.id)
          .sort((a, b) => b.id - a.id)[0]
        const acceptance = acceptances
          .map((acceptanceRow) => serialize(acceptanceRow))
          .filter((acceptanceRow) => acceptanceRow.projectId === item.id)
          .sort((a, b) => b.id - a.id)[0]
        let health = 'HEALTHY'
        if (group === 'DELAYED' || bucket.taskOverdue > 0 || bucket.highIssue > 0) health = 'RISK'
        else if (bucket.openIssue > 0 || quality === 'PENDING') health = 'WATCH'

        return {
          id: item.id,
          projectCode: item.projectCode,
          projectName: item.projectName,
          customerName: item.customer?.customerName || '—',
          managerName: item.manager?.realName || '—',
          projectStatus: item.projectStatus,
          statusGroup: group,
          progress: progressOf(item.stages || []),
          currentStage: currentStageOf(item.stages || []),
          plannedDeliveryDate: dateText(item.plannedDeliveryDate),
          contractAmount: num(item.contractAmount),
          issuedAmount: bucket.issuedAmount,
          draftInvoiceAmount: bucket.draftAmount,
          receivedAmount: bucket.receivedAmount,
          receivableAmount: Math.max(0, bucket.issuedAmount - bucket.receivedAmount),
          collectionRate: pct(bucket.receivedAmount, bucket.issuedAmount),
          costAmount: num(cost?.totalAmount),
          costStatus: cost?.costStatus || 'NONE',
          purchaseAmount: bucket.purchaseAmount,
          taskTotal: bucket.taskTotal,
          taskCompleted: bucket.taskCompleted,
          taskInProgress: bucket.taskInProgress,
          taskNotStarted: bucket.taskNotStarted,
          taskOverdue: bucket.taskOverdue,
          taskCompletionRate: pct(bucket.taskCompleted, bucket.taskTotal),
          openIssue: bucket.openIssue,
          highIssue: bucket.highIssue,
          incomingTotal: bucket.incomingTotal,
          incomingPassed: bucket.incomingPassed,
          incomingPending: bucket.incomingPending,
          incomingQty: bucket.incomingQty,
          incomingNgQty: bucket.incomingNgQty,
          oqcTotal: bucket.oqcTotal,
          oqcPassed: bucket.oqcPassed,
          oqcPending: bucket.oqcPending,
          oqcQty: bucket.oqcQty,
          oqcNgQty: bucket.oqcNgQty,
          batchTotal: bucket.batchTotal,
          batchPassed: bucket.batchPassed,
          batchPending: bucket.batchPending,
          batchIssue: bucket.batchIssue,
          qualityStatus: quality,
          qualityPassRate,
          shipmentCount: bucket.shipmentCount,
          acceptanceStatus: acceptance?.acceptanceStatus || '',
          deliveryStage: shipment?.deliveryStage || 'NOT_STARTED',
          health,
        }
      })
      .sort((a, b) => {
        const rank = { IN_PROGRESS: 0, DELAYED: 1, COMPLETED: 2, CLOSED: 3 }
        return (rank[a.statusGroup] ?? 9) - (rank[b.statusGroup] ?? 9) || a.id - b.id
      })

    const statusMix = [
      { key: 'IN_PROGRESS', label: '在执行', count: 0, color: '#0f766e' },
      { key: 'DELAYED', label: '延期', count: 0, color: '#c2410c' },
      { key: 'COMPLETED', label: '已交付', count: 0, color: '#315c4b' },
      { key: 'CLOSED', label: '已结项', count: 0, color: '#24352e' },
    ]
    projectRows.forEach((row) => {
      const target = statusMix.find((item) => item.key === row.statusGroup)
      if (target) target.count += 1
    })

    const months = monthSequence(4)
    const trendMap = Object.fromEntries(months.map((month) => [month, { invoiceAmount: 0, receiptAmount: 0 }]))
    invoices.forEach((row) => {
      const item = serialize(row)
      if (item.invoiceStatus !== 'ISSUED' || !item.invoiceDate) return
      const month = String(item.invoiceDate).slice(0, 7)
      if (trendMap[month]) trendMap[month].invoiceAmount += num(item.amount)
    })
    receipts.forEach((row) => {
      const item = serialize(row)
      if (!item.receivedDate) return
      const month = String(item.receivedDate).slice(0, 7)
      if (trendMap[month]) trendMap[month].receiptAmount += num(item.amount)
    })
    const financeTrend = months.map((month) => ({
      month,
      invoiceAmount: trendMap[month].invoiceAmount,
      receiptAmount: trendMap[month].receiptAmount,
    }))

    const ownerMap = new Map()
    tasks.forEach((row) => {
      const item = serialize(row)
      const name = item.responsible?.realName || '未指派'
      if (!ownerMap.has(name)) {
        ownerMap.set(name, {
          name,
          total: 0,
          completed: 0,
          inProgress: 0,
          notStarted: 0,
          overdue: 0,
        })
      }
      const owner = ownerMap.get(name)
      owner.total += 1
      if (item.taskStatus === 'COMPLETED') owner.completed += 1
      if (item.taskStatus === 'IN_PROGRESS' || item.taskStatus === 'OVERDUE') owner.inProgress += 1
      if (item.taskStatus === 'NOT_STARTED') owner.notStarted += 1
      if (item.taskStatus !== 'COMPLETED' && item.plannedEndAt && new Date(item.plannedEndAt) < today) {
        owner.overdue += 1
      }
    })
    const owners = [...ownerMap.values()]
      .map((owner) => ({ ...owner, completionRate: pct(owner.completed, owner.total) }))
      .sort((a, b) => b.total - a.total)

    const contractAmount = projectRows.reduce((sum, row) => sum + row.contractAmount, 0)
    const issuedAmount = projectRows.reduce((sum, row) => sum + row.issuedAmount, 0)
    const draftInvoiceAmount = projectRows.reduce((sum, row) => sum + row.draftInvoiceAmount, 0)
    const receivedAmount = projectRows.reduce((sum, row) => sum + row.receivedAmount, 0)
    const costAmount = projectRows.reduce((sum, row) => sum + row.costAmount, 0)
    const purchaseAmount = projectRows.reduce((sum, row) => sum + row.purchaseAmount, 0)
    const taskTotal = projectRows.reduce((sum, row) => sum + row.taskTotal, 0)
    const taskCompleted = projectRows.reduce((sum, row) => sum + row.taskCompleted, 0)
    const incomingTotal = projectRows.reduce((sum, row) => sum + row.incomingTotal, 0)
    const incomingPassed = projectRows.reduce((sum, row) => sum + row.incomingPassed, 0)
    const incomingPending = projectRows.reduce((sum, row) => sum + row.incomingPending, 0)
    const oqcTotal = projectRows.reduce((sum, row) => sum + row.oqcTotal, 0)
    const oqcPassed = projectRows.reduce((sum, row) => sum + row.oqcPassed, 0)
    const oqcPending = projectRows.reduce((sum, row) => sum + row.oqcPending, 0)
    const batchTotal = projectRows.reduce((sum, row) => sum + row.batchTotal, 0)
    const batchPassed = projectRows.reduce((sum, row) => sum + row.batchPassed, 0)
    const batchPending = projectRows.reduce((sum, row) => sum + row.batchPending, 0)
    const judgedQuality =
      projectRows.reduce((sum, row) => sum + row.incomingPassed + row.oqcPassed, 0) +
      incomingRows.filter((row) => row.inspection_status === 'FAILED').length +
      oqcRows.filter((row) => row.oqc_status === 'FAILED').length
    const shipmentTotal = shipmentRows.length
    const shipmentShipped = shipmentRows.filter((row) => row.shipmentStatus === 'SHIPPED').length
    const acceptanceTotal = acceptances.length
    const acceptanceSigned = acceptances.filter((row) => ['ACCEPTED', 'CONDITIONAL'].includes(row.acceptance_status)).length
    const closedDelivery = shipmentRows.filter((row) => row.deliveryStage === 'CLOSED').length
    const overdueTasks = projectRows.reduce((sum, row) => sum + row.taskOverdue, 0)
    const openIssues = projectRows.reduce((sum, row) => sum + row.openIssue, 0)

    const summary = {
      projectTotal: projectRows.length,
      activeProjects: projectRows.filter((row) => row.statusGroup !== 'COMPLETED' && row.statusGroup !== 'CLOSED').length,
      delayedProjects: projectRows.filter((row) => row.statusGroup === 'DELAYED').length,
      completedProjects: projectRows.filter((row) => row.statusGroup === 'COMPLETED' || row.statusGroup === 'CLOSED').length,
      contractAmount,
      issuedAmount,
      draftInvoiceAmount,
      receivedAmount,
      receivableAmount: Math.max(0, issuedAmount - receivedAmount),
      invoiceRate: pct(issuedAmount, contractAmount),
      collectionRate: pct(receivedAmount, issuedAmount),
      costAmount,
      purchaseAmount,
      taskTotal,
      taskCompleted,
      taskInProgress: projectRows.reduce((sum, row) => sum + row.taskInProgress, 0),
      taskNotStarted: projectRows.reduce((sum, row) => sum + row.taskNotStarted, 0),
      taskOverdue: overdueTasks,
      taskCompletionRate: pct(taskCompleted, taskTotal),
      openIssue: openIssues,
      incomingTotal,
      incomingPassed,
      incomingPending,
      oqcTotal,
      oqcPassed,
      oqcPending,
      batchTotal,
      batchPassed,
      batchPending,
      judgedQuality,
      qualityPassRate: pct(incomingPassed + oqcPassed, judgedQuality),
      shipmentTotal,
      shipmentShipped,
      acceptanceTotal,
      acceptanceSigned,
      closedDelivery,
    }

    ok(res, {
      generatedAt: new Date().toISOString(),
      summary,
      statusMix,
      financeTrend,
      projects: projectRows,
      shipments: shipmentRows,
      owners,
      deliveryMilestones: [
        { key: 'SHIPPED', label: '已出货', value: shipmentShipped, total: shipmentTotal, note: `待出货 ${shipmentTotal - shipmentShipped}` },
        { key: 'CUSTOMS', label: '报关放行', value: shipmentRows.filter((row) => ['RELEASED', 'EXEMPT'].includes(row.customsStatus)).length, total: shipmentTotal, note: '放行或免报关' },
        { key: 'SIGNED', label: '客户签收', value: acceptanceSigned, total: acceptanceTotal, note: `待签收 ${acceptanceTotal - acceptanceSigned}` },
        { key: 'CLOSED', label: '交付闭环', value: closedDelivery, total: shipmentTotal, note: `未闭环 ${shipmentTotal - closedDelivery}` },
      ],
    })
  } catch (err) {
    next(err)
  }
})

module.exports = router
