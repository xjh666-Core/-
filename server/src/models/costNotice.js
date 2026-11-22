const { DataTypes } = require('sequelize')

/** 第四批：CA 成本分析、成本明细、生产通知单（3 张） */
module.exports = (sequelize) => {
  const ProjectCostAnalysis = sequelize.define(
    'project_cost_analysis',
    {
      id: { type: DataTypes.BIGINT.UNSIGNED, primaryKey: true, autoIncrement: true },
      project_id: { type: DataTypes.BIGINT.UNSIGNED, allowNull: false },
      cost_code: { type: DataTypes.STRING(50), allowNull: false, unique: true },
      version: { type: DataTypes.INTEGER, allowNull: false, defaultValue: 1 },
      cost_status: { type: DataTypes.STRING(30), allowNull: false, defaultValue: 'DRAFT' },
      total_amount: { type: DataTypes.DECIMAL(18, 2), allowNull: false, defaultValue: 0 },
      currency_code: { type: DataTypes.CHAR(3), allowNull: false, defaultValue: 'CNY' },
      prepared_by: DataTypes.BIGINT.UNSIGNED,
      submitted_by: DataTypes.BIGINT.UNSIGNED,
      submitted_at: DataTypes.DATE,
      approved_by: DataTypes.BIGINT.UNSIGNED,
      approved_at: DataTypes.DATE,
      valid_from: DataTypes.DATEONLY,
      valid_to: DataTypes.DATEONLY,
      remark: DataTypes.TEXT,
      created_by: DataTypes.BIGINT.UNSIGNED,
      created_at: DataTypes.DATE,
      updated_at: DataTypes.DATE,
    },
    { tableName: 'project_cost_analysis', timestamps: false, comment: 'CA成本分析表' },
  )

  const ProjectCostItem = sequelize.define(
    'project_cost_item',
    {
      id: { type: DataTypes.BIGINT.UNSIGNED, primaryKey: true, autoIncrement: true },
      cost_analysis_id: { type: DataTypes.BIGINT.UNSIGNED, allowNull: false },
      item_category: { type: DataTypes.STRING(30), allowNull: false, defaultValue: 'MATERIAL' },
      item_name: { type: DataTypes.STRING(200), allowNull: false },
      spec_model: DataTypes.STRING(200),
      quantity: { type: DataTypes.DECIMAL(12, 3), allowNull: false, defaultValue: 0 },
      unit: DataTypes.STRING(20),
      unit_price: { type: DataTypes.DECIMAL(18, 4), allowNull: false, defaultValue: 0 },
      amount: { type: DataTypes.DECIMAL(18, 2), allowNull: false, defaultValue: 0 },
      price_source: { type: DataTypes.STRING(30), allowNull: false, defaultValue: 'LATEST_PURCHASE' },
      supplier_name: DataTypes.STRING(200),
      last_purchase_at: DataTypes.DATEONLY,
      remark: DataTypes.STRING(500),
      sort_order: { type: DataTypes.INTEGER, allowNull: false, defaultValue: 0 },
      created_at: DataTypes.DATE,
    },
    { tableName: 'project_cost_item', timestamps: false, comment: 'CA成本明细表' },
  )

  const ProductionNotice = sequelize.define(
    'production_notice',
    {
      id: { type: DataTypes.BIGINT.UNSIGNED, primaryKey: true, autoIncrement: true },
      project_id: { type: DataTypes.BIGINT.UNSIGNED, allowNull: false },
      notice_no: { type: DataTypes.STRING(50), allowNull: false, unique: true },
      version: { type: DataTypes.INTEGER, allowNull: false, defaultValue: 1 },
      notice_status: { type: DataTypes.STRING(30), allowNull: false, defaultValue: 'DRAFT' },
      plan_owner_user_id: DataTypes.BIGINT.UNSIGNED,
      issued_by: DataTypes.BIGINT.UNSIGNED,
      issued_at: DataTypes.DATE,
      planned_kickoff_date: DataTypes.DATEONLY,
      planned_assembly_start: DataTypes.DATEONLY,
      planned_assembly_end: DataTypes.DATEONLY,
      planned_debug_start: DataTypes.DATEONLY,
      planned_debug_end: DataTypes.DATEONLY,
      planned_delivery_date: DataTypes.DATEONLY,
      packaging_required: { type: DataTypes.TINYINT, allowNull: false, defaultValue: 1 },
      notice_content: DataTypes.TEXT,
      remark: DataTypes.STRING(500),
      created_by: DataTypes.BIGINT.UNSIGNED,
      created_at: DataTypes.DATE,
      updated_at: DataTypes.DATE,
    },
    { tableName: 'production_notice', timestamps: false, comment: '生产通知单' },
  )

  // 轻量校验（MySQL 5.7 会忽略 CHECK 约束，放到模型层）
  ProjectCostAnalysis.addHook('beforeValidate', (row) => {
    const allowed = ['DRAFT', 'SUBMITTED', 'APPROVED', 'REJECTED', 'ARCHIVED']
    if (row.cost_status && !allowed.includes(row.cost_status)) {
      throw new Error(`cost_status 取值不合法：${row.cost_status}`)
    }
  })

  ProductionNotice.addHook('beforeValidate', (row) => {
    const allowed = ['DRAFT', 'RELEASED', 'IN_PROGRESS', 'COMPLETED', 'CANCELLED']
    if (row.notice_status && !allowed.includes(row.notice_status)) {
      throw new Error(`notice_status 取值不合法：${row.notice_status}`)
    }
  })

  return { ProjectCostAnalysis, ProjectCostItem, ProductionNotice }
}
