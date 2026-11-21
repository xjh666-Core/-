/**
 * 字段序列化：数据库列名 snake_case → 接口 camelCase
 * 只处理普通对象与数组，保留 Date / 数值 / 字符串原样
 */
function snakeToCamel(key) {
  return key.replace(/_([a-z0-9])/g, (_, c) => c.toUpperCase())
}

function serialize(data) {
  if (data === null || data === undefined) return data
  if (Array.isArray(data)) return data.map(serialize)
  if (data instanceof Date) return data
  if (typeof data !== 'object') return data

  // Sequelize 实例先转普通对象
  const plain = typeof data.toJSON === 'function' ? data.toJSON() : data

  const result = {}
  for (const [key, value] of Object.entries(plain)) {
    result[snakeToCamel(key)] = serialize(value)
  }
  return result
}

module.exports = { serialize, snakeToCamel }
