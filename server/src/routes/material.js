const express = require('express')
const {
  sequelize,
  Project,
  SysUser,
  ProjectBom,
  ProjectBomItem,
  PurchaseRequisition,
  PurchaseRequisitionItem,
  Supplier,
  PurchaseOrder,
  PurchaseOrderItem,
  IncomingInspection,
  IncomingInspectionItem,
} = require('../models')
const { ok, fail } = require('../utils/response')
const { serialize } = require('../utils/serialize')
const { requireRoles } = require('../middleware/permission')

const router = express.Router()

const BOM_EDITORS = requireRoles(
  'ADMIN',
  'PROJECT_MANAGER',
  'PROJECT_ENGINEER',
  'MECHANICAL_ENGINEER',
  'ELECTRICAL_ENGINEER',
  'ELECTRONIC_ENGINEER',
)
const BOM_RELEASERS = requireRoles('ADMIN', 'PROJECT_MANAGER', 'DCC')
const PR_EDITORS = requireRoles('ADMIN', 'PURCHASER', 'MATERIAL_CONTROL', 'PROJECT_MANAGER')
const PR_APPROVERS = requireRoles('ADMIN', 'PROJECT_MANAGER')
const PO_ISSUERS = requireRoles('ADMIN', 'PURCHASER', 'MATERIAL_CONTROL')
const PO_OPERATORS = requireRoles('ADMIN', 'PURCHASER', 'MATERIAL_CONTROL', 'PROJECT_MANAGER')
const PO_RECEIVERS = requireRoles('ADMIN', 'PURCHASER', 'MATERIAL_CONTROL', 'WAREHOUSE', 'QUALITY', 'PROJECT_MANAGER')

const BOM_TYPES = { MECHANICAL: 'ME', ELECTRICAL: 'EL', ELECTRONIC: 'EE' }
const MATERIAL_TYPES = ['STANDARD', 'MACHINED', 'PURCHASED', 'OUTSOURCE']

const round2 = (v) => Math.round(Number(v || 0) * 100) / 100
const num = (v) => Number(v || 0)
const dayOnly = (v) => (v ? String(v).slice(0, 10) : null)

function normalizeBomItems(items) {
  if (!Array.isArray(items) || !items.length) return { error: '请至少填写一条 BOM 明细' }
  const rows = []
  for (const [index, raw] of items.entries()) {
    const name = String(raw?.materialName || '').trim()
    if (!name) return { error: `第 ${index + 1} 行缺少物料名称` }
    const quantity = Number(raw?.quantity)
    const unitPrice = Number(raw?.unitPrice)
    if (!Number.isFinite(quantity) || quantity <= 0) return { error: `第 ${index + 1} 行数量必须大于 0` }
    if (!Number.isFinite(unitPrice) || unitPrice < 0) return { error: `第 ${index + 1} 行单价不合法` }
    rows.push({
      material_code: raw?.materialCode ? String(raw.materialCode).slice(0, 80) : null,
      material_name: name.slice(0, 200),
      spec_model: raw?.specModel ? String(raw.specModel).slice(0, 200) : null,
      quantity,
      unit: raw?.unit ? String(raw.unit).slice(0, 20) : null,
      material_type: MATERIAL_TYPES.includes(raw?.materialType) ? raw.materialType : 'PURCHASED',
      supplier_name: raw?.supplierName ? String(raw.supplierName).slice(0, 200) : null,
      unit_price: round2(unitPrice),
      amount: round2(quantity * unitPrice),
      lead_time_days: raw?.leadTimeDays == null ? null : Math.max(0, Number(raw.leadTimeDays) || 0),
      is_long_lead: raw?.isLongLead ? 1 : 0,
      remark: raw?.remark ? String(raw.remark).slice(0, 500) : null,
    })
  }
  return { rows, total: round2(rows.reduce((sum, r) => sum + r.amount, 0)) }
}

