const { DataTypes } = require('sequelize')

/** 第二批：客户与项目核心表（5 张） */
module.exports = (sequelize) => {
  const Customer = sequelize.define(
    'customer',
    {
      id: { type: DataTypes.BIGINT.UNSIGNED, primaryKey: true, autoIncrement: true },
      customer_code: { type: DataTypes.STRING(50), allowNull: false, unique: true },
      customer_name: { type: DataTypes.STRING(200), allowNull: false },
      customer_type: DataTypes.STRING(30),
      contact_person: DataTypes.STRING(50),
      contact_phone: DataTypes.STRING(30),
      contact_email: DataTypes.STRING(100),
      country: DataTypes.STRING(80),
      province: DataTypes.STRING(80),
      city: DataTypes.STRING(80),
      address: DataTypes.STRING(500),
      tax_number: DataTypes.STRING(100),
      status: { type: DataTypes.TINYINT, allowNull: false, defaultValue: 1 },
      remark: DataTypes.STRING(1000),
      created_by: DataTypes.BIGINT.UNSIGNED,
      created_at: DataTypes.DATE,
      updated_at: DataTypes.DATE,
    },
    { tableName: 'customer', timestamps: false, comment: '客户信息表' },
  )

  const CustomerUser = sequelize.define(
    'customer_user',
    {
      id: { type: DataTypes.BIGINT.UNSIGNED, primaryKey: true, autoIncrement: true },
      customer_id: { type: DataTypes.BIGINT.UNSIGNED, allowNull: false },
      user_id: { type: DataTypes.BIGINT.UNSIGNED, allowNull: false },
      is_primary_contact: { type: DataTypes.TINYINT, allowNull: false, defaultValue: 0 },
      status: { type: DataTypes.TINYINT, allowNull: false, defaultValue: 1 },
      created_at: DataTypes.DATE,
    },
    { tableName: 'customer_user', timestamps: false, comment: '客户账号关联表' },
  )

  const Project = sequelize.define(
    'project',
    {
      id: { type: DataTypes.BIGINT.UNSIGNED, primaryKey: true, autoIncrement: true },
      project_code: { type: DataTypes.STRING(50), allowNull: false },
      project_name: { type: DataTypes.STRING(200), allowNull: false },
      project_no: { type: DataTypes.STRING(100) }, // 表格中的项目号
      customer_id: { type: DataTypes.BIGINT.UNSIGNED, allowNull: true },
      project_manager_id: DataTypes.BIGINT.UNSIGNED,
      pm_name: DataTypes.STRING(100), // 直接存储名字，以防关联不到
      project_engineer_id: DataTypes.BIGINT.UNSIGNED,
      pa_id: DataTypes.BIGINT.UNSIGNED,
      pa_name: DataTypes.STRING(100), // 直接存储名字
      project_type: DataTypes.STRING(50),
      project_status: { type: DataTypes.STRING(100), allowNull: false, defaultValue: 'CONCEPT' },
      quantity: { type: DataTypes.INTEGER, defaultValue: 1 },
      shipping_location: DataTypes.STRING(200),
      shipping_country: DataTypes.STRING(100),
      risk_level: { type: DataTypes.STRING(50), defaultValue: 'LOW' },
      progress_status: { type: DataTypes.TEXT }, // 对应进度状态（更新这一栏的状态）
      eta: DataTypes.STRING(50), // 可能是日期也可能是“待定”
      highlight_issues: DataTypes.TEXT, // 对应 Highlight Issues
      current_stage_delay: { type: DataTypes.INTEGER, defaultValue: 0 },
      shipping_risk: DataTypes.STRING(200),
      start_date: DataTypes.DATEONLY,
      planned_delivery_date: DataTypes.DATEONLY,
      actual_delivery_date: DataTypes.DATEONLY,
      contract_no: DataTypes.STRING(100),
      contract_amount: DataTypes.DECIMAL(18, 2),
      currency_code: { type: DataTypes.CHAR(3), allowNull: false, defaultValue: 'CNY' },
      project_description: DataTypes.TEXT,
      created_by: DataTypes.BIGINT.UNSIGNED,
      created_at: DataTypes.DATE,
      updated_at: DataTypes.DATE,
      archived_at: DataTypes.DATE,
    },
    { tableName: 'project', timestamps: false, comment: '项目主表' },
  )

  const ProjectMember = sequelize.define(
    'project_member',
    {
      id: { type: DataTypes.BIGINT.UNSIGNED, primaryKey: true, autoIncrement: true },
      project_id: { type: DataTypes.BIGINT.UNSIGNED, allowNull: false },
      user_id: { type: DataTypes.BIGINT.UNSIGNED, allowNull: false },
      role_id: DataTypes.BIGINT.UNSIGNED,
      member_duty: DataTypes.STRING(255),
      is_lead: { type: DataTypes.TINYINT, allowNull: false, defaultValue: 0 },
      joined_at: DataTypes.DATE,
      left_at: DataTypes.DATE,
      status: { type: DataTypes.TINYINT, allowNull: false, defaultValue: 1 },
      created_by: DataTypes.BIGINT.UNSIGNED,
      created_at: DataTypes.DATE,
    },
    { tableName: 'project_member', timestamps: false, comment: '项目成员表' },
  )

  const ProjectCustomerAccess = sequelize.define(
    'project_customer_access',
    {
      id: { type: DataTypes.BIGINT.UNSIGNED, primaryKey: true, autoIncrement: true },
      project_id: { type: DataTypes.BIGINT.UNSIGNED, allowNull: false },
      customer_user_id: { type: DataTypes.BIGINT.UNSIGNED, allowNull: false },
      access_scope: { type: DataTypes.STRING(30), allowNull: false, defaultValue: 'STANDARD' },
      granted_by: DataTypes.BIGINT.UNSIGNED,
      granted_at: DataTypes.DATE,
      expires_at: DataTypes.DATE,
      status: { type: DataTypes.TINYINT, allowNull: false, defaultValue: 1 },
    },
    { tableName: 'project_customer_access', timestamps: false, comment: '客户项目访问授权表' },
  )

  return { Customer, CustomerUser, Project, ProjectMember, ProjectCustomerAccess }
}
