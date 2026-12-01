const express = require('express')
const {
  Project,
  ProductionNotice,
  OqcInspection,
  Shipment,
  CustomsDeclaration,
  CustomsDocument,
  CustomerAcceptance,
  SysUser,
} = require('../models')
const { ok } = require('../utils/response')
const { serialize } = require('../utils/serialize')

const router = express.Router()

const num = (value) => Number(value || 0)
const round3 = (value) => Math.round(num(value) * 1000) / 1000
const round1 = (value) => Math.round(num(value) * 10) / 10

const SHIPMENT_WEIGHT = { DRAFT: 0, SHIPPED: 1, CANCELLED: 2 }
const CUSTOMS_WEIGHT = { DRAFT: 0, SUBMITTED: 1, RELEASED: 2, EXEMPT: 3, CANCELLED: 4 }
const ACCEPTANCE_WEIGHT = { PENDING: 0, REJECTED: 1, CONDITIONAL: 2, ACCEPTED: 3 }

const projectBrief = (row) => ({
  projectId: row?.project?.id ?? row?.projectId ?? null,
  projectCode: row?.project?.projectCode ?? row?.projectCode ?? '',
  projectName: row?.project?.projectName ?? row?.projectName ?? '',
})

const deliveryStage = (shipment, customs, acceptance) => {
  if (shipment.shipmentStatus === 'CANCELLED') return 'CANCELLED'
  if (['ACCEPTED', 'CONDITIONAL', 'REJECTED'].includes(acceptance?.acceptanceStatus)) {
    return acceptance.acceptanceStatus === 'REJECTED' ? 'AFTER_SALES' : 'CLOSED'
  }
  if (shipment.shipmentStatus === 'DRAFT') return 'PREPARING'
  if (customs && !['RELEASED', 'EXEMPT'].includes(customs.customsStatus)) return 'CUSTOMS'
  return 'SIGNING'
}

