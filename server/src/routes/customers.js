const express = require('express')
const { Op } = require('sequelize')
const { Customer } = require('../models')
const { ok } = require('../utils/response')
const { serialize } = require('../utils/serialize')

const router = express.Router()

/** 客户下拉/列表：新建项目时选择客户使用 */
router.get('/', async (req, res, next) => {
  try {
    const keyword = (req.query.keyword || '').trim()
    const where = {}
    if (keyword) {
      where[Op.or] = [
        { customer_code: { [Op.like]: `%${keyword}%` } },
        { customer_name: { [Op.like]: `%${keyword}%` } },
      ]
    }

    const rows = await Customer.findAll({
      where,
      attributes: ['id', 'customer_code', 'customer_name', 'contact_person', 'city'],
      order: [['customer_code', 'ASC']],
      limit: 200,
    })

    ok(
      res,
      rows.map((row) => {
        const o = serialize(row.toJSON())
        return {
          id: o.id,
          customerCode: o.customerCode,
          customerName: o.customerName,
          contactPerson: o.contactPerson,
          city: o.city,
        }
      }),
    )
  } catch (err) {
    next(err)
  }
})

module.exports = router
