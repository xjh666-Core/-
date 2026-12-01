const express = require('express')
const {
  Project,
  ProjectBom,
  ProjectBomItem,
  PurchaseRequisition,
  PurchaseRequisitionItem,
  Supplier,
  PurchaseOrder,
  PurchaseOrderItem,
  IncomingInspection,
  IncomingInspectionItem,
  StockIn,
  SysUser,
} = require('../models')
const { inventoryOf } = require('../services/inventory')
const { ok } = require('../utils/response')
const { serialize } = require('../utils/serialize')

const router = express.Router()

const num = (value) => Number(value || 0)
const round3 = (value) => Math.round(num(value) * 1000) / 1000
const round2 = (value) => Math.round(num(value) * 100) / 100

const ORDER_WEIGHT = { DRAFT: 0, ISSUED: 1, PARTIAL: 2, RECEIVED: 3, CANCELLED: 4 }
const REQ_WEIGHT = { SUBMITTED: 0, APPROVED: 1, DRAFT: 2, ORDERED: 3, REJECTED: 4, CANCELLED: 5 }
const IQC_WEIGHT = { PENDING: 0, FAILED: 1, CONCESSION: 2, PASSED: 3 }

const projectBrief = (row) => ({
  projectId: row?.project?.id ?? row?.project_id ?? null,
  projectCode: row?.project?.projectCode ?? '',
  projectName: row?.project?.projectName ?? '',
})