function normalizeReqItems(items) {
  if (!Array.isArray(items) || !items.length) return { error: '采购申请至少需要一条物料明细' }
  const rows = []
  for (const [index, raw] of items.entries()) {
    const name = String(raw?.materialName || '').trim()
    if (!name) return { error: `第 ${index + 1} 行缺少物料名称` }
    const quantity = Number(raw?.quantity)
    const unitPrice = Number(raw?.unitPrice || 0)
    if (!Number.isFinite(quantity) || quantity <= 0) return { error: `第 ${index + 1} 行申请数量必须大于 0` }
    rows.push({
      bom_item_id: raw?.bomItemId || null,
      material_code: raw?.materialCode ? String(raw.materialCode).slice(0, 80) : null,
      material_name: name.slice(0, 200),
      spec_model: raw?.specModel ? String(raw.specModel).slice(0, 200) : null,
      quantity,
      unit: raw?.unit ? String(raw.unit).slice(0, 20) : null,
      unit_price: round2(unitPrice),
      amount: round2(quantity * unitPrice),
      supplier_name: raw?.supplierName ? String(raw.supplierName).slice(0, 200) : null,
      required_date: dayOnly(raw?.requiredDate),
      remark: raw?.remark ? String(raw.remark).slice(0, 500) : null,
    })
  }
  return { rows, total: round2(rows.reduce((sum, r) => sum + r.amount, 0)) }
}

const loadBom = (id) =>
  ProjectBom.findByPk(id, {
    include: [
      { model: ProjectBomItem, as: 'items', separate: true, order: [['sort_order', 'ASC']] },
      { model: SysUser, as: 'preparer', attributes: ['id', 'real_name'] },
      { model: SysUser, as: 'releaser', attributes: ['id', 'real_name'] },
    ],
  })

const loadReq = (id) =>
  PurchaseRequisition.findByPk(id, {
    include: [
      { model: PurchaseRequisitionItem, as: 'items', separate: true, order: [['sort_order', 'ASC']] },
      { model: SysUser, as: 'requester', attributes: ['id', 'real_name'] },
      { model: SysUser, as: 'approver', attributes: ['id', 'real_name'] },
      {
        model: PurchaseOrder,
        as: 'orders',
        separate: true,
        order: [['id', 'ASC']],
        include: [
          { model: PurchaseOrderItem, as: 'items', separate: true, order: [['sort_order', 'ASC']] },
          { model: Supplier, as: 'supplier', attributes: ['id', 'supplier_code', 'supplier_name', 'contact_name', 'contact_phone'] },
        ],
      },
    ],
  })

const loadPo = (id) =>
  PurchaseOrder.findByPk(id, {
    include: [
      { model: PurchaseOrderItem, as: 'items', separate: true, order: [['sort_order', 'ASC']] },
      { model: Supplier, as: 'supplier', attributes: ['id', 'supplier_code', 'supplier_name', 'contact_name', 'contact_phone'] },
      { model: PurchaseRequisition, as: 'requisition', attributes: ['id', 'req_code', 'req_status'] },
      { model: SysUser, as: 'creator', attributes: ['id', 'real_name'] },
      { model: SysUser, as: 'issuer', attributes: ['id', 'real_name'] },
    ],
  })

// ---------- BOM ----------
router.get('/:id/bom', async (req, res, next) => {
  try {
    const boms = await ProjectBom.findAll({
      where: { project_id: req.params.id },
      order: [['bom_type', 'ASC'], ['version', 'DESC']],
      include: [
        { model: ProjectBomItem, as: 'items', separate: true, order: [['sort_order', 'ASC']] },
        { model: SysUser, as: 'preparer', attributes: ['id', 'real_name'] },
        { model: SysUser, as: 'releaser', attributes: ['id', 'real_name'] },
      ],
    })
    ok(res, serialize(boms))
  } catch (err) {
    next(err)
  }
})

