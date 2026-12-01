const express = require('express')
const {
  Project,
  ProductionNotice,
  Shipment,
  ArrivalRecord,
  AcceptanceBatch,
  CustomerAcceptance,
  ProjectInvoice,
  SysUser,
} = require('../models')
const { ok } = require('../utils/response')
const { serialize } = require('../utils/serialize')

const router = express.Router()

const num = (value) => Number(value || 0)
const round3 = (value) => Math.round(num(value) * 1000) / 1000
const round1 = (value) => Math.round(num(value) * 10) / 10

const ARRIVAL_WEIGHT = { EXCEPTION: 0, DEBUGGING: 1, ARRIVED: 2, PENDING: 3, COMPLETED: 4 }
const BATCH_WEIGHT = { PENDING: 0, FAILED: 1, PASSED: 2, CANCELLED: 3 }
const ACCEPTANCE_WEIGHT = { PENDING: 0, REJECTED: 1, CONDITIONAL: 2, ACCEPTED: 3 }

const projectBrief = (row) => ({
  projectId: row?.project?.id ?? row?.projectId ?? null,
  projectCode: row?.project?.projectCode ?? row?.projectCode ?? '',
  projectName: row?.project?.projectName ?? row?.projectName ?? '',
})

const daysBetween = (start, end) => {
  if (!start || !end) return null
  const startDate = new Date(`${String(start).slice(0, 10)}T00:00:00`)
  const endDate = new Date(`${String(end).slice(0, 10)}T00:00:00`)
  return Math.max(0, Math.round((endDate - startDate) / 86400000) + 1)
}

