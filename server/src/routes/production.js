const express = require('express')
const {
  sequelize,
  Project,
  ProductionNotice,
  ProductionExecution,
  OqcInspection,
  Shipment,
  CustomsDeclaration,
  SysUser,
} = require('../models')
const { ok, fail } = require('../utils/response')
const { serialize } = require('../utils/serialize')
const { requireRoles } = require('../middleware/permission')
const { ensureCustomsDeclaration, maybeCreateCustomerAcceptance, cancelCustomsForShipment, ensureArrivalRecord } = require('../services/deliveryFlow')

const router = express.Router()

const PRODUCTION_EDITORS = requireRoles('ADMIN', 'PLANNER', 'ASSEMBLER', 'DEBUGGER', 'PROJECT_ENGINEER', 'PROJECT_MANAGER')
const OQC_EDITORS = requireRoles('ADMIN', 'QUALITY')
const SHIPMENT_EDITORS = requireRoles('ADMIN', 'PLANNER', 'WAREHOUSE', 'CUSTOMS', 'PROJECT_MANAGER')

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
const round3 = (v) => Math.round(Number(v || 0) * 1000) / 1000
const pad2 = (n) => String(n).padStart(2, '0')

const loadExecution = (id) =>
  ProductionExecution.findByPk(id, {
    include: [
      { model: ProductionNotice, as: 'notice', attributes: ['id', 'notice_no', 'notice_status', 'version', 'planned_delivery_date'] },
      { model: SysUser, as: 'assemblyOwner', attributes: ['id', 'real_name'] },
      { model: SysUser, as: 'debugOwner', attributes: ['id', 'real_name'] },
      {
        model: OqcInspection,
        as: 'oqcInspections',
        separate: true,
        order: [['id', 'ASC']],
        include: [
          { model: SysUser, as: 'inspector', attributes: ['id', 'real_name'] },
          { model: Shipment, as: 'shipment', attributes: ['id', 'shipment_code', 'shipment_status', 'etd', 'ship_date'] },
        ],
      },
    ],
  })

const loadOqc = (id) =>
  OqcInspection.findByPk(id, {
    include: [
      { model: ProductionNotice, as: 'notice', attributes: ['id', 'notice_no', 'notice_status', 'planned_delivery_date'] },
      {
        model: ProductionExecution,
        as: 'execution',
        attributes: ['id', 'execution_code', 'production_status', 'assembly_qty', 'debug_result'],
      },
      { model: SysUser, as: 'inspector', attributes: ['id', 'real_name'] },
      { model: Shipment, as: 'shipment', attributes: ['id', 'shipment_code', 'shipment_status', 'etd', 'ship_date'] },
    ],
  })

const loadShipment = (id) =>
  Shipment.findByPk(id, {
    include: [
      { model: ProductionNotice, as: 'notice', attributes: ['id', 'notice_no', 'notice_status', 'planned_delivery_date'] },
      {
        model: OqcInspection,
        as: 'oqc',
        attributes: ['id', 'oqc_code', 'oqc_status', 'inspection_qty', 'pass_qty', 'ng_qty'],
      },
      { model: SysUser, as: 'confirmer', attributes: ['id', 'real_name'] },
    ],
  })

/** 生产执行单列表 */
router.get('/:id/executions', async (req, res, next) => {
  try {
    const rows = await ProductionExecution.findAll({
      where: { project_id: req.params.id },
      order: [['id', 'DESC']],
      include: [
        { model: ProductionNotice, as: 'notice', attributes: ['id', 'notice_no', 'notice_status', 'planned_delivery_date'] },
        { model: SysUser, as: 'assemblyOwner', attributes: ['id', 'real_name'] },
        { model: SysUser, as: 'debugOwner', attributes: ['id', 'real_name'] },
        {
          model: OqcInspection,
          as: 'oqcInspections',
          separate: true,
          order: [['id', 'ASC']],
          include: [
            { model: SysUser, as: 'inspector', attributes: ['id', 'real_name'] },
            { model: Shipment, as: 'shipment', attributes: ['id', 'shipment_code', 'shipment_status'] },
          ],
        },
      ],
    })
    ok(res, serialize(rows))
  } catch (err) {
    next(err)
  }
})

