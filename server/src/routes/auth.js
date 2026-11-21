const express = require('express')
const bcrypt = require('bcryptjs')
const { SysUser, SysRole, SysPermission } = require('../models')
const { signToken } = require('../utils/jwt')
const { authRequired } = require('../middleware/auth')
const { ok, fail } = require('../utils/response')
const { serialize } = require('../utils/serialize')

const router = express.Router()

/** 查询角色对应的权限编码集合 */
async function loadPermissions(roles = []) {
  const roleIds = roles.map((r) => r.id)
  if (roleIds.length === 0) return []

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

  return [...new Set(perms.map((p) => p.permission_code))]
}

/** 组装对外用户信息：不返回密码哈希 */
function toPublicUser(user) {
  const obj = user.toJSON ? user.toJSON() : user
  const { password_hash, updated_at, ...rest } = obj
  return serialize(rest)
}

router.post('/login', async (req, res, next) => {
  try {
    const { username, password } = req.body || {}
    if (!username || !password) {
      return fail(res, '用户名和密码不能为空', 400, 400)
    }

    const user = await SysUser.findOne({
      where: { username: String(username).trim() },
      include: [
        {
          model: SysRole,
          as: 'roles',
          attributes: ['id', 'role_code', 'role_name'],
          through: { attributes: [] },
        },
      ],
    })

    if (!user) return fail(res, '账号或密码错误', 401, 401)
    if (Number(user.status) !== 1) return fail(res, '账号已停用，请联系管理员', 403, 403)

    const matched = bcrypt.compareSync(String(password), user.password_hash)
    if (!matched) return fail(res, '账号或密码错误', 401, 401)

    await user.update({ last_login_time: new Date() })

    const permissions = await loadPermissions(user.roles || [])
    const token = signToken({
      sub: user.id,
      username: user.username,
      userType: user.user_type,
    })

    ok(res, {
      token,
      user: toPublicUser(user),
      permissions,
    })
  } catch (err) {
    next(err)
  }
})

router.get('/profile', authRequired, async (req, res, next) => {
  try {
    const permissions = await loadPermissions(req.roles || [])
    ok(res, { user: toPublicUser(req.user), permissions })
  } catch (err) {
    next(err)
  }
})

// JWT 无状态，退出登录由前端清除本地 token 即可
router.post('/logout', authRequired, (req, res) => {
  ok(res, { message: '已退出登录' })
})

router.put('/password', authRequired, async (req, res, next) => {
  try {
    const { oldPassword, newPassword } = req.body || {}
    if (!oldPassword || !newPassword) return fail(res, '原密码和新密码不能为空', 400, 400)
    if (String(newPassword).length < 6) return fail(res, '新密码至少 6 位', 400, 400)
    if (!bcrypt.compareSync(String(oldPassword), req.user.password_hash)) {
      return fail(res, '原密码不正确', 400, 400)
    }

    await req.user.update({ password_hash: bcrypt.hashSync(String(newPassword), 10) })
    ok(res, { message: '密码修改成功' })
  } catch (err) {
    next(err)
  }
})

module.exports = router
