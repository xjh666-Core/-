const express = require('express')
const { sequelize } = require('../models')
const { ok } = require('../utils/response')
const { authRequired } = require('../middleware/auth')

const router = express.Router()

// 健康检查：同时验证数据库连通性
router.get('/health', async (req, res) => {
  let db = 'down'
  try {
    await sequelize.query('SELECT 1')
    db = 'up'
  } catch (e) {
    db = 'down'
  }
  ok(res, { status: 'ok', db, time: new Date().toISOString() })
})

// 登录相关：login 公开，其余在子路由里单独校验
router.use('/auth', require('./auth'))

// 业务路由：统一要求登录
router.use('/dashboard', authRequired, require('./dashboard'))
router.use('/projects', authRequired, require('./projects'))
router.use('/projects', authRequired, require('./material'))
router.use('/projects', authRequired, require('./warehouse'))
router.use('/projects', authRequired, require('./production'))
router.use('/projects', authRequired, require('./delivery'))
router.use('/projects', authRequired, require('./arrivalAcceptance'))
router.use('/projects', authRequired, require('./finance'))
router.use('/tasks', authRequired, require('./tasks'))
router.use('/approvals', authRequired, require('./approvals'))
router.use('/suppliers', authRequired, require('./supplier'))
router.use('/customers', authRequired, require('./customers'))

module.exports = router
