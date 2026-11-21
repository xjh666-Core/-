const jwt = require('jsonwebtoken')

const SECRET = process.env.JWT_SECRET || 'project-delivery-dev-secret'
const EXPIRES_IN = process.env.JWT_EXPIRES_IN || '7d'

function signToken(payload) {
  return jwt.sign(payload, SECRET, { expiresIn: EXPIRES_IN })
}

/** 校验失败返回 null，由中间件统一转成 401 */
function verifyToken(token) {
  try {
    return jwt.verify(token, SECRET)
  } catch (err) {
    return null
  }
}

module.exports = { signToken, verifyToken }
