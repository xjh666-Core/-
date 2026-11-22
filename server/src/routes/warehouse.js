const express = require('express')
const {
  sequelize,
  Project,
  SysUser,
  ProjectBom,
  ProjectBomItem,
  PurchaseOrder,
  Supplier,
  IncomingInspection,
  IncomingInspectionItem,
  StockIn,
  StockInItem,
  MaterialIssue,
  MaterialIssueItem,
} = require('../models')
const { ok, fail } = require('../utils/response')
const { serialize } = require('../utils/serialize')
const { requireRoles } = require('../middleware/permission')
const { inventoryOf, materialKey } = require('../services/inventory')

const router = express.Router()

const IQC_EDITORS = requireRoles('ADMIN', 'QUALITY')
const STOCK_CONFIRMERS = requireRoles('ADMIN', 'WAREHOUSE', 'MATERIAL_CONTROL')
const ISSUE_EDITORS = requireRoles('ADMIN', 'MATERIAL_CONTROL', 'PROJECT_ENGINEER', 'PROJECT_MANAGER')
const ISSUE_CONFIRMERS = requireRoles('ADMIN', 'WAREHOUSE', 'MATERIAL_CONTROL')

const round3 = (v) => Math.round(Number(v || 0) * 1000) / 1000
const round2 = (v) => Math.round(Number(v || 0) * 100) / 100
const num = (v) => Number(v || 0)

const loadInspection = (id) =>
  IncomingInspection.findByPk(id, {
    include: [
      { model: IncomingInspectionItem, as: 'items', separate: true, order: [['sort_order', 'ASC']] },
      {
        model: PurchaseOrder,
        as: 'purchaseOrder',
        attributes: ['id', 'po_code', 'supplier_name', 'po_status'],
        include: [{ model: Supplier, as: 'supplier', attributes: ['id', 'supplier_name', 'contact_name'] }],
      },
      { model: SysUser, as: 'inspector', attributes: ['id', 'real_name'] },
      { model: StockIn, as: 'stockIns', separate: true, order: [['id', 'ASC']] },
    ],
  })

const loadStockIn = (id) =>
  StockIn.findByPk(id, {
    include: [
      { model: StockInItem, as: 'items', separate: true, order: [['sort_order', 'ASC']] },
      { model: PurchaseOrder, as: 'purchaseOrder', attributes: ['id', 'po_code', 'supplier_name'] },
      { model: IncomingInspection, as: 'inspection', attributes: ['id', 'inspection_code', 'inspection_status'] },
      { model: SysUser, as: 'confirmer', attributes: ['id', 'real_name'] },
    ],
  })

const loadIssue = (id) =>
  MaterialIssue.findByPk(id, {
    include: [
      { model: MaterialIssueItem, as: 'items', separate: true, order: [['sort_order', 'ASC']] },
      { model: ProjectBom, as: 'bom', attributes: ['id', 'bom_code', 'bom_type', 'version', 'bom_status'] },
      { model: SysUser, as: 'requester', attributes: ['id', 'real_name'] },
      { model: SysUser, as: 'confirmer', attributes: ['id', 'real_name'] },
    ],
  })

// ---------- 来料检验 ----------
router.get('/:id/inspections', async (req, res, next) => {
  try {
    const rows = await IncomingInspection.findAll({
      where: { project_id: req.params.id },
      order: [['id', 'DESC']],
      include: [
        { model: IncomingInspectionItem, as: 'items', separate: true, order: [['sort_order', 'ASC']] },
        {
          model: PurchaseOrder,
          as: 'purchaseOrder',
          attributes: ['id', 'po_code', 'supplier_name', 'po_status'],
          include: [{ model: Supplier, as: 'supplier', attributes: ['id', 'supplier_name'] }],
        },
        { model: SysUser, as: 'inspector', attributes: ['id', 'real_name'] },
        { model: StockIn, as: 'stockIns', separate: true, order: [['id', 'ASC']] },
      ],
    })
    ok(res, serialize(rows))
  } catch (err) {
    next(err)
  }
})

