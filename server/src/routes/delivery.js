const express = require('express')
const { sequelize, CustomsDeclaration, CustomsDocument, CustomerAcceptance, Shipment, ProductionNotice, SysUser, CustomerUser, Project } = require('../models')
const { ok, fail } = require('../utils/response')
const { serialize } = require('../utils/serialize')
const { requireRoles } = require('../middleware/permission')
const { maybeCreateCustomerAcceptance } = require('../services/deliveryFlow')

const router = express.Router()

const CUSTOMS_EDITORS = requireRoles('ADMIN', 'PLANNER', 'CUSTOMS', 'PROJECT_MANAGER')
const ACCEPTANCE_EDITORS = requireRoles('ADMIN', 'CUSTOMER', 'PROJECT_ENGINEER', 'PROJECT_MANAGER')

/**
 * 客户账号只能查看、签收与自己所属客户关联的项目验收单；
 * 内部账号沿用项目菜单鉴权，不受此限制。
 */
async function assertProjectCustomerAccess(req, projectId) {
  const roles = req.user?.roles || []
  const isCustomer = roles.some((role) => (role.roleCode || role.role_code) === 'CUSTOMER')
  if (!isCustomer) return true
  const project = await Project.findOne({ where: { id: projectId }, attributes: ['customer_id'] })
  if (!project?.customer_id) return false
  const link = await CustomerUser.findOne({
    where: { user_id: req.user.id, customer_id: project.customer_id, status: 1 },
  })
  return Boolean(link)
}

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
const amount2 = (v) => Math.round(Number(v || 0) * 100) / 100
const qty3 = (v) => Math.round(Number(v || 0) * 1000) / 1000

const loadCustoms = (id) =>
  CustomsDeclaration.findByPk(id, {
    include: [
      { model: Shipment, as: 'shipment', attributes: ['id', 'shipment_code', 'shipment_status', 'packing_qty', 'ship_date', 'etd', 'destination'] },
      { model: ProductionNotice, as: 'notice', attributes: ['id', 'notice_no', 'notice_status'] },
      { model: SysUser, as: 'submitter', attributes: ['id', 'real_name'] },
      { model: SysUser, as: 'releaser', attributes: ['id', 'real_name'] },
      {
        model: CustomsDocument,
        as: 'documents',
        separate: true,
        order: [['sort_order', 'ASC']],
        include: [{ model: SysUser, as: 'readyUser', attributes: ['id', 'real_name'] }],
      },
    ],
  })

const loadAcceptance = (id) =>
  CustomerAcceptance.findByPk(id, {
    include: [
      { model: Shipment, as: 'shipment', attributes: ['id', 'shipment_code', 'shipment_status', 'packing_qty', 'ship_date', 'destination', 'carrier'] },
      { model: ProductionNotice, as: 'notice', attributes: ['id', 'notice_no'] },
      { model: SysUser, as: 'signer', attributes: ['id', 'real_name'] },
    ],
  })

/** 报关单列表 */
router.get('/:id/customs-declarations', async (req, res, next) => {
  try {
    const rows = await CustomsDeclaration.findAll({
      where: { project_id: req.params.id },
      order: [['id', 'DESC']],
      include: [
        { model: Shipment, as: 'shipment', attributes: ['id', 'shipment_code', 'shipment_status', 'packing_qty', 'ship_date', 'etd', 'destination'] },
        { model: ProductionNotice, as: 'notice', attributes: ['id', 'notice_no'] },
        { model: SysUser, as: 'submitter', attributes: ['id', 'real_name'] },
        { model: SysUser, as: 'releaser', attributes: ['id', 'real_name'] },
        {
          model: CustomsDocument,
          as: 'documents',
          separate: true,
          order: [['sort_order', 'ASC']],
          include: [{ model: SysUser, as: 'readyUser', attributes: ['id', 'real_name'] }],
        },
      ],
    })
    ok(res, serialize(rows))
  } catch (err) {
    next(err)
  }
})

/** 维护报关信息（仅草稿） */
router.put('/:id/customs-declarations/:declarationId', CUSTOMS_EDITORS, async (req, res, next) => {
  try {
    const doc = await CustomsDeclaration.findOne({ where: { id: req.params.declarationId, project_id: req.params.id } })
    if (!doc) return fail(res, '报关单不存在', 404, 404)
    if (doc.customs_status !== 'DRAFT') return fail(res, '只有草稿状态的报关单可以修改', 409, 409)
    const body = req.body || {}
    await doc.update(
      {
        customs_type: body.customsType || doc.customs_type,
        customs_broker: body.customsBroker !== undefined ? body.customsBroker || null : doc.customs_broker,
        port_name: body.portName !== undefined ? body.portName || null : doc.port_name,
        invoice_no: body.invoiceNo !== undefined ? body.invoiceNo || null : doc.invoice_no,
        currency: body.currency || doc.currency,
        amount: body.amount !== undefined ? amount2(body.amount) : doc.amount,
        remark: body.remark !== undefined ? body.remark || null : doc.remark,
        updated_at: new Date(),
      },
    )
    ok(res, serialize(await loadCustoms(doc.id)), '报关信息已保存')
  } catch (err) {
    next(err)
  }
})