/** 装配 / 调试动作：start_assembly / finish_assembly / pass_debug / fail_debug */
router.post('/:id/executions/:executionId/action', PRODUCTION_EDITORS, async (req, res, next) => {
  const t = await sequelize.transaction()
  try {
    const doc = await ProductionExecution.findOne({
      where: { id: req.params.executionId, project_id: req.params.id },
      include: [{ model: ProductionNotice, as: 'notice' }],
      transaction: t,
    })
    if (!doc) {
      await t.rollback()
      return fail(res, '生产执行单不存在', 404, 404)
    }

    const action = String(req.body?.action || '')
    const patch = { updated_at: new Date() }
    let message = ''

    if (action === 'start_assembly') {
      if (doc.production_status !== 'WAITING') {
        await t.rollback()
        return fail(res, '只有待装配的执行单可以开始装配', 409, 409)
      }
      patch.production_status = 'ASSEMBLING'
      patch.assembly_start_date = dayOnly(req.body?.assemblyStart) || today()
      patch.assembly_owner_id = req.user.id
      message = '装配已开始'
    } else if (action === 'finish_assembly') {
      if (doc.production_status !== 'ASSEMBLING') {
        await t.rollback()
        return fail(res, '只有装配中的执行单可以完成装配', 409, 409)
      }
      patch.production_status = 'DEBUGGING'
      patch.assembly_end_date = dayOnly(req.body?.assemblyEnd) || today()
      patch.debug_start_date = patch.assembly_end_date
      patch.debug_owner_id = req.user.id
      patch.assembly_qty = round3(req.body?.assemblyQty ?? doc.assembly_qty)
      message = '装配已完成，进入调试'
    } else if (action === 'pass_debug') {
      if (doc.production_status !== 'DEBUGGING') {
        await t.rollback()
        return fail(res, '只有调试中的执行单可以判定调试通过', 409, 409)
      }
      patch.production_status = 'OQC'
      patch.debug_end_date = dayOnly(req.body?.debugEnd) || today()
      patch.debug_result = 'PASS'
      patch.issue_count = Number(req.body?.issueCount ?? doc.issue_count)
      if (req.body?.remark !== undefined) patch.remark = req.body.remark || null
      message = '调试已通过，转 OQC 出货检验'
    } else if (action === 'fail_debug') {
      if (doc.production_status !== 'DEBUGGING') {
        await t.rollback()
        return fail(res, '只有调试中的执行单可以判定调试不通过', 409, 409)
      }
      patch.debug_result = 'FAIL'
      patch.issue_count = Number(req.body?.issueCount ?? Number(doc.issue_count || 0) + 1)
      patch.remark = req.body?.remark || doc.remark
      message = '调试未通过，问题已登记，继续整改'
    } else {
      await t.rollback()
      return fail(res, '不支持的生产动作', 400, 400)
    }

    await doc.update(patch, { transaction: t })

    if (doc.notice && ['start_assembly', 'finish_assembly', 'pass_debug', 'fail_debug'].includes(action)) {
      if (doc.notice.notice_status === 'RELEASED') {
        await doc.notice.update({ notice_status: 'IN_PROGRESS', updated_at: new Date() }, { transaction: t })
      }
    }

    // 调试通过后自动生成 OQC 待检单（同一执行单只保留一张待检 / 有效单）
    let oqc = null
    if (action === 'pass_debug') {
      const open = await OqcInspection.findOne({
        where: { execution_id: doc.id, oqc_status: ['PENDING', 'PASSED', 'CONCESSION'] },
        transaction: t,
      })
      if (!open) {
        const count = await OqcInspection.count({ where: { notice_id: doc.notice_id }, transaction: t })
        oqc = await OqcInspection.create(
          {
            project_id: doc.project_id,
            notice_id: doc.notice_id,
            execution_id: doc.id,
            oqc_code: `${doc.notice.notice_no}-OQC${pad2(count + 1)}`,
            oqc_status: 'PENDING',
            inspection_qty: round3(doc.assembly_qty || 1),
            pass_qty: 0,
            ng_qty: 0,
            remark: '调试通过自动生成，待品质 OQC 判定',
            created_at: new Date(),
            updated_at: new Date(),
          },
          { transaction: t },
        )
        message = `${message}，已生成 ${oqc.oqc_code} 待检`
      } else {
        message = `${message}，已有 ${open.oqc_code} 待检`
      }
    }

    await t.commit()
    const data = serialize(await loadExecution(doc.id))
    ok(res, { ...data, generatedOqc: oqc ? serialize(oqc.toJSON()) : null }, message)
  } catch (err) {
    if (!t.finished) await t.rollback()
    next(err)
  }
})

