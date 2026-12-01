const express = require('express')
const bcrypt = require('bcryptjs')
const { Op } = require('sequelize')
const {
  sequelize,
  SysUser,
  SysRole,
  SysPermission,
  SysDepartment,
  SysDepartmentUser,
  SysUserRole,
} = require('../models')
const { requirePermission } = require('../middleware/permission')
const { ok, fail } = require('../utils/response')

const router = express.Router()

// 整个系统管理模块统一使用菜单权限点，只有拥有 menu:system 的角色可访问
router.use(requirePermission('menu:system'))

const DEPT_INCLUDE = [
  {
    model: SysDepartment,
    as: 'department',
    attributes: ['id', 'department_code', 'department_name'],
  },
]

/** 读取用户主部门关系（优先主部门，其次最早加入） */
async function loadMemberships(userIds) {
  if (!userIds.length) return []
  return SysDepartmentUser.findAll({
    where: { user_id: { [Op.in]: userIds }, status: 1 },
    attributes: ['id', 'user_id', 'department_id', 'position_name', 'is_primary', 'joined_at'],
    include: DEPT_INCLUDE,
    order: [
      ['is_primary', 'DESC'],
      ['id', 'ASC'],
    ],
  })
}

function membershipToRow(m) {
  if (!m) return { departmentId: null, departmentName: null, departmentCode: null, positionName: null, joinedAt: null }
  return {
    departmentId: m.department ? Number(m.department.id) : Number(m.department_id),
    departmentName: m.department?.department_name || null,
    departmentCode: m.department?.department_code || null,
    positionName: m.position_name || null,
    joinedAt: m.joined_at || null,
  }
}

function userToRow(user, membership) {
  return {
    id: Number(user.id),
    username: user.username,
    realName: user.real_name,
    phone: user.phone || '',
    email: user.email || '',
    userType: user.user_type,
    status: Number(user.status),
    lastLoginTime: user.last_login_time,
    roles: (user.roles || [])
      .slice()
      .sort((a, b) => Number(a.id) - Number(b.id))
      .map((r) => ({ id: Number(r.id), roleCode: r.role_code, roleName: r.role_name })),
    ...membershipToRow(membership),
  }
}

function normalizeInt(value) {
  const n = Number(value)
  return Number.isFinite(n) && n > 0 ? n : null
}

function dateOnly(value) {
  if (!value) return null
  const text = String(value).slice(0, 10)
  return /^\d{4}-\d{2}-\d{2}$/.test(text) ? text : null
}

async function syncUserRoles(user, roleIds, transaction) {
  await SysUserRole.destroy({ where: { user_id: user.id }, transaction })
  const ids = [...new Set((roleIds || []).map(Number).filter((n) => Number.isFinite(n) && n > 0))]
  if (!ids.length) return
  const count = await SysRole.count({ where: { id: { [Op.in]: ids }, status: 1 }, transaction })
  if (count !== ids.length) {
    const err = new Error('包含无效或已停用的角色')
    err.status = 400
    throw err
  }
  await SysUserRole.bulkCreate(
    ids.map((roleId) => ({ user_id: user.id, role_id: roleId })),
    { transaction },
  )
}

async function syncPrimaryDepartment(user, departmentId, positionName, joinedAt, transaction) {
  const primary = await SysDepartmentUser.findOne({
    where: { user_id: user.id, status: 1 },
    order: [
      ['is_primary', 'DESC'],
      ['id', 'ASC'],
    ],
    transaction,
  })

  if (!departmentId) {
    if (primary) {
      await primary.update({ is_primary: 0 }, { transaction })
    }
    return
  }

  const department = await SysDepartment.findOne({ where: { id: departmentId, status: 1 }, transaction })
  if (!department) {
    const err = new Error('部门不存在或已停用')
    err.status = 400
    throw err
  }

  await SysDepartmentUser.update(
    { is_primary: 0 },
    { where: { user_id: user.id, status: 1 }, transaction },
  )

  if (primary) {
    await primary.update(
      {
        department_id: departmentId,
        position_name: positionName || null,
        is_primary: 1,
        joined_at: joinedAt,
        status: 1,
      },
      { transaction },
    )
  } else {
    await SysDepartmentUser.create(
      {
        department_id: departmentId,
        user_id: user.id,
        position_name: positionName || null,
        is_primary: 1,
        joined_at: joinedAt,
        status: 1,
      },
      { transaction },
    )
  }
}

