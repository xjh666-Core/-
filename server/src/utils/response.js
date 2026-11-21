/**
 * 统一响应结构：{ code, message, data }
 * code = 0 表示成功
 */
function ok(res, data = null, message = 'success') {
  res.json({ code: 0, message, data })
}

function fail(res, message = '请求失败', code = 500, httpStatus = 200) {
  res.status(httpStatus).json({ code, message, data: null })
}

module.exports = { ok, fail }