router.get('/overview', async (req, res, next) => {
  try {
    const projects = await Project.findAll({
      attributes: ['id', 'project_code', 'project_name', 'project_status', 'project_type'],
      order: [['id', 'ASC']],
    })

    const [shipments, customsDeclarations, customerAcceptances] = await Promise.all([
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
          {
            model: CustomsDeclaration,
            as: 'declaration',
            attributes: ['id', 'declaration_code', 'customs_status', 'declaration_date', 'release_date'],
          },
          {
            model: CustomerAcceptance,
            as: 'acceptance',
            attributes: ['id', 'acceptance_code', 'acceptance_status', 'sign_date', 'signer_name', 'issue_count'],
          },
          { model: SysUser, as: 'confirmer', attributes: ['id', 'real_name'] },
        ],
        order: [['id', 'ASC']],
      }),
      CustomsDeclaration.findAll({
        include: [
          { model: Project, as: 'project', attributes: ['id', 'project_code', 'project_name'] },
          {
            model: Shipment,
            as: 'shipment',
            attributes: ['id', 'shipment_code', 'shipment_status', 'packing_qty', 'etd', 'ship_date'],
          },
          {
            model: ProductionNotice,
            as: 'notice',
            attributes: ['id', 'notice_no', 'planned_delivery_date'],
          },
          {
            model: CustomsDocument,
            as: 'documents',
            separate: true,
            order: [['sort_order', 'ASC']],
            include: [{ model: SysUser, as: 'readyUser', attributes: ['id', 'real_name'] }],
          },
          { model: SysUser, as: 'submitter', attributes: ['id', 'real_name'] },
          { model: SysUser, as: 'releaser', attributes: ['id', 'real_name'] },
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
            attributes: ['id', 'shipment_code', 'shipment_status', 'packing_qty', 'etd', 'ship_date', 'destination'],
          },
          { model: SysUser, as: 'signer', attributes: ['id', 'real_name'] },
        ],
        order: [['id', 'ASC']],
      }),
    ])

    const customsRows = serialize(customsDeclarations).map((row) => {
      const documents = row.documents || []
      const docReady = documents.filter((doc) => doc.docStatus === 'READY').length
      const docWaived = documents.filter((doc) => doc.docStatus === 'WAIVED').length
      const docPending = documents.filter((doc) => doc.docStatus === 'PENDING').length
      return {
        ...row,
        ...projectBrief(row),
        shipmentCode: row.shipment?.shipmentCode || '',
        shipmentStatus: row.shipment?.shipmentStatus || '',
        noticeNo: row.notice?.noticeNo || '',
        plannedDeliveryDate: row.notice?.plannedDeliveryDate || null,
        submitterName: row.submitter?.realName || '',
        releaserName: row.releaser?.realName || '',
        docTotal: documents.length,
        docReady,
        docWaived,
        docPending,
        docComplete: documents.length > 0 && docPending === 0,
        docReadiness: documents.length ? round1(((docReady + docWaived) / documents.length) * 100) : 0,
      }
    })

    const shipmentRows = serialize(shipments).map((row) => {
      const rowCustoms = customsRows.find((item) => item.id === row.declaration?.id)
      return {
        ...row,
        ...projectBrief(row),
        noticeNo: row.notice?.noticeNo || '',
        noticeStatus: row.notice?.noticeStatus || '',
        plannedDeliveryDate: row.notice?.plannedDeliveryDate || null,
        oqcCode: row.oqc?.oqcCode || '',
        oqcStatus: row.oqc?.oqcStatus || '',
        customsId: row.declaration?.id || null,
        customsCode: row.declaration?.declarationCode || '',
        customsStatus: row.declaration?.customsStatus || '',
        customsDocComplete: rowCustoms?.docComplete || false,
        customsDocReadiness: rowCustoms?.docReadiness || 0,
        acceptanceId: row.acceptance?.id || null,
        acceptanceCode: row.acceptance?.acceptanceCode || '',
        acceptanceStatus: row.acceptance?.acceptanceStatus || '',
        acceptanceSignDate: row.acceptance?.signDate || null,
        acceptanceSigner: row.acceptance?.signerName || '',
        acceptanceIssueCount: row.acceptance?.issueCount || 0,
        confirmerName: row.confirmer?.realName || '',
        deliveryStage: deliveryStage(row, row.declaration, row.acceptance),
      }
    })

    const acceptanceRows = serialize(customerAcceptances).map((row) => ({
      ...row,
      ...projectBrief(row),
      shipmentCode: row.shipment?.shipmentCode || '',
      shipmentStatus: row.shipment?.shipmentStatus || '',
      packingQty: row.shipment?.packingQty || 0,
      etd: row.shipment?.etd || null,
      shipDate: row.shipment?.shipDate || null,
      destination: row.shipment?.destination || '',
      noticeNo: row.notice?.noticeNo || '',
      plannedDeliveryDate: row.notice?.plannedDeliveryDate || null,
      signerRealName: row.signer?.realName || '',
      deliveryStage: ['ACCEPTED', 'CONDITIONAL'].includes(row.acceptanceStatus)
        ? 'CLOSED'
        : row.acceptanceStatus === 'REJECTED'
          ? 'AFTER_SALES'
          : 'SIGNING',
    }))

    const shipmentDraft = shipmentRows.filter((row) => row.shipmentStatus === 'DRAFT').length
    const shipmentShipped = shipmentRows.filter((row) => row.shipmentStatus === 'SHIPPED').length
    const shipmentCancelled = shipmentRows.filter((row) => row.shipmentStatus === 'CANCELLED').length
    const customsDraft = customsRows.filter((row) => row.customsStatus === 'DRAFT').length
    const customsSubmitted = customsRows.filter((row) => row.customsStatus === 'SUBMITTED').length
    const customsReleased = customsRows.filter((row) => row.customsStatus === 'RELEASED').length
    const customsExempt = customsRows.filter((row) => row.customsStatus === 'EXEMPT').length
    const customsCancelled = customsRows.filter((row) => row.customsStatus === 'CANCELLED').length
    const docTotal = customsRows.reduce((sum, row) => sum + row.docTotal, 0)
    const docReady = customsRows.reduce((sum, row) => sum + row.docReady, 0)
    const docWaived = customsRows.reduce((sum, row) => sum + row.docWaived, 0)
    const docPending = customsRows.reduce((sum, row) => sum + row.docPending, 0)
    const docCompleteDeclarations = customsRows.filter((row) => row.docComplete).length
    const acceptancePending = acceptanceRows.filter((row) => row.acceptanceStatus === 'PENDING').length
    const acceptanceAccepted = acceptanceRows.filter((row) => row.acceptanceStatus === 'ACCEPTED').length
    const acceptanceConditional = acceptanceRows.filter((row) => row.acceptanceStatus === 'CONDITIONAL').length
    const acceptanceRejected = acceptanceRows.filter((row) => row.acceptanceStatus === 'REJECTED').length
    const acceptanceSigned = acceptanceAccepted + acceptanceConditional
    const closedDeliveryCount = shipmentRows.filter((row) => row.deliveryStage === 'CLOSED').length
    const coverageProjectCount = new Set(shipmentRows.map((row) => row.projectId)).size

    const summary = {
      projectTotal: projects.length,
      coverageProjectCount,
      shipmentTotal: shipmentRows.length,
      shipmentDraft,
      shipmentShipped,
      shipmentCancelled,
      packingQty: round3(shipmentRows.reduce((sum, row) => sum + num(row.packingQty), 0)),
      packageCount: shipmentRows.reduce((sum, row) => sum + num(row.packageCount), 0),
      grossWeight: round3(shipmentRows.reduce((sum, row) => sum + num(row.grossWeight), 0)),
      customsTotal: customsRows.length,
      customsDraft,
      customsSubmitted,
      customsReleased,
      customsExempt,
      customsCleared: customsReleased + customsExempt,
      customsCancelled,
      docTotal,
      docReady,
      docWaived,
      docPending,
      docCompleteDeclarations,
      docReadiness: docTotal ? round1(((docReady + docWaived) / docTotal) * 100) : 0,
      acceptanceTotal: acceptanceRows.length,
      acceptancePending,
      acceptanceAccepted,
      acceptanceConditional,
      acceptanceRejected,
      acceptanceSigned,
      acceptanceIssueTotal: acceptanceRows.reduce((sum, row) => sum + num(row.issueCount), 0),
      signRate: acceptanceRows.length ? round1((acceptanceSigned / acceptanceRows.length) * 100) : 0,
      closedDeliveryCount,
    }

    shipmentRows.sort(
      (a, b) =>
        (SHIPMENT_WEIGHT[a.shipmentStatus] ?? 9) - (SHIPMENT_WEIGHT[b.shipmentStatus] ?? 9) || b.id - a.id,
    )
    customsRows.sort(
      (a, b) => (CUSTOMS_WEIGHT[a.customsStatus] ?? 9) - (CUSTOMS_WEIGHT[b.customsStatus] ?? 9) || b.id - a.id,
    )
    acceptanceRows.sort(
      (a, b) =>
        (ACCEPTANCE_WEIGHT[a.acceptanceStatus] ?? 9) - (ACCEPTANCE_WEIGHT[b.acceptanceStatus] ?? 9) || b.id - a.id,
    )

    ok(res, {
      generatedAt: new Date().toISOString(),
      projects: serialize(projects),
      summary,
      shipments: shipmentRows,
      customs: customsRows,
      customerAcceptances: acceptanceRows,
    })
  } catch (err) {
    next(err)
  }
})

module.exports = router