/** 系统概览：用户、角色、部门与权限规模 */
router.get('/overview', async (req, res, next) => {
  try {
    const [userTotal, userActive, userDisabled, roleTotal, permissionTotal, departmentTotal] =
      await Promise.all([
        SysUser.count(),
        SysUser.count({ where: { status: 1 } }),
        SysUser.count({ where: { status: 0 } }),
        SysRole.count({ where: { status: 1 } }),
        SysPermission.count({ where: { status: 1 } }),
        SysDepartment.count({ where: { status: 1 } }),
      ])

    const roleUsers = await SysUserRole.count()
    const internalUsers = await SysUser.count({ where: { user_type: 'INTERNAL' } })
    const customerUsers = await SysUser.count({ where: { user_type: 'CUSTOMER' } })

    ok(res, {
      userTotal,
      userActive,
      userDisabled,
      roleTotal,
      permissionTotal,
      departmentTotal,
      roleAssignments: roleUsers,
      internalUsers,
      customerUsers,
    })
  } catch (err) {
    next(err)
  }
})

/** 用户分页列表：支持姓名/账号/手机搜索与状态筛选 */
router.get('/users', async (req, res, next) => {
  try {
    const page = Math.max(1, Number(req.query.page) || 1)
    const pageSize = Math.min(100, Math.max(1, Number(req.query.pageSize) || 10))
    const keyword = String(req.query.keyword || '').trim()
    const statusRaw = req.query.status

    const where = {}
    if (keyword) {
      where[Op.or] = [
        { username: { [Op.like]: `%${keyword}%` } },
        { real_name: { [Op.like]: `%${keyword}%` } },
        { phone: { [Op.like]: `%${keyword}%` } },
      ]
    }
    if (statusRaw === '0' || statusRaw === '1' || Number(statusRaw) === 0 || Number(statusRaw) === 1) {
      where.status = Number(statusRaw)
    }

    const { rows, count } = await SysUser.findAndCountAll({
      where,
      attributes: [
        'id',
        'username',
        'real_name',
        'phone',
        'email',
        'user_type',
        'status',
        'last_login_time',
      ],
      include: [
        {
          model: SysRole,
          as: 'roles',
          attributes: ['id', 'role_code', 'role_name'],
          through: { attributes: [] },
        },
      ],
      distinct: true,
      order: [['id', 'ASC']],
      limit: pageSize,
      offset: (page - 1) * pageSize,
    })

    const memberships = await loadMemberships(rows.map((u) => Number(u.id)))
    const rowsOut = rows.map((u) =>
      userToRow(
        u,
        memberships.find((m) => Number(m.user_id) === Number(u.id)),
      ),
    )

    ok(res, { list: rowsOut, total: count, page, pageSize })
  } catch (err) {
    next(err)
  }
})

/** 表单下拉选项：启用部门 + 启用角色 */
router.get('/options', async (req, res, next) => {
  try {
    const [departments, roles] = await Promise.all([
      SysDepartment.findAll({
        where: { status: 1 },
        attributes: ['id', 'department_code', 'department_name', 'parent_id'],
        order: [
          ['sort_order', 'ASC'],
          ['id', 'ASC'],
        ],
      }),
      SysRole.findAll({
        where: { status: 1 },
        attributes: ['id', 'role_code', 'role_name', 'role_category'],
        order: [
          ['role_category', 'ASC'],
          ['id', 'ASC'],
        ],
      }),
    ])

    ok(res, {
      departments: departments.map((d) => ({
        id: Number(d.id),
        code: d.department_code,
        name: d.department_name,
        parentId: d.parent_id ? Number(d.parent_id) : null,
      })),
      roles: roles.map((r) => ({
        id: Number(r.id),
        code: r.role_code,
        name: r.role_name,
        category: r.role_category || '',
      })),
    })
  } catch (err) {
    next(err)
  }
})