/** OQC 列表 */
router.get('/:id/oqc-inspections', async (req, res, next) => {
  try {
    const rows = await OqcInspection.findAll({
      where: { project_id: req.params.id },
      order: [['id', 'DESC']],
      include: [
        { model: ProductionNotice, as: 'notice', attributes: ['id', 'notice_no', 'planned_delivery_date'] },
        { model: ProductionExecution, as: 'execution', attributes: ['id', 'execution_code', 'production_status', 'assembly_qty'] },
        { model: SysUser, as: 'inspector', attributes: ['id', 'real_name'] },
        { model: Shipment, as: 'shipment', attributes: ['id', 'shipment_code', 'shipment_status', 'etd', 'ship_date'] },
      ],
    })
    ok(res, serialize(rows))
  } catch (err) {
    next(err)
  }
})

/** 提交 OQC 判定，合格 / 让步接收后自动生成待出货单 */
router.post('/:id/oqc-inspections/:oqcId/submit', OQC_EDITORS, async (req, res, next) => {
  const t = await sequelize.transaction()
  try {
    const doc = await OqcInspection.findOne({
      where: { id: req.params.oqcId, project_id: req.params.id },
      include: [
        { model: ProductionExecution, as: 'execution' },
        { model: ProductionNotice, as: 'notice' },
      ],
      transaction: t,
    })
    if (!doc) {
      await t.rollback()
      return fail(res, 'OQC 检验单不存在', 404, 404)
    }
    if (doc.oqc_status !== 'PENDING') {
      await t.rollback()
      return fail(res, '该 OQC 单已判定', 409, 409)
    }

    const total = round3(doc.inspection_qty)
    const passQty = round3(req.body?.passQty)
    const ngQty = round3(req.body?.ngQty ?? total - passQty)
    if (passQty < 0 || ngQty < 0 || round3(passQty + ngQty) !== total) {
      await t.rollback()
      return fail(res, `合格数量与不合格数量之和须等于送检数量 ${total}`, 400, 400)
    }

    const disposition = req.body?.disposition || null
    const status = ngQty === 0 ? 'PASSED' : disposition === 'CONCESSION' ? 'CONCESSION' : 'FAILED'

    await doc.update(
      {
        pass_qty: passQty,
        ng_qty: ngQty,
        oqc_status: status,
        disposition,
        inspector_id: req.user.id,
        inspected_at: new Date(),
        remark: req.body?.remark !== undefined ? req.body.remark || null : doc.remark,
        updated_at: new Date(),
      },
      { transaction: t },
    )

    let shipment = null
    let message = status === 'PASSED' ? 'OQC 检验合格' : status === 'CONCESSION' ? 'OQC 让步接收' : 'OQC 检验不合格'

    if (status === 'PASSED' || status === 'CONCESSION') {
      if (passQty > 0) {
        const count = await Shipment.count({ where: { notice_id: doc.notice_id }, transaction: t })
        shipment = await Shipment.create(
          {
            project_id: doc.project_id,
            notice_id: doc.notice_id,
            oqc_id: doc.id,
            shipment_code: `${doc.notice.notice_no}-SH${pad2(count + 1)}`,
            shipment_status: 'DRAFT',
            packing_qty: passQty,
            package_count: 1,
            destination: req.body?.destination || '客户指定收货地',
            carrier: req.body?.carrier || null,
            etd: doc.notice.planned_delivery_date || null,
            remark: 'OQC 合格自动生成，待仓库 / 关务确认出货',
            created_at: new Date(),
            updated_at: new Date(),
          },
          { transaction: t },
        )
        const declaration = await ensureCustomsDeclaration(shipment, { transaction: t })
        await doc.execution.update(
          { production_status: 'READY', debug_result: 'PASS', updated_at: new Date() },
          { transaction: t },
        )
        message = `${message}，已生成待出货单 ${shipment.shipment_code}${
          declaration ? ` 与报关单 ${declaration.declaration_code}` : ''
        }`
      } else {
        await doc.execution.update(
          { production_status: 'DEBUGGING', debug_result: 'FAIL', updated_at: new Date() },
          { transaction: t },
        )
        message = `${message}，但合格数量为 0，退回整改`
      }
    } else {
      await doc.execution.update(
        { production_status: 'DEBUGGING', debug_result: 'FAIL', updated_at: new Date() },
        { transaction: t },
      )
      message = `${message}，已退回调试整改`
    }

    await t.commit()
    ok(
      res,
      {
        inspection: serialize(await loadOqc(doc.id)),
        generatedShipment: shipment ? serialize(await loadShipment(shipment.id)) : null,
      },
      message,
    )
  } catch (err) {
    if (!t.finished) await t.rollback()
    next(err)
  }
})

