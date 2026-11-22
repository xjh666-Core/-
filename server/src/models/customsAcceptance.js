const { DataTypes } = require('sequelize')

/** 第九批：报关单 / 报关单证明细 / 客户签收单（3 张） */
module.exports = (sequelize) => {
  const CustomsDeclaration = sequelize.define(
    'customs_declaration',
    {
      id: { type: DataTypes.BIGINT.UNSIGNED, primaryKey: true, autoIncrement: true },
      project_id: { type: DataTypes.BIGINT.UNSIGNED, allowNull: false },
      notice_id: { type: DataTypes.BIGINT.UNSIGNED, allowNull: false },
      shipment_id: { type: DataTypes.BIGINT.UNSIGNED, allowNull: false, unique: true },
      declaration_code: { type: DataTypes.STRING(80), allowNull: false, unique: true },
      customs_type: { type: DataTypes.STRING(30), allowNull: false, defaultValue: 'NORMAL' },
      customs_status: { type: DataTypes.STRING(30), allowNull: false, defaultValue: 'DRAFT' },
      customs_broker: DataTypes.STRING(100),
      port_name: DataTypes.STRING(100),
      invoice_no: DataTypes.STRING(100),
      currency: { type: DataTypes.STRING(10), allowNull: false, defaultValue: 'CNY' },
      amount: { type: DataTypes.DECIMAL(18, 2), allowNull: false, defaultValue: 0 },
      declaration_date: DataTypes.DATEONLY,
      release_date: DataTypes.DATEONLY,
      submitted_by: DataTypes.BIGINT.UNSIGNED,
      submitted_at: DataTypes.DATE,
      released_by: DataTypes.BIGINT.UNSIGNED,
      released_at: DataTypes.DATE,
      remark: DataTypes.STRING(500),
      created_at: DataTypes.DATE,
      updated_at: DataTypes.DATE,
    },
    { tableName: 'customs_declaration', timestamps: false, comment: '报关单' },
  )

  const CustomsDocument = sequelize.define(
    'customs_document',
    {
      id: { type: DataTypes.BIGINT.UNSIGNED, primaryKey: true, autoIncrement: true },
      declaration_id: { type: DataTypes.BIGINT.UNSIGNED, allowNull: false },
      doc_type: { type: DataTypes.STRING(30), allowNull: false },
      doc_name: { type: DataTypes.STRING(100), allowNull: false },
      doc_no: DataTypes.STRING(100),
      doc_status: { type: DataTypes.STRING(20), allowNull: false, defaultValue: 'PENDING' },
      sort_order: { type: DataTypes.INTEGER, allowNull: false, defaultValue: 0 },
      ready_by: DataTypes.BIGINT.UNSIGNED,
      ready_at: DataTypes.DATE,
      remark: DataTypes.STRING(500),
      created_at: DataTypes.DATE,
      updated_at: DataTypes.DATE,
    },
    { tableName: 'customs_document', timestamps: false, comment: '报关单证明细' },
  )

  const CustomerAcceptance = sequelize.define(
    'customer_acceptance',
    {
      id: { type: DataTypes.BIGINT.UNSIGNED, primaryKey: true, autoIncrement: true },
      project_id: { type: DataTypes.BIGINT.UNSIGNED, allowNull: false },
      notice_id: { type: DataTypes.BIGINT.UNSIGNED, allowNull: false },
      shipment_id: { type: DataTypes.BIGINT.UNSIGNED, allowNull: false, unique: true },
      acceptance_code: { type: DataTypes.STRING(80), allowNull: false, unique: true },
      acceptance_status: { type: DataTypes.STRING(30), allowNull: false, defaultValue: 'PENDING' },
      accepted_qty: { type: DataTypes.DECIMAL(12, 3), allowNull: false, defaultValue: 1 },
      arrival_date: DataTypes.DATEONLY,
      sign_date: DataTypes.DATEONLY,
      signer_name: DataTypes.STRING(100),
      signer_title: DataTypes.STRING(100),
      issue_count: { type: DataTypes.INTEGER, allowNull: false, defaultValue: 0 },
      signed_by: DataTypes.BIGINT.UNSIGNED,
      signed_at: DataTypes.DATE,
      remark: DataTypes.STRING(500),
      created_at: DataTypes.DATE,
      updated_at: DataTypes.DATE,
    },
    { tableName: 'customer_acceptance', timestamps: false, comment: '客户签收单' },
  )

  // MySQL 5.7 忽略 CHECK，状态枚举放到模型层
  CustomsDeclaration.addHook('beforeValidate', (row) => {
    const typeAllowed = ['NORMAL', 'EXPRESS', 'EXEMPT']
    if (row.customs_type && !typeAllowed.includes(row.customs_type)) {
      throw new Error(`customs_type 取值不合法：${row.customs_type}`)
    }
    const statusAllowed = ['DRAFT', 'SUBMITTED', 'RELEASED', 'EXEMPT', 'CANCELLED']
    if (row.customs_status && !statusAllowed.includes(row.customs_status)) {
      throw new Error(`customs_status 取值不合法：${row.customs_status}`)
    }
  })

  CustomsDocument.addHook('beforeValidate', (row) => {
    const allowed = ['PENDING', 'READY', 'WAIVED']
    if (row.doc_status && !allowed.includes(row.doc_status)) {
      throw new Error(`doc_status 取值不合法：${row.doc_status}`)
    }
  })

  CustomerAcceptance.addHook('beforeValidate', (row) => {
    const allowed = ['PENDING', 'ACCEPTED', 'REJECTED', 'CONDITIONAL']
    if (row.acceptance_status && !allowed.includes(row.acceptance_status)) {
      throw new Error(`acceptance_status 取值不合法：${row.acceptance_status}`)
    }
  })

  return { CustomsDeclaration, CustomsDocument, CustomerAcceptance }
}
