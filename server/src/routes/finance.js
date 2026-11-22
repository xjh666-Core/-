const express = require('express')
const { Op } = require('sequelize')
const { sequelize, Project, AcceptanceBatch, ProjectInvoice, PaymentReceipt, SysUser } = require('../models')
const { ok, fail } = require('../utils/response')
const { serialize } = require('../utils/serialize')
const { requireRoles } = require('../middleware/permission')

const router = express.Router()

const INVOICE_EDITORS = requireRoles('ADMIN', 'SALES', 'FINANCE', 'PROJECT_ENGINEER', 'PROJECT_MANAGER')
const PAYMENT_EDITORS = requireRoles('ADMIN', 'FINANCE', 'PROJECT_ENGINEER', 'PROJECT_MANAGER')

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
const taxParts = (amount, rate) => {
  const total = amount2(amount)
  const r = Number(rate || 0)
  const net = amount2(total / (1 + r / 100))
  return { total, net, tax: amount2(total - net) }
}

const loadInvoice = (id) =>
  ProjectInvoice.findByPk(id, {
    include: [
      { model: AcceptanceBatch, as: 'batch', attributes: ['id', 'batch_code', 'batch_type', 'batch_status', 'actual_date'] },
      { model: SysUser, as: 'creator', attributes: ['id', 'real_name'] },
      { model: SysUser, as: 'issuer', attributes: ['id', 'real_name'] },
      {
        model: PaymentReceipt,
        as: 'receipts',
        separate: true,
        where: { receipt_status: 'CONFIRMED' },
        required: false,
        attributes: ['id', 'receipt_code', 'amount', 'received_date'],
      },
    ],
  })

/** 开票记录列表 */
router.get('/:id/invoices', async (req, res, next) => {
  try {
    const rows = await ProjectInvoice.findAll({
      where: { project_id: req.params.id },
      order: [['id', 'DESC']],
      include: [
        { model: AcceptanceBatch, as: 'batch', attributes: ['id', 'batch_code', 'batch_type', 'batch_status', 'actual_date'] },
        { model: SysUser, as: 'creator', attributes: ['id', 'real_name'] },
        { model: SysUser, as: 'issuer', attributes: ['id', 'real_name'] },
        {
          model: PaymentReceipt,
          as: 'receipts',
          separate: true,
          where: { receipt_status: 'CONFIRMED' },
          required: false,
          attributes: ['id', 'receipt_code', 'amount', 'received_date'],
        },
      ],
    })
    ok(res, serialize(rows))
  } catch (err) {
    next(err)
  }
})

/** 新建开票申请（草稿） */
router.post('/:id/invoices', INVOICE_EDITORS, async (req, res, next) => {
  const t = await sequelize.transaction()
  try {
    const project = await Project.findByPk(req.params.id, { transaction: t })
    if (!project) {
      await t.rollback()
      return fail(res, '项目不存在', 404, 404)
    }
    const amount = amount2(req.body?.amount)
    if (amount <= 0) {
      await t.rollback()
      return fail(res, '开票金额必须大于 0', 400, 400)
    }
    const taxRate = Number(req.body?.taxRate ?? 13)
    if (taxRate < 0 || taxRate > 100) {
      await t.rollback()
      return fail(res, '税率须在 0 到 100 之间', 400, 400)
    }
    if (req.body?.batchId) {
      const batch = await AcceptanceBatch.findOne({
        where: { id: req.body.batchId, project_id: project.id },
        transaction: t,
      })
      if (!batch) {
        await t.rollback()
        return fail(res, '来源验收批次不存在', 404, 404)
      }
    }
    const contract = Number(project.contract_amount || 0)
    const reserved = Number(
      (await ProjectInvoice.sum('amount', {
        where: { project_id: project.id, invoice_status: { [Op.in]: ['DRAFT', 'ISSUED'] } },
        transaction: t,
      })) || 0,
    )
    if (contract > 0 && reserved + amount > contract + 0.01) {
      await t.rollback()
      return fail(res, `开票金额超出合同金额，剩余可开票额度 ${amount2(contract - reserved)}`, 409, 409)
    }

    const prefix = `${project.project_code}-IV`
    const last = await ProjectInvoice.findOne({
      where: { invoice_code: { [Op.like]: `${prefix}%` } },
      order: [['invoice_code', 'DESC']],
      transaction: t,
    })
    const seq = last ? Number(String(last.invoice_code).slice(prefix.length)) + 1 : 1
    const parts = taxParts(amount, taxRate)

    const invoice = await ProjectInvoice.create(
      {
        project_id: project.id,
        batch_id: req.body?.batchId || null,
        invoice_code: `${prefix}${pad2(seq)}`,
        invoice_type: req.body?.invoiceType || 'VAT_SPECIAL',
        invoice_status: 'DRAFT',
        currency: project.currency_code || 'CNY',
        amount: parts.total,
        tax_rate: taxRate,
        net_amount: parts.net,
        tax_amount: parts.tax,
        created_by: req.user.id,
        remark: req.body?.remark || '待财务确认开票',
        created_at: new Date(),
        updated_at: new Date(),
      },
      { transaction: t },
    )
    await t.commit()
    ok(res, serialize(await loadInvoice(invoice.id)), '开票申请已建立')
  } catch (err) {
    if (!t.finished) await t.rollback()
    next(err)
  }
})