router.post('/:id/bom', BOM_EDITORS, async (req, res, next) => {
  const t = await sequelize.transaction()
  try {
    const project = await Project.findByPk(req.params.id, { transaction: t })
    if (!project) {
      await t.rollback()
      return fail(res, '项目不存在', 404, 404)
    }
    const bomType = BOM_TYPES[req.body?.bomType] ? req.body.bomType : 'MECHANICAL'
    const parsed = normalizeBomItems(req.body?.items)
    if (parsed.error) {
      await t.rollback()
      return fail(res, parsed.error, 400, 400)
    }

    const maxVersion = Number(
      (await ProjectBom.max('version', { where: { project_id: project.id, bom_type: bomType }, transaction: t })) || 0,
    )
    const version = maxVersion + 1
    const doc = await ProjectBom.create(
      {
        project_id: project.id,
        bom_code: `${project.project_code}-BOM-${BOM_TYPES[bomType]}${String(version).padStart(2, '0')}`,
        bom_type: bomType,
        version,
        bom_status: 'DRAFT',
        item_count: parsed.rows.length,
        total_amount: parsed.total,
        prepared_by: req.user.id,
        remark: req.body?.remark || null,
        created_by: req.user.id,
        created_at: new Date(),
        updated_at: new Date(),
      },
      { transaction: t },
    )
    await ProjectBomItem.bulkCreate(
      parsed.rows.map((row, index) => ({ ...row, bom_id: doc.id, sort_order: index + 1, created_at: new Date() })),
      { transaction: t },
    )
    await t.commit()
    ok(res, serialize(await loadBom(doc.id)), 'BOM 已创建，待发布')
  } catch (err) {
    if (!t.finished) await t.rollback()
    next(err)
  }
})

router.put('/:id/bom/:bomId', BOM_EDITORS, async (req, res, next) => {
  const t = await sequelize.transaction()
  try {
    const doc = await ProjectBom.findOne({ where: { id: req.params.bomId, project_id: req.params.id }, transaction: t })
    if (!doc) {
      await t.rollback()
      return fail(res, 'BOM 不存在', 404, 404)
    }
    if (doc.bom_status !== 'DRAFT') {
      await t.rollback()
      return fail(res, '只有草稿状态的 BOM 可以修改', 409, 409)
    }
    const parsed = req.body?.items ? normalizeBomItems(req.body.items) : null
    if (parsed?.error) {
      await t.rollback()
      return fail(res, parsed.error, 400, 400)
    }
    if (parsed) {
      await ProjectBomItem.destroy({ where: { bom_id: doc.id }, transaction: t })
      await ProjectBomItem.bulkCreate(
        parsed.rows.map((row, index) => ({ ...row, bom_id: doc.id, sort_order: index + 1, created_at: new Date() })),
        { transaction: t },
      )
    }
    await doc.update(
      {
        item_count: parsed ? parsed.rows.length : doc.item_count,
        total_amount: parsed ? parsed.total : doc.total_amount,
        remark: req.body?.remark !== undefined ? req.body.remark || null : doc.remark,
        updated_at: new Date(),
      },
      { transaction: t },
    )
    await t.commit()
    ok(res, serialize(await loadBom(doc.id)), 'BOM 已保存')
  } catch (err) {
    if (!t.finished) await t.rollback()
    next(err)
  }
})

router.post('/:id/bom/:bomId/release', BOM_RELEASERS, async (req, res, next) => {
  try {
    const doc = await ProjectBom.findOne({ where: { id: req.params.bomId, project_id: req.params.id } })
    if (!doc) return fail(res, 'BOM 不存在', 404, 404)
    if (doc.bom_status !== 'DRAFT') return fail(res, '只有草稿状态的 BOM 可以发布', 409, 409)
    const count = await ProjectBomItem.count({ where: { bom_id: doc.id } })
    if (!count) return fail(res, 'BOM 明细为空，无法发布', 400, 400)
    await doc.update({ bom_status: 'RELEASED', released_by: req.user.id, released_at: new Date(), updated_at: new Date() })
    ok(res, serialize(await loadBom(doc.id)), 'BOM 已发布，可用于生成采购申请')
  } catch (err) {
    next(err)
  }
})

