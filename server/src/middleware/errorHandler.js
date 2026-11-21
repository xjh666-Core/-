// 404：未匹配到任何路由
function notFound(req, res) {
  res.status(404).json({
    code: 404,
    message: `接口不存在：${req.method} ${req.originalUrl}`,
    data: null,
  })
}

// 统一异常处理：避免把堆栈直接暴露给前端
function errorHandler(err, req, res, next) {
  console.error('[error]', err)
  const status = err.status || 500
  res.status(status).json({
    code: status,
    message: err.message || '服务器内部错误',
    data: null,
  })
}

module.exports = { notFound, errorHandler }