/** 修改开票申请（仅草稿） */
router.put('/:id/invoices/:invoiceId', INVOICE_EDITORS, async (req, res, next) => {
  try {
    const invoice = await ProjectInvoice.findOne({ where: { id: req.params.invoiceId, project_id: req.params.id } })
    if (!invoice) return fail(res, '开票记录不存在', 404, 404)
    if (invoice.invoice_status !== 'DRAFT') return fail(res, '只有草稿状态可以修改', 409, 409)
    const amount = req.body?.amount !== undefined ? amount2(req.body.amount) : Number(invoice.amount)
    if (amount <= 0) return fail(res, '开票金额必须大于 0', 400, 400)
    const taxRate = Number(req.body?.taxRate ?? invoice.tax_rate)
    if (taxRate < 0 || taxRate > 100) return fail(res, '税率须在 0 到 100 之间', 400, 400)
    if (req.body?.batchId) {
      const batch = await AcceptanceBatch.findOne({ where: { id: req.body.batchId, project_id: req.params.id } })
      if (!batch) return fail(res, '来源验收批次不存在', 404, 404)
    }
    const project = await Project.findByPk(req.params.id)
    const contract = Number(project?.contract_amount || 0)
    const reservedOthers = Number(
      (await ProjectInvoice.sum('amount', {
        where: {
          project_id: req.params.id,
          invoice_status: { [Op.in]: ['DRAFT', 'ISSUED'] },
          id: { [Op.ne]: invoice.id },
        },
      })) || 0,
    )
    if (contract > 0 && reservedOthers + amount > contract + 0.01) {
      return fail(res, `开票金额超出合同金额，剩余可开票额度 ${amount2(contract - reservedOthers)}`, 409, 409)
    }
    const parts = taxParts(amount, taxRate)
    await invoice.update({
      batch_id: req.body?.batchId !== undefined ? req.body.batchId || null : invoice.batch_id,
      invoice_type: req.body?.invoiceType || invoice.invoice_type,
      amount: parts.total,
      tax_rate: taxRate,
      net_amount: parts.net,
      tax_amount: parts.tax,
      remark: req.body?.remark !== undefined ? req.body.remark || null : invoice.remark,
      updated_at: new Date(),
    })
    ok(res, serialize(await loadInvoice(invoice.id)), '开票申请已保存')
  } catch (err) {
    next(err)
  }
})

