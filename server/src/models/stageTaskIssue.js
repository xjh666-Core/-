const { DataTypes } = require('sequelize')

/** 第三批：项目阶段、任务与问题表（5 张） */
module.exports = (sequelize) => {
  const ProjectStage = sequelize.define(
    'project_stage',
    {
      id: { type: DataTypes.BIGINT.UNSIGNED, primaryKey: true, autoIncrement: true },
      project_id: { type: DataTypes.BIGINT.UNSIGNED, allowNull: false },
      stage_code: { type: DataTypes.STRING(50), allowNull: false },
      stage_name: { type: DataTypes.STRING(100), allowNull: false },
      sequence_no: { type: DataTypes.INTEGER, allowNull: false, defaultValue: 0 },
      stage_description: DataTypes.STRING(1000),
      owner_user_id: DataTypes.BIGINT.UNSIGNED,
      planned_start_date: DataTypes.DATEONLY,
      planned_end_date: DataTypes.DATEONLY,
      actual_start_date: DataTypes.DATEONLY,
      actual_end_date: DataTypes.DATEONLY,
      progress: { type: DataTypes.DECIMAL(5, 2), allowNull: false, defaultValue: 0 },
      stage_status: { type: DataTypes.STRING(30), allowNull: false, defaultValue: 'NOT_STARTED' },
      is_milestone: { type: DataTypes.TINYINT, allowNull: false, defaultValue: 0 },
      created_by: DataTypes.BIGINT.UNSIGNED,
      created_at: DataTypes.DATE,
      updated_at: DataTypes.DATE,
    },
    {
      tableName: 'project_stage',
      timestamps: false,
      comment: '项目阶段表',
      validate: {
        // 5.7 不执行 CHECK，日期先后在模型层兜底
        datesOrder() {
          const { planned_start_date: s, planned_end_date: e } = this
          if (s && e && new Date(e) < new Date(s)) {
            throw new Error('计划结束日期不能早于计划开始日期')
          }
        },
      },
    },
  )

  const ProjectTask = sequelize.define(
    'project_task',
    {
      id: { type: DataTypes.BIGINT.UNSIGNED, primaryKey: true, autoIncrement: true },
      project_id: { type: DataTypes.BIGINT.UNSIGNED, allowNull: false },
      stage_id: DataTypes.BIGINT.UNSIGNED,
      task_code: DataTypes.STRING(50),
      task_name: { type: DataTypes.STRING(200), allowNull: false },
      task_description: DataTypes.TEXT,
      parent_task_id: DataTypes.BIGINT.UNSIGNED,
      responsible_user_id: DataTypes.BIGINT.UNSIGNED,
      priority: { type: DataTypes.STRING(20), allowNull: false, defaultValue: 'MEDIUM' },
      task_status: { type: DataTypes.STRING(30), allowNull: false, defaultValue: 'NOT_STARTED' },
      progress: { type: DataTypes.DECIMAL(5, 2), allowNull: false, defaultValue: 0 },
      planned_start_at: DataTypes.DATE,
      planned_end_at: DataTypes.DATE,
      actual_start_at: DataTypes.DATE,
      actual_end_at: DataTypes.DATE,
      estimated_hours: DataTypes.DECIMAL(10, 2),
      actual_hours: DataTypes.DECIMAL(10, 2),
      sort_order: { type: DataTypes.INTEGER, allowNull: false, defaultValue: 0 },
      is_deleted: { type: DataTypes.TINYINT, allowNull: false, defaultValue: 0 },
      created_by: DataTypes.BIGINT.UNSIGNED,
      created_at: DataTypes.DATE,
      updated_at: DataTypes.DATE,
    },
    {
      tableName: 'project_task',
      timestamps: false,
      comment: '项目任务表',
      validate: {
        datesOrder() {
          const { planned_start_at: s, planned_end_at: e } = this
          if (s && e && new Date(e) < new Date(s)) {
            throw new Error('计划结束时间不能早于计划开始时间')
          }
        },
      },
    },
  )

  const ProjectTaskMember = sequelize.define(
    'project_task_member',
    {
      id: { type: DataTypes.BIGINT.UNSIGNED, primaryKey: true, autoIncrement: true },
      task_id: { type: DataTypes.BIGINT.UNSIGNED, allowNull: false },
      user_id: { type: DataTypes.BIGINT.UNSIGNED, allowNull: false },
      member_role: DataTypes.STRING(50),
      joined_at: DataTypes.DATE,
      status: { type: DataTypes.TINYINT, allowNull: false, defaultValue: 1 },
      created_by: DataTypes.BIGINT.UNSIGNED,
      created_at: DataTypes.DATE,
    },
    { tableName: 'project_task_member', timestamps: false, comment: '任务协作人员表' },
  )

  const ProjectIssue = sequelize.define(
    'project_issue',
    {
      id: { type: DataTypes.BIGINT.UNSIGNED, primaryKey: true, autoIncrement: true },
      project_id: { type: DataTypes.BIGINT.UNSIGNED, allowNull: false },
      stage_id: DataTypes.BIGINT.UNSIGNED,
      task_id: DataTypes.BIGINT.UNSIGNED,
      issue_code: DataTypes.STRING(50),
      issue_title: { type: DataTypes.STRING(200), allowNull: false },
      issue_description: DataTypes.TEXT,
      issue_type: { type: DataTypes.STRING(30), allowNull: false, defaultValue: 'GENERAL' },
      severity: { type: DataTypes.STRING(20), allowNull: false, defaultValue: 'MEDIUM' },
      issue_status: { type: DataTypes.STRING(30), allowNull: false, defaultValue: 'OPEN' },
      reporter_user_id: DataTypes.BIGINT.UNSIGNED,
      owner_user_id: DataTypes.BIGINT.UNSIGNED,
      discovered_at: DataTypes.DATE,
      expected_resolve_at: DataTypes.DATE,
      resolved_at: DataTypes.DATE,
      resolution: DataTypes.TEXT,
      customer_visible: { type: DataTypes.TINYINT, allowNull: false, defaultValue: 0 },
      created_at: DataTypes.DATE,
      updated_at: DataTypes.DATE,
    },
    { tableName: 'project_issue', timestamps: false, comment: '项目问题表' },
  )

  const ProjectStageHistory = sequelize.define(
    'project_stage_history',
    {
      id: { type: DataTypes.BIGINT.UNSIGNED, primaryKey: true, autoIncrement: true },
      project_id: { type: DataTypes.BIGINT.UNSIGNED, allowNull: false },
      stage_id: { type: DataTypes.BIGINT.UNSIGNED, allowNull: false },
      old_status: DataTypes.STRING(30),
      new_status: DataTypes.STRING(30),
      old_progress: DataTypes.DECIMAL(5, 2),
      new_progress: DataTypes.DECIMAL(5, 2),
      change_reason: DataTypes.STRING(1000),
      changed_by: DataTypes.BIGINT.UNSIGNED,
      changed_at: DataTypes.DATE,
    },
    { tableName: 'project_stage_history', timestamps: false, comment: '阶段变更记录表' },
  )

  return { ProjectStage, ProjectTask, ProjectTaskMember, ProjectIssue, ProjectStageHistory }
}
