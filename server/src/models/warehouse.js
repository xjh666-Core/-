const { DataTypes } = require('sequelize')

/** 第七批：来料检验 / 外购入库 / 领料出库（6 张） */
module.exports = (sequelize) => {
  const IncomingInspection = sequelize.define(
    'incoming_inspection',
    {
      id: { type: DataTypes.BIGINT.UNSIGNED, primaryKey: true, autoIncrement: true },
      project_id: { type: DataTypes.BIGINT.UNSIGNED, allowNull: false },
      po_id: { type: DataTypes.BIGINT.UNSIGNED, allowNull: false },
      inspection_code: { type: DataTypes.STRING(70), allowNull: false, unique: true },
      inspection_status: { type: DataTypes.STRING(30), allowNull: false, defaultValue: 'PENDING' },
      disposition: DataTypes.STRING(30),
      total_qty: { type: DataTypes.DECIMAL(12, 3), allowNull: false, defaultValue: 0 },
      pass_qty: { type: DataTypes.DECIMAL(12, 3), allowNull: false, defaultValue: 0 },
      ng_qty: { type: DataTypes.DECIMAL(12, 3), allowNull: false, defaultValue: 0 },
      inspector_id: DataTypes.BIGINT.UNSIGNED,
      received_at: DataTypes.DATE,
      inspected_at: DataTypes.DATE,
      remark: DataTypes.STRING(500),
      created_at: DataTypes.DATE,
      updated_at: DataTypes.DATE,
    },
    { tableName: 'incoming_inspection', timestamps: false, comment: '来料检验单' },
  )

  const IncomingInspectionItem = sequelize.define(
    'incoming_inspection_item',
    {
      id: { type: DataTypes.BIGINT.UNSIGNED, primaryKey: true, autoIncrement: true },
      inspection_id: { type: DataTypes.BIGINT.UNSIGNED, allowNull: false },
      po_item_id: DataTypes.BIGINT.UNSIGNED,
      material_code: DataTypes.STRING(80),
      material_name: { type: DataTypes.STRING(200), allowNull: false },
      spec_model: DataTypes.STRING(200),
      unit: DataTypes.STRING(20),
      received_qty: { type: DataTypes.DECIMAL(12, 3), allowNull: false, defaultValue: 0 },
      pass_qty: { type: DataTypes.DECIMAL(12, 3), allowNull: false, defaultValue: 0 },
      ng_qty: { type: DataTypes.DECIMAL(12, 3), allowNull: false, defaultValue: 0 },
      unit_price: { type: DataTypes.DECIMAL(18, 4), allowNull: false, defaultValue: 0 },
      result: { type: DataTypes.STRING(20), allowNull: false, defaultValue: 'PENDING' },
      remark: DataTypes.STRING(500),
      sort_order: { type: DataTypes.INTEGER, allowNull: false, defaultValue: 0 },
      created_at: DataTypes.DATE,
    },
    { tableName: 'incoming_inspection_item', timestamps: false, comment: '来料检验明细' },
  )

  const StockIn = sequelize.define(
    'stock_in',
    {
      id: { type: DataTypes.BIGINT.UNSIGNED, primaryKey: true, autoIncrement: true },
      project_id: { type: DataTypes.BIGINT.UNSIGNED, allowNull: false },
      po_id: { type: DataTypes.BIGINT.UNSIGNED, allowNull: false },
      inspection_id: DataTypes.BIGINT.UNSIGNED,
      stock_in_code: { type: DataTypes.STRING(70), allowNull: false, unique: true },
      warehouse: { type: DataTypes.STRING(50), allowNull: false, defaultValue: 'MAIN' },
      stock_in_status: { type: DataTypes.STRING(30), allowNull: false, defaultValue: 'DRAFT' },
      total_qty: { type: DataTypes.DECIMAL(12, 3), allowNull: false, defaultValue: 0 },
      total_amount: { type: DataTypes.DECIMAL(18, 2), allowNull: false, defaultValue: 0 },
      confirmed_by: DataTypes.BIGINT.UNSIGNED,
      confirmed_at: DataTypes.DATE,
      remark: DataTypes.STRING(500),
      created_at: DataTypes.DATE,
      updated_at: DataTypes.DATE,
    },
    { tableName: 'stock_in', timestamps: false, comment: '外购入库单' },
  )

  const StockInItem = sequelize.define(
    'stock_in_item',
    {
      id: { type: DataTypes.BIGINT.UNSIGNED, primaryKey: true, autoIncrement: true },
      stock_in_id: { type: DataTypes.BIGINT.UNSIGNED, allowNull: false },
      po_item_id: DataTypes.BIGINT.UNSIGNED,
      material_code: DataTypes.STRING(80),
      material_name: { type: DataTypes.STRING(200), allowNull: false },
      spec_model: DataTypes.STRING(200),
      unit: DataTypes.STRING(20),
      quantity: { type: DataTypes.DECIMAL(12, 3), allowNull: false, defaultValue: 0 },
      unit_price: { type: DataTypes.DECIMAL(18, 4), allowNull: false, defaultValue: 0 },
      amount: { type: DataTypes.DECIMAL(18, 2), allowNull: false, defaultValue: 0 },
      sort_order: { type: DataTypes.INTEGER, allowNull: false, defaultValue: 0 },
      created_at: DataTypes.DATE,
    },
    { tableName: 'stock_in_item', timestamps: false, comment: '外购入库明细' },
  )

  const MaterialIssue = sequelize.define(
    'material_issue',
    {
      id: { type: DataTypes.BIGINT.UNSIGNED, primaryKey: true, autoIncrement: true },
      project_id: { type: DataTypes.BIGINT.UNSIGNED, allowNull: false },
      bom_id: DataTypes.BIGINT.UNSIGNED,
      issue_code: { type: DataTypes.STRING(60), allowNull: false, unique: true },
      issue_type: { type: DataTypes.STRING(30), allowNull: false, defaultValue: 'PRODUCTION' },
      issue_status: { type: DataTypes.STRING(30), allowNull: false, defaultValue: 'DRAFT' },
      requested_by: DataTypes.BIGINT.UNSIGNED,
      confirmed_by: DataTypes.BIGINT.UNSIGNED,
      confirmed_at: DataTypes.DATE,
      total_qty: { type: DataTypes.DECIMAL(12, 3), allowNull: false, defaultValue: 0 },
      remark: DataTypes.STRING(500),
      created_at: DataTypes.DATE,
      updated_at: DataTypes.DATE,
    },
    { tableName: 'material_issue', timestamps: false, comment: '领料单' },
  )

  const MaterialIssueItem = sequelize.define(
    'material_issue_item',
    {
      id: { type: DataTypes.BIGINT.UNSIGNED, primaryKey: true, autoIncrement: true },
      issue_id: { type: DataTypes.BIGINT.UNSIGNED, allowNull: false },
      bom_item_id: DataTypes.BIGINT.UNSIGNED,
      material_code: DataTypes.STRING(80),
      material_name: { type: DataTypes.STRING(200), allowNull: false },
      spec_model: DataTypes.STRING(200),
      unit: DataTypes.STRING(20),
      required_qty: { type: DataTypes.DECIMAL(12, 3), allowNull: false, defaultValue: 0 },
      issued_qty: { type: DataTypes.DECIMAL(12, 3), allowNull: false, defaultValue: 0 },
      unit_price: { type: DataTypes.DECIMAL(18, 4), allowNull: false, defaultValue: 0 },
      amount: { type: DataTypes.DECIMAL(18, 2), allowNull: false, defaultValue: 0 },
      sort_order: { type: DataTypes.INTEGER, allowNull: false, defaultValue: 0 },
      created_at: DataTypes.DATE,
    },
    { tableName: 'material_issue_item', timestamps: false, comment: '领料明细' },
  )

  IncomingInspection.addHook('beforeValidate', (row) => {
    if (!['PENDING', 'PASSED', 'FAILED', 'CONCESSION'].includes(row.inspection_status)) {
      throw new Error(`inspection_status 取值不合法：${row.inspection_status}`)
    }
    if (row.disposition && !['RETURN', 'REPLACE', 'CONCESSION'].includes(row.disposition)) {
      throw new Error(`disposition 取值不合法：${row.disposition}`)
    }
  })
  StockIn.addHook('beforeValidate', (row) => {
    if (!['DRAFT', 'CONFIRMED', 'CANCELLED'].includes(row.stock_in_status)) {
      throw new Error(`stock_in_status 取值不合法：${row.stock_in_status}`)
    }
  })
  MaterialIssue.addHook('beforeValidate', (row) => {
    if (!['DRAFT', 'CONFIRMED', 'CANCELLED'].includes(row.issue_status)) {
      throw new Error(`issue_status 取值不合法：${row.issue_status}`)
    }
  })

  return { IncomingInspection, IncomingInspectionItem, StockIn, StockInItem, MaterialIssue, MaterialIssueItem }
}