/** 单证状态：待补 / 就绪 / 免交 */
router.post('/:id/customs-declarations/:declarationId/documents/:documentId/status', CUSTOMS_EDITORS, async (req, res, next) => {
  try {
    const declaration = await CustomsDeclaration.findOne({ where: { id: req.params.declarationId, project_id: req.params.id } })
    if (!declaration) return fail(res, '报关单不存在', 404, 404)
    if (declaration.customs_status !== 'DRAFT') return fail(res, '只有草稿状态的报关单可以准备单证', 409, 409)
    const doc = await CustomsDocument.findOne({
      where: { id: req.params.documentId, declaration_id: declaration.id },
    })
    if (!doc) return fail(res, '报关单证不存在', 404, 404)
    const status = String(req.body?.status || '')
    if (!['PENDING', 'READY', 'WAIVED'].includes(status)) return fail(res, '不支持的单证状态', 400, 400)
    await doc.update({
      doc_status: status,
      ready_by: status === 'PENDING' ? null : req.user.id,
      ready_at: status === 'PENDING' ? null : new Date(),
      remark: req.body?.remark !== undefined ? req.body.remark || null : doc.remark,
      updated_at: new Date(),
    })
    ok(res, serialize(await loadCustoms(declaration.id)), `${doc.doc_name}已置为${{ PENDING: '待补', READY: '就绪', WAIVED: '免交' }[status]}`)
  } catch (err) {
    next(err)
  }
})

/** 提交报关：所有单证需就绪或免交 */
router.post('/:id/customs-declarations/:declarationId/submit', CUSTOMS_EDITORS, async (req, res, next) => {
  try {
    const doc = await CustomsDeclaration.findOne({ where: { id: req.params.declarationId, project_id: req.params.id } })
    if (!doc) return fail(res, '报关单不存在', 404, 404)
    if (doc.customs_status !== 'DRAFT') return fail(res, '只有草稿状态的报关单可以提交', 409, 409)
    const docs = await CustomsDocument.findAll({ where: { declaration_id: doc.id }, order: [['sort_order', 'ASC']] })
    if (!docs.length) return fail(res, '报关单还没有单证清单', 400, 400)
    const pending = docs.filter((d) => !['READY', 'WAIVED'].includes(d.doc_status))
    if (pending.length) {
      return fail(res, `还有 ${pending.length} 项单证未就绪：${pending.map((d) => d.doc_name).join('、')}`, 409, 409)
    }
    await doc.update({
      customs_status: 'SUBMITTED',
      declaration_date: dayOnly(req.body?.declarationDate) || doc.declaration_date || today(),
      submitted_by: req.user.id,
      submitted_at: new Date(),
      remark: req.body?.remark !== undefined ? req.body.remark || null : doc.remark,
      updated_at: new Date(),
    })
    ok(res, serialize(await loadCustoms(doc.id)), '报关单已提交')
  } catch (err) {
    next(err)
  }
})

/** 海关放行，出货已确认时自动生成客户签收待办 */
router.post('/:id/customs-declarations/:declarationId/release', CUSTOMS_EDITORS, async (req, res, next) => {
  const t = await sequelize.transaction()
  try {
    const doc = await CustomsDeclaration.findOne({
      where: { id: req.params.declarationId, project_id: req.params.id },
      transaction: t,
    })
    if (!doc) {
      await t.rollback()
      return fail(res, '报关单不存在', 404, 404)
    }
    if (doc.customs_status !== 'SUBMITTED') {
      await t.rollback()
      return fail(res, '只有已提交的报关单可以放行', 409, 409)
    }
    await doc.update(
      {
        customs_status: 'RELEASED',
        release_date: dayOnly(req.body?.releaseDate) || today(),
        released_by: req.user.id,
        released_at: new Date(),
        updated_at: new Date(),
      },
      { transaction: t },
    )
    const acceptance = await maybeCreateCustomerAcceptance(doc, { transaction: t })
    await t.commit()
    const message = `报关已放行${acceptance ? `，已生成客户签收单 ${acceptance.acceptance_code}` : ''}`
    ok(res, { declaration: serialize(await loadCustoms(doc.id)), generatedAcceptance: acceptance ? serialize(await loadAcceptance(acceptance.id)) : null }, message)
  } catch (err) {
    if (!t.finished) await t.rollback()
    next(err)
  }
})