router.get('/overview', async (req, res, next) => {
  try {
    const projects = await Project.findAll({
      attributes: ['id', 'project_code', 'project_name', 'project_status', 'project_type'],
      order: [['id', 'ASC']],
    })

    const [boms, requisitions, orders, inspections, stockIns, suppliers, inventoryBlocks] = await Promise.all([
      ProjectBom.findAll({
        include: [
          { model: Project, as: 'project', attributes: ['id', 'project_code', 'project_name'] },
          { model: ProjectBomItem, as: 'items' },
          { model: SysUser, as: 'preparer', attributes: ['id', 'real_name'] },
          { model: SysUser, as: 'releaser', attributes: ['id', 'real_name'] },
        ],
        order: [
          ['id', 'ASC'],
        ],
      }),
      PurchaseRequisition.findAll({
        include: [
          { model: Project, as: 'project', attributes: ['id', 'project_code', 'project_name'] },
          { model: PurchaseRequisitionItem, as: 'items' },
          { model: SysUser, as: 'requester', attributes: ['id', 'real_name'] },
          { model: SysUser, as: 'approver', attributes: ['id', 'real_name'] },
        ],
        order: [['id', 'ASC']],
      }),
      PurchaseOrder.findAll({
        include: [
          { model: Project, as: 'project', attributes: ['id', 'project_code', 'project_name'] },
          { model: PurchaseRequisition, as: 'requisition', attributes: ['id', 'req_code', 'req_status'] },
          { model: Supplier, as: 'supplier', attributes: ['id', 'supplier_code', 'supplier_name', 'category'] },
          { model: PurchaseOrderItem, as: 'items' },
        ],
        order: [['id', 'ASC']],
      }),
      IncomingInspection.findAll({
        include: [
          { model: Project, as: 'project', attributes: ['id', 'project_code', 'project_name'] },
          {
            model: PurchaseOrder,
            as: 'purchaseOrder',
            attributes: ['id', 'po_code', 'po_status', 'supplier_name', 'expected_date'],
            include: [{ model: Supplier, as: 'supplier', attributes: ['id', 'supplier_code', 'supplier_name'] }],
          },
          { model: IncomingInspectionItem, as: 'items' },
        ],
        order: [['id', 'ASC']],
      }),
      StockIn.findAll({
        include: [
          { model: Project, as: 'project', attributes: ['id', 'project_code', 'project_name'] },
          { model: PurchaseOrder, as: 'purchaseOrder', attributes: ['id', 'po_code', 'po_status'] },
          { model: IncomingInspection, as: 'inspection', attributes: ['id', 'inspection_code', 'inspection_status'] },
        ],
        order: [['id', 'ASC']],
      }),
      Supplier.findAll({ order: [['id', 'ASC']] }),
      Promise.all(
        projects.map(async (project) => {
          const rows = await inventoryOf(project.id)
          return rows.map((row) => ({
            ...row,
            projectId: project.id,
            projectCode: project.project_code,
            projectName: project.project_name,
          }))
        }),
      ),
    ])

    const bomRows = serialize(boms).map((row) => ({
      ...row,
      ...projectBrief(row),
      preparedByName: row.preparer?.realName || '',
      releasedByName: row.releaser?.realName || '',
      itemTotalQty: round3((row.items || []).reduce((sum, item) => sum + num(item.quantity), 0)),
    }))

    const requisitionRows = serialize(requisitions).map((row) => ({
      ...row,
      ...projectBrief(row),
      requesterName: row.requester?.realName || '',
      approverName: row.approver?.realName || '',
      itemCount: (row.items || []).length,
      itemTotalQty: round3((row.items || []).reduce((sum, item) => sum + num(item.quantity), 0)),
    }))

    const orderRows = serialize(orders).map((row) => {
      const items = row.items || []
      const totalQty = round3(items.reduce((sum, item) => sum + num(item.quantity), 0))
      const receivedQty = round3(items.reduce((sum, item) => sum + num(item.receivedQty), 0))
      const openQty = round3(Math.max(totalQty - receivedQty, 0))
      const openAmount = round2(items.reduce((sum, item) => sum + Math.max(num(item.quantity) - num(item.receivedQty), 0) * num(item.unitPrice), 0))
      return {
        ...row,
        ...projectBrief(row),
        totalQty,
        receivedQty,
        openQty,
        openAmount,
        progress: totalQty ? Math.round((receivedQty / totalQty) * 100) : 0,
        requisitionCode: row.requisition?.reqCode || '',
        requisitionStatus: row.requisition?.reqStatus || '',
        supplierCode: row.supplier?.supplierCode || '',
      }
    })

    const inspectionRows = serialize(inspections).map((row) => ({
      ...row,
      ...projectBrief(row),
      poCode: row.purchaseOrder?.poCode || '',
      preference: row.purchaseOrder?.poStatus || '',
      supplierName: row.purchaseOrder?.supplierName || row.purchaseOrder?.supplier?.supplierName || '',
      itemCount: (row.items || []).length,
      receivedQty: round3((row.items || []).reduce((sum, item) => sum + num(item.receivedQty), 0)),
    }))

    const stockInRows = serialize(stockIns).map((row) => ({
      ...row,
      ...projectBrief(row),
      poCode: row.purchaseOrder?.poCode || '',
      inspectionCode: row.inspection?.inspectionCode || '',
    }))

    const inventoryRows = inventoryBlocks
      .flat()
      .map((row) => ({ ...row, balanceQty: round3(row.balanceQty) }))
      .sort((a, b) => (a.projectCode + a.materialCode).localeCompare(b.projectCode + b.materialCode))

    const supplierRows = serialize(suppliers).map((row) => {
      const related = orderRows.filter((order) => order.supplierId === row.id || order.supplierName === row.supplierName)
      const openOrders = related.filter((order) => ['ISSUED', 'PARTIAL'].includes(order.poStatus))
      return {
        ...row,
        orderCount: related.length,
        openOrderCount: openOrders.length,
        purchaseAmount: round2(related.reduce((sum, order) => sum + num(order.totalAmount), 0)),
      }
    })

    const now = new Date()
    const today = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`
    const prPending = requisitionRows.filter((row) => row.reqStatus === 'SUBMITTED')
    const poDraft = orderRows.filter((row) => row.poStatus === 'DRAFT')
    const poOpen = orderRows.filter((row) => ['ISSUED', 'PARTIAL'].includes(row.poStatus))
    const poReceived = orderRows.filter((row) => row.poStatus === 'RECEIVED')
    const iqcPending = inspectionRows.filter((row) => row.inspectionStatus === 'PENDING')
    const stockInDraft = stockInRows.filter((row) => row.stockInStatus === 'DRAFT')

    const summary = {
      projectCount: projects.length,
      bomTotal: bomRows.length,
      bomReleased: bomRows.filter((row) => row.bomStatus === 'RELEASED').length,
      bomDraft: bomRows.filter((row) => row.bomStatus === 'DRAFT').length,
      bomAmount: round2(bomRows.reduce((sum, row) => sum + num(row.totalAmount), 0)),
      prTotal: requisitionRows.length,
      prPending: prPending.length,
      prPendingAmount: round2(prPending.reduce((sum, row) => sum + num(row.totalAmount), 0)),
      prOrdered: requisitionRows.filter((row) => row.reqStatus === 'ORDERED').length,
      poTotal: orderRows.length,
      poDraft: poDraft.length,
      poDraftAmount: round2(poDraft.reduce((sum, row) => sum + num(row.totalAmount), 0)),
      poOpen: poOpen.length,
      poOverdue: poOpen.filter((row) => row.expectedDate && row.expectedDate < today).length,
      poReceived: poReceived.length,
      poAmount: round2(orderRows.reduce((sum, row) => sum + num(row.totalAmount), 0)),
      openQty: round3(poOpen.reduce((sum, row) => sum + num(row.openQty), 0)),
      openAmount: round2(poOpen.reduce((sum, row) => sum + num(row.openAmount), 0)),
      iqcTotal: inspectionRows.length,
      iqcPending: iqcPending.length,
      iqcPendingQty: round3(iqcPending.reduce((sum, row) => sum + num(row.totalQty), 0)),
      stockInTotal: stockInRows.length,
      stockInPending: stockInDraft.length,
      stockInPendingQty: round3(stockInDraft.reduce((sum, row) => sum + num(row.totalQty), 0)),
      inventorySku: inventoryRows.length,
      inventoryProjects: new Set(inventoryRows.map((row) => row.projectId)).size,
      inventoryInQty: round3(inventoryRows.reduce((sum, row) => sum + num(row.inQty), 0)),
      inventoryOutQty: round3(inventoryRows.reduce((sum, row) => sum + num(row.outQty), 0)),
      inventoryBalanceQty: round3(inventoryRows.reduce((sum, row) => sum + num(row.balanceQty), 0)),
      supplierTotal: supplierRows.length,
      supplierActive: supplierRows.filter((row) => row.supplierStatus === 'ACTIVE').length,
    }

    bomRows.sort((a, b) => {
      const weight = (bom) => (bom.bomStatus === 'DRAFT' ? 0 : bom.bomStatus === 'RELEASED' ? 1 : 2)
      return weight(a) - weight(b) || a.id - b.id
    })
    requisitionRows.sort(
      (a, b) => (REQ_WEIGHT[a.reqStatus] ?? 9) - (REQ_WEIGHT[b.reqStatus] ?? 9) || a.id - b.id,
    )
    orderRows.sort((a, b) => (ORDER_WEIGHT[a.poStatus] ?? 9) - (ORDER_WEIGHT[b.poStatus] ?? 9) || a.id - b.id)
    inspectionRows.sort(
      (a, b) =>
        (IQC_WEIGHT[a.inspectionStatus] ?? 9) - (IQC_WEIGHT[b.inspectionStatus] ?? 9) ||
        String(b.receivedAt || '').localeCompare(String(a.receivedAt || '')),
    )
    stockInRows.sort((a, b) => String(b.confirmedAt || b.createdAt || '').localeCompare(String(a.confirmedAt || a.createdAt || '')))
    supplierRows.sort((a, b) => a.supplierCode.localeCompare(b.supplierCode))

    ok(res, {
      generatedAt: new Date().toISOString(),
      projects: serialize(projects),
      summary,
      boms: bomRows,
      requisitions: requisitionRows,
      orders: orderRows,
      inspections: inspectionRows,
      stockIns: stockInRows,
      inventory: inventoryRows,
      suppliers: supplierRows,
    })
  } catch (err) {
    next(err)
  }
})

module.exports = router
