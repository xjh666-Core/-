import { useEffect, useMemo, useState } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import {
  App as AntdApp,
  Avatar,
  Button,
  Card,
  Checkbox,
  Col,
  DatePicker,
  Descriptions,
  Divider,
  Empty,
  Form,
  Input,
  InputNumber,
  Modal,
  Popconfirm,
  Progress,
  Row,
  Select,
  Space,
  Spin,
  Switch,
  Table,
  Tabs,
  Tag,
  Tooltip,
  Typography,
  Upload,
} from 'antd'
import {
  ArrowLeftOutlined,
  CheckCircleFilled,
  ClockCircleOutlined,
  DeleteOutlined,
  DownloadOutlined,
  ExperimentOutlined,
  FileTextOutlined,
  GlobalOutlined,
  InboxOutlined,
  PlusOutlined,
  ReloadOutlined,
  SafetyCertificateOutlined,
  ShopOutlined,
  ShoppingCartOutlined,
  TeamOutlined,
  UploadOutlined,
  WarningFilled,
} from '@ant-design/icons'
import dayjs from 'dayjs'
import {
  approveCostAnalysis,
  approveRequisition,
  arrivalRecordAction,
  cancelAcceptanceBatch,
  cancelInvoice,
  cancelPaymentReceipt,
  cancelPurchaseOrder,
  cancelRequisition,
  confirmAcceptanceBatch,
  createAcceptanceBatch,
  createBom,
  createCostAnalysis,
  createInvoice,
  createMaterialIssue,
  createPaymentReceipt,
  createProductionNotice,
  createProjectIssue,
  createRequisition,
  createProjectMember,
  cancelMaterialIssue,
  confirmMaterialIssue,
  confirmShipment,
  confirmStockIn,
  exemptCustomsDeclaration,
  deleteProjectAttachment,
  downloadProjectAttachment,
  fetchFinanceSummary,
  fetchProjectAttachments,
  fetchProjectDetail,
  fetchProjectMemberOptions,
  issueInvoice,
  issuePurchaseOrder,
  productionExecutionAction,
  productionNoticeAction,
  receivePurchaseOrder,
  releaseCustomsDeclaration,
  rejectCostAnalysis,
  rejectRequisition,
  releaseBom,
  setCustomsDocumentStatus,
  signCustomerAcceptance,
  submitCostAnalysis,
  submitCustomsDeclaration,
  submitInspection,
  submitOqcInspection,
  submitRequisition,
  updateAcceptanceBatch,
  updateBom,
  updateCostAnalysis,
  updateCustomsDeclaration,
  updateInvoice,
  updateProductionNotice,
  updateProjectIssue,
  updateProjectMember,
  removeProjectMember,
  updateRequisition,
  uploadProjectAttachment,
  cancelShipment,
} from '@/api/project'
import { createSupplier, fetchSuppliers } from '@/api/supplier'
import { hasRole, hasPermission } from '@/utils/auth'

const { Text, Title } = Typography

/** 物料明细统一展示：物料编码 / 物料名称 / 规格型号 / 数量 */
const MATERIAL_NAME_COLUMN = {
  title: '物料名称',
  dataIndex: 'materialName',
  width: 160,
  ellipsis: true,
  render: (v) => v || '—',
}

const MATERIAL_SPEC_COLUMN = {
  title: '规格型号',
  dataIndex: 'specModel',
  width: 140,
  ellipsis: true,
  render: (v) => v || '—',
}

const STATUS_META = {
  '方案中': { text: '方案中', color: 'processing', dot: '#1890ff' },
  '方案': { text: '方案中', color: 'processing', dot: '#1890ff' },
  '待工程出图纸下 BOM': { text: '待出图', color: 'warning', dot: '#faad14' },
  '待工程出图纸下BOM': { text: '待出图', color: 'warning', dot: '#faad14' },
  '待料中': { text: '待料中', color: 'warning', dot: '#faad14' },
  '装配中': { text: '装配中', color: 'processing', dot: '#1890ff' },
  '调试中': { text: '调试中', color: 'processing', dot: '#1890ff' },
  '待出货': { text: '待出货', color: 'orange', dot: '#fa8c16' },
  '待客户通知出货': { text: '待出货', color: 'orange', dot: '#fa8c16' },
  '待PO出货': { text: '待出货', color: 'orange', dot: '#fa8c16' },
  '已出货待入区': { text: '待入区', color: 'cyan', dot: '#13c2c2' },
  '已出货，待入区': { text: '待入区', color: 'cyan', dot: '#13c2c2' },
  '已出货': { text: '已出货', color: 'success', dot: '#52c41a' },
  '已完成': { text: '已出货', color: 'success', dot: '#52c41a' },
  '结束': { text: '已出货', color: 'success', dot: '#52c41a' },
  // 英文 Key 兼容
  CONCEPT: { text: '方案中', color: 'processing', dot: '#1890ff' },
  PENDING_DRAWING: { text: '待出图', color: 'warning', dot: '#faad14' },
  PENDING_MATERIAL: { text: '待料中', color: 'warning', dot: '#faad14' },
  ASSEMBLING: { text: '装配中', color: 'processing', dot: '#1890ff' },
  DEBUGGING: { text: '调试中', color: 'processing', dot: '#1890ff' },
  PENDING_SHIPMENT: { text: '待出货', color: 'orange', dot: '#fa8c16' },
  SHIPPED_PENDING_ENTRY: { text: '待入区', color: 'cyan', dot: '#13c2c2' },
  SHIPPED: { text: '已出货', color: 'success', dot: '#52c41a' },
  COMPLETED: { text: '已出货', color: 'success', dot: '#52c41a' },
  DELAYED: { text: '延期', color: 'orange', dot: '#f79009' },
  CLOSED: { text: '已关闭', color: 'default', dot: '#98a2b3' },
}

const STAGE_STATUS = {
  NOT_STARTED: { text: '未开始', color: 'default' },
  IN_PROGRESS: { text: '进行中', color: 'processing' },
  COMPLETED: { text: '已完成', color: 'success' },
  DELAYED: { text: '已延期', color: 'warning' },
}

const TASK_STATUS = {
  NOT_STARTED: { text: '未开始', color: 'default' },
  IN_PROGRESS: { text: '进行中', color: 'processing' },
  COMPLETED: { text: '已完成', color: 'success' },
  OVERDUE: { text: '已逾期', color: 'error' },
  BLOCKED: { text: '受阻', color: 'warning' },
}

const ISSUE_STATUS = {
  OPEN: { text: '待处理', color: 'default' },
  ASSIGNED: { text: '已指派', color: 'processing' },
  PROCESSING: { text: '处理中', color: 'processing' },
  PENDING_VERIFY: { text: '待验证', color: 'warning' },
  CLOSED: { text: '已关闭', color: 'success' },
}

const ISSUE_TYPE = {
  RISK: '风险',
  MATERIAL: '物料',
  DELIVERY: '交付',
  SCHEDULE: '进度',
  QUALITY: '质量',
  OTHER: '其他',
}

const SEVERITY = {
  HIGH: { text: '高', color: 'error' },
  MEDIUM: { text: '中', color: 'warning' },
  LOW: { text: '低', color: 'default' },
}

const COST_STATUS = {
  DRAFT: { text: '草稿', color: 'default' },
  SUBMITTED: { text: '已提交', color: 'processing' },
  APPROVED: { text: '已审批', color: 'success' },
  REJECTED: { text: '已驳回', color: 'error' },
  ARCHIVED: { text: '已归档', color: 'default' },
}

const NOTICE_STATUS = {
  DRAFT: { text: '草稿', color: 'default' },
  RELEASED: { text: '已下发', color: 'blue' },
  IN_PROGRESS: { text: '执行中', color: 'processing' },
  COMPLETED: { text: '已完成', color: 'success' },
  CANCELLED: { text: '已取消', color: 'default' },
}

const BOM_TYPE = {
  MECHANICAL: '机械 BOM',
  ELECTRICAL: '电气 BOM',
  ELECTRONIC: '电子 BOM',
}

const BOM_STATUS = {
  DRAFT: { text: '草稿', color: 'default' },
  RELEASED: { text: '已发布', color: 'success' },
  OBSOLETE: { text: '已作废', color: 'default' },
}

const REQ_STATUS = {
  DRAFT: { text: '草稿', color: 'default' },
  SUBMITTED: { text: '待审批', color: 'processing' },
  APPROVED: { text: '已批准', color: 'success' },
  REJECTED: { text: '已驳回', color: 'error' },
  CANCELLED: { text: '已取消', color: 'default' },
  ORDERED: { text: '已下单', color: 'blue' },
}

const MATERIAL_TYPE = {
  STANDARD: '标准件',
  PURCHASED: '外购件',
  MACHINED: '机加件',
  OUTSOURCED: '外协件',
  CONSUMABLE: '耗材',
}

const PO_STATUS = {
  DRAFT: { text: '待物控下单', color: 'default' },
  ISSUED: { text: '已下单', color: 'processing' },
  PARTIAL: { text: '部分收货', color: 'warning' },
  RECEIVED: { text: '已收货', color: 'success' },
  CANCELLED: { text: '已取消', color: 'default' },
}

const IQC_STATUS = {
  PENDING: { text: '待检验', color: 'warning' },
  PASSED: { text: '检验合格', color: 'success' },
  FAILED: { text: '检验不合格', color: 'error' },
  CONCESSION: { text: '让步接收', color: 'purple' },
}

const STOCK_IN_STATUS = {
  DRAFT: { text: '待确认入库', color: 'warning' },
  CONFIRMED: { text: '已入库', color: 'success' },
  CANCELLED: { text: '已取消', color: 'default' },
}

const MATERIAL_ISSUE_STATUS = {
  DRAFT: { text: '待确认出库', color: 'warning' },
  CONFIRMED: { text: '已出库', color: 'success' },
  CANCELLED: { text: '已取消', color: 'default' },
}

const PRODUCTION_STATUS = {
  WAITING: { text: '待装配', color: 'default' },
  ASSEMBLING: { text: '装配中', color: 'processing' },
  DEBUGGING: { text: '调试中', color: 'warning' },
  OQC: { text: '待 OQC', color: 'purple' },
  READY: { text: '待出货', color: 'success' },
  SHIPPED: { text: '已出货', color: 'blue' },
  CANCELLED: { text: '已取消', color: 'default' },
}

const OQC_STATUS = {
  PENDING: { text: '待检验', color: 'warning' },
  PASSED: { text: '检验合格', color: 'success' },
  FAILED: { text: '检验不合格', color: 'error' },
  CONCESSION: { text: '让步接收', color: 'purple' },
}

const SHIPMENT_STATUS = {
  DRAFT: { text: '待出货', color: 'warning' },
  SHIPPED: { text: '已出货', color: 'success' },
  CANCELLED: { text: '已取消', color: 'default' },
}

const CUSTOMS_STATUS = {
  DRAFT: { text: '待报关', color: 'warning' },
  SUBMITTED: { text: '已递交', color: 'processing' },
  RELEASED: { text: '已放行', color: 'success' },
  EXEMPT: { text: '无需报关', color: 'cyan' },
  CANCELLED: { text: '已取消', color: 'default' },
}

const CUSTOMS_TYPE = {
  NORMAL: '一般贸易',
  EXPRESS: '快件报关',
  EXEMPT: '无需报关',
}

const CUSTOMS_DOC_STATUS = {
  PENDING: { text: '待补', color: 'warning' },
  READY: { text: '已就绪', color: 'success' },
  WAIVED: { text: '免交', color: 'default' },
}

const ACCEPTANCE_STATUS = {
  PENDING: { text: '待签收', color: 'warning' },
  ACCEPTED: { text: '客户已签收', color: 'success' },
  REJECTED: { text: '客户拒收', color: 'error' },
  CONDITIONAL: { text: '有条件接收', color: 'purple' },
}

const ARRIVAL_STATUS = {
  PENDING: { text: '待到货', color: 'default' },
  ARRIVED: { text: '已到货', color: 'processing' },
  DEBUGGING: { text: '现场调试中', color: 'warning' },
  COMPLETED: { text: '调试完成', color: 'success' },
  EXCEPTION: { text: '现场异常', color: 'error' },
}

const CHECK_RESULT = {
  PENDING: { text: '待检查', color: 'default' },
  PASS: { text: '开箱合格', color: 'success' },
  FAIL: { text: '开箱异常', color: 'error' },
}

const DEBUG_RESULT = {
  PENDING: { text: '待调试', color: 'default' },
  PASS: { text: '调试通过', color: 'success' },
  FAIL: { text: '调试不通过', color: 'error' },
}

const ACCEPTANCE_BATCH_STATUS = {
  PENDING: { text: '待验收', color: 'warning' },
  PASSED: { text: '验收通过', color: 'success' },
  FAILED: { text: '验收不通过', color: 'error' },
  CANCELLED: { text: '已取消', color: 'default' },
}

const ACCEPTANCE_BATCH_TYPE = {
  PRE: '预验收',
  FINAL: '终验收',
  REWORK: '整改验收',
}

const INVOICE_STATUS = {
  DRAFT: { text: '待开票', color: 'warning' },
  ISSUED: { text: '已开票', color: 'success' },
  CANCELLED: { text: '已取消', color: 'default' },
}

const INVOICE_TYPE = {
  VAT_SPECIAL: '增值税专用发票',
  VAT_NORMAL: '增值税普通发票',
  EXPORT: '出口发票',
}

const PAYMENT_STATUS = {
  CONFIRMED: { text: '已确认', color: 'success' },
  CANCELLED: { text: '已取消', color: 'default' },
}

const PAYMENT_TYPE = {
  PREPAY: '预收款',
  PROGRESS: '进度款',
  FINAL: '尾款',
  OTHER: '其他',
}

const PAYMENT_METHOD = {
  BANK: '银行转账',
  ACCEPTANCE: '银行承兑',
  OTHER: '其他',
}

const shortRange = (start, end) => {
  if (!start && !end) return '—'
  const fmt = (v) => dayjs(v).format('MM-DD')
  if (start && end) return `${fmt(start)} ~ ${fmt(end)}`
  return start ? `${fmt(start)} 起` : `至 ${fmt(end)}`
}

const SUPPLIER_CATEGORY = {
  MECHANICAL: '机械件',
  ELECTRICAL: '电气件',
  ELECTRONIC: '电子件',
  STANDARD: '标准件',
  MACHINED: '机加件',
  OTHER: '其他',
}

const ITEM_CATEGORY = {
  MATERIAL: '物料',
  PROCESS: '加工',
  LABOR: '人工',
  TRAVEL: '差旅',
  OUTSOURCE: '外包',
  OTHER: '其他',
}

const PRICE_SOURCE = {
  LATEST_PURCHASE: '采购最近成交价',
  QUOTE: '供应商报价',
  ESTIMATE: '工程师估算',
}

/** 七个质量闸门与阶段编码的对应关系（见 docs/01 正式业务流程章节） */
const STAGE_GATE = {
  NEED: 'G1 可行性',
  CONCEPT: 'G2 DFM 评审',
  INITIATION: 'G3 设计评审',
  KICKOFF: 'G4 文件受控',
  PURCHASE: 'G5 来料 IQC',
  BUILD: 'G6 调试',
  SHIP: 'G7 出货检查',
}

const money = (v) => (v ? `${Number(v).toLocaleString('zh-CN', { minimumFractionDigits: 2 })} 元` : '—')
const moneyText = (v) => `${Number(v || 0).toLocaleString('zh-CN', { minimumFractionDigits: 2 })} 元`

function StatCard({ icon, label, value, extra, tone = '#2f6bff' }) {
  return (
    <Card className="pd-stat" styles={{ body: { padding: '16px 18px' } }}>
      <div className="pd-stat-inner">
        <div className="pd-stat-icon" style={{ color: tone, background: `${tone}14` }}>
          {icon}
        </div>
        <div className="pd-stat-body">
          <div className="pd-stat-label">{label}</div>
          <div className="pd-stat-value">{value}</div>
          {extra ? <div className="pd-stat-extra">{extra}</div> : null}
        </div>
      </div>
    </Card>
  )
}

/** BOM / 采购申请共用的明细行编辑器 */
function MaterialItems({ items }) {
  return (
    <Form.List name="items">
      {(fields, { add, remove }) => (
        <>
          <div className="pd-item-scroll">
            <div className="pd-mat-grid">
              <div className="pd-mat-row pd-item-head">
                <span>物料编码 *</span>
                <span>物料名称 *</span>
                <span>规格型号</span>
                <span>数量 *</span>
                <span>单位</span>
                <span>单价</span>
                <span>供应商</span>
                <span>长交期</span>
                <span className="pd-item-amount-head">金额</span>
                <span />
              </div>
              {fields.map(({ key, name, ...restField }, idx) => (
                <div className="pd-mat-row" key={key}>
                  <Form.Item
                    {...restField}
                    name={[name, 'materialCode']}
                    rules={[{ required: true, message: '请填写物料编码' }]}
                  >
                    <Input placeholder="如 MAT-001" maxLength={80} />
                  </Form.Item>
                  <Form.Item
                    {...restField}
                    name={[name, 'materialName']}
                    rules={[{ required: true, message: '请填写物料名称' }]}
                  >
                    <Input placeholder="如伺服电机" />
                  </Form.Item>
                  <Form.Item {...restField} name={[name, 'specModel']}>
                    <Input placeholder="型号 / 规格" />
                  </Form.Item>
                  <Form.Item
                    {...restField}
                    name={[name, 'quantity']}
                    rules={[{ required: true, message: '数量' }]}
                  >
                    <InputNumber min={0} precision={2} style={{ width: '100%' }} />
                  </Form.Item>
                  <Form.Item {...restField} name={[name, 'unit']}>
                    <Input placeholder="件" />
                  </Form.Item>
                  <Form.Item {...restField} name={[name, 'unitPrice']}>
                    <InputNumber min={0} precision={2} style={{ width: '100%' }} />
                  </Form.Item>
                  <Form.Item {...restField} name={[name, 'supplierName']}>
                    <Input placeholder="建议供应商" />
                  </Form.Item>
                  <Form.Item {...restField} name={[name, 'isLongLead']} valuePropName="checked" noStyle>
                    <Checkbox />
                  </Form.Item>
                  <div className="pd-item-amount">
                    {moneyText(Number(items[idx]?.quantity || 0) * Number(items[idx]?.unitPrice || 0))}
                  </div>
                  <Button
                    type="text"
                    danger
                    icon={<DeleteOutlined />}
                    onClick={() => remove(name)}
                    disabled={fields.length <= 1}
                  />
                </div>
              ))}
            </div>
          </div>
          <Button
            type="dashed"
            icon={<PlusOutlined />}
            className="pd-add-item"
            onClick={() =>
              add({
                materialCode: '',
                materialName: '',
                specModel: '',
                quantity: 1,
                unit: '件',
                unitPrice: 0,
                supplierName: '',
                isLongLead: false,
              })
            }
          >
            添加物料行
          </Button>
        </>
      )}
    </Form.List>
  )
}

