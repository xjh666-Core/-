const { DataTypes } = require('sequelize')

/** 第十批：到货现场调试 / 正式验收批次 / 开票 / 回款（4 张） */
module.exports = (sequelize) => {
  const ArrivalRecord = sequelize.define(
    'arrival_record',
    {
      id: { type: DataTypes.BIGINT.UNSIGNED, primaryKey: true, autoIncrement: true },
      project_id: { type: DataTypes.BIGINT.UNSIGNED, allowNull: false },
      notice_id: { type: DataTypes.BIGINT.UNSIGNED, allowNull: false },
      shipment_id: { type: DataTypes.BIGINT.UNSIGNED, allowNull: false, unique: true },
      arrival_code: { type: DataTypes.STRING(80), allowNull: false, unique: true },
      arrival_status: { type: DataTypes.STRING(30), allowNull: false, defaultValue: 'PENDING' },
      arrival_date: DataTypes.DATEONLY,
      arrival_qty: { type: DataTypes.DECIMAL(12, 3), allowNull: false, defaultValue: 1 },
      check_result: { type: DataTypes.STRING(20), allowNull: false, defaultValue: 'PENDING' },
      site_owner_id: DataTypes.BIGINT.UNSIGNED,
      debug_start_date: DataTypes.DATEONLY,
      debug_end_date: DataTypes.DATEONLY,
      debug_result: { type: DataTypes.STRING(20), allowNull: false, defaultValue: 'PENDING' },
      issue_count: { type: DataTypes.INTEGER, allowNull: false, defaultValue: 0 },
      report_no: DataTypes.STRING(100),
      completed_by: DataTypes.BIGINT.UNSIGNED,
      completed_at: DataTypes.DATE,
      remark: DataTypes.STRING(500),
      created_at: DataTypes.DATE,
      updated_at: DataTypes.DATE,
    },
    { tableName: 'arrival_record', timestamps: false, comment: '到货现场调试记录' },
  )

  const AcceptanceBatch = sequelize.define(
    'acceptance_batch',
    {
      id: { type: DataTypes.BIGINT.UNSIGNED, primaryKey: true, autoIncrement: true },
      project_id: { type: DataTypes.BIGINT.UNSIGNED, allowNull: false },
      notice_id: { type: DataTypes.BIGINT.UNSIGNED, allowNull: false },
      shipment_id: { type: DataTypes.BIGINT.UNSIGNED, allowNull: false },
      batch_code: { type: DataTypes.STRING(80), allowNull: false, unique: true },
      batch_type: { type: DataTypes.STRING(30), allowNull: false, defaultValue: 'FINAL' },
      batch_status: { type: DataTypes.STRING(30), allowNull: false, defaultValue: 'PENDING' },
      planned_date: DataTypes.DATEONLY,
      actual_date: DataTypes.DATEONLY,
      acceptance_qty: { type: DataTypes.DECIMAL(12, 3), allowNull: false, defaultValue: 1 },
      customer_signer: DataTypes.STRING(100),
      customer_title: DataTypes.STRING(100),
      issue_count: { type: DataTypes.INTEGER, allowNull: false, defaultValue: 0 },
      report_no: DataTypes.STRING(100),
      result_summary: DataTypes.STRING(500),
      created_by: DataTypes.BIGINT.UNSIGNED,
      confirmed_by: DataTypes.BIGINT.UNSIGNED,
      confirmed_at: DataTypes.DATE,
      remark: DataTypes.STRING(500),
      created_at: DataTypes.DATE,
      updated_at: DataTypes.DATE,
    },
    { tableName: 'acceptance_batch', timestamps: false, comment: '正式验收批次' },
  )

  const ProjectInvoice = sequelize.define(
    'project_invoice',
    {
      id: { type: DataTypes.BIGINT.UNSIGNED, primaryKey: true, autoIncrement: true },
      project_id: { type: DataTypes.BIGINT.UNSIGNED, allowNull: false },
      batch_id: DataTypes.BIGINT.UNSIGNED,
      invoice_code: { type: DataTypes.STRING(80), allowNull: false, unique: true },
      invoice_no: { type: DataTypes.STRING(100), unique: true },
      invoice_type: { type: DataTypes.STRING(30), allowNull: false, defaultValue: 'VAT_SPECIAL' },
      invoice_status: { type: DataTypes.STRING(30), allowNull: false, defaultValue: 'DRAFT' },
      currency: { type: DataTypes.CHAR(3), allowNull: false, defaultValue: 'CNY' },
      amount: { type: DataTypes.DECIMAL(18, 2), allowNull: false, defaultValue: 0 },
      tax_rate: { type: DataTypes.DECIMAL(5, 2), allowNull: false, defaultValue: 13 },
      net_amount: { type: DataTypes.DECIMAL(18, 2), allowNull: false, defaultValue: 0 },
      tax_amount: { type: DataTypes.DECIMAL(18, 2), allowNull: false, defaultValue: 0 },
      invoice_date: DataTypes.DATEONLY,
      issued_by: DataTypes.BIGINT.UNSIGNED,
      issued_at: DataTypes.DATE,
      created_by: DataTypes.BIGINT.UNSIGNED,
      remark: DataTypes.STRING(500),
      created_at: DataTypes.DATE,
      updated_at: DataTypes.DATE,
    },
    { tableName: 'project_invoice', timestamps: false, comment: '项目开票记录' },
  )

  const PaymentReceipt = sequelize.define(
    'payment_receipt',
    {
      id: { type: DataTypes.BIGINT.UNSIGNED, primaryKey: true, autoIncrement: true },
      project_id: { type: DataTypes.BIGINT.UNSIGNED, allowNull: false },
      invoice_id: DataTypes.BIGINT.UNSIGNED,
      receipt_code: { type: DataTypes.STRING(80), allowNull: false, unique: true },
      receipt_type: { type: DataTypes.STRING(30), allowNull: false, defaultValue: 'PROGRESS' },
      receipt_status: { type: DataTypes.STRING(30), allowNull: false, defaultValue: 'CONFIRMED' },
      amount: { type: DataTypes.DECIMAL(18, 2), allowNull: false, defaultValue: 0 },
      received_date: DataTypes.DATEONLY,
      payment_method: { type: DataTypes.STRING(30), allowNull: false, defaultValue: 'BANK' },
      bank_ref: DataTypes.STRING(100),
      recorded_by: DataTypes.BIGINT.UNSIGNED,
      recorded_at: DataTypes.DATE,
      remark: DataTypes.STRING(500),
      created_at: DataTypes.DATE,
      updated_at: DataTypes.DATE,
    },
    { tableName: 'payment_receipt', timestamps: false, comment: '项目回款记录' },
  )

  // MySQL 5.7 忽略 CHECK，状态枚举放到模型层
  ArrivalRecord.addHook('beforeValidate', (row) => {
    const statusAllowed = ['PENDING', 'ARRIVED', 'DEBUGGING', 'COMPLETED', 'EXCEPTION']
    if (row.arrival_status && !statusAllowed.includes(row.arrival_status)) {
      throw new Error(`arrival_status 取值不合法：${row.arrival_status}`)
    }
    const resultAllowed = ['PENDING', 'PASS', 'FAIL']
    if (row.check_result && !resultAllowed.includes(row.check_result)) {
      throw new Error(`check_result 取值不合法：${row.check_result}`)
    }
    if (row.debug_result && !resultAllowed.includes(row.debug_result)) {
      throw new Error(`debug_result 取值不合法：${row.debug_result}`)
    }
  })

  AcceptanceBatch.addHook('beforeValidate', (row) => {
    const typeAllowed = ['PRE', 'FINAL', 'REWORK']
    if (row.batch_type && !typeAllowed.includes(row.batch_type)) {
      throw new Error(`batch_type 取值不合法：${row.batch_type}`)
    }
    const statusAllowed = ['PENDING', 'PASSED', 'FAILED', 'CANCELLED']
    if (row.batch_status && !statusAllowed.includes(row.batch_status)) {
      throw new Error(`batch_status 取值不合法：${row.batch_status}`)
    }
  })

  ProjectInvoice.addHook('beforeValidate', (row) => {
    const typeAllowed = ['VAT_SPECIAL', 'VAT_NORMAL', 'EXPORT']
    if (row.invoice_type && !typeAllowed.includes(row.invoice_type)) {
      throw new Error(`invoice_type 取值不合法：${row.invoice_type}`)
    }
    const statusAllowed = ['DRAFT', 'ISSUED', 'CANCELLED']
    if (row.invoice_status && !statusAllowed.includes(row.invoice_status)) {
      throw new Error(`invoice_status 取值不合法：${row.invoice_status}`)
    }
  })

  PaymentReceipt.addHook('beforeValidate', (row) => {
    const typeAllowed = ['PREPAY', 'PROGRESS', 'FINAL', 'OTHER']
    if (row.receipt_type && !typeAllowed.includes(row.receipt_type)) {
      throw new Error(`receipt_type 取值不合法：${row.receipt_type}`)
    }
    const statusAllowed = ['CONFIRMED', 'CANCELLED']
    if (row.receipt_status && !statusAllowed.includes(row.receipt_status)) {
      throw new Error(`receipt_status 取值不合法：${row.receipt_status}`)
    }
    const methodAllowed = ['BANK', 'ACCEPTANCE', 'OTHER']
    if (row.payment_method && !methodAllowed.includes(row.payment_method)) {
      throw new Error(`payment_method 取值不合法：${row.payment_method}`)
    }
  })

  return { ArrivalRecord, AcceptanceBatch, ProjectInvoice, PaymentReceipt }
}
