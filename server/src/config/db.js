const { Sequelize } = require('sequelize')
require('dotenv').config()

/**
 * Sequelize 6 + MySQL 5.7
 * 注意：MySQL 5.7 服务端默认字符集是 utf8（三字节），
 * 这里在连接层强制 utf8mb4，避免表情符号写入失败。
 */
const sequelize = new Sequelize(
  process.env.DB_NAME,
  process.env.DB_USER,
  process.env.DB_PASSWORD || '',
  {
    host: process.env.DB_HOST || '127.0.0.1',
    port: Number(process.env.DB_PORT) || 3306,
    dialect: 'mysql',
    timezone: '+08:00',
    logging: false,
    dialectOptions: {
      charset: 'utf8mb4',
      dateStrings: true,
      typeCast: true,
    },
    define: {
      underscored: true, // 数据库字段统一下划线命名
      freezeTableName: true, // 模型名即表名，不做复数化
      timestamps: false, // 审计字段按表结构显式声明
      charset: 'utf8mb4',
    },
    pool: {
      max: 10,
      min: 0,
      acquire: 30000,
      idle: 10000,
    },
  },
)

module.exports = { sequelize }
