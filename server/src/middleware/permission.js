const { SysPermission, SysRole } = require('../models')

/** 角色校验：满足任意一个角色编码即放行 */
function requireRoles(...codes) {
  const allowed = codes.flat()
  return (req, res, next) => {
    if (!req.user) {
      return res.status(401).json({ code: 401, message: '未登录', data: null })
    }
    const hit = (req.roles || []).some((r) => allowed.includes(r.role_code))
    if (!hit) {
      return res.status(403).json({ code: 403, message: '当前角色没有操作权限', data: null })
    }
    next()
  }
}

/**
 * 权限点校验：依据角色拥有的权限编码判断
 * 用法：router.post('/', requirePermission('menu:system'), handler)
 */
function requirePermission(...codes) {
  const needed = codes.flat()
  return async (req, res, next) => {
    if (!req.user) {
      return res.status(401).json({ code: 401, message: '未登录', data: null })
    }
    try {
      const roleIds = (req.roles || []).map((r) => r.id)
      if (roleIds.length === 0) {
        return res.status(403).json({ code: 403, message: '当前账号未分配角色', data: null })
      }

      const perms = await SysPermission.findAll({
        attributes: ['permission_code'],
        include: [
          {
            model: SysRole,
            as: 'roles',
            attributes: [],
            where: { id: roleIds },
            through: { attributes: [] },
            required: true,
          },
        ],
      })

      const owned = perms.map((p) => p.permission_code)
      const hit = needed.some((c) => owned.includes(c))
      if (!hit) {
        return res.status(403).json({ code: 403, message: '缺少权限点：' + needed.join('/'), data: null })
      }
      req.permissions = owned
      next()
    } catch (err) {
      next(err)
    }
  }
}

module.exports = { requireRoles, requirePermission }
