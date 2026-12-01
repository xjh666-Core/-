const express = require('express')
const {
  Project,
  IncomingInspection,
  IncomingInspectionItem,
  PurchaseOrder,
  OqcInspection,
  ProductionExecution,
  ProductionNotice,
  Shipment,
  SysUser,
} = require('../models')
const { ok } = require('../utils/response')
const { serialize } = require('../utils/serialize')

const router = express.Router()

const num = (value) => Number(value || 0)
const round3 = (value) => Math.round(num(value) * 1000) / 1000
const round1 = (value) => Math.round(num(value) * 10) / 10

const IQC_WEIGHT = { PENDING: 0, FAILED: 1, CONCESSION: 2, PASSED: 3 }
const OQC_WEIGHT = { PENDING: 0, FAILED: 1, CONCESSION: 2, PASSED: 3 }
const QUALITY_WEIGHT = { FAIL: 0, PENDING: 1, PASS: 2, NONE: 3 }

const projectBrief = (row) => ({
  projectId: row?.project?.id ?? row?.projectId ?? null,
  projectCode: row?.project?.projectCode ?? row?.projectCode ?? '',
  projectName: row?.project?.projectName ?? row?.projectName ?? '',
})

const rate = (passQty, totalQty) => (num(totalQty) ? round1((num(passQty) / num(totalQty)) * 100) : 0)

