const { sequelize } = require('../config/db')

const sysModels = require('./sys')(sequelize)
const customerProjectModels = require('./customerProject')(sequelize)
const stageTaskModels = require('./stageTaskIssue')(sequelize)
const costNoticeModels = require('./costNotice')(sequelize)
const bomPurchaseModels = require('./bomPurchase')(sequelize)
const supplierOrderModels = require('./supplierOrder')(sequelize)
const warehouseModels = require('./warehouse')(sequelize)
const productionShipmentModels = require('./productionShipment')(sequelize)
const customsAcceptanceModels = require('./customsAcceptance')(sequelize)
const deliveryFinanceModels = require('./deliveryFinance')(sequelize)

const models = {
  ...sysModels,
  ...customerProjectModels,
  ...stageTaskModels,
  ...costNoticeModels,
  ...bomPurchaseModels,
  ...supplierOrderModels,
  ...warehouseModels,
  ...productionShipmentModels,
  ...customsAcceptanceModels,
  ...deliveryFinanceModels,
}

const { SysUser, SysRole, SysUserRole, SysRolePermission, SysPermission, SysDepartment, SysDepartmentUser } =
  models
const { Customer, CustomerUser, Project, ProjectMember, ProjectCustomerAccess } = models
const { ProjectStage, ProjectTask, ProjectTaskMember, ProjectIssue, ProjectStageHistory } = models
const { ProjectCostAnalysis, ProjectCostItem, ProductionNotice } = models
const { ProjectBom, ProjectBomItem, PurchaseRequisition, PurchaseRequisitionItem } = models
const { Supplier, PurchaseOrder, PurchaseOrderItem } = models
const { IncomingInspection, IncomingInspectionItem, StockIn, StockInItem, MaterialIssue, MaterialIssueItem } = models
const { ProductionExecution, OqcInspection, Shipment } = models
const { CustomsDeclaration, CustomsDocument, CustomerAcceptance } = models
const { ArrivalRecord, AcceptanceBatch, ProjectInvoice, PaymentReceipt } = models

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
Project.belongsTo(SysUser, { foreignKey: 'pa_id', as: 'pa' })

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

// ---------- 成本与生产通知单 ----------
Project.hasMany(ProjectCostAnalysis, { foreignKey: 'project_id', as: 'costAnalyses' })
ProjectCostAnalysis.belongsTo(Project, { foreignKey: 'project_id', as: 'project' })
ProjectCostAnalysis.belongsTo(SysUser, { foreignKey: 'prepared_by', as: 'preparer' })
ProjectCostAnalysis.belongsTo(SysUser, { foreignKey: 'approved_by', as: 'approver' })
ProjectCostAnalysis.hasMany(ProjectCostItem, { foreignKey: 'cost_analysis_id', as: 'items' })
ProjectCostItem.belongsTo(ProjectCostAnalysis, { foreignKey: 'cost_analysis_id', as: 'analysis' })

Project.hasMany(ProductionNotice, { foreignKey: 'project_id', as: 'notices' })
ProductionNotice.belongsTo(Project, { foreignKey: 'project_id', as: 'project' })
ProductionNotice.belongsTo(SysUser, { foreignKey: 'plan_owner_user_id', as: 'planOwner' })
ProductionNotice.belongsTo(SysUser, { foreignKey: 'issued_by', as: 'issuer' })

// ---------- 生产执行、OQC 与出货 ----------
Project.hasMany(ProductionExecution, { foreignKey: 'project_id', as: 'executions' })
ProductionExecution.belongsTo(Project, { foreignKey: 'project_id', as: 'project' })
ProductionExecution.belongsTo(ProductionNotice, { foreignKey: 'notice_id', as: 'notice' })
ProductionNotice.hasMany(ProductionExecution, { foreignKey: 'notice_id', as: 'executions' })
ProductionExecution.belongsTo(SysUser, { foreignKey: 'assembly_owner_id', as: 'assemblyOwner' })
ProductionExecution.belongsTo(SysUser, { foreignKey: 'debug_owner_id', as: 'debugOwner' })
ProductionExecution.hasMany(OqcInspection, { foreignKey: 'execution_id', as: 'oqcInspections' })

