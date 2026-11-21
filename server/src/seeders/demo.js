/**
 * 演示数据初始化脚本
 * 用法：node src/seeders/demo.js          已有数据时跳过
 *       node src/seeders/demo.js --force  清空业务数据后重建
 */
require('dotenv').config()
const bcrypt = require('bcryptjs')
const {
  sequelize,
  SysUser,
  SysDepartment,
  SysRole,
  SysUserRole,
  SysDepartmentUser,
  SysPermission,
  SysRolePermission,
  Customer,
  Project,
  ProjectMember,
  ProjectStage,
  ProjectTask,
  ProjectIssue,
  ProjectStageHistory,
} = require('../models')

const TABLES = [
  'project_stage_history',
  'project_issue',
  'project_task_member',
  'project_task',
  'project_stage',
  'project_member',
  'project_customer_access',
  'project',
  'customer_user',
  'customer',
  'sys_department_user',
  'sys_user_role',
  'sys_role_permission',
  'sys_permission',
  'sys_role',
  'sys_department',
  'sys_user',
]

/** 'YYYY-MM-DD' 加减天数（用 UTC 计算，避免本地时区偏移） */
function addDays(dateStr, days) {
  const d = new Date(`${dateStr}T00:00:00Z`)
  d.setUTCDate(d.getUTCDate() + days)
  return d.toISOString().slice(0, 10)
}

function daysBetween(fromDate, toDate) {
  return Math.max(1, Math.round((Date.parse(`${toDate}T00:00:00Z`) - Date.parse(`${fromDate}T00:00:00Z`)) / 86400000))
}

async function truncateAll() {
  await sequelize.query('SET FOREIGN_KEY_CHECKS = 0')
  for (const t of TABLES) {
    await sequelize.query(`TRUNCATE TABLE \`${t}\``)
  }
  await sequelize.query('SET FOREIGN_KEY_CHECKS = 1')
}

