const { DataTypes } = require('sequelize')

/**
 * 第一批：系统基础数据表（7 张）
 * 字段名与数据库列名完全一致，不做 camelCase 映射；
 * 对外输出由 utils/serialize.js 统一转成驼峰。
 */
module.exports = (sequelize) => {
  const SysUser = sequelize.define(
    'sys_user',
    {
      id: { type: DataTypes.BIGINT.UNSIGNED, primaryKey: true, autoIncrement: true },
      username: { type: DataTypes.STRING(50), allowNull: false, unique: true },
      password_hash: { type: DataTypes.STRING(255), allowNull: false },
      real_name: { type: DataTypes.STRING(50), allowNull: false },
      phone: DataTypes.STRING(20),
      email: DataTypes.STRING(100),
      user_type: { type: DataTypes.STRING(20), allowNull: false, defaultValue: 'INTERNAL' },
      status: { type: DataTypes.TINYINT, allowNull: false, defaultValue: 1 },
      last_login_time: DataTypes.DATE,
      created_at: DataTypes.DATE,
      updated_at: DataTypes.DATE,
    },
    { tableName: 'sys_user', timestamps: false, comment: '用户表' },
  )

  const SysDepartment = sequelize.define(
    'sys_department',
    {
      id: { type: DataTypes.BIGINT.UNSIGNED, primaryKey: true, autoIncrement: true },
      department_code: { type: DataTypes.STRING(50), allowNull: false, unique: true },
      department_name: { type: DataTypes.STRING(100), allowNull: false },
      parent_id: DataTypes.BIGINT.UNSIGNED,
      supervisor_id: DataTypes.BIGINT.UNSIGNED,
      manager_id: DataTypes.BIGINT.UNSIGNED,
      sort_order: { type: DataTypes.INTEGER, allowNull: false, defaultValue: 0 },
      status: { type: DataTypes.TINYINT, allowNull: false, defaultValue: 1 },
      description: DataTypes.STRING(500),
      created_at: DataTypes.DATE,
      updated_at: DataTypes.DATE,
    },
    { tableName: 'sys_department', timestamps: false, comment: '部门表' },
  )

  const SysRole = sequelize.define(
    'sys_role',
    {
      id: { type: DataTypes.BIGINT.UNSIGNED, primaryKey: true, autoIncrement: true },
      role_code: { type: DataTypes.STRING(50), allowNull: false, unique: true },
      role_name: { type: DataTypes.STRING(100), allowNull: false },
      role_category: DataTypes.STRING(50),
      description: DataTypes.STRING(500),
      is_system: { type: DataTypes.TINYINT, allowNull: false, defaultValue: 0 },
      status: { type: DataTypes.TINYINT, allowNull: false, defaultValue: 1 },
      created_at: DataTypes.DATE,
      updated_at: DataTypes.DATE,
    },
    { tableName: 'sys_role', timestamps: false, comment: '角色表' },
  )

  const SysPermission = sequelize.define(
    'sys_permission',
    {
      id: { type: DataTypes.BIGINT.UNSIGNED, primaryKey: true, autoIncrement: true },
      permission_code: { type: DataTypes.STRING(100), allowNull: false, unique: true },
      permission_name: { type: DataTypes.STRING(100), allowNull: false },
      permission_type: { type: DataTypes.STRING(20), allowNull: false, defaultValue: 'MENU' },
      parent_id: DataTypes.BIGINT.UNSIGNED,
      route_path: DataTypes.STRING(255),
      component_path: DataTypes.STRING(255),
      api_path: DataTypes.STRING(255),
      http_method: DataTypes.STRING(10),
      icon: DataTypes.STRING(100),
      sort_order: { type: DataTypes.INTEGER, allowNull: false, defaultValue: 0 },
      status: { type: DataTypes.TINYINT, allowNull: false, defaultValue: 1 },
      description: DataTypes.STRING(500),
      created_at: DataTypes.DATE,
      updated_at: DataTypes.DATE,
    },
    { tableName: 'sys_permission', timestamps: false, comment: '权限表' },
  )

  const SysUserRole = sequelize.define(
    'sys_user_role',
    {
      id: { type: DataTypes.BIGINT.UNSIGNED, primaryKey: true, autoIncrement: true },
      user_id: { type: DataTypes.BIGINT.UNSIGNED, allowNull: false },
      role_id: { type: DataTypes.BIGINT.UNSIGNED, allowNull: false },
      created_at: DataTypes.DATE,
    },
    { tableName: 'sys_user_role', timestamps: false, comment: '用户角色关联表' },
  )

  const SysRolePermission = sequelize.define(
    'sys_role_permission',
    {
      id: { type: DataTypes.BIGINT.UNSIGNED, primaryKey: true, autoIncrement: true },
      role_id: { type: DataTypes.BIGINT.UNSIGNED, allowNull: false },
      permission_id: { type: DataTypes.BIGINT.UNSIGNED, allowNull: false },
      created_at: DataTypes.DATE,
    },
    { tableName: 'sys_role_permission', timestamps: false, comment: '角色权限关联表' },
  )

  const SysDepartmentUser = sequelize.define(
    'sys_department_user',
    {
      id: { type: DataTypes.BIGINT.UNSIGNED, primaryKey: true, autoIncrement: true },
      department_id: { type: DataTypes.BIGINT.UNSIGNED, allowNull: false },
      user_id: { type: DataTypes.BIGINT.UNSIGNED, allowNull: false },
      position_name: DataTypes.STRING(100),
      is_primary: { type: DataTypes.TINYINT, allowNull: false, defaultValue: 0 },
      joined_at: DataTypes.DATEONLY,
      status: { type: DataTypes.TINYINT, allowNull: false, defaultValue: 1 },
      created_at: DataTypes.DATE,
    },
    { tableName: 'sys_department_user', timestamps: false, comment: '部门用户关联表' },
  )

  return {
    SysUser,
    SysDepartment,
    SysRole,
    SysPermission,
    SysUserRole,
    SysRolePermission,
    SysDepartmentUser,
  }
}