/** 无需报关（免报关） */
router.post('/:id/customs-declarations/:declarationId/exempt', CUSTOMS_EDITORS, async (req, res, next) => {
  const t = await sequelize.transaction()
  try {
    const doc = await CustomsDeclaration.findOne({
      where: { id: req.params.declarationId, project_id: req.params.id },
      transaction: t,
    })
    if (!doc) {
      await t.rollback()
      return fail(res, '报关单不存在', 404, 404)
    }
    if (!['DRAFT', 'SUBMITTED'].includes(doc.customs_status)) {
      await t.rollback()
      return fail(res, '当前状态不能转为免报关', 409, 409)
    }
    await doc.update(
      {
        customs_type: 'EXEMPT',
        customs_status: 'EXEMPT',
        release_date: dayOnly(req.body?.releaseDate) || today(),
        released_by: req.user.id,
        released_at: new Date(),
        remark: req.body?.remark || '无需报关，按国内运输交付',
        updated_at: new Date(),
      },
      { transaction: t },
    )
    const acceptance = await maybeCreateCustomerAcceptance(doc, { transaction: t })
    await t.commit()
    const message = `已标记无需报关${acceptance ? `，并生成客户签收单 ${acceptance.acceptance_code}` : ''}`
    ok(res, { declaration: serialize(await loadCustoms(doc.id)), generatedAcceptance: acceptance ? serialize(await loadAcceptance(acceptance.id)) : null }, message)
  } catch (err) {
    if (!t.finished) await t.rollback()
    next(err)
  }
})

/** 客户签收列表 */
router.get('/:id/customer-acceptances', async (req, res, next) => {
  try {
    if (!(await assertProjectCustomerAccess(req, req.params.id))) {
      return fail(res, '当前客户账号无权查看该项目验收单', 403, 403)
    }
    const rows = await CustomerAcceptance.findAll({
      where: { project_id: req.params.id },
      order: [['id', 'DESC']],
      include: [
        { model: Shipment, as: 'shipment', attributes: ['id', 'shipment_code', 'shipment_status', 'packing_qty', 'ship_date', 'destination', 'carrier'] },
        { model: ProductionNotice, as: 'notice', attributes: ['id', 'notice_no'] },
        { model: SysUser, as: 'signer', attributes: ['id', 'real_name'] },
      ],
    })
    ok(res, serialize(rows))
  } catch (err) {
    next(err)
  }
})

/** 客户签收登记：ACCEPTED / CONDITIONAL / REJECTED */
router.post('/:id/customer-acceptances/:acceptanceId/sign', ACCEPTANCE_EDITORS, async (req, res, next) => {
  try {
    if (!(await assertProjectCustomerAccess(req, req.params.id))) {
      return fail(res, '当前客户账号无权签收该项目验收单', 403, 403)
    }
    const doc = await CustomerAcceptance.findOne({
      where: { id: req.params.acceptanceId, project_id: req.params.id },
      include: [{ model: Shipment, as: 'shipment' }],
    })
    if (!doc) return fail(res, '客户签收单不存在', 404, 404)
    if (doc.acceptance_status !== 'PENDING') return fail(res, '该签收单已登记', 409, 409)
    if (!doc.shipment || doc.shipment.shipment_status !== 'SHIPPED') {
      return fail(res, '出货尚未确认，不能登记客户签收', 409, 409)
    }
    const result = String(req.body?.result || '')
    if (!['ACCEPTED', 'CONDITIONAL', 'REJECTED'].includes(result)) return fail(res, '不支持的签收结论', 400, 400)
    if (result === 'REJECTED' && !String(req.body?.remark || '').trim()) {
      return fail(res, '拒收必须填写原因', 400, 400)
    }
    const acceptedQty = qty3(req.body?.acceptedQty ?? doc.shipment.packing_qty)
    if (acceptedQty < 0 || acceptedQty > Number(doc.shipment.packing_qty)) {
      return fail(res, `签收数量须在 0 到 ${Number(doc.shipment.packing_qty)} 之间`, 400, 400)
    }
    const issueCountRaw = req.body?.issueCount
    const issueCount = Number(issueCountRaw ?? (result === 'REJECTED' ? 1 : 0))
    if (!Number.isInteger(issueCount) || issueCount < 0) return fail(res, '问题数须为非负整数', 400, 400)

    await doc.update({
      acceptance_status: result,
      accepted_qty: acceptedQty,
      arrival_date: dayOnly(req.body?.arrivalDate) || doc.arrival_date,
      sign_date: dayOnly(req.body?.signDate) || today(),
      signer_name: req.body?.signerName || req.user.real_name || req.user.username,
      signer_title: req.body?.signerTitle || null,
      issue_count: issueCount,
      signed_by: req.user.id,
      signed_at: new Date(),
      remark: req.body?.remark !== undefined ? req.body.remark || null : doc.remark,
      updated_at: new Date(),
    })
    const label = { ACCEPTED: '客户已签收', CONDITIONAL: '客户有条件接收', REJECTED: '客户拒收' }[result]
    ok(res, serialize(await loadAcceptance(doc.id)), label)
  } catch (err) {
    next(err)
  }
})

module.exports = router