// ---------- 采购申请 ----------
router.get('/:id/purchase-requisitions', async (req, res, next) => {
  try {
    const rows = await PurchaseRequisition.findAll({
      where: { project_id: req.params.id },
      order: [['version', 'DESC']],
      include: [
        { model: PurchaseRequisitionItem, as: 'items', separate: true, order: [['sort_order', 'ASC']] },
        { model: SysUser, as: 'requester', attributes: ['id', 'real_name'] },
        { model: SysUser, as: 'approver', attributes: ['id', 'real_name'] },
      ],
    })
    ok(res, serialize(rows))
  } catch (err) {
    next(err)
  }
})

router.post('/:id/purchase-requisitions', PR_EDITORS, async (req, res, next) => {
  const t = await sequelize.transaction()
  try {
    const project = await Project.findByPk(req.params.id, { transaction: t })
    if (!project) {
      await t.rollback()
      return fail(res, '项目不存在', 404, 404)
    }
    const parsed = normalizeReqItems(req.body?.items)
    if (parsed.error) {
      await t.rollback()
      return fail(res, parsed.error, 400, 400)
    }
    const maxVersion = Number(
      (await PurchaseRequisition.max('version', { where: { project_id: project.id }, transaction: t })) || 0,
    )
    const version = maxVersion + 1
    const doc = await PurchaseRequisition.create(
      {
        project_id: project.id,
        req_code: `${project.project_code}-PR${String(version).padStart(2, '0')}`,
        version,
        req_status: 'DRAFT',
        requested_by: req.user.id,
        required_date: dayOnly(req.body?.requiredDate),
        total_amount: parsed.total,
        currency_code: 'CNY',
        remark: req.body?.remark || null,
        created_by: req.user.id,
        created_at: new Date(),
        updated_at: new Date(),
      },
      { transaction: t },
    )
    await PurchaseRequisitionItem.bulkCreate(
      parsed.rows.map((row, index) => ({ ...row, requisition_id: doc.id, sort_order: index + 1, created_at: new Date() })),
      { transaction: t },
    )
    await t.commit()
    ok(res, serialize(await loadReq(doc.id)), '采购申请已创建，提交后进入审批')
  } catch (err) {
    if (!t.finished) await t.rollback()
    next(err)
  }
})

router.put('/:id/purchase-requisitions/:reqId', PR_EDITORS, async (req, res, next) => {
  const t = await sequelize.transaction()
  try {
    const doc = await PurchaseRequisition.findOne({
      where: { id: req.params.reqId, project_id: req.params.id },
      transaction: t,
    })
    if (!doc) {
      await t.rollback()
      return fail(res, '采购申请不存在', 404, 404)
    }
    if (!['DRAFT', 'REJECTED'].includes(doc.req_status)) {
      await t.rollback()
      return fail(res, '只有草稿或已驳回的采购申请可以修改', 409, 409)
    }
    const parsed = req.body?.items ? normalizeReqItems(req.body.items) : null
    if (parsed?.error) {
      await t.rollback()
      return fail(res, parsed.error, 400, 400)
    }
    if (parsed) {
      await PurchaseRequisitionItem.destroy({ where: { requisition_id: doc.id }, transaction: t })
      await PurchaseRequisitionItem.bulkCreate(
        parsed.rows.map((row, index) => ({ ...row, requisition_id: doc.id, sort_order: index + 1, created_at: new Date() })),
        { transaction: t },
      )
    }
    await doc.update(
      {
        total_amount: parsed ? parsed.total : doc.total_amount,
        required_date: req.body?.requiredDate !== undefined ? dayOnly(req.body.requiredDate) : doc.required_date,
        remark: req.body?.remark !== undefined ? req.body.remark || null : doc.remark,
        updated_at: new Date(),
      },
      { transaction: t },
    )
    await t.commit()
    ok(res, serialize(await loadReq(doc.id)), '采购申请已保存')
  } catch (err) {
    if (!t.finished) await t.rollback()
    next(err)
  }
})