export default function ProjectDetail() {
  const { id } = useParams()
  const navigate = useNavigate()
  const { message } = AntdApp.useApp()

  const [detail, setDetail] = useState(null)
  const [financeSummary, setFinanceSummary] = useState(null)
  const [attachments, setAttachments] = useState([])
  const [attachmentLoading, setAttachmentLoading] = useState(false)
  const [attachmentUploading, setAttachmentUploading] = useState(false)
  const [loading, setLoading] = useState(true)
  const [tabKey, setTabKey] = useState(new URLSearchParams(window.location.search).get('tab') || 'overview')

  const load = async () => {
    setLoading(true)
    try {
      const data = await fetchProjectDetail(id)
      setDetail(data)
      try {
        setFinanceSummary(await fetchFinanceSummary(id))
      } catch {
        setFinanceSummary(null)
      }
    } catch (e) {
      message.error('项目加载失败，请返回列表重试')
    } finally {
      setLoading(false)
    }
  }

  const loadAttachments = async () => {
    setAttachmentLoading(true)
    try {
      const data = await fetchProjectAttachments(id)
      setAttachments(data?.items || [])
    } catch (e) {
      setAttachments([])
    } finally {
      setAttachmentLoading(false)
    }
  }

  const uploadAttachment = async (file) => {
    setAttachmentUploading(true)
    try {
      await uploadProjectAttachment(id, file)
      message.success('附件上传成功')
      await loadAttachments()
    } catch (e) {
      /* 接口层已提示 */
    } finally {
      setAttachmentUploading(false)
    }
    return false
  }

  const removeAttachment = async (record) => {
    try {
      await deleteProjectAttachment(id, record.id)
      message.success('附件已删除')
      await loadAttachments()
    } catch (e) {
      /* 接口层已提示 */
    }
  }

  const saveAttachment = async (record) => {
    try {
      const blob = await downloadProjectAttachment(id, record.id)
      const url = URL.createObjectURL(blob)
      const link = document.createElement('a')
      link.href = url
      link.download = record.name
      link.click()
      setTimeout(() => URL.revokeObjectURL(url), 1000)
    } catch (e) {
      /* 接口层已提示 */
    }
  }

  useEffect(() => {
    load()
    loadAttachments()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id])

  // ---------- 单据录入 / 审批：弹窗与动作 ----------
  const [costForm] = Form.useForm()
  const [noticeForm] = Form.useForm()
  const [rejectForm] = Form.useForm()
  const [saving, setSaving] = useState(false)
  const [costModal, setCostModal] = useState({ open: false, record: null })
  const [noticeModal, setNoticeModal] = useState({ open: false, record: null })
  const [rejectTarget, setRejectTarget] = useState(null)
  const [memberModal, setMemberModal] = useState({ open: false, record: null })
  const [memberOptions, setMemberOptions] = useState({ users: [], roles: [], usedUserIds: [] })
  const [memberLoading, setMemberLoading] = useState(false)
  const [memberSaving, setMemberSaving] = useState(false)
  const [memberForm] = Form.useForm()
  const [projectIssueModal, setProjectIssueModal] = useState({ open: false, mode: 'create', record: null })
  const [projectIssueSaving, setProjectIssueSaving] = useState(false)
  const [projectIssueForm] = Form.useForm()
  const costItems = Form.useWatch('items', costForm) || []
  const costTotal = costItems.reduce(
    (sum, it) => sum + Number(it?.quantity || 0) * Number(it?.unitPrice || 0),
    0,
  )

  const canEditCost = hasRole('ADMIN', 'SALES', 'PROJECT_MANAGER')
  const canApproveCost = hasRole('ADMIN', 'PROJECT_MANAGER')
  const canEditNotice = hasRole('ADMIN', 'PROJECT_MANAGER', 'PLANNER')
  const canExecNotice = hasRole('ADMIN', 'PROJECT_MANAGER', 'PLANNER', 'ASSEMBLER')
  const canManageMembers = hasRole('ADMIN', 'PROJECT_MANAGER')
  const canManageIssues = hasRole(
    'ADMIN',
    'PROJECT_MANAGER',
    'PROJECT_ENGINEER',
    'QUALITY',
    'PROCESS_ENGINEER',
    'MECHANICAL_ENGINEER',
    'ELECTRICAL_ENGINEER',
    'ELECTRONIC_ENGINEER',
    'SOFTWARE_ENGINEER',
    'TEST_ENGINEER',
    'ASSEMBLER',
    'DEBUGGER',
    'DCC',
    'PLANNER',
    'PURCHASER',
    'MATERIAL_CONTROL',
    'WAREHOUSE',
    'FINANCE',
    'CUSTOMS',
    'SALES',
  )

  const openMemberModal = async (record = null) => {
    setMemberModal({ open: true, record })
    memberForm.resetFields()
    memberForm.setFieldsValue({
      userId: record?.userId || undefined,
      roleId: record?.roleId || undefined,
      memberDuty: record?.memberDuty || '',
      isLead: Boolean(record?.isLead),
      joinedAt: record?.joinedAt ? dayjs(record.joinedAt) : dayjs(),
    })
    setMemberLoading(true)
    try {
      setMemberOptions(await fetchProjectMemberOptions(id))
    } catch {
      setMemberOptions({ users: [], roles: [], usedUserIds: [] })
    } finally {
      setMemberLoading(false)
    }
  }

  const saveMember = async () => {
    const values = await memberForm.validateFields()
    setMemberSaving(true)
    try {
      const payload = {
        userId: values.userId,
        roleId: values.roleId,
        memberDuty: values.memberDuty || '',
        isLead: Boolean(values.isLead),
        joinedAt: values.joinedAt ? values.joinedAt.format('YYYY-MM-DD') : null,
      }
      if (memberModal.record) {
        await updateProjectMember(id, memberModal.record.id, payload)
        message.success('成员信息已更新')
      } else {
        await createProjectMember(id, payload)
        message.success('成员已加入项目')
      }
      setMemberModal({ open: false, record: null })
      await load()
      setTabKey('members')
    } catch (e) {
      // 接口错误由请求层提示
    } finally {
      setMemberSaving(false)
    }
  }

  const openIssueModal = (mode, record = null) => {
    projectIssueForm.resetFields()
    const base = {
      issueTitle: record?.issueTitle || '',
      issueType: record?.issueType || 'OTHER',
      severity: record?.severity || 'MEDIUM',
      ownerUserId: record?.owner?.id || record?.ownerUserId || undefined,
      expectedResolveAt: record?.expectedResolveAt ? dayjs(record.expectedResolveAt) : dayjs().add(7, 'day'),
      issueDescription: record?.issueDescription || '',
      resolution: record?.resolution || '',
      customerVisible: Boolean(record?.customerVisible),
    }
    projectIssueForm.setFieldsValue(base)
    setProjectIssueModal({ open: true, mode, record })
  }

  const saveIssue = async () => {
    const values = await projectIssueForm.validateFields()
    setProjectIssueSaving(true)
    try {
      const common = {
        issueTitle: values.issueTitle,
        issueType: values.issueType,
        severity: values.severity,
        ownerUserId: values.ownerUserId || null,
        expectedResolveAt: values.expectedResolveAt ? values.expectedResolveAt.format('YYYY-MM-DD') : null,
        issueDescription: values.issueDescription || '',
        customerVisible: Boolean(values.customerVisible),
      }
      if (projectIssueModal.mode === 'create') {
        await createProjectIssue(id, common)
        message.success('问题已登记')
      } else if (projectIssueModal.mode === 'edit') {
        await updateProjectIssue(id, projectIssueModal.record.id, common)
        message.success('问题信息已保存')
      } else if (projectIssueModal.mode === 'assign') {
        await updateProjectIssue(id, projectIssueModal.record.id, {
          ownerUserId: values.ownerUserId || null,
          expectedResolveAt: values.expectedResolveAt ? values.expectedResolveAt.format('YYYY-MM-DD') : null,
          issueStatus: 'ASSIGNED',
        })
        message.success('问题已指派')
      } else {
        await updateProjectIssue(id, projectIssueModal.record.id, {
          resolution: values.resolution,
          issueStatus: projectIssueModal.mode === 'close' ? 'CLOSED' : 'PENDING_VERIFY',
        })
        message.success(projectIssueModal.mode === 'close' ? '问题已验证关闭' : '已提交验证')
      }
      setProjectIssueModal({ open: false, mode: 'create', record: null })
      await load()
      setTabKey('issues')
    } catch (e) {
      // 接口错误由请求层提示
    } finally {
      setProjectIssueSaving(false)
    }
  }

  const startIssueProcessing = async (record) => {
    try {
      await updateProjectIssue(id, record.id, { issueStatus: 'PROCESSING' })
      message.success('问题已进入处理中')
      await load()
      setTabKey('issues')
    } catch (e) {
      // 接口错误由请求层提示
    }
  }

  const removeMember = async (member) => {
    try {
      await removeProjectMember(id, member.id)
      message.success('成员已移出项目')
      await load()
      setTabKey('members')
    } catch (e) {
      // 接口错误由请求层提示
    }
  }

  const refreshDocs = async () => {
    await load()
    setTabKey('docs')
  }

  const openCostCreate = () => {
    costForm.resetFields()
    costForm.setFieldsValue({
      items: [{ itemCategory: 'MATERIAL', priceSource: 'LATEST_PURCHASE', quantity: 1, unitPrice: 0 }],
      remark: '',
    })
    setCostModal({ open: true, record: null })
  }

  const openCostEdit = (ca) => {
    costForm.resetFields()
    costForm.setFieldsValue({
      remark: ca.remark || '',
      items: (ca.items || []).map((it) => ({
        itemCategory: it.itemCategory,
        itemName: it.itemName,
        specModel: it.specModel,
        quantity: Number(it.quantity),
        unit: it.unit,
        unitPrice: Number(it.unitPrice),
        priceSource: it.priceSource,
        remark: it.remark,
      })),
    })
    setCostModal({ open: true, record: ca })
  }

  const saveCost = async () => {
    const values = await costForm.validateFields()
    const payload = { items: values.items, remark: values.remark || '' }
    setSaving(true)
    try {
      if (costModal.record) {
        await updateCostAnalysis(id, costModal.record.id, payload)
        message.success('CA 成本分析已保存')
      } else {
        await createCostAnalysis(id, payload)
        message.success('CA 成本分析已创建，可在提交后进入审批')
      }
      setCostModal({ open: false, record: null })
      await refreshDocs()
    } finally {
      setSaving(false)
    }
  }

  const runCostAction = async (ca, action) => {
    try {
      if (action === 'submit') {
        await submitCostAnalysis(id, ca.id)
        message.success('已提交审批，等待项目经理审批')
      } else {
        await approveCostAnalysis(id, ca.id)
        message.success('审批通过，CA 成本分析已生效')
      }
      await refreshDocs()
    } catch (e) {
      /* 接口层已提示 */
    }
  }

  const submitReject = async () => {
    const values = await rejectForm.validateFields()
    setSaving(true)
    try {
      if (rejectTarget.kind === 'PURCHASE') {
        await rejectRequisition(id, rejectTarget.id, values.reason)
      } else {
        await rejectCostAnalysis(id, rejectTarget.id, values.reason)
      }
      message.success('已驳回，编制人可修改后重新提交')
      setRejectTarget(null)
      rejectForm.resetFields()
      if (rejectTarget.kind === 'PURCHASE') {
        await refreshMaterial()
      } else {
        await refreshDocs()
      }
    } finally {
      setSaving(false)
    }
  }

  const openNoticeCreate = () => {
    const buildStage = stages.find((s) => s.stageCode === 'BUILD')
    const kickoffStage = stages.find((s) => s.stageCode === 'KICKOFF')
    const planner = members.find((m) => m.role?.roleCode === 'PLANNER')
    noticeForm.resetFields()
    noticeForm.setFieldsValue({
      planOwnerUserId: planner?.user?.id || detail?.manager?.id,
      plannedKickoffDate: kickoffStage?.plannedStartDate ? dayjs(kickoffStage.plannedStartDate) : null,
      plannedAssemblyStart: buildStage?.plannedStartDate ? dayjs(buildStage.plannedStartDate) : null,
      plannedAssemblyEnd: buildStage?.plannedEndDate ? dayjs(buildStage.plannedEndDate) : null,
      plannedDebugStart: buildStage?.plannedStartDate ? dayjs(buildStage.plannedStartDate) : null,
      plannedDebugEnd: buildStage?.plannedEndDate ? dayjs(buildStage.plannedEndDate) : null,
      plannedDeliveryDate: detail?.plannedDeliveryDate ? dayjs(detail.plannedDeliveryDate) : null,
      packagingRequired: true,
      noticeContent: `按 ${detail?.projectCode || ''} 项目图纸与 BOM 组织生产，装配完成后进入整机调试，具体节点见下表。`,
      remark: '',
    })
    setNoticeModal({ open: true, record: null })
  }

  const openNoticeEdit = (n) => {
    noticeForm.resetFields()
    const toDay = (v) => (v ? dayjs(v) : null)
    noticeForm.setFieldsValue({
      planOwnerUserId: n.planOwner?.id,
      plannedKickoffDate: toDay(n.plannedKickoffDate),
      plannedAssemblyStart: toDay(n.plannedAssemblyStart),
      plannedAssemblyEnd: toDay(n.plannedAssemblyEnd),
      plannedDebugStart: toDay(n.plannedDebugStart),
      plannedDebugEnd: toDay(n.plannedDebugEnd),
      plannedDeliveryDate: toDay(n.plannedDeliveryDate),
      packagingRequired: Boolean(n.packagingRequired),
      noticeContent: n.noticeContent || '',
      remark: n.remark || '',
    })
    setNoticeModal({ open: true, record: n })
  }

  const saveNotice = async () => {
    const values = await noticeForm.validateFields()
    const payload = {
      ...values,
      plannedKickoffDate: values.plannedKickoffDate?.format('YYYY-MM-DD'),
      plannedAssemblyStart: values.plannedAssemblyStart?.format('YYYY-MM-DD'),
      plannedAssemblyEnd: values.plannedAssemblyEnd?.format('YYYY-MM-DD'),
      plannedDebugStart: values.plannedDebugStart?.format('YYYY-MM-DD'),
      plannedDebugEnd: values.plannedDebugEnd?.format('YYYY-MM-DD'),
      plannedDeliveryDate: values.plannedDeliveryDate?.format('YYYY-MM-DD'),
    }
    setSaving(true)
    try {
      if (noticeModal.record) {
        await updateProductionNotice(id, noticeModal.record.id, payload)
        message.success('生产通知单已保存')
      } else {
        await createProductionNotice(id, payload)
        message.success('生产通知单已创建，下发后进入执行')
      }
      setNoticeModal({ open: false, record: null })
      await refreshDocs()
    } finally {
      setSaving(false)
    }
  }

  const runNoticeAction = async (n, action) => {
    try {
      await productionNoticeAction(id, n.id, action)
      message.success(
        { issue: '通知单已下发', start: '通知单已进入执行中', complete: '通知单已完成', cancel: '通知单已取消' }[action],
      )
      await refreshDocs()
    } catch (e) {
      /* 接口层已提示 */
    }
  }

  // ---------- 生产执行 / OQC / 出货 ----------
  const [oqcForm] = Form.useForm()
  const [shipmentForm] = Form.useForm()
  const [oqcModal, setOqcModal] = useState({ open: false, record: null })
  const [shipmentModal, setShipmentModal] = useState({ open: false, record: null })
  const [customsForm] = Form.useForm()
  const [acceptanceForm] = Form.useForm()
  const [customsModal, setCustomsModal] = useState({ open: false, record: null })
  const [acceptanceModal, setAcceptanceModal] = useState({ open: false, record: null })
  const oqcPass = Form.useWatch('passQty', oqcForm)
  const acceptanceResult = Form.useWatch('result', acceptanceForm)

  // ---------- 到货现场调试 / 正式验收 / 开票 / 回款 ----------
  const [arrivalForm] = Form.useForm()
  const [batchForm] = Form.useForm()
  const [batchConfirmForm] = Form.useForm()
  const [invoiceForm] = Form.useForm()
  const [invoiceIssueForm] = Form.useForm()
  const [receiptForm] = Form.useForm()
  const [arrivalModal, setArrivalModal] = useState({ open: false, record: null, mode: null })
  const [batchModal, setBatchModal] = useState({ open: false, record: null })
  const [batchConfirmModal, setBatchConfirmModal] = useState({ open: false, record: null })
  const [invoiceModal, setInvoiceModal] = useState({ open: false, record: null })
  const [issueModal, setIssueModal] = useState({ open: false, record: null })
  const [receiptModal, setReceiptModal] = useState({ open: false, record: null })
  const arrivalCheck = Form.useWatch('checkResult', arrivalForm)
  const debugResult = Form.useWatch('debugResult', arrivalForm)
  const batchConfirmResult = Form.useWatch('result', batchConfirmForm)
  const invoiceAmount = Form.useWatch('amount', invoiceForm)
  const invoiceTaxRate = Form.useWatch('taxRate', invoiceForm)

  const canArrival = hasRole('ADMIN', 'AFTERSALES', 'PROJECT_ENGINEER', 'SOFTWARE_ENGINEER', 'TEST_ENGINEER', 'PROJECT_MANAGER')
  const canBatch = hasRole('ADMIN', 'PROJECT_ENGINEER', 'PROJECT_MANAGER')
  const canInvoice = hasRole('ADMIN', 'SALES', 'FINANCE', 'PROJECT_ENGINEER', 'PROJECT_MANAGER')
  const canPayment = hasRole('ADMIN', 'FINANCE', 'PROJECT_ENGINEER', 'PROJECT_MANAGER')

  const canAssemble = hasRole('ADMIN', 'PLANNER', 'ASSEMBLER', 'DEBUGGER', 'PROJECT_ENGINEER', 'PROJECT_MANAGER')
  const canOqc = hasRole('ADMIN', 'QUALITY')
  const canShip = hasRole('ADMIN', 'PLANNER', 'WAREHOUSE', 'CUSTOMS', 'PROJECT_MANAGER')
  const canCustoms = hasRole('ADMIN', 'PLANNER', 'CUSTOMS', 'PROJECT_MANAGER')
  const canAccept = hasRole('ADMIN', 'CUSTOMER', 'PROJECT_ENGINEER', 'PROJECT_MANAGER')

  const refreshProduction = async () => {
    await load()
    setTabKey('production')
  }

  const runExecutionAction = async (execution, action) => {
    try {
      await productionExecutionAction(id, execution.id, action)
      message.success(
        {
          start_assembly: '装配已开始',
          finish_assembly: '装配已完成，进入调试',
          pass_debug: '调试已通过，转 OQC 待检',
          fail_debug: '调试未通过，问题已登记，继续整改',
        }[action],
      )
      await refreshProduction()
    } catch (e) {
      /* 接口层已提示 */
    }
  }

  const openOqc = (record) => {
    oqcForm.resetFields()
    oqcForm.setFieldsValue({
      passQty: Number(record.inspectionQty),
      disposition: 'REWORK',
      remark: '',
    })
    setOqcModal({ open: true, record })
  }

  const saveOqc = async () => {
    const values = await oqcForm.validateFields()
    const total = Number(oqcModal.record?.inspectionQty || 0)
    const passQty = Number(values.passQty || 0)
    const ngQty = Math.round((total - passQty) * 1000) / 1000
    if (ngQty < 0) {
      message.warning('合格数量不能大于送检数量')
      return
    }
    setSaving(true)
    try {
      await submitOqcInspection(id, oqcModal.record.id, {
        passQty,
        ngQty,
        disposition: ngQty > 0 ? values.disposition : null,
        remark: values.remark || '',
      })
      message.success(ngQty > 0 ? 'OQC 已判定，不合格部分退回整改' : 'OQC 检验合格，已生成待出货单')
      setOqcModal({ open: false, record: null })
      await refreshProduction()
    } finally {
      setSaving(false)
    }
  }

  const openShipment = (record) => {
    shipmentForm.resetFields()
    shipmentForm.setFieldsValue({
      packageCount: Number(record.packageCount || 1),
      grossWeight: record.grossWeight ? Number(record.grossWeight) : null,
      destination: record.destination || '客户指定收货地',
      carrier: record.carrier || '',
      trackingNo: record.trackingNo || '',
      etd: record.etd ? dayjs(record.etd) : null,
      shipDate: dayjs(),
      remark: record.remark || '',
    })
    setShipmentModal({ open: true, record })
  }

  const saveShipment = async () => {
    const values = await shipmentForm.validateFields()
    setSaving(true)
    try {
      await confirmShipment(id, shipmentModal.record.id, {
        ...values,
        etd: values.etd?.format('YYYY-MM-DD'),
        shipDate: values.shipDate?.format('YYYY-MM-DD'),
      })
      message.success('出货已确认，生产通知单已完成')
      setShipmentModal({ open: false, record: null })
      await refreshProduction()
    } finally {
      setSaving(false)
    }
  }

  const runShipmentCancel = async (record) => {
    try {
      await cancelShipment(id, record.id)
      message.success('出货单已取消')
      await refreshProduction()
    } catch (e) {
      /* 接口层已提示 */
    }
  }

  // ---------- 报关单证 / 客户签收 ----------
  const refreshDelivery = async () => {
    await load()
    setTabKey('delivery')
  }

  const openCustoms = (record) => {
    customsForm.resetFields()
    customsForm.setFieldsValue({
      customsType: record.customsType || 'NORMAL',
      customsBroker: record.customsBroker || '',
      portName: record.portName || '',
      invoiceNo: record.invoiceNo || '',
      currency: record.currency || 'CNY',
      amount: record.amount ? Number(record.amount) : 0,
      remark: record.remark || '',
    })
    setCustomsModal({ open: true, record })
  }

  const saveCustoms = async () => {
    const values = await customsForm.validateFields()
    setSaving(true)
    try {
      await updateCustomsDeclaration(id, customsModal.record.id, values)
      message.success('报关信息已保存')
      setCustomsModal({ open: false, record: null })
      await refreshDelivery()
    } finally {
      setSaving(false)
    }
  }

  const runDocumentStatus = async (declaration, doc, status) => {
    try {
      await setCustomsDocumentStatus(id, declaration.id, doc.id, status)
      message.success(`${doc.docName}已更新`)
      await refreshDelivery()
    } catch (e) {
      /* 接口层已提示 */
    }
  }

  const runCustomsSubmit = async (record) => {
    try {
      await submitCustomsDeclaration(id, record.id)
      message.success('报关单已提交')
      await refreshDelivery()
    } catch (e) {
      /* 接口层已提示 */
    }
  }

  const runCustomsRelease = async (record) => {
    try {
      const result = await releaseCustomsDeclaration(id, record.id)
      const acceptance = result?.generatedAcceptance
      message.success(
        acceptance ? `报关已放行，已生成客户签收待办 ${acceptance.acceptanceCode}` : '报关已放行；出货确认后再生成客户签收待办',
      )
      await refreshDelivery()
    } catch (e) {
      /* 接口层已提示 */
    }
  }

  const runCustomsExempt = async (record) => {
    try {
      const result = await exemptCustomsDeclaration(id, record.id, { remark: '无需报关，按国内运输交付' })
      const acceptance = result?.generatedAcceptance
      message.success(
        acceptance ? `已标记无需报关，已生成客户签收待办 ${acceptance.acceptanceCode}` : '已标记无需报关',
      )
      await refreshDelivery()
    } catch (e) {
      /* 接口层已提示 */
    }
  }

  const openAcceptance = (record) => {
    acceptanceForm.resetFields()
    acceptanceForm.setFieldsValue({
      result: 'ACCEPTED',
      acceptedQty: Number(record.shipment?.packingQty || record.acceptedQty || 1),
      arrivalDate: record.arrivalDate ? dayjs(record.arrivalDate) : null,
      signDate: dayjs(),
      signerName: record.signerName || '',
      signerTitle: record.signerTitle || '',
      issueCount: Number(record.issueCount || 0),
      remark: record.remark || '',
    })
    setAcceptanceModal({ open: true, record })
  }

  const saveAcceptance = async () => {
    const values = await acceptanceForm.validateFields()
    if (values.result === 'REJECTED' && !String(values.remark || '').trim()) {
      message.warning('客户拒收时必须填写原因')
      return
    }
    setSaving(true)
    try {
      await signCustomerAcceptance(id, acceptanceModal.record.id, {
        ...values,
        arrivalDate: values.arrivalDate?.format('YYYY-MM-DD'),
        signDate: values.signDate?.format('YYYY-MM-DD'),
      })
      message.success(
        {
          ACCEPTED: '客户已签收',
          CONDITIONAL: '客户有条件接收已登记',
          REJECTED: '客户拒收已登记',
        }[values.result],
      )
      setAcceptanceModal({ open: false, record: null })
      await refreshDelivery()
    } finally {
      setSaving(false)
    }
  }

  // ---------- 到货现场调试 ----------
  const openArrival = (record, mode) => {
    arrivalForm.resetFields()
    const qty = Number(record.shipment?.packingQty || record.arrivalQty || 1)
    if (mode === 'arrive') {
      arrivalForm.setFieldsValue({
        arrivalDate: dayjs(),
        arrivalQty: qty,
        checkResult: 'PASS',
        siteOwnerId: record.siteOwner?.id,
        remark: record.remark || '',
      })
    } else if (mode === 'start_debug') {
      arrivalForm.setFieldsValue({
        debugStartDate: dayjs(),
        siteOwnerId: record.siteOwner?.id,
        remark: record.remark || '',
      })
    } else {
      arrivalForm.setFieldsValue({
        debugEndDate: dayjs(),
        debugResult: 'PASS',
        issueCount: Number(record.issueCount || 0),
        reportNo: record.reportNo || '',
        remark: record.remark || '',
      })
    }
    setArrivalModal({ open: true, record, mode })
  }

  const saveArrival = async () => {
    const values = await arrivalForm.validateFields()
    const record = arrivalModal.record
    let payload = { action: arrivalModal.mode }
    if (arrivalModal.mode === 'arrive') {
      payload = {
        ...payload,
        arrivalDate: values.arrivalDate?.format('YYYY-MM-DD'),
        arrivalQty: Number(values.arrivalQty),
        checkResult: values.checkResult,
        siteOwnerId: values.siteOwnerId,
        remark: values.remark || '',
      }
    } else if (arrivalModal.mode === 'start_debug') {
      payload = {
        ...payload,
        debugStartDate: values.debugStartDate?.format('YYYY-MM-DD'),
        siteOwnerId: values.siteOwnerId,
        remark: values.remark || '',
      }
    } else {
      if (values.debugResult === 'FAIL' && !String(values.remark || '').trim()) {
        message.warning('调试不通过时必须填写异常说明')
        return
      }
      payload = {
        ...payload,
        debugEndDate: values.debugEndDate?.format('YYYY-MM-DD'),
        debugResult: values.debugResult,
        issueCount: Number(values.issueCount || 0),
        reportNo: values.reportNo || '',
        remark: values.remark || '',
      }
    }
    setSaving(true)
    try {
      await arrivalRecordAction(id, record.id, arrivalModal.mode, payload)
      message.success(
        {
          arrive: '到货已登记',
          start_debug: '现场调试已开始',
          finish_debug: '现场调试已登记',
        }[arrivalModal.mode],
      )
      setArrivalModal({ open: false, record: null, mode: null })
      await refreshTab('arrival')
    } finally {
      setSaving(false)
    }
  }

  // ---------- 正式验收批次 ----------
  const openBatchCreate = () => {
    batchForm.resetFields()
    const shipped = shipments.find((s) => s.shipmentStatus === 'SHIPPED')
    batchForm.setFieldsValue({
      batchType: 'FINAL',
      plannedDate: dayjs().add(7, 'day'),
      acceptanceQty: Number(shipped?.packingQty || 1),
      remark: '',
    })
    setBatchModal({ open: true, record: null })
  }

  const openBatchEdit = (record) => {
    batchForm.resetFields()
    batchForm.setFieldsValue({
      batchType: record.batchType,
      plannedDate: record.plannedDate ? dayjs(record.plannedDate) : null,
      acceptanceQty: Number(record.acceptanceQty || 1),
      remark: record.remark || '',
    })
    setBatchModal({ open: true, record })
  }

  const saveBatch = async () => {
    const values = await batchForm.validateFields()
    const payload = {
      batchType: values.batchType,
      plannedDate: values.plannedDate?.format('YYYY-MM-DD'),
      acceptanceQty: Number(values.acceptanceQty),
      remark: values.remark || '',
    }
    setSaving(true)
    try {
      if (batchModal.record) {
        await updateAcceptanceBatch(id, batchModal.record.id, payload)
        message.success('验收安排已保存')
      } else {
        await createAcceptanceBatch(id, payload)
        message.success('验收批次已建立')
      }
      setBatchModal({ open: false, record: null })
      await refreshTab('arrival')
    } finally {
      setSaving(false)
    }
  }

  const openBatchConfirm = (record) => {
    batchConfirmForm.resetFields()
    batchConfirmForm.setFieldsValue({
      result: 'PASSED',
      actualDate: dayjs(),
      customerSigner: record.customerSigner || '',
      customerTitle: record.customerTitle || '',
      issueCount: Number(record.issueCount || 0),
      reportNo: record.reportNo || '',
      resultSummary: record.resultSummary || '',
      remark: record.remark || '',
    })
    setBatchConfirmModal({ open: true, record })
  }

  const saveBatchConfirm = async () => {
    const values = await batchConfirmForm.validateFields()
    if (values.result === 'FAILED' && !String(values.resultSummary || '').trim()) {
      message.warning('验收不通过时必须填写整改要求')
      return
    }
    setSaving(true)
    try {
      await confirmAcceptanceBatch(id, batchConfirmModal.record.id, {
        result: values.result,
        actualDate: values.actualDate?.format('YYYY-MM-DD'),
        customerSigner: values.customerSigner,
        customerTitle: values.customerTitle || '',
        issueCount: Number(values.issueCount || 0),
        reportNo: values.reportNo || '',
        resultSummary: values.resultSummary || '',
        remark: values.remark || '',
      })
      message.success(values.result === 'PASSED' ? '验收已通过' : '验收不通过，已记录整改要求')
      setBatchConfirmModal({ open: false, record: null })
      await refreshTab('arrival')
    } finally {
      setSaving(false)
    }
  }

  const runBatchCancel = async (record) => {
    try {
      await cancelAcceptanceBatch(id, record.id, { remark: '项目调整，取消该验收批次' })
      message.success('验收批次已取消')
      await refreshTab('arrival')
    } catch (e) {
      /* 接口层已提示 */
    }
  }

  // ---------- 开票 ----------
  const defaultBatchId = () => acceptanceBatches.find((b) => b.batchStatus === 'PASSED')?.id

  const openInvoiceCreate = () => {
    invoiceForm.resetFields()
    invoiceForm.setFieldsValue({
      invoiceType: 'VAT_SPECIAL',
      amount: null,
      taxRate: 13,
      batchId: defaultBatchId(),
      remark: '',
    })
    setInvoiceModal({ open: true, record: null })
  }

  const openInvoiceEdit = (record) => {
    invoiceForm.resetFields()
    invoiceForm.setFieldsValue({
      invoiceType: record.invoiceType,
      amount: Number(record.amount),
      taxRate: Number(record.taxRate),
      batchId: record.batch?.id,
      remark: record.remark || '',
    })
    setInvoiceModal({ open: true, record })
  }

  const saveInvoice = async () => {
    const values = await invoiceForm.validateFields()
    const payload = {
      invoiceType: values.invoiceType,
      amount: Number(values.amount),
      taxRate: Number(values.taxRate),
      batchId: values.batchId || null,
      remark: values.remark || '',
    }
    setSaving(true)
    try {
      if (invoiceModal.record) {
        await updateInvoice(id, invoiceModal.record.id, payload)
        message.success('开票申请已保存')
      } else {
        await createInvoice(id, payload)
        message.success('开票申请已建立，确认开票后计入已开票')
      }
      setInvoiceModal({ open: false, record: null })
      await refreshTab('finance')
    } finally {
      setSaving(false)
    }
  }

  const openIssueInvoice = (record) => {
    invoiceIssueForm.resetFields()
    invoiceIssueForm.setFieldsValue({
      invoiceNo: '',
      invoiceDate: dayjs(),
      remark: record.remark || '',
    })
    setIssueModal({ open: true, record })
  }

  const saveIssueInvoice = async () => {
    const values = await invoiceIssueForm.validateFields()
    setSaving(true)
    try {
      await issueInvoice(id, issueModal.record.id, {
        invoiceNo: values.invoiceNo,
        invoiceDate: values.invoiceDate?.format('YYYY-MM-DD'),
        remark: values.remark || '',
      })
      message.success('发票已确认开出')
      setIssueModal({ open: false, record: null })
      await refreshTab('finance')
    } finally {
      setSaving(false)
    }
  }

  const runInvoiceCancel = async (record) => {
    try {
      await cancelInvoice(id, record.id, { remark: '开票申请取消' })
      message.success('开票申请已取消')
      await refreshTab('finance')
    } catch (e) {
      /* 接口层已提示 */
    }
  }

  // ---------- 回款 ----------
  const openReceiptCreate = (record = null) => {
    receiptForm.resetFields()
    const issued = invoices.find((it) => it.invoiceStatus === 'ISSUED')
    receiptForm.setFieldsValue({
      invoiceId: record?.id || issued?.id,
      receiptType: 'PROGRESS',
      amount: Number(financeSummary?.outstandingAmount || 0) || null,
      receivedDate: dayjs(),
      paymentMethod: 'BANK',
      bankRef: '',
      remark: '',
    })
    setReceiptModal({ open: true, record })
  }

  const saveReceipt = async () => {
    const values = await receiptForm.validateFields()
    setSaving(true)
    try {
      await createPaymentReceipt(id, {
        invoiceId: values.invoiceId || null,
        receiptType: values.receiptType,
        amount: Number(values.amount),
        receivedDate: values.receivedDate?.format('YYYY-MM-DD'),
        paymentMethod: values.paymentMethod,
        bankRef: values.bankRef || '',
        remark: values.remark || '',
      })
      message.success('回款已登记')
      setReceiptModal({ open: false, record: null })
      await refreshTab('finance')
    } finally {
      setSaving(false)
    }
  }

  const runReceiptCancel = async (record) => {
    try {
      await cancelPaymentReceipt(id, record.id, { remark: '回款登记冲销' })
      message.success('回款记录已取消')
      await refreshTab('finance')
    } catch (e) {
      /* 接口层已提示 */
    }
  }

  // ---------- BOM / 采购申请 ----------
  const [bomForm] = Form.useForm()
  const [prForm] = Form.useForm()
  const [bomModal, setBomModal] = useState({ open: false, record: null })
  const [prModal, setPrModal] = useState({ open: false, record: null })
  const [prSourceBomId, setPrSourceBomId] = useState(null)
  const bomItems = Form.useWatch('items', bomForm) || []
  const prItems = Form.useWatch('items', prForm) || []
  const bomTotal = bomItems.reduce(
    (sum, it) => sum + Number(it?.quantity || 0) * Number(it?.unitPrice || 0),
    0,
  )
  const prTotal = prItems.reduce(
    (sum, it) => sum + Number(it?.quantity || 0) * Number(it?.unitPrice || 0),
    0,
  )

  const canEditBom = hasRole(
    'ADMIN',
    'PROJECT_MANAGER',
    'PROJECT_ENGINEER',
    'MECHANICAL_ENGINEER',
    'ELECTRICAL_ENGINEER',
    'ELECTRONIC_ENGINEER',
  )
  const canReleaseBom = hasRole('ADMIN', 'PROJECT_MANAGER', 'DOC_CONTROLLER')
  const canEditPr = hasRole('ADMIN', 'PURCHASER', 'MATERIAL_CONTROL', 'PROJECT_MANAGER')

  const refreshMaterial = async () => {
    await load()
    setTabKey('material')
  }

  const emptyBomItem = {
    materialCode: '',
    materialName: '',
    specModel: '',
    quantity: 1,
    unit: '件',
    unitPrice: 0,
    supplierName: '',
    isLongLead: false,
  }

  const openBomCreate = () => {
    bomForm.resetFields()
    bomForm.setFieldsValue({ bomType: 'MECHANICAL', remark: '', items: [{ ...emptyBomItem }] })
    setBomModal({ open: true, record: null })
  }

  const openBomEdit = (bom) => {
    bomForm.resetFields()
    bomForm.setFieldsValue({
      bomType: bom.bomType,
      remark: bom.remark || '',
      items: (bom.items || []).map((it) => ({
        materialCode: it.materialCode,
        materialName: it.materialName,
        specModel: it.specModel,
        quantity: Number(it.quantity),
        unit: it.unit,
        unitPrice: Number(it.unitPrice),
        supplierName: it.supplierName,
        isLongLead: Boolean(it.isLongLead),
      })),
    })
    setBomModal({ open: true, record: bom })
  }

  const saveBom = async () => {
    const values = await bomForm.validateFields()
    setSaving(true)
    try {
      if (bomModal.record) {
        await updateBom(id, bomModal.record.id, values)
        message.success('BOM 已保存')
      } else {
        await createBom(id, values)
        message.success('BOM 草稿已创建，确认后点击发布')
      }
      setBomModal({ open: false, record: null })
      await refreshMaterial()
    } finally {
      setSaving(false)
    }
  }

  const runBomRelease = async (bom) => {
    try {
      await releaseBom(id, bom.id)
      message.success(`${bom.bomCode} 已发布，可据此生成采购申请`)
      await refreshMaterial()
    } catch (e) {
      /* 接口层已提示 */
    }
  }

  const openPrCreate = () => {
    prForm.resetFields()
    setPrSourceBomId(null)
    prForm.setFieldsValue({
      requiredDate: null,
      remark: '',
      items: [{ ...emptyBomItem, materialCode: '', isLongLead: false }],
    })
    setPrModal({ open: true, record: null })
  }

  const openPrEdit = (req) => {
    prForm.resetFields()
    setPrSourceBomId(null)
    prForm.setFieldsValue({
      requiredDate: req.requiredDate ? dayjs(req.requiredDate) : null,
      remark: req.remark || '',
      items: (req.items || []).map((it) => ({
        materialCode: it.materialCode,
        materialName: it.materialName,
        specModel: it.specModel,
        quantity: Number(it.quantity),
        unit: it.unit,
        unitPrice: Number(it.unitPrice),
        supplierName: it.supplierName,
        isLongLead: Boolean(it.isLongLead),
      })),
    })
    setPrModal({ open: true, record: req })
  }

  const importFromBom = () => {
    const bom = boms.find((b) => b.id === prSourceBomId)
    if (!bom) {
      message.warning('请先选择要引用的 BOM')
      return
    }
    prForm.setFieldsValue({
      items: (bom.items || []).map((it) => ({
        materialCode: it.materialCode,
        materialName: it.materialName,
        specModel: it.specModel,
        quantity: Number(it.quantity) - Number(it.issuedQty || 0) > 0
          ? Number(it.quantity) - Number(it.issuedQty || 0)
          : Number(it.quantity),
        unit: it.unit,
        unitPrice: Number(it.unitPrice),
        supplierName: it.supplierName,
        isLongLead: Boolean(it.isLongLead),
      })),
    })
    message.success(`已带入 ${bom.bomCode} 的 ${(bom.items || []).length} 条物料`)
  }

  const savePr = async () => {
    const values = await prForm.validateFields()
    const payload = {
      items: values.items,
      requiredDate: values.requiredDate?.format('YYYY-MM-DD'),
      remark: values.remark || '',
    }
    setSaving(true)
    try {
      if (prModal.record) {
        await updateRequisition(id, prModal.record.id, payload)
        message.success('采购申请已保存')
      } else {
        await createRequisition(id, payload)
        message.success('采购申请草稿已创建，提交后进入审批')
      }
      setPrModal({ open: false, record: null })
      await refreshMaterial()
    } finally {
      setSaving(false)
    }
  }

  const runPrAction = async (req, action) => {
    try {
      if (action === 'submit') {
        await submitRequisition(id, req.id)
        message.success('采购申请已提交，等待项目经理审批')
      } else if (action === 'cancel') {
        await cancelRequisition(id, req.id)
        message.success('采购申请已取消')
      } else {
        await approveRequisition(id, req.id)
        message.success('采购申请已批准，可转采购订单')
      }
      await refreshMaterial()
    } catch (e) {
      /* 接口层已提示 */
    }
  }

  // ---------- 供应商档案 / 采购订单 ----------
  const [supplierForm] = Form.useForm()
  const [supplierModalOpen, setSupplierModalOpen] = useState(false)
  const [supplierFormOpen, setSupplierFormOpen] = useState(false)
  const [suppliers, setSuppliers] = useState([])
  const [supplierLoading, setSupplierLoading] = useState(false)

  const [receiveModal, setReceiveModal] = useState({ open: false, po: null })
  const [receiveLines, setReceiveLines] = useState([])
  const [inspectModal, setInspectModal] = useState({ open: false, record: null })
  const [inspectLines, setInspectLines] = useState([])
  const [inspectDisposition, setInspectDisposition] = useState('RETURN')
  const [issueModalOpen, setIssueModalOpen] = useState(false)
  const [issueForm] = Form.useForm()
  const [issueLines, setIssueLines] = useState([])

  const canManageSupplier = hasRole('ADMIN', 'PURCHASER', 'MATERIAL_CONTROL', 'PROJECT_MANAGER')
  const canIssuePo = hasRole('ADMIN', 'PURCHASER', 'MATERIAL_CONTROL')
  const canOperatePo = hasRole('ADMIN', 'PURCHASER', 'MATERIAL_CONTROL', 'PROJECT_MANAGER')
  const canReceivePo = hasRole('ADMIN', 'PURCHASER', 'MATERIAL_CONTROL', 'WAREHOUSE', 'QUALITY', 'PROJECT_MANAGER')
  const canInspect = hasRole('ADMIN', 'QUALITY')
  const canConfirmStock = hasRole('ADMIN', 'WAREHOUSE', 'MATERIAL_CONTROL')
  const canEditIssue = hasRole('ADMIN', 'MATERIAL_CONTROL', 'PROJECT_ENGINEER', 'PROJECT_MANAGER')
  const canConfirmIssue = hasRole('ADMIN', 'WAREHOUSE', 'MATERIAL_CONTROL')

  const loadSuppliers = async () => {
    setSupplierLoading(true)
    try {
      const data = await fetchSuppliers({})
      setSuppliers(Array.isArray(data) ? data : data?.list || [])
    } finally {
      setSupplierLoading(false)
    }
  }

  const openSupplierArchive = async () => {
    setSupplierModalOpen(true)
    await loadSuppliers()
  }

  const openSupplierCreate = () => {
    supplierForm.resetFields()
    supplierForm.setFieldsValue({ category: 'MECHANICAL', creditLevel: 'B' })
    setSupplierFormOpen(true)
  }

  const saveSupplier = async () => {
    const values = await supplierForm.validateFields()
    setSaving(true)
    try {
      await createSupplier(values)
      message.success('供应商档案已创建')
      setSupplierFormOpen(false)
      await loadSuppliers()
    } finally {
      setSaving(false)
    }
  }

  const runPoAction = async (po, action) => {
    try {
      if (action === 'issue') {
        await issuePurchaseOrder(id, po.id)
        message.success(`${po.poCode} 已下单`)
      } else if (action === 'cancel') {
        await cancelPurchaseOrder(id, po.id)
        message.success(`${po.poCode} 已取消`)
      }
      await refreshMaterial()
    } catch (e) {
      /* 接口层已提示 */
    }
  }

  const openReceiveModal = (po) => {
    const lines = (po.items || []).map((it) => ({
      id: it.id,
      materialCode: it.materialCode,
      materialName: it.materialName,
      specModel: it.specModel,
      unit: it.unit,
      orderedQty: Number(it.quantity || 0),
      receivedQty: Number(it.receivedQty || 0),
      remaining: Number((Number(it.quantity || 0) - Number(it.receivedQty || 0)).toFixed(3)),
      qty: Number((Number(it.quantity || 0) - Number(it.receivedQty || 0)).toFixed(3)),
    }))
    setReceiveLines(lines)
    setReceiveModal({ open: true, po })
  }

  const submitReceive = async () => {
    const items = receiveLines
      .filter((line) => Number(line.qty) > 0)
      .map((line) => ({ itemId: line.id, quantity: Number(line.qty) }))
    if (!items.length) {
      message.warning('请至少填写一条本次实收数量')
      return
    }
    setSaving(true)
    try {
      const res = await receivePurchaseOrder(id, receiveModal.po.id, items)
      message.success(res?.message || '收货成功，已生成 IQC 待检单')
      setReceiveModal({ open: false, po: null })
      await refreshMaterial()
    } catch (e) {
      /* 接口层已提示 */
    } finally {
      setSaving(false)
    }
  }

  const openInspectModal = (record) => {
    setInspectLines(
      (record.items || []).map((it) => ({
        id: it.id,
        materialCode: it.materialCode,
        materialName: it.materialName,
        specModel: it.specModel,
        unit: it.unit,
        receivedQty: Number(it.receivedQty || 0),
        passQty: Number(it.receivedQty || 0),
        ngQty: 0,
        remark: '',
      })),
    )
    setInspectDisposition('RETURN')
    setInspectModal({ open: true, record })
  }

  const changeInspectPass = (lineId, value) => {
    setInspectLines((prev) =>
      prev.map((line) =>
        line.id === lineId
          ? {
              ...line,
              passQty: value ?? 0,
              ngQty: Number((Number(line.receivedQty) - Number(value ?? 0)).toFixed(3)),
            }
          : line,
      ),
    )
  }

  const changeInspectRemark = (lineId, value) => {
    setInspectLines((prev) => prev.map((line) => (line.id === lineId ? { ...line, remark: value } : line)))
  }

  const submitInspect = async () => {
    setSaving(true)
    try {
      const res = await submitInspection(id, inspectModal.record.id, {
        disposition: inspectDisposition,
        items: inspectLines.map((line) => ({
          id: line.id,
          passQty: Number(line.passQty || 0),
          ngQty: Number(line.ngQty || 0),
          remark: line.remark,
        })),
      })
      message.success(res?.message || '检验完成')
      setInspectModal({ open: false, record: null })
      await refreshTab('warehouse')
    } catch (e) {
      /* 接口层已提示 */
    } finally {
      setSaving(false)
    }
  }

  const runStockInConfirm = async (row) => {
    try {
      await confirmStockIn(id, row.id)
      message.success(`${row.stockInCode} 已确认入库`)
      await refreshTab('warehouse')
    } catch (e) {
      /* 接口层已提示 */
    }
  }

  const openIssueCreate = () => {
    issueForm.resetFields()
    setIssueLines([])
    setIssueModalOpen(true)
  }

  const changeIssueBom = (bomId) => {
    const bom = boms.find((item) => item.id === bomId)
    setIssueLines(
      (bom?.items || []).map((it) => ({
        bomItemId: it.id,
        materialCode: it.materialCode,
        materialName: it.materialName,
        specModel: it.specModel,
        unit: it.unit,
        requiredQty: Number(it.quantity || 0),
        issuedQty: Number(it.quantity || 0),
      })),
    )
  }

  const changeIssueQty = (bomItemId, value) => {
    setIssueLines((prev) =>
      prev.map((line) => (line.bomItemId === bomItemId ? { ...line, issuedQty: Number(value ?? 0) } : line)),
    )
  }

  const submitIssue = async () => {
    const values = await issueForm.validateFields()
    const items = issueLines
      .filter((line) => Number(line.issuedQty) > 0)
      .map((line) => ({ bomItemId: line.bomItemId, issuedQty: Number(line.issuedQty) }))
    if (!items.length) {
      message.warning('请至少填写一条领料数量')
      return
    }
    setSaving(true)
    try {
      await createMaterialIssue(id, { ...values, items })
      message.success('领料单已创建，待仓库确认出库')
      setIssueModalOpen(false)
      await refreshTab('warehouse')
    } catch (e) {
      /* 接口层已提示 */
    } finally {
      setSaving(false)
    }
  }

  const runIssueConfirm = async (row) => {
    try {
      await confirmMaterialIssue(id, row.id)
      message.success(`${row.issueCode} 已确认出库`)
      await refreshTab('warehouse')
    } catch (e) {
      /* 接口层已提示 */
    }
  }

  const runIssueCancel = async (row) => {
    try {
      await cancelMaterialIssue(id, row.id)
      message.success(`${row.issueCode} 已取消`)
      await refreshTab('warehouse')
    } catch (e) {
      /* 接口层已提示 */
    }
  }

  const refreshTab = async (key) => {
    await load()
    setTabKey(key)
  }

  const stages = detail?.stages || []
  const tasks = detail?.tasks || []
  const issues = detail?.issues || []
  const members = detail?.members || []
  const stageTimeline = useMemo(() => {
    const points = []
    stages.forEach((stage) => {
      if (stage.plannedStartDate) points.push(dayjs(stage.plannedStartDate).valueOf())
      if (stage.plannedEndDate) points.push(dayjs(stage.plannedEndDate).valueOf())
    })
    if (!points.length) {
      const now = dayjs().startOf('day').valueOf()
      return { min: now, max: now + 30 * 86400000, span: 30 * 86400000 }
    }
    const min = Math.min(...points) - 3 * 86400000
    const max = Math.max(...points) + 3 * 86400000
    return { min, max, span: Math.max(1, max - min) }
  }, [stages])
  const costs = detail?.costAnalyses || []
  const notices = detail?.notices || []
  const boms = detail?.boms || []
  const requisitions = detail?.requisitions || []
  const purchaseOrders = detail?.purchaseOrders || []
  const inspections = detail?.inspections || []
  const stockIns = detail?.stockIns || []
  const materialIssues = detail?.materialIssues || []
  const inventory = detail?.inventory || []
  const executions = detail?.executions || []
  const oqcInspections = detail?.oqcInspections || []
  const shipments = detail?.shipments || []
  const customsDeclarations = detail?.customsDeclarations || []
  const customerAcceptances = detail?.customerAcceptances || []
  const arrivalRecords = detail?.arrivalRecords || []
  const acceptanceBatches = detail?.acceptanceBatches || []
  const invoices = detail?.invoices || []
  const paymentReceipts = detail?.paymentReceipts || []
  const invoicePreviewTotal = Math.round(Number(invoiceAmount || 0) * 100) / 100
  const invoicePreviewNet = Math.round((invoicePreviewTotal / (1 + Number(invoiceTaxRate || 0) / 100)) * 100) / 100
  const invoicePreviewTax = Math.round((invoicePreviewTotal - invoicePreviewNet) * 100) / 100

  const taskDone = tasks.filter((t) => t.taskStatus === 'COMPLETED').length
  const openIssues = issues.filter((i) => i.issueStatus !== 'CLOSED').length

  const currentStageNo = useMemo(() => {
    const running = [...stages].sort((a, b) => a.sequenceNo - b.sequenceNo).find((s) => Number(s.progress) < 100)
    return running ? running.sequenceNo : stages.length
  }, [stages])

  const status = STATUS_META[detail?.projectStatus] || STATUS_META.DRAFT

  if (loading && !detail) {
    return (
      <div className="pd-loading">
        <Spin size="large" />
        <Text type="secondary">加载项目详情...</Text>
      </div>
    )
  }

  if (!detail) {
    return (
      <div className="pd-loading">
        <Empty description="项目不存在或已被删除" />
        <Button type="primary" onClick={() => navigate('/project')}>
          返回项目列表
        </Button>
      </div>
    )
  }

  const overviewTab = (
    <>
      <Card
        className="pd-card"
        title="项目基本信息"
        extra={<Text type="secondary">更新于 {detail.updatedAt || '—'}</Text>}
      >
        <Descriptions
          column={3}
          size="small"
          bordered
          styles={{ label: { width: 106, background: '#f7f9fc' } }}
          items={[
            { key: 'code', label: '项目专案', children: detail.projectCode },
            { key: 'no', label: '项目号', children: detail.projectNo || '—' },
            { key: 'quantity', label: '数量', children: detail.quantity || 1 },
            { key: 'location', label: '出货地点', children: detail.shippingLocation || '—' },
            { key: 'country', label: '出货国家', children: detail.shippingCountry || '—' },
            { key: 'pa', label: 'PA', children: detail.paName || '—' },
            { key: 'manager', label: 'PM', children: detail.pmName || detail.manager?.realName || '—' },
            { key: 'status', label: '当前状态', children: <Tag color={status.color}>{status.text}</Tag> },
            { key: 'risk', label: '风险等级', children: detail.riskLevel || '—' },
            { key: 'eta', label: 'ETA', children: detail.eta || '—' },
            { key: 'start', label: '开始日期', children: detail.startDate || '—' },
            { key: 'plan', label: '计划交付日期', children: detail.plannedDeliveryDate || '—' },
          ]}
        />
        <div className="pd-desc-block">
          <div className="pd-sub-title">项目描述</div>
          <Text type="secondary">{detail.projectDescription || '暂无项目描述'}</Text>
        </div>
      </Card>

      <Card
        className="pd-card"
        title="阶段脉络"
        extra={
          <Space size={12}>
            <Text type="secondary">共 {stages.length} 段</Text>
            <a onClick={() => setTabKey('stages')}>查看阶段详情</a>
          </Space>
        }
      >
        <div className="pd-flow-grid">
          {stages.map((s) => {
            const pct = Number(s.progress) || 0
            const done = pct >= 100
            const running = s.sequenceNo === currentStageNo && !done
            return (
              <div
                key={s.id}
                className={`pd-flow-item ${done ? 'is-done' : running ? 'is-running' : ''}`}
                onClick={() => setTabKey('stages')}
              >
                <div className="pd-flow-seq">{done ? <CheckCircleFilled /> : s.sequenceNo}</div>
                <div className="pd-flow-name" title={s.stageName}>{s.stageName}</div>
                <Progress
                  percent={pct}
                  size="small"
                  showInfo={false}
                  strokeColor={done ? '#16b364' : '#2f6bff'}
                />
                <div className="pd-flow-pct">{pct}%</div>
              </div>
            )
          })}
        </div>
      </Card>

      <Row gutter={16}>
        <Col xs={24} xl={14}>
          <Card className="pd-card" title={`近期任务（${tasks.length}）`} extra={<a onClick={() => setTabKey('tasks')}>查看全部</a>}>
            {tasks.length ? (
              <Table
                rowKey="id"
                size="small"
                pagination={false}
                dataSource={tasks.slice(0, 5)}
                columns={[
                  { title: '任务', dataIndex: 'taskName', ellipsis: true },
                  { title: '负责人', dataIndex: ['responsible', 'realName'], width: 90, render: (v) => v || '—' },
                  {
                    title: '进度',
                    dataIndex: 'progress',
                    width: 130,
                    render: (v) => <Progress percent={Number(v) || 0} size="small" strokeColor="#2f6bff" />,
                  },
                  {
                    title: '状态',
                    dataIndex: 'taskStatus',
                    width: 92,
                    render: (v) => <Tag color={TASK_STATUS[v]?.color}>{TASK_STATUS[v]?.text || v}</Tag>,
                  },
                ]}
              />
            ) : (
              <Empty description="暂无任务" />
            )}
          </Card>
        </Col>
        <Col xs={24} xl={10}>
          <Card className="pd-card" title={`待处理问题（${openIssues}）`} extra={<a onClick={() => setTabKey('issues')}>查看全部</a>}>
            {issues.length ? (
              issues.slice(0, 4).map((it) => (
                <div key={it.id} className="pd-issue-row">
                  <div className="pd-issue-head">
                    <Tag color={SEVERITY[it.severity]?.color}>{SEVERITY[it.severity]?.text || it.severity}</Tag>
                    <Text strong ellipsis style={{ flex: 1 }}>{it.issueTitle}</Text>
                    <Tag color={ISSUE_STATUS[it.issueStatus]?.color}>{ISSUE_STATUS[it.issueStatus]?.text || it.issueStatus}</Tag>
                  </div>
                  <div className="pd-issue-meta">
                    <span>{ISSUE_TYPE[it.issueType] || it.issueType}</span>
                    <span>责任人：{it.owner?.realName || '—'}</span>
                    <span>期望关闭：{it.expectedResolveAt ? dayjs(it.expectedResolveAt).format('YYYY-MM-DD') : '—'}</span>
                  </div>
                </div>
              ))
            ) : (
              <Empty description="暂无问题记录" />
            )}
          </Card>
        </Col>
      </Row>
    </>
  )

  const stagesTab = (
    <Card className="pd-card" title="12 段阶段进度" extra={<Text type="secondary">● 质量闸门按流程定义挂载，NG 记录进入问题闭环</Text>}>
      <div className="pd-stage-gantt">
        <div className="pd-stage-gantt-head">
          <span>阶段甘特</span>
          <span>{dayjs(stageTimeline.min).format('YYYY-MM-DD')} ~ {dayjs(stageTimeline.max).format('YYYY-MM-DD')}</span>
        </div>
        <div className="pd-stage-gantt-track">
          <i
            className="pd-stage-gantt-today"
            style={{
              left: `${Math.min(100, Math.max(0, ((dayjs().valueOf() - stageTimeline.min) / stageTimeline.span) * 100))}%`,
            }}
          />
          {stages.map((stage) => {
            if (!stage.plannedStartDate || !stage.plannedEndDate) return null
            const left = ((dayjs(stage.plannedStartDate).valueOf() - stageTimeline.min) / stageTimeline.span) * 100
            const width = Math.max(1.5, ((dayjs(stage.plannedEndDate).valueOf() - dayjs(stage.plannedStartDate).valueOf()) / stageTimeline.span) * 100)
            const tone = Number(stage.progress) >= 100 ? 'done' : Number(stage.progress) > 0 ? 'running' : 'pending'
            const color = tone === 'done' ? '#16b364' : tone === 'running' ? '#2f6bff' : '#c9d2e0'
            return (
              <Tooltip
                key={stage.id}
                title={`${stage.sequenceNo}. ${stage.stageName}｜计划 ${stage.plannedStartDate} ~ ${stage.plannedEndDate}｜进度 ${Number(stage.progress) || 0}%`}
              >
                <span className={`pd-stage-gantt-bar is-${tone}`} style={{ left: `${left}%`, width: `${width}%`, background: color }}>
                  {width > 8 ? stage.stageName : ''}
                </span>
              </Tooltip>
            )
          })}
        </div>
        <div className="pd-stage-gantt-legend">
          <span><i style={{ background: '#2f6bff' }} />进行中</span>
          <span><i style={{ background: '#16b364' }} />已完成</span>
          <span><i style={{ background: '#c9d2e0' }} />未开始</span>
          <em>红色竖线为今天</em>
        </div>
      </div>
      <div className="pd-stage-list">
        {stages.map((s) => {
          const pct = Number(s.progress) || 0
          const st = STAGE_STATUS[s.stageStatus] || STAGE_STATUS.NOT_STARTED
          const gate = STAGE_GATE[s.stageCode]
          return (
            <div key={s.id} className={`pd-stage-row ${pct >= 100 ? 'is-done' : pct > 0 ? 'is-running' : ''}`}>
              <div className="pd-stage-seq">{s.sequenceNo}</div>
              <div className="pd-stage-main">
                <div className="pd-stage-title">
                  <span className="pd-stage-name">{s.stageName}</span>
                  {gate ? (
                    <Tag className="pd-gate-tag" icon={<SafetyCertificateOutlined />}>
                      {gate}
                    </Tag>
                  ) : null}
                  <Tag color={st.color}>{st.text}</Tag>
                </div>
                <div className="pd-stage-meta">
                  <span>负责人：{s.owner?.realName || '—'}</span>
                  <span>计划：{s.plannedStartDate || '—'} ~ {s.plannedEndDate || '—'}</span>
                  {s.actualEndDate ? <span>实际完成：{s.actualEndDate}</span> : null}
                </div>
              </div>
              <div className="pd-stage-progress">
                <Progress percent={pct} strokeColor={pct >= 100 ? '#16b364' : '#2f6bff'} />
              </div>
            </div>
          )
        })}
      </div>
    </Card>
  )

  const tasksTab = (
    <Card className="pd-card" title={`任务清单（${tasks.length}）`}>
      <Table
        rowKey="id"
        size="middle"
        pagination={tasks.length > 10 ? { pageSize: 10, showSizeChanger: false } : false}
        dataSource={tasks}
        columns={[
          {
            title: '任务名称',
            dataIndex: 'taskName',
            ellipsis: true,
            render: (v, r) => (
              <Space direction="vertical" size={0}>
                <Text strong>{v}</Text>
                <Text type="secondary" className="pd-cell-sub">{r.taskCode}</Text>
              </Space>
            ),
          },
          {
            title: '所属阶段',
            dataIndex: 'stageId',
            width: 160,
            render: (v) => stages.find((s) => s.id === v)?.stageName || '—',
          },
          { title: '负责人', dataIndex: ['responsible', 'realName'], width: 100, render: (v) => v || '—' },
          {
            title: '计划完成',
            dataIndex: 'plannedEndAt',
            width: 120,
            render: (v) => (v ? dayjs(v).format('YYYY-MM-DD') : '—'),
          },
          {
            title: '进度',
            dataIndex: 'progress',
            width: 150,
            render: (v) => <Progress percent={Number(v) || 0} size="small" strokeColor="#2f6bff" />,
          },
          {
            title: '状态',
            dataIndex: 'taskStatus',
            width: 92,
            render: (v) => <Tag color={TASK_STATUS[v]?.color}>{TASK_STATUS[v]?.text || v}</Tag>,
          },
        ]}
      />
    </Card>
  )

  const issuesTab = (
    <Card
      className="pd-card"
      title={`问题闭环（${issues.length}）`}
      extra={
        <Space size={12}>
          <Text type="secondary">未闭环 {openIssues} 项</Text>
          {canManageIssues ? (
            <Button type="primary" icon={<PlusOutlined />} onClick={() => openIssueModal('create')}>
              登记问题
            </Button>
          ) : null}
        </Space>
      }
    >
      <Table
        rowKey="id"
        size="middle"
        pagination={false}
        scroll={{ x: 980 }}
        dataSource={issues}
        columns={[
          {
            title: '问题',
            dataIndex: 'issueTitle',
            ellipsis: true,
            render: (v, r) => (
              <Space direction="vertical" size={0}>
                <Text strong>{v}</Text>
                <Text type="secondary" className="pd-cell-sub">
                  {r.issueCode} · {ISSUE_TYPE[r.issueType] || r.issueType}
                  {r.resolution ? ` · 处理：${r.resolution}` : ''}
                </Text>
              </Space>
            ),
          },
          {
            title: '严重度',
            dataIndex: 'severity',
            width: 88,
            render: (v) => <Tag color={SEVERITY[v]?.color}>{SEVERITY[v]?.text || v}</Tag>,
          },
          {
            title: '状态',
            dataIndex: 'issueStatus',
            width: 100,
            render: (v) => <Tag color={ISSUE_STATUS[v]?.color}>{ISSUE_STATUS[v]?.text || v}</Tag>,
          },
          { title: '责任人', dataIndex: ['owner', 'realName'], width: 96, render: (v) => v || '—' },
          {
            title: '发现时间',
            dataIndex: 'discoveredAt',
            width: 115,
            render: (v) => (v ? dayjs(v).format('YYYY-MM-DD') : '—'),
          },
          {
            title: '期望关闭',
            dataIndex: 'expectedResolveAt',
            width: 115,
            render: (v) => (v ? dayjs(v).format('YYYY-MM-DD') : '—'),
          },
          {
            title: '动作',
            key: 'action',
            width: 144,
            fixed: 'right',
            render: (_, r) => {
              if (!canManageIssues) return <Text type="secondary">—</Text>
              const next =
                r.issueStatus === 'OPEN'
                  ? { text: '指派', run: () => openIssueModal('assign', r) }
                  : r.issueStatus === 'ASSIGNED'
                    ? { text: '开始处理', run: () => startIssueProcessing(r) }
                    : r.issueStatus === 'PROCESSING'
                      ? { text: '提交验证', run: () => openIssueModal('verify', r) }
                      : r.issueStatus === 'PENDING_VERIFY'
                        ? { text: '验证关闭', run: () => openIssueModal('close', r) }
                        : null
              return (
                <Space size={4}>
                  {next ? <a onClick={next.run}>{next.text}</a> : <Text type="secondary">已闭环</Text>}
                  <a onClick={() => openIssueModal('edit', r)}>编辑</a>
                </Space>
              )
            },
          },
        ]}
      />
    </Card>
  )

  const canDeleteAttachment = hasRole('ADMIN', 'PROJECT_MANAGER', 'PROJECT_ENGINEER', 'DCC', 'SYSTEM_DOC')

  const formatFileSize = (size) => {
    const value = Number(size) || 0
    if (value < 1024) return `${value} B`
    if (value < 1024 * 1024) return `${(value / 1024).toFixed(1)} KB`
    return `${(value / 1024 / 1024).toFixed(1)} MB`
  }

  const attachmentsTab = (
    <Card
      className="pd-card"
      title={`项目附件（${attachments.length}）`}
      extra={
        <Space size={12}>
          <Text type="secondary">支持文档、图纸、图片、压缩包，单个不超过 20MB</Text>
          <Upload
            accept=".pdf,.doc,.docx,.xls,.xlsx,.ppt,.pptx,.txt,.csv,.png,.jpg,.jpeg,.webp,.gif,.zip,.rar,.7z,.dwg,.step,.stp"
            showUploadList={false}
            beforeUpload={uploadAttachment}
          >
            <Button type="primary" icon={<UploadOutlined />} loading={attachmentUploading}>
              上传附件
            </Button>
          </Upload>
        </Space>
      }
    >
      <Table
        rowKey="id"
        size="middle"
        loading={attachmentLoading}
        dataSource={attachments}
        pagination={attachments.length > 10 ? { pageSize: 10, showSizeChanger: false } : false}
        locale={{ emptyText: <Empty image={Empty.PRESENTED_IMAGE_SIMPLE} description="还没有上传附件，点击右上角上传" /> }}
        columns={[
          {
            title: '文件名称',
            dataIndex: 'name',
            ellipsis: true,
            render: (value, record) => (
              <Space size={8}>
                <span className="pd-file-icon"><FileTextOutlined /></span>
                <Text strong>{value}</Text>
                <Tag className="pd-file-ext">{record.ext}</Tag>
              </Space>
            ),
          },
          { title: '大小', dataIndex: 'size', width: 100, align: 'right', render: (value) => formatFileSize(value) },
          {
            title: '上传时间',
            dataIndex: 'uploadedAt',
            width: 170,
            render: (value) => (value ? dayjs(value).format('YYYY-MM-DD HH:mm') : '—'),
          },
          {
            title: '操作',
            width: 150,
            render: (_, record) => (
              <Space size={4}>
                <Button type="link" size="small" icon={<DownloadOutlined />} onClick={() => saveAttachment(record)}>
                  下载
                </Button>
                {canDeleteAttachment ? (
                  <Popconfirm title="确认删除该附件？" okText="删除" okButtonProps={{ danger: true }} onConfirm={() => removeAttachment(record)}>
                    <Button type="link" size="small" danger icon={<DeleteOutlined />}>
                      删除
                    </Button>
                  </Popconfirm>
                ) : null}
              </Space>
            ),
          },
        ]}
      />
    </Card>
  )

  const docsTab = (
    <>
      <div className="pd-docs-toolbar">
        <Space size={10}>
          <Button type="primary" icon={<PlusOutlined />} disabled={!canEditCost} onClick={openCostCreate}>
            新建 CA 成本分析
          </Button>
          <Button icon={<PlusOutlined />} disabled={!canEditNotice} onClick={openNoticeCreate}>
            新建生产通知单
          </Button>
        </Space>
        <Text type="secondary">
          CA：商务/项目经理编制 → 提交 → 项目经理审批；通知单：计划员编制 → 下发 → 执行 → 完成
        </Text>
      </div>

      {costs.length ? (
        costs.map((ca) => (
          <Card
            key={ca.id}
            className="pd-card"
            title={
              <Space>
                <FileTextOutlined style={{ color: '#2f6bff' }} />
                <span>CA 成本分析 · {ca.costCode}</span>
                <Tag color={COST_STATUS[ca.costStatus]?.color}>{COST_STATUS[ca.costStatus]?.text || ca.costStatus}</Tag>
              </Space>
            }
            extra={
              <Space split={<Divider type="vertical" />}>
                <span>版本 V{ca.version}</span>
                <span>编制：{ca.preparer?.realName || '—'}</span>
                <span>审批：{ca.approver?.realName || '待审批'}</span>
                <Text strong className="pd-amount">{money(ca.totalAmount)}</Text>
                {canEditCost && ['DRAFT', 'REJECTED'].includes(ca.costStatus) ? (
                  <Space size={6}>
                    <Button size="small" onClick={() => openCostEdit(ca)}>
                      编辑
                    </Button>
                    <Popconfirm
                      title="提交后进入审批，确认提交？"
                      okText="提交"
                      onConfirm={() => runCostAction(ca, 'submit')}
                    >
                      <Button size="small" type="primary">
                        提交审批
                      </Button>
                    </Popconfirm>
                  </Space>
                ) : null}
                {canApproveCost && ca.costStatus === 'SUBMITTED' ? (
                  <Space size={6}>
                    <Popconfirm title="确认审批通过？通过后 CA 生效" okText="通过" onConfirm={() => runCostAction(ca, 'approve')}>
                      <Button size="small" type="primary">
                        通过
                      </Button>
                    </Popconfirm>
                    <Button
                      size="small"
                      danger
                      onClick={() => {
                        rejectForm.resetFields()
                        setRejectTarget({ ...ca, kind: 'COST' })
                      }}
                    >
                      驳回
                    </Button>
                  </Space>
                ) : null}
              </Space>
            }
          >
            <Table
              rowKey="id"
              size="small"
              pagination={false}
              dataSource={ca.items || []}
              summary={() => (
                <Table.Summary.Row>
                  <Table.Summary.Cell index={0} colSpan={5}>
                    <Text strong>合计（{ca.currencyCode}）</Text>
                  </Table.Summary.Cell>
                  <Table.Summary.Cell index={5} align="right">
                    <Text strong className="pd-amount">{money(ca.totalAmount)}</Text>
                  </Table.Summary.Cell>
                  <Table.Summary.Cell index={6} />
                </Table.Summary.Row>
              )}
              columns={[
                { title: '类别', dataIndex: 'itemCategory', width: 84, render: (v) => ITEM_CATEGORY[v] || v },
                { title: '项目', dataIndex: 'itemName', ellipsis: true },
                { title: '规格型号', dataIndex: 'specModel', width: 130, ellipsis: true, render: (v) => v || '—' },
                {
                  title: '数量',
                  dataIndex: 'quantity',
                  width: 96,
                  align: 'right',
                  render: (v, r) => `${Number(v)} ${r.unit || ''}`,
                },
                {
                  title: '单价',
                  dataIndex: 'unitPrice',
                  width: 110,
                  align: 'right',
                  render: (v) => Number(v).toLocaleString('zh-CN', { minimumFractionDigits: 2 }),
                },
                {
                  title: '金额',
                  dataIndex: 'amount',
                  width: 130,
                  align: 'right',
                  render: (v) => <Text strong>{Number(v).toLocaleString('zh-CN', { minimumFractionDigits: 2 })}</Text>,
                },
                {
                  title: '取价来源',
                  dataIndex: 'priceSource',
                  width: 150,
                  render: (v) => <span className="pd-price-source">{PRICE_SOURCE[v] || v}</span>,
                },
              ]}
            />
            {ca.remark ? <div className="pd-doc-remark">备注：{ca.remark}</div> : null}
          </Card>
        ))
      ) : (
        <Card className="pd-card">
          <Empty description="暂无 CA 成本分析" />
        </Card>
      )}

      {notices.length ? (
        notices.map((n) => (
          <Card
            key={n.id}
            className="pd-card"
            title={
              <Space>
                <FileTextOutlined style={{ color: '#16b364' }} />
                <span>生产通知单 · {n.noticeNo}</span>
                <Tag color={NOTICE_STATUS[n.noticeStatus]?.color}>{NOTICE_STATUS[n.noticeStatus]?.text || n.noticeStatus}</Tag>
              </Space>
            }
            extra={
              <Space size={6}>
                <Text type="secondary">版本 V{n.version}</Text>
                {canEditNotice && n.noticeStatus === 'DRAFT' ? (
                  <>
                    <Button size="small" onClick={() => openNoticeEdit(n)}>
                      编辑
                    </Button>
                    <Popconfirm title="下发后计划员与生产按此执行，确认下发？" okText="下发" onConfirm={() => runNoticeAction(n, 'issue')}>
                      <Button size="small" type="primary">
                        下发
                      </Button>
                    </Popconfirm>
                  </>
                ) : null}
                {canExecNotice && n.noticeStatus === 'RELEASED' ? (
                  <Popconfirm title="开始执行该通知单？" okText="开始" onConfirm={() => runNoticeAction(n, 'start')}>
                    <Button size="small" type="primary">
                      开始执行
                    </Button>
                  </Popconfirm>
                ) : null}
                {canExecNotice && ['RELEASED', 'IN_PROGRESS'].includes(n.noticeStatus) ? (
                  <Popconfirm title="确认通知单已完成？" okText="完成" onConfirm={() => runNoticeAction(n, 'complete')}>
                    <Button size="small">
                      完成
                    </Button>
                  </Popconfirm>
                ) : null}
                {canEditNotice && ['DRAFT', 'RELEASED', 'IN_PROGRESS'].includes(n.noticeStatus) ? (
                  <Popconfirm title="取消后不可恢复，确认取消？" okText="取消" onConfirm={() => runNoticeAction(n, 'cancel')}>
                    <Button size="small" danger>
                      取消
                    </Button>
                  </Popconfirm>
                ) : null}
              </Space>
            }
          >
            <Descriptions
              size="small"
              column={4}
              bordered
              styles={{ label: { width: 96, background: '#f7f9fc' } }}
              items={[
                { key: 'planOwner', label: '计划员', children: n.planOwner?.realName || '—' },
                { key: 'issuedBy', label: '签发人', children: n.issuer?.realName || '—' },
                {
                  key: 'issuedAt',
                  label: '签发时间',
                  children: n.issuedAt ? dayjs(n.issuedAt).format('YYYY-MM-DD HH:mm') : '—',
                },
                { key: 'packaging', label: '包材木箱', children: n.packagingRequired ? '需要' : '不需要' },
                { key: 'kickoff', label: '启动会', children: n.plannedKickoffDate || '—' },
                {
                  key: 'assembly',
                  label: '计划装配',
                  children: `${n.plannedAssemblyStart || '—'} ~ ${n.plannedAssemblyEnd || '—'}`,
                },
                {
                  key: 'debug',
                  label: '计划调试',
                  children: `${n.plannedDebugStart || '—'} ~ ${n.plannedDebugEnd || '—'}`,
                },
                { key: 'delivery', label: '计划交付', children: n.plannedDeliveryDate || '—' },
              ]}
            />
            {n.noticeContent ? (
              <div className="pd-notice-content">
                <div className="pd-sub-title">通知内容</div>
                <Text>{n.noticeContent}</Text>
              </div>
            ) : null}
            {n.remark ? <div className="pd-doc-remark">备注：{n.remark}</div> : null}
          </Card>
        ))
      ) : (
        <Card className="pd-card">
          <Empty description="暂无生产通知单" />
        </Card>
      )}
    </>
  )

  const materialTab = (
    <>
      <div className="pd-docs-toolbar">
        <Space size={10}>
          <Button type="primary" icon={<PlusOutlined />} disabled={!canEditBom} onClick={openBomCreate}>
            新建 BOM
          </Button>
          <Button icon={<ShoppingCartOutlined />} disabled={!canEditPr} onClick={openPrCreate}>
            新建采购申请
          </Button>
          <Button icon={<ShopOutlined />} onClick={openSupplierArchive}>
            供应商档案
          </Button>
        </Space>
        <Text type="secondary">
          BOM：工程师编制 → 发布受控 → 作为采购依据；采购申请：物控/采购编制 → 提交 → 项目经理审批
        </Text>
      </div>

      {boms.length ? (
        boms.map((bom) => (
          <Card
            key={bom.id}
            className="pd-card"
            title={
              <Space>
                <FileTextOutlined style={{ color: '#7c3aed' }} />
                <span>BOM · {bom.bomCode}</span>
                <Tag color={BOM_STATUS[bom.bomStatus]?.color}>{BOM_STATUS[bom.bomStatus]?.text || bom.bomStatus}</Tag>
                <Tag color="purple">{BOM_TYPE[bom.bomType] || bom.bomType}</Tag>
              </Space>
            }
            extra={
              <Space split={<Divider type="vertical" />}>
                <span>版本 V{bom.version}</span>
                <span>编制：{bom.preparer?.realName || '—'}</span>
                <span>发布：{bom.releaser?.realName || '待发布'}</span>
                {canEditBom && bom.bomStatus === 'DRAFT' ? (
                  <Space size={6}>
                    <Button size="small" onClick={() => openBomEdit(bom)}>
                      编辑
                    </Button>
                    {canReleaseBom ? (
                      <Popconfirm
                        title="发布后 BOM 受控不可修改，确认发布？"
                        okText="发布"
                        onConfirm={() => runBomRelease(bom)}
                      >
                        <Button size="small" type="primary">
                          发布
                        </Button>
                      </Popconfirm>
                    ) : null}
                  </Space>
                ) : null}
              </Space>
            }
          >
            <Table
              rowKey="id"
              size="small"
              pagination={false}
              dataSource={bom.items || []}
              columns={[
                {
                  title: '物料编码',
                  dataIndex: 'materialCode',
                  width: 130,
                  render: (v) => v || '—',
                },
                MATERIAL_NAME_COLUMN,
                MATERIAL_SPEC_COLUMN,
                {
                  title: '类型',
                  dataIndex: 'materialType',
                  width: 90,
                  render: (v) => MATERIAL_TYPE[v] || v,
                },
                {
                  title: '数量',
                  dataIndex: 'quantity',
                  width: 100,
                  align: 'right',
                  render: (v, r) => `${Number(v)} ${r.unit || ''}`,
                },
                {
                  title: '单价',
                  dataIndex: 'unitPrice',
                  width: 110,
                  align: 'right',
                  render: (v) => Number(v).toLocaleString('zh-CN', { minimumFractionDigits: 2 }),
                },
                {
                  title: '金额',
                  dataIndex: 'amount',
                  width: 130,
                  align: 'right',
                  render: (v) => <Text strong>{Number(v).toLocaleString('zh-CN', { minimumFractionDigits: 2 })}</Text>,
                },
                { title: '供应商', dataIndex: 'supplierName', width: 150, ellipsis: true, render: (v) => v || '—' },
                {
                  title: '长交期',
                  dataIndex: 'isLongLead',
                  width: 84,
                  align: 'center',
                  render: (v) => (v ? <Tag color="orange">长交期</Tag> : '—'),
                },
              ]}
            />
            {bom.remark ? <div className="pd-doc-remark">备注：{bom.remark}</div> : null}
          </Card>
        ))
      ) : (
        <Card className="pd-card">
          <Empty description="暂无 BOM，设计细化后可编制并发布" />
        </Card>
      )}

      {requisitions.length ? (
        requisitions.map((req) => (
          <Card
            key={req.id}
            className="pd-card"
            title={
              <Space>
                <ShoppingCartOutlined style={{ color: '#f79009' }} />
                <span>采购申请 · {req.reqCode}</span>
                <Tag color={REQ_STATUS[req.reqStatus]?.color}>{REQ_STATUS[req.reqStatus]?.text || req.reqStatus}</Tag>
              </Space>
            }
            extra={
              <Space split={<Divider type="vertical" />}>
                <span>版本 V{req.version}</span>
                <span>申请人：{req.requester?.realName || '—'}</span>
                <span>审批：{req.approver?.realName || '待审批'}</span>
                <Text strong className="pd-amount">{money(req.totalAmount)}</Text>
                {canEditPr && ['DRAFT', 'REJECTED'].includes(req.reqStatus) ? (
                  <Space size={6}>
                    <Button size="small" onClick={() => openPrEdit(req)}>
                      编辑
                    </Button>
                    <Popconfirm
                      title="提交后进入审批，确认提交？"
                      okText="提交"
                      onConfirm={() => runPrAction(req, 'submit')}
                    >
                      <Button size="small" type="primary">
                        提交审批
                      </Button>
                    </Popconfirm>
                  </Space>
                ) : null}
                {canApproveCost && req.reqStatus === 'SUBMITTED' ? (
                  <Space size={6}>
                    <Popconfirm
                      title="确认批准该采购申请？"
                      okText="批准"
                      onConfirm={() => runPrAction(req, 'approve')}
                    >
                      <Button size="small" type="primary">
                        通过
                      </Button>
                    </Popconfirm>
                    <Button
                      size="small"
                      danger
                      onClick={() => {
                        rejectForm.resetFields()
                        setRejectTarget({ ...req, kind: 'PURCHASE' })
                      }}
                    >
                      驳回
                    </Button>
                  </Space>
                ) : null}
                {canEditPr && req.reqStatus === 'SUBMITTED' ? (
                  <Popconfirm
                    title="取消后需重新提交，确认取消？"
                    okText="取消"
                    onConfirm={() => runPrAction(req, 'cancel')}
                  >
                    <Button size="small" danger>
                      撤销提交
                    </Button>
                  </Popconfirm>
                ) : null}
              </Space>
            }
          >
            <Descriptions
              size="small"
              column={4}
              bordered
              styles={{ label: { width: 96, background: '#f7f9fc' } }}
              items={[
                { key: 'requiredDate', label: '需求日期', children: req.requiredDate || '—' },
                {
                  key: 'submittedAt',
                  label: '提交时间',
                  children: req.submittedAt ? dayjs(req.submittedAt).format('YYYY-MM-DD HH:mm') : '—',
                },
                {
                  key: 'approvedAt',
                  label: '审批时间',
                  children: req.approvedAt ? dayjs(req.approvedAt).format('YYYY-MM-DD HH:mm') : '—',
                },
                {
                  key: 'orderedAt',
                  label: '转订单时间',
                  children: req.orderedAt ? dayjs(req.orderedAt).format('YYYY-MM-DD HH:mm') : '—',
                },
                {
                  key: 'amount',
                  label: '申请金额',
                  children: <Text strong className="pd-amount">{money(req.totalAmount)}</Text>,
                },
              ]}
            />
            <Table
              rowKey="id"
              size="small"
              pagination={false}
              dataSource={req.items || []}
              columns={[
                { title: '物料编码', dataIndex: 'materialCode', width: 130, render: (v) => v || '—' },
                MATERIAL_NAME_COLUMN,
                MATERIAL_SPEC_COLUMN,
                {
                  title: '数量',
                  dataIndex: 'quantity',
                  width: 100,
                  align: 'right',
                  render: (v, r) => `${Number(v)} ${r.unit || ''}`,
                },
                {
                  title: '单价',
                  dataIndex: 'unitPrice',
                  width: 110,
                  align: 'right',
                  render: (v) => Number(v).toLocaleString('zh-CN', { minimumFractionDigits: 2 }),
                },
                {
                  title: '金额',
                  dataIndex: 'amount',
                  width: 130,
                  align: 'right',
                  render: (v) => Number(v).toLocaleString('zh-CN', { minimumFractionDigits: 2 }),
                },
                {
                  title: '建议供应商',
                  dataIndex: 'supplierName',
                  width: 150,
                  ellipsis: true,
                  render: (v) => v || '—',
                },
                { title: '用途 / 备注', dataIndex: 'remark', ellipsis: true, render: (v) => v || '—' },
              ]}
            />
            {req.remark ? <div className="pd-doc-remark">备注：{req.remark}</div> : null}
          </Card>
        ))
      ) : (
        <Card className="pd-card">
          <Empty description="暂无采购申请，BOM 发布后可发起" />
        </Card>
      )}
      <Card
        className="pd-card"
        title={
          <Space>
            <ShoppingCartOutlined style={{ color: '#0f766e' }} />
            <span>采购订单（{purchaseOrders.length}）</span>
            <Text type="secondary" style={{ fontSize: 12, fontWeight: 400 }}>
              审批通过后按供应商自动拆单，待物控下单；收货按行录入实收数量
            </Text>
          </Space>
        }
      >
        {purchaseOrders.length ? (
          <Table
            rowKey="id"
            size="small"
            pagination={false}
            dataSource={purchaseOrders}
            expandable={{
              expandedRowRender: (po) => (
                <Table
                  rowKey="id"
                  size="small"
                  pagination={false}
                  dataSource={po.items || []}
                  columns={[
                    { title: '物料编码', dataIndex: 'materialCode', width: 130, render: (v) => v || '—' },
                    MATERIAL_NAME_COLUMN,
                    MATERIAL_SPEC_COLUMN,
                    {
                      title: '下单数量',
                      dataIndex: 'quantity',
                      width: 110,
                      align: 'right',
                      render: (v, r) => `${Number(v)} ${r.unit || ''}`,
                    },
                    {
                      title: '已收数量',
                      dataIndex: 'receivedQty',
                      width: 110,
                      align: 'right',
                      render: (v, r) => `${Number(v)} ${r.unit || ''}`,
                    },
                    {
                      title: '在途数量',
                      dataIndex: 'receivedQty',
                      width: 110,
                      align: 'right',
                      render: (v, r) => {
                        const inTransit = Number((Number(r.quantity || 0) - Number(v || 0)).toFixed(3))
                        return (
                          <Text type={inTransit > 0 ? 'warning' : 'secondary'}>
                            {inTransit} {r.unit || ''}
                          </Text>
                        )
                      },
                    },
                    {
                      title: '单价',
                      dataIndex: 'unitPrice',
                      width: 100,
                      align: 'right',
                      render: (v) => Number(v).toLocaleString('zh-CN', { minimumFractionDigits: 2 }),
                    },
                    {
                      title: '金额',
                      dataIndex: 'amount',
                      width: 110,
                      align: 'right',
                      render: (v) => Number(v).toLocaleString('zh-CN', { minimumFractionDigits: 2 }),
                    },
                  ]}
                />
              ),
              rowExpandable: (po) => (po.items || []).length > 0,
            }}
            columns={[
              {
                title: '订单编号',
                dataIndex: 'poCode',
                width: 200,
                render: (v, r) => (
                  <div>
                    <Text strong>{v}</Text>
                    <div className="pd-doc-sub">来源：{r.requisition?.reqCode || '—'}</div>
                  </div>
                ),
              },
              {
                title: '供应商',
                dataIndex: 'supplierName',
                width: 190,
                ellipsis: true,
                render: (v, r) => (
                  <div>
                    <div>{v}</div>
                    <div className="pd-doc-sub">{r.supplier?.contactName ? `${r.supplier.contactName} ${r.supplier.contactPhone || ''}` : '未建档'}</div>
                  </div>
                ),
              },
              {
                title: '状态',
                dataIndex: 'poStatus',
                width: 90,
                render: (v) => <Tag color={PO_STATUS[v]?.color}>{PO_STATUS[v]?.text || v}</Tag>,
              },
              {
                title: '金额（元）',
                dataIndex: 'totalAmount',
                width: 140,
                align: 'right',
                render: (v) => <Text strong className="pd-amount">{money(v)}</Text>,
              },
              { title: '预计到货', dataIndex: 'expectedDate', width: 110, render: (v) => v || '—' },
              {
                title: '操作',
                width: 160,
                render: (v, po) => (
                  <Space size={6}>
                    {canIssuePo && po.poStatus === 'DRAFT' ? (
                      <Popconfirm title="确认向供应商下单？" okText="下单" onConfirm={() => runPoAction(po, 'issue')}>
                        <Button size="small" type="primary">
                          下单
                        </Button>
                      </Popconfirm>
                    ) : null}
                    {canReceivePo && ['ISSUED', 'PARTIAL'].includes(po.poStatus) ? (
                      <Button size="small" type="primary" onClick={() => openReceiveModal(po)}>
                        收货
                      </Button>
                    ) : null}
                    {canOperatePo && ['DRAFT', 'ISSUED'].includes(po.poStatus) ? (
                      <Popconfirm title="取消后不可恢复，确认取消？" okText="取消" onConfirm={() => runPoAction(po, 'cancel')}>
                        <Button size="small" danger>
                          取消
                        </Button>
                      </Popconfirm>
                    ) : null}
                  </Space>
                ),
              },
            ]}
          />
        ) : (
          <Empty description="暂无采购订单，采购申请审批通过后自动生成" />
        )}
      </Card>
    </>
  )

  const warehouseTab = (
    <>
      <Card
        className="pd-card"
        title={
          <Space>
            <ExperimentOutlined style={{ color: '#b45309' }} />
            <span>来料检验 IQC（{inspections.length}）</span>
            <Text type="secondary" style={{ fontSize: 12, fontWeight: 400 }}>
              收货自动生成，品质判定后合格数量转待入库
            </Text>
          </Space>
        }
      >
        {inspections.length ? (
          <Table
            rowKey="id"
            size="small"
            pagination={false}
            dataSource={inspections}
            expandable={{
              expandedRowRender: (row) => (
                <Table
                  rowKey="id"
                  size="small"
                  pagination={false}
                  dataSource={row.items || []}
                  columns={[
                    { title: '物料编码', dataIndex: 'materialCode', width: 130, render: (v) => v || '—' },
                    MATERIAL_NAME_COLUMN,
                    MATERIAL_SPEC_COLUMN,
                    {
                      title: '到货数量',
                      dataIndex: 'receivedQty',
                      width: 100,
                      align: 'right',
                      render: (v, r) => `${Number(v)} ${r.unit || ''}`,
                    },
                    {
                      title: '合格数量',
                      dataIndex: 'passQty',
                      width: 100,
                      align: 'right',
                      render: (v, r) => `${Number(v)} ${r.unit || ''}`,
                    },
                    {
                      title: '不合格',
                      dataIndex: 'ngQty',
                      width: 90,
                      align: 'right',
                      render: (v, r) => (Number(v) > 0 ? <Text type="danger">{Number(v)} {r.unit || ''}</Text> : '—'),
                    },
                    {
                      title: '判定',
                      dataIndex: 'result',
                      width: 90,
                      render: (v) => <Tag color={IQC_STATUS[v]?.color || 'default'}>{IQC_STATUS[v]?.text || v}</Tag>,
                    },
                    { title: '不合格描述', dataIndex: 'remark', render: (v) => v || '—' },
                  ]}
                />
              ),
              rowExpandable: (row) => (row.items || []).length > 0,
            }}
            columns={[
              {
                title: '检验编号',
                dataIndex: 'inspectionCode',
                width: 230,
                render: (v, r) => (
                  <div>
                    <Text strong>{v}</Text>
                    <div className="pd-doc-sub">来源：{r.purchaseOrder?.poCode || '—'}</div>
                  </div>
                ),
              },
              {
                title: '供应商',
                dataIndex: ['purchaseOrder', 'supplierName'],
                width: 150,
                ellipsis: true,
                render: (v) => v || '—',
              },
              {
                title: '送检 / 合格 / NG',
                width: 150,
                render: (v, r) => (
                  <span>
                    {Number(r.totalQty)} / <Text type="success">{Number(r.passQty)}</Text> /{' '}
                    <Text type={Number(r.ngQty) > 0 ? 'danger' : 'secondary'}>{Number(r.ngQty)}</Text>
                  </span>
                ),
              },
              {
                title: '状态',
                dataIndex: 'inspectionStatus',
                width: 110,
                render: (v) => <Tag color={IQC_STATUS[v]?.color}>{IQC_STATUS[v]?.text || v}</Tag>,
              },
              {
                title: '检验',
                width: 160,
                render: (v, r) => (
                  <div>
                    <div>{r.inspector?.realName || '待检验'}</div>
                    <div className="pd-doc-sub">{r.inspectedAt ? dayjs(r.inspectedAt).format('MM-DD HH:mm') : '—'}</div>
                  </div>
                ),
              },
              {
                title: '操作',
                width: 96,
                render: (v, r) =>
                  canInspect && r.inspectionStatus === 'PENDING' ? (
                    <Button size="small" type="primary" onClick={() => openInspectModal(r)}>
                      检验
                    </Button>
                  ) : (
                    <Text type="secondary">—</Text>
                  ),
              },
            ]}
          />
        ) : (
          <Empty description="暂无来料检验单，采购订单收货后自动生成" />
        )}
      </Card>

      <Card
        className="pd-card"
        title={
          <Space>
            <InboxOutlined style={{ color: '#0f766e' }} />
            <span>外购入库（{stockIns.length}）</span>
            <Text type="secondary" style={{ fontSize: 12, fontWeight: 400 }}>
              品质合格后生成，仓库确认后计入库存
            </Text>
          </Space>
        }
      >
        {stockIns.length ? (
          <Table
            rowKey="id"
            size="small"
            pagination={false}
            dataSource={stockIns}
            expandable={{
              expandedRowRender: (row) => (
                <Table
                  rowKey="id"
                  size="small"
                  pagination={false}
                  dataSource={row.items || []}
                  columns={[
                    { title: '物料编码', dataIndex: 'materialCode', width: 130, render: (v) => v || '—' },
                    MATERIAL_NAME_COLUMN,
                    MATERIAL_SPEC_COLUMN,
                    {
                      title: '入库数量',
                      dataIndex: 'quantity',
                      width: 110,
                      align: 'right',
                      render: (v, r) => `${Number(v)} ${r.unit || ''}`,
                    },
                    {
                      title: '单价',
                      dataIndex: 'unitPrice',
                      width: 100,
                      align: 'right',
                      render: (v) => Number(v).toLocaleString('zh-CN', { minimumFractionDigits: 2 }),
                    },
                    {
                      title: '金额',
                      dataIndex: 'amount',
                      width: 110,
                      align: 'right',
                      render: (v) => Number(v).toLocaleString('zh-CN', { minimumFractionDigits: 2 }),
                    },
                  ]}
                />
              ),
              rowExpandable: (row) => (row.items || []).length > 0,
            }}
            columns={[
              {
                title: '入库单号',
                dataIndex: 'stockInCode',
                width: 240,
                render: (v, r) => (
                  <div>
                    <Text strong>{v}</Text>
                    <div className="pd-doc-sub">来源：{r.purchaseOrder?.poCode || '—'}</div>
                  </div>
                ),
              },
              {
                title: '仓库',
                dataIndex: 'warehouse',
                width: 90,
                render: (v) => (v === 'MAIN' ? '主仓' : v || '—'),
              },
              {
                title: '数量',
                dataIndex: 'totalQty',
                width: 100,
                align: 'right',
                render: (v) => Number(v),
              },
              {
                title: '金额（元）',
                dataIndex: 'totalAmount',
                width: 130,
                align: 'right',
                render: (v) => <Text strong className="pd-amount">{money(v)}</Text>,
              },
              {
                title: '状态',
                dataIndex: 'stockInStatus',
                width: 110,
                render: (v) => <Tag color={STOCK_IN_STATUS[v]?.color}>{STOCK_IN_STATUS[v]?.text || v}</Tag>,
              },
              {
                title: '确认',
                width: 140,
                render: (v, r) => (
                  <div>
                    <div>{r.confirmer?.realName || '—'}</div>
                    <div className="pd-doc-sub">{r.confirmedAt ? dayjs(r.confirmedAt).format('MM-DD HH:mm') : '待确认'}</div>
                  </div>
                ),
              },
              {
                title: '操作',
                width: 110,
                render: (v, r) =>
                  canConfirmStock && r.stockInStatus === 'DRAFT' ? (
                    <Popconfirm title="确认入库并增加库存？" okText="确认入库" onConfirm={() => runStockInConfirm(r)}>
                      <Button size="small" type="primary">
                        确认入库
                      </Button>
                    </Popconfirm>
                  ) : (
                    <Text type="secondary">—</Text>
                  ),
              },
            ]}
          />
        ) : (
          <Empty description="暂无入库单，IQC 合格后自动生成" />
        )}
      </Card>

      <Card
        className="pd-card"
        title={
          <Space>
            <ShoppingCartOutlined style={{ color: '#2f6bff' }} />
            <span>领料出库（{materialIssues.length}）</span>
            <Text type="secondary" style={{ fontSize: 12, fontWeight: 400 }}>
              按已发布 BOM 建单，仓库确认时校验结存
            </Text>
          </Space>
        }
        extra={
          canEditIssue ? (
            <Button type="primary" size="small" icon={<PlusOutlined />} onClick={openIssueCreate}>
              新建领料单
            </Button>
          ) : null
        }
      >
        {materialIssues.length ? (
          <Table
            rowKey="id"
            size="small"
            pagination={false}
            dataSource={materialIssues}
            expandable={{
              expandedRowRender: (row) => (
                <Table
                  rowKey="id"
                  size="small"
                  pagination={false}
                  dataSource={row.items || []}
                  columns={[
                    { title: '物料编码', dataIndex: 'materialCode', width: 130, render: (v) => v || '—' },
                    MATERIAL_NAME_COLUMN,
                    MATERIAL_SPEC_COLUMN,
                    {
                      title: 'BOM 需求',
                      dataIndex: 'requiredQty',
                      width: 110,
                      align: 'right',
                      render: (v, r) => `${Number(v)} ${r.unit || ''}`,
                    },
                    {
                      title: '领用数量',
                      dataIndex: 'issuedQty',
                      width: 110,
                      align: 'right',
                      render: (v, r) => `${Number(v)} ${r.unit || ''}`,
                    },
                    {
                      title: '金额',
                      dataIndex: 'amount',
                      width: 110,
                      align: 'right',
                      render: (v) => Number(v).toLocaleString('zh-CN', { minimumFractionDigits: 2 }),
                    },
                  ]}
                />
              ),
              rowExpandable: (row) => (row.items || []).length > 0,
            }}
            columns={[
              {
                title: '领料单号',
                dataIndex: 'issueCode',
                width: 220,
                render: (v, r) => (
                  <div>
                    <Text strong>{v}</Text>
                    <div className="pd-doc-sub">来源：{r.bom?.bomCode || '—'}</div>
                  </div>
                ),
              },
              {
                title: '类型',
                dataIndex: 'issueType',
                width: 90,
                render: (v) => (v === 'OTHER' ? '其他' : '生产领料'),
              },
              {
                title: '数量',
                dataIndex: 'totalQty',
                width: 100,
                align: 'right',
                render: (v) => Number(v),
              },
              {
                title: '状态',
                dataIndex: 'issueStatus',
                width: 120,
                render: (v) => <Tag color={MATERIAL_ISSUE_STATUS[v]?.color}>{MATERIAL_ISSUE_STATUS[v]?.text || v}</Tag>,
              },
              {
                title: '申请 / 发料',
                width: 170,
                render: (v, r) => (
                  <div>
                    <div>{r.requester?.realName || '—'}</div>
                    <div className="pd-doc-sub">
                      {r.confirmer?.realName ? `${r.confirmer.realName} · ${dayjs(r.confirmedAt).format('MM-DD HH:mm')}` : '待仓库确认'}
                    </div>
                  </div>
                ),
              },
              {
                title: '操作',
                width: 150,
                render: (v, r) => (
                  <Space size={6}>
                    {canConfirmIssue && r.issueStatus === 'DRAFT' ? (
                      <Popconfirm title="确认出库并扣减库存？" okText="确认出库" onConfirm={() => runIssueConfirm(r)}>
                        <Button size="small" type="primary">
                          确认出库
                        </Button>
                      </Popconfirm>
                    ) : null}
                    {canEditIssue && r.issueStatus === 'DRAFT' ? (
                      <Popconfirm title="取消该领料单？" okText="取消" onConfirm={() => runIssueCancel(r)}>
                        <Button size="small" danger>
                          取消
                        </Button>
                      </Popconfirm>
                    ) : null}
                    {r.issueStatus !== 'DRAFT' ? <Text type="secondary">—</Text> : null}
                  </Space>
                ),
              },
            ]}
          />
        ) : (
          <Empty description="暂无领料单，可基于已发布 BOM 新建" />
        )}
      </Card>

      <Card
        className="pd-card"
        title={
          <Space>
            <ShopOutlined style={{ color: '#7c3aed' }} />
            <span>库存结存（{inventory.length}）</span>
            <Text type="secondary" style={{ fontSize: 12, fontWeight: 400 }}>
              已入库 - 已领用，按物料编码汇总
            </Text>
          </Space>
        }
      >
        {inventory.length ? (
          <Table
            rowKey={(r) => `${r.materialCode}-${r.specModel}`}
            size="small"
            pagination={false}
            dataSource={inventory}
            columns={[
              { title: '物料编码', dataIndex: 'materialCode', width: 140, render: (v) => v || '—' },
              MATERIAL_NAME_COLUMN,
              MATERIAL_SPEC_COLUMN,
              {
                title: '累计入库',
                dataIndex: 'inQty',
                width: 110,
                align: 'right',
                render: (v, r) => `${Number(v)} ${r.unit || ''}`,
              },
              {
                title: '累计领用',
                dataIndex: 'outQty',
                width: 110,
                align: 'right',
                render: (v, r) => `${Number(v)} ${r.unit || ''}`,
              },
              {
                title: '当前结存',
                dataIndex: 'balanceQty',
                width: 110,
                align: 'right',
                render: (v, r) => (
                  <Text strong type={Number(v) > 0 ? 'success' : Number(v) < 0 ? 'danger' : 'secondary'}>
                    {Number(v)} {r.unit || ''}
                  </Text>
                ),
              },
            ]}
          />
        ) : (
          <Empty description="暂无库存记录，入库确认后生成" />
        )}
      </Card>
    </>
  )

  const productionTab = (
    <>
      <Card
        className="pd-card"
        title={
          <Space>
            <ExperimentOutlined />
            <span>生产执行（{executions.length}）</span>
          </Space>
        }
        extra="通知单下发 → 装配 → 调试 → OQC → 出货"
      >
        {executions.length ? (
          <Table
            rowKey="id"
            size="small"
            pagination={false}
            dataSource={executions}
            columns={[
              {
                title: '执行单号',
                dataIndex: 'executionCode',
                width: 240,
                render: (v, r) => (
                  <div>
                    <Text strong>{v}</Text>
                    <div className="pd-doc-sub">来源：{r.notice?.noticeNo || '—'}</div>
                  </div>
                ),
              },
              {
                title: '装配',
                width: 150,
                render: (v, r) => (
                  <div>
                    <div>{shortRange(r.assemblyStartDate, r.assemblyEndDate)}</div>
                    <div className="pd-doc-sub">负责人：{r.assemblyOwner?.realName || '—'}</div>
                  </div>
                ),
              },
              {
                title: '调试',
                width: 160,
                render: (v, r) => (
                  <div>
                    <div>{shortRange(r.debugStartDate, r.debugEndDate)}</div>
                    <div className="pd-doc-sub">
                      {r.debugResult === 'PASS' ? '调试通过' : r.debugResult === 'FAIL' ? `未通过 · 问题 ${r.issueCount || 0}` : '待调试'}
                    </div>
                  </div>
                ),
              },
              {
                title: '数量',
                dataIndex: 'assemblyQty',
                width: 80,
                align: 'right',
                render: (v) => `${Number(v)} 套`,
              },
              {
                title: '状态',
                dataIndex: 'productionStatus',
                width: 100,
                render: (v) => <Tag color={PRODUCTION_STATUS[v]?.color}>{PRODUCTION_STATUS[v]?.text || v}</Tag>,
              },
              {
                title: '调试负责人',
                dataIndex: ['debugOwner', 'realName'],
                width: 110,
                render: (v) => v || '—',
              },
              {
                title: '操作',
                width: 190,
                render: (v, r) => {
                  if (r.productionStatus === 'WAITING') {
                    return canAssemble ? (
                      <Button type="primary" size="small" onClick={() => runExecutionAction(r, 'start_assembly')}>
                        开始装配
                      </Button>
                    ) : (
                      <Text type="secondary">待装配</Text>
                    )
                  }
                  if (r.productionStatus === 'ASSEMBLING') {
                    return canAssemble ? (
                      <Button type="primary" size="small" onClick={() => runExecutionAction(r, 'finish_assembly')}>
                        完成装配
                      </Button>
                    ) : (
                      <Text type="secondary">装配中</Text>
                    )
                  }
                  if (r.productionStatus === 'DEBUGGING') {
                    return canAssemble ? (
                      <Space size={4} wrap>
                        <Button type="primary" size="small" onClick={() => runExecutionAction(r, 'pass_debug')}>
                          调试通过
                        </Button>
                        <Popconfirm
                          title="确认调试未通过？系统会累加调试问题数并继续整改。"
                          okText="确认"
                          cancelText="取消"
                          onConfirm={() => runExecutionAction(r, 'fail_debug')}
                        >
                          <Button size="small" danger>
                            不通过
                          </Button>
                        </Popconfirm>
                      </Space>
                    ) : (
                      <Text type="secondary">调试中</Text>
                    )
                  }
                  return <Text type="secondary">—</Text>
                },
              },
            ]}
          />
        ) : (
          <Empty image={Empty.PRESENTED_IMAGE_SIMPLE} description="生产通知单下发后自动生成执行单" className="pd-empty" />
        )}
      </Card>

      <Card
        className="pd-card"
        style={{ marginTop: 16 }}
        title={
          <Space>
            <SafetyCertificateOutlined />
            <span>OQC 出货检验（{oqcInspections.length}）</span>
          </Space>
        }
        extra="调试通过自动生成，合格或让步接收后转待出货"
      >
        {oqcInspections.length ? (
          <Table
            rowKey="id"
            size="small"
            pagination={false}
            dataSource={oqcInspections}
            columns={[
              {
                title: 'OQC 单号',
                dataIndex: 'oqcCode',
                width: 240,
                render: (v, r) => (
                  <div>
                    <Text strong>{v}</Text>
                    <div className="pd-doc-sub">来源：{r.execution?.executionCode || '—'}</div>
                  </div>
                ),
              },
              {
                title: '送检 / 合格 / NG',
                width: 150,
                render: (v, r) => (
                  <span>
                    {Number(r.inspectionQty)} / {Number(r.passQty)} /{' '}
                    <Text type={Number(r.ngQty) > 0 ? 'danger' : 'secondary'}>{Number(r.ngQty)}</Text>
                  </span>
                ),
              },
              {
                title: '状态',
                dataIndex: 'oqcStatus',
                width: 100,
                render: (v) => <Tag color={OQC_STATUS[v]?.color}>{OQC_STATUS[v]?.text || v}</Tag>,
              },
              {
                title: '检验人 / 时间',
                width: 150,
                render: (v, r) => (
                  <div>
                    <div>{r.inspector?.realName || '—'}</div>
                    <div className="pd-doc-sub">
                      {r.inspectedAt ? dayjs(r.inspectedAt).format('MM-DD HH:mm') : '待检验'}
                    </div>
                  </div>
                ),
              },
              {
                title: '出货单',
                dataIndex: ['shipment', 'shipmentCode'],
                width: 220,
                render: (v, r) =>
                  v ? (
                    <div>
                      <div>{v}</div>
                      <div className="pd-doc-sub">{SHIPMENT_STATUS[r.shipment?.shipmentStatus]?.text || ''}</div>
                    </div>
                  ) : (
                    '—'
                  ),
              },
              {
                title: '操作',
                width: 110,
                render: (v, r) =>
                  r.oqcStatus === 'PENDING' && canOqc ? (
                    <Button type="primary" size="small" onClick={() => openOqc(r)}>
                      检验判定
                    </Button>
                  ) : (
                    <Text type="secondary">—</Text>
                  ),
              },
            ]}
          />
        ) : (
          <Empty image={Empty.PRESENTED_IMAGE_SIMPLE} description="调试通过后生成 OQC 待检单" className="pd-empty" />
        )}
      </Card>

      <Card
        className="pd-card"
        style={{ marginTop: 16 }}
        title={
          <Space>
            <InboxOutlined />
            <span>出货（{shipments.length}）</span>
          </Space>
        }
        extra="OQC 合格生成，确认出货后回写通知单完成"
      >
        {shipments.length ? (
          <Table
            rowKey="id"
            size="small"
            pagination={false}
            dataSource={shipments}
            columns={[
              {
                title: '出货单号',
                dataIndex: 'shipmentCode',
                width: 230,
                render: (v, r) => (
                  <div>
                    <Text strong>{v}</Text>
                    <div className="pd-doc-sub">来源：{r.oqc?.oqcCode || '—'}</div>
                  </div>
                ),
              },
              {
                title: '数量 / 包装',
                width: 130,
                render: (v, r) => `${Number(r.packingQty)} 套 · ${Number(r.packageCount)} 件`,
              },
              {
                title: '毛重',
                dataIndex: 'grossWeight',
                width: 90,
                align: 'right',
                render: (v) => (v ? `${Number(v)} kg` : '—'),
              },
              {
                title: 'ETD / 实际',
                width: 150,
                render: (v, r) => (
                  <div>
                    <div>{r.etd ? dayjs(r.etd).format('YYYY-MM-DD') : '—'}</div>
                    <div className="pd-doc-sub">{r.shipDate ? `实际 ${dayjs(r.shipDate).format('MM-DD')}` : '待出货'}</div>
                  </div>
                ),
              },
              {
                title: '承运 / 运单',
                width: 150,
                render: (v, r) => (
                  <div>
                    <div>{r.carrier || '—'}</div>
                    <div className="pd-doc-sub">{r.trackingNo || '—'}</div>
                  </div>
                ),
              },
              {
                title: '状态',
                dataIndex: 'shipmentStatus',
                width: 100,
                render: (v) => <Tag color={SHIPMENT_STATUS[v]?.color}>{SHIPMENT_STATUS[v]?.text || v}</Tag>,
              },
              {
                title: '操作',
                width: 150,
                render: (v, r) =>
                  r.shipmentStatus === 'DRAFT' && canShip ? (
                    <Space size={4}>
                      <Button type="primary" size="small" onClick={() => openShipment(r)}>
                        确认出货
                      </Button>
                      <Popconfirm title="确认取消该出货单？" okText="取消" cancelText="返回" onConfirm={() => runShipmentCancel(r)}>
                        <Button size="small" danger type="text">
                          取消
                        </Button>
                      </Popconfirm>
                    </Space>
                  ) : (
                    <Text type="secondary">—</Text>
                  ),
              },
            ]}
          />
        ) : (
          <Empty image={Empty.PRESENTED_IMAGE_SIMPLE} description="OQC 合格后生成待出货单" className="pd-empty" />
        )}
      </Card>
    </>
  )

  const deliveryTab = (
    <>
      <Card
        className="pd-card"
        title={
          <Space>
            <GlobalOutlined />
            <span>报关单证（{customsDeclarations.length}）</span>
          </Space>
        }
        extra="出货单生成 → 关务备单 → 递交 → 海关放行"
      >
        {customsDeclarations.length ? (
          <Table
            rowKey="id"
            size="small"
            pagination={false}
            dataSource={customsDeclarations}
            expandable={{
              expandedRowRender: (record) => {
                const documents = record.documents || []
                return (
                  <div style={{ padding: '4px 8px 8px' }}>
                    <Text type="secondary" style={{ display: 'block', marginBottom: 8 }}>
                      单证清单（{documents.filter((d) => ['READY', 'WAIVED'].includes(d.docStatus)).length}/{documents.length} 项就绪或免交）
                    </Text>
                    <Table
                      rowKey="id"
                      size="small"
                      pagination={false}
                      dataSource={documents}
                      columns={[
                        {
                          title: '单证类型',
                          dataIndex: 'docName',
                          width: 150,
                          render: (v, d) => (
                            <div>
                              <div>{v}</div>
                              <div className="pd-doc-sub">{d.docType}</div>
                            </div>
                          ),
                        },
                        { title: '单证编号', dataIndex: 'docNo', width: 200, render: (v) => v || '—' },
                        {
                          title: '状态',
                          dataIndex: 'docStatus',
                          width: 100,
                          render: (v) => <Tag color={CUSTOMS_DOC_STATUS[v]?.color}>{CUSTOMS_DOC_STATUS[v]?.text || v}</Tag>,
                        },
                        {
                          title: '确认人 / 时间',
                          width: 150,
                          render: (v, d) => (
                            <div>
                              <div>{d.readyUser?.realName || '—'}</div>
                              <div className="pd-doc-sub">{d.readyAt ? dayjs(d.readyAt).format('MM-DD HH:mm') : '待准备'}</div>
                            </div>
                          ),
                        },
                        {
                          title: '操作',
                          width: 210,
                          render: (v, d) =>
                            record.customsStatus === 'DRAFT' && canCustoms ? (
                              <Space size={4} wrap>
                                {d.docStatus === 'PENDING' ? (
                                  <Button type="link" size="small" onClick={() => runDocumentStatus(record, d, 'READY')}>
                                    标记就绪
                                  </Button>
                                ) : null}
                                {d.docStatus === 'READY' ? (
                                  <Button type="link" size="small" onClick={() => runDocumentStatus(record, d, 'PENDING')}>
                                    置为待补
                                  </Button>
                                ) : null}
                                {d.docStatus !== 'WAIVED' ? (
                                  <Button type="link" size="small" onClick={() => runDocumentStatus(record, d, 'WAIVED')}>
                                    免交
                                  </Button>
                                ) : (
                                  <Button type="link" size="small" onClick={() => runDocumentStatus(record, d, 'PENDING')}>
                                    恢复
                                  </Button>
                                )}
                              </Space>
                            ) : (
                              <Text type="secondary">—</Text>
                            ),
                        },
                      ]}
                    />
                  </div>
                )
              },
            }}
            columns={[
              {
                title: '报关单号',
                dataIndex: 'declarationCode',
                width: 235,
                render: (v, r) => (
                  <div>
                    <Text strong>{v}</Text>
                    <div className="pd-doc-sub">来源：{r.shipment?.shipmentCode || '—'}</div>
                  </div>
                ),
              },
              {
                title: '报关类型 / 口岸',
                width: 150,
                render: (v, r) => (
                  <div>
                    <div>{CUSTOMS_TYPE[r.customsType] || r.customsType}</div>
                    <div className="pd-doc-sub">{r.portName || '待填写口岸'}</div>
                  </div>
                ),
              },
              {
                title: '发票 / 申报金额',
                width: 170,
                render: (v, r) => (
                  <div>
                    <div>{r.invoiceNo || '—'}</div>
                    <div className="pd-doc-sub">
                      {r.currency || 'CNY'} {Number(r.amount || 0).toLocaleString('zh-CN', { minimumFractionDigits: 2 })}
                    </div>
                  </div>
                ),
              },
              {
                title: '单证进度',
                width: 100,
                align: 'center',
                render: (v, r) => {
                  const docs = r.documents || []
                  const ready = docs.filter((d) => ['READY', 'WAIVED'].includes(d.docStatus)).length
                  return (
                    <Text type={ready === docs.length ? 'success' : 'warning'}>
                      {ready} / {docs.length}
                    </Text>
                  )
                },
              },
              {
                title: '状态',
                dataIndex: 'customsStatus',
                width: 100,
                render: (v) => <Tag color={CUSTOMS_STATUS[v]?.color}>{CUSTOMS_STATUS[v]?.text || v}</Tag>,
              },
              {
                title: '递交 / 放行',
                width: 140,
                render: (v, r) => (
                  <div>
                    <div>{r.declarationDate ? dayjs(r.declarationDate).format('MM-DD') : '待递交'}</div>
                    <div className="pd-doc-sub">{r.releaseDate ? `放行 ${dayjs(r.releaseDate).format('MM-DD')}` : '待放行'}</div>
                  </div>
                ),
              },
              {
                title: '操作',
                width: 230,
                render: (v, r) => {
                  if (!canCustoms) return <Text type="secondary">—</Text>
                  const docs = r.documents || []
                  const allReady = docs.length > 0 && docs.every((d) => ['READY', 'WAIVED'].includes(d.docStatus))
                  if (r.customsStatus === 'DRAFT') {
                    return (
                      <Space size={4} wrap>
                        <Button size="small" onClick={() => openCustoms(r)}>
                          编辑
                        </Button>
                        <Popconfirm
                          title="确认提交报关？提交后单证清单将锁定。"
                          okText="提交"
                          cancelText="取消"
                          disabled={!allReady}
                          onConfirm={() => runCustomsSubmit(r)}
                        >
                          <Button type="primary" size="small" disabled={!allReady}>
                            提交报关
                          </Button>
                        </Popconfirm>
                        <Popconfirm
                          title="确认该批货物无需报关？"
                          okText="确认"
                          cancelText="取消"
                          onConfirm={() => runCustomsExempt(r)}
                        >
                          <Button type="text" size="small">
                            无需报关
                          </Button>
                        </Popconfirm>
                      </Space>
                    )
                  }
                  if (r.customsStatus === 'SUBMITTED') {
                    return (
                      <Popconfirm
                        title="确认海关已放行？若出货已完成，将生成客户签收待办。"
                        okText="放行"
                        cancelText="取消"
                        onConfirm={() => runCustomsRelease(r)}
                      >
                        <Button type="primary" size="small">
                          确认放行
                        </Button>
                      </Popconfirm>
                    )
                  }
                  return <Text type="secondary">—</Text>
                },
              },
            ]}
          />
        ) : (
          <Empty image={Empty.PRESENTED_IMAGE_SIMPLE} description="出货单生成后自动建立报关单" className="pd-empty" />
        )}
      </Card>

      <Card
        className="pd-card"
        style={{ marginTop: 16 }}
        title={
          <Space>
            <CheckCircleFilled />
            <span>客户签收（{customerAcceptances.length}）</span>
          </Space>
        }
        extra="报关放行且出货完成 → 客户签收 → 交付闭环"
      >
        {customerAcceptances.length ? (
          <Table
            rowKey="id"
            size="small"
            pagination={false}
            dataSource={customerAcceptances}
            columns={[
              {
                title: '签收单号',
                dataIndex: 'acceptanceCode',
                width: 220,
                render: (v, r) => (
                  <div>
                    <Text strong>{v}</Text>
                    <div className="pd-doc-sub">来源：{r.shipment?.shipmentCode || '—'}</div>
                  </div>
                ),
              },
              {
                title: '客户签收人',
                width: 160,
                render: (v, r) => (
                  <div>
                    <div>{r.signerName || '待签收'}</div>
                    <div className="pd-doc-sub">{r.signerTitle || '—'}</div>
                  </div>
                ),
              },
              {
                title: '到货 / 签收',
                width: 150,
                render: (v, r) => (
                  <div>
                    <div>{r.arrivalDate ? `到货 ${dayjs(r.arrivalDate).format('MM-DD')}` : '待到货'}</div>
                    <div className="pd-doc-sub">{r.signDate ? `签收 ${dayjs(r.signDate).format('MM-DD')}` : '待签收'}</div>
                  </div>
                ),
              },
              {
                title: '数量 / 问题',
                width: 110,
                render: (v, r) => (
                  <div>
                    <div>{Number(r.acceptedQty)} 套</div>
                    <div className="pd-doc-sub">{Number(r.issueCount || 0)} 项遗留问题</div>
                  </div>
                ),
              },
              {
                title: '状态',
                dataIndex: 'acceptanceStatus',
                width: 110,
                render: (v) => <Tag color={ACCEPTANCE_STATUS[v]?.color}>{ACCEPTANCE_STATUS[v]?.text || v}</Tag>,
              },
              {
                title: '签收说明',
                dataIndex: 'remark',
                ellipsis: true,
                render: (v) => v || '—',
              },
              {
                title: '操作',
                width: 100,
                render: (v, r) =>
                  r.acceptanceStatus === 'PENDING' && canAccept ? (
                    <Button type="primary" size="small" onClick={() => openAcceptance(r)}>
                      登记签收
                    </Button>
                  ) : (
                    <Text type="secondary">—</Text>
                  ),
              },
            ]}
          />
        ) : (
          <Empty image={Empty.PRESENTED_IMAGE_SIMPLE} description="报关放行且出货完成后生成客户签收待办" className="pd-empty" />
        )}
      </Card>
    </>
  )

  const arrivalTab = (
    <>
      <Card
        className="pd-card"
        title={
          <Space>
            <InboxOutlined />
            <span>到货现场调试（{arrivalRecords.length}）</span>
          </Space>
        }
        extra="出货确认自动建单 → 到货开箱 → 现场调试 → 调试完成"
      >
        {arrivalRecords.length ? (
          <Table
            rowKey="id"
            size="small"
            pagination={false}
            scroll={{ x: 1120 }}
            dataSource={arrivalRecords}
            columns={[
              {
                title: '到货单号',
                dataIndex: 'arrivalCode',
                width: 235,
                render: (v, r) => (
                  <div>
                    <Text strong>{v}</Text>
                    <div className="pd-doc-sub">来源：{r.shipment?.shipmentCode || '—'}</div>
                  </div>
                ),
              },
              {
                title: '到货日期 / 数量',
                width: 120,
                render: (v, r) => (
                  <div>
                    <div>{r.arrivalDate ? dayjs(r.arrivalDate).format('MM-DD') : '待到货'}</div>
                    <div className="pd-doc-sub">{Number(r.arrivalQty || 0)} 套</div>
                  </div>
                ),
              },
              {
                title: '现场负责人',
                width: 100,
                render: (v, r) => r.siteOwner?.realName || '—',
              },
              {
                title: '开箱 / 调试',
                width: 130,
                render: (v, r) => (
                  <Space size={4} wrap>
                    <Tag color={CHECK_RESULT[r.checkResult]?.color}>{CHECK_RESULT[r.checkResult]?.text || r.checkResult}</Tag>
                    <Tag color={DEBUG_RESULT[r.debugResult]?.color}>{DEBUG_RESULT[r.debugResult]?.text || r.debugResult}</Tag>
                  </Space>
                ),
              },
              {
                title: '调试周期',
                width: 130,
                render: (v, r) => (
                  <div>
                    <div>{r.debugStartDate ? dayjs(r.debugStartDate).format('MM-DD') : '未开始'}</div>
                    <div className="pd-doc-sub">{r.debugEndDate ? `完成 ${dayjs(r.debugEndDate).format('MM-DD')}` : '进行中 / 待调试'}</div>
                  </div>
                ),
              },
              {
                title: '问题 / 报告',
                width: 110,
                render: (v, r) => (
                  <div>
                    <div>{Number(r.issueCount || 0)} 项遗留</div>
                    <div className="pd-doc-sub">{r.reportNo || '—'}</div>
                  </div>
                ),
              },
              {
                title: '状态',
                dataIndex: 'arrivalStatus',
                width: 110,
                render: (v) => <Tag color={ARRIVAL_STATUS[v]?.color}>{ARRIVAL_STATUS[v]?.text || v}</Tag>,
              },
              {
                title: '操作',
                width: 120,
                render: (v, r) => {
                  if (!canArrival) return <Text type="secondary">—</Text>
                  if (['PENDING', 'EXCEPTION'].includes(r.arrivalStatus) && !r.debugStartDate) {
                    return (
                      <Button type="primary" size="small" onClick={() => openArrival(r, 'arrive')}>
                        登记到货
                      </Button>
                    )
                  }
                  if (r.arrivalStatus === 'ARRIVED') {
                    return (
                      <Button type="primary" size="small" onClick={() => openArrival(r, 'start_debug')}>
                        开始调试
                      </Button>
                    )
                  }
                  if (r.arrivalStatus === 'DEBUGGING') {
                    return (
                      <Button type="primary" size="small" onClick={() => openArrival(r, 'finish_debug')}>
                        登记调试结果
                      </Button>
                    )
                  }
                  if (r.arrivalStatus === 'EXCEPTION') {
                    return (
                      <Button size="small" onClick={() => openArrival(r, 'start_debug')}>
                        继续调试
                      </Button>
                    )
                  }
                  return <Text type="secondary">—</Text>
                },
              },
            ]}
          />
        ) : (
          <Empty image={Empty.PRESENTED_IMAGE_SIMPLE} description="出货确认后自动生成到货调试记录" className="pd-empty" />
        )}
      </Card>

      <Card
        className="pd-card"
        style={{ marginTop: 16 }}
        title={
          <Space>
            <SafetyCertificateOutlined />
            <span>正式验收批次（{acceptanceBatches.length}）</span>
          </Space>
        }
        extra={
          canBatch ? (
            <Button type="primary" size="small" icon={<PlusOutlined />} onClick={openBatchCreate}>
              新建验收批次
            </Button>
          ) : (
            '预验收 / 终验收 / 整改验收，可多批次'
          )
        }
      >
        {acceptanceBatches.length ? (
          <Table
            rowKey="id"
            size="small"
            pagination={false}
            scroll={{ x: 1180 }}
            dataSource={acceptanceBatches}
            columns={[
              {
                title: '批次号',
                dataIndex: 'batchCode',
                width: 220,
                render: (v, r) => (
                  <div>
                    <Text strong>{v}</Text>
                    <div className="pd-doc-sub">来源：{r.shipment?.shipmentCode || '—'}</div>
                  </div>
                ),
              },
              {
                title: '类型',
                dataIndex: 'batchType',
                width: 90,
                render: (v) => <Tag color={v === 'FINAL' ? 'blue' : v === 'PRE' ? 'cyan' : 'orange'}>{ACCEPTANCE_BATCH_TYPE[v] || v}</Tag>,
              },
              {
                title: '计划 / 实际',
                width: 125,
                render: (v, r) => (
                  <div>
                    <div>{r.plannedDate ? dayjs(r.plannedDate).format('MM-DD') : '待排期'}</div>
                    <div className="pd-doc-sub">{r.actualDate ? `实际 ${dayjs(r.actualDate).format('MM-DD')}` : '待验收'}</div>
                  </div>
                ),
              },
              {
                title: '数量',
                width: 70,
                render: (v, r) => `${Number(r.acceptanceQty || 0)} 套`,
              },
              {
                title: '客户验收人',
                width: 120,
                render: (v, r) => (
                  <div>
                    <div>{r.customerSigner || '待验收'}</div>
                    <div className="pd-doc-sub">{r.customerTitle || '—'}</div>
                  </div>
                ),
              },
              {
                title: '结果 / 问题',
                width: 110,
                render: (v, r) => (
                  <div>
                    <div>{r.batchStatus === 'FAILED' ? '需整改' : r.batchStatus === 'PASSED' ? '已通过' : '待登记'}</div>
                    <div className="pd-doc-sub">{Number(r.issueCount || 0)} 项问题</div>
                  </div>
                ),
              },
              {
                title: '报告 / 结论',
                width: 220,
                ellipsis: true,
                render: (v, r) => (
                  <div>
                    <div>{r.reportNo || '—'}</div>
                    <div className="pd-doc-sub">{r.resultSummary || '—'}</div>
                  </div>
                ),
              },
              {
                title: '状态',
                dataIndex: 'batchStatus',
                width: 110,
                render: (v) => <Tag color={ACCEPTANCE_BATCH_STATUS[v]?.color}>{ACCEPTANCE_BATCH_STATUS[v]?.text || v}</Tag>,
              },
              {
                title: '操作',
                width: 175,
                render: (v, r) =>
                  canBatch && r.batchStatus === 'PENDING' ? (
                    <Space size={4} wrap>
                      <Button type="primary" size="small" onClick={() => openBatchConfirm(r)}>
                        登记结果
                      </Button>
                      <Button size="small" onClick={() => openBatchEdit(r)}>
                        编辑
                      </Button>
                      <Popconfirm title="确认取消该验收批次？" okText="取消批次" cancelText="返回" onConfirm={() => runBatchCancel(r)}>
                        <Button type="text" size="small">
                          取消
                        </Button>
                      </Popconfirm>
                    </Space>
                  ) : (
                    <Text type="secondary">—</Text>
                  ),
              },
            ]}
          />
        ) : (
          <Empty image={Empty.PRESENTED_IMAGE_SIMPLE} description="出货后可建立预验收 / 终验收批次" className="pd-empty" />
        )}
      </Card>
    </>
  )

  const financeTab = (
    <>
      <div className="pd-fin-grid">
        {[
          { label: '合同金额', value: financeSummary?.contractAmount, tone: '#2f6bff' },
          { label: '已开票', value: financeSummary?.issuedAmount, tone: '#16b364' },
          { label: '已回款', value: financeSummary?.receivedAmount, tone: '#13a8a8' },
          { label: '未开票', value: financeSummary?.uninvoicedAmount, tone: '#f79009' },
          { label: '未回款', value: financeSummary?.outstandingAmount, tone: '#d92d20' },
        ].map((item) => (
          <div className="pd-fin-card" key={item.label}>
            <div className="pd-fin-label">{item.label}</div>
            <div className="pd-fin-value" style={{ color: item.tone }}>
              {moneyText(item.value)}
            </div>
            <div className="pd-fin-sub">
              {item.label === '已回款' ? `回款率 ${financeSummary?.receivedRate ?? 0}%` : `合同币种 ${financeSummary?.currency || 'CNY'}`}
            </div>
          </div>
        ))}
      </div>

      <Card
        className="pd-card"
        style={{ marginTop: 16 }}
        title={
          <Space>
            <FileTextOutlined />
            <span>开票记录（{invoices.length}）</span>
          </Space>
        }
        extra={
          canInvoice ? (
            <Button type="primary" size="small" icon={<PlusOutlined />} onClick={openInvoiceCreate}>
              新建开票
            </Button>
          ) : (
            '按验收批次开票，累计不超过合同金额'
          )
        }
      >
        {invoices.length ? (
          <Table
            rowKey="id"
            size="small"
            pagination={false}
            scroll={{ x: 1200 }}
            dataSource={invoices}
            columns={[
              {
                title: '发票编号',
                width: 220,
                render: (v, r) => (
                  <div>
                    <Text strong>{r.invoiceCode}</Text>
                    <div className="pd-doc-sub">税务号：{r.invoiceNo || '待开票'}</div>
                  </div>
                ),
              },
              {
                title: '类型 / 来源批次',
                width: 180,
                render: (v, r) => (
                  <div>
                    <div>{INVOICE_TYPE[r.invoiceType] || r.invoiceType}</div>
                    <div className="pd-doc-sub">{r.batch?.batchCode || '未关联验收批次'}</div>
                  </div>
                ),
              },
              {
                title: '含税金额',
                width: 140,
                render: (v, r) => (
                  <div>
                    <div>{moneyText(r.amount)}</div>
                    <div className="pd-doc-sub">税率 {Number(r.taxRate)}%</div>
                  </div>
                ),
              },
              {
                title: '不含税 / 税额',
                width: 155,
                render: (v, r) => (
                  <div>
                    <div>{moneyText(r.netAmount)}</div>
                    <div className="pd-doc-sub">税额 {moneyText(r.taxAmount)}</div>
                  </div>
                ),
              },
              {
                title: '开票日期 / 开票人',
                width: 130,
                render: (v, r) => (
                  <div>
                    <div>{r.invoiceDate ? dayjs(r.invoiceDate).format('MM-DD') : '未开票'}</div>
                    <div className="pd-doc-sub">{r.issuer?.realName || '—'}</div>
                  </div>
                ),
              },
              {
                title: '已回款',
                width: 120,
                render: (v, r) => {
                  const sum = (r.receipts || []).reduce((s, it) => s + Number(it.amount || 0), 0)
                  return (
                    <div>
                      <div>{moneyText(sum)}</div>
                      <div className="pd-doc-sub">{(r.receipts || []).length} 笔</div>
                    </div>
                  )
                },
              },
              {
                title: '状态',
                dataIndex: 'invoiceStatus',
                width: 100,
                render: (v) => <Tag color={INVOICE_STATUS[v]?.color}>{INVOICE_STATUS[v]?.text || v}</Tag>,
              },
              {
                title: '操作',
                width: 185,
                render: (v, r) => {
                  if (!canInvoice) return <Text type="secondary">—</Text>
                  if (r.invoiceStatus === 'DRAFT') {
                    return (
                      <Space size={4} wrap>
                        <Button size="small" onClick={() => openInvoiceEdit(r)}>
                          编辑
                        </Button>
                        <Button type="primary" size="small" onClick={() => openIssueInvoice(r)}>
                          确认开票
                        </Button>
                        <Popconfirm title="确认取消该开票申请？" okText="取消申请" cancelText="返回" onConfirm={() => runInvoiceCancel(r)}>
                          <Button type="text" size="small">
                            取消
                          </Button>
                        </Popconfirm>
                      </Space>
                    )
                  }
                  if (r.invoiceStatus === 'ISSUED' && canPayment) {
                    return (
                      <Button size="small" onClick={() => openReceiptCreate(r)}>
                        登记回款
                      </Button>
                    )
                  }
                  return <Text type="secondary">—</Text>
                },
              },
            ]}
          />
        ) : (
          <Empty image={Empty.PRESENTED_IMAGE_SIMPLE} description="项目还没有开票记录" className="pd-empty" />
        )}
      </Card>

      <Card
        className="pd-card"
        style={{ marginTop: 16 }}
        title={
          <Space>
            <CheckCircleFilled />
            <span>回款记录（{paymentReceipts.length}）</span>
          </Space>
        }
        extra={
          canPayment ? (
            <Button type="primary" size="small" icon={<PlusOutlined />} onClick={() => openReceiptCreate()}>
              登记回款
            </Button>
          ) : (
            '预收 / 进度 / 尾款，取消为逻辑冲销'
          )
        }
      >
        {paymentReceipts.length ? (
          <Table
            rowKey="id"
            size="small"
            pagination={false}
            scroll={{ x: 1050 }}
            dataSource={paymentReceipts}
            columns={[
              {
                title: '回款单号',
                dataIndex: 'receiptCode',
                width: 190,
                render: (v, r) => (
                  <div>
                    <Text strong>{v}</Text>
                    <div className="pd-doc-sub">来源：{r.invoice?.invoiceCode || '预收款'}</div>
                  </div>
                ),
              },
              {
                title: '回款类型 / 方式',
                width: 150,
                render: (v, r) => (
                  <div>
                    <div>{PAYMENT_TYPE[r.receiptType] || r.receiptType}</div>
                    <div className="pd-doc-sub">{PAYMENT_METHOD[r.paymentMethod] || r.paymentMethod}</div>
                  </div>
                ),
              },
              {
                title: '金额 / 到账日期',
                width: 160,
                render: (v, r) => (
                  <div>
                    <div>{moneyText(r.amount)}</div>
                    <div className="pd-doc-sub">{r.receivedDate ? dayjs(r.receivedDate).format('YYYY-MM-DD') : '—'}</div>
                  </div>
                ),
              },
              {
                title: '银行流水 / 登记人',
                width: 180,
                render: (v, r) => (
                  <div>
                    <div>{r.bankRef || '—'}</div>
                    <div className="pd-doc-sub">{r.recorder?.realName || '—'} · {r.recordedAt ? dayjs(r.recordedAt).format('MM-DD HH:mm') : '—'}</div>
                  </div>
                ),
              },
              {
                title: '状态',
                dataIndex: 'receiptStatus',
                width: 100,
                render: (v) => <Tag color={PAYMENT_STATUS[v]?.color}>{PAYMENT_STATUS[v]?.text || v}</Tag>,
              },
              {
                title: '备注',
                dataIndex: 'remark',
                ellipsis: true,
                render: (v) => v || '—',
              },
              {
                title: '操作',
                width: 90,
                render: (v, r) =>
                  canPayment && r.receiptStatus === 'CONFIRMED' ? (
                    <Popconfirm title="确认冲销该笔回款？" okText="冲销" cancelText="返回" onConfirm={() => runReceiptCancel(r)}>
                      <Button type="text" size="small" danger>
                        取消
                      </Button>
                    </Popconfirm>
                  ) : (
                    <Text type="secondary">—</Text>
                  ),
              },
            ]}
          />
        ) : (
          <Empty image={Empty.PRESENTED_IMAGE_SIMPLE} description="项目还没有回款记录" className="pd-empty" />
        )}
      </Card>
    </>
  )

  const membersTab = (
    <Card
      className="pd-card"
      title={`项目成员（${members.length}）`}
      extra={
        canManageMembers ? (
          <Button type="primary" icon={<PlusOutlined />} onClick={() => openMemberModal()}>
            添加成员
          </Button>
        ) : null
      }
    >
      <Table
        rowKey="id"
        size="middle"
        pagination={false}
        dataSource={members}
        columns={[
          {
            title: '成员',
            dataIndex: ['user', 'realName'],
            render: (v, r) => (
              <Space>
                <Avatar size={26} style={{ background: '#2f6bff', fontSize: 12 }}>
                  {(v || '—').slice(0, 1)}
                </Avatar>
                <span>{v || '—'}</span>
                {r.isLead ? <Tag color="blue">负责人</Tag> : null}
              </Space>
            ),
          },
          { title: '项目角色', dataIndex: ['role', 'roleName'], width: 140, render: (v) => v || '—' },
          { title: '职责', dataIndex: 'memberDuty', ellipsis: true, render: (v) => v || '—' },
          {
            title: '加入时间',
            dataIndex: 'joinedAt',
            width: 120,
            render: (v) => (v ? dayjs(v).format('YYYY-MM-DD') : '—'),
          },
          { title: '联系电话', dataIndex: ['user', 'phone'], width: 140, render: (v) => v || '—' },
          canManageMembers
            ? {
                title: '操作',
                key: 'action',
                width: 112,
                render: (_, member) => (
                  <Space size={4}>
                    <a onClick={() => openMemberModal(member)}>编辑</a>
                    <Popconfirm
                      title="移除项目成员"
                      description={
                        member.isLead
                          ? '该成员为项目负责人，移除后负责人字段会同步清空。'
                          : '移除后该成员不再出现在项目成员列表。'
                      }
                      okText="移除"
                      okButtonProps={{ danger: true }}
                      onConfirm={() => removeMember(member)}
                    >
                      <a style={{ color: '#f04438' }}>移除</a>
                    </Popconfirm>
                  </Space>
                ),
              }
            : null,
        ].filter(Boolean)}
      />
    </Card>
  )

  const tabItems = [
    { key: 'overview', label: '概览', children: overviewTab },
    { key: 'stages', label: `阶段进度（${stages.length}）`, children: stagesTab },
    { key: 'tasks', label: `任务（${tasks.length}）`, children: tasksTab },
    { key: 'issues', label: `问题（${issues.length}）`, children: issuesTab },
    { key: 'docs', label: `单据（${costs.length + notices.length}）`, children: docsTab },
    { key: 'attachments', label: `附件（${attachments.length}）`, children: attachmentsTab },
    {
      key: 'material',
      label: `物料与采购（${boms.length + requisitions.length + purchaseOrders.length}）`,
      children: materialTab,
    },
    {
      key: 'warehouse',
      label: `来料与库存（${inspections.length + stockIns.length + materialIssues.length}）`,
      children: warehouseTab,
    },
    {
      key: 'production',
      label: `生产与出货（${executions.length + oqcInspections.length + shipments.length}）`,
      children: productionTab,
    },
    {
      key: 'delivery',
      label: `报关与签收（${customsDeclarations.length + customerAcceptances.length}）`,
      children: deliveryTab,
    },
    {
      key: 'arrival',
      label: `到货与验收（${arrivalRecords.length + acceptanceBatches.length}）`,
      children: arrivalTab,
    },
    {
      key: 'finance',
      label: `开票与回款（${invoices.length + paymentReceipts.length}）`,
      children: financeTab,
    },
    { key: 'members', label: `成员（${members.length}）`, children: membersTab },
  ]

  const planOwnerOptions = [
    ...members.map((m) => ({
      value: m.user?.id,
      label: `${m.user?.realName || '—'}（${m.role?.roleName || '项目成员'}）`,
    })),
  ]
  if (detail.manager && !planOwnerOptions.some((o) => o.value === detail.manager.id)) {
    planOwnerOptions.push({ value: detail.manager.id, label: `${detail.manager.realName}（项目经理）` })
  }
  const siteOwnerOptions = planOwnerOptions.slice()
  arrivalRecords.forEach((r) => {
    if (r.siteOwner && !siteOwnerOptions.some((o) => o.value === r.siteOwner.id)) {
      siteOwnerOptions.push({ value: r.siteOwner.id, label: `${r.siteOwner.realName}（现场负责人）` })
    }
  })

  const TAB_MENU_GUARD = {
    tasks: 'menu:task',
    docs: 'menu:material',
    material: 'menu:material',
    warehouse: 'menu:material',
    production: 'menu:production',
    delivery: 'menu:delivery',
    arrival: 'menu:acceptance',
    finance: 'menu:acceptance',
  }

  // 项目详情按角色菜单裁剪页签：执行角色可看自己负责的环节，但看不到成本、财务等敏感单据
  const visibleTabItems = tabItems.filter((item) => {
    const guard = TAB_MENU_GUARD[item.key]
    return guard ? hasPermission(guard) : true
  })
  const visibleTabKeys = visibleTabItems.map((item) => item.key)
  const activeTabKey = visibleTabKeys.includes(tabKey) ? tabKey : 'overview'

  const docModals = (
    <>
      <Modal
        title={costModal.record ? `编辑 CA 成本分析 · ${costModal.record.costCode}` : '新建 CA 成本分析'}
        open={costModal.open}
        width={1060}
        okText="保存"
        cancelText="取消"
        confirmLoading={saving}
        onOk={saveCost}
        onCancel={() => setCostModal({ open: false, record: null })}
        destroyOnHidden
      >
        <Form form={costForm} layout="vertical" className="pd-doc-form">
          <Form.List name="items">
            {(fields, { add, remove }) => (
              <>
                <div className="pd-item-scroll">
                  <div className="pd-item-grid">
                    <div className="pd-item-row pd-item-head">
                      <span>类别</span>
                      <span>项目名称 *</span>
                      <span>规格型号</span>
                      <span>数量 *</span>
                      <span>单位</span>
                      <span>单价（元）*</span>
                      <span>取价来源</span>
                      <span className="pd-item-amount-head">金额</span>
                      <span />
                    </div>
                    {fields.map(({ key, name }, index) => {
                      const row = costItems[index] || {}
                      const amount = Number(row.quantity || 0) * Number(row.unitPrice || 0)
                      return (
                        <div className="pd-item-row" key={key}>
                          <Form.Item name={[name, 'itemCategory']} rules={[{ required: true, message: '请选择' }]}>
                            <Select
                              size="small"
                              options={Object.entries(ITEM_CATEGORY).map(([value, label]) => ({ value, label }))}
                            />
                          </Form.Item>
                          <Form.Item name={[name, 'itemName']} rules={[{ required: true, message: '请填写名称' }]}>
                            <Input size="small" placeholder="如：伺服电机" maxLength={200} />
                          </Form.Item>
                          <Form.Item name={[name, 'specModel']}>
                            <Input size="small" placeholder="选填" maxLength={200} />
                          </Form.Item>
                          <Form.Item name={[name, 'quantity']} rules={[{ required: true, message: '数量' }]}>
                            <InputNumber size="small" min={0.001} style={{ width: '100%' }} />
                          </Form.Item>
                          <Form.Item name={[name, 'unit']}>
                            <Input size="small" placeholder="台/套" maxLength={20} />
                          </Form.Item>
                          <Form.Item name={[name, 'unitPrice']} rules={[{ required: true, message: '单价' }]}>
                            <InputNumber size="small" min={0} precision={2} style={{ width: '100%' }} />
                          </Form.Item>
                          <Form.Item name={[name, 'priceSource']} rules={[{ required: true, message: '请选择' }]}>
                            <Select
                              size="small"
                              options={Object.entries(PRICE_SOURCE).map(([value, label]) => ({ value, label }))}
                            />
                          </Form.Item>
                          <div className="pd-item-amount">{amount.toLocaleString('zh-CN', { minimumFractionDigits: 2 })}</div>
                          <Button
                            type="text"
                            size="small"
                            danger
                            icon={<DeleteOutlined />}
                            disabled={fields.length <= 1}
                            onClick={() => remove(name)}
                          />
                        </div>
                      )
                    })}
                  </div>
                </div>
                <Button type="dashed" block icon={<PlusOutlined />} onClick={() => add({ itemCategory: 'MATERIAL', priceSource: 'LATEST_PURCHASE', quantity: 1, unitPrice: 0 })}>
                  添加成本明细
                </Button>
              </>
            )}
          </Form.List>

          <div className="pd-item-total">
            明细合计：<Text strong className="pd-amount">{moneyText(costTotal)}</Text>
            <Text type="secondary">（保存时后端按数量 × 单价重算，避免前端计算误差）</Text>
          </div>

          <Form.Item name="remark" label="备注">
            <Input.TextArea rows={2} maxLength={500} showCount placeholder="价格口径、议价说明等" />
          </Form.Item>
        </Form>
      </Modal>

      <Modal
        title={noticeModal.record ? `编辑生产通知单 · ${noticeModal.record.noticeNo}` : '新建生产通知单'}
        open={noticeModal.open}
        width={880}
        okText="保存"
        confirmLoading={saving}
        onOk={saveNotice}
        onCancel={() => setNoticeModal({ open: false, record: null })}
        destroyOnHidden
      >
        <Form form={noticeForm} layout="vertical" className="pd-doc-form">
          <Row gutter={16}>
            <Col span={8}>
              <Form.Item name="planOwnerUserId" label="计划员" rules={[{ required: true, message: '请选择计划员' }]}>
                <Select options={planOwnerOptions} placeholder="选择计划员" showSearch optionFilterProp="label" />
              </Form.Item>
            </Col>
            <Col span={8}>
              <Form.Item name="plannedKickoffDate" label="项目启动会">
                <DatePicker style={{ width: '100%' }} />
              </Form.Item>
            </Col>
            <Col span={8}>
              <Form.Item name="plannedDeliveryDate" label="计划交付">
                <DatePicker style={{ width: '100%' }} />
              </Form.Item>
            </Col>
            <Col span={8}>
              <Form.Item name="plannedAssemblyStart" label="计划装配开始">
                <DatePicker style={{ width: '100%' }} />
              </Form.Item>
            </Col>
            <Col span={8}>
              <Form.Item name="plannedAssemblyEnd" label="计划装配结束">
                <DatePicker style={{ width: '100%' }} />
              </Form.Item>
            </Col>
            <Col span={8}>
              <Form.Item name="packagingRequired" label="包材木箱" valuePropName="checked">
                <Switch checkedChildren="需要" unCheckedChildren="不需要" />
              </Form.Item>
            </Col>
            <Col span={8}>
              <Form.Item name="plannedDebugStart" label="计划调试开始">
                <DatePicker style={{ width: '100%' }} />
              </Form.Item>
            </Col>
            <Col span={8}>
              <Form.Item name="plannedDebugEnd" label="计划调试结束">
                <DatePicker style={{ width: '100%' }} />
              </Form.Item>
            </Col>
          </Row>

          <Form.Item name="noticeContent" label="通知内容" rules={[{ required: true, message: '请填写生产通知内容' }]}>
            <Input.TextArea rows={4} maxLength={2000} showCount placeholder="生产范围、图纸/BOM 版本、装配与调试要求" />
          </Form.Item>
          <Form.Item name="remark" label="备注">
            <Input.TextArea rows={2} maxLength={500} showCount />
          </Form.Item>
        </Form>
      </Modal>

      <Modal
        title={`${bomModal.record ? '编辑' : '新建'} BOM${bomModal.record ? ` · ${bomModal.record.bomCode}` : ''}`}
        open={bomModal.open}
        width={1120}
        okText="保存"
        confirmLoading={saving}
        onOk={saveBom}
        onCancel={() => setBomModal({ open: false, record: null })}
        destroyOnHidden
      >
        <Form form={bomForm} layout="vertical">
          <Row gutter={12}>
            <Col span={8}>
              <Form.Item name="bomType" label="BOM 类型" rules={[{ required: true, message: '请选择 BOM 类型' }]}>
                <Select
                  disabled={Boolean(bomModal.record)}
                  options={Object.entries(BOM_TYPE).map(([value, label]) => ({ value, label }))}
                />
              </Form.Item>
            </Col>
            <Col span={16}>
              <Form.Item name="remark" label="备注">
                <Input placeholder="版本说明、替代料说明等" maxLength={500} />
              </Form.Item>
            </Col>
          </Row>
          <div className="pd-sub-title">物料明细</div>
          <MaterialItems items={bomItems} />
          <div className="pd-item-total">
            合计 <Text strong className="pd-amount">{moneyText(bomTotal)}</Text>
          </div>
        </Form>
      </Modal>

      <Modal
        title={`${prModal.record ? '编辑' : '新建'} 采购申请${prModal.record ? ` · ${prModal.record.reqCode}` : ''}`}
        open={prModal.open}
        width={1120}
        okText="保存"
        confirmLoading={saving}
        onOk={savePr}
        onCancel={() => setPrModal({ open: false, record: null })}
        destroyOnHidden
      >
        <Form form={prForm} layout="vertical">
          <Row gutter={12}>
            {!prModal.record ? (
              <Col span={12}>
                <div className="pd-bom-import">
                  <Select
                    allowClear
                    placeholder="选择已发布 BOM 快速带入明细"
                    value={prSourceBomId}
                    onChange={setPrSourceBomId}
                    options={boms
                      .filter((b) => b.bomStatus === 'RELEASED')
                      .map((b) => ({
                        value: b.id,
                        label: `${b.bomCode}（${BOM_TYPE[b.bomType] || b.bomType} · ${(b.items || []).length} 项）`,
                      }))}
                  />
                  <Button icon={<ShoppingCartOutlined />} disabled={!prSourceBomId} onClick={importFromBom}>
                    带入 BOM
                  </Button>
                </div>
              </Col>
            ) : null}
            <Col span={prModal.record ? 8 : 6}>
              <Form.Item name="requiredDate" label="需求日期">
                <DatePicker style={{ width: '100%' }} />
              </Form.Item>
            </Col>
            <Col span={prModal.record ? 16 : 6}>
              <Form.Item name="remark" label="备注">
                <Input placeholder="采购用途、替代要求等" maxLength={500} />
              </Form.Item>
            </Col>
          </Row>
          <div className="pd-sub-title">申请明细</div>
          <MaterialItems items={prItems} />
          <div className="pd-item-total">
            合计 <Text strong className="pd-amount">{moneyText(prTotal)}</Text>
          </div>
        </Form>
      </Modal>

      <Modal
        title="供应商档案"
        open={supplierModalOpen}
        width={1040}
        footer={null}
        onCancel={() => setSupplierModalOpen(false)}
        destroyOnHidden
      >
        <div className="pd-docs-toolbar">
          {canManageSupplier ? (
            <Button type="primary" icon={<PlusOutlined />} onClick={openSupplierCreate}>
              新增供应商
            </Button>
          ) : (
            <Text type="secondary">当前账号无供应商维护权限（采购 / 物控 / 项目经理 / 管理员可维护）</Text>
          )}
          <Text type="secondary">采购申请审批后按建议供应商自动匹配档案并拆单</Text>
        </div>
        <Table
          rowKey="id"
          size="small"
          loading={supplierLoading}
          dataSource={suppliers}
          pagination={false}
          columns={[
            { title: '编码', dataIndex: 'supplierCode', width: 100 },
            { title: '供应商名称', dataIndex: 'supplierName', width: 180, ellipsis: true },
            {
              title: '类别',
              dataIndex: 'category',
              width: 90,
              render: (v) => SUPPLIER_CATEGORY[v] || v,
            },
            { title: '联系人', dataIndex: 'contactName', width: 90, render: (v) => v || '—' },
            { title: '联系电话', dataIndex: 'contactPhone', width: 140, render: (v) => v || '—' },
            {
              title: '信用等级',
              dataIndex: 'creditLevel',
              width: 90,
              render: (v) => (v ? <Tag color={v === 'A' ? 'green' : 'gold'}>{v}</Tag> : '—'),
            },
            {
              title: '状态',
              dataIndex: 'supplierStatus',
              width: 80,
              render: (v) => <Tag color={v === 'ACTIVE' ? 'success' : 'default'}>{v === 'ACTIVE' ? '合作中' : '停用'}</Tag>,
            },
          ]}
        />
      </Modal>

      <Modal
        title="新增供应商"
        open={supplierFormOpen}
        width={620}
        okText="保存"
        confirmLoading={saving}
        onOk={saveSupplier}
        onCancel={() => setSupplierFormOpen(false)}
        destroyOnHidden
      >
        <Form form={supplierForm} layout="vertical">
          <Row gutter={12}>
            <Col span={12}>
              <Form.Item name="supplierName" label="供应商名称" rules={[{ required: true, whitespace: true, message: '请填写供应商名称' }]}>
                <Input maxLength={200} />
              </Form.Item>
            </Col>
            <Col span={6}>
              <Form.Item name="shortName" label="简称">
                <Input maxLength={80} />
              </Form.Item>
            </Col>
            <Col span={6}>
              <Form.Item name="category" label="类别">
                <Select options={Object.entries(SUPPLIER_CATEGORY).map(([value, label]) => ({ value, label }))} />
              </Form.Item>
            </Col>
            <Col span={12}>
              <Form.Item name="contactName" label="联系人">
                <Input maxLength={50} />
              </Form.Item>
            </Col>
            <Col span={12}>
              <Form.Item name="contactPhone" label="联系电话">
                <Input maxLength={30} />
              </Form.Item>
            </Col>
            <Col span={12}>
              <Form.Item name="email" label="邮箱" rules={[{ type: 'email', message: '邮箱格式不正确' }]}>
                <Input maxLength={100} />
              </Form.Item>
            </Col>
            <Col span={12}>
              <Form.Item name="creditLevel" label="信用等级">
                <Select
                  allowClear
                  options={[
                    { value: 'A', label: 'A（优先合作）' },
                    { value: 'B', label: 'B（正常合作）' },
                    { value: 'C', label: 'C（观察名单）' },
                  ]}
                />
              </Form.Item>
            </Col>
            <Col span={24}>
              <Form.Item name="address" label="地址">
                <Input maxLength={200} />
              </Form.Item>
            </Col>
          </Row>
        </Form>
      </Modal>

      <Modal
        title={`收货 · ${receiveModal.po?.poCode || ''}`}
        open={receiveModal.open}
        width={940}
        okText="确认收货"
        confirmLoading={saving}
        onOk={submitReceive}
        onCancel={() => setReceiveModal({ open: false, po: null })}
        destroyOnHidden
      >
        <Text type="secondary">
          按行录入本次实收数量；未收部分保留为在途，可分批收货。确认后系统自动生成 IQC 待检单。
        </Text>
        <Table
          style={{ marginTop: 12 }}
          rowKey="id"
          size="small"
          pagination={false}
          dataSource={receiveLines}
          columns={[
            { title: '物料编码', dataIndex: 'materialCode', width: 130, render: (v) => v || '—' },
            MATERIAL_NAME_COLUMN,
            MATERIAL_SPEC_COLUMN,
            {
              title: '下单数量',
              dataIndex: 'orderedQty',
              width: 100,
              align: 'right',
              render: (v, r) => `${Number(v)} ${r.unit || ''}`,
            },
            {
              title: '已收数量',
              dataIndex: 'receivedQty',
              width: 100,
              align: 'right',
              render: (v, r) => `${Number(v)} ${r.unit || ''}`,
            },
            {
              title: '在途数量',
              dataIndex: 'remaining',
              width: 100,
              align: 'right',
              render: (v, r) => <Text type="warning">{Number(v)} {r.unit || ''}</Text>,
            },
            {
              title: '本次实收',
              width: 150,
              render: (v, r) => (
                <Space.Compact>
                  <InputNumber
                    min={0}
                    max={r.remaining}
                    precision={3}
                    value={r.qty}
                    style={{ width: 100 }}
                    onChange={(value) =>
                      setReceiveLines((prev) => prev.map((line) => (line.id === r.id ? { ...line, qty: Number(value || 0) } : line)))
                    }
                  />
                  <Button size="small" disabled={r.remaining <= 0} onClick={() =>
                    setReceiveLines((prev) => prev.map((line) => (line.id === r.id ? { ...line, qty: r.remaining } : line)))
                  }>
                    全收
                  </Button>
                </Space.Compact>
              ),
            },
          ]}
        />
      </Modal>

      <Modal
        title={`来料检验 · ${inspectModal.record?.inspectionCode || ''}`}
        open={inspectModal.open}
        width={1040}
        okText="提交检验结果"
        confirmLoading={saving}
        onOk={submitInspect}
        onCancel={() => setInspectModal({ open: false, record: null })}
        destroyOnHidden
      >
        <div className="pd-docs-toolbar">
          <Space size={16}>
            <Text type="secondary">来源：{inspectModal.record?.purchaseOrder?.poCode || '—'}</Text>
            <Text type="secondary">供应商：{inspectModal.record?.purchaseOrder?.supplierName || '—'}</Text>
          </Space>
          <Space>
            <Text>不合格处置</Text>
            <Select
              style={{ width: 150 }}
              value={inspectDisposition}
              onChange={setInspectDisposition}
              options={[
                { value: 'RETURN', label: '退货' },
                { value: 'REPLACE', label: '换货' },
                { value: 'CONCESSION', label: '让步接收' },
              ]}
            />
          </Space>
        </div>
        <Table
          rowKey="id"
          size="small"
          pagination={false}
          dataSource={inspectLines}
          columns={[
            { title: '物料编码', dataIndex: 'materialCode', width: 130, render: (v) => v || '—' },
            MATERIAL_NAME_COLUMN,
            MATERIAL_SPEC_COLUMN,
            {
              title: '到货数量',
              dataIndex: 'receivedQty',
              width: 100,
              align: 'right',
              render: (v, r) => `${Number(v)} ${r.unit || ''}`,
            },
            {
              title: '合格数量',
              width: 130,
              render: (v, r) => (
                <InputNumber
                  min={0}
                  max={r.receivedQty}
                  precision={3}
                  value={r.passQty}
                  style={{ width: 90 }}
                  onChange={(value) => changeInspectPass(r.id, value)}
                />
              ),
            },
            {
              title: '不合格',
              dataIndex: 'ngQty',
              width: 90,
              align: 'right',
              render: (v, r) => (
                <Text type={Number(v) > 0 ? 'danger' : 'secondary'}>
                  {Number(v)} {r.unit || ''}
                </Text>
              ),
            },
            {
              title: '不合格描述',
              width: 240,
              render: (v, r) => (
                <Input
                  size="small"
                  maxLength={200}
                  placeholder="如：表面划伤、尺寸超差"
                  value={r.remark}
                  onChange={(e) => changeInspectRemark(r.id, e.target.value)}
                />
              ),
            },
          ]}
        />
        <Text type="secondary" style={{ display: 'block', marginTop: 10 }}>
          合格与不合格数量之和须等于到货数量；判定合格或让步接收后，合格数量自动生成待确认入库单。
        </Text>
      </Modal>

      <Modal
        title="新建领料单"
        open={issueModalOpen}
        width={940}
        okText="创建领料单"
        confirmLoading={saving}
        onOk={submitIssue}
        onCancel={() => setIssueModalOpen(false)}
        destroyOnHidden
      >
        <Form form={issueForm} layout="vertical">
          <Row gutter={12}>
            <Col span={10}>
              <Form.Item name="bomId" label="来源 BOM" rules={[{ required: true, message: '请选择已发布 BOM' }]}>
                <Select
                  placeholder="选择已发布 BOM"
                  onChange={changeIssueBom}
                  options={boms
                    .filter((b) => b.bomStatus === 'RELEASED')
                    .map((b) => ({
                      value: b.id,
                      label: `${b.bomCode}（${BOM_TYPE[b.bomType] || b.bomType} · ${(b.items || []).length} 项）`,
                    }))}
                />
              </Form.Item>
            </Col>
            <Col span={6}>
              <Form.Item name="issueType" label="领料类型" initialValue="PRODUCTION">
                <Select
                  options={[
                    { value: 'PRODUCTION', label: '生产领料' },
                    { value: 'OTHER', label: '其他领料' },
                  ]}
                />
              </Form.Item>
            </Col>
            <Col span={8}>
              <Form.Item name="remark" label="备注">
                <Input maxLength={500} placeholder="装配批次、用途等" />
              </Form.Item>
            </Col>
          </Row>
          {issueLines.length ? (
            <Table
              rowKey="bomItemId"
              size="small"
              pagination={false}
              dataSource={issueLines}
              columns={[
                { title: '物料编码', dataIndex: 'materialCode', width: 130, render: (v) => v || '—' },
                MATERIAL_NAME_COLUMN,
                MATERIAL_SPEC_COLUMN,
                {
                  title: 'BOM 需求',
                  dataIndex: 'requiredQty',
                  width: 100,
                  align: 'right',
                  render: (v, r) => `${Number(v)} ${r.unit || ''}`,
                },
                {
                  title: '本次领用',
                  width: 130,
                  render: (v, r) => (
                    <Space.Compact>
                      <InputNumber
                        min={0}
                        precision={3}
                        value={r.issuedQty}
                        style={{ width: 90 }}
                        onChange={(value) => changeIssueQty(r.bomItemId, value)}
                      />
                      <span style={{ lineHeight: '24px', paddingLeft: 4 }}>{r.unit || ''}</span>
                    </Space.Compact>
                  ),
                },
              ]}
            />
          ) : (
            <Empty description="选择已发布 BOM 后自动带入物料明细" />
          )}
        </Form>
      </Modal>

      <Modal
        title={`OQC 出货检验 · ${oqcModal.record?.oqcCode || ''}`}
        open={oqcModal.open}
        width={680}
        okText="提交判定"
        cancelText="取消"
        confirmLoading={saving}
        onOk={saveOqc}
        onCancel={() => setOqcModal({ open: false, record: null })}
        destroyOnHidden
      >
        <Form form={oqcForm} layout="vertical" className="pd-doc-form">
          <Descriptions size="small" column={2} bordered style={{ marginBottom: 16 }}>
            <Descriptions.Item label="来源执行单">{oqcModal.record?.execution?.executionCode || '—'}</Descriptions.Item>
            <Descriptions.Item label="送检数量">{Number(oqcModal.record?.inspectionQty || 0)} 套</Descriptions.Item>
            <Descriptions.Item label="检验人">系统自动记录</Descriptions.Item>
          </Descriptions>
          <Form.Item
            name="passQty"
            label="合格数量"
            rules={[{ required: true, message: '请填写合格数量' }]}
            extra="不合格数量由送检数量自动扣减；合格为 0 时整单退回调试整改。"
          >
            <InputNumber min={0} max={Number(oqcModal.record?.inspectionQty || 0)} precision={3} style={{ width: '100%' }} />
          </Form.Item>
          <Descriptions size="small" column={1} bordered style={{ marginBottom: 16 }}>
            <Descriptions.Item label="不合格数量">
              {Math.max(0, Number(oqcModal.record?.inspectionQty || 0) - Number(oqcPass || 0))}
            </Descriptions.Item>
          </Descriptions>
          <Form.Item name="disposition" label="不合格处置">
            <Select
              options={[
                { value: 'REWORK', label: '退回返工' },
                { value: 'RETURN', label: '退货 / 更换' },
                { value: 'CONCESSION', label: '让步接收' },
              ]}
            />
          </Form.Item>
          <Form.Item name="remark" label="检验说明 / 不合格描述">
            <Input.TextArea rows={3} maxLength={500} showCount placeholder="外观、标识、随机资料、功能抽检情况" />
          </Form.Item>
          <Text type="secondary">合格或让步接收后，合格数量自动生成待出货单；不合格则退回调试整改。</Text>
        </Form>
      </Modal>

      <Modal
        title={`确认出货 · ${shipmentModal.record?.shipmentCode || ''}`}
        open={shipmentModal.open}
        width={760}
        okText="确认出货"
        cancelText="取消"
        confirmLoading={saving}
        onOk={saveShipment}
        onCancel={() => setShipmentModal({ open: false, record: null })}
        destroyOnHidden
      >
        <Form form={shipmentForm} layout="vertical" className="pd-doc-form">
          <Descriptions size="small" column={2} bordered style={{ marginBottom: 16 }}>
            <Descriptions.Item label="来源 OQC">{shipmentModal.record?.oqc?.oqcCode || '—'}</Descriptions.Item>
            <Descriptions.Item label="出货数量">{Number(shipmentModal.record?.packingQty || 0)} 套</Descriptions.Item>
          </Descriptions>
          <Row gutter={12}>
            <Col span={12}>
              <Form.Item name="packageCount" label="包装件数" rules={[{ required: true, message: '请填写包装件数' }]}>
                <InputNumber min={1} precision={0} style={{ width: '100%' }} />
              </Form.Item>
            </Col>
            <Col span={12}>
              <Form.Item name="grossWeight" label="毛重（kg）">
                <InputNumber min={0} precision={2} style={{ width: '100%' }} />
              </Form.Item>
            </Col>
            <Col span={12}>
              <Form.Item name="carrier" label="承运商">
                <Input placeholder="如德邦物流" maxLength={100} />
              </Form.Item>
            </Col>
            <Col span={12}>
              <Form.Item name="trackingNo" label="运单号">
                <Input placeholder="选填" maxLength={100} />
              </Form.Item>
            </Col>
            <Col span={12}>
              <Form.Item name="etd" label="预计出货日期 ETD">
                <DatePicker style={{ width: '100%' }} />
              </Form.Item>
            </Col>
            <Col span={12}>
              <Form.Item name="shipDate" label="实际出货日期" rules={[{ required: true, message: '请选择实际出货日期' }]}>
                <DatePicker style={{ width: '100%' }} />
              </Form.Item>
            </Col>
            <Col span={24}>
              <Form.Item name="destination" label="出货地点 / 目的地">
                <Input placeholder="客户指定收货地" maxLength={200} />
              </Form.Item>
            </Col>
          </Row>
          <Form.Item name="remark" label="包装与出货说明">
            <Input.TextArea rows={2} maxLength={500} showCount placeholder="木箱包装、随机资料与备件随箱发运" />
          </Form.Item>
          <Text type="secondary">确认后出货单置为已出货，生产执行单同步完成，生产通知单自动置为已完成。</Text>
        </Form>
      </Modal>

      <Modal
        title={`报关信息 · ${customsModal.record?.declarationCode || ''}`}
        open={customsModal.open}
        width={720}
        okText="保存"
        cancelText="取消"
        confirmLoading={saving}
        onOk={saveCustoms}
        onCancel={() => setCustomsModal({ open: false, record: null })}
        destroyOnHidden
      >
        <Form form={customsForm} layout="vertical" className="pd-doc-form">
          <Descriptions size="small" column={2} bordered style={{ marginBottom: 16 }}>
            <Descriptions.Item label="来源出货单">{customsModal.record?.shipment?.shipmentCode || '—'}</Descriptions.Item>
            <Descriptions.Item label="出货数量">{Number(customsModal.record?.shipment?.packingQty || 0)} 套</Descriptions.Item>
          </Descriptions>
          <Row gutter={12}>
            <Col span={12}>
              <Form.Item name="customsType" label="报关类型" rules={[{ required: true, message: '请选择报关类型' }]}>
                <Select options={[{ value: 'NORMAL', label: '一般贸易' }, { value: 'EXPRESS', label: '快件报关' }]} />
              </Form.Item>
            </Col>
            <Col span={12}>
              <Form.Item name="invoiceNo" label="商业发票号">
                <Input placeholder="如 INV-PRJ-202611-001-01" maxLength={100} />
              </Form.Item>
            </Col>
            <Col span={12}>
              <Form.Item name="customsBroker" label="报关行 / 货代">
                <Input placeholder="如中外运报关行" maxLength={100} />
              </Form.Item>
            </Col>
            <Col span={12}>
              <Form.Item name="portName" label="出境口岸">
                <Input placeholder="如上海外高桥港" maxLength={100} />
              </Form.Item>
            </Col>
            <Col span={8}>
              <Form.Item name="currency" label="币种" rules={[{ required: true, message: '请选择币种' }]}>
                <Select
                  options={[
                    { value: 'CNY', label: 'CNY 人民币' },
                    { value: 'USD', label: 'USD 美元' },
                    { value: 'EUR', label: 'EUR 欧元' },
                    { value: 'HKD', label: 'HKD 港币' },
                  ]}
                />
              </Form.Item>
            </Col>
            <Col span={16}>
              <Form.Item name="amount" label="申报金额">
                <InputNumber min={0} precision={2} style={{ width: '100%' }} placeholder="按合同 / 发票金额申报" />
              </Form.Item>
            </Col>
            <Col span={24}>
              <Form.Item name="remark" label="报关说明">
                <Input.TextArea rows={2} maxLength={500} showCount placeholder="随附单证、木质包装熏蒸、特殊监管条件等" />
              </Form.Item>
            </Col>
          </Row>
          <Text type="secondary">保存后返回单证清单，逐项标记「已就绪 / 免交」后才能提交报关。</Text>
        </Form>
      </Modal>

      <Modal
        title={`客户签收 · ${acceptanceModal.record?.acceptanceCode || ''}`}
        open={acceptanceModal.open}
        width={720}
        okText="提交签收"
        cancelText="取消"
        confirmLoading={saving}
        onOk={saveAcceptance}
        onCancel={() => setAcceptanceModal({ open: false, record: null })}
        destroyOnHidden
      >
        <Form form={acceptanceForm} layout="vertical" className="pd-doc-form">
          <Descriptions size="small" column={2} bordered style={{ marginBottom: 16 }}>
            <Descriptions.Item label="来源出货单">{acceptanceModal.record?.shipment?.shipmentCode || '—'}</Descriptions.Item>
            <Descriptions.Item label="出货数量 / 承运">
              {Number(acceptanceModal.record?.shipment?.packingQty || 0)} 套 · {acceptanceModal.record?.shipment?.carrier || '—'}
            </Descriptions.Item>
          </Descriptions>
          <Row gutter={12}>
            <Col span={12}>
              <Form.Item name="result" label="签收结论" rules={[{ required: true, message: '请选择签收结论' }]}>
                <Select
                  options={[
                    { value: 'ACCEPTED', label: '验收通过，正常签收' },
                    { value: 'CONDITIONAL', label: '有条件接收，遗留问题整改' },
                    { value: 'REJECTED', label: '拒收，退回整改' },
                  ]}
                />
              </Form.Item>
            </Col>
            <Col span={12}>
              <Form.Item name="acceptedQty" label="签收数量" rules={[{ required: true, message: '请填写签收数量' }]}>
                <InputNumber
                  min={0}
                  max={Number(acceptanceModal.record?.shipment?.packingQty || 1)}
                  precision={3}
                  style={{ width: '100%' }}
                />
              </Form.Item>
            </Col>
            <Col span={12}>
              <Form.Item name="arrivalDate" label="到货日期">
                <DatePicker style={{ width: '100%' }} />
              </Form.Item>
            </Col>
            <Col span={12}>
              <Form.Item name="signDate" label="客户签收日期" rules={[{ required: true, message: '请选择签收日期' }]}>
                <DatePicker style={{ width: '100%' }} />
              </Form.Item>
            </Col>
            <Col span={12}>
              <Form.Item name="signerName" label="客户签收人" rules={[{ required: true, message: '请填写客户签收人' }]}>
                <Input placeholder="如王工" maxLength={100} />
              </Form.Item>
            </Col>
            <Col span={12}>
              <Form.Item name="signerTitle" label="签收人职务">
                <Input placeholder="如设备部经理" maxLength={100} />
              </Form.Item>
            </Col>
            <Col span={12}>
              <Form.Item name="issueCount" label="遗留问题数">
                <InputNumber min={0} precision={0} style={{ width: '100%' }} />
              </Form.Item>
            </Col>
            <Col span={12}>
              <Form.Item
                name="remark"
                label="签收说明 / 拒收原因"
                rules={acceptanceResult === 'REJECTED' ? [{ required: true, message: '拒收必须填写原因' }] : []}
              >
                <Input.TextArea rows={2} maxLength={500} showCount placeholder="开箱检查、随机资料、外观与遗留问题" />
              </Form.Item>
            </Col>
          </Row>
          <Text type="secondary">签收结果会写入客户签收单；有条件接收或拒收建议同步登记项目问题跟踪整改。</Text>
        </Form>
      </Modal>

      <Modal
        title={
          arrivalModal.mode === 'arrive'
            ? `登记到货 · ${arrivalModal.record?.arrivalCode || ''}`
            : arrivalModal.mode === 'start_debug'
              ? `开始现场调试 · ${arrivalModal.record?.arrivalCode || ''}`
              : `登记调试结果 · ${arrivalModal.record?.arrivalCode || ''}`
        }
        open={arrivalModal.open}
        width={720}
        okText={arrivalModal.mode === 'finish_debug' ? '提交调试结果' : '确认'}
        cancelText="取消"
        confirmLoading={saving}
        onOk={saveArrival}
        onCancel={() => setArrivalModal({ open: false, record: null, mode: null })}
        destroyOnHidden
        forceRender
      >
        <Form form={arrivalForm} layout="vertical" className="pd-doc-form">
          <Descriptions size="small" column={2} bordered style={{ marginBottom: 16 }}>
            <Descriptions.Item label="来源出货单">{arrivalModal.record?.shipment?.shipmentCode || '—'}</Descriptions.Item>
            <Descriptions.Item label="出货数量">{Number(arrivalModal.record?.shipment?.packingQty || 0)} 套</Descriptions.Item>
            <Descriptions.Item label="到达地点">{arrivalModal.record?.shipment?.destination || '客户指定收货地'}</Descriptions.Item>
            <Descriptions.Item label="承运商">{arrivalModal.record?.shipment?.carrier || '—'}</Descriptions.Item>
          </Descriptions>
          {arrivalModal.mode === 'arrive' ? (
            <Row gutter={12}>
              <Col span={12}>
                <Form.Item name="arrivalDate" label="实际到货日期" rules={[{ required: true, message: '请选择到货日期' }]}>
                  <DatePicker style={{ width: '100%' }} />
                </Form.Item>
              </Col>
              <Col span={12}>
                <Form.Item
                  name="arrivalQty"
                  label="到货数量"
                  rules={[{ required: true, message: '请填写到货数量' }]}
                  extra={`出货数量 ${Number(arrivalModal.record?.shipment?.packingQty || 0)} 套`}
                >
                  <InputNumber min={0} max={Number(arrivalModal.record?.shipment?.packingQty || 1)} precision={3} style={{ width: '100%' }} />
                </Form.Item>
              </Col>
              <Col span={12}>
                <Form.Item name="checkResult" label="开箱检查结论" rules={[{ required: true, message: '请选择开箱结论' }]}>
                  <Select
                    options={[
                      { value: 'PASS', label: '开箱合格，可开始调试' },
                      { value: 'FAIL', label: '开箱异常，转异常处理' },
                    ]}
                  />
                </Form.Item>
              </Col>
              <Col span={12}>
                <Form.Item name="siteOwnerId" label="现场负责人" rules={[{ required: true, message: '请选择现场负责人' }]}>
                  <Select showSearch optionFilterProp="label" options={siteOwnerOptions} placeholder="选择到厂工程师" />
                </Form.Item>
              </Col>
              <Col span={24}>
                <Form.Item
                  name="remark"
                  label="开箱 / 异常说明"
                  rules={arrivalCheck === 'FAIL' ? [{ required: true, whitespace: true, message: '开箱异常必须填写说明' }] : []}
                >
                  <Input.TextArea rows={3} maxLength={500} showCount placeholder="外观、包装、随机资料、缺件或损坏情况" />
                </Form.Item>
              </Col>
            </Row>
          ) : null}
          {arrivalModal.mode === 'start_debug' ? (
            <Row gutter={12}>
              <Col span={12}>
                <Form.Item name="debugStartDate" label="调试开始日期" rules={[{ required: true, message: '请选择开始日期' }]}>
                  <DatePicker style={{ width: '100%' }} />
                </Form.Item>
              </Col>
              <Col span={12}>
                <Form.Item name="siteOwnerId" label="现场负责人">
                  <Select showSearch optionFilterProp="label" options={siteOwnerOptions} placeholder="选择到厂工程师" />
                </Form.Item>
              </Col>
              <Col span={24}>
                <Form.Item name="remark" label="现场调试说明">
                  <Input.TextArea rows={3} maxLength={500} showCount placeholder="安装、上电、单机 / 联动调试安排" />
                </Form.Item>
              </Col>
            </Row>
          ) : null}
          {arrivalModal.mode === 'finish_debug' ? (
            <Row gutter={12}>
              <Col span={12}>
                <Form.Item name="debugEndDate" label="调试结束日期" rules={[{ required: true, message: '请选择结束日期' }]}>
                  <DatePicker style={{ width: '100%' }} />
                </Form.Item>
              </Col>
              <Col span={12}>
                <Form.Item name="debugResult" label="调试结论" rules={[{ required: true, message: '请选择调试结论' }]}>
                  <Select
                    options={[
                      { value: 'PASS', label: '调试通过，可申请验收' },
                      { value: 'FAIL', label: '调试不通过，继续整改' },
                    ]}
                  />
                </Form.Item>
              </Col>
              <Col span={12}>
                <Form.Item name="issueCount" label="遗留问题数">
                  <InputNumber min={0} precision={0} style={{ width: '100%' }} />
                </Form.Item>
              </Col>
              <Col span={12}>
                <Form.Item name="reportNo" label="调试报告编号">
                  <Input placeholder="如 PRJ-202611-007-SR01" maxLength={100} />
                </Form.Item>
              </Col>
              <Col span={24}>
                <Form.Item
                  name="remark"
                  label="调试说明 / 异常原因"
                  rules={debugResult === 'FAIL' ? [{ required: true, whitespace: true, message: '调试不通过必须填写异常说明' }] : []}
                >
                  <Input.TextArea rows={3} maxLength={500} showCount placeholder="节拍、精度、安全联锁、遗留问题与整改计划" />
                </Form.Item>
              </Col>
            </Row>
          ) : null}
          <Text type="secondary">到货、调试记录会回写到出货交付链路；调试通过后可建立正式验收批次。</Text>
        </Form>
      </Modal>

      <Modal
        title={`${batchModal.record ? '编辑' : '新建'}验收批次${batchModal.record ? ` · ${batchModal.record.batchCode}` : ''}`}
        open={batchModal.open}
        width={640}
        okText={batchModal.record ? '保存安排' : '建立批次'}
        cancelText="取消"
        confirmLoading={saving}
        onOk={saveBatch}
        onCancel={() => setBatchModal({ open: false, record: null })}
        destroyOnHidden
        forceRender
      >
        <Form form={batchForm} layout="vertical" className="pd-doc-form">
          {batchModal.record ? (
            <Descriptions size="small" column={2} bordered style={{ marginBottom: 16 }}>
              <Descriptions.Item label="来源出货单">{batchModal.record.shipment?.shipmentCode || '—'}</Descriptions.Item>
              <Descriptions.Item label="当前状态">
                <Tag color={ACCEPTANCE_BATCH_STATUS[batchModal.record.batchStatus]?.color}>
                  {ACCEPTANCE_BATCH_STATUS[batchModal.record.batchStatus]?.text || batchModal.record.batchStatus}
                </Tag>
              </Descriptions.Item>
            </Descriptions>
          ) : null}
          <Row gutter={12}>
            <Col span={12}>
              <Form.Item name="batchType" label="验收类型" rules={[{ required: true, message: '请选择验收类型' }]}>
                <Select
                  options={[
                    { value: 'PRE', label: '预验收' },
                    { value: 'FINAL', label: '终验收' },
                    { value: 'REWORK', label: '整改验收' },
                  ]}
                />
              </Form.Item>
            </Col>
            <Col span={12}>
              <Form.Item name="plannedDate" label="计划验收日期">
                <DatePicker style={{ width: '100%' }} />
              </Form.Item>
            </Col>
            <Col span={12}>
              <Form.Item name="acceptanceQty" label="验收数量" rules={[{ required: true, message: '请填写验收数量' }]}>
                <InputNumber min={0.001} precision={3} style={{ width: '100%' }} />
              </Form.Item>
            </Col>
            <Col span={12}>
              <Form.Item name="remark" label="验收安排说明">
                <Input placeholder="客户到场安排、随行人员、验收依据" maxLength={200} />
              </Form.Item>
            </Col>
          </Row>
          <Text type="secondary">批次号按项目编号自动递增；待验收批次可修改安排或取消，已登记结果的批次不可再改。</Text>
        </Form>
      </Modal>

      <Modal
        title={`登记验收结果 · ${batchConfirmModal.record?.batchCode || ''}`}
        open={batchConfirmModal.open}
        width={720}
        okText="提交验收结果"
        cancelText="取消"
        confirmLoading={saving}
        onOk={saveBatchConfirm}
        onCancel={() => setBatchConfirmModal({ open: false, record: null })}
        destroyOnHidden
        forceRender
      >
        <Form form={batchConfirmForm} layout="vertical" className="pd-doc-form">
          <Descriptions size="small" column={2} bordered style={{ marginBottom: 16 }}>
            <Descriptions.Item label="验收类型">{ACCEPTANCE_BATCH_TYPE[batchConfirmModal.record?.batchType] || '—'}</Descriptions.Item>
            <Descriptions.Item label="计划日期">{batchConfirmModal.record?.plannedDate || '—'}</Descriptions.Item>
            <Descriptions.Item label="验收数量">{Number(batchConfirmModal.record?.acceptanceQty || 0)} 套</Descriptions.Item>
            <Descriptions.Item label="来源出货单">{batchConfirmModal.record?.shipment?.shipmentCode || '—'}</Descriptions.Item>
          </Descriptions>
          <Row gutter={12}>
            <Col span={12}>
              <Form.Item name="result" label="验收结论" rules={[{ required: true, message: '请选择验收结论' }]}>
                <Select
                  options={[
                    { value: 'PASSED', label: '验收通过' },
                    { value: 'FAILED', label: '验收不通过，限期整改' },
                  ]}
                />
              </Form.Item>
            </Col>
            <Col span={12}>
              <Form.Item name="actualDate" label="实际验收日期" rules={[{ required: true, message: '请选择验收日期' }]}>
                <DatePicker style={{ width: '100%' }} />
              </Form.Item>
            </Col>
            <Col span={12}>
              <Form.Item name="customerSigner" label="客户验收人" rules={[{ required: true, whitespace: true, message: '请填写客户验收人' }]}>
                <Input placeholder="如王工" maxLength={100} />
              </Form.Item>
            </Col>
            <Col span={12}>
              <Form.Item name="customerTitle" label="验收人职务">
                <Input placeholder="如设备部经理" maxLength={100} />
              </Form.Item>
            </Col>
            <Col span={12}>
              <Form.Item name="issueCount" label="遗留问题数">
                <InputNumber min={0} precision={0} style={{ width: '100%' }} />
              </Form.Item>
            </Col>
            <Col span={12}>
              <Form.Item name="reportNo" label="验收报告编号">
                <Input placeholder="如 PRJ-202611-007-AR-01" maxLength={100} />
              </Form.Item>
            </Col>
            <Col span={24}>
              <Form.Item
                name="resultSummary"
                label={batchConfirmResult === 'FAILED' ? '整改要求' : '验收结论说明'}
                rules={batchConfirmResult === 'FAILED' ? [{ required: true, whitespace: true, message: '验收不通过必须填写整改要求' }] : []}
              >
                <Input.TextArea rows={3} maxLength={500} showCount placeholder="验收范围、测试结论、遗留问题与整改期限" />
              </Form.Item>
            </Col>
            <Col span={24}>
              <Form.Item name="remark" label="备注">
                <Input placeholder="客户签字版报告归档位置等" maxLength={200} />
              </Form.Item>
            </Col>
          </Row>
          <Text type="secondary">验收结果回写批次与项目交付链路；通过后可作为开票依据，不自动推进项目阶段。</Text>
        </Form>
      </Modal>

      <Modal
        title={`${invoiceModal.record ? '编辑' : '新建'}开票${invoiceModal.record ? ` · ${invoiceModal.record.invoiceCode}` : ''}`}
        open={invoiceModal.open}
        width={680}
        okText={invoiceModal.record ? '保存开票申请' : '建立开票申请'}
        cancelText="取消"
        confirmLoading={saving}
        onOk={saveInvoice}
        onCancel={() => setInvoiceModal({ open: false, record: null })}
        destroyOnHidden
        forceRender
      >
        <Form form={invoiceForm} layout="vertical" className="pd-doc-form">
          <Descriptions size="small" column={3} bordered style={{ marginBottom: 16 }}>
            <Descriptions.Item label="合同金额">{moneyText(financeSummary?.contractAmount)}</Descriptions.Item>
            <Descriptions.Item label="已开票">{moneyText(financeSummary?.issuedAmount)}</Descriptions.Item>
            <Descriptions.Item label="未开票">{moneyText(financeSummary?.uninvoicedAmount)}</Descriptions.Item>
          </Descriptions>
          <Row gutter={12}>
            <Col span={12}>
              <Form.Item name="invoiceType" label="发票类型" rules={[{ required: true, message: '请选择发票类型' }]}>
                <Select
                  options={[
                    { value: 'VAT_SPECIAL', label: '增值税专用发票' },
                    { value: 'VAT_NORMAL', label: '增值税普通发票' },
                    { value: 'EXPORT', label: '出口发票' },
                  ]}
                />
              </Form.Item>
            </Col>
            <Col span={12}>
              <Form.Item name="batchId" label="来源验收批次">
                <Select
                  allowClear
                  showSearch
                  optionFilterProp="label"
                  placeholder="选填，关联已验收批次"
                  options={acceptanceBatches.map((b) => ({
                    value: b.id,
                    label: `${b.batchCode} · ${ACCEPTANCE_BATCH_TYPE[b.batchType] || b.batchType}`,
                  }))}
                />
              </Form.Item>
            </Col>
            <Col span={12}>
              <Form.Item name="amount" label="含税开票金额" rules={[{ required: true, message: '请填写开票金额' }]}>
                <InputNumber min={0.01} precision={2} style={{ width: '100%' }} placeholder="按验收 / 合同节点开票" />
              </Form.Item>
            </Col>
            <Col span={12}>
              <Form.Item name="taxRate" label="税率（%）" rules={[{ required: true, message: '请填写税率' }]}>
                <InputNumber min={0} max={100} precision={2} style={{ width: '100%' }} />
              </Form.Item>
            </Col>
            <Col span={24}>
              <Descriptions size="small" column={2} bordered>
                <Descriptions.Item label="不含税金额">{moneyText(invoicePreviewNet)}</Descriptions.Item>
                <Descriptions.Item label="税额">{moneyText(invoicePreviewTax)}</Descriptions.Item>
              </Descriptions>
            </Col>
            <Col span={24}>
              <Form.Item name="remark" label="开票说明">
                <Input.TextArea rows={2} maxLength={500} showCount placeholder="开票节点、合同条款、收款条件等" />
              </Form.Item>
            </Col>
          </Row>
          <Text type="secondary">草稿占用开票额度；确认开票后需填写税务发票号并计入已开票。累计金额不得超过合同金额。</Text>
        </Form>
      </Modal>

      <Modal
        title={`确认开票 · ${issueModal.record?.invoiceCode || ''}`}
        open={issueModal.open}
        width={560}
        okText="确认开出"
        cancelText="取消"
        confirmLoading={saving}
        onOk={saveIssueInvoice}
        onCancel={() => setIssueModal({ open: false, record: null })}
        destroyOnHidden
        forceRender
      >
        <Form form={invoiceIssueForm} layout="vertical" className="pd-doc-form">
          <Descriptions size="small" column={2} bordered style={{ marginBottom: 16 }}>
            <Descriptions.Item label="含税金额">{moneyText(issueModal.record?.amount)}</Descriptions.Item>
            <Descriptions.Item label="税率">{Number(issueModal.record?.taxRate || 0)}%</Descriptions.Item>
          </Descriptions>
          <Form.Item name="invoiceNo" label="税务发票号码" rules={[{ required: true, whitespace: true, message: '请填写税务发票号码' }]}>
            <Input placeholder="发票代码 / 号码，全系统唯一" maxLength={100} />
          </Form.Item>
          <Form.Item name="invoiceDate" label="开票日期" rules={[{ required: true, message: '请选择开票日期' }]}>
            <DatePicker style={{ width: '100%' }} />
          </Form.Item>
          <Form.Item name="remark" label="备注">
            <Input.TextArea rows={2} maxLength={300} showCount placeholder="发票交付方式、红冲约定等" />
          </Form.Item>
          <Text type="secondary">确认后状态变为已开票；已开发票不能取消，需走冲红流程。</Text>
        </Form>
      </Modal>

      <Modal
        title={`登记回款${receiptModal.record ? ` · ${receiptModal.record.invoiceCode}` : ''}`}
        open={receiptModal.open}
        width={680}
        okText="登记回款"
        cancelText="取消"
        confirmLoading={saving}
        onOk={saveReceipt}
        onCancel={() => setReceiptModal({ open: false, record: null })}
        destroyOnHidden
        forceRender
      >
        <Form form={receiptForm} layout="vertical" className="pd-doc-form">
          <Descriptions size="small" column={3} bordered style={{ marginBottom: 16 }}>
            <Descriptions.Item label="合同金额">{moneyText(financeSummary?.contractAmount)}</Descriptions.Item>
            <Descriptions.Item label="已回款">{moneyText(financeSummary?.receivedAmount)}</Descriptions.Item>
            <Descriptions.Item label="未回款">{moneyText(financeSummary?.outstandingAmount)}</Descriptions.Item>
          </Descriptions>
          <Row gutter={12}>
            <Col span={12}>
              <Form.Item name="invoiceId" label="关联发票">
                <Select
                  allowClear
                  showSearch
                  optionFilterProp="label"
                  placeholder="预收款可不关联"
                  options={invoices
                    .filter((it) => it.invoiceStatus === 'ISSUED')
                    .map((it) => ({ value: it.id, label: `${it.invoiceCode} · ${moneyText(it.amount)}` }))}
                />
              </Form.Item>
            </Col>
            <Col span={12}>
              <Form.Item name="receiptType" label="回款类型" rules={[{ required: true, message: '请选择回款类型' }]}>
                <Select
                  options={[
                    { value: 'PREPAY', label: '预收款' },
                    { value: 'PROGRESS', label: '进度款' },
                    { value: 'FINAL', label: '尾款' },
                    { value: 'OTHER', label: '其他' },
                  ]}
                />
              </Form.Item>
            </Col>
            <Col span={12}>
              <Form.Item name="amount" label="回款金额" rules={[{ required: true, message: '请填写回款金额' }]}>
                <InputNumber min={0.01} precision={2} style={{ width: '100%' }} />
              </Form.Item>
            </Col>
            <Col span={12}>
              <Form.Item name="receivedDate" label="到账日期" rules={[{ required: true, message: '请选择到账日期' }]}>
                <DatePicker style={{ width: '100%' }} />
              </Form.Item>
            </Col>
            <Col span={12}>
              <Form.Item name="paymentMethod" label="收款方式" rules={[{ required: true, message: '请选择收款方式' }]}>
                <Select
                  options={[
                    { value: 'BANK', label: '银行转账' },
                    { value: 'ACCEPTANCE', label: '银行承兑' },
                    { value: 'OTHER', label: '其他' },
                  ]}
                />
              </Form.Item>
            </Col>
            <Col span={12}>
              <Form.Item name="bankRef" label="银行流水号">
                <Input placeholder="回单流水号 / 承兑票号" maxLength={100} />
              </Form.Item>
            </Col>
            <Col span={24}>
              <Form.Item name="remark" label="回款说明">
                <Input.TextArea rows={2} maxLength={500} showCount placeholder="到账账户、款项性质、发票匹配情况" />
              </Form.Item>
            </Col>
          </Row>
          <Text type="secondary">回款登记直接计入已回款；累计不得超过合同金额，取消仅做逻辑冲销。</Text>
        </Form>
      </Modal>

      <Modal
        open={Boolean(rejectTarget)}
        okText="确认驳回"
        okButtonProps={{ danger: true, loading: saving }}
        onOk={submitReject}
        onCancel={() => {
          setRejectTarget(null)
          rejectForm.resetFields()
        }}
        destroyOnHidden
      >
        <Form form={rejectForm} layout="vertical">
          <Form.Item
            name="reason"
            label="驳回理由"
            rules={[{ required: true, whitespace: true, message: '请填写驳回理由，便于编制人修改' }]}
          >
            <Input.TextArea rows={3} maxLength={200} showCount placeholder="例如：人工工时估算偏高，请按 100 小时重算" />
          </Form.Item>
        </Form>
      </Modal>

      <Modal
        open={memberModal.open}
        title={memberModal.record ? '编辑项目成员' : '添加项目成员'}
        okText="保存"
        cancelText="取消"
        confirmLoading={memberSaving}
        width={560}
        onOk={saveMember}
        onCancel={() => {
          setMemberModal({ open: false, record: null })
          memberForm.resetFields()
        }}
        destroyOnHidden
      >
        <Form form={memberForm} layout="vertical" preserve={false} disabled={memberLoading}>
          <Form.Item name="userId" label="成员" rules={[{ required: true, message: '请选择成员' }]}>
            <Select
              showSearch
              placeholder="按姓名或账号搜索"
              optionFilterProp="label"
              disabled={Boolean(memberModal.record)}
              options={memberOptions.users
                .filter(
                  (u) =>
                    memberModal.record ||
                    !memberOptions.usedUserIds.map(String).includes(String(u.id)),
                )
                .map((u) => ({
                  value: u.id,
                  label: `${u.realName || u.username}（${(u.roles || [])
                    .map((r) => r.roleName)
                    .join(' / ') || '未分配角色'}）`,
                }))}
            />
          </Form.Item>
          <Row gutter={12}>
            <Col span={12}>
              <Form.Item name="roleId" label="项目角色" rules={[{ required: true, message: '请选择项目角色' }]}>
                <Select
                  showSearch
                  optionFilterProp="label"
                  placeholder="选择项目角色"
                  options={memberOptions.roles.map((r) => ({
                    value: r.id,
                    label: `${r.roleName}（${r.roleCode}）`,
                  }))}
                />
              </Form.Item>
            </Col>
            <Col span={12}>
              <Form.Item name="joinedAt" label="加入日期">
                <DatePicker style={{ width: '100%' }} />
              </Form.Item>
            </Col>
          </Row>
          <Form.Item name="memberDuty" label="项目职责">
            <Input placeholder="如：负责机械结构设计与装配指导" maxLength={255} />
          </Form.Item>
          <Form.Item name="isLead" label="项目负责人" valuePropName="checked">
            <Switch checkedChildren="是" unCheckedChildren="否" />
          </Form.Item>
          <Text type="secondary">
            项目经理 / 项目工程师被设为负责人时，会同步更新项目主档中的负责人字段。
          </Text>
        </Form>
      </Modal>

      <Modal
        open={projectIssueModal.open}
        title={
          {
            create: '登记问题',
            edit: '编辑问题',
            assign: '指派问题',
            verify: '提交验证',
            close: '验证关闭',
          }[projectIssueModal.mode] ||
          '问题'
        }
        okText={
          {
            create: '登记',
            edit: '保存',
            assign: '指派',
            verify: '提交验证',
            close: '确认关闭',
          }[projectIssueModal.mode] || '保存'
        }
        cancelText="取消"
        confirmLoading={projectIssueSaving}
        width={600}
        onOk={saveIssue}
        onCancel={() => {
          setProjectIssueModal({ open: false, mode: 'create', record: null })
          projectIssueForm.resetFields()
        }}
        destroyOnHidden
      >
        {projectIssueModal.record ? (
          <div className="pd-issue-modal-head">
            <Text strong>{projectIssueModal.record.issueCode} · {projectIssueModal.record.issueTitle}</Text>
            <Text type="secondary">
              当前状态：{ISSUE_STATUS[projectIssueModal.record.issueStatus]?.text || projectIssueModal.record.issueStatus}
            </Text>
          </div>
        ) : null}
        <Form form={projectIssueForm} layout="vertical" preserve={false} disabled={projectIssueSaving}>
          {['verify', 'close'].includes(projectIssueModal.mode) ? (
            <Form.Item
              name="resolution"
              label={projectIssueModal.mode === 'close' ? '验证结论与关闭说明' : '处理结果与验证说明'}
              rules={[{ required: true, whitespace: true, message: '请填写处理结果，便于验证与关闭' }]}
            >
              <Input.TextArea rows={4} maxLength={1000} showCount placeholder="例如：已更换传感器并连续复测 3 次，数据恢复正常" />
            </Form.Item>
          ) : (
            <>
              {projectIssueModal.mode !== 'assign' ? (
                <>
                  <Form.Item
                    name="issueTitle"
                    label="问题标题"
                    rules={[{ required: true, whitespace: true, message: '请填写问题标题' }]}
                  >
                    <Input placeholder="如：调试阶段发现伺服报警" maxLength={200} />
                  </Form.Item>
                  <Row gutter={12}>
                    <Col span={12}>
                      <Form.Item name="issueType" label="问题类型">
                        <Select
                          options={Object.entries(ISSUE_TYPE).map(([value, label]) => ({ value, label }))}
                        />
                      </Form.Item>
                    </Col>
                    <Col span={12}>
                      <Form.Item name="severity" label="严重程度">
                        <Select
                          options={Object.entries(SEVERITY).map(([value, meta]) => ({
                            value,
                            label: meta.text,
                          }))}
                        />
                      </Form.Item>
                    </Col>
                  </Row>
                </>
              ) : null}
              <Row gutter={12}>
                <Col span={12}>
                  <Form.Item
                    name="ownerUserId"
                    label="责任人"
                    rules={
                      projectIssueModal.mode === 'assign'
                        ? [{ required: true, message: '请选择责任人' }]
                        : []
                    }
                  >
                    <Select
                      showSearch
                      allowClear
                      optionFilterProp="label"
                      placeholder="从项目成员中选择"
                      options={members.map((m) => ({
                        value: m.user?.id,
                        label: `${m.user?.realName || '—'}（${m.role?.roleName || '项目成员'}）`,
                      }))}
                    />
                  </Form.Item>
                </Col>
                <Col span={12}>
                  <Form.Item name="expectedResolveAt" label="期望关闭日期">
                    <DatePicker style={{ width: '100%' }} />
                  </Form.Item>
                </Col>
              </Row>
              {projectIssueModal.mode !== 'assign' ? (
                <>
                  <Form.Item name="issueDescription" label="问题描述">
                    <Input.TextArea rows={3} maxLength={1000} showCount placeholder="发生环节、现象、影响与初步判断" />
                  </Form.Item>
                  <Form.Item name="customerVisible" label="客户可见" valuePropName="checked">
                    <Switch checkedChildren="可见" unCheckedChildren="内部" />
                  </Form.Item>
                </>
              ) : null}
            </>
          )}
        </Form>
      </Modal>
    </>
  )

  return (
    <div className="page-wrap pd-page">
      <Button type="text" icon={<ArrowLeftOutlined />} className="pd-back" onClick={() => navigate('/project')}>
        返回项目列表
      </Button>

      <div className="page-hero pd-hero">
        <div className="pd-hero-left">
          <div className="pd-hero-title-row">
            <h2 className="page-hero-title">{detail.projectName}</h2>
            <Tag className="pd-code-tag">{detail.projectCode}</Tag>
            <Tag color={status.color}>{status.text}</Tag>
          </div>
          <div className="page-hero-sub">
            项目经理：{detail.manager?.realName || '—'}　|　项目工程师：{detail.engineer?.realName || '—'}　|　计划交付：{detail.plannedDeliveryDate || '—'}
          </div>
        </div>
        <div className="pd-hero-right">
          <Progress
            type="circle"
            percent={detail.progress ?? 0}
            size={78}
            strokeColor={{ '0%': '#ffffff', '100%': '#d9e6ff' }}
            trailColor="rgba(255,255,255,0.24)"
            format={(p) => <span className="pd-hero-pct">{p}%</span>}
          />
          <div className="pd-hero-progress-label">整体进度</div>
        </div>
      </div>

      <div className="pd-stat-grid">
        <StatCard
          icon={<ClockCircleOutlined />}
          label="当前阶段"
          value={detail.currentStage || '—'}
          extra={`第 ${currentStageNo} / ${stages.length} 段`}
        />
        <StatCard
          icon={<CheckCircleFilled />}
          label="任务完成"
          value={`${taskDone} / ${tasks.length}`}
          extra={tasks.length ? `完成率 ${Math.round((taskDone / tasks.length) * 100)}%` : '暂无任务'}
          tone="#16b364"
        />
        <StatCard
          icon={<WarningFilled />}
          label="未闭环问题"
          value={openIssues}
          extra={`共 ${issues.length} 条问题记录`}
          tone={openIssues > 0 ? '#f79009' : '#16b364'}
        />
        <StatCard
          icon={<FileTextOutlined />}
          label="业务单据"
          value={
            costs.length + notices.length + boms.length + requisitions.length + purchaseOrders.length +
            inspections.length + stockIns.length + materialIssues.length +
            executions.length + oqcInspections.length + shipments.length +
            customsDeclarations.length + customerAcceptances.length +
            arrivalRecords.length + acceptanceBatches.length + invoices.length + paymentReceipts.length
          }
          extra={
            <span style={{ whiteSpace: 'normal', lineHeight: 1.45 }}>
              BOM {boms.length} · 采购 {requisitions.length} · 订单 {purchaseOrders.length}
              <br />
              生产 {executions.length + oqcInspections.length + shipments.length} · 关务 {customsDeclarations.length + customerAcceptances.length}
              <br />
              交付 {arrivalRecords.length + acceptanceBatches.length} · 财务 {invoices.length + paymentReceipts.length}
            </span>
          }
          tone="#7b5cff"
        />
        <StatCard
          icon={<TeamOutlined />}
          label="项目成员"
          value={members.length}
          extra={`合同金额 ${detail.contractAmount ? Number(detail.contractAmount).toLocaleString('zh-CN') : '0'} 元`}
          tone="#13a8a8"
        />
      </div>

      <Card className="pd-tabs-card" styles={{ body: { padding: '4px 20px 20px' } }}>
        <Tabs activeKey={activeTabKey} onChange={setTabKey} items={visibleTabItems} />
      </Card>

      {docModals}
    </div>
  )
}