Project.hasMany(OqcInspection, { foreignKey: 'project_id', as: 'oqcInspections' })
OqcInspection.belongsTo(Project, { foreignKey: 'project_id', as: 'project' })
OqcInspection.belongsTo(ProductionNotice, { foreignKey: 'notice_id', as: 'notice' })
OqcInspection.belongsTo(ProductionExecution, { foreignKey: 'execution_id', as: 'execution' })
OqcInspection.belongsTo(SysUser, { foreignKey: 'inspector_id', as: 'inspector' })
OqcInspection.hasOne(Shipment, { foreignKey: 'oqc_id', as: 'shipment' })

Project.hasMany(Shipment, { foreignKey: 'project_id', as: 'shipments' })
Shipment.belongsTo(Project, { foreignKey: 'project_id', as: 'project' })
Shipment.belongsTo(ProductionNotice, { foreignKey: 'notice_id', as: 'notice' })
Shipment.belongsTo(OqcInspection, { foreignKey: 'oqc_id', as: 'oqc' })
Shipment.belongsTo(SysUser, { foreignKey: 'confirmed_by', as: 'confirmer' })

// ---------- 报关单证与客户签收 ----------
Project.hasMany(CustomsDeclaration, { foreignKey: 'project_id', as: 'customsDeclarations' })
CustomsDeclaration.belongsTo(Project, { foreignKey: 'project_id', as: 'project' })
CustomsDeclaration.belongsTo(ProductionNotice, { foreignKey: 'notice_id', as: 'notice' })
CustomsDeclaration.belongsTo(Shipment, { foreignKey: 'shipment_id', as: 'shipment' })
CustomsDeclaration.belongsTo(SysUser, { foreignKey: 'submitted_by', as: 'submitter' })
CustomsDeclaration.belongsTo(SysUser, { foreignKey: 'released_by', as: 'releaser' })
CustomsDeclaration.hasMany(CustomsDocument, { foreignKey: 'declaration_id', as: 'documents' })
CustomsDocument.belongsTo(CustomsDeclaration, { foreignKey: 'declaration_id', as: 'declaration' })
CustomsDocument.belongsTo(SysUser, { foreignKey: 'ready_by', as: 'readyUser' })
Shipment.hasOne(CustomsDeclaration, { foreignKey: 'shipment_id', as: 'declaration' })

Project.hasMany(CustomerAcceptance, { foreignKey: 'project_id', as: 'customerAcceptances' })
CustomerAcceptance.belongsTo(Project, { foreignKey: 'project_id', as: 'project' })
CustomerAcceptance.belongsTo(ProductionNotice, { foreignKey: 'notice_id', as: 'notice' })
CustomerAcceptance.belongsTo(Shipment, { foreignKey: 'shipment_id', as: 'shipment' })
CustomerAcceptance.belongsTo(SysUser, { foreignKey: 'signed_by', as: 'signer' })
Shipment.hasOne(CustomerAcceptance, { foreignKey: 'shipment_id', as: 'acceptance' })

// ---------- 到货现场调试 / 正式验收 / 开票回款 ----------
Project.hasMany(ArrivalRecord, { foreignKey: 'project_id', as: 'arrivalRecords' })
ArrivalRecord.belongsTo(Project, { foreignKey: 'project_id', as: 'project' })
ArrivalRecord.belongsTo(ProductionNotice, { foreignKey: 'notice_id', as: 'notice' })
ArrivalRecord.belongsTo(Shipment, { foreignKey: 'shipment_id', as: 'shipment' })
ArrivalRecord.belongsTo(SysUser, { foreignKey: 'site_owner_id', as: 'siteOwner' })
ArrivalRecord.belongsTo(SysUser, { foreignKey: 'completed_by', as: 'completer' })
Shipment.hasOne(ArrivalRecord, { foreignKey: 'shipment_id', as: 'arrivalRecord' })