/** 出货单列表 */
router.get('/:id/shipments', async (req, res, next) => {
  try {
    const rows = await Shipment.findAll({
      where: { project_id: req.params.id },
      order: [['id', 'DESC']],
      include: [
        { model: ProductionNotice, as: 'notice', attributes: ['id', 'notice_no', 'planned_delivery_date'] },
        { model: OqcInspection, as: 'oqc', attributes: ['id', 'oqc_code', 'oqc_status', 'pass_qty'] },
        { model: SysUser, as: 'confirmer', attributes: ['id', 'real_name'] },
      ],
    })
    ok(res, serialize(rows))
  } catch (err) {
    next(err)
  }
})

/** 确认出货：回写执行单 SHIPPED、通知单 COMPLETED */
router.post('/:id/shipments/:shipmentId/confirm', SHIPMENT_EDITORS, async (req, res, next) => {
  const t = await sequelize.transaction()
  try {
    const doc = await Shipment.findOne({
      where: { id: req.params.shipmentId, project_id: req.params.id },
      include: [
        { model: ProductionNotice, as: 'notice' },
        { model: OqcInspection, as: 'oqc', include: [{ model: ProductionExecution, as: 'execution' }] },
      ],
      transaction: t,
    })
    if (!doc) {
      await t.rollback()
      return fail(res, '出货单不存在', 404, 404)
    }
    if (doc.shipment_status !== 'DRAFT') {
      await t.rollback()
      return fail(res, '该出货单已处理', 409, 409)
    }

    const shipDate = dayOnly(req.body?.shipDate) || today()
    await doc.update(
      {
        shipment_status: 'SHIPPED',
        ship_date: shipDate,
        package_count: Number(req.body?.packageCount ?? doc.package_count),
        gross_weight: req.body?.grossWeight !== undefined ? req.body.grossWeight : doc.gross_weight,
        destination: req.body?.destination !== undefined ? req.body.destination || null : doc.destination,
        carrier: req.body?.carrier !== undefined ? req.body.carrier || null : doc.carrier,
        tracking_no: req.body?.trackingNo !== undefined ? req.body.trackingNo || null : doc.tracking_no,
        etd: req.body?.etd !== undefined ? dayOnly(req.body.etd) : doc.etd,
        confirmed_by: req.user.id,
        confirmed_at: new Date(),
        remark: req.body?.remark !== undefined ? req.body.remark || null : doc.remark,
        updated_at: new Date(),
      },
      { transaction: t },
    )

    let acceptance = null
    const arrival = await ensureArrivalRecord(doc, { transaction: t })
    const declaration = await CustomsDeclaration.findOne({ where: { shipment_id: doc.id }, transaction: t })
    if (declaration) acceptance = await maybeCreateCustomerAcceptance(declaration, { transaction: t })

    if (doc.oqc?.execution) {
      await doc.oqc.execution.update({ production_status: 'SHIPPED', updated_at: new Date() }, { transaction: t })
    }
    if (doc.notice) {
      await doc.notice.update({ notice_status: 'COMPLETED', updated_at: new Date() }, { transaction: t })
    }

    await t.commit()
    const message = `出货已确认，项目通知单已完成${arrival ? `，已生成到货记录 ${arrival.arrival_code}` : ''}${
      acceptance ? `，已生成客户签收单 ${acceptance.acceptance_code}` : ''
    }`
    ok(res, serialize(await loadShipment(doc.id)), message)
  } catch (err) {
    if (!t.finished) await t.rollback()
    next(err)
  }
})

/** 取消出货单（仅待出货） */
router.post('/:id/shipments/:shipmentId/cancel', SHIPMENT_EDITORS, async (req, res, next) => {
  try {
    const doc = await Shipment.findOne({ where: { id: req.params.shipmentId, project_id: req.params.id } })
    if (!doc) return fail(res, '出货单不存在', 404, 404)
    if (doc.shipment_status !== 'DRAFT') return fail(res, '该出货单已处理', 409, 409)
    await doc.update({ shipment_status: 'CANCELLED', remark: req.body?.remark || doc.remark, updated_at: new Date() })
    await cancelCustomsForShipment(doc.id)
    ok(res, serialize(await loadShipment(doc.id)), '出货单已取消')
  } catch (err) {
    next(err)
  }
})

module.exports = router
