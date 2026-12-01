const express = require('express')
const { sequelize } = require('../models')
const { ok } = require('../utils/response')
const { authRequired } = require('../middleware/auth')
const { requirePermission } = require('../middleware/permission')

const router = express.Router()

const projectAccess = requirePermission('menu:project')
const projectOrAcceptance = requirePermission('menu:project', 'menu:acceptance')

/**
 * 项目域接口统一鉴权：
 * - 客户签收相关路径允许「客户验收」菜单访问；
 * - 其余项目主档、任务、问题、单据、物料、生产、交付接口要求「项目管理」菜单。
 */
function projectDomainAccess(req, res, next) {
  const isCustomerAcceptance = /^\/\d+\/customer-acceptances(?:\/|$)/.test(req.path)
  return (isCustomerAcceptance ? projectOrAcceptance : projectAccess)(req, res, next)
}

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
router.use('/search', authRequired, require('./search'))
router.use('/notifications', authRequired, require('./notifications'))
router.use('/system', authRequired, require('./system'))
router.use('/projects', authRequired, projectDomainAccess)
router.use('/projects', authRequired, require('./projects'))
router.use('/projects', authRequired, require('./material'))
router.use('/projects', authRequired, require('./warehouse'))
router.use('/projects', authRequired, require('./production'))
router.use('/projects', authRequired, require('./delivery'))
router.use('/projects', authRequired, require('./arrivalAcceptance'))
router.use('/projects', authRequired, require('./finance'))
router.use('/tasks', authRequired, requirePermission('menu:task'), require('./tasks'))
router.use('/approvals', authRequired, require('./approvals'))
router.use('/material', authRequired, requirePermission('menu:material'), require('./materialCenter'))
router.use('/production', authRequired, requirePermission('menu:production'), require('./productionCenter'))
router.use('/quality', authRequired, requirePermission('menu:quality'), require('./qualityCenter'))
router.use('/delivery', authRequired, requirePermission('menu:delivery'), require('./deliveryCenter'))
router.use('/acceptance', authRequired, requirePermission('menu:acceptance'), require('./acceptanceCenter'))
router.use('/reports', authRequired, requirePermission('menu:report'), require('./reportCenter'))
router.use('/suppliers', authRequired, require('./supplier'))
router.use('/customers', authRequired, require('./customers'))

module.exports = router