router.post('/:id/inspections/:inspectionId/submit', IQC_EDITORS, async (req, res, next) => {
  const t = await sequelize.transaction()
  try {
    const doc = await IncomingInspection.findOne({
      where: { id: req.params.inspectionId, project_id: req.params.id },
      transaction: t,
    })
    if (!doc) {
      await t.rollback()
      return fail(res, '检验单不存在', 404, 404)
    }
    if (doc.inspection_status !== 'PENDING') {
      await t.rollback()
      return fail(res, '该检验单已完成检验', 409, 409)
    }
    const items = await IncomingInspectionItem.findAll({
      where: { inspection_id: doc.id },
      order: [['sort_order', 'ASC']],
      transaction: t,
    })
    if (!items.length) {
      await t.rollback()
      return fail(res, '检验明细为空', 400, 400)
    }
    const inputs = new Map((Array.isArray(req.body?.items) ? req.body.items : []).map((it) => [String(it.id), it]))
    const disposition = ['RETURN', 'REPLACE', 'CONCESSION'].includes(req.body?.disposition)
      ? req.body.disposition
      : 'RETURN'

    let totalPass = 0
    let totalNg = 0
    const passLines = []
    for (const item of items) {
      const input = inputs.get(String(item.id)) || {}
      const passQty = input.passQty == null ? num(item.received_qty) : Number(input.passQty)
      const ngQty = input.ngQty == null ? num(item.received_qty) - passQty : Number(input.ngQty)
      if (!Number.isFinite(passQty) || !Number.isFinite(ngQty) || passQty < 0 || ngQty < 0) {
        await t.rollback()
        return fail(res, `${item.material_name} 的合格 / 不合格数量不合法`, 400, 400)
      }
      if (round3(passQty + ngQty) !== round3(num(item.received_qty))) {
        await t.rollback()
        return fail(res, `${item.material_name} 的合格与不合格数量之和必须等于到货数量`, 400, 400)
      }
      const lineResult = ngQty > 0 ? (disposition === 'CONCESSION' ? 'CONCESSION' : 'FAIL') : 'PASS'
      await item.update(
        {
          pass_qty: round3(passQty),
          ng_qty: round3(ngQty),
          result: lineResult,
          remark: input.remark ? String(input.remark).slice(0, 500) : item.remark,
        },
        { transaction: t },
      )
      totalPass += passQty
      totalNg += ngQty
      if (passQty > 0) passLines.push({ item, passQty })
    }

    const status = totalNg === 0 ? 'PASSED' : disposition === 'CONCESSION' ? 'CONCESSION' : 'FAILED'
    await doc.update(
      {
        inspection_status: status,
        disposition: totalNg === 0 ? null : disposition,
        pass_qty: round3(totalPass),
        ng_qty: round3(totalNg),
        inspector_id: req.user.id,
        inspected_at: new Date(),
        remark: req.body?.remark !== undefined ? String(req.body.remark || '').slice(0, 500) : doc.remark,
        updated_at: new Date(),
      },
      { transaction: t },
    )

    let stockIn = null
    if (passLines.length && ['PASSED', 'CONCESSION'].includes(status)) {
      const po = await PurchaseOrder.findByPk(doc.po_id, { transaction: t })
      const seq = (await StockIn.count({ where: { po_id: doc.po_id }, transaction: t })) + 1
      const totalQty = round3(passLines.reduce((sum, line) => sum + line.passQty, 0))
      const totalAmount = round2(passLines.reduce((sum, line) => sum + line.passQty * num(line.item.unit_price), 0))
      stockIn = await StockIn.create(
        {
          project_id: doc.project_id,
          po_id: doc.po_id,
          inspection_id: doc.id,
          stock_in_code: `${po?.po_code || doc.po_id}-IN${String(seq).padStart(2, '0')}`,
          warehouse: 'MAIN',
          stock_in_status: 'DRAFT',
          total_qty: totalQty,
          total_amount: totalAmount,
          remark: `由来料检验 ${doc.inspection_code} 合格数量生成`,
          created_at: new Date(),
          updated_at: new Date(),
        },
        { transaction: t },
      )
      await StockInItem.bulkCreate(
        passLines.map(({ item, passQty }, index) => ({
          stock_in_id: stockIn.id,
          po_item_id: item.po_item_id,
          material_code: item.material_code,
          material_name: item.material_name,
          spec_model: item.spec_model,
          unit: item.unit,
          quantity: round3(passQty),
          unit_price: item.unit_price,
          amount: round2(passQty * num(item.unit_price)),
          sort_order: index + 1,
          created_at: new Date(),
        })),
        { transaction: t },
      )
    }

    await t.commit()
    const payload = serialize(await loadInspection(doc.id))
    ok(res, { inspection: payload, stockIn: stockIn ? serialize(stockIn) : null }, stockIn ? '检验完成，已生成待确认入库单' : '检验完成')
  } catch (err) {
    if (!t.finished) await t.rollback()
    next(err)
  }
})