router.post('/:id/purchase-requisitions/:reqId/submit', PR_EDITORS, async (req, res, next) => {
  try {
    const doc = await PurchaseRequisition.findOne({
      where: { id: req.params.reqId, project_id: req.params.id },
    })
    if (!doc) return fail(res, '采购申请不存在', 404, 404)
    if (!['DRAFT', 'REJECTED'].includes(doc.req_status)) return fail(res, '当前状态不允许提交审批', 409, 409)
    const count = await PurchaseRequisitionItem.count({ where: { requisition_id: doc.id } })
    if (!count) return fail(res, '采购明细为空，无法提交', 400, 400)
    await doc.update({ req_status: 'SUBMITTED', submitted_by: req.user.id, submitted_at: new Date(), updated_at: new Date() })
    ok(res, serialize(await loadReq(doc.id)), '已提交审批')
  } catch (err) {
    next(err)
  }
})

router.post('/:id/purchase-requisitions/:reqId/approve', PR_APPROVERS, async (req, res, next) => {
  const t = await sequelize.transaction()
  try {
    const doc = await PurchaseRequisition.findOne({
      where: { id: req.params.reqId, project_id: req.params.id },
      transaction: t,
    })
    if (!doc) {
      await t.rollback()
      return fail(res, '采购申请不存在', 404, 404)
    }
    if (doc.req_status !== 'SUBMITTED') {
      await t.rollback()
      return fail(res, '只有已提交的采购申请可以审批', 409, 409)
    }

    const items = await PurchaseRequisitionItem.findAll({
      where: { requisition_id: doc.id },
      order: [['sort_order', 'ASC']],
      transaction: t,
    })
    if (!items.length) {
      await t.rollback()
      return fail(res, '采购明细为空，无法审批', 400, 400)
    }

    // 按建议供应商拆单：同一供应商的物料合并为一张采购订单
    const groups = new Map()
    for (const item of items) {
      const key = String(item.supplier_name || '').trim() || '待指定供应商'
      if (!groups.has(key)) groups.set(key, [])
      groups.get(key).push(item)
    }

    let seq = 0
    for (const [supplierName, groupItems] of groups.entries()) {
      seq += 1
      const supplier = await Supplier.findOne({ where: { supplier_name: supplierName }, transaction: t })
      const total = round2(groupItems.reduce((sum, it) => sum + Number(it.amount || 0), 0))
      const po = await PurchaseOrder.create(
        {
          project_id: doc.project_id,
          requisition_id: doc.id,
          supplier_id: supplier ? supplier.id : null,
          supplier_name: supplierName.slice(0, 200),
          po_code: `${doc.req_code}-PO${seq}`,
          po_status: 'DRAFT',
          expected_date: doc.required_date,
          total_amount: total,
          currency_code: doc.currency_code || 'CNY',
          created_by: req.user.id,
          remark: `由采购申请 ${doc.req_code} 审批通过自动生成`,
          created_at: new Date(),
          updated_at: new Date(),
        },
        { transaction: t },
      )
      await PurchaseOrderItem.bulkCreate(
        groupItems.map((it, index) => ({
          order_id: po.id,
          requisition_item_id: it.id,
          bom_item_id: it.bom_item_id,
          material_code: it.material_code,
          material_name: it.material_name,
          spec_model: it.spec_model,
          quantity: it.quantity,
          unit: it.unit,
          unit_price: it.unit_price,
          amount: it.amount,
          received_qty: 0,
          sort_order: index + 1,
          created_at: new Date(),
        })),
        { transaction: t },
      )
    }

    await doc.update(
      {
        req_status: 'ORDERED',
        approved_by: req.user.id,
        approved_at: new Date(),
        ordered_at: new Date(),
        updated_at: new Date(),
      },
      { transaction: t },
    )
    await t.commit()
    ok(res, serialize(await loadReq(doc.id)), `审批通过，已按 ${groups.size} 个供应商生成采购订单`)
  } catch (err) {
    if (!t.finished) await t.rollback()
    next(err)
  }
})

