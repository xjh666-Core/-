require('dotenv').config()
const app = require('./app')
const { sequelize } = require('./models')

const PORT = Number(process.env.PORT) || 8080

async function bootstrap() {
  try {
    await sequelize.authenticate()
    console.log(`[db] MySQL 连接成功：${process.env.DB_NAME}`)
  } catch (err) {
    // 数据库不可用时仍允许启动，方便前端先联调模拟接口
    console.warn('[db] 连接失败：', err.message)
  }

  app.listen(PORT, () => {
    console.log(`[server] 服务已启动：http://127.0.0.1:${PORT}`)
  })
}

bootstrap()