// ---------- 入库 ----------
router.get('/:id/stock-ins', async (req, res, next) => {
  try {
    const rows = await StockIn.findAll({
      where: { project_id: req.params.id },
      order: [['id', 'DESC']],
      include: [
        { model: StockInItem, as: 'items', separate: true, order: [['sort_order', 'ASC']] },
        { model: PurchaseOrder, as: 'purchaseOrder', attributes: ['id', 'po_code', 'supplier_name'] },
        { model: IncomingInspection, as: 'inspection', attributes: ['id', 'inspection_code', 'inspection_status'] },
        { model: SysUser, as: 'confirmer', attributes: ['id', 'real_name'] },
      ],
    })
    ok(res, serialize(rows))
  } catch (err) {
    next(err)
  }
})

router.post('/:id/stock-ins/:stockInId/confirm', STOCK_CONFIRMERS, async (req, res, next) => {
  try {
    const doc = await StockIn.findOne({ where: { id: req.params.stockInId, project_id: req.params.id } })
    if (!doc) return fail(res, '入库单不存在', 404, 404)
    if (doc.stock_in_status !== 'DRAFT') return fail(res, '该入库单已处理', 409, 409)
    await doc.update({ stock_in_status: 'CONFIRMED', confirmed_by: req.user.id, confirmed_at: new Date(), updated_at: new Date() })
    ok(res, serialize(await loadStockIn(doc.id)), '入库已确认，库存已增加')
  } catch (err) {
    next(err)
  }
})

// ---------- 领料 ----------
router.get('/:id/material-issues', async (req, res, next) => {
  try {
    const rows = await MaterialIssue.findAll({
      where: { project_id: req.params.id },
      order: [['id', 'DESC']],
      include: [
        { model: MaterialIssueItem, as: 'items', separate: true, order: [['sort_order', 'ASC']] },
        { model: ProjectBom, as: 'bom', attributes: ['id', 'bom_code', 'bom_type', 'version', 'bom_status'] },
        { model: SysUser, as: 'requester', attributes: ['id', 'real_name'] },
        { model: SysUser, as: 'confirmer', attributes: ['id', 'real_name'] },
      ],
    })
    ok(res, serialize(rows))
  } catch (err) {
    next(err)
  }
})

