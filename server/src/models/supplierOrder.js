const { DataTypes } = require('sequelize')

/** 第六批：供应商档案 / 采购订单 / 采购订单明细（3 张） */
module.exports = (sequelize) => {
  const Supplier = sequelize.define(
    'supplier',
    {
      id: { type: DataTypes.BIGINT.UNSIGNED, primaryKey: true, autoIncrement: true },
      supplier_code: { type: DataTypes.STRING(30), allowNull: false, unique: true },
      supplier_name: { type: DataTypes.STRING(200), allowNull: false, unique: true },
      short_name: DataTypes.STRING(80),
      category: { type: DataTypes.STRING(30), allowNull: false, defaultValue: 'OTHER' },
      contact_name: DataTypes.STRING(50),
      contact_phone: DataTypes.STRING(30),
      email: DataTypes.STRING(100),
      address: DataTypes.STRING(200),
      tax_no: DataTypes.STRING(50),
      credit_level: DataTypes.STRING(20),
      supplier_status: { type: DataTypes.STRING(20), allowNull: false, defaultValue: 'ACTIVE' },
      remark: DataTypes.STRING(500),
      created_at: DataTypes.DATE,
      updated_at: DataTypes.DATE,
    },
    { tableName: 'supplier', timestamps: false, comment: '供应商档案表' },
  )

  const PurchaseOrder = sequelize.define(
    'purchase_order',
    {
      id: { type: DataTypes.BIGINT.UNSIGNED, primaryKey: true, autoIncrement: true },
      project_id: { type: DataTypes.BIGINT.UNSIGNED, allowNull: false },
      requisition_id: DataTypes.BIGINT.UNSIGNED,
      supplier_id: DataTypes.BIGINT.UNSIGNED,
      supplier_name: { type: DataTypes.STRING(200), allowNull: false },
      po_code: { type: DataTypes.STRING(60), allowNull: false, unique: true },
      po_status: { type: DataTypes.STRING(30), allowNull: false, defaultValue: 'DRAFT' },
      order_date: DataTypes.DATEONLY,
      expected_date: DataTypes.DATEONLY,
      total_amount: { type: DataTypes.DECIMAL(18, 2), allowNull: false, defaultValue: 0 },
      currency_code: { type: DataTypes.CHAR(3), allowNull: false, defaultValue: 'CNY' },
      created_by: DataTypes.BIGINT.UNSIGNED,
      issued_by: DataTypes.BIGINT.UNSIGNED,
      issued_at: DataTypes.DATE,
      received_at: DataTypes.DATE,
      remark: DataTypes.TEXT,
      created_at: DataTypes.DATE,
      updated_at: DataTypes.DATE,
    },
    { tableName: 'purchase_order', timestamps: false, comment: '采购订单表' },
  )

  const PurchaseOrderItem = sequelize.define(
    'purchase_order_item',
    {
      id: { type: DataTypes.BIGINT.UNSIGNED, primaryKey: true, autoIncrement: true },
      order_id: { type: DataTypes.BIGINT.UNSIGNED, allowNull: false },
      requisition_item_id: DataTypes.BIGINT.UNSIGNED,
      bom_item_id: DataTypes.BIGINT.UNSIGNED,
      material_code: DataTypes.STRING(80),
      material_name: { type: DataTypes.STRING(200), allowNull: false },
      spec_model: DataTypes.STRING(200),
      quantity: { type: DataTypes.DECIMAL(12, 3), allowNull: false, defaultValue: 0 },
      unit: DataTypes.STRING(20),
      unit_price: { type: DataTypes.DECIMAL(18, 4), allowNull: false, defaultValue: 0 },
      amount: { type: DataTypes.DECIMAL(18, 2), allowNull: false, defaultValue: 0 },
      received_qty: { type: DataTypes.DECIMAL(12, 3), allowNull: false, defaultValue: 0 },
      remark: DataTypes.STRING(500),
      sort_order: { type: DataTypes.INTEGER, allowNull: false, defaultValue: 0 },
      created_at: DataTypes.DATE,
    },
    { tableName: 'purchase_order_item', timestamps: false, comment: '采购订单明细表' },
  )

  Supplier.addHook('beforeValidate', (row) => {
    const categories = ['MECHANICAL', 'ELECTRICAL', 'ELECTRONIC', 'STANDARD', 'MACHINED', 'OTHER']
    if (row.category && !categories.includes(row.category)) throw new Error(`category 取值不合法：${row.category}`)
    if (row.supplier_status && !['ACTIVE', 'INACTIVE'].includes(row.supplier_status)) {
      throw new Error(`supplier_status 取值不合法：${row.supplier_status}`)
    }
  })

  PurchaseOrder.addHook('beforeValidate', (row) => {
    const allowed = ['DRAFT', 'ISSUED', 'PARTIAL', 'RECEIVED', 'CANCELLED']
    if (row.po_status && !allowed.includes(row.po_status)) throw new Error(`po_status 取值不合法：${row.po_status}`)
  })

  return { Supplier, PurchaseOrder, PurchaseOrderItem }
}