router.post('/:id/purchase-requisitions/:reqId/reject', PR_APPROVERS, async (req, res, next) => {
  try {
    const doc = await PurchaseRequisition.findOne({
      where: { id: req.params.reqId, project_id: req.params.id },
    })
    if (!doc) return fail(res, '采购申请不存在', 404, 404)
    if (doc.req_status !== 'SUBMITTED') return fail(res, '只有已提交的采购申请可以驳回', 409, 409)
    const reason = String(req.body?.reason || '').trim()
    if (!reason) return fail(res, '请填写驳回理由', 400, 400)
    const remark = `[驳回 ${new Date().toISOString().slice(0, 10)}] ${reason}${doc.remark ? `｜${doc.remark}` : ''}`
    await doc.update({
      req_status: 'REJECTED',
      approved_by: req.user.id,
      approved_at: new Date(),
      remark: remark.slice(0, 4000),
      updated_at: new Date(),
    })
    ok(res, serialize(await loadReq(doc.id)), '已驳回，可修改后重新提交')
  } catch (err) {
    next(err)
  }
})

router.post('/:id/purchase-requisitions/:reqId/cancel', PR_EDITORS, async (req, res, next) => {
  try {
    const doc = await PurchaseRequisition.findOne({
      where: { id: req.params.reqId, project_id: req.params.id },
    })
    if (!doc) return fail(res, '采购申请不存在', 404, 404)
    if (['ORDERED', 'CANCELLED'].includes(doc.req_status)) return fail(res, '当前状态不能取消', 409, 409)
    await doc.update({ req_status: 'CANCELLED', updated_at: new Date() })
    ok(res, serialize(await loadReq(doc.id)), '采购申请已取消')
  } catch (err) {
    next(err)
  }
})

// ---------- 采购订单 ----------
router.get('/:id/purchase-orders', async (req, res, next) => {
  try {
    const rows = await PurchaseOrder.findAll({
      where: { project_id: req.params.id },
      order: [['id', 'DESC']],
      include: [
        { model: PurchaseOrderItem, as: 'items', separate: true, order: [['sort_order', 'ASC']] },
        { model: Supplier, as: 'supplier', attributes: ['id', 'supplier_code', 'supplier_name', 'contact_name', 'contact_phone'] },
        { model: PurchaseRequisition, as: 'requisition', attributes: ['id', 'req_code', 'req_status'] },
        { model: SysUser, as: 'issuer', attributes: ['id', 'real_name'] },
      ],
    })
    ok(res, serialize(rows))
  } catch (err) {
    next(err)
  }
})

router.post('/:id/purchase-orders/:poId/issue', PO_ISSUERS, async (req, res, next) => {
  try {
    const po = await PurchaseOrder.findOne({ where: { id: req.params.poId, project_id: req.params.id } })
    if (!po) return fail(res, '采购订单不存在', 404, 404)
    if (po.po_status !== 'DRAFT') return fail(res, '只有待下单状态的采购订单可以下单', 409, 409)
    await po.update({
      po_status: 'ISSUED',
      order_date: new Date().toISOString().slice(0, 10),
      issued_by: req.user.id,
      issued_at: new Date(),
      updated_at: new Date(),
    })
    ok(res, serialize(await loadPo(po.id)), '采购订单已下单，等待供应商交货')
  } catch (err) {
    next(err)
  }
})