router.post('/:id/material-issues', ISSUE_EDITORS, async (req, res, next) => {
  const t = await sequelize.transaction()
  try {
    const project = await Project.findByPk(req.params.id, { transaction: t })
    if (!project) {
      await t.rollback()
      return fail(res, '项目不存在', 404, 404)
    }
    const bomId = req.body?.bomId
    if (!bomId) {
      await t.rollback()
      return fail(res, '请选择已发布的 BOM', 400, 400)
    }
    const bom = await ProjectBom.findOne({
      where: { id: bomId, project_id: project.id, bom_status: 'RELEASED' },
      transaction: t,
    })
    if (!bom) {
      await t.rollback()
      return fail(res, 'BOM 不存在或尚未发布', 409, 409)
    }
    const bomItems = await ProjectBomItem.findAll({
      where: { bom_id: bom.id },
      order: [['sort_order', 'ASC']],
      transaction: t,
    })
    if (!bomItems.length) {
      await t.rollback()
      return fail(res, 'BOM 明细为空', 400, 400)
    }
    const inputs = new Map((Array.isArray(req.body?.items) ? req.body.items : []).map((it) => [String(it.bomItemId), it]))
    const rows = []
    for (const [index, item] of bomItems.entries()) {
      const input = inputs.get(String(item.id)) || {}
      const issuedQty = input.issuedQty == null ? num(item.quantity) : Number(input.issuedQty)
      if (!Number.isFinite(issuedQty) || issuedQty < 0) {
        await t.rollback()
        return fail(res, `${item.material_name} 的领料数量不合法`, 400, 400)
      }
      if (issuedQty === 0) continue
      rows.push({
        bom_item_id: item.id,
        material_code: item.material_code,
        material_name: item.material_name,
        spec_model: item.spec_model,
        unit: item.unit,
        required_qty: item.quantity,
        issued_qty: round3(issuedQty),
        unit_price: item.unit_price,
        amount: round2(issuedQty * num(item.unit_price)),
        sort_order: index + 1,
        created_at: new Date(),
      })
    }
    if (!rows.length) {
      await t.rollback()
      return fail(res, '请至少填写一条领料数量', 400, 400)
    }
    const seq = (await MaterialIssue.count({ where: { project_id: project.id }, transaction: t })) + 1
    const doc = await MaterialIssue.create(
      {
        project_id: project.id,
        bom_id: bom.id,
        issue_code: `${project.project_code}-MI${String(seq).padStart(2, '0')}`,
        issue_type: req.body?.issueType === 'OTHER' ? 'OTHER' : 'PRODUCTION',
        issue_status: 'DRAFT',
        requested_by: req.user.id,
        total_qty: round3(rows.reduce((sum, row) => sum + row.issued_qty, 0)),
        remark: req.body?.remark ? String(req.body.remark).slice(0, 500) : null,
        created_at: new Date(),
        updated_at: new Date(),
      },
      { transaction: t },
    )
    await MaterialIssueItem.bulkCreate(rows.map((row) => ({ ...row, issue_id: doc.id })), { transaction: t })
    await t.commit()
    ok(res, serialize(await loadIssue(doc.id)), '领料单已创建，待仓库确认出库')
  } catch (err) {
    if (!t.finished) await t.rollback()
    next(err)
  }
})

router.post('/:id/material-issues/:issueId/confirm', ISSUE_CONFIRMERS, async (req, res, next) => {
  const t = await sequelize.transaction()
  try {
    const doc = await MaterialIssue.findOne({
      where: { id: req.params.issueId, project_id: req.params.id },
      include: [{ model: MaterialIssueItem, as: 'items', order: [['sort_order', 'ASC']] }],
      transaction: t,
    })
    if (!doc) {
      await t.rollback()
      return fail(res, '领料单不存在', 404, 404)
    }
    if (doc.issue_status !== 'DRAFT') {
      await t.rollback()
      return fail(res, '该领料单已处理', 409, 409)
    }
    const inventory = await inventoryOf(doc.project_id)
    const stockMap = new Map(inventory.map((row) => [materialKey({ material_code: row.materialCode, material_name: row.materialName }), row.balanceQty]))
    const shortages = []
    for (const item of doc.items || []) {
      const available = num(stockMap.get(materialKey(item)))
      if (available < num(item.issued_qty)) {
        shortages.push(`${item.material_name} 结存 ${available}${item.unit || ''}，需领 ${num(item.issued_qty)}${item.unit || ''}`)
      }
    }
    if (shortages.length) {
      await t.rollback()
      return fail(res, `库存不足：${shortages.join('；')}`, 409, 409)
    }
    await doc.update(
      { issue_status: 'CONFIRMED', confirmed_by: req.user.id, confirmed_at: new Date(), updated_at: new Date() },
      { transaction: t },
    )
    await t.commit()
    ok(res, serialize(await loadIssue(doc.id)), '领料已确认出库，库存已扣减')
  } catch (err) {
    if (!t.finished) await t.rollback()
    next(err)
  }
})

router.post('/:id/material-issues/:issueId/cancel', ISSUE_EDITORS, async (req, res, next) => {
  try {
    const doc = await MaterialIssue.findOne({ where: { id: req.params.issueId, project_id: req.params.id } })
    if (!doc) return fail(res, '领料单不存在', 404, 404)
    if (doc.issue_status !== 'DRAFT') return fail(res, '当前状态不能取消', 409, 409)
    await doc.update({ issue_status: 'CANCELLED', updated_at: new Date() })
    ok(res, serialize(await loadIssue(doc.id)), '领料单已取消')
  } catch (err) {
    next(err)
  }
})

// ---------- 库存结存 ----------
router.get('/:id/inventory', async (req, res, next) => {
  try {
    ok(res, await inventoryOf(req.params.id))
  } catch (err) {
    next(err)
  }
})

module.exports = router