Project.hasMany(AcceptanceBatch, { foreignKey: 'project_id', as: 'acceptanceBatches' })
AcceptanceBatch.belongsTo(Project, { foreignKey: 'project_id', as: 'project' })
AcceptanceBatch.belongsTo(ProductionNotice, { foreignKey: 'notice_id', as: 'notice' })
AcceptanceBatch.belongsTo(Shipment, { foreignKey: 'shipment_id', as: 'shipment' })
AcceptanceBatch.belongsTo(SysUser, { foreignKey: 'created_by', as: 'creator' })
AcceptanceBatch.belongsTo(SysUser, { foreignKey: 'confirmed_by', as: 'confirmer' })
Shipment.hasMany(AcceptanceBatch, { foreignKey: 'shipment_id', as: 'acceptanceBatches' })

Project.hasMany(ProjectInvoice, { foreignKey: 'project_id', as: 'invoices' })
ProjectInvoice.belongsTo(Project, { foreignKey: 'project_id', as: 'project' })
ProjectInvoice.belongsTo(AcceptanceBatch, { foreignKey: 'batch_id', as: 'batch' })
ProjectInvoice.belongsTo(SysUser, { foreignKey: 'created_by', as: 'creator' })
ProjectInvoice.belongsTo(SysUser, { foreignKey: 'issued_by', as: 'issuer' })
AcceptanceBatch.hasMany(ProjectInvoice, { foreignKey: 'batch_id', as: 'invoices' })

Project.hasMany(PaymentReceipt, { foreignKey: 'project_id', as: 'paymentReceipts' })
PaymentReceipt.belongsTo(Project, { foreignKey: 'project_id', as: 'project' })
PaymentReceipt.belongsTo(ProjectInvoice, { foreignKey: 'invoice_id', as: 'invoice' })
PaymentReceipt.belongsTo(SysUser, { foreignKey: 'recorded_by', as: 'recorder' })
ProjectInvoice.hasMany(PaymentReceipt, { foreignKey: 'invoice_id', as: 'receipts' })

// ---------- BOM 与采购申请 ----------
Project.hasMany(ProjectBom, { foreignKey: 'project_id', as: 'boms' })
ProjectBom.belongsTo(Project, { foreignKey: 'project_id', as: 'project' })
ProjectBom.belongsTo(SysUser, { foreignKey: 'prepared_by', as: 'preparer' })
ProjectBom.belongsTo(SysUser, { foreignKey: 'released_by', as: 'releaser' })
ProjectBom.hasMany(ProjectBomItem, { foreignKey: 'bom_id', as: 'items' })
ProjectBomItem.belongsTo(ProjectBom, { foreignKey: 'bom_id', as: 'bom' })

Project.hasMany(PurchaseRequisition, { foreignKey: 'project_id', as: 'requisitions' })
PurchaseRequisition.belongsTo(Project, { foreignKey: 'project_id', as: 'project' })
PurchaseRequisition.belongsTo(SysUser, { foreignKey: 'requested_by', as: 'requester' })
PurchaseRequisition.belongsTo(SysUser, { foreignKey: 'approved_by', as: 'approver' })
PurchaseRequisition.hasMany(PurchaseRequisitionItem, { foreignKey: 'requisition_id', as: 'items' })
PurchaseRequisitionItem.belongsTo(PurchaseRequisition, { foreignKey: 'requisition_id', as: 'requisition' })
PurchaseRequisitionItem.belongsTo(ProjectBomItem, { foreignKey: 'bom_item_id', as: 'bomItem' })

