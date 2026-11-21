const { SysUser, SysRole } = require('../models')
const { verifyToken } = require('../utils/jwt')

/** 从请求头解析 Bearer token */
function parseToken(req) {
  const header = req.headers.authorization || ''
  if (!header.startsWith('Bearer ')) return null
  return header.slice(7).trim() || null
}

/**
 * 登录校验：解析 JWT → 查用户 → 挂到 req.user / req.roles
 * 账号被停用、用户不存在、token 过期都返回 401
 */
async function authRequired(req, res, next) {
  const token = parseToken(req)
  if (!token) {
    return res.status(401).json({ code: 401, message: '未登录或登录已过期', data: null })
  }

  const payload = verifyToken(token)
  if (!payload || !payload.sub) {
    return res.status(401).json({ code: 401, message: '登录凭证无效，请重新登录', data: null })
  }

  try {
    const user = await SysUser.findByPk(payload.sub, {
      include: [
        { model: SysRole, as: 'roles', attributes: ['id', 'role_code', 'role_name'], through: { attributes: [] } },
      ],
    })

    if (!user) {
      return res.status(401).json({ code: 401, message: '用户不存在', data: null })
    }
    if (Number(user.status) !== 1) {
      return res.status(403).json({ code: 403, message: '账号已停用', data: null })
    }

    req.user = user
    req.roles = user.roles || []
    req.tokenPayload = payload
    next()
  } catch (err) {
    next(err)
  }
}

/** 可选登录：带 token 就解析，不带也放行（用于客户门户等公开接口） */
async function authOptional(req, res, next) {
  const token = parseToken(req)
  if (!token) return next()

  const payload = verifyToken(token)
  if (!payload || !payload.sub) return next()

  try {
    const user = await SysUser.findByPk(payload.sub, {
      include: [
        { model: SysRole, as: 'roles', attributes: ['id', 'role_code', 'role_name'], through: { attributes: [] } },
      ],
    })
    if (user && Number(user.status) === 1) {
      req.user = user
      req.roles = user.roles || []
    }
    next()
  } catch (err) {
    next(err)
  }
}

module.exports = { authRequired, authOptional, parseToken }
