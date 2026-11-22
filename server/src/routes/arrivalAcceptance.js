const express = require('express')
const { Op } = require('sequelize')
const {
  sequelize,
  Project,
  Shipment,
  ProductionNotice,
  SysUser,
  ArrivalRecord,
  AcceptanceBatch,
} = require('../models')
const { ok, fail } = require('../utils/response')
const { serialize } = require('../utils/serialize')
const { requireRoles } = require('../middleware/permission')

const router = express.Router()

const ARRIVAL_EDITORS = requireRoles(
  'ADMIN',
  'AFTERSALES',
  'PROJECT_ENGINEER',
  'SOFTWARE_ENGINEER',
  'TEST_ENGINEER',
  'PROJECT_MANAGER',
)
const BATCH_EDITORS = requireRoles('ADMIN', 'PROJECT_ENGINEER', 'PROJECT_MANAGER')

const pad2 = (n) => String(n).padStart(2, '0')
const today = () => {
  const d = new Date()
  return `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`
}
const dayOnly = (v) => {
  if (!v) return null
  if (typeof v === 'string') return v.slice(0, 10)
  const d = new Date(v)
  return `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`
}
const qty3 = (v) => Math.round(Number(v || 0) * 1000) / 1000

const loadArrival = (id) =>
  ArrivalRecord.findByPk(id, {
    include: [
      { model: Shipment, as: 'shipment', attributes: ['id', 'shipment_code', 'shipment_status', 'packing_qty', 'ship_date', 'destination', 'carrier'] },
      { model: ProductionNotice, as: 'notice', attributes: ['id', 'notice_no'] },
      { model: SysUser, as: 'siteOwner', attributes: ['id', 'real_name'] },
      { model: SysUser, as: 'completer', attributes: ['id', 'real_name'] },
    ],
  })

const loadBatch = (id) =>
  AcceptanceBatch.findByPk(id, {
    include: [
      { model: Shipment, as: 'shipment', attributes: ['id', 'shipment_code', 'shipment_status', 'packing_qty', 'ship_date', 'destination'] },
      { model: ProductionNotice, as: 'notice', attributes: ['id', 'notice_no'] },
      { model: SysUser, as: 'creator', attributes: ['id', 'real_name'] },
      { model: SysUser, as: 'confirmer', attributes: ['id', 'real_name'] },
    ],
  })

/** 到货现场调试列表 */
router.get('/:id/arrival-records', async (req, res, next) => {
  try {
    const rows = await ArrivalRecord.findAll({
      where: { project_id: req.params.id },
      order: [['id', 'DESC']],
      include: [
        { model: Shipment, as: 'shipment', attributes: ['id', 'shipment_code', 'shipment_status', 'packing_qty', 'ship_date', 'destination', 'carrier'] },
        { model: ProductionNotice, as: 'notice', attributes: ['id', 'notice_no'] },
        { model: SysUser, as: 'siteOwner', attributes: ['id', 'real_name'] },
        { model: SysUser, as: 'completer', attributes: ['id', 'real_name'] },
      ],
    })
    ok(res, serialize(rows))
  } catch (err) {
    next(err)
  }
})

