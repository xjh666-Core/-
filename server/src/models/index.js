const { sequelize } = require('../config/db')

const sysModels = require('./sys')(sequelize)
const customerProjectModels = require('./customerProject')(sequelize)
const stageTaskModels = require('./stageTaskIssue')(sequelize)

const models = { ...sysModels, ...customerProjectModels, ...stageTaskModels }

const { SysUser, SysRole, SysUserRole, SysRolePermission, SysPermission, SysDepartment, SysDepartmentUser } =
  models
const { Customer, CustomerUser, Project, ProjectMember, ProjectCustomerAccess } = models
const { ProjectStage, ProjectTask, ProjectTaskMember, ProjectIssue, ProjectStageHistory } = models

// ---------- 系统与权限 ----------
SysUser.belongsToMany(SysRole, {
  through: SysUserRole,
  foreignKey: 'user_id',
  otherKey: 'role_id',
  as: 'roles',
})
SysRole.belongsToMany(SysUser, {
  through: SysUserRole,
  foreignKey: 'role_id',
  otherKey: 'user_id',
  as: 'users',
})
SysRole.belongsToMany(SysPermission, {
  through: SysRolePermission,
  foreignKey: 'role_id',
  otherKey: 'permission_id',
  as: 'permissions',
})
SysPermission.belongsToMany(SysRole, {
  through: SysRolePermission,
  foreignKey: 'permission_id',
  otherKey: 'role_id',
  as: 'roles',
})
SysDepartment.hasMany(SysDepartmentUser, { foreignKey: 'department_id', as: 'members' })
SysDepartmentUser.belongsTo(SysDepartment, { foreignKey: 'department_id', as: 'department' })
SysDepartmentUser.belongsTo(SysUser, { foreignKey: 'user_id', as: 'user' })
SysDepartment.belongsTo(SysUser, { foreignKey: 'supervisor_id', as: 'supervisor' })
SysDepartment.belongsTo(SysUser, { foreignKey: 'manager_id', as: 'manager' })

// ---------- 客户与项目 ----------
Customer.hasMany(Project, { foreignKey: 'customer_id', as: 'projects' })
Project.belongsTo(Customer, { foreignKey: 'customer_id', as: 'customer' })
Project.belongsTo(SysUser, { foreignKey: 'project_manager_id', as: 'manager' })
Project.belongsTo(SysUser, { foreignKey: 'project_engineer_id', as: 'engineer' })

Project.hasMany(ProjectMember, { foreignKey: 'project_id', as: 'members' })
ProjectMember.belongsTo(Project, { foreignKey: 'project_id', as: 'project' })
ProjectMember.belongsTo(SysUser, { foreignKey: 'user_id', as: 'user' })
ProjectMember.belongsTo(SysRole, { foreignKey: 'role_id', as: 'role' })

Customer.hasMany(CustomerUser, { foreignKey: 'customer_id', as: 'accounts' })
CustomerUser.belongsTo(Customer, { foreignKey: 'customer_id', as: 'customer' })
CustomerUser.belongsTo(SysUser, { foreignKey: 'user_id', as: 'user' })

Project.hasMany(ProjectCustomerAccess, { foreignKey: 'project_id', as: 'customerAccess' })
ProjectCustomerAccess.belongsTo(Project, { foreignKey: 'project_id', as: 'project' })
ProjectCustomerAccess.belongsTo(CustomerUser, { foreignKey: 'customer_user_id', as: 'customerUser' })

// ---------- 阶段、任务与问题 ----------
Project.hasMany(ProjectStage, { foreignKey: 'project_id', as: 'stages' })
ProjectStage.belongsTo(Project, { foreignKey: 'project_id', as: 'project' })
ProjectStage.belongsTo(SysUser, { foreignKey: 'owner_user_id', as: 'owner' })

Project.hasMany(ProjectTask, { foreignKey: 'project_id', as: 'tasks' })
ProjectTask.belongsTo(Project, { foreignKey: 'project_id', as: 'project' })
ProjectStage.hasMany(ProjectTask, { foreignKey: 'stage_id', as: 'tasks' })
ProjectTask.belongsTo(ProjectStage, { foreignKey: 'stage_id', as: 'stage' })
ProjectTask.belongsTo(SysUser, { foreignKey: 'responsible_user_id', as: 'responsible' })
ProjectTask.hasMany(ProjectTaskMember, { foreignKey: 'task_id', as: 'collaborators' })
ProjectTaskMember.belongsTo(ProjectTask, { foreignKey: 'task_id', as: 'task' })
ProjectTaskMember.belongsTo(SysUser, { foreignKey: 'user_id', as: 'user' })

Project.hasMany(ProjectIssue, { foreignKey: 'project_id', as: 'issues' })
ProjectIssue.belongsTo(Project, { foreignKey: 'project_id', as: 'project' })
ProjectIssue.belongsTo(ProjectStage, { foreignKey: 'stage_id', as: 'stage' })
ProjectIssue.belongsTo(ProjectTask, { foreignKey: 'task_id', as: 'task' })
ProjectIssue.belongsTo(SysUser, { foreignKey: 'reporter_user_id', as: 'reporter' })
ProjectIssue.belongsTo(SysUser, { foreignKey: 'owner_user_id', as: 'owner' })

ProjectStage.hasMany(ProjectStageHistory, { foreignKey: 'stage_id', as: 'histories' })
ProjectStageHistory.belongsTo(ProjectStage, { foreignKey: 'stage_id', as: 'stage' })

module.exports = { sequelize, models, ...models }