// ---------- 供应商与采购订单 ----------
Project.hasMany(PurchaseOrder, { foreignKey: 'project_id', as: 'purchaseOrders' })
PurchaseOrder.belongsTo(Project, { foreignKey: 'project_id', as: 'project' })
PurchaseOrder.belongsTo(PurchaseRequisition, { foreignKey: 'requisition_id', as: 'requisition' })
PurchaseOrder.belongsTo(Supplier, { foreignKey: 'supplier_id', as: 'supplier' })
PurchaseOrder.belongsTo(SysUser, { foreignKey: 'created_by', as: 'creator' })
PurchaseOrder.belongsTo(SysUser, { foreignKey: 'issued_by', as: 'issuer' })
PurchaseOrder.hasMany(PurchaseOrderItem, { foreignKey: 'order_id', as: 'items' })
PurchaseOrderItem.belongsTo(PurchaseOrder, { foreignKey: 'order_id', as: 'order' })
PurchaseOrderItem.belongsTo(PurchaseRequisitionItem, { foreignKey: 'requisition_item_id', as: 'requisitionItem' })
PurchaseOrderItem.belongsTo(ProjectBomItem, { foreignKey: 'bom_item_id', as: 'bomItem' })
PurchaseRequisition.hasMany(PurchaseOrder, { foreignKey: 'requisition_id', as: 'orders' })

// ---------- 来料检验与出入库 ----------
Project.hasMany(IncomingInspection, { foreignKey: 'project_id', as: 'inspections' })
IncomingInspection.belongsTo(Project, { foreignKey: 'project_id', as: 'project' })
IncomingInspection.belongsTo(PurchaseOrder, { foreignKey: 'po_id', as: 'purchaseOrder' })
PurchaseOrder.hasMany(IncomingInspection, { foreignKey: 'po_id', as: 'inspections' })
IncomingInspection.belongsTo(SysUser, { foreignKey: 'inspector_id', as: 'inspector' })
IncomingInspection.hasMany(IncomingInspectionItem, { foreignKey: 'inspection_id', as: 'items' })
IncomingInspectionItem.belongsTo(IncomingInspection, { foreignKey: 'inspection_id', as: 'inspection' })
IncomingInspectionItem.belongsTo(PurchaseOrderItem, { foreignKey: 'po_item_id', as: 'poItem' })

Project.hasMany(StockIn, { foreignKey: 'project_id', as: 'stockIns' })
StockIn.belongsTo(Project, { foreignKey: 'project_id', as: 'project' })
StockIn.belongsTo(PurchaseOrder, { foreignKey: 'po_id', as: 'purchaseOrder' })
PurchaseOrder.hasMany(StockIn, { foreignKey: 'po_id', as: 'stockIns' })
StockIn.belongsTo(IncomingInspection, { foreignKey: 'inspection_id', as: 'inspection' })
IncomingInspection.hasMany(StockIn, { foreignKey: 'inspection_id', as: 'stockIns' })
StockIn.belongsTo(SysUser, { foreignKey: 'confirmed_by', as: 'confirmer' })
StockIn.hasMany(StockInItem, { foreignKey: 'stock_in_id', as: 'items' })
StockInItem.belongsTo(StockIn, { foreignKey: 'stock_in_id', as: 'stockIn' })
StockInItem.belongsTo(PurchaseOrderItem, { foreignKey: 'po_item_id', as: 'poItem' })

Project.hasMany(MaterialIssue, { foreignKey: 'project_id', as: 'materialIssues' })
MaterialIssue.belongsTo(Project, { foreignKey: 'project_id', as: 'project' })
MaterialIssue.belongsTo(ProjectBom, { foreignKey: 'bom_id', as: 'bom' })
MaterialIssue.belongsTo(SysUser, { foreignKey: 'requested_by', as: 'requester' })
MaterialIssue.belongsTo(SysUser, { foreignKey: 'confirmed_by', as: 'confirmer' })
MaterialIssue.hasMany(MaterialIssueItem, { foreignKey: 'issue_id', as: 'items' })
MaterialIssueItem.belongsTo(MaterialIssue, { foreignKey: 'issue_id', as: 'issue' })
MaterialIssueItem.belongsTo(ProjectBomItem, { foreignKey: 'bom_item_id', as: 'bomItem' })

module.exports = { sequelize, models, ...models }
