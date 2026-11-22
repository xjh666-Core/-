const { DataTypes } = require('sequelize')

/** 第八批：生产执行 / OQC 出货检验 / 出货单（3 张） */
module.exports = (sequelize) => {
  const ProductionExecution = sequelize.define(
    'production_execution',
    {
      id: { type: DataTypes.BIGINT.UNSIGNED, primaryKey: true, autoIncrement: true },
      project_id: { type: DataTypes.BIGINT.UNSIGNED, allowNull: false },
      notice_id: { type: DataTypes.BIGINT.UNSIGNED, allowNull: false },
      execution_code: { type: DataTypes.STRING(70), allowNull: false, unique: true },
      production_status: { type: DataTypes.STRING(30), allowNull: false, defaultValue: 'WAITING' },
      assembly_qty: { type: DataTypes.DECIMAL(12, 3), allowNull: false, defaultValue: 1 },
      assembly_owner_id: DataTypes.BIGINT.UNSIGNED,
      debug_owner_id: DataTypes.BIGINT.UNSIGNED,
      assembly_start_date: DataTypes.DATEONLY,
      assembly_end_date: DataTypes.DATEONLY,
      debug_start_date: DataTypes.DATEONLY,
      debug_end_date: DataTypes.DATEONLY,
      debug_result: { type: DataTypes.STRING(20), allowNull: false, defaultValue: 'PENDING' },
      issue_count: { type: DataTypes.INTEGER, allowNull: false, defaultValue: 0 },
      remark: DataTypes.STRING(500),
      created_by: DataTypes.BIGINT.UNSIGNED,
      created_at: DataTypes.DATE,
      updated_at: DataTypes.DATE,
    },
    { tableName: 'production_execution', timestamps: false, comment: '生产执行单' },
  )

  const OqcInspection = sequelize.define(
    'oqc_inspection',
    {
      id: { type: DataTypes.BIGINT.UNSIGNED, primaryKey: true, autoIncrement: true },
      project_id: { type: DataTypes.BIGINT.UNSIGNED, allowNull: false },
      notice_id: { type: DataTypes.BIGINT.UNSIGNED, allowNull: false },
      execution_id: { type: DataTypes.BIGINT.UNSIGNED, allowNull: false },
      oqc_code: { type: DataTypes.STRING(70), allowNull: false, unique: true },
      oqc_status: { type: DataTypes.STRING(30), allowNull: false, defaultValue: 'PENDING' },
      disposition: DataTypes.STRING(30),
      inspection_qty: { type: DataTypes.DECIMAL(12, 3), allowNull: false, defaultValue: 1 },
      pass_qty: { type: DataTypes.DECIMAL(12, 3), allowNull: false, defaultValue: 0 },
      ng_qty: { type: DataTypes.DECIMAL(12, 3), allowNull: false, defaultValue: 0 },
      inspector_id: DataTypes.BIGINT.UNSIGNED,
      inspected_at: DataTypes.DATE,
      remark: DataTypes.STRING(500),
      created_at: DataTypes.DATE,
      updated_at: DataTypes.DATE,
    },
    { tableName: 'oqc_inspection', timestamps: false, comment: 'OQC出货检验单' },
  )

  const Shipment = sequelize.define(
    'shipment',
    {
      id: { type: DataTypes.BIGINT.UNSIGNED, primaryKey: true, autoIncrement: true },
      project_id: { type: DataTypes.BIGINT.UNSIGNED, allowNull: false },
      notice_id: { type: DataTypes.BIGINT.UNSIGNED, allowNull: false },
      oqc_id: { type: DataTypes.BIGINT.UNSIGNED, allowNull: false },
      shipment_code: { type: DataTypes.STRING(70), allowNull: false, unique: true },
      shipment_status: { type: DataTypes.STRING(30), allowNull: false, defaultValue: 'DRAFT' },
      packing_qty: { type: DataTypes.DECIMAL(12, 3), allowNull: false, defaultValue: 1 },
      package_count: { type: DataTypes.INTEGER, allowNull: false, defaultValue: 1 },
      gross_weight: DataTypes.DECIMAL(12, 3),
      destination: DataTypes.STRING(200),
      carrier: DataTypes.STRING(100),
      tracking_no: DataTypes.STRING(100),
      etd: DataTypes.DATEONLY,
      ship_date: DataTypes.DATEONLY,
      confirmed_by: DataTypes.BIGINT.UNSIGNED,
      confirmed_at: DataTypes.DATE,
      remark: DataTypes.STRING(500),
      created_at: DataTypes.DATE,
      updated_at: DataTypes.DATE,
    },
    { tableName: 'shipment', timestamps: false, comment: '出货单' },
  )

  // MySQL 5.7 忽略 CHECK，状态枚举放到模型层
  ProductionExecution.addHook('beforeValidate', (row) => {
    const allowed = ['WAITING', 'ASSEMBLING', 'DEBUGGING', 'OQC', 'READY', 'SHIPPED', 'CANCELLED']
    if (row.production_status && !allowed.includes(row.production_status)) {
      throw new Error(`production_status 取值不合法：${row.production_status}`)
    }
    const debugAllowed = ['PENDING', 'PASS', 'FAIL']
    if (row.debug_result && !debugAllowed.includes(row.debug_result)) {
      throw new Error(`debug_result 取值不合法：${row.debug_result}`)
    }
  })

  OqcInspection.addHook('beforeValidate', (row) => {
    const allowed = ['PENDING', 'PASSED', 'FAILED', 'CONCESSION']
    if (row.oqc_status && !allowed.includes(row.oqc_status)) {
      throw new Error(`oqc_status 取值不合法：${row.oqc_status}`)
    }
    const dispositionAllowed = ['REWORK', 'RETURN', 'CONCESSION']
    if (row.disposition && !dispositionAllowed.includes(row.disposition)) {
      throw new Error(`disposition 取值不合法：${row.disposition}`)
    }
  })

  Shipment.addHook('beforeValidate', (row) => {
    const allowed = ['DRAFT', 'SHIPPED', 'CANCELLED']
    if (row.shipment_status && !allowed.includes(row.shipment_status)) {
      throw new Error(`shipment_status 取值不合法：${row.shipment_status}`)
    }
  })

  return { ProductionExecution, OqcInspection, Shipment }
}
