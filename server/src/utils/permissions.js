const { SysPermission, SysRole } = require('../models')

/**
 * 读取当前请求角色拥有的权限编码集合。
 * 结果缓存在 req.permissions 上，同一请求内多次判断只查一次库。
 */
async function loadPermissionCodes(req) {
  if (Array.isArray(req.permissions)) return req.permissions
  const roleIds = (req.roles || []).map((r) => Number(r.id)).filter(Boolean)
  if (!roleIds.length) {
    req.permissions = []
    return req.permissions
  }

  const rows = await SysPermission.findAll({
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

  req.permissions = [...new Set(rows.map((r) => r.permission_code))]
  return req.permissions
}

async function hasPermission(req, code) {
  const codes = await loadPermissionCodes(req)
  return codes.includes(code)
}

module.exports = { loadPermissionCodes, hasPermission }