/** 到货 / 开始调试 / 调试完成 */
router.post('/:id/arrival-records/:arrivalId/action', ARRIVAL_EDITORS, async (req, res, next) => {
  try {
    const record = await ArrivalRecord.findOne({
      where: { id: req.params.arrivalId, project_id: req.params.id },
      include: [{ model: Shipment, as: 'shipment' }],
    })
    if (!record) return fail(res, '到货记录不存在', 404, 404)

    const action = String(req.body?.action || '')
    const body = req.body || {}
    const patch = { updated_at: new Date() }

    if (action === 'arrive') {
      if (!['PENDING', 'EXCEPTION'].includes(record.arrival_status)) {
        return fail(res, '当前状态不能登记到货', 409, 409)
      }
      const arrivalDate = dayOnly(body.arrivalDate)
      if (!arrivalDate) return fail(res, '请选择实际到货日期', 400, 400)
      const checkResult = String(body.checkResult || 'PASS')
      if (!['PASS', 'FAIL'].includes(checkResult)) return fail(res, '开箱检查结论不合法', 400, 400)
      const arrivalQty = qty3(body.arrivalQty ?? record.arrival_qty)
      const packingQty = Number(record.shipment?.packing_qty || 0)
      if (arrivalQty <= 0 || (packingQty > 0 && arrivalQty > packingQty)) {
        return fail(res, `到货数量须在 0 到 ${packingQty} 之间`, 400, 400)
      }
      if (body.siteOwnerId) {
        const owner = await SysUser.findByPk(body.siteOwnerId)
        if (!owner) return fail(res, '现场负责人不存在', 404, 404)
      }
      Object.assign(patch, {
        arrival_status: checkResult === 'PASS' ? 'ARRIVED' : 'EXCEPTION',
        arrival_date: arrivalDate,
        arrival_qty: arrivalQty,
        check_result: checkResult,
        site_owner_id: body.siteOwnerId || record.site_owner_id || null,
        debug_result: checkResult === 'PASS' ? record.debug_result : 'FAIL',
        remark: body.remark !== undefined ? body.remark || null : record.remark,
      })
    } else if (action === 'start_debug') {
      if (!['ARRIVED', 'EXCEPTION'].includes(record.arrival_status)) {
        return fail(res, '只有已到货或异常状态可以开始现场调试', 409, 409)
      }
      Object.assign(patch, {
        arrival_status: 'DEBUGGING',
        debug_start_date: dayOnly(body.debugStartDate) || today(),
        debug_result: 'PENDING',
        site_owner_id: body.siteOwnerId || record.site_owner_id || null,
        remark: body.remark !== undefined ? body.remark || null : record.remark,
      })
    } else if (action === 'finish_debug') {
      if (!['DEBUGGING', 'EXCEPTION'].includes(record.arrival_status)) {
        return fail(res, '只有调试中或异常状态可以登记调试结果', 409, 409)
      }
      const debugEndDate = dayOnly(body.debugEndDate)
      if (!debugEndDate) return fail(res, '请选择调试结束日期', 400, 400)
      const debugResult = String(body.debugResult || '')
      if (!['PASS', 'FAIL'].includes(debugResult)) return fail(res, '现场调试结论不合法', 400, 400)
      const issueCount = Number(body.issueCount ?? 0)
      if (!Number.isInteger(issueCount) || issueCount < 0) return fail(res, '遗留问题数须为非负整数', 400, 400)
      if (debugResult === 'FAIL' && !String(body.remark || '').trim()) {
        return fail(res, '调试不通过必须填写异常说明', 400, 400)
      }
      Object.assign(patch, {
        arrival_status: debugResult === 'PASS' ? 'COMPLETED' : 'EXCEPTION',
        debug_end_date: debugEndDate,
        debug_result: debugResult,
        issue_count: issueCount,
        report_no: body.reportNo !== undefined ? body.reportNo || null : record.report_no,
        completed_by: req.user.id,
        completed_at: new Date(),
        remark: body.remark !== undefined ? body.remark || null : record.remark,
      })
    } else {
      return fail(res, '不支持的操作', 400, 400)
    }

    await record.update(patch)
    const label = { arrive: '到货已登记', start_debug: '现场调试已开始', finish_debug: '现场调试已登记' }[action]
    ok(res, serialize(await loadArrival(record.id)), label)
  } catch (err) {
    next(err)
  }
})

/** 正式验收批次列表 */
router.get('/:id/acceptance-batches', async (req, res, next) => {
  try {
    const rows = await AcceptanceBatch.findAll({
      where: { project_id: req.params.id },
      order: [['id', 'DESC']],
      include: [
        { model: Shipment, as: 'shipment', attributes: ['id', 'shipment_code', 'shipment_status', 'packing_qty', 'ship_date', 'destination'] },
        { model: ProductionNotice, as: 'notice', attributes: ['id', 'notice_no'] },
        { model: SysUser, as: 'creator', attributes: ['id', 'real_name'] },
        { model: SysUser, as: 'confirmer', attributes: ['id', 'real_name'] },
      ],
    })
    ok(res, serialize(rows))
  } catch (err) {
    next(err)
  }
})

/** 新建验收批次 */
router.post('/:id/acceptance-batches', BATCH_EDITORS, async (req, res, next) => {
  const t = await sequelize.transaction()
  try {
    const project = await Project.findByPk(req.params.id, { transaction: t })
    if (!project) {
      await t.rollback()
      return fail(res, '项目不存在', 404, 404)
    }
    let shipment = null
    if (req.body?.shipmentId) {
      shipment = await Shipment.findOne({
        where: { id: req.body.shipmentId, project_id: project.id, shipment_status: 'SHIPPED' },
        transaction: t,
      })
    } else {
      shipment = await Shipment.findOne({
        where: { project_id: project.id, shipment_status: 'SHIPPED' },
        order: [['id', 'DESC']],
        transaction: t,
      })
    }
    if (!shipment) {
      await t.rollback()
      return fail(res, '项目还没有已确认出货的出货单，不能建立验收批次', 409, 409)
    }

    const batchType = String(req.body?.batchType || 'FINAL')
    if (!['PRE', 'FINAL', 'REWORK'].includes(batchType)) {
      await t.rollback()
      return fail(res, '验收批次类型不合法', 400, 400)
    }
    const qty = qty3(req.body?.acceptanceQty ?? shipment.packing_qty ?? 1)
    if (qty <= 0 || qty > Number(shipment.packing_qty || qty)) {
      await t.rollback()
      return fail(res, `验收数量须在 0 到 ${Number(shipment.packing_qty || qty)} 之间`, 400, 400)
    }

    const prefix = `${project.project_code}-AB`
    const last = await AcceptanceBatch.findOne({
      where: { batch_code: { [Op.like]: `${prefix}%` } },
      order: [['batch_code', 'DESC']],
      transaction: t,
    })
    const seq = last ? Number(String(last.batch_code).slice(prefix.length)) + 1 : 1

    const batch = await AcceptanceBatch.create(
      {
        project_id: project.id,
        notice_id: shipment.notice_id,
        shipment_id: shipment.id,
        batch_code: `${prefix}${pad2(seq)}`,
        batch_type: batchType,
        batch_status: 'PENDING',
        planned_date: dayOnly(req.body?.plannedDate),
        acceptance_qty: qty,
        created_by: req.user.id,
        remark: req.body?.remark || '待与客户确认验收安排',
        created_at: new Date(),
        updated_at: new Date(),
      },
      { transaction: t },
    )
    await t.commit()
    ok(res, serialize(await loadBatch(batch.id)), '验收批次已建立')
  } catch (err) {
    if (!t.finished) await t.rollback()
    next(err)
  }
})