async function seed() {
  const force = process.argv.includes('--force')
  const existing = await Project.count()

  if (existing > 0 && !force) {
    console.log(`[seed] 已存在 ${existing} 个项目，跳过。需要重建请加 --force`)
    return
  }
  if (force) {
    console.log('[seed] 清空业务数据...')
    await truncateAll()
  }

  const pwd = bcrypt.hashSync('123456', 10)

  // ---------- 用户 ----------
  const users = await SysUser.bulkCreate(
    [
      { username: 'admin', password_hash: pwd, real_name: '系统管理员', phone: '13800000001', email: 'admin@example.com', user_type: 'INTERNAL', status: 1 },
      { username: 'zhangsan', password_hash: pwd, real_name: '张三', phone: '13800000002', email: 'zhangsan@example.com', user_type: 'INTERNAL', status: 1 },
      { username: 'lisi', password_hash: pwd, real_name: '李四', phone: '13800000003', email: 'lisi@example.com', user_type: 'INTERNAL', status: 1 },
      { username: 'wangwu', password_hash: pwd, real_name: '王五', phone: '13800000004', email: 'wangwu@example.com', user_type: 'INTERNAL', status: 1 },
      { username: 'zhaoliu', password_hash: pwd, real_name: '赵六', phone: '13800000005', email: 'zhaoliu@example.com', user_type: 'INTERNAL', status: 1 },
      { username: 'sunqi', password_hash: pwd, real_name: '孙七', phone: '13800000006', email: 'sunqi@example.com', user_type: 'INTERNAL', status: 1 },
      { username: 'zhouba', password_hash: pwd, real_name: '周八', phone: '13800000007', email: 'zhouba@example.com', user_type: 'INTERNAL', status: 1 },
      { username: 'chenjiu', password_hash: pwd, real_name: '陈九', phone: '13800000008', email: 'chenjiu@client.com', user_type: 'CUSTOMER', status: 1 },
    ],
    { returning: true },
  )

  const U = Object.fromEntries(users.map((u) => [u.username, u]))

  // ---------- 部门 ----------
  const depts = await SysDepartment.bulkCreate(
    [
      { department_code: 'PROJECT', department_name: '项目管理部', sort_order: 1, supervisor_id: U.zhangsan.id, manager_id: U.zhangsan.id, description: '项目统筹与交付管理' },
      { department_code: 'RD', department_name: '研发设计部', sort_order: 2, supervisor_id: U.lisi.id, manager_id: U.lisi.id, description: '机械、电气、电子设计' },
      { department_code: 'PURCHASE', department_name: '采购部', sort_order: 3, supervisor_id: U.wangwu.id, manager_id: U.wangwu.id, description: '采购与供应商管理' },
      { department_code: 'PROD', department_name: '生产部', sort_order: 4, supervisor_id: U.sunqi.id, manager_id: U.sunqi.id, description: '装配、调试与生产计划' },
      { department_code: 'QA', department_name: '品质部', sort_order: 5, supervisor_id: U.zhaoliu.id, manager_id: U.zhaoliu.id, description: '检验与质量体系' },
    ],
    { returning: true },
  )

  // ---------- 角色（18 类岗位） ----------
  const roles = await SysRole.bulkCreate(
    [
      { role_code: 'ADMIN', role_name: '系统管理员', role_category: '系统管理层', is_system: 1 },
      { role_code: 'PROJECT_MANAGER', role_name: '项目经理', role_category: '项目管理层' },
      { role_code: 'PROJECT_ENGINEER', role_name: '项目工程师', role_category: '项目管理层' },
      { role_code: 'PURCHASER', role_name: '采购人员', role_category: '采购与物控层' },
      { role_code: 'MATERIAL_CONTROL', role_name: '物控人员', role_category: '采购与物控层' },
      { role_code: 'WAREHOUSE', role_name: '仓库人员', role_category: '采购与物控层' },
      { role_code: 'MECHANICAL_ENGINEER', role_name: '机械工程师', role_category: '技术设计层' },
      { role_code: 'ELECTRICAL_ENGINEER', role_name: '电气工程师', role_category: '技术设计层' },
      { role_code: 'ELECTRONIC_ENGINEER', role_name: '电子工程师', role_category: '技术设计层' },
      { role_code: 'PROCESS_ENGINEER', role_name: '工艺人员', role_category: '技术设计层' },
      { role_code: 'PLANNER', role_name: '生产计划人员', role_category: '生产执行层' },
      { role_code: 'ASSEMBLER', role_name: '装配人员', role_category: '生产执行层' },
      { role_code: 'DEBUGGER', role_name: '调试人员', role_category: '生产执行层' },
      { role_code: 'QUALITY', role_name: '品质人员', role_category: '质量管理层' },
      { role_code: 'SYSTEM_DOC', role_name: '体系人员', role_category: '质量管理层' },
      { role_code: 'FINANCE', role_name: '财务人员', role_category: '财务管理层' },
      { role_code: 'AFTERSALES', role_name: '售后服务人员', role_category: '售后服务层' },
      { role_code: 'CUSTOMER', role_name: '客户人员', role_category: '客户协作层' },
    ],
    { returning: true },
  )

  const R = Object.fromEntries(roles.map((r) => [r.role_code, r]))

  // ---------- 菜单权限（与前端 11 个一级菜单对应） ----------
  const menus = [
    ['home', '首页', '/home'],
    ['project', '项目管理', '/project'],
    ['task', '任务管理', '/task'],
    ['material', '物料采购', '/material'],
    ['production', '生产管理', '/production'],
    ['quality', '质量管理', '/quality'],
    ['delivery', '交付管理', '/delivery'],
    ['acceptance', '客户验收', '/acceptance'],
    ['approval', '审批中心', '/approval'],
    ['report', '报表中心', '/report'],
    ['system', '系统管理', '/system'],
  ]
  await SysPermission.bulkCreate(
    menus.map(([code, name, path], i) => ({
      permission_code: `menu:${code}`,
      permission_name: name,
      permission_type: 'MENU',
      route_path: path,
      sort_order: i + 1,
      status: 1,
    })),
  )

  // ---------- 角色-菜单权限授权（决定各角色能看到哪些一级菜单） ----------
  const permRows = await SysPermission.findAll({ attributes: ['id', 'permission_code'] })
  const P = Object.fromEntries(permRows.map((p) => [p.permission_code, p.id]))
  const allMenuKeys = menus.map(([code]) => code)

  const ROLE_MENU_GRANT = {
    ADMIN: allMenuKeys,
    PROJECT_MANAGER: ['home', 'project', 'task', 'material', 'production', 'quality', 'delivery', 'acceptance', 'approval', 'report'],
    PROJECT_ENGINEER: ['home', 'project', 'task', 'material', 'production', 'quality', 'delivery', 'acceptance', 'report'],
    PURCHASER: ['home', 'project', 'task', 'material', 'production', 'approval', 'report'],
    MATERIAL_CONTROL: ['home', 'project', 'task', 'material', 'production', 'report'],
    WAREHOUSE: ['home', 'task', 'material', 'production'],
    MECHANICAL_ENGINEER: ['home', 'project', 'task', 'production', 'quality'],
    ELECTRICAL_ENGINEER: ['home', 'project', 'task', 'production', 'quality'],
    ELECTRONIC_ENGINEER: ['home', 'project', 'task', 'production', 'quality'],
    PROCESS_ENGINEER: ['home', 'task', 'production', 'quality'],
    PLANNER: ['home', 'project', 'task', 'production', 'report'],
    ASSEMBLER: ['home', 'task', 'production', 'quality'],
    DEBUGGER: ['home', 'task', 'production', 'quality'],
    QUALITY: ['home', 'project', 'task', 'quality', 'acceptance', 'report'],
    SYSTEM_DOC: ['home', 'task', 'quality', 'approval'],
    FINANCE: ['home', 'project', 'delivery', 'acceptance', 'approval', 'report'],
    AFTERSALES: ['home', 'project', 'delivery', 'acceptance'],
    CUSTOMER: ['home', 'acceptance'],
  }

  const rolePermRows = []
  for (const [roleCode, keys] of Object.entries(ROLE_MENU_GRANT)) {
    if (!R[roleCode]) continue
    for (const key of keys) {
      const permissionId = P[`menu:${key}`]
      if (permissionId) rolePermRows.push({ role_id: R[roleCode].id, permission_id: permissionId })
    }
  }
  if (rolePermRows.length) await SysRolePermission.bulkCreate(rolePermRows)

  // ---------- 用户角色与部门 ----------
  await SysUserRole.bulkCreate([
    { user_id: U.admin.id, role_id: R.ADMIN.id },
    { user_id: U.zhangsan.id, role_id: R.PROJECT_MANAGER.id },
    { user_id: U.lisi.id, role_id: R.PROJECT_ENGINEER.id },
    { user_id: U.wangwu.id, role_id: R.PURCHASER.id },
    { user_id: U.zhaoliu.id, role_id: R.QUALITY.id },
    { user_id: U.sunqi.id, role_id: R.ASSEMBLER.id },
    { user_id: U.zhouba.id, role_id: R.PROJECT_MANAGER.id },
    { user_id: U.chenjiu.id, role_id: R.CUSTOMER.id },
  ])

  await SysDepartmentUser.bulkCreate([
    { department_id: depts[0].id, user_id: U.zhangsan.id, position_name: '项目经理', is_primary: 1, status: 1 },
    { department_id: depts[0].id, user_id: U.lisi.id, position_name: '项目工程师', is_primary: 1, status: 1 },
    { department_id: depts[2].id, user_id: U.wangwu.id, position_name: '采购工程师', is_primary: 1, status: 1 },
    { department_id: depts[3].id, user_id: U.sunqi.id, position_name: '装配组长', is_primary: 1, status: 1 },
    { department_id: depts[4].id, user_id: U.zhaoliu.id, position_name: '品质工程师', is_primary: 1, status: 1 },
  ])

  // ---------- 客户 ----------
  const customers = await Customer.bulkCreate(
    [
      { customer_code: 'C001', customer_name: '某某科技有限公司', customer_type: '企业', contact_person: '陈九', contact_phone: '13900000001', city: '深圳', created_by: U.zhangsan.id },
      { customer_code: 'C002', customer_name: '某某制造有限公司', customer_type: '企业', contact_person: '刘经理', contact_phone: '13900000002', city: '东莞', created_by: U.zhangsan.id },
      { customer_code: 'C003', customer_name: '某某电子有限公司', customer_type: '企业', contact_person: '黄经理', contact_phone: '13900000003', city: '惠州', created_by: U.zhangsan.id },
      { customer_code: 'C004', customer_name: '某某食品有限公司', customer_type: '企业', contact_person: '林经理', contact_phone: '13900000004', city: '珠海', created_by: U.zhangsan.id },
      { customer_code: 'C005', customer_name: '某某机械有限公司', customer_type: '企业', contact_person: '周经理', contact_phone: '13900000005', city: '中山', created_by: U.zhangsan.id },
    ],
    { returning: true },
  )

  // ---------- 项目（12 条，覆盖列表页各状态与类型，便于答辩演示） ----------
  const PROJECT_SEED = [
    // 进行中
    { project_code: 'PRJ-202611-001', project_name: '自动化生产线项目', customer_id: customers[0].id, project_manager_id: U.zhangsan.id, project_engineer_id: U.lisi.id, project_type: '自动化设备', project_status: 'IN_PROGRESS', start_date: '2026-11-01', planned_delivery_date: '2026-12-10', contract_no: 'HT-2026-001', contract_amount: 1200000.0, created_by: U.lisi.id, project_description: '为客户定制自动化生产线，包含机加工、装配、检测三个工位。' },
    { project_code: 'PRJ-202611-002', project_name: '智能检测设备项目', customer_id: customers[1].id, project_manager_id: U.lisi.id, project_engineer_id: U.zhaoliu.id, project_type: '检测设备', project_status: 'IN_PROGRESS', start_date: '2026-11-05', planned_delivery_date: '2026-12-15', contract_no: 'HT-2026-002', contract_amount: 860000.0, created_by: U.zhaoliu.id, project_description: '视觉检测设备，含上料、检测、分选。' },
    { project_code: 'PRJ-202611-005', project_name: '精密加工设备项目', customer_id: customers[4].id, project_manager_id: U.zhouba.id, project_engineer_id: U.lisi.id, project_type: '加工设备', project_status: 'IN_PROGRESS', start_date: '2026-11-18', planned_delivery_date: '2026-12-18', contract_no: 'HT-2026-005', contract_amount: 980000.0, created_by: U.lisi.id, project_description: '精密磨削设备，含自动上下料。' },
    { project_code: 'PRJ-202611-006', project_name: '新能源电池装配线', customer_id: customers[0].id, project_manager_id: U.zhangsan.id, project_engineer_id: U.lisi.id, project_type: '自动化设备', project_status: 'IN_PROGRESS', start_date: '2026-10-08', planned_delivery_date: '2026-12-25', contract_no: 'HT-2026-006', contract_amount: 2400000.0, created_by: U.lisi.id, project_description: '电芯上料、模组装配、气密检测与下线测试整线。' },
    // 未开始
    { project_code: 'PRJ-202611-004', project_name: '自动包装设备项目', customer_id: customers[3].id, project_manager_id: U.zhaoliu.id, project_engineer_id: U.sunqi.id, project_type: '包装设备', project_status: 'DRAFT', start_date: '2026-11-15', planned_delivery_date: '2026-12-20', contract_no: 'HT-2026-004', contract_amount: 430000.0, created_by: U.sunqi.id, project_description: '食品自动装盒、封箱、码垛线。' },
    { project_code: 'PRJ-202611-012', project_name: '在线检测平台', customer_id: customers[1].id, project_manager_id: U.lisi.id, project_engineer_id: U.wangwu.id, project_type: '检测设备', project_status: 'DRAFT', start_date: '2026-11-20', planned_delivery_date: '2027-01-15', contract_no: 'HT-2026-012', contract_amount: 560000.0, created_by: U.wangwu.id, project_description: '产线在线尺寸与外观检测平台，含数据看板。' },
    // 延期
    { project_code: 'PRJ-202611-003', project_name: '机器人工作站项目', customer_id: customers[2].id, project_manager_id: U.wangwu.id, project_engineer_id: U.lisi.id, project_type: '机器人', project_status: 'DELAYED', start_date: '2026-09-20', planned_delivery_date: '2026-11-15', contract_no: 'HT-2026-003', contract_amount: 650000.0, created_by: U.lisi.id, project_description: '六轴机器人上下料工作站。' },
    { project_code: 'PRJ-202611-009', project_name: '食品包装线改造', customer_id: customers[3].id, project_manager_id: U.zhouba.id, project_engineer_id: U.sunqi.id, project_type: '包装设备', project_status: 'DELAYED', start_date: '2026-09-01', planned_delivery_date: '2026-11-10', contract_no: 'HT-2026-009', contract_amount: 720000.0, created_by: U.sunqi.id, project_description: '老线改造：更换封箱机与码垛机器人，产能提升 40%。' },
    // 已完成
    { project_code: 'PRJ-202611-007', project_name: '视觉分选设备', customer_id: customers[1].id, project_manager_id: U.lisi.id, project_engineer_id: U.zhaoliu.id, project_type: '检测设备', project_status: 'COMPLETED', start_date: '2026-06-10', planned_delivery_date: '2026-09-30', actual_delivery_date: '2026-09-28', contract_no: 'HT-2026-007', contract_amount: 380000.0, created_by: U.zhaoliu.id, project_description: '外观缺陷视觉分选设备，节拍 60 件/分钟。' },
    { project_code: 'PRJ-202611-008', project_name: '焊接机器人单元', customer_id: customers[2].id, project_manager_id: U.wangwu.id, project_engineer_id: U.lisi.id, project_type: '机器人', project_status: 'COMPLETED', start_date: '2026-07-05', planned_delivery_date: '2026-10-20', actual_delivery_date: '2026-10-18', contract_no: 'HT-2026-008', contract_amount: 590000.0, created_by: U.lisi.id, project_description: '双工位焊接机器人单元，含变位机与除尘。' },
    { project_code: 'PRJ-202611-010', project_name: '精密磨床项目', customer_id: customers[4].id, project_manager_id: U.zhaoliu.id, project_engineer_id: U.sunqi.id, project_type: '加工设备', project_status: 'COMPLETED', start_date: '2026-05-15', planned_delivery_date: '2026-09-15', actual_delivery_date: '2026-09-12', contract_no: 'HT-2026-010', contract_amount: 1050000.0, created_by: U.sunqi.id, project_description: '数控精密磨床，配自动上下料与在线测量。' },
    // 已关闭
    { project_code: 'PRJ-202611-011', project_name: '智能仓储立库', customer_id: customers[0].id, project_manager_id: U.zhangsan.id, project_engineer_id: U.lisi.id, project_type: '自动化设备', project_status: 'CLOSED', start_date: '2026-04-01', planned_delivery_date: '2026-08-30', actual_delivery_date: '2026-08-25', contract_no: 'HT-2026-011', contract_amount: 3200000.0, created_by: U.zhangsan.id, project_description: '成品立库与 AGV 搬运系统，验收后已关闭归档。' },
  ]

  const projects = await Project.bulkCreate(PROJECT_SEED, { returning: true })

  // ---------- 项目成员 ----------
  for (const p of projects) {
    await ProjectMember.bulkCreate([
      { project_id: p.id, user_id: p.project_manager_id, role_id: R.PROJECT_MANAGER.id, member_duty: '项目统筹、预算与交付', is_lead: 1, joined_at: p.start_date, status: 1 },
      { project_id: p.id, user_id: p.project_engineer_id, role_id: R.PROJECT_ENGINEER.id, member_duty: '跨部门协调、进度与验收', is_lead: 1, joined_at: p.start_date, status: 1 },
      { project_id: p.id, user_id: U.wangwu.id, role_id: R.PURCHASER.id, member_duty: '采购执行与到货跟踪', status: 1 },
    ])
  }

  // ---------- 阶段模板 ----------
  const STAGE_TPL = [
    { stage_code: 'INITIATION', stage_name: '项目立项', weight: 0.05 },
    { stage_code: 'DESIGN', stage_name: '技术设计', weight: 0.25 },
    { stage_code: 'PURCHASE', stage_name: '物料采购', weight: 0.3 },
    { stage_code: 'PRODUCTION', stage_name: '生产制造', weight: 0.25 },
    { stage_code: 'DELIVERY', stage_name: '交付验收', weight: 0.15 },
  ]

  const PROJECT_PROGRESS = {
    // 进行中 / 未开始
    'PRJ-202611-001': [100, 100, 75, 50, 0],
    'PRJ-202611-002': [100, 100, 80, 60, 0],
    'PRJ-202611-005': [100, 100, 90, 65, 0],
    'PRJ-202611-006': [100, 60, 30, 0, 0],
    'PRJ-202611-004': [30, 0, 0, 0, 0],
    'PRJ-202611-012': [0, 0, 0, 0, 0],
    // 延期
    'PRJ-202611-003': [100, 100, 60, 20, 0],
    'PRJ-202611-009': [100, 100, 70, 40, 0],
    // 已完成 / 已关闭
    'PRJ-202611-007': [100, 100, 100, 100, 100],
    'PRJ-202611-008': [100, 100, 100, 100, 100],
    'PRJ-202611-010': [100, 100, 100, 100, 100],
    'PRJ-202611-011': [100, 100, 100, 100, 100],
  }

  for (const p of projects) {
    const percents = PROJECT_PROGRESS[p.project_code] || [0, 0, 0, 0, 0]
    const totalDays = daysBetween(p.start_date, p.planned_delivery_date)
    let cursor = 0
    for (let i = 0; i < STAGE_TPL.length; i++) {
      const tpl = STAGE_TPL[i]
      const progress = percents[i]
      const status = progress >= 100 ? 'COMPLETED' : progress > 0 ? 'IN_PROGRESS' : 'NOT_STARTED'
      const span =
        i === STAGE_TPL.length - 1
          ? Math.max(1, totalDays - cursor)
          : Math.max(1, Math.round(totalDays * tpl.weight))
      await ProjectStage.create({
        project_id: p.id,
        stage_code: tpl.stage_code,
        stage_name: tpl.stage_name,
        sequence_no: i + 1,
        owner_user_id: i === 0 ? p.project_engineer_id : U.lisi.id,
        planned_start_date: addDays(p.start_date, cursor),
        planned_end_date: addDays(p.start_date, cursor + span),
        actual_start_date: progress > 0 ? addDays(p.start_date, cursor) : null,
        actual_end_date: progress >= 100 ? p.actual_delivery_date || '2026-11-20' : null,
        progress,
        stage_status: status,
        is_milestone: i === STAGE_TPL.length - 1 ? 1 : 0,
        created_by: p.project_engineer_id,
      })
      cursor += span
    }
  }

  // ---------- 任务 ----------
  const stages = await ProjectStage.findAll()
  const stageByProject = {}
  for (const s of stages) {
    stageByProject[s.project_id] = stageByProject[s.project_id] || []
    stageByProject[s.project_id][Number(s.sequence_no) - 1] = s
  }

  const TASK_TPL = [
    { idx: 1, name: '机械结构设计', code: 'T-01', status: 'IN_PROGRESS', priority: 'HIGH', progress: 80, hours: 40 },
    { idx: 1, name: '电气控制系统设计', code: 'T-02', status: 'IN_PROGRESS', priority: 'HIGH', progress: 65, hours: 32 },
    { idx: 2, name: '采购方案确定', code: 'T-03', status: 'OVERDUE', priority: 'MEDIUM', progress: 20, hours: 8 },
    { idx: 3, name: '生产工艺确认', code: 'T-04', status: 'IN_PROGRESS', priority: 'MEDIUM', progress: 50, hours: 16 },
    { idx: 4, name: '调试验收编写', code: 'T-05', status: 'NOT_STARTED', priority: 'LOW', progress: 0, hours: 12 },
  ]

  let ti = 0
  for (const p of projects) {
    const list = stageByProject[p.id] || []
    for (const t of TASK_TPL) {
      const stage = list[t.idx]
      const isOverdue = t.status === 'OVERDUE'
      await ProjectTask.create({
        project_id: p.id,
        stage_id: stage ? stage.id : null,
        task_code: `${p.project_code}-${t.code}`,
        task_name: t.name,
        task_description: `${p.project_name} - ${t.name}`,
        responsible_user_id: [U.lisi.id, U.wangwu.id, U.sunqi.id, U.zhaoliu.id][ti % 4],
        priority: isOverdue ? 'HIGH' : t.priority,
        task_status: isOverdue ? 'IN_PROGRESS' : t.status,
        progress: t.progress,
        planned_start_at: '2026-11-05 09:00:00',
        planned_end_at: isOverdue ? '2026-11-15 18:00:00' : '2026-12-05 18:00:00',
        actual_start_at: t.progress > 0 ? '2026-11-06 09:00:00' : null,
        estimated_hours: t.hours,
        sort_order: t.idx,
        is_deleted: 0,
        created_by: p.project_engineer_id,
      })
      ti++
    }
  }

  // ---------- 问题 ----------
  await ProjectIssue.bulkCreate([
    {
      project_id: projects[0].id,
      issue_code: `${projects[0].project_code}-I01`,
      issue_title: '设备调试可能延期',
      issue_description: '核心伺服驱动器到货延迟，可能影响调试窗口。',
      issue_type: 'RISK',
      severity: 'HIGH',
      issue_status: 'PROCESSING',
      reporter_user_id: U.lisi.id,
      owner_user_id: U.zhangsan.id,
      discovered_at: '2026-11-18 10:20:00',
      expected_resolve_at: '2026-11-28 18:00:00',
      customer_visible: 1,
    },
    {
      project_id: projects[6].id,
      issue_code: `${projects[6].project_code}-I01`,
      issue_title: '物料到货延迟',
      issue_description: '减速机供应商交期顺延 5 天。',
      issue_type: 'MATERIAL',
      severity: 'MEDIUM',
      issue_status: 'ASSIGNED',
      reporter_user_id: U.wangwu.id,
      owner_user_id: U.wangwu.id,
      discovered_at: '2026-11-17 14:05:00',
      expected_resolve_at: '2026-11-27 18:00:00',
      customer_visible: 0,
    },
    {
      project_id: projects[2].id,
      issue_code: `${projects[2].project_code}-I01`,
      issue_title: '客户验收待确认',
      issue_description: '验收资料已提交，等待客户确认结论。',
      issue_type: 'DELIVERY',
      severity: 'LOW',
      issue_status: 'PENDING_VERIFY',
      reporter_user_id: U.lisi.id,
      owner_user_id: U.lisi.id,
      discovered_at: '2026-11-19 09:30:00',
      expected_resolve_at: '2026-11-25 18:00:00',
      customer_visible: 1,
    },
    {
      project_id: projects[7].id,
      issue_code: `${projects[7].project_code}-I01`,
      issue_title: '封箱机改造进度滞后',
      issue_description: '封箱机改造工位缺件，装配进度滞后约 5 天。',
      issue_type: 'SCHEDULE',
      severity: 'MEDIUM',
      issue_status: 'PROCESSING',
      reporter_user_id: U.sunqi.id,
      owner_user_id: U.zhouba.id,
      discovered_at: '2026-11-16 16:40:00',
      expected_resolve_at: '2026-11-30 18:00:00',
      customer_visible: 0,
    },
  ])

  // ---------- 阶段历史 ----------
  const firstStage = stageByProject[projects[0].id][1]
  if (firstStage) {
    await ProjectStageHistory.create({
      project_id: projects[0].id,
      stage_id: firstStage.id,
      old_status: 'NOT_STARTED',
      new_status: 'IN_PROGRESS',
      old_progress: 0,
      new_progress: 75,
      change_reason: '图纸评审完成，进入采购与加工阶段',
      changed_by: U.lisi.id,
    })
  }

  const counts = {
    用户: await SysUser.count(),
    部门: await SysDepartment.count(),
    角色: await SysRole.count(),
    菜单权限: await SysPermission.count(),
    客户: await Customer.count(),
    项目: await Project.count(),
    阶段: await ProjectStage.count(),
    任务: await ProjectTask.count(),
    问题: await ProjectIssue.count(),
    阶段历史: await ProjectStageHistory.count(),
  }
  console.log('[seed] 完成：', counts)
}

seed()
  .then(() => sequelize.close())
  .catch(async (err) => {
    console.error('[seed] 失败：', err)
    await sequelize.close()
    process.exit(1)
  })
