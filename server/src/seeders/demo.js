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
  CustomerUser,
  Project,
  ProjectMember,
  ProjectStage,
  ProjectTask,
  ProjectIssue,
  ProjectStageHistory,
  ProjectCostAnalysis,
  ProjectCostItem,
  ProductionNotice,
  ProjectBom,
  ProjectBomItem,
  PurchaseRequisition,
  PurchaseRequisitionItem,
  Supplier,
  PurchaseOrder,
  PurchaseOrderItem,
  IncomingInspection,
  IncomingInspectionItem,
  StockIn,
  StockInItem,
  MaterialIssue,
  MaterialIssueItem,
  ProductionExecution,
  OqcInspection,
  Shipment,
  CustomsDeclaration,
  CustomsDocument,
  CustomerAcceptance,
  ArrivalRecord,
  AcceptanceBatch,
  ProjectInvoice,
  PaymentReceipt,
} = require('../models')
const { STANDARD_DOCUMENTS } = require('../services/deliveryFlow')

const TABLES = [
  'payment_receipt',
  'project_invoice',
  'acceptance_batch',
  'arrival_record',
  'customer_acceptance',
  'customs_document',
  'customs_declaration',
  'shipment',
  'oqc_inspection',
  'production_execution',
  'material_issue_item',
  'material_issue',
  'stock_in_item',
  'stock_in',
  'incoming_inspection_item',
  'incoming_inspection',
  'purchase_order_item',
  'purchase_order',
  'supplier',
  'purchase_requisition_item',
  'purchase_requisition',
  'project_bom_item',
  'project_bom',
  'project_cost_item',
  'project_cost_analysis',
  'production_notice',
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
      { username: 'qianba', password_hash: pwd, real_name: '钱八', phone: '13800000009', email: 'qianba@example.com', user_type: 'INTERNAL', status: 1 },
      { username: 'zhengjiu', password_hash: pwd, real_name: '郑九', phone: '13800000010', email: 'zhengjiu@example.com', user_type: 'INTERNAL', status: 1 },
      { username: 'shishi', password_hash: pwd, real_name: '石十', phone: '13800000011', email: 'shishi@example.com', user_type: 'INTERNAL', status: 1 },
      { username: 'sunshiyi', password_hash: pwd, real_name: '孙十一', phone: '13800000012', email: 'sunshiyi@example.com', user_type: 'INTERNAL', status: 1 },
      { username: 'zhoushier', password_hash: pwd, real_name: '周十二', phone: '13800000013', email: 'zhoushier@example.com', user_type: 'INTERNAL', status: 1 },
      { username: 'warehouse', password_hash: pwd, real_name: '仓库管理员', phone: '13800000014', email: 'warehouse@example.com', user_type: 'INTERNAL', status: 1 },
      { username: 'material', password_hash: pwd, real_name: '物控专员', phone: '13800000015', email: 'material@example.com', user_type: 'INTERNAL', status: 1 },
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
      { department_code: 'BUSINESS', department_name: '商务部', sort_order: 6, supervisor_id: U.qianba.id, manager_id: U.qianba.id, description: '客户对接、报价、合同与结项确认' },
      { department_code: 'CUSTOMS', department_name: '关务组', sort_order: 7, supervisor_id: U.zhengjiu.id, manager_id: U.zhengjiu.id, description: '报关、物流与发运单证' },
      { department_code: 'DCC', department_name: '文控组', sort_order: 8, supervisor_id: U.shishi.id, manager_id: U.shishi.id, description: '图纸与 BOM 受控、版本发放' },
      { department_code: 'IT', department_name: '信息技术部', sort_order: 9, supervisor_id: U.admin.id, manager_id: U.admin.id, description: '系统运维、账号与权限管理' },
    ],
    { returning: true },
  )

  // ---------- 角色（20 类岗位） ----------
  const roles = await SysRole.bulkCreate(
    [
      { role_code: 'ADMIN', role_name: '系统管理员', role_category: '系统管理层', is_system: 1 },
      { role_code: 'SALES', role_name: '商务人员', role_category: '商务管理层' },
      { role_code: 'PROJECT_MANAGER', role_name: '项目经理', role_category: '项目管理层' },
      { role_code: 'PROJECT_ENGINEER', role_name: '项目工程师', role_category: '项目管理层' },
      { role_code: 'PURCHASER', role_name: '采购人员', role_category: '采购与物控层' },
      { role_code: 'MATERIAL_CONTROL', role_name: '物控人员', role_category: '采购与物控层' },
      { role_code: 'WAREHOUSE', role_name: '仓库人员', role_category: '采购与物控层' },
      { role_code: 'MECHANICAL_ENGINEER', role_name: '机械工程师', role_category: '技术设计层' },
      { role_code: 'ELECTRICAL_ENGINEER', role_name: '电气工程师', role_category: '技术设计层' },
      { role_code: 'ELECTRONIC_ENGINEER', role_name: '电子工程师', role_category: '技术设计层' },
      { role_code: 'SOFTWARE_ENGINEER', role_name: '软件工程师', role_category: '技术设计层' },
      { role_code: 'TEST_ENGINEER', role_name: '测试工程师', role_category: '技术设计层' },
      { role_code: 'PROCESS_ENGINEER', role_name: '工艺人员', role_category: '技术设计层' },
      { role_code: 'DCC', role_name: '文控人员', role_category: '技术设计层' },
      { role_code: 'PLANNER', role_name: '生产计划人员', role_category: '生产执行层' },
      { role_code: 'ASSEMBLER', role_name: '装配人员', role_category: '生产执行层' },
      { role_code: 'DEBUGGER', role_name: '调试人员', role_category: '生产执行层' },
      { role_code: 'QUALITY', role_name: '品质人员', role_category: '质量管理层' },
      { role_code: 'SYSTEM_DOC', role_name: '体系人员', role_category: '质量管理层' },
      { role_code: 'FINANCE', role_name: '财务人员', role_category: '财务管理层' },
      { role_code: 'CUSTOMS', role_name: '关务人员', role_category: '交付支持层' },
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
    SALES: ['home', 'project', 'approval', 'report'],
    PROJECT_MANAGER: ['home', 'project', 'task', 'material', 'production', 'quality', 'delivery', 'acceptance', 'approval', 'report'],
    PROJECT_ENGINEER: ['home', 'project', 'task', 'material', 'production', 'quality', 'delivery', 'acceptance', 'report'],
    PURCHASER: ['home', 'project', 'task', 'material', 'production', 'approval', 'report'],
    MATERIAL_CONTROL: ['home', 'project', 'task', 'material', 'production', 'report'],
    WAREHOUSE: ['home', 'project', 'task', 'material', 'production'],
    MECHANICAL_ENGINEER: ['home', 'project', 'task', 'production', 'quality'],
    ELECTRICAL_ENGINEER: ['home', 'project', 'task', 'production', 'quality'],
    ELECTRONIC_ENGINEER: ['home', 'project', 'task', 'production', 'quality'],
    SOFTWARE_ENGINEER: ['home', 'project', 'task', 'production', 'quality'],
    TEST_ENGINEER: ['home', 'project', 'task', 'production', 'quality'],
    DCC: ['home', 'project', 'task', 'quality', 'approval'],
    PROCESS_ENGINEER: ['home', 'project', 'task', 'production', 'quality'],
    PLANNER: ['home', 'project', 'task', 'production', 'report'],
    ASSEMBLER: ['home', 'task', 'production', 'quality'],
    DEBUGGER: ['home', 'task', 'production', 'quality'],
    QUALITY: ['home', 'project', 'task', 'quality', 'acceptance', 'report'],
    SYSTEM_DOC: ['home', 'project', 'task', 'quality', 'approval'],
    FINANCE: ['home', 'project', 'delivery', 'acceptance', 'approval', 'report'],
    CUSTOMS: ['home', 'project', 'delivery', 'report'],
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
    { user_id: U.qianba.id, role_id: R.SALES.id },
    { user_id: U.zhengjiu.id, role_id: R.CUSTOMS.id },
    { user_id: U.shishi.id, role_id: R.DCC.id },
    { user_id: U.sunshiyi.id, role_id: R.SOFTWARE_ENGINEER.id },
    { user_id: U.zhoushier.id, role_id: R.TEST_ENGINEER.id },
    { user_id: U.warehouse.id, role_id: R.WAREHOUSE.id },
    { user_id: U.material.id, role_id: R.MATERIAL_CONTROL.id },
  ])

  await SysDepartmentUser.bulkCreate([
    { department_id: depts[8].id, user_id: U.admin.id, position_name: '系统管理员', is_primary: 1, status: 1, joined_at: '2024-03-01' },
    { department_id: depts[0].id, user_id: U.zhangsan.id, position_name: '项目经理', is_primary: 1, status: 1, joined_at: '2024-06-15' },
    { department_id: depts[0].id, user_id: U.lisi.id, position_name: '项目工程师', is_primary: 1, status: 1, joined_at: '2024-07-01' },
    { department_id: depts[0].id, user_id: U.zhouba.id, position_name: '项目经理', is_primary: 1, status: 1, joined_at: '2025-01-06' },
    { department_id: depts[2].id, user_id: U.wangwu.id, position_name: '采购工程师', is_primary: 1, status: 1, joined_at: '2023-09-01' },
    { department_id: depts[3].id, user_id: U.sunqi.id, position_name: '装配组长', is_primary: 1, status: 1, joined_at: '2024-08-20' },
    { department_id: depts[4].id, user_id: U.zhaoliu.id, position_name: '品质工程师', is_primary: 1, status: 1, joined_at: '2023-05-10' },
    { department_id: depts[5].id, user_id: U.qianba.id, position_name: '商务经理', is_primary: 1, status: 1, joined_at: '2022-11-05' },
    { department_id: depts[6].id, user_id: U.zhengjiu.id, position_name: '关务专员', is_primary: 1, status: 1, joined_at: '2024-02-18' },
    { department_id: depts[7].id, user_id: U.shishi.id, position_name: '文控专员', is_primary: 1, status: 1, joined_at: '2023-12-01' },
    { department_id: depts[1].id, user_id: U.sunshiyi.id, position_name: '软件工程师', is_primary: 1, status: 1, joined_at: '2025-03-10' },
    { department_id: depts[1].id, user_id: U.zhoushier.id, position_name: '测试工程师', is_primary: 1, status: 1, joined_at: '2025-06-01' },
    { department_id: depts[3].id, user_id: U.warehouse.id, position_name: '仓库管理员', is_primary: 1, status: 1, joined_at: '2024-04-12' },
    { department_id: depts[2].id, user_id: U.material.id, position_name: '物控专员', is_primary: 1, status: 1, joined_at: '2024-05-08' },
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

  // 客户账号与客户主体绑定：客户只能看到并签收自己客户下的项目验收单
  await CustomerUser.bulkCreate(
    [{ customer_id: customers[0].id, user_id: U.chenjiu.id, is_primary_contact: 1, status: 1, created_at: new Date() }],
    { returning: true },
  )

  // ---------- 项目（12 条，覆盖列表页各状态与类型，便于答辩演示） ----------
  const PROJECT_SEED = [
    // 进行中
    {
      project_code: 'PRJ-202611-001',
      project_name: '自动化生产线项目',
      customer_id: customers[0].id,
      project_manager_id: U.zhangsan.id,
      project_engineer_id: U.lisi.id,
      pa_id: U.lisi.id,
      project_type: '自动化设备',
      project_status: 'ASSEMBLING',
      quantity: 1,
      shipping_location: '上海浦东',
      shipping_country: '中国',
      risk_level: 'LOW',
      progress_status: 'NORMAL',
      eta: '2026-12-15',
      current_stage_delay: 0,
      shipping_risk: '—',
      start_date: '2026-11-01',
      planned_delivery_date: '2026-12-10',
      contract_no: 'HT-2026-001',
      contract_amount: 1200000.0,
      created_by: U.lisi.id,
      project_description: '为客户定制自动化生产线，包含机加工、装配、检测三个工位。',
    },
    {
      project_code: 'PRJ-202611-002',
      project_name: '智能检测设备项目',
      customer_id: customers[1].id,
      project_manager_id: U.lisi.id,
      project_engineer_id: U.zhaoliu.id,
      pa_id: U.zhangsan.id,
      project_type: '检测设备',
      project_status: 'PENDING_MATERIAL',
      quantity: 2,
      shipping_location: '江苏苏州',
      shipping_country: '中国',
      risk_level: 'MEDIUM',
      progress_status: 'URGENT',
      eta: '2026-12-20',
      current_stage_delay: 2,
      shipping_risk: '芯片缺料',
      start_date: '2026-11-05',
      planned_delivery_date: '2026-12-15',
      contract_no: 'HT-2026-002',
      contract_amount: 860000.0,
      created_by: U.zhaoliu.id,
      project_description: '视觉检测设备，含上料、检测、分选。',
    },
    {
      project_code: 'PRJ-202611-005',
      project_name: '精密加工设备项目',
      customer_id: customers[4].id,
      project_manager_id: U.zhouba.id,
      project_engineer_id: U.lisi.id,
      pa_id: U.lisi.id,
      project_type: '加工设备',
      project_status: 'DEBUGGING',
      quantity: 1,
      shipping_location: '德国慕尼黑',
      shipping_country: '德国',
      risk_level: 'LOW',
      progress_status: 'NORMAL',
      eta: '2026-12-25',
      current_stage_delay: 0,
      shipping_risk: '海运周期长',
      start_date: '2026-11-18',
      planned_delivery_date: '2026-12-18',
      contract_no: 'HT-2026-005',
      contract_amount: 980000.0,
      created_by: U.lisi.id,
      project_description: '精密磨削设备，含自动上下料。',
    },
    {
      project_code: 'PRJ-202611-006',
      project_name: '新能源电池装配线',
      customer_id: customers[0].id,
      project_manager_id: U.zhangsan.id,
      project_engineer_id: U.lisi.id,
      pa_id: U.lisi.id,
      project_type: '自动化设备',
      project_status: 'CONCEPT',
      quantity: 1,
      shipping_location: '广东深圳',
      shipping_country: '中国',
      risk_level: 'HIGH',
      progress_status: 'DELAYED',
      eta: '2027-01-10',
      current_stage_delay: 5,
      shipping_risk: '—',
      start_date: '2026-10-08',
      planned_delivery_date: '2026-12-25',
      contract_no: 'HT-2026-006',
      contract_amount: 2400000.0,
      created_by: U.lisi.id,
      project_description: '电芯上料、模组装配、气密检测与下线测试整线。',
    },
    // 未开始
    {
      project_code: 'PRJ-202611-004',
      project_name: '自动包装设备项目',
      customer_id: customers[3].id,
      project_manager_id: U.zhaoliu.id,
      project_engineer_id: U.sunqi.id,
      pa_id: U.zhangsan.id,
      project_type: '包装设备',
      project_status: 'CONCEPT',
      quantity: 3,
      shipping_location: '浙江杭州',
      shipping_country: '中国',
      risk_level: 'LOW',
      progress_status: 'NORMAL',
      eta: '2026-12-30',
      current_stage_delay: 0,
      shipping_risk: '—',
      start_date: '2026-11-15',
      planned_delivery_date: '2026-12-20',
      contract_no: 'HT-2026-004',
      contract_amount: 430000.0,
      created_by: U.sunqi.id,
      project_description: '食品自动装盒、封箱、码垛线。',
    },
    {
      project_code: 'PRJ-202611-012',
      project_name: '在线检测平台',
      customer_id: customers[1].id,
      project_manager_id: U.lisi.id,
      project_engineer_id: U.wangwu.id,
      pa_id: U.lisi.id,
      project_type: '检测设备',
      project_status: 'CONCEPT',
      quantity: 1,
      shipping_location: '江苏南京',
      shipping_country: '中国',
      risk_level: 'LOW',
      progress_status: 'NORMAL',
      eta: '2027-01-20',
      current_stage_delay: 0,
      shipping_risk: '—',
      start_date: '2026-11-20',
      planned_delivery_date: '2027-01-15',
      contract_no: 'HT-2026-012',
      contract_amount: 560000.0,
      created_by: U.wangwu.id,
      project_description: '产线在线尺寸与外观检测平台，含数据看板。',
    },
    // 延期
    {
      project_code: 'PRJ-202611-003',
      project_name: '机器人工作站项目',
      customer_id: customers[2].id,
      project_manager_id: U.wangwu.id,
      project_engineer_id: U.lisi.id,
      pa_id: U.zhangsan.id,
      project_type: '机器人',
      project_status: 'SHIPPED_PENDING_ENTRY',
      quantity: 2,
      shipping_location: '美国洛杉矶',
      shipping_country: '美国',
      risk_level: 'HIGH',
      progress_status: 'DELAYED',
      eta: '2026-12-05',
      current_stage_delay: 10,
      shipping_risk: '关税变动风险',
      start_date: '2026-09-20',
      planned_delivery_date: '2026-11-15',
      contract_no: 'HT-2026-003',
      contract_amount: 650000.0,
      created_by: U.lisi.id,
      project_description: '六轴机器人上下料工作站。',
    },
    {
      project_code: 'PRJ-202611-009',
      project_name: '食品包装线改造',
      customer_id: customers[3].id,
      project_manager_id: U.zhouba.id,
      project_engineer_id: U.sunqi.id,
      pa_id: U.lisi.id,
      project_type: '包装设备',
      project_status: 'PENDING_SHIPMENT',
      quantity: 1,
      shipping_location: '越南河内',
      shipping_country: '越南',
      risk_level: 'MEDIUM',
      progress_status: 'DELAYED',
      eta: '2026-11-25',
      current_stage_delay: 7,
      shipping_risk: '跨国物流延迟',
      start_date: '2026-09-01',
      planned_delivery_date: '2026-11-10',
      contract_no: 'HT-2026-009',
      contract_amount: 720000.0,
      created_by: U.sunqi.id,
      project_description: '老线改造：更换封箱机与码垛机器人，产能提升 40%。',
    },
    // 已完成
    {
      project_code: 'PRJ-202611-007',
      project_name: '视觉分选设备',
      customer_id: customers[1].id,
      project_manager_id: U.lisi.id,
      project_engineer_id: U.zhaoliu.id,
      pa_id: U.zhangsan.id,
      project_type: '检测设备',
      project_status: 'SHIPPED',
      quantity: 1,
      shipping_location: '中国苏州',
      shipping_country: '中国',
      risk_level: 'LOW',
      progress_status: 'NORMAL',
      eta: '2026-09-30',
      current_stage_delay: 0,
      shipping_risk: '—',
      start_date: '2026-06-10',
      planned_delivery_date: '2026-09-30',
      actual_delivery_date: '2026-09-28',
      contract_no: 'HT-2026-007',
      contract_amount: 380000.0,
      created_by: U.zhaoliu.id,
      project_description: '外观缺陷视觉分选设备，节拍 60 件/分钟。',
    },
    {
      project_code: 'PRJ-202611-008',
      project_name: '焊接机器人单元',
      customer_id: customers[2].id,
      project_manager_id: U.wangwu.id,
      project_engineer_id: U.lisi.id,
      pa_id: U.lisi.id,
      project_type: '机器人',
      project_status: 'SHIPPED',
      quantity: 1,
      shipping_location: '中国武汉',
      shipping_country: '中国',
      risk_level: 'LOW',
      progress_status: 'NORMAL',
      eta: '2026-10-20',
      current_stage_delay: 0,
      shipping_risk: '—',
      start_date: '2026-07-05',
      planned_delivery_date: '2026-10-20',
      actual_delivery_date: '2026-10-18',
      contract_no: 'HT-2026-008',
      contract_amount: 590000.0,
      created_by: U.lisi.id,
      project_description: '双工位焊接机器人单元，含变位机与除尘。',
    },
    {
      project_code: 'PRJ-202611-010',
      project_name: '精密磨床项目',
      customer_id: customers[4].id,
      project_manager_id: U.zhaoliu.id,
      project_engineer_id: U.sunqi.id,
      pa_id: U.zhangsan.id,
      project_type: '加工设备',
      project_status: 'SHIPPED',
      quantity: 1,
      shipping_location: '中国大连',
      shipping_country: '中国',
      risk_level: 'LOW',
      progress_status: 'NORMAL',
      eta: '2026-09-15',
      current_stage_delay: 0,
      shipping_risk: '—',
      start_date: '2026-05-15',
      planned_delivery_date: '2026-09-15',
      actual_delivery_date: '2026-09-12',
      contract_no: 'HT-2026-010',
      contract_amount: 1050000.0,
      created_by: U.sunqi.id,
      project_description: '数控精密磨床，配自动上下料与在线测量。',
    },
    // 已关闭
    {
      project_code: 'PRJ-202611-011',
      project_name: '智能仓储立库',
      customer_id: customers[0].id,
      project_manager_id: U.zhangsan.id,
      project_engineer_id: U.lisi.id,
      pa_id: U.lisi.id,
      project_type: '自动化设备',
      project_status: 'SHIPPED',
      quantity: 1,
      shipping_location: '中国合肥',
      shipping_country: '中国',
      risk_level: 'LOW',
      progress_status: 'NORMAL',
      eta: '2026-08-30',
      current_stage_delay: 0,
      shipping_risk: '—',
      start_date: '2026-04-01',
      planned_delivery_date: '2026-08-30',
      actual_delivery_date: '2026-08-25',
      contract_no: 'HT-2026-011',
      contract_amount: 3200000.0,
      created_by: U.zhangsan.id,
      project_description: '成品立库与 AGV 搬运系统，验收后已关闭归档。',
    },
  ]

  const projects = await Project.bulkCreate(PROJECT_SEED, { returning: true })

  // ---------- 项目成员 ----------
  for (const p of projects) {
    await ProjectMember.bulkCreate([
      { project_id: p.id, user_id: p.project_manager_id, role_id: R.PROJECT_MANAGER.id, member_duty: '项目统筹、预算与交付', is_lead: 1, joined_at: p.start_date, status: 1 },
      { project_id: p.id, user_id: p.project_engineer_id, role_id: R.PROJECT_ENGINEER.id, member_duty: '跨部门协调、进度与验收', is_lead: 1, joined_at: p.start_date, status: 1 },
      { project_id: p.id, user_id: U.wangwu.id, role_id: R.PURCHASER.id, member_duty: '采购执行与到货跟踪', status: 1 },
      { project_id: p.id, user_id: U.material.id, role_id: R.MATERIAL_CONTROL.id, member_duty: '物料齐套与下单跟进', status: 1 },
      { project_id: p.id, user_id: U.warehouse.id, role_id: R.WAREHOUSE.id, member_duty: '收货、入库与发料', status: 1 },
    ])
  }

  // ---------- 阶段模板（按企业真实「项目管理流程」拆 12 段，权重合计 1.00） ----------
  const STAGE_TPL = [
    { stage_code: 'NEED', stage_name: '需求与可行性', weight: 0.05, owner: 'pm' },
    { stage_code: 'CONCEPT', stage_name: '方案与原理图设计', weight: 0.1, owner: 'pa' },
    { stage_code: 'COST', stage_name: '成本与报价', weight: 0.05, owner: 'pa' },
    { stage_code: 'INITIATION', stage_name: '立项与设计细化', weight: 0.1, owner: 'pa' },
    { stage_code: 'KICKOFF', stage_name: '启动与文件下发', weight: 0.1, owner: 'pm' },
    { stage_code: 'PURCHASE', stage_name: '采购与齐料', weight: 0.2, owner: 'purchaser' },
    { stage_code: 'BUILD', stage_name: '装配与调试', weight: 0.16, owner: 'assembler' },
    { stage_code: 'SHIP', stage_name: '发货与报关', weight: 0.08, owner: 'customs' },
    { stage_code: 'ARRIVAL', stage_name: '到货与现场调试', weight: 0.07, owner: 'aftersales' },
    { stage_code: 'ACCEPTANCE', stage_name: '客户验收', weight: 0.04, owner: 'pa' },
    { stage_code: 'INVOICE', stage_name: '开票与回款', weight: 0.03, owner: 'sales' },
    { stage_code: 'CLOSURE', stage_name: '项目结项', weight: 0.02, owner: 'pm' },
  ]

  const PROJECT_PROGRESS = {
    // 进行中 / 未开始
    'PRJ-202611-001': [100, 100, 100, 100, 100, 100, 50, 0, 0, 0, 0, 0],
    'PRJ-202611-002': [100, 100, 100, 100, 100, 80, 0, 0, 0, 0, 0, 0],
    'PRJ-202611-005': [100, 100, 100, 100, 100, 90, 20, 0, 0, 0, 0, 0],
    'PRJ-202611-006': [100, 60, 40, 0, 0, 0, 0, 0, 0, 0, 0, 0],
    'PRJ-202611-004': [30, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0],
    'PRJ-202611-012': [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0],
    // 延期
    'PRJ-202611-003': [100, 100, 100, 100, 100, 100, 70, 10, 0, 0, 0, 0],
    'PRJ-202611-009': [100, 100, 100, 100, 100, 100, 75, 20, 0, 0, 0, 0],
    // 已完成 / 已关闭
    'PRJ-202611-007': [100, 100, 100, 100, 100, 100, 100, 100, 100, 100, 100, 100],
    'PRJ-202611-008': [100, 100, 100, 100, 100, 100, 100, 100, 100, 100, 100, 100],
    'PRJ-202611-010': [100, 100, 100, 100, 100, 100, 100, 100, 100, 100, 100, 100],
    'PRJ-202611-011': [100, 100, 100, 100, 100, 100, 100, 100, 100, 100, 100, 100],
  }

  for (const p of projects) {
    const percents = PROJECT_PROGRESS[p.project_code] || []
    const totalDays = daysBetween(p.start_date, p.planned_delivery_date)
    const ownerMap = {
      sales: U.qianba.id,
      pm: p.project_manager_id,
      pa: p.project_engineer_id,
      purchaser: U.wangwu.id,
      quality: U.zhaoliu.id,
      assembler: U.sunqi.id,
      customs: U.zhengjiu.id,
      aftersales: U.sunshiyi.id,
    }
    let cursor = 0
    for (let i = 0; i < STAGE_TPL.length; i++) {
      const tpl = STAGE_TPL[i]
      const progress = percents[i] || 0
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
        owner_user_id: ownerMap[tpl.owner] || p.project_engineer_id,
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
    { idx: 2, name: 'CA 成本核算', code: 'T-03', status: 'IN_PROGRESS', priority: 'HIGH', progress: 60, hours: 16 },
    { idx: 5, name: '采购下单与催料', code: 'T-04', status: 'OVERDUE', priority: 'MEDIUM', progress: 20, hours: 8 },
    { idx: 6, name: '装配调试跟踪', code: 'T-05', status: 'IN_PROGRESS', priority: 'MEDIUM', progress: 50, hours: 16 },
    { idx: 9, name: '验收资料归档', code: 'T-06', status: 'NOT_STARTED', priority: 'LOW', progress: 0, hours: 12 },
  ]

  let ti = 0
  for (const p of projects) {
    const list = stageByProject[p.id] || []
    for (const t of TASK_TPL) {
      const stage = list[t.idx]
      const stageProgress = stage ? Number(stage.progress) || 0 : 0
      const isOverdue = t.status === 'OVERDUE' && stageProgress > 0 && stageProgress < 100
      const done = stageProgress >= 100
      const taskStatus = done ? 'COMPLETED' : stageProgress > 0 ? 'IN_PROGRESS' : 'NOT_STARTED'
      const taskProgress = done ? 100 : stageProgress > 0 ? Math.min(t.progress, 90) : 0
      await ProjectTask.create({
        project_id: p.id,
        stage_id: stage ? stage.id : null,
        task_code: `${p.project_code}-${t.code}`,
        task_name: t.name,
        task_description: `${p.project_name} - ${t.name}`,
        responsible_user_id: [U.lisi.id, U.wangwu.id, U.sunqi.id, U.zhaoliu.id][ti % 4],
        priority: isOverdue ? 'HIGH' : t.priority,
        task_status: taskStatus,
        progress: taskProgress,
        planned_start_at: `${stage ? stage.planned_start_date : '2026-11-05'} 09:00:00`,
        planned_end_at: `${stage ? stage.planned_end_date : '2026-12-05'} 18:00:00`,
        actual_start_at: taskProgress > 0 ? `${stage ? stage.planned_start_date : '2026-11-06'} 09:00:00` : null,
        actual_end_at: done ? `${stage ? stage.planned_end_date : '2026-11-18'} 18:00:00` : null,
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
      project_id: projects[0].id,
      issue_code: `${projects[0].project_code}-I02`,
      issue_title: '联调节拍偏差',
      issue_description: '连续运行节拍 48s/件，高于设计值 42s/件。',
      issue_type: 'QUALITY',
      severity: 'MEDIUM',
      issue_status: 'CLOSED',
      reporter_user_id: U.zhangsan.id,
      owner_user_id: U.lisi.id,
      discovered_at: '2026-11-10 09:20:00',
      expected_resolve_at: '2026-11-15 18:00:00',
      resolved_at: '2026-11-14 16:30:00',
      resolution: '调整伺服加减速参数并复测，节拍恢复至 42s/件。',
      customer_visible: 0,
    },
    {
      project_id: projects[0].id,
      issue_code: `${projects[0].project_code}-I03`,
      issue_title: '安全光栅到货延迟',
      issue_description: '安全光栅预计 11-26 到货，较计划晚 4 天，可能影响整线联调。',
      issue_type: 'MATERIAL',
      severity: 'HIGH',
      issue_status: 'OPEN',
      reporter_user_id: U.zhangsan.id,
      owner_user_id: U.wangwu.id,
      discovered_at: '2026-11-18 14:10:00',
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

  // ---------- CA 成本分析（PA 编制：内容工程师提供、价格取采购最近成交价） ----------
  const COST_ITEMS = [
    { item_category: 'MATERIAL', item_name: '伺服电机', spec_model: 'SV-750W', quantity: 4, unit: '台', unit_price: 1850, price_source: 'LATEST_PURCHASE', supplier_name: '汇川代理商', last_purchase_at: '2026-09-18' },
    { item_category: 'MATERIAL', item_name: '减速机', spec_model: 'RV-40', quantity: 2, unit: '台', unit_price: 1260, price_source: 'LATEST_PURCHASE', supplier_name: '纽卡特', last_purchase_at: '2026-08-30' },
    { item_category: 'PROCESS', item_name: '机架机加工', spec_model: '按图加工', quantity: 1, unit: '套', unit_price: 8600, price_source: 'QUOTE', supplier_name: '精工机加工厂' },
    { item_category: 'MATERIAL', item_name: 'PLC 控制单元', spec_model: 'S7-1200', quantity: 1, unit: '套', unit_price: 4200, price_source: 'LATEST_PURCHASE', supplier_name: '西门子代理', last_purchase_at: '2026-10-12' },
    { item_category: 'LABOR', item_name: '装配调试人工', spec_model: '按工时估算', quantity: 120, unit: '小时', unit_price: 85, price_source: 'ESTIMATE' },
    { item_category: 'OUTSOURCE', item_name: '包材木箱定制', spec_model: '免熏蒸木箱', quantity: 1, unit: '套', unit_price: 1600, price_source: 'QUOTE', supplier_name: '顺通包装' },
  ]

  let caSeq = 0
  for (const p of projects) {
    const list = stageByProject[p.id] || []
    const progress = PROJECT_PROGRESS[p.project_code] || []
    const costStage = list[2]
    if (!costStage || (progress[2] || 0) <= 0) continue
    caSeq++
    const done = (progress[2] || 0) >= 100
    const items = COST_ITEMS.map((it, i) => ({
      ...it,
      amount: Number((it.quantity * it.unit_price).toFixed(2)),
      sort_order: i + 1,
    }))
    const total = Number(items.reduce((sum, it) => sum + it.amount, 0).toFixed(2))
    const preparedBy = caSeq % 4 === 0 ? p.project_manager_id : p.project_engineer_id
    const analysis = await ProjectCostAnalysis.create({
      project_id: p.id,
      cost_code: `${p.project_code}-CA01`,
      version: 1,
      cost_status: done ? 'APPROVED' : 'SUBMITTED',
      total_amount: total,
      currency_code: 'CNY',
      prepared_by: preparedBy,
      submitted_by: preparedBy,
      submitted_at: '2026-11-08 10:00:00',
      submitted_at: '2026-11-08 10:00:00',
      approved_by: done ? p.project_manager_id : null,
      approved_at: done ? '2026-11-10 15:30:00' : null,
      valid_from: p.start_date,
      valid_to: p.planned_delivery_date,
      remark: '价格口径：物料取采购最近一次成交价，加工与外包取供应商报价，人工按标准工时估算。',
      created_by: preparedBy,
    })
    await ProjectCostItem.bulkCreate(items.map((it) => ({ ...it, cost_analysis_id: analysis.id })))
  }

  // 成本变更复核：进行中的项目追加工位，产生 V2 待审批 CA（用于审批中心待办演示）
  const changeProjects = projects
    .filter((p) => (PROJECT_PROGRESS[p.project_code] || [])[2] > 0)
    .filter((p) => (PROJECT_PROGRESS[p.project_code] || [])[11] < 100)
    .slice(0, 3)
  for (const p of changeProjects) {
    const items = COST_ITEMS.slice(0, 4).map((it, i) => ({
      ...it,
      quantity: it.quantity + 1,
      amount: Number(((it.quantity + 1) * it.unit_price).toFixed(2)),
      sort_order: i + 1,
    }))
    const total = Number(items.reduce((sum, it) => sum + it.amount, 0).toFixed(2))
    const analysis = await ProjectCostAnalysis.create({
      project_id: p.id,
      cost_code: `${p.project_code}-CA02`,
      version: 2,
      cost_status: 'SUBMITTED',
      total_amount: total,
      currency_code: 'CNY',
      prepared_by: U.qianba.id,
      submitted_by: U.qianba.id,
      submitted_at: '2026-11-18 14:20:00',
      valid_from: p.start_date,
      valid_to: p.planned_delivery_date,
      remark: '[成本变更] 客户追加视觉检测工位，按采购最新成交价复核。',
      created_by: U.qianba.id,
    })
    await ProjectCostItem.bulkCreate(items.map((it) => ({ ...it, cost_analysis_id: analysis.id })))
  }

  // ---------- 生产通知单（启动会排单后交后端计划） ----------
  const seededNotices = []
  const seededShipments = []
  for (const p of projects) {
    const progress = PROJECT_PROGRESS[p.project_code] || []
    if ((progress[4] || 0) <= 0) continue
    const purchaseStarted = (progress[5] || 0) > 0
    const allDone = (progress[11] || 0) >= 100
    const pStart = p.start_date
    const assemblyStart = addDays(pStart, Math.round(daysBetween(pStart, p.planned_delivery_date) * 0.6))
    const assemblyEnd = addDays(assemblyStart, 12)
    const debugStart = addDays(assemblyEnd, 1)
    const debugEnd = addDays(debugStart, 8)

    const notice = await ProductionNotice.create({
      project_id: p.id,
      notice_no: `${p.project_code}-PN01`,
      version: 1,
      notice_status: allDone ? 'COMPLETED' : purchaseStarted ? 'IN_PROGRESS' : 'RELEASED',
      plan_owner_user_id: U.sunqi.id,
      issued_by: p.project_manager_id,
      issued_at: `${addDays(pStart, Math.round(daysBetween(pStart, p.planned_delivery_date) * 0.15))} 09:30:00`,
      planned_kickoff_date: addDays(pStart, Math.round(daysBetween(pStart, p.planned_delivery_date) * 0.2)),
      planned_assembly_start: assemblyStart,
      planned_assembly_end: assemblyEnd,
      planned_debug_start: debugStart,
      planned_debug_end: debugEnd,
      planned_delivery_date: p.planned_delivery_date,
      packaging_required: 1,
      notice_content: `${p.project_name}：1 套，含机架、控制柜与夹具；装配后需按调试大纲逐工位验证，出货前完成包材木箱包装与拍照留档。`,
      remark: '图纸版本以客户确认版为准，装配中发现干涉由 PA 组织三专业工程师与品质、工艺共同处理。',
      created_by: p.project_engineer_id,
    })
    seededNotices.push({ notice, project: p, allDone, purchaseStarted, assemblyStart, assemblyEnd, debugStart, debugEnd })
  }

  // ---------- 生产执行 / OQC / 出货（第八批） ----------
  for (const row of seededNotices) {
    const { notice, project: p, allDone, purchaseStarted, assemblyStart, assemblyEnd, debugStart, debugEnd } = row
    const isPrimary = p.project_code === 'PRJ-202611-001'
    const productionStatus = allDone
      ? 'SHIPPED'
      : isPrimary
        ? 'READY'
        : p.project_code === 'PRJ-202611-002'
          ? 'WAITING'
          : p.project_code === 'PRJ-202611-005'
            ? 'DEBUGGING'
            : 'OQC'
    const execution = await ProductionExecution.create({
      project_id: p.id,
      notice_id: notice.id,
      execution_code: `${notice.notice_no}-EX01`,
      production_status: productionStatus,
      assembly_qty: 1,
      assembly_owner_id: productionStatus === 'WAITING' ? null : U.sunqi.id,
      debug_owner_id: productionStatus === 'WAITING' ? null : U.sunqi.id,
      assembly_start_date: productionStatus === 'WAITING' ? null : assemblyStart,
      assembly_end_date: productionStatus === 'WAITING' ? null : assemblyEnd,
      debug_start_date: productionStatus === 'WAITING' ? null : debugStart,
      debug_end_date: ['OQC', 'READY', 'SHIPPED'].includes(productionStatus) ? debugEnd : null,
      debug_result: ['OQC', 'READY', 'SHIPPED'].includes(productionStatus) ? 'PASS' : 'PENDING',
      issue_count: productionStatus === 'OQC' ? 2 : 0,
      remark: productionStatus === 'WAITING' ? '通知单已下发，等待装配' : '按调试大纲完成总装、动作与功能验证',
      created_by: U.sunqi.id,
      created_at: new Date(),
      updated_at: new Date(),
    })

    if (['OQC', 'READY', 'SHIPPED'].includes(productionStatus)) {
      const passed = productionStatus !== 'OQC'
      const oqc = await OqcInspection.create({
        project_id: p.id,
        notice_id: notice.id,
        execution_id: execution.id,
        oqc_code: `${notice.notice_no}-OQC01`,
        oqc_status: passed ? 'PASSED' : 'PENDING',
        inspection_qty: 1,
        pass_qty: passed ? 1 : 0,
        ng_qty: 0,
        inspector_id: passed ? U.zhaoliu.id : null,
        inspected_at: passed ? `${debugEnd} 16:20:00` : null,
        remark: passed ? '外观、标识、随机资料与功能抽检合格' : '调试完成，待 OQC 出货检验',
        created_at: new Date(),
        updated_at: new Date(),
      })

      if (passed) {
        const shipment = await Shipment.create({
          project_id: p.id,
          notice_id: notice.id,
          oqc_id: oqc.id,
          shipment_code: `${notice.notice_no}-SH01`,
          shipment_status: allDone ? 'SHIPPED' : 'DRAFT',
          packing_qty: 1,
          package_count: 1,
          gross_weight: 680,
          destination: '客户指定收货地',
          carrier: '德邦物流',
          tracking_no: allDone ? `DB${String(p.id).padStart(6, '0')}` : null,
          etd: p.planned_delivery_date,
          ship_date: allDone ? p.actual_delivery_date || p.planned_delivery_date : null,
          confirmed_by: allDone ? U.zhengjiu.id : null,
          confirmed_at: allDone ? `${p.actual_delivery_date || p.planned_delivery_date} 17:00:00` : null,
          remark: allDone ? '木箱包装，随机资料与备件随箱发运' : 'OQC 合格，待仓库 / 关务确认出货',
          created_at: new Date(),
          updated_at: new Date(),
        })
        seededShipments.push({ shipment, project: p, notice, allDone })
      }
    }
  }

  // ---------- 报关单证 / 客户签收（第九批） ----------
  for (const row of seededShipments) {
    const { shipment, project: p, allDone } = row
    const shipDate = shipment.ship_date || p.planned_delivery_date
    const declarationDate = allDone ? addDays(shipDate, -3) : null
    const declaration = await CustomsDeclaration.create({
      project_id: p.id,
      notice_id: shipment.notice_id,
      shipment_id: shipment.id,
      declaration_code: `${shipment.shipment_code}-CD01`,
      customs_type: 'NORMAL',
      customs_status: allDone ? 'RELEASED' : 'DRAFT',
      customs_broker: '中外运报关行',
      port_name: '上海外高桥港',
      invoice_no: `INV-${p.project_code}-01`,
      currency: 'CNY',
      amount: Number(p.contract_amount || 0),
      declaration_date: allDone ? declarationDate : null,
      release_date: allDone ? shipDate : null,
      submitted_by: allDone ? U.zhengjiu.id : null,
      submitted_at: allDone ? `${declarationDate} 10:00:00` : null,
      released_by: allDone ? U.zhengjiu.id : null,
      released_at: allDone ? `${shipDate} 15:30:00` : null,
      remark: allDone ? '单证齐全，海关已放行' : 'OQC 合格生成出货单，待关务准备报关单证',
      created_at: new Date(),
      updated_at: new Date(),
    })

    const docNos = {
      INVOICE: `INV-${p.project_code}-01`,
      PACKING_LIST: `PL-${p.project_code}-01`,
      CONTRACT: `CT-${p.project_code}`,
      EC: `EC-${p.project_code}-01`,
      RELEASE: `RL-${p.project_code}-01`,
    }
    const preparedTypes = allDone ? STANDARD_DOCUMENTS.map((d) => d.doc_type) : ['INVOICE', 'PACKING_LIST', 'CONTRACT']
    await CustomsDocument.bulkCreate(
      STANDARD_DOCUMENTS.map((item) => {
        const ready = preparedTypes.includes(item.doc_type)
        return {
          declaration_id: declaration.id,
          doc_type: item.doc_type,
          doc_name: item.doc_name,
          doc_no: docNos[item.doc_type],
          doc_status: ready ? 'READY' : 'PENDING',
          sort_order: item.sort_order,
          ready_by: ready ? U.zhengjiu.id : null,
          ready_at: ready ? `${declarationDate || p.planned_delivery_date} 09:30:00` : null,
          remark: ready ? '已核对，随报关资料提交' : '待关务补齐',
          created_at: new Date(),
          updated_at: new Date(),
        }
      }),
    )

    if (allDone) {
      const acceptanceStatus =
        p.project_code === 'PRJ-202611-011'
          ? 'PENDING'
          : p.project_code === 'PRJ-202611-010'
            ? 'CONDITIONAL'
            : 'ACCEPTED'
      const signed = acceptanceStatus !== 'PENDING'
      await CustomerAcceptance.create({
        project_id: p.id,
        notice_id: shipment.notice_id,
        shipment_id: shipment.id,
        acceptance_code: `${shipment.shipment_code}-AC01`,
        acceptance_status: acceptanceStatus,
        accepted_qty: 1,
        arrival_date: addDays(shipDate, 2),
        sign_date: signed ? addDays(shipDate, 3) : null,
        signer_name: signed ? '王工' : null,
        signer_title: signed ? '设备部经理' : null,
        issue_count: acceptanceStatus === 'CONDITIONAL' ? 1 : 0,
        signed_by: signed ? U.zhengjiu.id : null,
        signed_at: signed ? `${addDays(shipDate, 3)} 14:00:00` : null,
        remark:
          acceptanceStatus === 'ACCEPTED'
            ? '设备到厂开箱检查正常，随机资料齐全，客户签收'
            : acceptanceStatus === 'CONDITIONAL'
              ? '设备已接收，防护门互锁需现场整改，整改后补确认'
              : '报关放行且出货完成，待客户签收',
        created_at: new Date(),
        updated_at: new Date(),
      })
    }
  }

  // ---------- 到货现场调试 / 正式验收 / 开票 / 回款（第十批） ----------
  const FINANCE_SEED = {
    'PRJ-202611-007': {
      siteOwner: 'lisi',
      arrival: { arrivalOffset: 2, debugStartOffset: 2, debugEndOffset: 6, issueCount: 0, remark: '设备到厂开箱正常，现场完成安装、上电与节拍验证，客户操作培训完成。' },
      batches: [
        { type: 'FINAL', status: 'PASSED', plannedOffset: 5, actualOffset: 7, signer: '王工', title: '设备部经理', issueCount: 0, summary: '终验收通过，设备节拍、精度与安全联锁均满足技术协议。' },
      ],
      invoices: [
        { amount: 190000, status: 'ISSUED', batchIndex: 0, issueOffset: 8, remark: '预付款发票，合同 50%。' },
        { amount: 190000, status: 'ISSUED', batchIndex: 0, issueOffset: 20, remark: '验收款发票，合同尾款 50%。' },
      ],
      receipts: [
        { amount: 190000, invoiceIndex: 0, type: 'PROGRESS', method: 'BANK', dateOffset: 15, bankRef: 'BK2607001' },
        { amount: 190000, invoiceIndex: 1, type: 'FINAL', method: 'BANK', dateOffset: 30, bankRef: 'BK2607002' },
      ],
    },
    'PRJ-202611-008': {
      siteOwner: 'lisi',
      arrival: { arrivalOffset: 3, debugStartOffset: 3, debugEndOffset: 7, issueCount: 0, remark: '到货开箱检查合格，现场完成视觉标定与 MES 联调，试产 30 件全部通过。' },
      batches: [
        { type: 'FINAL', status: 'PASSED', plannedOffset: 6, actualOffset: 9, signer: '李经理', title: '生产总监', issueCount: 0, summary: '终验收通过，产能与良率达成，随机资料及备件清单齐全。' },
      ],
      invoices: [
        { amount: 354000, status: 'ISSUED', batchIndex: 0, issueOffset: 9, remark: '预验收后开票，合同 60%。' },
        { amount: 236000, status: 'ISSUED', batchIndex: 0, issueOffset: 25, remark: '终验收后开票，合同 40%。' },
      ],
      receipts: [
        { amount: 354000, invoiceIndex: 0, type: 'PROGRESS', method: 'BANK', dateOffset: 16, bankRef: 'BK2608001' },
        { amount: 118000, invoiceIndex: 1, type: 'PROGRESS', method: 'BANK', dateOffset: 34, bankRef: 'BK2608002' },
      ],
    },
    'PRJ-202611-010': {
      siteOwner: 'sunshiyi',
      arrival: { arrivalOffset: 2, debugStartOffset: 3, debugEndOffset: 8, issueCount: 1, remark: '开箱检查发现防护门互锁接线松动，现场整改后复测通过；其余功能正常。' },
      batches: [
        { type: 'PRE', status: 'PASSED', plannedOffset: 6, actualOffset: 7, signer: '王工', title: '设备部经理', issueCount: 1, summary: '预验收通过，遗留防护门互锁整改 1 项，整改后复查合格。' },
        { type: 'FINAL', status: 'PASSED', plannedOffset: 14, actualOffset: 15, signer: '王工', title: '设备部经理', issueCount: 0, summary: '终验收通过，整改项已闭环，设备移交客户产线。' },
      ],
      invoices: [
        { amount: 630000, status: 'ISSUED', batchIndex: 0, issueOffset: 8, remark: '预验收款开票，合同 60%。' },
        { amount: 420000, status: 'DRAFT', batchIndex: 1, remark: '终验收款待财务确认开票，合同 40%。' },
      ],
      receipts: [
        { amount: 630000, invoiceIndex: 0, type: 'PROGRESS', method: 'BANK', dateOffset: 18, bankRef: 'BK2610001' },
      ],
    },
    'PRJ-202611-011': {
      siteOwner: 'sunshiyi',
      arrival: { arrivalOffset: 3, debugStartOffset: 4, debugEndOffset: 10, issueCount: 0, remark: '两条线体分批到厂，开箱与单机调试完成，联动试运行稳定。' },
      batches: [
        { type: 'PRE', status: 'PASSED', plannedOffset: 8, actualOffset: 10, signer: '赵总', title: '制造中心总监', issueCount: 0, summary: '预验收通过，允许进入批量试产。' },
        { type: 'FINAL', status: 'PENDING', plannedOffset: 22, actualOffset: null, signer: null, title: null, issueCount: 0, summary: null },
      ],
      invoices: [
        { amount: 1600000, status: 'ISSUED', batchIndex: 0, issueOffset: 12, remark: '预验收款开票，合同 50%。' },
        { amount: 1600000, status: 'ISSUED', batchIndex: 0, issueOffset: 26, remark: '发货款开票，合同 50%。' },
      ],
      receipts: [
        { amount: 1600000, invoiceIndex: 0, type: 'PROGRESS', method: 'BANK', dateOffset: 20, bankRef: 'BK2611001' },
        { amount: 1600000, invoiceIndex: 1, type: 'FINAL', method: 'BANK', dateOffset: 36, bankRef: 'BK2611002' },
      ],
    },
  }

  const amount2 = (v) => Math.round(Number(v || 0) * 100) / 100
  const taxParts = (amount, rate = 13) => {
    const total = amount2(amount)
    const net = amount2(total / (1 + rate / 100))
    return { total, net, tax: amount2(total - net) }
  }

  for (const row of seededShipments) {
    const { shipment, project: p, allDone } = row
    if (!allDone) continue
    const plan = FINANCE_SEED[p.project_code]
    if (!plan) continue
    const shipDate = shipment.ship_date || p.planned_delivery_date
    const owner = U[plan.siteOwner] || U.lisi

    const arrivalDate = addDays(shipDate, plan.arrival.arrivalOffset)
    const debugStart = addDays(shipDate, plan.arrival.debugStartOffset)
    const debugEnd = addDays(shipDate, plan.arrival.debugEndOffset)
    await ArrivalRecord.create({
      project_id: p.id,
      notice_id: shipment.notice_id,
      shipment_id: shipment.id,
      arrival_code: `${shipment.shipment_code}-AR01`,
      arrival_status: 'COMPLETED',
      arrival_date: arrivalDate,
      arrival_qty: 1,
      check_result: 'PASS',
      site_owner_id: owner.id,
      debug_start_date: debugStart,
      debug_end_date: debugEnd,
      debug_result: 'PASS',
      issue_count: plan.arrival.issueCount,
      report_no: `${p.project_code}-SR01`,
      completed_by: owner.id,
      completed_at: `${debugEnd} 18:00:00`,
      remark: plan.arrival.remark,
      created_at: new Date(),
      updated_at: new Date(),
    })

    const batchRows = []
    for (let i = 0; i < plan.batches.length; i += 1) {
      const b = plan.batches[i]
      const plannedDate = addDays(shipDate, b.plannedOffset)
      const actualDate = b.actualOffset == null ? null : addDays(shipDate, b.actualOffset)
      const batch = await AcceptanceBatch.create({
        project_id: p.id,
        notice_id: shipment.notice_id,
        shipment_id: shipment.id,
        batch_code: `${p.project_code}-AB${String(i + 1).padStart(2, '0')}`,
        batch_type: b.type,
        batch_status: b.status,
        planned_date: plannedDate,
        actual_date: actualDate,
        acceptance_qty: 1,
        customer_signer: b.signer,
        customer_title: b.title,
        issue_count: b.issueCount,
        report_no: `${p.project_code}-AR-${String(i + 1).padStart(2, '0')}`,
        result_summary: b.summary,
        created_by: U.lisi.id,
        confirmed_by: b.status === 'PENDING' ? null : U.lisi.id,
        confirmed_at: b.status === 'PENDING' ? null : `${actualDate} 16:00:00`,
        remark: b.status === 'PENDING' ? '预验收已通过，终验收待客户排期' : '验收记录已与客户签字版报告核对',
        created_at: new Date(),
        updated_at: new Date(),
      })
      batchRows.push(batch)
    }

    const invoiceRows = []
    for (let i = 0; i < plan.invoices.length; i += 1) {
      const inv = plan.invoices[i]
      const parts = taxParts(inv.amount, 13)
      const issued = inv.status === 'ISSUED'
      const invoiceDate = issued ? addDays(shipDate, inv.issueOffset) : null
      const invoice = await ProjectInvoice.create({
        project_id: p.id,
        batch_id: inv.batchIndex == null ? null : batchRows[inv.batchIndex]?.id || null,
        invoice_code: `${p.project_code}-IV${String(i + 1).padStart(2, '0')}`,
        invoice_no: issued ? `FP-${p.project_code}-${String(i + 1).padStart(2, '0')}` : null,
        invoice_type: 'VAT_SPECIAL',
        invoice_status: inv.status,
        currency: p.currency_code || 'CNY',
        amount: parts.total,
        tax_rate: 13,
        net_amount: parts.net,
        tax_amount: parts.tax,
        invoice_date: invoiceDate,
        issued_by: issued ? U.qianba.id : null,
        issued_at: issued ? `${invoiceDate} 10:00:00` : null,
        created_by: U.qianba.id,
        remark: inv.remark,
        created_at: new Date(),
        updated_at: new Date(),
      })
      invoiceRows.push(invoice)
    }

    for (let i = 0; i < plan.receipts.length; i += 1) {
      const rc = plan.receipts[i]
      const receivedDate = addDays(shipDate, rc.dateOffset)
      await PaymentReceipt.create({
        project_id: p.id,
        invoice_id: rc.invoiceIndex == null ? null : invoiceRows[rc.invoiceIndex]?.id || null,
        receipt_code: `${p.project_code}-RC${String(i + 1).padStart(2, '0')}`,
        receipt_type: rc.type,
        receipt_status: 'CONFIRMED',
        amount: rc.amount,
        received_date: receivedDate,
        payment_method: rc.method,
        bank_ref: rc.bankRef,
        recorded_by: U.qianba.id,
        recorded_at: `${receivedDate} 10:30:00`,
        remark: rc.invoiceIndex != null && plan.invoices[rc.invoiceIndex]?.status === 'DRAFT'
          ? '对应发票尚未开出，先登记预收 / 进度款'
          : '银行回单已核对，计入项目回款',
        created_at: new Date(),
        updated_at: new Date(),
      })
    }
  }

  // ---------- BOM（ME/EE 编制，PM/DCC 发布）与采购申请 ----------
  const BOM_ITEMS = [
    { material_code: 'MAT-SV750W', material_name: '伺服电机', spec_model: 'SV-750W', quantity: 4, unit: '台', material_type: 'PURCHASED', supplier_name: '汇川代理商', unit_price: 1850, lead_time_days: 30, is_long_lead: 1 },
    { material_code: 'MAT-RV40', material_name: '减速机', spec_model: 'RV-40', quantity: 2, unit: '台', material_type: 'PURCHASED', supplier_name: '纽卡特', unit_price: 1260, lead_time_days: 25, is_long_lead: 1 },
    { material_code: 'MAT-HGR25', material_name: '直线导轨', spec_model: 'HGR25', quantity: 8, unit: '根', material_type: 'PURCHASED', supplier_name: '上银代理', unit_price: 320, lead_time_days: 20, is_long_lead: 0 },
    { material_code: 'MAT-4040', material_name: '工业铝型材', spec_model: '4040', quantity: 120, unit: '米', material_type: 'PURCHASED', supplier_name: '启域铝业', unit_price: 45, lead_time_days: 10, is_long_lead: 0 },
    { material_code: 'MAT-SC63', material_name: '气缸', spec_model: 'SC63×100', quantity: 6, unit: '个', material_type: 'PURCHASED', supplier_name: '亚德客', unit_price: 210, lead_time_days: 15, is_long_lead: 0 },
    { material_code: 'MAT-E3Z', material_name: '光电传感器', spec_model: 'E3Z-D61', quantity: 12, unit: '个', material_type: 'PURCHASED', supplier_name: '欧姆龙代理', unit_price: 95, lead_time_days: 12, is_long_lead: 0 },
    { material_code: 'PRC-FRAME', material_name: '机架加工', spec_model: '按图加工', quantity: 1, unit: '套', material_type: 'MACHINED', supplier_name: '精工机加工厂', unit_price: 8600, lead_time_days: 35, is_long_lead: 1 },
    { material_code: 'OUT-CABINET', material_name: '控制柜成套', spec_model: '按图成套', quantity: 1, unit: '套', material_type: 'OUTSOURCE', supplier_name: '华控电气', unit_price: 12000, lead_time_days: 40, is_long_lead: 1 },
  ]

  // 供应商档案：与 BOM 建议供应商一一对应，便于采购申请审批后自动匹配
  const SUPPLIERS = [
    { supplier_name: '汇川代理商', short_name: '汇川', category: 'ELECTRICAL', contact_name: '陈工', contact_phone: '0755-8888 1001', credit_level: 'A' },
    { supplier_name: '纽卡特', short_name: '纽卡特', category: 'MECHANICAL', contact_name: '刘工', contact_phone: '0512-6666 2002', credit_level: 'A' },
    { supplier_name: '上银代理', short_name: '上银', category: 'MECHANICAL', contact_name: '王工', contact_phone: '0512-6666 2003', credit_level: 'A' },
    { supplier_name: '启域铝业', short_name: '启域', category: 'MECHANICAL', contact_name: '李经理', contact_phone: '0757-8888 3004', credit_level: 'B' },
    { supplier_name: '亚德客', short_name: '亚德客', category: 'STANDARD', contact_name: '周工', contact_phone: '0574-8888 4005', credit_level: 'A' },
    { supplier_name: '欧姆龙代理', short_name: '欧姆龙', category: 'ELECTRONIC', contact_name: '吴工', contact_phone: '021-8888 5006', credit_level: 'A' },
    { supplier_name: '精工机加工厂', short_name: '精工', category: 'MACHINED', contact_name: '郑厂长', contact_phone: '0769-8888 6007', credit_level: 'B' },
    { supplier_name: '华控电气', short_name: '华控', category: 'ELECTRICAL', contact_name: '孙工', contact_phone: '0755-8888 7008', credit_level: 'A' },
  ]
  const supplierRows = await Supplier.bulkCreate(
    SUPPLIERS.map((s, i) => ({
      supplier_code: `SUP-${String(i + 1).padStart(3, '0')}`,
      supplier_name: s.supplier_name,
      short_name: s.short_name,
      category: s.category,
      contact_name: s.contact_name,
      contact_phone: s.contact_phone,
      email: `${s.short_name.toLowerCase()}@demo-supplier.com`,
      address: '广东省内（演示数据）',
      credit_level: s.credit_level,
      supplier_status: 'ACTIVE',
      created_at: new Date(),
      updated_at: new Date(),
    })),
  )
  const supplierByName = new Map(supplierRows.map((s) => [s.supplier_name, s]))

  const bomByProject = new Map()
  let pendingPrSeq = 0
  for (const p of projects) {
    const progress = PROJECT_PROGRESS[p.project_code] || []
    if ((progress[1] || 0) <= 0) continue

    const released = (progress[5] || 0) > 0
    const items = BOM_ITEMS.map((it, i) => ({
      ...it,
      amount: Number((it.quantity * it.unit_price).toFixed(2)),
      sort_order: i + 1,
    }))
    const total = Number(items.reduce((sum, it) => sum + it.amount, 0).toFixed(2))
    const bom = await ProjectBom.create({
      project_id: p.id,
      bom_code: `${p.project_code}-BOM-ME01`,
      bom_type: 'MECHANICAL',
      version: 1,
      bom_status: released ? 'RELEASED' : 'DRAFT',
      item_count: items.length,
      total_amount: total,
      prepared_by: U.lisi.id,
      released_by: released ? p.project_manager_id : null,
      released_at: released ? '2026-11-13 16:00:00' : null,
      remark: '机械 BOM：机架、导轨、伺服与气动元件；长交期项需提前锁定供应商。',
      created_by: U.lisi.id,
    })
    const bomItemRows = await ProjectBomItem.bulkCreate(items.map((it) => ({ ...it, bom_id: bom.id })))
    const bomItemByCode = new Map(bomItemRows.map((row) => [row.material_code, row]))
    bomByProject.set(p.id, { bom, items })

    // 采购申请：采购阶段启动后由采购按已发布 BOM 生成
    if ((progress[5] || 0) <= 0) continue
    const reqItems = items.slice(0, 6)
    const reqTotal = Number(reqItems.reduce((sum, it) => sum + it.amount, 0).toFixed(2))
    const needApprove = (progress[5] || 0) < 100 && pendingPrSeq < 3
    if (needApprove) pendingPrSeq += 1
    const req = await PurchaseRequisition.create({
      project_id: p.id,
      req_code: `${p.project_code}-PR01`,
      version: 1,
      req_status: needApprove ? 'SUBMITTED' : 'ORDERED',
      requested_by: U.wangwu.id,
      submitted_by: U.wangwu.id,
      submitted_at: needApprove ? '2026-11-17 09:30:00' : '2026-11-14 09:30:00',
      approved_by: needApprove ? null : p.project_manager_id,
      approved_at: needApprove ? null : '2026-11-15 14:00:00',
      ordered_at: needApprove ? null : '2026-11-15 14:10:00',
      required_date: addDays(p.start_date, 50),
      total_amount: reqTotal,
      currency_code: 'CNY',
      remark: '按 BOM V1 齐套采购，长交期物料先行下单。',
      created_by: U.wangwu.id,
    })
    const reqItemRows = await PurchaseRequisitionItem.bulkCreate(
      reqItems.map((it, i) => ({
        requisition_id: req.id,
        bom_item_id: bomItemByCode.get(it.material_code)?.id || null,
        material_code: it.material_code,
        material_name: it.material_name,
        spec_model: it.spec_model,
        quantity: it.quantity,
        unit: it.unit,
        unit_price: it.unit_price,
        amount: it.amount,
        supplier_name: it.supplier_name,
        required_date: addDays(p.start_date, 50),
        sort_order: i + 1,
      })),
    )

    // 已审批的采购申请：按建议供应商拆单生成采购订单，申请状态转 ORDERED
    if (!needApprove) {
      const groups = new Map()
      reqItems.forEach((it, idx) => {
        const key = it.supplier_name || '待指定供应商'
        if (!groups.has(key)) groups.set(key, [])
        groups.get(key).push({ it, idx })
      })
      const poReceived = (progress[5] || 0) >= 100
      let poSeq = 0
      for (const [supplierName, group] of groups.entries()) {
        poSeq += 1
        const supplier = supplierByName.get(supplierName)
        const poTotal = Number(group.reduce((sum, g) => sum + g.it.amount, 0).toFixed(2))
        const poStatus = poReceived ? (poSeq <= 2 ? 'RECEIVED' : [3, 4].includes(poSeq) ? 'PARTIAL' : poSeq === 6 ? 'DRAFT' : 'ISSUED') : 'ISSUED'
        const po = await PurchaseOrder.create({
          project_id: p.id,
          requisition_id: req.id,
          supplier_id: supplier ? supplier.id : null,
          supplier_name: supplierName,
          po_code: `${req.req_code}-PO${poSeq}`,
          po_status: poStatus,
          order_date: poStatus === 'DRAFT' ? null : '2026-11-15',
          expected_date: addDays(p.start_date, 50),
          total_amount: poTotal,
          currency_code: 'CNY',
          created_by: U.wangwu.id,
          issued_by: poStatus === 'DRAFT' ? null : U.wangwu.id,
          issued_at: poStatus === 'DRAFT' ? null : '2026-11-15 16:00:00',
          received_at: poStatus === 'RECEIVED' ? '2026-11-20 10:00:00' : null,
          remark: `由 ${req.req_code} 审批通过自动生成`,
        })
        const poItemRows = await PurchaseOrderItem.bulkCreate(
          group.map(({ it, idx }, i) => {
            const bomItem = bomItemByCode.get(it.material_code)
            const receivedQty =
              poStatus === 'RECEIVED' ? it.quantity : poStatus === 'PARTIAL' ? Number((it.quantity / 2).toFixed(3)) : 0
            return {
              order_id: po.id,
              requisition_item_id: reqItemRows[idx].id,
              bom_item_id: bomItem ? bomItem.id : null,
              material_code: it.material_code,
              material_name: it.material_name,
              spec_model: it.spec_model,
              quantity: it.quantity,
              unit: it.unit,
              unit_price: it.unit_price,
              amount: it.amount,
              received_qty: receivedQty,
              sort_order: i + 1,
            }
          }),
        )

        // 收货后生成 IQC：已收完的判定合格并入库；部分收货保持待检，用于演示品质判定
        if (['RECEIVED', 'PARTIAL'].includes(poStatus)) {
          const passed = poStatus === 'RECEIVED' || poSeq === 4
          // 保留一条历史不合格记录，避免质量报表出现 100% 合格率的“理想数据”
          const failed = p.project_code === 'PRJ-202611-007' && poSeq === 1
          const totalQty = poItemRows.reduce((sum, row) => sum + Number(row.received_qty || 0), 0)
          const iqc = await IncomingInspection.create({
            project_id: p.id,
            po_id: po.id,
            inspection_code: `${po.po_code}-IQC01`,
            inspection_status: failed ? 'FAILED' : passed ? 'PASSED' : 'PENDING',
            total_qty: totalQty,
            pass_qty: failed ? Math.max(0, totalQty - 1) : passed ? totalQty : 0,
            ng_qty: failed ? 1 : 0,
            inspector_id: passed || failed ? U.zhaoliu.id : null,
            received_at: '2026-11-20 10:00:00',
            inspected_at: passed || failed ? '2026-11-20 14:30:00' : null,
            remark: failed
              ? '抽检发现 1 件表面划伤，判定不合格，已通知供应商换货。'
              : passed
                ? '外观、规格与数量抽检合格，同意入库。'
                : '部分到货，待品质 IQC 判定。',
          })
          await IncomingInspectionItem.bulkCreate(
            poItemRows.map((row, i) => ({
              inspection_id: iqc.id,
              po_item_id: row.id,
              material_code: row.material_code,
              material_name: row.material_name,
              spec_model: row.spec_model,
              unit: row.unit,
              received_qty: row.received_qty,
              pass_qty: failed ? Math.max(0, Number(row.received_qty || 0) - 1) : passed ? row.received_qty : 0,
              ng_qty: failed ? 1 : 0,
              unit_price: row.unit_price,
              result: failed ? 'FAIL' : passed ? 'PASS' : 'PENDING',
              sort_order: i + 1,
            })),
          )
          if (passed) {
            const stockIn = await StockIn.create({
              project_id: p.id,
              po_id: po.id,
              inspection_id: iqc.id,
              stock_in_code: `${po.po_code}-IN01`,
              warehouse: 'MAIN',
              stock_in_status: 'CONFIRMED',
              total_qty: poItemRows.reduce((sum, row) => sum + Number(row.received_qty || 0), 0),
              total_amount: poTotal,
              confirmed_by: U.wangwu.id,
              confirmed_at: '2026-11-21 09:00:00',
              remark: 'IQC 合格，仓库确认入库。',
            })
            await StockInItem.bulkCreate(
              poItemRows.map((row, i) => ({
                stock_in_id: stockIn.id,
                po_item_id: row.id,
                material_code: row.material_code,
                material_name: row.material_name,
                spec_model: row.spec_model,
                unit: row.unit,
                quantity: row.received_qty,
                unit_price: row.unit_price,
                amount: Number((Number(row.received_qty) * Number(row.unit_price)).toFixed(2)),
                sort_order: i + 1,
              })),
            )
          }
        }
      }

      // 项目 1 演示领料：一张已确认出库（部分领用），一张草稿待仓库确认
      if (p.project_code === 'PRJ-202611-001') {
        const stockItems = items.filter((it) => ['MAT-SV750W', 'MAT-RV40', 'MAT-4040'].includes(it.material_code))
        const issueRowsFor = (ratio) =>
          stockItems.map((it, i) => ({
            bom_item_id: bomItemByCode.get(it.material_code)?.id || null,
            material_code: it.material_code,
            material_name: it.material_name,
            spec_model: it.spec_model,
            unit: it.unit,
            required_qty: it.quantity,
            issued_qty: Number((it.quantity * ratio).toFixed(3)),
            unit_price: it.unit_price,
            amount: Number((it.quantity * ratio * it.unit_price).toFixed(2)),
            sort_order: i + 1,
          }))
        const mi1 = await MaterialIssue.create({
          project_id: p.id,
          bom_id: bomByProject.get(p.id)?.bom.id || null,
          issue_code: `${p.project_code}-MI01`,
          issue_type: 'PRODUCTION',
          issue_status: 'CONFIRMED',
          requested_by: U.sunqi.id,
          confirmed_by: U.wangwu.id,
          confirmed_at: '2026-11-21 11:00:00',
          total_qty: Number(stockItems.reduce((sum, it) => sum + it.quantity * 0.25, 0).toFixed(3)),
          remark: '装配首件领料，按 BOM 需求 25% 发料。',
        })
        await MaterialIssueItem.bulkCreate(issueRowsFor(0.25).map((row) => ({ ...row, issue_id: mi1.id })))

        const mi2 = await MaterialIssue.create({
          project_id: p.id,
          bom_id: bomByProject.get(p.id)?.bom.id || null,
          issue_code: `${p.project_code}-MI02`,
          issue_type: 'PRODUCTION',
          issue_status: 'DRAFT',
          requested_by: U.sunqi.id,
          total_qty: Number(stockItems.reduce((sum, it) => sum + it.quantity * 0.25, 0).toFixed(3)),
          remark: '装配补充领料，待仓库确认出库。',
        })
        await MaterialIssueItem.bulkCreate(issueRowsFor(0.25).map((row) => ({ ...row, issue_id: mi2.id })))
      }
    }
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
    成本分析: await ProjectCostAnalysis.count(),
    成本明细: await ProjectCostItem.count(),
    生产通知单: await ProductionNotice.count(),
    BOM: await ProjectBom.count(),
    BOM明细: await ProjectBomItem.count(),
    采购申请: await PurchaseRequisition.count(),
    采购明细: await PurchaseRequisitionItem.count(),
    供应商: await Supplier.count(),
    采购订单: await PurchaseOrder.count(),
    订单明细: await PurchaseOrderItem.count(),
    来料检验: await IncomingInspection.count(),
    检验明细: await IncomingInspectionItem.count(),
    入库单: await StockIn.count(),
    入库明细: await StockInItem.count(),
    领料单: await MaterialIssue.count(),
    领料明细: await MaterialIssueItem.count(),
    生产执行单: await ProductionExecution.count(),
    OQC检验单: await OqcInspection.count(),
    出货单: await Shipment.count(),
    报关单: await CustomsDeclaration.count(),
    报关单证: await CustomsDocument.count(),
    客户签收单: await CustomerAcceptance.count(),
    到货记录: await ArrivalRecord.count(),
    验收批次: await AcceptanceBatch.count(),
    开票记录: await ProjectInvoice.count(),
    回款记录: await PaymentReceipt.count(),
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