router.get('/overview', async (req, res, next) => {
  try {
    const projects = await Project.findAll({
      attributes: ['id', 'project_code', 'project_name', 'project_status', 'project_type'],
      order: [['id', 'ASC']],
    })

    const [arrivals, batches, customerAcceptances] = await Promise.all([
      ArrivalRecord.findAll({
        include: [
          { model: Project, as: 'project', attributes: ['id', 'project_code', 'project_name'] },
          { model: ProductionNotice, as: 'notice', attributes: ['id', 'notice_no', 'planned_delivery_date'] },
          {
            model: Shipment,
            as: 'shipment',
            attributes: ['id', 'shipment_code', 'shipment_status', 'packing_qty', 'etd', 'ship_date', 'destination'],
          },
          { model: SysUser, as: 'siteOwner', attributes: ['id', 'real_name'] },
          { model: SysUser, as: 'completer', attributes: ['id', 'real_name'] },
        ],
        order: [['id', 'ASC']],
      }),
      AcceptanceBatch.findAll({
        include: [
          { model: Project, as: 'project', attributes: ['id', 'project_code', 'project_name'] },
          { model: ProductionNotice, as: 'notice', attributes: ['id', 'notice_no', 'planned_delivery_date'] },
          {
            model: Shipment,
            as: 'shipment',
            attributes: ['id', 'shipment_code', 'shipment_status', 'packing_qty', 'etd', 'ship_date'],
          },
          { model: SysUser, as: 'creator', attributes: ['id', 'real_name'] },
          { model: SysUser, as: 'confirmer', attributes: ['id', 'real_name'] },
          {
            model: ProjectInvoice,
            as: 'invoices',
            separate: true,
            attributes: ['id', 'invoice_code', 'invoice_no', 'invoice_status', 'amount', 'invoice_date'],
          },
        ],
        order: [['id', 'ASC']],
      }),
      CustomerAcceptance.findAll({
        include: [
          { model: Project, as: 'project', attributes: ['id', 'project_code', 'project_name'] },
          { model: ProductionNotice, as: 'notice', attributes: ['id', 'notice_no', 'planned_delivery_date'] },
          {
            model: Shipment,
            as: 'shipment',
            attributes: ['id', 'shipment_code', 'shipment_status', 'packing_qty', 'etd', 'ship_date'],
          },
          { model: SysUser, as: 'signer', attributes: ['id', 'real_name'] },
        ],
        order: [['id', 'ASC']],
      }),
    ])

    const acceptanceRows = serialize(customerAcceptances).map((row) => ({
      ...row,
      ...projectBrief(row),
      shipmentCode: row.shipment?.shipmentCode || '',
      shipmentStatus: row.shipment?.shipmentStatus || '',
      noticeNo: row.notice?.noticeNo || '',
      plannedDeliveryDate: row.notice?.plannedDeliveryDate || null,
      packingQty: row.shipment?.packingQty || 0,
      etd: row.shipment?.etd || null,
      shipDate: row.shipment?.shipDate || null,
      signerRealName: row.signer?.realName || '',
    }))

    const arrivalRows = serialize(arrivals).map((row) => {
      const relatedAcceptance = acceptanceRows.find((item) => item.shipmentId === row.shipmentId)
      return {
        ...row,
        ...projectBrief(row),
        shipmentCode: row.shipment?.shipmentCode || '',
        shipmentStatus: row.shipment?.shipmentStatus || '',
        noticeNo: row.notice?.noticeNo || '',
        plannedDeliveryDate: row.notice?.plannedDeliveryDate || null,
        packingQty: row.shipment?.packingQty || 0,
        etd: row.shipment?.etd || null,
        shipDate: row.shipment?.shipDate || null,
        destination: row.shipment?.destination || '',
        siteOwnerName: row.siteOwner?.realName || '',
        completerName: row.completer?.realName || '',
        debugDays: daysBetween(row.debugStartDate, row.debugEndDate),
        acceptanceId: relatedAcceptance?.id || null,
        acceptanceCode: relatedAcceptance?.acceptanceCode || '',
        acceptanceStatus: relatedAcceptance?.acceptanceStatus || '',
      }
    })

    const batchRows = serialize(batches).map((row) => {
      const invoices = row.invoices || []
      const relatedAcceptance = acceptanceRows.find((item) => item.shipmentId === row.shipmentId)
      const relatedArrival = arrivalRows.find((item) => item.shipmentId === row.shipmentId)
      return {
        ...row,
        ...projectBrief(row),
        shipmentCode: row.shipment?.shipmentCode || '',
        shipmentStatus: row.shipment?.shipmentStatus || '',
        noticeNo: row.notice?.noticeNo || '',
        plannedDeliveryDate: row.notice?.plannedDeliveryDate || null,
        packingQty: row.shipment?.packingQty || 0,
        etd: row.shipment?.etd || null,
        shipDate: row.shipment?.shipDate || null,
        creatorName: row.creator?.realName || '',
        confirmerName: row.confirmer?.realName || '',
        invoiceCount: invoices.length,
        invoiceAmount: round3(invoices.reduce((sum, item) => sum + num(item.amount), 0)),
        invoiceIssuedCount: invoices.filter((item) => item.invoiceStatus === 'ISSUED').length,
        arrivalCode: relatedArrival?.arrivalCode || '',
        arrivalStatus: relatedArrival?.arrivalStatus || '',
        acceptanceId: relatedAcceptance?.id || null,
        acceptanceCode: relatedAcceptance?.acceptanceCode || '',
        acceptanceStatus: relatedAcceptance?.acceptanceStatus || '',
      }
    })

    arrivalRows.forEach((row) => {
      row.batchCount = batchRows.filter((item) => item.shipmentId === row.shipmentId).length
    })
    acceptanceRows.forEach((row) => {
      const relatedArrival = arrivalRows.find((item) => item.shipmentId === row.shipmentId)
      row.arrivalCode = relatedArrival?.arrivalCode || ''
      row.arrivalStatus = relatedArrival?.arrivalStatus || ''
      row.batchCount = batchRows.filter((item) => item.shipmentId === row.shipmentId).length
    })

    const arrivalCompleted = arrivalRows.filter((row) => row.arrivalStatus === 'COMPLETED').length
    const arrivalPending = arrivalRows.filter((row) => ['PENDING', 'ARRIVED'].includes(row.arrivalStatus)).length
    const arrivalDebugging = arrivalRows.filter((row) => row.arrivalStatus === 'DEBUGGING').length
    const arrivalException = arrivalRows.filter((row) => row.arrivalStatus === 'EXCEPTION').length
    const debugPassed = arrivalRows.filter((row) => row.debugResult === 'PASS').length
    const batchPending = batchRows.filter((row) => row.batchStatus === 'PENDING').length
    const batchPassed = batchRows.filter((row) => row.batchStatus === 'PASSED').length
    const batchFailed = batchRows.filter((row) => row.batchStatus === 'FAILED').length
    const batchCancelled = batchRows.filter((row) => row.batchStatus === 'CANCELLED').length
    const batchPre = batchRows.filter((row) => row.batchType === 'PRE').length
    const batchFinal = batchRows.filter((row) => row.batchType === 'FINAL').length
    const batchRework = batchRows.filter((row) => row.batchType === 'REWORK').length
    const batchJudged = batchPassed + batchFailed
    const acceptancePending = acceptanceRows.filter((row) => row.acceptanceStatus === 'PENDING').length
    const acceptanceAccepted = acceptanceRows.filter((row) => row.acceptanceStatus === 'ACCEPTED').length
    const acceptanceConditional = acceptanceRows.filter((row) => row.acceptanceStatus === 'CONDITIONAL').length
    const acceptanceRejected = acceptanceRows.filter((row) => row.acceptanceStatus === 'REJECTED').length
    const acceptanceSigned = acceptanceAccepted + acceptanceConditional
    const coverageProjectCount = new Set([
      ...arrivalRows.map((row) => row.projectId),
      ...batchRows.map((row) => row.projectId),
      ...acceptanceRows.map((row) => row.projectId),
    ]).size
    const closedProjectCount = new Set(
      acceptanceRows
        .filter((row) => ['ACCEPTED', 'CONDITIONAL'].includes(row.acceptanceStatus))
        .map((row) => row.projectId),
    ).size

    const summary = {
      projectTotal: projects.length,
      coverageProjectCount,
      closedProjectCount,
      arrivalTotal: arrivalRows.length,
      arrivalCompleted,
      arrivalPending,
      arrivalDebugging,
      arrivalException,
      arrivalQty: round3(arrivalRows.reduce((sum, row) => sum + num(row.arrivalQty), 0)),
      arrivalIssueTotal: arrivalRows.reduce((sum, row) => sum + num(row.issueCount), 0),
      debugPassed,
      debugPassRate: arrivalRows.length ? round1((debugPassed / arrivalRows.length) * 100) : 0,
      batchTotal: batchRows.length,
      batchPending,
      batchPassed,
      batchFailed,
      batchCancelled,
      batchPre,
      batchFinal,
      batchRework,
      batchQty: round3(batchRows.reduce((sum, row) => sum + num(row.acceptanceQty), 0)),
      batchIssueTotal: batchRows.reduce((sum, row) => sum + num(row.issueCount), 0),
      batchPassRate: batchJudged ? round1((batchPassed / batchJudged) * 100) : 0,
      acceptanceTotal: acceptanceRows.length,
      acceptancePending,
      acceptanceAccepted,
      acceptanceConditional,
      acceptanceRejected,
      acceptanceSigned,
      acceptanceIssueTotal: acceptanceRows.reduce((sum, row) => sum + num(row.issueCount), 0),
      signRate: acceptanceRows.length ? round1((acceptanceSigned / acceptanceRows.length) * 100) : 0,
      invoiceTotal: batchRows.reduce((sum, row) => sum + row.invoiceCount, 0),
      invoiceIssuedTotal: batchRows.reduce((sum, row) => sum + row.invoiceIssuedCount, 0),
    }

    arrivalRows.sort(
      (a, b) => (ARRIVAL_WEIGHT[a.arrivalStatus] ?? 9) - (ARRIVAL_WEIGHT[b.arrivalStatus] ?? 9) || b.id - a.id,
    )
    batchRows.sort(
      (a, b) => (BATCH_WEIGHT[a.batchStatus] ?? 9) - (BATCH_WEIGHT[b.batchStatus] ?? 9) || b.id - a.id,
    )
    acceptanceRows.sort(
      (a, b) =>
        (ACCEPTANCE_WEIGHT[a.acceptanceStatus] ?? 9) - (ACCEPTANCE_WEIGHT[b.acceptanceStatus] ?? 9) || b.id - a.id,
    )

    ok(res, {
      generatedAt: new Date().toISOString(),
      projects: serialize(projects),
      summary,
      arrivals: arrivalRows,
      acceptanceBatches: batchRows,
      customerAcceptances: acceptanceRows,
    })
  } catch (err) {
    next(err)
  }
})

module.exports = router
