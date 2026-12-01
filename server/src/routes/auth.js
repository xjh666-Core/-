const express = require('express')
const bcrypt = require('bcryptjs')
const { SysUser, SysRole, SysPermission, SysDepartment, SysDepartmentUser } = require('../models')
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

/** 读取用户主部门与岗位，供个人中心、账号设置与顶栏展示 */
async function loadPosition(userId) {
  const membership = await SysDepartmentUser.findOne({
    where: { user_id: userId, status: 1 },
    order: [
      ['is_primary', 'DESC'],
      ['id', 'ASC'],
    ],
    include: [
      {
        model: SysDepartment,
        as: 'department',
        attributes: ['department_code', 'department_name'],
      },
    ],
  })

  if (!membership) {
    return {
      positionName: null,
      departmentName: null,
      departmentCode: null,
      joinedAt: null,
      employmentStatus: null,
    }
  }

  return {
    positionName: membership.position_name || null,
    departmentName: membership.department?.department_name || null,
    departmentCode: membership.department?.department_code || null,
    joinedAt: membership.joined_at || null,
    employmentStatus: Number(membership.status) === 1 ? 'ACTIVE' : 'INACTIVE',
  }
}

async function toAccountUser(user) {
  return { ...toPublicUser(user), ...(await loadPosition(user.id)) }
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
      user: await toAccountUser(user),
      permissions,
    })
  } catch (err) {
    next(err)
  }
})

router.get('/profile', authRequired, async (req, res, next) => {
  try {
    const permissions = await loadPermissions(req.roles || [])
    ok(res, { user: await toAccountUser(req.user), permissions })
  } catch (err) {
    next(err)
  }
})

/** 当前用户可查看的组织架构：中心 → 部门 → 在岗成员 */
router.get('/organization', authRequired, async (req, res, next) => {
  try {
    const departments = await SysDepartment.findAll({
      where: { status: 1 },
      attributes: ['id', 'department_code', 'department_name', 'parent_id', 'description', 'supervisor_id', 'manager_id'],
      order: [
        ['sort_order', 'ASC'],
        ['id', 'ASC'],
      ],
      include: [
        { model: SysUser, as: 'manager', attributes: ['id', 'real_name', 'username'], required: false },
        { model: SysUser, as: 'supervisor', attributes: ['id', 'real_name', 'username'], required: false },
      ],
    })

    const memberships = await SysDepartmentUser.findAll({
      where: { status: 1 },
      attributes: ['id', 'department_id', 'user_id', 'position_name', 'is_primary'],
      order: [
        ['is_primary', 'DESC'],
        ['id', 'ASC'],
      ],
      include: [
        {
          model: SysUser,
          as: 'user',
          attributes: ['id', 'real_name', 'username', 'status'],
          where: { status: 1 },
          required: true,
        },
      ],
    })

    const currentMembership = memberships.find((item) => Number(item.user_id) === Number(req.user.id))
    const currentDepartmentId = currentMembership ? Number(currentMembership.department_id) : null

    const departmentRows = departments.map((department) => {
      const members = memberships
        .filter((item) => Number(item.department_id) === Number(department.id))
        .map((item) => ({
          id: Number(item.user?.id),
          realName: item.user?.real_name || item.user?.username || '未命名成员',
          username: item.user?.username || '',
          positionName: item.position_name || '岗位未配置',
          isPrimary: Number(item.is_primary) === 1,
          isCurrent: Number(item.user?.id) === Number(req.user.id),
        }))

      const manager = department.manager || department.supervisor

      return {
        id: Number(department.id),
        code: department.department_code,
        name: department.department_name,
        parentId: department.parent_id ? Number(department.parent_id) : null,
        description: department.description || '',
        manager: manager
          ? {
              id: Number(manager.id),
              realName: manager.real_name || manager.username,
            }
          : null,
        memberCount: members.length,
        isCurrent: Number(department.id) === currentDepartmentId,
        members,
      }
    })

    const memberCount = new Set(memberships.map((item) => Number(item.user_id))).size

    ok(res, {
      root: {
        name: '项目交付中心',
        subtitle: '制造企业项目交付组织',
        departmentCount: departmentRows.length,
        memberCount,
      },
      departments: departmentRows,
      currentDepartmentId,
      currentDepartmentName:
        departmentRows.find((department) => department.isCurrent)?.name || null,
      currentUserId: Number(req.user.id),
    })
  } catch (err) {
    next(err)
  }
})

/** 更新个人基本资料：只允许改姓名、手机号、邮箱，角色与组织信息由管理员维护 */
router.put('/profile', authRequired, async (req, res, next) => {
  try {
    const { realName, phone, email } = req.body || {}
    const name = String(realName || '').trim()
    const phoneText = String(phone || '').trim()
    const emailText = String(email || '').trim()

    if (name.length < 2 || name.length > 50) return fail(res, '姓名需为 2 至 50 个字符', 400, 400)
    if (phoneText && !/^[0-9+\-\s]{6,20}$/.test(phoneText)) return fail(res, '手机号格式不正确', 400, 400)
    if (emailText && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(emailText)) return fail(res, '邮箱格式不正确', 400, 400)

    await req.user.update({
      real_name: name,
      phone: phoneText || null,
      email: emailText || null,
    })

    const permissions = await loadPermissions(req.roles || [])
    ok(res, { user: await toAccountUser(req.user), permissions })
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
