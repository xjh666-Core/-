const express = require('express')
const { Op } = require('sequelize')
const { Supplier } = require('../models')
const { ok, fail } = require('../utils/response')
const { serialize } = require('../utils/serialize')
const { requireRoles } = require('../middleware/permission')

const router = express.Router()

const SUPPLIER_EDITORS = requireRoles('ADMIN', 'PURCHASER', 'MATERIAL_CONTROL', 'PROJECT_MANAGER')

const CATEGORIES = ['MECHANICAL', 'ELECTRICAL', 'ELECTRONIC', 'STANDARD', 'MACHINED', 'OTHER']

router.get('/', async (req, res, next) => {
  try {
    const keyword = String(req.query.keyword || '').trim()
    const status = String(req.query.status || '').trim()
    const where = {}
    if (status && ['ACTIVE', 'INACTIVE'].includes(status)) where.supplier_status = status
    if (keyword) {
      where[Op.or] = [
        { supplier_code: { [Op.like]: `%${keyword}%` } },
        { supplier_name: { [Op.like]: `%${keyword}%` } },
        { contact_name: { [Op.like]: `%${keyword}%` } },
      ]
    }
    const rows = await Supplier.findAll({ where, order: [['supplier_code', 'ASC']] })
    ok(res, serialize(rows))
  } catch (err) {
    next(err)
  }
})

router.post('/', SUPPLIER_EDITORS, async (req, res, next) => {
  try {
    const name = String(req.body?.supplierName || '').trim()
    if (!name) return fail(res, '请填写供应商名称', 400, 400)
    if (await Supplier.findOne({ where: { supplier_name: name } })) {
      return fail(res, '供应商名称已存在', 409, 409)
    }
    const codes = await Supplier.findAll({ attributes: ['supplier_code'], raw: true })
    const maxNo = codes.reduce((max, row) => {
      const n = Number(String(row.supplier_code || '').replace(/\D/g, ''))
      return Number.isFinite(n) ? Math.max(max, n) : max
    }, 0)
    const category = CATEGORIES.includes(req.body?.category) ? req.body.category : 'OTHER'
    const doc = await Supplier.create({
      supplier_code: `SUP-${String(maxNo + 1).padStart(3, '0')}`,
      supplier_name: name.slice(0, 200),
      short_name: req.body?.shortName ? String(req.body.shortName).slice(0, 80) : null,
      category,
      contact_name: req.body?.contactName ? String(req.body.contactName).slice(0, 50) : null,
      contact_phone: req.body?.contactPhone ? String(req.body.contactPhone).slice(0, 30) : null,
      email: req.body?.email ? String(req.body.email).slice(0, 100) : null,
      address: req.body?.address ? String(req.body.address).slice(0, 200) : null,
      tax_no: req.body?.taxNo ? String(req.body.taxNo).slice(0, 50) : null,
      credit_level: req.body?.creditLevel ? String(req.body.creditLevel).slice(0, 20) : null,
      supplier_status: 'ACTIVE',
      remark: req.body?.remark ? String(req.body.remark).slice(0, 500) : null,
      created_at: new Date(),
      updated_at: new Date(),
    })
    ok(res, serialize(doc), '供应商已创建')
  } catch (err) {
    next(err)
  }
})

router.put('/:supplierId', SUPPLIER_EDITORS, async (req, res, next) => {
  try {
    const doc = await Supplier.findByPk(req.params.supplierId)
    if (!doc) return fail(res, '供应商不存在', 404, 404)
    const payload = { updated_at: new Date() }
    if (req.body?.supplierName !== undefined) {
      const name = String(req.body.supplierName || '').trim()
      if (!name) return fail(res, '供应商名称不能为空', 400, 400)
      payload.supplier_name = name.slice(0, 200)
    }
    if (req.body?.category !== undefined && CATEGORIES.includes(req.body.category)) payload.category = req.body.category
    if (req.body?.contactName !== undefined) payload.contact_name = req.body.contactName || null
    if (req.body?.contactPhone !== undefined) payload.contact_phone = req.body.contactPhone || null
    if (req.body?.email !== undefined) payload.email = req.body.email || null
    if (req.body?.address !== undefined) payload.address = req.body.address || null
    if (req.body?.creditLevel !== undefined) payload.credit_level = req.body.creditLevel || null
    if (req.body?.remark !== undefined) payload.remark = req.body.remark || null
    if (req.body?.supplierStatus !== undefined && ['ACTIVE', 'INACTIVE'].includes(req.body.supplierStatus)) {
      payload.supplier_status = req.body.supplierStatus
    }
    await doc.update(payload)
    ok(res, serialize(doc), '供应商已保存')
  } catch (err) {
    next(err)
  }
})

module.exports = router
