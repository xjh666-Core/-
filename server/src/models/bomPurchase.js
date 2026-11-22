const { DataTypes } = require('sequelize')

/** 第五批：项目 BOM / BOM 明细 / 采购申请 / 采购申请明细（4 张） */
module.exports = (sequelize) => {
  const ProjectBom = sequelize.define(
    'project_bom',
    {
      id: { type: DataTypes.BIGINT.UNSIGNED, primaryKey: true, autoIncrement: true },
      project_id: { type: DataTypes.BIGINT.UNSIGNED, allowNull: false },
      bom_code: { type: DataTypes.STRING(50), allowNull: false, unique: true },
      bom_type: { type: DataTypes.STRING(30), allowNull: false, defaultValue: 'MECHANICAL' },
      version: { type: DataTypes.INTEGER, allowNull: false, defaultValue: 1 },
      bom_status: { type: DataTypes.STRING(30), allowNull: false, defaultValue: 'DRAFT' },
      item_count: { type: DataTypes.INTEGER, allowNull: false, defaultValue: 0 },
      total_amount: { type: DataTypes.DECIMAL(18, 2), allowNull: false, defaultValue: 0 },
      prepared_by: DataTypes.BIGINT.UNSIGNED,
      released_by: DataTypes.BIGINT.UNSIGNED,
      released_at: DataTypes.DATE,
      remark: DataTypes.STRING(500),
      created_by: DataTypes.BIGINT.UNSIGNED,
      created_at: DataTypes.DATE,
      updated_at: DataTypes.DATE,
    },
    { tableName: 'project_bom', timestamps: false, comment: '项目BOM表' },
  )

  const ProjectBomItem = sequelize.define(
    'project_bom_item',
    {
      id: { type: DataTypes.BIGINT.UNSIGNED, primaryKey: true, autoIncrement: true },
      bom_id: { type: DataTypes.BIGINT.UNSIGNED, allowNull: false },
      material_code: DataTypes.STRING(80),
      material_name: { type: DataTypes.STRING(200), allowNull: false },
      spec_model: DataTypes.STRING(200),
      quantity: { type: DataTypes.DECIMAL(12, 3), allowNull: false, defaultValue: 0 },
      unit: DataTypes.STRING(20),
      material_type: { type: DataTypes.STRING(30), allowNull: false, defaultValue: 'PURCHASED' },
      supplier_name: DataTypes.STRING(200),
      unit_price: { type: DataTypes.DECIMAL(18, 4), allowNull: false, defaultValue: 0 },
      amount: { type: DataTypes.DECIMAL(18, 2), allowNull: false, defaultValue: 0 },
      lead_time_days: DataTypes.INTEGER,
      is_long_lead: { type: DataTypes.TINYINT, allowNull: false, defaultValue: 0 },
      remark: DataTypes.STRING(500),
      sort_order: { type: DataTypes.INTEGER, allowNull: false, defaultValue: 0 },
      created_at: DataTypes.DATE,
    },
    { tableName: 'project_bom_item', timestamps: false, comment: 'BOM明细表' },
  )

  const PurchaseRequisition = sequelize.define(
    'purchase_requisition',
    {
      id: { type: DataTypes.BIGINT.UNSIGNED, primaryKey: true, autoIncrement: true },
      project_id: { type: DataTypes.BIGINT.UNSIGNED, allowNull: false },
      req_code: { type: DataTypes.STRING(50), allowNull: false, unique: true },
      version: { type: DataTypes.INTEGER, allowNull: false, defaultValue: 1 },
      req_status: { type: DataTypes.STRING(30), allowNull: false, defaultValue: 'DRAFT' },
      requested_by: DataTypes.BIGINT.UNSIGNED,
      submitted_by: DataTypes.BIGINT.UNSIGNED,
      submitted_at: DataTypes.DATE,
      approved_by: DataTypes.BIGINT.UNSIGNED,
      approved_at: DataTypes.DATE,
      ordered_at: DataTypes.DATE,
      required_date: DataTypes.DATEONLY,
      total_amount: { type: DataTypes.DECIMAL(18, 2), allowNull: false, defaultValue: 0 },
      currency_code: { type: DataTypes.CHAR(3), allowNull: false, defaultValue: 'CNY' },
      remark: DataTypes.TEXT,
      created_by: DataTypes.BIGINT.UNSIGNED,
      created_at: DataTypes.DATE,
      updated_at: DataTypes.DATE,
    },
    { tableName: 'purchase_requisition', timestamps: false, comment: '采购申请表' },
  )

  const PurchaseRequisitionItem = sequelize.define(
    'purchase_requisition_item',
    {
      id: { type: DataTypes.BIGINT.UNSIGNED, primaryKey: true, autoIncrement: true },
      requisition_id: { type: DataTypes.BIGINT.UNSIGNED, allowNull: false },
      bom_item_id: DataTypes.BIGINT.UNSIGNED,
      material_code: DataTypes.STRING(80),
      material_name: { type: DataTypes.STRING(200), allowNull: false },
      spec_model: DataTypes.STRING(200),
      quantity: { type: DataTypes.DECIMAL(12, 3), allowNull: false, defaultValue: 0 },
      unit: DataTypes.STRING(20),
      unit_price: { type: DataTypes.DECIMAL(18, 4), allowNull: false, defaultValue: 0 },
      amount: { type: DataTypes.DECIMAL(18, 2), allowNull: false, defaultValue: 0 },
      supplier_name: DataTypes.STRING(200),
      required_date: DataTypes.DATEONLY,
      remark: DataTypes.STRING(500),
      sort_order: { type: DataTypes.INTEGER, allowNull: false, defaultValue: 0 },
      created_at: DataTypes.DATE,
    },
    { tableName: 'purchase_requisition_item', timestamps: false, comment: '采购申请明细表' },
  )

  // MySQL 5.7 会忽略 CHECK，状态枚举放到模型层
  ProjectBom.addHook('beforeValidate', (row) => {
    const allowed = ['DRAFT', 'RELEASED', 'ARCHIVED']
    if (row.bom_status && !allowed.includes(row.bom_status)) throw new Error(`bom_status 取值不合法：${row.bom_status}`)
  })

  PurchaseRequisition.addHook('beforeValidate', (row) => {
    const allowed = ['DRAFT', 'SUBMITTED', 'APPROVED', 'REJECTED', 'ORDERED', 'CANCELLED']
    if (row.req_status && !allowed.includes(row.req_status)) throw new Error(`req_status 取值不合法：${row.req_status}`)
  })

  return { ProjectBom, ProjectBomItem, PurchaseRequisition, PurchaseRequisitionItem }
}