/** 角色与权限矩阵：只读展示，权限点由开发期授权脚本维护 */
router.get('/roles', async (req, res, next) => {
  try {
    const roles = await SysRole.findAll({
      attributes: ['id', 'role_code', 'role_name', 'role_category', 'description', 'is_system', 'status'],
      include: [
        {
          model: SysPermission,
          as: 'permissions',
          attributes: ['id', 'permission_code', 'permission_name', 'permission_type'],
          through: { attributes: [] },
        },
      ],
      order: [
        ['role_category', 'ASC'],
        ['id', 'ASC'],
      ],
    })

    const assignmentRows = await SysUserRole.findAll({ attributes: ['role_id'] })
    const userCountMap = new Map()
    assignmentRows.forEach((row) => {
      const key = Number(row.role_id)
      userCountMap.set(key, (userCountMap.get(key) || 0) + 1)
    })

    ok(res, {
      list: roles.map((r) => ({
        id: Number(r.id),
        roleCode: r.role_code,
        roleName: r.role_name,
        category: r.role_category || '未分类',
        description: r.description || '',
        isSystem: Number(r.is_system) === 1,
        status: Number(r.status),
        userCount: userCountMap.get(Number(r.id)) || 0,
        permissions: (r.permissions || [])
          .slice()
          .sort((a, b) => Number(a.id) - Number(b.id))
          .map((p) => ({
            id: Number(p.id),
            code: p.permission_code,
            name: p.permission_name,
          })),
      })),
    })
  } catch (err) {
    next(err)
  }
})

/** 部门与在岗成员 */
router.get('/departments', async (req, res, next) => {
  try {
    const departments = await SysDepartment.findAll({
      attributes: [
        'id',
        'department_code',
        'department_name',
        'parent_id',
        'description',
        'sort_order',
        'status',
      ],
      include: [
        { model: SysUser, as: 'manager', attributes: ['id', 'real_name'], required: false },
        { model: SysUser, as: 'supervisor', attributes: ['id', 'real_name'], required: false },
      ],
      order: [
        ['sort_order', 'ASC'],
        ['id', 'ASC'],
      ],
    })

    const memberships = await SysDepartmentUser.findAll({
      where: { status: 1 },
      attributes: ['id', 'department_id', 'user_id', 'position_name', 'is_primary'],
      include: [
        {
          model: SysUser,
          as: 'user',
          attributes: ['id', 'real_name', 'username', 'status'],
          required: false,
        },
      ],
    })

    ok(res, {
      list: departments.map((d) => {
        const members = memberships
          .filter((m) => Number(m.department_id) === Number(d.id))
          .map((m) => ({
            id: Number(m.user_id),
            realName: m.user?.real_name || m.user?.username || '未命名',
            positionName: m.position_name || '岗位未配置',
            isPrimary: Number(m.is_primary) === 1,
            status: Number(m.user?.status ?? 1),
          }))
        return {
          id: Number(d.id),
          code: d.department_code,
          name: d.department_name,
          parentId: d.parent_id ? Number(d.parent_id) : null,
          description: d.description || '',
          status: Number(d.status),
          manager: d.manager ? { id: Number(d.manager.id), realName: d.manager.real_name } : null,
          supervisor: d.supervisor ? { id: Number(d.supervisor.id), realName: d.supervisor.real_name } : null,
          members,
        }
      }),
    })
  } catch (err) {
    next(err)
  }
})

/** 新增账号：账号、姓名、初始密码、角色与主部门 */
router.post('/users', async (req, res, next) => {
  const transaction = await sequelize.transaction()
  try {
    const body = req.body || {}
    const username = String(body.username || '').trim()
    const realName = String(body.realName || '').trim()
    const password = String(body.password || '').trim()
    const roleIds = body.roleIds

    if (!/^[a-zA-Z][a-zA-Z0-9_]{2,29}$/.test(username)) {
      await transaction.rollback()
      return fail(res, '账号需以字母开头，3-30 位字母、数字或下划线', 400, 400)
    }
    if (realName.length < 2 || realName.length > 50) {
      await transaction.rollback()
      return fail(res, '姓名需为 2 至 50 个字符', 400, 400)
    }
    if (password.length < 6) {
      await transaction.rollback()
      return fail(res, '初始密码至少 6 位', 400, 400)
    }
    if (!Array.isArray(roleIds) || roleIds.length === 0) {
      await transaction.rollback()
      return fail(res, '请至少分配一个角色', 400, 400)
    }

    const exists = await SysUser.findOne({ where: { username }, transaction })
    if (exists) {
      await transaction.rollback()
      return fail(res, '账号已存在', 400, 400)
    }

    const user = await SysUser.create(
      {
        username,
        password_hash: bcrypt.hashSync(password, 10),
        real_name: realName,
        phone: String(body.phone || '').trim() || null,
        email: String(body.email || '').trim() || null,
        user_type: body.userType === 'CUSTOMER' ? 'CUSTOMER' : 'INTERNAL',
        status: 1,
      },
      { transaction },
    )

    await syncUserRoles(user, roleIds, transaction)
    await syncPrimaryDepartment(
      user,
      normalizeInt(body.departmentId),
      String(body.positionName || '').trim() || null,
      dateOnly(body.joinedAt),
      transaction,
    )

    await transaction.commit()
    ok(res, { id: Number(user.id), message: '账号已创建' })
  } catch (err) {
    if (!transaction.finished) await transaction.rollback()
    next(err)
  }
})