/** 确认开票 */
router.post('/:id/invoices/:invoiceId/issue', INVOICE_EDITORS, async (req, res, next) => {
  try {
    const invoice = await ProjectInvoice.findOne({ where: { id: req.params.invoiceId, project_id: req.params.id } })
    if (!invoice) return fail(res, '开票记录不存在', 404, 404)
    if (invoice.invoice_status !== 'DRAFT') return fail(res, '只有草稿状态可以确认开票', 409, 409)
    const invoiceNo = String(req.body?.invoiceNo || '').trim()
    if (!invoiceNo) return fail(res, '请填写税务发票号码', 400, 400)
    const duplicated = await ProjectInvoice.findOne({
      where: { invoice_no: invoiceNo, id: { [Op.ne]: invoice.id } },
      attributes: ['id'],
    })
    if (duplicated) return fail(res, '发票号码已存在', 409, 409)
    const invoiceDate = dayOnly(req.body?.invoiceDate) || today()
    await invoice.update({
      invoice_status: 'ISSUED',
      invoice_no: invoiceNo,
      invoice_date: invoiceDate,
      issued_by: req.user.id,
      issued_at: new Date(),
      remark: req.body?.remark !== undefined ? req.body.remark || null : invoice.remark,
      updated_at: new Date(),
    })
    ok(res, serialize(await loadInvoice(invoice.id)), '发票已确认开出')
  } catch (err) {
    next(err)
  }
})

/** 取消开票申请（仅草稿，已开发票需走冲红） */
router.post('/:id/invoices/:invoiceId/cancel', INVOICE_EDITORS, async (req, res, next) => {
  try {
    const invoice = await ProjectInvoice.findOne({ where: { id: req.params.invoiceId, project_id: req.params.id } })
    if (!invoice) return fail(res, '开票记录不存在', 404, 404)
    if (invoice.invoice_status !== 'DRAFT') return fail(res, '已开发票不能取消，请走冲红流程', 409, 409)
    await invoice.update({
      invoice_status: 'CANCELLED',
      remark: req.body?.remark || '开票申请取消',
      updated_at: new Date(),
    })
    ok(res, serialize(await loadInvoice(invoice.id)), '开票申请已取消')
  } catch (err) {
    next(err)
  }
})

/** 回款记录列表 */
router.get('/:id/payment-receipts', async (req, res, next) => {
  try {
    const rows = await PaymentReceipt.findAll({
      where: { project_id: req.params.id },
      order: [['id', 'DESC']],
      include: [
        { model: ProjectInvoice, as: 'invoice', attributes: ['id', 'invoice_code', 'invoice_no', 'amount', 'invoice_status'] },
        { model: SysUser, as: 'recorder', attributes: ['id', 'real_name'] },
      ],
    })
    ok(res, serialize(rows))
  } catch (err) {
    next(err)
  }
})

/** 登记回款 */
router.post('/:id/payment-receipts', PAYMENT_EDITORS, async (req, res, next) => {
  const t = await sequelize.transaction()
  try {
    const project = await Project.findByPk(req.params.id, { transaction: t })
    if (!project) {
      await t.rollback()
      return fail(res, '项目不存在', 404, 404)
    }
    const amount = amount2(req.body?.amount)
    if (amount <= 0) {
      await t.rollback()
      return fail(res, '回款金额必须大于 0', 400, 400)
    }
    const receivedDate = dayOnly(req.body?.receivedDate)
    if (!receivedDate) {
      await t.rollback()
      return fail(res, '请选择到账日期', 400, 400)
    }
    let invoice = null
    const hasInvoice = req.body?.invoiceId !== undefined && req.body?.invoiceId !== null && req.body?.invoiceId !== ''
    if (hasInvoice) {
      invoice = await ProjectInvoice.findOne({
        where: { id: req.body.invoiceId, project_id: project.id, invoice_status: 'ISSUED' },
        transaction: t,
      })
      if (!invoice) {
        await t.rollback()
        return fail(res, '关联发票不存在或尚未开出', 400, 400)
      }
    }
    const contract = Number(project.contract_amount || 0)
    const received = Number(
      (await PaymentReceipt.sum('amount', {
        where: { project_id: project.id, receipt_status: 'CONFIRMED' },
        transaction: t,
      })) || 0,
    )
    if (contract > 0 && received + amount > contract + 0.01) {
      await t.rollback()
      return fail(res, `回款金额超出合同金额，剩余可回款 ${amount2(contract - received)}`, 409, 409)
    }

    const prefix = `${project.project_code}-RC`
    const last = await PaymentReceipt.findOne({
      where: { receipt_code: { [Op.like]: `${prefix}%` } },
      order: [['receipt_code', 'DESC']],
      transaction: t,
    })
    const seq = last ? Number(String(last.receipt_code).slice(prefix.length)) + 1 : 1

    const receipt = await PaymentReceipt.create(
      {
        project_id: project.id,
        invoice_id: invoice ? invoice.id : null,
        receipt_code: `${prefix}${pad2(seq)}`,
        receipt_type: req.body?.receiptType || 'PROGRESS',
        receipt_status: 'CONFIRMED',
        amount,
        received_date: receivedDate,
        payment_method: req.body?.paymentMethod || 'BANK',
        bank_ref: req.body?.bankRef || null,
        recorded_by: req.user.id,
        recorded_at: new Date(),
        remark: req.body?.remark || null,
        created_at: new Date(),
        updated_at: new Date(),
      },
      { transaction: t },
    )
    await t.commit()
    ok(
      res,
      serialize(
        await PaymentReceipt.findByPk(receipt.id, {
          include: [
            { model: ProjectInvoice, as: 'invoice', attributes: ['id', 'invoice_code', 'invoice_no', 'amount', 'invoice_status'] },
            { model: SysUser, as: 'recorder', attributes: ['id', 'real_name'] },
          ],
        }),
      ),
      '回款已登记',
    )
  } catch (err) {
    if (!t.finished) await t.rollback()
    next(err)
  }
})

