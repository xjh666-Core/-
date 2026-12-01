const express = require('express')
const {
  Project,
  ProductionNotice,
  ProductionExecution,
  OqcInspection,
  Shipment,
  CustomsDeclaration,
  SysUser,
} = require('../models')
const { ok } = require('../utils/response')
const { serialize } = require('../utils/serialize')

const router = express.Router()

const num = (value) => Number(value || 0)
const round3 = (value) => Math.round(num(value) * 1000) / 1000
const round1 = (value) => Math.round(num(value) * 10) / 10

const NOTICE_WEIGHT = { IN_PROGRESS: 0, RELEASED: 1, DRAFT: 2, COMPLETED: 3, CANCELLED: 4 }
const EXEC_WEIGHT = { ASSEMBLING: 0, DEBUGGING: 1, OQC: 2, READY: 3, WAITING: 4, SHIPPED: 5, CANCELLED: 6 }
const OQC_WEIGHT = { PENDING: 0, FAILED: 1, CONCESSION: 2, PASSED: 3 }
const SHIPMENT_WEIGHT = { DRAFT: 0, SHIPPED: 1, CANCELLED: 2 }

const EXEC_PROGRESS = {
  WAITING: 0,
  ASSEMBLING: 35,
  DEBUGGING: 60,
  OQC: 80,
  READY: 92,
  SHIPPED: 100,
  CANCELLED: 0,
}

const projectBrief = (row) => ({
  projectId: row?.project?.id ?? row?.projectId ?? null,
  projectCode: row?.project?.projectCode ?? row?.projectCode ?? '',
  projectName: row?.project?.projectName ?? row?.projectName ?? '',
})

const overdueDays = (value) => {
  if (!value) return 0
  const now = new Date()
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate())
  const target = new Date(`${String(value).slice(0, 10)}T00:00:00`)
  const diff = Math.floor((today - target) / 86400000)
  return diff > 0 ? diff : 0
}

