import { useEffect, useMemo, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import {
  App as AntdApp,
  Button,
  Card,
  Col,
  Descriptions,
  Drawer,
  Empty,
  Form,
  Input,
  InputNumber,
  Modal,
  Progress,
  Row,
  Select,
  Space,
  Spin,
  Table,
  Tabs,
  Tag,
  Typography,
} from 'antd'
import {
  CheckCircleOutlined,
  ClockCircleOutlined,
  FileProtectOutlined,
  ProjectOutlined,
  ReloadOutlined,
  SearchOutlined,
  ToolOutlined,
} from '@ant-design/icons'
import dayjs from 'dayjs'
import { fetchAcceptanceOverview, signCustomerAcceptance } from '@/api/acceptance'
import { hasPermission, hasRole } from '@/utils/auth'

const { Title, Paragraph, Text } = Typography

const ARRIVAL_STATUS = {
  PENDING: { text: '待到货', color: 'warning' },
  ARRIVED: { text: '已到货', color: 'blue' },
  DEBUGGING: { text: '调试中', color: 'processing' },
  COMPLETED: { text: '已完成', color: 'success' },
  EXCEPTION: { text: '异常', color: 'error' },
}

const RESULT_STATUS = {
  PENDING: { text: '待判定', color: 'default' },
  PASS: { text: '通过', color: 'success' },
  FAIL: { text: '不通过', color: 'error' },
}

const BATCH_TYPE = {
  PRE: { text: '预验收', color: 'blue' },
  FINAL: { text: '终验收', color: 'purple' },
  REWORK: { text: '整改验收', color: 'gold' },
}

const BATCH_STATUS = {
  PENDING: { text: '待验收', color: 'warning' },
  PASSED: { text: '已通过', color: 'success' },
  FAILED: { text: '不通过', color: 'error' },
  CANCELLED: { text: '已取消', color: 'default' },
}

const ACCEPTANCE_STATUS = {
  PENDING: { text: '待签收', color: 'warning' },
  ACCEPTED: { text: '已签收', color: 'success' },
  CONDITIONAL: { text: '有条件接收', color: 'gold' },
  REJECTED: { text: '拒收', color: 'error' },
}

const INVOICE_STATUS = {
  DRAFT: { text: '草稿', color: 'default' },
  ISSUED: { text: '已开票', color: 'success' },
  CANCELLED: { text: '已取消', color: 'default' },
}

const fmtDate = (value) => (value ? dayjs(value).format('YYYY-MM-DD') : '—')
const fmtTime = (value) => (value ? dayjs(value).format('YYYY-MM-DD HH:mm') : '—')
const num = (value) => Number(value || 0)
const qty = (value) => {
  const n = num(value)
  return Number.isInteger(n) ? n.toLocaleString('zh-CN') : n.toFixed(3).replace(/0+$/, '').replace(/\.$/, '')
}
const shortTail = (value, count = 2) => (value ? String(value).split('-').slice(-count).join('-') : '—')
const keywordHit = (values, keyword) =>
  !keyword || values.filter(Boolean).join(' ').toLowerCase().includes(keyword.toLowerCase())
const statusTag = (map, value) => {
  const meta = map[value] || { text: value || '—', color: 'default' }
  return (
    <Tag color={meta.color} bordered={false}>
      {meta.text}
    </Tag>
  )
}
const statusOptions = (map) => [
  { value: 'ALL', label: '全部状态' },
  ...Object.entries(map).map(([value, meta]) => ({ value, label: meta.text })),
]

const projectCell = (record) => (
  <div className="ledger-project-cell">
    <span>{record.projectName || '—'}</span>
    <em>{record.projectCode || ''}</em>
  </div>
)

const stack = (title, sub, mono = false) => (
  <div className="ledger-stack">
    <span className={mono ? 'ledger-code' : undefined}>{title || '—'}</span>
    {sub ? <em>{sub}</em> : null}
  </div>
)

function StatCard({ icon, label, value, extra, tone = '#0f9f6e' }) {
  return (
    <Card className="ap-stat" styles={{ body: { padding: '18px 20px' } }}>
      <div className="ap-stat-top">
        <span className="ap-stat-label">{label}</span>
        <span className="ap-stat-icon" style={{ color: tone, background: `${tone}14` }}>
          {icon}
        </span>
      </div>
      <div className="ap-stat-value">{value}</div>
      {extra ? <div className="ap-stat-extra">{extra}</div> : null}
    </Card>
  )
}

function MiniTable({ columns, rows, empty = '暂无关联记录' }) {
  return (
    <Table
      size="small"
      className="ledger-detail-table"
      rowKey={(row) => `${row.__type || ''}-${row.id ?? row.batchCode ?? row.invoiceCode ?? row.arrivalCode}`}
      columns={columns}
      dataSource={rows || []}
      pagination={false}
      locale={{ emptyText: <Empty image={Empty.PRESENTED_IMAGE_SIMPLE} description={empty} /> }}
    />
  )
}

export default function AcceptanceCenter() {
  const { message } = AntdApp.useApp()
  const navigate = useNavigate()

  const [data, setData] = useState(null)
  const [loading, setLoading] = useState(false)
  const [tab, setTab] = useState('batches')
  const [projectId, setProjectId] = useState('ALL')
  const [status, setStatus] = useState('ALL')
  const [keyword, setKeyword] = useState('')
  const [detail, setDetail] = useState({ open: false, kind: 'batch', record: null })
  const [signTarget, setSignTarget] = useState(null)
  const [signSaving, setSignSaving] = useState(false)
  const [signForm] = Form.useForm()
  const signResult = Form.useWatch('result', signForm)

  const canOpenProject = hasPermission('menu:project')
  const canSignAsCustomer = hasRole('CUSTOMER')
  const summary = data?.summary
  const projects = data?.projects || []

  const load = async () => {
    setLoading(true)
    try {
      const result = await fetchAcceptanceOverview()
      setData(result)
    } catch (err) {
      if (!err?.code) message.error('客户验收数据加载失败')
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    load()
  }, [])

  const statusMap = tab === 'batches' ? BATCH_STATUS : tab === 'arrivals' ? ARRIVAL_STATUS : ACCEPTANCE_STATUS
  const currentStatusOptions = useMemo(() => statusOptions(statusMap), [tab])

  const projectMatch = (record) => projectId === 'ALL' || String(record.projectId || '') === String(projectId)

  const filteredBatches = (data?.acceptanceBatches || []).filter(
    (record) =>
      projectMatch(record) &&
      (status === 'ALL' || record.batchStatus === status) &&
      keywordHit(
        [
          record.batchCode,
          record.projectName,
          record.projectCode,
          record.shipmentCode,
          record.customerSigner,
          record.reportNo,
          record.arrivalCode,
          record.acceptanceCode,
          record.resultSummary,
        ],
        keyword,
      ),
  )

  const filteredArrivals = (data?.arrivals || []).filter(
    (record) =>
      projectMatch(record) &&
      (status === 'ALL' || record.arrivalStatus === status) &&
      keywordHit(
        [
          record.arrivalCode,
          record.projectName,
          record.projectCode,
          record.shipmentCode,
          record.siteOwnerName,
          record.reportNo,
          record.acceptanceCode,
        ],
        keyword,
      ),
  )

  const filteredAcceptances = (data?.customerAcceptances || []).filter(
    (record) =>
      projectMatch(record) &&
      (status === 'ALL' || record.acceptanceStatus === status) &&
      keywordHit(
        [
          record.acceptanceCode,
          record.projectName,
          record.projectCode,
          record.shipmentCode,
          record.signerName,
          record.signerTitle,
          record.arrivalCode,
          record.remark,
        ],
        keyword,
      ),
  )

  const switchTab = (next) => {
    setStatus('ALL')
    setTab(next)
  }

  const openDetail = (kind, record, event) => {
    event?.stopPropagation()
    setDetail({ open: true, kind, record })
  }

  const closeDetail = () => setDetail((prev) => ({ ...prev, open: false }))

  const goProject = (record, kind) => {
    if (!record?.projectId) return
    if (!canOpenProject) {
      message.warning('当前账号未开通项目详情权限，仅可查看汇总数据')
      return
    }
    navigate(`/project/${record.projectId}?tab=${kind === 'acceptance' ? 'delivery' : 'arrival'}`)
  }

  const openSign = (record) => {
    if (!record?.projectId || !record?.id) return
    setSignTarget(record)
    signForm.setFieldsValue({
      result: 'ACCEPTED',
      acceptedQty: record.packingQty ?? record.acceptedQty ?? 0,
      issueCount: 0,
      signerName: record.signerName || undefined,
      signerTitle: record.signerTitle || undefined,
      remark: '',
    })
  }

  const submitSign = async () => {
    try {
      const values = await signForm.validateFields()
      setSignSaving(true)
      await signCustomerAcceptance(signTarget.projectId, signTarget.id, {
        result: values.result,
        acceptedQty: values.acceptedQty,
        issueCount: values.issueCount,
        signerName: values.signerName,
        signerTitle: values.signerTitle,
        remark: values.remark,
      })
      message.success('客户签收登记成功')
      setSignTarget(null)
      closeDetail()
      await load()
    } catch (err) {
      if (!err?.errorFields && !err?.code) message.error('客户签收登记失败')
    } finally {
      setSignSaving(false)
    }
  }

  const rowProps = (kind) => (record) => ({
    onClick: () => openDetail(kind, record),
    style: { cursor: 'pointer' },
  })

  const actionButton = (kind, record) => (
    <Button type="link" size="small" onClick={(event) => openDetail(kind, record, event)}>
      明细
    </Button>
  )

  const tablePagination = (total, pageSize = 8) => ({
    pageSize,
    total,
    showSizeChanger: false,
    showTotal: (value) => `共 ${value} 条`,
    size: 'small',
  })

  const batchColumns = [
    {
      title: '验收批次',
      width: 190,
      render: (_, record) => (
        <div className="ledger-stack">
          <span className="ledger-code">{shortTail(record.batchCode)}</span>
          <em>
            到货 {shortTail(record.arrivalCode)} · 签收 {shortTail(record.acceptanceCode)}
          </em>
        </div>
      ),
    },
    { title: '项目', width: 150, render: (_, record) => projectCell(record) },
    { title: '类型', dataIndex: 'batchType', width: 82, render: (value) => statusTag(BATCH_TYPE, value) },
    { title: '状态', dataIndex: 'batchStatus', width: 88, render: (value) => statusTag(BATCH_STATUS, value) },
    { title: '数量', dataIndex: 'acceptanceQty', width: 70, align: 'right', render: (value) => qty(value) },
    {
      title: '计划 / 实际',
      width: 118,
      render: (_, record) => stack(fmtDate(record.plannedDate), record.actualDate ? fmtDate(record.actualDate) : '待验收'),
    },
    {
      title: '客户验收人',
      width: 104,
      render: (_, record) => stack(record.customerSigner || '—', record.customerTitle || '—'),
    },
    {
      title: '关联发票',
      width: 84,
      render: (_, record) =>
        record.invoiceCount ? stack(`${record.invoiceCount} 张`, `已开 ${record.invoiceIssuedCount}`) : <Text type="secondary">—</Text>,
    },
    {
      title: '问题',
      dataIndex: 'issueCount',
      width: 66,
      align: 'right',
      render: (value) => (num(value) > 0 ? <Text type="danger">{value} 项</Text> : <Text type="secondary">0</Text>),
    },
    { title: '操作', width: 58, fixed: 'right', render: (_, record) => actionButton('batch', record) },
  ]

  const arrivalColumns = [
    {
      title: '到货单',
      width: 190,
      render: (_, record) => (
        <div className="ledger-stack">
          <span className="ledger-code">{shortTail(record.arrivalCode, 3)}</span>
          <em>签收 {shortTail(record.acceptanceCode)}</em>
        </div>
      ),
    },
    { title: '项目', width: 150, render: (_, record) => projectCell(record) },
    { title: '状态', dataIndex: 'arrivalStatus', width: 90, render: (value) => statusTag(ARRIVAL_STATUS, value) },
    { title: '到货日期', dataIndex: 'arrivalDate', width: 104, render: (value) => fmtDate(value) },
    {
      title: '调试周期',
      width: 124,
      render: (_, record) =>
        stack(fmtDate(record.debugStartDate), record.debugDays ? `${record.debugDays} 天` : '未开始'),
    },
    { title: '调试结果', dataIndex: 'debugResult', width: 90, render: (value) => statusTag(RESULT_STATUS, value) },
    { title: '现场负责人', dataIndex: 'siteOwnerName', width: 96, render: (value) => value || '—' },
    {
      title: '验收批次',
      width: 80,
      render: (_, record) => (record.batchCount ? `${record.batchCount} 批` : '—'),
    },
    {
      title: '问题',
      dataIndex: 'issueCount',
      width: 66,
      align: 'right',
      render: (value) => (num(value) > 0 ? <Text type="danger">{value} 项</Text> : <Text type="secondary">0</Text>),
    },
    { title: '操作', width: 58, fixed: 'right', render: (_, record) => actionButton('arrival', record) },
  ]

  const acceptanceColumns = [
    {
      title: '签收单',
      width: 190,
      render: (_, record) => (
        <div className="ledger-stack">
          <span className="ledger-code">{shortTail(record.acceptanceCode, 3)}</span>
          <em>{shortTail(record.arrivalCode)}</em>
        </div>
      ),
    },
    { title: '项目', width: 150, render: (_, record) => projectCell(record) },
    { title: '状态', dataIndex: 'acceptanceStatus', width: 100, render: (value) => statusTag(ACCEPTANCE_STATUS, value) },
    { title: '签收数量', dataIndex: 'acceptedQty', width: 74, align: 'right', render: (value) => qty(value) },
    {
      title: '到货 / 签收',
      width: 122,
      render: (_, record) => stack(fmtDate(record.arrivalDate), record.signDate ? fmtDate(record.signDate) : '待签收'),
    },
    {
      title: '客户签收人',
      width: 100,
      render: (_, record) => stack(record.signerName || '—', record.signerTitle || '—'),
    },
    {
      title: '验收批次',
      width: 80,
      render: (_, record) => (record.batchCount ? `${record.batchCount} 批` : '—'),
    },
    {
      title: '问题',
      dataIndex: 'issueCount',
      width: 66,
      align: 'right',
      render: (value) => (num(value) > 0 ? <Text type="danger">{value} 项</Text> : <Text type="secondary">0</Text>),
    },
    { title: '操作', width: 58, fixed: 'right', render: (_, record) => actionButton('acceptance', record) },
  ]

  const tableKey = `${tab}-${projectId}-${status}-${keyword}`
  const detailRecord = detail.record
  const drawerTitle = {
    batch: '验收批次明细',
    arrival: '到货调试明细',
    acceptance: '客户签收明细',
  }[detail.kind]

  const relatedBatches = detailRecord
    ? (data?.acceptanceBatches || []).filter(
        (row) =>
          row.shipmentId === detailRecord.shipmentId &&
          !(detail.kind === 'batch' && row.batchCode === detailRecord.batchCode),
      )
    : []

  const relatedBatchColumns = [
    {
      title: '验收批次',
      width: 200,
      render: (_, record) => <span className="ledger-code">{record.batchCode}</span>,
    },
    { title: '类型', dataIndex: 'batchType', width: 82, render: (value) => statusTag(BATCH_TYPE, value) },
    { title: '状态', dataIndex: 'batchStatus', width: 88, render: (value) => statusTag(BATCH_STATUS, value) },
    { title: '计划 / 实际', width: 118, render: (_, record) => `${fmtDate(record.plannedDate)} / ${fmtDate(record.actualDate)}` },
    { title: '验收人', dataIndex: 'customerSigner', width: 90, render: (value) => value || '—' },
  ]

  const invoiceColumns = [
    {
      title: '发票',
      width: 210,
      render: (_, record) => stack(record.invoiceCode, record.invoiceNo || '待开票'),
    },
    { title: '状态', dataIndex: 'invoiceStatus', width: 90, render: (value) => statusTag(INVOICE_STATUS, value) },
    {
      title: '金额',
      width: 120,
      align: 'right',
      render: (_, record) => `¥ ${num(record.amount).toLocaleString('zh-CN', { minimumFractionDigits: 2 })}`,
    },
    { title: '开票日期', dataIndex: 'invoiceDate', width: 110, render: (value) => fmtDate(value) },
  ]

  const drawerDescriptions = () => {
    const record = detailRecord
    if (!record) return null

    if (detail.kind === 'batch') {
      return (
        <Descriptions size="small" column={2} bordered>
          <Descriptions.Item label="验收批次号" span={2}>
            <span className="ledger-code">{record.batchCode}</span>
          </Descriptions.Item>
          <Descriptions.Item label="项目">{record.projectName || '—'}</Descriptions.Item>
          <Descriptions.Item label="项目编号">{record.projectCode || '—'}</Descriptions.Item>
          <Descriptions.Item label="批次类型">{statusTag(BATCH_TYPE, record.batchType)}</Descriptions.Item>
          <Descriptions.Item label="批次状态">{statusTag(BATCH_STATUS, record.batchStatus)}</Descriptions.Item>
          <Descriptions.Item label="验收数量">{qty(record.acceptanceQty)}</Descriptions.Item>
          <Descriptions.Item label="遗留问题">
            {num(record.issueCount) > 0 ? <Text type="danger">{record.issueCount} 项</Text> : '0 项'}
          </Descriptions.Item>
          <Descriptions.Item label="计划日期">{fmtDate(record.plannedDate)}</Descriptions.Item>
          <Descriptions.Item label="实际日期">{fmtDate(record.actualDate)}</Descriptions.Item>
          <Descriptions.Item label="客户验收人">{record.customerSigner || '—'}</Descriptions.Item>
          <Descriptions.Item label="验收人职务">{record.customerTitle || '—'}</Descriptions.Item>
          <Descriptions.Item label="验收报告号">{record.reportNo || '—'}</Descriptions.Item>
          <Descriptions.Item label="关联发票">
            {record.invoiceCount} 张 · ¥{record.invoiceAmount.toLocaleString('zh-CN')}
          </Descriptions.Item>
          <Descriptions.Item label="出货单">{record.shipmentCode || '—'}</Descriptions.Item>
          <Descriptions.Item label="到货 / 签收">
            {record.arrivalCode || '—'} / {record.acceptanceCode || '—'}
          </Descriptions.Item>
          <Descriptions.Item label="创建人 / 时间">
            {record.creatorName || '—'} / {fmtTime(record.createdAt)}
          </Descriptions.Item>
          <Descriptions.Item label="确认人 / 时间">
            {record.confirmerName || '—'} / {fmtTime(record.confirmedAt)}
          </Descriptions.Item>
          <Descriptions.Item label="验收结论" span={2}>
            {record.resultSummary || '—'}
          </Descriptions.Item>
          <Descriptions.Item label="备注" span={2}>
            {record.remark || '—'}
          </Descriptions.Item>
        </Descriptions>
      )
    }

    if (detail.kind === 'arrival') {
      return (
        <Descriptions size="small" column={2} bordered>
          <Descriptions.Item label="到货单号" span={2}>
            <span className="ledger-code">{record.arrivalCode}</span>
          </Descriptions.Item>
          <Descriptions.Item label="项目">{record.projectName || '—'}</Descriptions.Item>
          <Descriptions.Item label="项目编号">{record.projectCode || '—'}</Descriptions.Item>
          <Descriptions.Item label="到货状态">{statusTag(ARRIVAL_STATUS, record.arrivalStatus)}</Descriptions.Item>
          <Descriptions.Item label="到货数量">{qty(record.arrivalQty)}</Descriptions.Item>
          <Descriptions.Item label="到货日期">{fmtDate(record.arrivalDate)}</Descriptions.Item>
          <Descriptions.Item label="调试开始">{fmtDate(record.debugStartDate)}</Descriptions.Item>
          <Descriptions.Item label="调试完成">{fmtDate(record.debugEndDate)}</Descriptions.Item>
          <Descriptions.Item label="调试周期">{record.debugDays ? `${record.debugDays} 天` : '—'}</Descriptions.Item>
          <Descriptions.Item label="到货检查">{statusTag(RESULT_STATUS, record.checkResult)}</Descriptions.Item>
          <Descriptions.Item label="调试结果">{statusTag(RESULT_STATUS, record.debugResult)}</Descriptions.Item>
          <Descriptions.Item label="现场负责人">{record.siteOwnerName || '—'}</Descriptions.Item>
          <Descriptions.Item label="完成人 / 时间">
            {record.completerName || '—'} / {fmtTime(record.completedAt)}
          </Descriptions.Item>
          <Descriptions.Item label="调试报告号">{record.reportNo || '—'}</Descriptions.Item>
          <Descriptions.Item label="遗留问题">
            {num(record.issueCount) > 0 ? <Text type="danger">{record.issueCount} 项</Text> : '0 项'}
          </Descriptions.Item>
          <Descriptions.Item label="出货单">{record.shipmentCode || '—'}</Descriptions.Item>
          <Descriptions.Item label="客户签收">{record.acceptanceCode || '未生成'}</Descriptions.Item>
          <Descriptions.Item label="备注" span={2}>
            {record.remark || '—'}
          </Descriptions.Item>
        </Descriptions>
      )
    }

    return (
      <Descriptions size="small" column={2} bordered>
        <Descriptions.Item label="签收单号" span={2}>
          <span className="ledger-code">{record.acceptanceCode}</span>
        </Descriptions.Item>
        <Descriptions.Item label="项目">{record.projectName || '—'}</Descriptions.Item>
        <Descriptions.Item label="项目编号">{record.projectCode || '—'}</Descriptions.Item>
        <Descriptions.Item label="签收状态">{statusTag(ACCEPTANCE_STATUS, record.acceptanceStatus)}</Descriptions.Item>
        <Descriptions.Item label="签收数量">{qty(record.acceptedQty)}</Descriptions.Item>
        <Descriptions.Item label="到货日期">{fmtDate(record.arrivalDate)}</Descriptions.Item>
        <Descriptions.Item label="签收日期">{fmtDate(record.signDate)}</Descriptions.Item>
        <Descriptions.Item label="客户签收人">{record.signerName || '—'}</Descriptions.Item>
        <Descriptions.Item label="签收人职务">{record.signerTitle || '—'}</Descriptions.Item>
        <Descriptions.Item label="遗留问题">
          {num(record.issueCount) > 0 ? <Text type="danger">{record.issueCount} 项</Text> : '0 项'}
        </Descriptions.Item>
        <Descriptions.Item label="登记人">{record.signerRealName || '—'}</Descriptions.Item>
        <Descriptions.Item label="出货单">{record.shipmentCode || '—'}</Descriptions.Item>
        <Descriptions.Item label="到货单">{record.arrivalCode || '—'}</Descriptions.Item>
        <Descriptions.Item label="验收批次">{record.batchCount} 批</Descriptions.Item>
        <Descriptions.Item label="登记时间">{fmtTime(record.signedAt)}</Descriptions.Item>
        <Descriptions.Item label="备注" span={2}>
          {record.remark || '—'}
        </Descriptions.Item>
      </Descriptions>
    )
  }

  const s = summary

  return (
    <div className="page-wrap acceptance-center">
      <div className="task-page-head">
        <div>
          <Title level={4} style={{ margin: 0 }}>
            客户验收
          </Title>
          <Paragraph type="secondary" style={{ margin: '6px 0 0' }}>
            跨项目汇总到货调试、预验收 / 终验收批次与客户签收，展示验收覆盖率、批次通过率与遗留问题；验收动作进入项目详情完成。
          </Paragraph>
        </div>
        <Space wrap>
          <span className="ledger-sync">数据来自 MySQL · {s ? fmtTime(data?.generatedAt) : '加载中'}</span>
          <Button icon={<ReloadOutlined />} loading={loading} onClick={load}>
            刷新
          </Button>
        </Space>
      </div>

      <Row gutter={[14, 14]} className="ledger-kpi">
        <Col xs={24} sm={12} xl={6}>
          <StatCard
            icon={<ProjectOutlined />}
            label="验收覆盖"
            value={s?.coverageProjectCount ?? '—'}
            extra={s ? `已闭环 ${s.closedProjectCount} · 全部 ${s.projectTotal} 个项目` : '加载中'}
            tone="#0f9f6e"
          />
        </Col>
        <Col xs={24} sm={12} xl={6}>
          <StatCard
            icon={<ToolOutlined />}
            label="到货调试"
            value={s?.arrivalTotal ?? '—'}
            extra={s ? `完成 ${s.arrivalCompleted} · 异常 ${s.arrivalException}` : '加载中'}
            tone="#2f6bff"
          />
        </Col>
        <Col xs={24} sm={12} xl={6}>
          <StatCard
            icon={<FileProtectOutlined />}
            label="验收批次"
            value={s?.batchTotal ?? '—'}
            extra={s ? `通过 ${s.batchPassed} · 待验收 ${s.batchPending}` : '加载中'}
            tone="#7a5af8"
          />
        </Col>
        <Col xs={24} sm={12} xl={6}>
          <StatCard
            icon={<CheckCircleOutlined />}
            label="验收通过率"
            value={s?.batchPassed + s?.batchFailed ? `${s.batchPassRate}%` : '—'}
            extra={s ? `已判 ${s.batchPassed + s.batchFailed} · 待验收 ${s.batchPending}` : '加载中'}
            tone="#14b8a6"
          />
        </Col>
      </Row>

      <Card className="ledger-flow-card" styles={{ body: { padding: '14px 16px' } }} loading={!s}>
        <div className="ledger-flow-head">
          <span>验收推进链路</span>
          <em>从现场到货调试到批次验收与客户签收</em>
        </div>
        <div className="ledger-flow">
          <div className="ledger-flow-step">
            <div className="ledger-flow-label">到货调试</div>
            <div className="ledger-flow-value">{s?.arrivalTotal ?? '—'}</div>
            <div className="ledger-flow-extra">完成 {s?.arrivalCompleted ?? '—'} · 异常 {s?.arrivalException ?? '—'}</div>
          </div>
          <div className="ledger-flow-step">
            <div className="ledger-flow-label">验收批次</div>
            <div className="ledger-flow-value">{s?.batchTotal ?? '—'}</div>
            <div className="ledger-flow-extra">预验收 {s?.batchPre ?? '—'} · 终验收 {s?.batchFinal ?? '—'}</div>
          </div>
          <div className="ledger-flow-step">
            <div className="ledger-flow-label">验收通过</div>
            <div className="ledger-flow-value">{s?.batchPassed ?? '—'}</div>
            <div className="ledger-flow-extra">通过率 {s?.batchPassRate ?? '—'}% · 待验收 {s?.batchPending ?? '—'}</div>
          </div>
          <div className="ledger-flow-step">
            <div className="ledger-flow-label">客户签收</div>
            <div className="ledger-flow-value">{s?.acceptanceSigned ?? '—'}</div>
            <div className="ledger-flow-extra">签收率 {s?.signRate ?? '—'}% · 待签收 {s?.acceptancePending ?? '—'}</div>
          </div>
        </div>
      </Card>

      <Card className="ledger-main-card" styles={{ body: { padding: '16px 18px 8px' } }}>
        <Spin spinning={loading}>
          <div className="ledger-toolbar">
            <Select
              className="ledger-project-select"
              value={projectId}
              onChange={(value) => {
                setProjectId(value)
                setStatus('ALL')
              }}
              options={[
                { value: 'ALL', label: `全部项目（${projects.length}）` },
                ...projects.map((project) => ({
                  value: String(project.id),
                  label: `${project.projectName} · ${project.projectCode}`,
                })),
              ]}
            />
            <Input
              className="ledger-search"
              allowClear
              prefix={<SearchOutlined />}
              value={keyword}
              onChange={(event) => setKeyword(event.target.value)}
              placeholder={
                tab === 'batches'
                  ? '搜索批次、项目、验收人、报告号'
                  : tab === 'arrivals'
                    ? '搜索到货单、项目、现场负责人'
                    : '搜索签收单、项目、客户签收人'
              }
            />
            <Select className="ledger-status-select" value={status} onChange={setStatus} options={currentStatusOptions} />
            <span className="ledger-result-count">
              {tab === 'batches'
                ? `筛出 ${filteredBatches.length} 个验收批次`
                : tab === 'arrivals'
                  ? `筛出 ${filteredArrivals.length} 条到货记录`
                  : `筛出 ${filteredAcceptances.length} 张签收单`}
            </span>
          </div>

          <Tabs
            className="ledger-tabs"
            activeKey={tab}
            onChange={switchTab}
            items={[
              {
                key: 'batches',
                label: (
                  <span>
                    验收批次 <span className="ledger-tab-count">{s?.batchTotal ?? 0}</span>
                  </span>
                ),
                children: (
                  <Table
                    key={`batches-${tableKey}`}
                    size="middle"
                    className="ledger-table"
                    rowKey="id"
                    columns={batchColumns}
                    dataSource={filteredBatches}
                    pagination={tablePagination(filteredBatches.length)}
                    scroll={{ x: 1150 }}
                    onRow={rowProps('batch')}
                    locale={{
                      emptyText: <Empty image={Empty.PRESENTED_IMAGE_SIMPLE} description="当前筛选下没有验收批次" />,
                    }}
                  />
                ),
              },
              {
                key: 'arrivals',
                label: (
                  <span>
                    到货调试 <span className="ledger-tab-count">{s?.arrivalTotal ?? 0}</span>
                  </span>
                ),
                children: (
                  <Table
                    key={`arrivals-${tableKey}`}
                    size="middle"
                    className="ledger-table"
                    rowKey="id"
                    columns={arrivalColumns}
                    dataSource={filteredArrivals}
                    pagination={tablePagination(filteredArrivals.length)}
                    scroll={{ x: 1150 }}
                    onRow={rowProps('arrival')}
                    locale={{
                      emptyText: <Empty image={Empty.PRESENTED_IMAGE_SIMPLE} description="当前筛选下没有到货记录" />,
                    }}
                  />
                ),
              },
              {
                key: 'acceptances',
                label: (
                  <span>
                    客户签收 <span className="ledger-tab-count">{s?.acceptanceTotal ?? 0}</span>
                  </span>
                ),
                children: (
                  <Table
                    key={`acceptances-${tableKey}`}
                    size="middle"
                    className="ledger-table"
                    rowKey="id"
                    columns={acceptanceColumns}
                    dataSource={filteredAcceptances}
                    pagination={tablePagination(filteredAcceptances.length)}
                    scroll={{ x: 1150 }}
                    onRow={rowProps('acceptance')}
                    locale={{
                      emptyText: <Empty image={Empty.PRESENTED_IMAGE_SIMPLE} description="当前筛选下没有客户签收单" />,
                    }}
                  />
                ),
              },
            ]}
          />
        </Spin>
      </Card>

      <Drawer
        width="min(1000px, 94vw)"
        open={detail.open}
        onClose={closeDetail}
        title={drawerTitle}
        destroyOnClose
        className="ledger-drawer"
        extra={
          detailRecord ? (
            <Space>
              {canSignAsCustomer && detail.kind === 'acceptance' && detailRecord.acceptanceStatus === 'PENDING' ? (
                <Button type="primary" onClick={() => openSign(detailRecord)}>
                  客户签收登记
                </Button>
              ) : null}
              {canOpenProject ? (
                <Button onClick={() => goProject(detailRecord, detail.kind)}>进入项目详情</Button>
              ) : null}
            </Space>
          ) : null
        }
      >
        {detailRecord ? (
          <>
            {drawerDescriptions()}
            {detail.kind === 'batch' && detailRecord.invoiceCount ? (
              <>
                <div className="ledger-drawer-section-title">关联发票</div>
                <MiniTable columns={invoiceColumns} rows={detailRecord.invoices || []} empty="没有关联发票" />
              </>
            ) : null}
            {['batch', 'arrival', 'acceptance'].includes(detail.kind) ? (
              <>
                <div className="ledger-drawer-section-title">关联验收批次</div>
                <MiniTable columns={relatedBatchColumns} rows={relatedBatches} empty="该出货批次暂无其他验收批次" />
              </>
            ) : null}
            <div className="ledger-drawer-note">
              <span>{canSignAsCustomer ? '客户视图' : '只读视图'}</span>
              <em>
                {canSignAsCustomer
                  ? '待签收单据可在右上角完成「客户签收登记」，结论为通过、有条件接收或拒收；拒收必须填写原因。'
                  : '到货登记、调试动作、验收批次建立与结果登记请进入项目详情「到货与验收」页签完成；客户签收由客户账号在本页完成。'}
              </em>
            </div>
          </>
        ) : null}
      </Drawer>

      <Modal
        open={Boolean(signTarget)}
        title={`客户签收登记${signTarget?.acceptanceCode ? ` · ${signTarget.acceptanceCode}` : ''}`}
        okText="提交签收"
        confirmLoading={signSaving}
        onOk={submitSign}
        onCancel={() => setSignTarget(null)}
        destroyOnHidden
        width={560}
      >
        <Form form={signForm} layout="vertical" preserve={false}>
          <Row gutter={16}>
            <Col span={12}>
              <Form.Item name="result" label="签收结论" rules={[{ required: true, message: '请选择签收结论' }]}>
                <Select
                  options={[
                    { value: 'ACCEPTED', label: '通过验收' },
                    { value: 'CONDITIONAL', label: '有条件接收' },
                    { value: 'REJECTED', label: '拒收' },
                  ]}
                />
              </Form.Item>
            </Col>
            <Col span={12}>
              <Form.Item
                name="acceptedQty"
                label={`签收数量（装箱数 ${qty(signTarget?.packingQty)}）`}
                rules={[{ required: true, message: '请填写签收数量' }]}
              >
                <InputNumber min={0} max={Number(signTarget?.packingQty || 0)} precision={3} style={{ width: '100%' }} />
              </Form.Item>
            </Col>
          </Row>
          <Row gutter={16}>
            <Col span={12}>
              <Form.Item name="signerName" label="客户签收人">
                <Input placeholder="默认取当前登录账号" />
              </Form.Item>
            </Col>
            <Col span={12}>
              <Form.Item name="signerTitle" label="客户签收人职务">
                <Input placeholder="如：设备部经理" />
              </Form.Item>
            </Col>
          </Row>
          {signResult !== 'ACCEPTED' ? (
            <Form.Item name="issueCount" label="问题数量">
              <InputNumber min={0} precision={0} style={{ width: '100%' }} />
            </Form.Item>
          ) : null}
          <Form.Item
            name="remark"
            label={signResult === 'REJECTED' ? '拒收原因' : '签收备注'}
            rules={signResult === 'REJECTED' ? [{ required: true, message: '拒收必须填写原因' }] : []}
          >
            <Input.TextArea rows={3} maxLength={200} showCount placeholder="记录验收结论、整改要求等" />
          </Form.Item>
        </Form>
      </Modal>
    </div>
  )
}