/** 编辑账号：基本资料、角色与主部门 */
router.put('/users/:id', async (req, res, next) => {
  const transaction = await sequelize.transaction()
  try {
    const user = await SysUser.findByPk(req.params.id, {
      include: [{ model: SysRole, as: 'roles', attributes: ['id', 'role_code'] }],
      transaction,
    })
    if (!user) {
      await transaction.rollback()
      return fail(res, '用户不存在', 404, 404)
    }

    const body = req.body || {}
    const realName = String(body.realName || '').trim()
    if (realName.length < 2 || realName.length > 50) {
      await transaction.rollback()
      return fail(res, '姓名需为 2 至 50 个字符', 400, 400)
    }
    const phone = String(body.phone || '').trim()
    const email = String(body.email || '').trim()
    if (phone && !/^[0-9+\-\s]{6,20}$/.test(phone)) {
      await transaction.rollback()
      return fail(res, '手机号格式不正确', 400, 400)
    }
    if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      await transaction.rollback()
      return fail(res, '邮箱格式不正确', 400, 400)
    }

    if (Array.isArray(body.roleIds)) {
      const self = Number(user.id) === Number(req.user.id)
      const hadAdmin = (user.roles || []).some((r) => r.role_code === 'ADMIN')
      if (self && hadAdmin) {
        const stillAdmin = body.roleIds.some((rid) =>
          (user.roles || []).some((r) => Number(r.id) === Number(rid) && r.role_code === 'ADMIN'),
        )
        if (!stillAdmin) {
          await transaction.rollback()
          return fail(res, '不能移除当前登录账号的管理员角色', 400, 400)
        }
      }
      await syncUserRoles(user, body.roleIds, transaction)
    }

    await user.update(
      {
        real_name: realName,
        phone: phone || null,
        email: email || null,
      },
      { transaction },
    )

    await syncPrimaryDepartment(
      user,
      normalizeInt(body.departmentId),
      String(body.positionName || '').trim() || null,
      dateOnly(body.joinedAt),
      transaction,
    )

    await transaction.commit()
    ok(res, { message: '账号信息已更新' })
  } catch (err) {
    if (!transaction.finished) await transaction.rollback()
    next(err)
  }
})

/** 启用 / 停用账号 */
router.put('/users/:id/status', async (req, res, next) => {
  try {
    const user = await SysUser.findByPk(req.params.id)
    if (!user) return fail(res, '用户不存在', 404, 404)

    const status = Number(req.body?.status)
    if (status !== 0 && status !== 1) return fail(res, '状态值必须为 0 或 1', 400, 400)

    if (Number(user.id) === Number(req.user.id) && status === 0) {
      return fail(res, '不能停用当前登录账号', 400, 400)
    }
    if (user.username === 'admin' && status === 0) {
      return fail(res, '内置管理员账号不允许停用', 400, 400)
    }

    await user.update({ status })
    ok(res, { message: status === 1 ? '账号已启用' : '账号已停用' })
  } catch (err) {
    next(err)
  }
})

/** 重置密码：默认恢复为 123456，也支持传入新密码 */
router.post('/users/:id/reset-password', async (req, res, next) => {
  try {
    const user = await SysUser.findByPk(req.params.id)
    if (!user) return fail(res, '用户不存在', 404, 404)

    const newPassword = String(req.body?.newPassword || '123456').trim()
    if (newPassword.length < 6) return fail(res, '新密码至少 6 位', 400, 400)

    await user.update({ password_hash: bcrypt.hashSync(newPassword, 10) })
    ok(res, { message: `密码已重置为 ${newPassword}` })
  } catch (err) {
    next(err)
  }
})

module.exports = router