router.get('/overview', async (req, res, next) => {
  try {
    const projects = await Project.findAll({
      attributes: ['id', 'project_code', 'project_name', 'project_status', 'project_type'],
      order: [['id', 'ASC']],
    })

    const [notices, executions, oqcInspections, shipments] = await Promise.all([
      ProductionNotice.findAll({
        include: [
          { model: Project, as: 'project', attributes: ['id', 'project_code', 'project_name'] },
          { model: SysUser, as: 'planOwner', attributes: ['id', 'real_name'] },
          { model: SysUser, as: 'issuer', attributes: ['id', 'real_name'] },
        ],
        order: [['id', 'ASC']],
      }),
      ProductionExecution.findAll({
        include: [
          { model: Project, as: 'project', attributes: ['id', 'project_code', 'project_name'] },
          {
            model: ProductionNotice,
            as: 'notice',
            attributes: ['id', 'notice_no', 'notice_status', 'planned_delivery_date'],
          },
          { model: SysUser, as: 'assemblyOwner', attributes: ['id', 'real_name'] },
          { model: SysUser, as: 'debugOwner', attributes: ['id', 'real_name'] },
        ],
        order: [['id', 'ASC']],
      }),
      OqcInspection.findAll({
        include: [
          { model: Project, as: 'project', attributes: ['id', 'project_code', 'project_name'] },
          {
            model: ProductionNotice,
            as: 'notice',
            attributes: ['id', 'notice_no', 'notice_status', 'planned_delivery_date'],
          },
          {
            model: ProductionExecution,
            as: 'execution',
            attributes: ['id', 'execution_code', 'production_status', 'assembly_qty'],
          },
          { model: SysUser, as: 'inspector', attributes: ['id', 'real_name'] },
          {
            model: Shipment,
            as: 'shipment',
            attributes: ['id', 'shipment_code', 'shipment_status', 'etd', 'ship_date'],
            include: [
              {
                model: CustomsDeclaration,
                as: 'declaration',
                attributes: ['id', 'declaration_code', 'customs_status', 'declaration_date', 'release_date'],
              },
            ],
          },
        ],
        order: [['id', 'ASC']],
      }),
      Shipment.findAll({
        include: [
          { model: Project, as: 'project', attributes: ['id', 'project_code', 'project_name'] },
          {
            model: ProductionNotice,
            as: 'notice',
            attributes: ['id', 'notice_no', 'notice_status', 'planned_delivery_date'],
          },
          {
            model: OqcInspection,
            as: 'oqc',
            attributes: ['id', 'oqc_code', 'oqc_status', 'inspection_qty', 'pass_qty', 'ng_qty'],
          },
          { model: SysUser, as: 'confirmer', attributes: ['id', 'real_name'] },
          {
            model: CustomsDeclaration,
            as: 'declaration',
            attributes: ['id', 'declaration_code', 'customs_status', 'declaration_date', 'release_date'],
          },
        ],
        order: [['id', 'ASC']],
      }),
    ])

    const shipmentRows = serialize(shipments).map((row) => ({
      ...row,
      ...projectBrief(row),
      noticeNo: row.notice?.noticeNo || '',
      noticeStatus: row.notice?.noticeStatus || '',
      plannedDeliveryDate: row.notice?.plannedDeliveryDate || null,
      oqcCode: row.oqc?.oqcCode || '',
      customsCode: row.declaration?.declarationCode || '',
      customsStatus: row.declaration?.customsStatus || '',
      onTime: Boolean(row.shipDate && row.etd && String(row.shipDate).slice(0, 10) <= String(row.etd).slice(0, 10)),
    }))

    const oqcRows = serialize(oqcInspections).map((row) => ({
      ...row,
      ...projectBrief(row),
      noticeNo: row.notice?.noticeNo || '',
      plannedDeliveryDate: row.notice?.plannedDeliveryDate || null,
      executionCode: row.execution?.executionCode || '',
      executionStatus: row.execution?.productionStatus || '',
      shipmentCode: row.shipment?.shipmentCode || '',
      shipmentStatus: row.shipment?.shipmentStatus || '',
      customsCode: row.shipment?.declaration?.declarationCode || '',
      customsStatus: row.shipment?.declaration?.customsStatus || '',
      passRate: num(row.inspectionQty) ? round1((num(row.passQty) / num(row.inspectionQty)) * 100) : 0,
    }))

    const executionRows = serialize(executions).map((row) => {
      const relatedOqc = oqcRows.filter((oqc) => oqc.executionId === row.id).sort((a, b) => b.id - a.id)
      const latestOqc = relatedOqc[0] || null
      return {
        ...row,
        ...projectBrief(row),
        noticeNo: row.notice?.noticeNo || '',
        noticeStatus: row.notice?.noticeStatus || '',
        plannedDeliveryDate: row.notice?.plannedDeliveryDate || null,
        oqcCount: relatedOqc.length,
        latestOqcCode: latestOqc?.oqcCode || '',
        latestOqcStatus: latestOqc?.oqcStatus || '',
        shipmentCode: latestOqc?.shipmentCode || '',
        shipmentStatus: latestOqc?.shipmentStatus || '',
        progress: EXEC_PROGRESS[row.productionStatus] ?? 0,
      }
    })

    const noticeRows = serialize(notices).map((row) => {
      const relatedExecutions = executionRows.filter((execution) => execution.noticeId === row.id)
      const relatedOqc = oqcRows.filter((oqc) => oqc.noticeId === row.id)
      const relatedShipments = shipmentRows.filter((shipment) => shipment.noticeId === row.id)
      return {
        ...row,
        ...projectBrief(row),
        planOwnerName: row.planOwner?.realName || '',
        issuerName: row.issuer?.realName || '',
        executionCount: relatedExecutions.length,
        oqcCount: relatedOqc.length,
        shipmentCount: relatedShipments.length,
        overdueDays: ['COMPLETED', 'CANCELLED'].includes(row.noticeStatus) ? 0 : overdueDays(row.plannedDeliveryDate),
      }
    })

    const noticeInProgress = noticeRows.filter((row) => row.noticeStatus === 'IN_PROGRESS')
    const noticeCompleted = noticeRows.filter((row) => row.noticeStatus === 'COMPLETED')
    const noticeOverdue = noticeRows.filter((row) => row.overdueDays > 0)
    const execWaiting = executionRows.filter((row) => row.productionStatus === 'WAITING')
    const execAssembling = executionRows.filter((row) => row.productionStatus === 'ASSEMBLING')
    const execDebugging = executionRows.filter((row) => row.productionStatus === 'DEBUGGING')
    const execOqc = executionRows.filter((row) => row.productionStatus === 'OQC')
    const execReady = executionRows.filter((row) => row.productionStatus === 'READY')
    const execShipped = executionRows.filter((row) => row.productionStatus === 'SHIPPED')
    const execOpen = executionRows.filter((row) =>
      ['WAITING', 'ASSEMBLING', 'DEBUGGING', 'OQC', 'READY'].includes(row.productionStatus),
    )
    const oqcPending = oqcRows.filter((row) => row.oqcStatus === 'PENDING')
    const oqcPassed = oqcRows.filter((row) => row.oqcStatus === 'PASSED')
    const oqcFailed = oqcRows.filter((row) => row.oqcStatus === 'FAILED')
    const oqcConcession = oqcRows.filter((row) => row.oqcStatus === 'CONCESSION')
    const shipmentDraft = shipmentRows.filter((row) => row.shipmentStatus === 'DRAFT')
    const shipmentShipped = shipmentRows.filter((row) => row.shipmentStatus === 'SHIPPED')
    const shipmentCancelled = shipmentRows.filter((row) => row.shipmentStatus === 'CANCELLED')
    const customsReleased = shipmentRows.filter((row) => ['RELEASED', 'EXEMPT'].includes(row.customsStatus))
    const customsDraft = shipmentRows.filter((row) => row.customsStatus === 'DRAFT')

    const summary = {
      projectCount: projects.length,
      noticeTotal: noticeRows.length,
      noticeInProgress: noticeInProgress.length,
      noticeCompleted: noticeCompleted.length,
      noticeOverdue: noticeOverdue.length,
      execTotal: executionRows.length,
      execOpen: execOpen.length,
      execWaiting: execWaiting.length,
      execAssembling: execAssembling.length,
      execDebugging: execDebugging.length,
      execOqc: execOqc.length,
      execReady: execReady.length,
      execShipped: execShipped.length,
      assemblyQty: round3(executionRows.reduce((sum, row) => sum + num(row.assemblyQty), 0)),
      issueCount: executionRows.reduce((sum, row) => sum + num(row.issueCount), 0),
      oqcTotal: oqcRows.length,
      oqcPending: oqcPending.length,
      oqcPassed: oqcPassed.length,
      oqcFailed: oqcFailed.length,
      oqcConcession: oqcConcession.length,
      oqcPendingQty: round3(oqcPending.reduce((sum, row) => sum + num(row.inspectionQty), 0)),
      oqcInspectionQty: round3(oqcRows.reduce((sum, row) => sum + num(row.inspectionQty), 0)),
      oqcPassQty: round3(oqcRows.reduce((sum, row) => sum + num(row.passQty), 0)),
      oqcNgQty: round3(oqcRows.reduce((sum, row) => sum + num(row.ngQty), 0)),
      shipmentTotal: shipmentRows.length,
      shipmentDraft: shipmentDraft.length,
      shipmentShipped: shipmentShipped.length,
      shipmentCancelled: shipmentCancelled.length,
      shipmentDraftQty: round3(shipmentDraft.reduce((sum, row) => sum + num(row.packingQty), 0)),
      shipmentShippedQty: round3(shipmentShipped.reduce((sum, row) => sum + num(row.packingQty), 0)),
      shipmentPackages: shipmentRows.reduce((sum, row) => sum + num(row.packageCount), 0),
      shipmentOnTime: shipmentShipped.filter((row) => row.onTime).length,
      customsTotal: shipmentRows.filter((row) => row.customsStatus).length,
      customsReleased: customsReleased.length,
      customsDraft: customsDraft.length,
    }

    noticeRows.sort(
      (a, b) =>
        (NOTICE_WEIGHT[a.noticeStatus] ?? 9) - (NOTICE_WEIGHT[b.noticeStatus] ?? 9) ||
        String(a.plannedDeliveryDate || '').localeCompare(String(b.plannedDeliveryDate || '')) ||
        b.id - a.id,
    )
    executionRows.sort(
      (a, b) => (EXEC_WEIGHT[a.productionStatus] ?? 9) - (EXEC_WEIGHT[b.productionStatus] ?? 9) || b.id - a.id,
    )
    oqcRows.sort((a, b) => (OQC_WEIGHT[a.oqcStatus] ?? 9) - (OQC_WEIGHT[b.oqcStatus] ?? 9) || b.id - a.id)
    shipmentRows.sort(
      (a, b) => (SHIPMENT_WEIGHT[a.shipmentStatus] ?? 9) - (SHIPMENT_WEIGHT[b.shipmentStatus] ?? 9) || b.id - a.id,
    )

    ok(res, {
      generatedAt: new Date().toISOString(),
      projects: serialize(projects),
      summary,
      notices: noticeRows,
      executions: executionRows,
      oqcInspections: oqcRows,
      shipments: shipmentRows,
    })
  } catch (err) {
    next(err)
  }
})

module.exports = router