router.get('/overview', async (req, res, next) => {
  try {
    const projects = await Project.findAll({
      attributes: ['id', 'project_code', 'project_name', 'project_status', 'project_type'],
      order: [['id', 'ASC']],
    })

    const [incomingInspections, oqcInspections] = await Promise.all([
      IncomingInspection.findAll({
        include: [
          { model: Project, as: 'project', attributes: ['id', 'project_code', 'project_name'] },
          {
            model: PurchaseOrder,
            as: 'purchaseOrder',
            attributes: ['id', 'po_code', 'supplier_name', 'po_status', 'expected_date'],
          },
          {
            model: IncomingInspectionItem,
            as: 'items',
            separate: true,
            order: [['sort_order', 'ASC']],
          },
          { model: SysUser, as: 'inspector', attributes: ['id', 'real_name'] },
        ],
        order: [['id', 'ASC']],
      }),
      OqcInspection.findAll({
        include: [
          { model: Project, as: 'project', attributes: ['id', 'project_code', 'project_name'] },
          {
            model: ProductionExecution,
            as: 'execution',
            attributes: ['id', 'execution_code', 'production_status', 'assembly_qty'],
          },
          {
            model: ProductionNotice,
            as: 'notice',
            attributes: ['id', 'notice_no', 'planned_delivery_date'],
          },
          {
            model: Shipment,
            as: 'shipment',
            attributes: ['id', 'shipment_code', 'shipment_status', 'etd', 'ship_date'],
          },
          { model: SysUser, as: 'inspector', attributes: ['id', 'real_name'] },
        ],
        order: [['id', 'ASC']],
      }),
    ])

    const iqcRows = serialize(incomingInspections).map((row) => ({
      ...row,
      ...projectBrief(row),
      status: row.inspectionStatus,
      poCode: row.purchaseOrder?.poCode || '',
      supplierName: row.purchaseOrder?.supplierName || '',
      supplierPoStatus: row.purchaseOrder?.poStatus || '',
      inspectorName: row.inspector?.realName || '',
      itemCount: (row.items || []).length,
      passRate: rate(row.passQty, row.totalQty),
    }))

    const oqcRows = serialize(oqcInspections).map((row) => ({
      ...row,
      ...projectBrief(row),
      status: row.oqcStatus,
      executionCode: row.execution?.executionCode || '',
      executionStatus: row.execution?.productionStatus || '',
      noticeNo: row.notice?.noticeNo || '',
      plannedDeliveryDate: row.notice?.plannedDeliveryDate || null,
      shipmentCode: row.shipment?.shipmentCode || '',
      shipmentStatus: row.shipment?.shipmentStatus || '',
      inspectorName: row.inspector?.realName || '',
      passRate: rate(row.passQty, row.inspectionQty),
    }))

    const projectQuality = serialize(projects)
      .map((project) => {
        const projectIqc = iqcRows.filter((row) => row.projectId === project.id)
        const projectOqc = oqcRows.filter((row) => row.projectId === project.id)
        const iqcPending = projectIqc.filter((row) => row.inspectionStatus === 'PENDING').length
        const iqcPassed = projectIqc.filter((row) => row.inspectionStatus === 'PASSED').length
        const iqcFailed = projectIqc.filter((row) => row.inspectionStatus === 'FAILED').length
        const iqcConcession = projectIqc.filter((row) => row.inspectionStatus === 'CONCESSION').length
        const oqcPending = projectOqc.filter((row) => row.oqcStatus === 'PENDING').length
        const oqcPassed = projectOqc.filter((row) => row.oqcStatus === 'PASSED').length
        const oqcFailed = projectOqc.filter((row) => row.oqcStatus === 'FAILED').length
        const oqcConcession = projectOqc.filter((row) => row.oqcStatus === 'CONCESSION').length
        const inspectionTotal = projectIqc.length + projectOqc.length
        const judgedTotal = iqcPassed + iqcFailed + iqcConcession + oqcPassed + oqcFailed + oqcConcession
        const passTotal = iqcPassed + iqcConcession + oqcPassed + oqcConcession
        const pendingTotal = iqcPending + oqcPending
        const ngQty = projectIqc.reduce((sum, row) => sum + num(row.ngQty), 0) + projectOqc.reduce((sum, row) => sum + num(row.ngQty), 0)

        return {
          projectId: project.id,
          projectCode: project.projectCode,
          projectName: project.projectName,
          iqcTotal: projectIqc.length,
          iqcPending,
          iqcPassed,
          iqcFailed,
          iqcConcession,
          iqcQty: round3(projectIqc.reduce((sum, row) => sum + num(row.totalQty), 0)),
          iqcPassQty: round3(projectIqc.reduce((sum, row) => sum + num(row.passQty), 0)),
          iqcNgQty: round3(projectIqc.reduce((sum, row) => sum + num(row.ngQty), 0)),
          oqcTotal: projectOqc.length,
          oqcPending,
          oqcPassed,
          oqcFailed,
          oqcConcession,
          oqcQty: round3(projectOqc.reduce((sum, row) => sum + num(row.inspectionQty), 0)),
          oqcPassQty: round3(projectOqc.reduce((sum, row) => sum + num(row.passQty), 0)),
          oqcNgQty: round3(projectOqc.reduce((sum, row) => sum + num(row.ngQty), 0)),
          inspectionTotal,
          pendingTotal,
          judgedTotal,
          ngQty: round3(ngQty),
          passRate: judgedTotal ? round1((passTotal / judgedTotal) * 100) : 0,
          qualityStatus:
            ngQty > 0 || iqcFailed + oqcFailed > 0
              ? 'FAIL'
              : pendingTotal > 0
                ? 'PENDING'
                : inspectionTotal > 0
                  ? 'PASS'
                  : 'NONE',
        }
      })
      .filter((row) => row.inspectionTotal > 0)

    const iqcPending = iqcRows.filter((row) => row.inspectionStatus === 'PENDING')
    const iqcPassed = iqcRows.filter((row) => row.inspectionStatus === 'PASSED')
    const iqcFailed = iqcRows.filter((row) => row.inspectionStatus === 'FAILED')
    const iqcConcession = iqcRows.filter((row) => row.inspectionStatus === 'CONCESSION')
    const oqcPending = oqcRows.filter((row) => row.oqcStatus === 'PENDING')
    const oqcPassed = oqcRows.filter((row) => row.oqcStatus === 'PASSED')
    const oqcFailed = oqcRows.filter((row) => row.oqcStatus === 'FAILED')
    const oqcConcession = oqcRows.filter((row) => row.oqcStatus === 'CONCESSION')
    const judgedTotal =
      iqcPassed.length + iqcFailed.length + iqcConcession.length + oqcPassed.length + oqcFailed.length + oqcConcession.length
    const judgedPass = iqcPassed.length + iqcConcession.length + oqcPassed.length + oqcConcession.length

    const summary = {
      projectTotal: projects.length,
      inspectionProjectCount: projectQuality.length,
      uncoveredProjectCount: projects.length - projectQuality.length,
      iqcTotal: iqcRows.length,
      iqcPending: iqcPending.length,
      iqcPassed: iqcPassed.length,
      iqcFailed: iqcFailed.length,
      iqcConcession: iqcConcession.length,
      iqcQty: round3(iqcRows.reduce((sum, row) => sum + num(row.totalQty), 0)),
      iqcPassQty: round3(iqcRows.reduce((sum, row) => sum + num(row.passQty), 0)),
      iqcNgQty: round3(iqcRows.reduce((sum, row) => sum + num(row.ngQty), 0)),
      oqcTotal: oqcRows.length,
      oqcPending: oqcPending.length,
      oqcPassed: oqcPassed.length,
      oqcFailed: oqcFailed.length,
      oqcConcession: oqcConcession.length,
      oqcQty: round3(oqcRows.reduce((sum, row) => sum + num(row.inspectionQty), 0)),
      oqcPassQty: round3(oqcRows.reduce((sum, row) => sum + num(row.passQty), 0)),
      oqcNgQty: round3(oqcRows.reduce((sum, row) => sum + num(row.ngQty), 0)),
      inspectionTotal: iqcRows.length + oqcRows.length,
      pendingTotal: iqcPending.length + oqcPending.length,
      judgedTotal,
      judgedPass,
      overallPassRate: judgedTotal ? round1((judgedPass / judgedTotal) * 100) : 0,
      ngTotal: round3(
        iqcRows.reduce((sum, row) => sum + num(row.ngQty), 0) + oqcRows.reduce((sum, row) => sum + num(row.ngQty), 0),
      ),
    }

    iqcRows.sort(
      (a, b) => (IQC_WEIGHT[a.inspectionStatus] ?? 9) - (IQC_WEIGHT[b.inspectionStatus] ?? 9) || b.id - a.id,
    )
    oqcRows.sort((a, b) => (OQC_WEIGHT[a.oqcStatus] ?? 9) - (OQC_WEIGHT[b.oqcStatus] ?? 9) || b.id - a.id)
    projectQuality.sort(
      (a, b) =>
        (QUALITY_WEIGHT[a.qualityStatus] ?? 9) - (QUALITY_WEIGHT[b.qualityStatus] ?? 9) ||
        b.pendingTotal - a.pendingTotal ||
        b.inspectionTotal - a.inspectionTotal,
    )

    ok(res, {
      generatedAt: new Date().toISOString(),
      projects: serialize(projects),
      summary,
      incomingInspections: iqcRows,
      oqcInspections: oqcRows,
      projectQuality,
    })
  } catch (err) {
    next(err)
  }
})

module.exports = router