/** 取消回款登记（冲销） */
router.post('/:id/payment-receipts/:receiptId/cancel', PAYMENT_EDITORS, async (req, res, next) => {
  try {
    const receipt = await PaymentReceipt.findOne({ where: { id: req.params.receiptId, project_id: req.params.id } })
    if (!receipt) return fail(res, '回款记录不存在', 404, 404)
    if (receipt.receipt_status !== 'CONFIRMED') return fail(res, '该回款记录已取消', 409, 409)
    await receipt.update({
      receipt_status: 'CANCELLED',
      remark: req.body?.remark || '回款登记取消',
      updated_at: new Date(),
    })
    ok(
      res,
      serialize(
        await PaymentReceipt.findByPk(receipt.id, {
          include: [
            { model: ProjectInvoice, as: 'invoice', attributes: ['id', 'invoice_code', 'invoice_no', 'amount', 'invoice_status'] },
            { model: SysUser, as: 'recorder', attributes: ['id', 'real_name'] },
          ],
        }),
      ),
      '回款记录已取消',
    )
  } catch (err) {
    next(err)
  }
})

/** 项目财务汇总：合同 / 已开票 / 已回款 / 待开票 / 待回款 */
router.get('/:id/finance-summary', async (req, res, next) => {
  try {
    const project = await Project.findByPk(req.params.id, { attributes: ['id', 'project_code', 'contract_amount', 'currency_code'] })
    if (!project) return fail(res, '项目不存在', 404, 404)
    const [issued, draft, received, invoiceCount, receiptCount] = await Promise.all([
      ProjectInvoice.sum('amount', { where: { project_id: project.id, invoice_status: 'ISSUED' } }),
      ProjectInvoice.sum('amount', { where: { project_id: project.id, invoice_status: 'DRAFT' } }),
      PaymentReceipt.sum('amount', { where: { project_id: project.id, receipt_status: 'CONFIRMED' } }),
      ProjectInvoice.count({ where: { project_id: project.id } }),
      PaymentReceipt.count({ where: { project_id: project.id, receipt_status: 'CONFIRMED' } }),
    ])
    const contract = amount2(project.contract_amount)
    const issuedAmount = amount2(issued)
    const draftAmount = amount2(draft)
    const receivedAmount = amount2(received)
    ok(res, {
      projectId: project.id,
      projectCode: project.project_code,
      currency: project.currency_code || 'CNY',
      contractAmount: contract,
      issuedAmount,
      draftAmount,
      receivedAmount,
      uninvoicedAmount: amount2(contract - issuedAmount - draftAmount),
      outstandingAmount: amount2(contract - receivedAmount),
      receivedRate: contract > 0 ? Math.round((receivedAmount / contract) * 1000) / 10 : 0,
      invoiceCount,
      receiptCount,
    })
  } catch (err) {
    next(err)
  }
})

module.exports = router
