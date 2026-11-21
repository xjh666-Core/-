const path = require('node:path')
const express = require('express')
const cors = require('cors')
require('dotenv').config()

const routes = require('./routes')
const { notFound, errorHandler } = require('./middleware/errorHandler')

const app = express()

app.use(cors())
app.use(express.json({ limit: '10mb' }))
app.use(express.urlencoded({ extended: true, limit: '10mb' }))

// 静态资源：上传的图纸、检验报告、验收附件等
app.use(
  '/uploads',
  express.static(path.join(__dirname, '..', process.env.UPLOAD_DIR || 'uploads')),
)

// 业务接口统一挂在 /api 下
app.use('/api', routes)

app.use(notFound)
app.use(errorHandler)

module.exports = app