router.post('/:id/purchase-orders/:poId/receive', PO_RECEIVERS, async (req, res, next) => {
  const t = await sequelize.transaction()
  try {
    const po = await PurchaseOrder.findOne({
      where: { id: req.params.poId, project_id: req.params.id },
      transaction: t,
    })
    if (!po) {
      await t.rollback()
      return fail(res, '采购订单不存在', 404, 404)
    }
    if (!['ISSUED', 'PARTIAL'].includes(po.po_status)) {
      await t.rollback()
      return fail(res, '只有已下单或部分收货的采购订单可以收货', 409, 409)
    }
    const items = await PurchaseOrderItem.findAll({
      where: { order_id: po.id },
      order: [['sort_order', 'ASC']],
      transaction: t,
    })
    const inputs = new Map(
      (Array.isArray(req.body?.items) ? req.body.items : []).map((it) => [String(it.itemId ?? it.id), it]),
    )
    const deltas = []
    for (const item of items) {
      const remaining = round2(num(item.quantity) - num(item.received_qty))
      const input = inputs.get(String(item.id))
      const qty = input ? Number(input.quantity ?? input.qty) : remaining
      if (!Number.isFinite(qty) || qty < 0) {
        await t.rollback()
        return fail(res, `${item.material_name} 的本次收货数量不合法`, 400, 400)
      }
      if (round2(qty) > remaining) {
        await t.rollback()
        return fail(res, `${item.material_name} 本次收货超过未收数量（在途 ${remaining}${item.unit || ''}）`, 409, 409)
      }
      if (round2(qty) === 0) continue
      deltas.push({ item, qty: round2(qty) })
    }
    if (!deltas.length) {
      await t.rollback()
      return fail(res, '请至少填写一条本次实收数量', 400, 400)
    }

    for (const { item, qty } of deltas) {
      await item.update({ received_qty: round2(num(item.received_qty) + qty) }, { transaction: t })
    }
    const allReceived = items.every((item) => round2(num(item.received_qty)) >= round2(num(item.quantity)))
    await po.update(
      {
        po_status: allReceived ? 'RECEIVED' : 'PARTIAL',
        received_at: allReceived ? new Date() : null,
        updated_at: new Date(),
      },
      { transaction: t },
    )

    const seq = (await IncomingInspection.count({ where: { po_id: po.id }, transaction: t })) + 1
    const inspectionCode = `${po.po_code}-IQC${String(seq).padStart(2, '0')}`
    const receivedAt = new Date()
    const inspection = await IncomingInspection.create(
      {
        project_id: po.project_id,
        po_id: po.id,
        inspection_code: inspectionCode,
        inspection_status: 'PENDING',
        total_qty: round2(deltas.reduce((sum, d) => sum + d.qty, 0)),
        pass_qty: 0,
        ng_qty: 0,
        received_at: receivedAt,
        remark: '采购收货自动生成，待品质 IQC 判定',
        created_at: receivedAt,
        updated_at: receivedAt,
      },
      { transaction: t },
    )
    await IncomingInspectionItem.bulkCreate(
      deltas.map(({ item, qty }, index) => ({
        inspection_id: inspection.id,
        po_item_id: item.id,
        material_code: item.material_code,
        material_name: item.material_name,
        spec_model: item.spec_model,
        unit: item.unit,
        received_qty: qty,
        pass_qty: 0,
        ng_qty: 0,
        unit_price: item.unit_price,
        result: 'PENDING',
        sort_order: index + 1,
        created_at: receivedAt,
      })),
      { transaction: t },
    )

    await t.commit()
    const total = round2(deltas.reduce((sum, d) => sum + d.qty, 0))
    ok(
      res,
      serialize(await loadPo(po.id)),
      allReceived
        ? `已收货 ${total}，订单收货完成，已生成 ${inspectionCode} 待 IQC 检验`
        : `本次收货 ${total}，其余仍在途，已生成 ${inspectionCode} 待 IQC 检验`,
    )
  } catch (err) {
    if (!t.finished) await t.rollback()
    next(err)
  }
})

router.post('/:id/purchase-orders/:poId/cancel', PO_OPERATORS, async (req, res, next) => {
  try {
    const po = await PurchaseOrder.findOne({ where: { id: req.params.poId, project_id: req.params.id } })
    if (!po) return fail(res, '采购订单不存在', 404, 404)
    if (!['DRAFT', 'ISSUED'].includes(po.po_status)) return fail(res, '当前状态不能取消', 409, 409)
    await po.update({ po_status: 'CANCELLED', updated_at: new Date() })
    ok(res, serialize(await loadPo(po.id)), '采购订单已取消')
  } catch (err) {
    next(err)
  }
})

module.exports = router