/** 修改验收安排（仅待验收） */
router.put('/:id/acceptance-batches/:batchId', BATCH_EDITORS, async (req, res, next) => {
  try {
    const batch = await AcceptanceBatch.findOne({ where: { id: req.params.batchId, project_id: req.params.id } })
    if (!batch) return fail(res, '验收批次不存在', 404, 404)
    if (batch.batch_status !== 'PENDING') return fail(res, '只有待验收批次可以修改', 409, 409)
    const batchType = req.body?.batchType || batch.batch_type
    if (!['PRE', 'FINAL', 'REWORK'].includes(batchType)) return fail(res, '验收批次类型不合法', 400, 400)
    const qty = qty3(req.body?.acceptanceQty ?? batch.acceptance_qty)
    if (qty <= 0) return fail(res, '验收数量必须大于 0', 400, 400)
    await batch.update({
      batch_type: batchType,
      planned_date: req.body?.plannedDate !== undefined ? dayOnly(req.body.plannedDate) : batch.planned_date,
      acceptance_qty: qty,
      remark: req.body?.remark !== undefined ? req.body.remark || null : batch.remark,
      updated_at: new Date(),
    })
    ok(res, serialize(await loadBatch(batch.id)), '验收安排已保存')
  } catch (err) {
    next(err)
  }
})

/** 登记正式验收结果 */
router.post('/:id/acceptance-batches/:batchId/confirm', BATCH_EDITORS, async (req, res, next) => {
  try {
    const batch = await AcceptanceBatch.findOne({ where: { id: req.params.batchId, project_id: req.params.id } })
    if (!batch) return fail(res, '验收批次不存在', 404, 404)
    if (batch.batch_status !== 'PENDING') return fail(res, '该批次已登记结果', 409, 409)
    const result = String(req.body?.result || '')
    if (!['PASSED', 'FAILED'].includes(result)) return fail(res, '验收结论不合法', 400, 400)
    const actualDate = dayOnly(req.body?.actualDate) || today()
    const signer = String(req.body?.customerSigner || '').trim()
    if (!signer) return fail(res, '请填写客户验收人', 400, 400)
    const issueCount = Number(req.body?.issueCount ?? 0)
    if (!Number.isInteger(issueCount) || issueCount < 0) return fail(res, '遗留问题数须为非负整数', 400, 400)
    const summary = String(req.body?.resultSummary || '').trim()
    if (result === 'FAILED' && !summary) return fail(res, '验收不通过必须填写整改要求', 400, 400)

    await batch.update({
      batch_status: result,
      actual_date: actualDate,
      customer_signer: signer,
      customer_title: req.body?.customerTitle || null,
      issue_count: issueCount,
      report_no: req.body?.reportNo || null,
      result_summary: summary || (result === 'PASSED' ? '客户验收通过' : null),
      confirmed_by: req.user.id,
      confirmed_at: new Date(),
      remark: req.body?.remark !== undefined ? req.body.remark || null : batch.remark,
      updated_at: new Date(),
    })
    ok(res, serialize(await loadBatch(batch.id)), result === 'PASSED' ? '验收已通过' : '验收不通过，已记录整改要求')
  } catch (err) {
    next(err)
  }
})

/** 取消验收批次 */
router.post('/:id/acceptance-batches/:batchId/cancel', BATCH_EDITORS, async (req, res, next) => {
  try {
    const batch = await AcceptanceBatch.findOne({ where: { id: req.params.batchId, project_id: req.params.id } })
    if (!batch) return fail(res, '验收批次不存在', 404, 404)
    if (batch.batch_status !== 'PENDING') return fail(res, '只有待验收批次可以取消', 409, 409)
    await batch.update({
      batch_status: 'CANCELLED',
      remark: req.body?.remark || batch.remark,
      updated_at: new Date(),
    })
    ok(res, serialize(await loadBatch(batch.id)), '验收批次已取消')
  } catch (err) {
    next(err)
  }
})

module.exports = router
