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
  Input,
  Progress,
  Row,
  Select,
  Space,
  Spin,
  Table,
  Tabs,
  Tag,
  Tooltip,
  Typography,
} from 'antd'
import {
  ExperimentOutlined,
  FileDoneOutlined,
  ReloadOutlined,
  SafetyCertificateOutlined,
  SearchOutlined,
  TruckOutlined,
} from '@ant-design/icons'
import dayjs from 'dayjs'
import { fetchProductionOverview } from '@/api/production'
import { hasPermission } from '@/utils/auth'

const { Title, Paragraph, Text } = Typography

const NOTICE_STATUS = {
  DRAFT: { text: '草稿', color: 'default' },
  RELEASED: { text: '已下发', color: 'processing' },
  IN_PROGRESS: { text: '执行中', color: 'processing' },
  COMPLETED: { text: '已完成', color: 'success' },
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

const DEBUG_RESULT = {
  PENDING: { text: '待调试', color: 'default' },
  PASS: { text: '通过', color: 'success' },
  FAIL: { text: '未通过', color: 'error' },
}

const OQC_STATUS = {
  PENDING: { text: '待检验', color: 'warning' },
  PASSED: { text: '合格', color: 'success' },
  FAILED: { text: '不合格', color: 'error' },
  CONCESSION: { text: '让步接收', color: 'gold' },
}

const SHIPMENT_STATUS = {
  DRAFT: { text: '待出货', color: 'warning' },
  SHIPPED: { text: '已出货', color: 'success' },
  CANCELLED: { text: '已取消', color: 'default' },
}

const CUSTOMS_STATUS = {
  DRAFT: { text: '待申报', color: 'warning' },
  SUBMITTED: { text: '已递交', color: 'processing' },
  RELEASED: { text: '已放行', color: 'success' },
  EXEMPT: { text: '免申报', color: 'blue' },
  CANCELLED: { text: '已取消', color: 'default' },
}

const STATUS_MAPS = {
  notices: NOTICE_STATUS,
  executions: PRODUCTION_STATUS,
  oqc: OQC_STATUS,
  shipments: SHIPMENT_STATUS,
}

const fmtDate = (value) => (value ? dayjs(value).format('YYYY-MM-DD') : '—')
const fmtShort = (value) => (value ? dayjs(value).format('MM-DD') : '—')
const fmtTime = (value) => (value ? dayjs(value).format('YYYY-MM-DD HH:mm') : '—')
const num = (value) => Number(value || 0)
const qty = (value) => {
  const n = num(value)
  return Number.isInteger(n) ? n.toLocaleString('zh-CN') : n.toFixed(3).replace(/0+$/, '').replace(/\.$/, '')
}
const shortRange = (start, end) => {
  if (!start && !end) return '—'
  if (start && end) return `${fmtShort(start)} → ${fmtShort(end)}`
  return fmtShort(start || end)
}
const shortCode = (value) => (value ? String(value).split('-').slice(-1)[0] : '—')
const fullRange = (start, end) => {
  if (!start && !end) return '—'
  if (start && end) return `${fmtDate(start)} → ${fmtDate(end)}`
  return fmtDate(start || end)
}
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
  <div className="prod-project-cell">
    <span>{record.projectName || '—'}</span>
    <em>{record.projectCode || ''}</em>
  </div>
)

const stack = (title, sub, mono = false) => (
  <div className="prod-stack">
    <span className={mono ? 'prod-code' : undefined}>{title || '—'}</span>
    {sub ? <em>{sub}</em> : null}
  </div>
)

function StatCard({ icon, label, value, extra, tone = '#2f6bff' }) {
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

function MiniTable({ columns, rows, empty = '暂无关联单据' }) {
  return (
    <Table
      size="small"
      className="prod-detail-table"
      rowKey="id"
      columns={columns}
      dataSource={rows || []}
      pagination={false}
      locale={{ emptyText: <Empty image={Empty.PRESENTED_IMAGE_SIMPLE} description={empty} /> }}
    />
  )
}

export default function ProductionCenter() {
  const { message } = AntdApp.useApp()
  const navigate = useNavigate()

  const [data, setData] = useState(null)
  const [loading, setLoading] = useState(false)
  const [tab, setTab] = useState('executions')
  const [projectId, setProjectId] = useState('ALL')
  const [status, setStatus] = useState('ALL')
  const [keyword, setKeyword] = useState('')
  const [detail, setDetail] = useState({ open: false, kind: 'execution', record: null })

  const canOpenProject = hasPermission('menu:project')

  const load = async () => {
    setLoading(true)
    try {
      const result = await fetchProductionOverview()
      setData(result)
    } catch (err) {
      if (!err?.code) message.error('生产与出货数据加载失败')
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    load()
  }, [])

  const summary = data?.summary
  const projects = data?.projects || []

  const currentStatusMap = STATUS_MAPS[tab] || null
  const currentStatusOptions = useMemo(
    () => (currentStatusMap ? statusOptions(currentStatusMap) : []),
    [tab],
  )

  const projectMatch = (record) => projectId === 'ALL' || String(record.projectId || '') === String(projectId)

  const filteredNotices = (data?.notices || []).filter(
    (record) =>
      projectMatch(record) &&
      (status === 'ALL' || record.noticeStatus === status) &&
      keywordHit(
        [record.noticeNo, record.projectName, record.projectCode, record.planOwnerName, record.issuerName],
        keyword,
      ),
  )

  const filteredExecutions = (data?.executions || []).filter(
    (record) =>
      projectMatch(record) &&
      (status === 'ALL' || record.productionStatus === status) &&
      keywordHit(
        [
          record.executionCode,
          record.noticeNo,
          record.projectName,
          record.projectCode,
          record.assemblyOwner?.realName,
          record.debugOwner?.realName,
          record.latestOqcCode,
          record.shipmentCode,
        ],
        keyword,
      ),
  )

  const filteredOqc = (data?.oqcInspections || []).filter(
    (record) =>
      projectMatch(record) &&
      (status === 'ALL' || record.oqcStatus === status) &&
      keywordHit(
        [
          record.oqcCode,
          record.executionCode,
          record.noticeNo,
          record.projectName,
          record.projectCode,
          record.shipmentCode,
          record.customsCode,
        ],
        keyword,
      ),
  )

  const filteredShipments = (data?.shipments || []).filter(
    (record) =>
      projectMatch(record) &&
      (status === 'ALL' || record.shipmentStatus === status) &&
      keywordHit(
        [
          record.shipmentCode,
          record.oqcCode,
          record.noticeNo,
          record.projectName,
          record.projectCode,
          record.carrier,
          record.trackingNo,
          record.customsCode,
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

  const goProject = (record) => {
    if (!record?.projectId) return
    if (!canOpenProject) {
      message.warning('当前账号未开通项目详情权限，仅可查看汇总数据')
      return
    }
    navigate(`/project/${record.projectId}?tab=production`)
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

  const noticeColumns = [
    {
      title: '通知单号',
      dataIndex: 'noticeNo',
      width: 196,
      render: (value, record) => stack(value, `V${record.version} · ${record.executionCount || 0} 张执行单`, true),
    },
    { title: '项目', width: 188, render: (_, record) => projectCell(record) },
    { title: '状态', dataIndex: 'noticeStatus', width: 94, render: (value) => statusTag(NOTICE_STATUS, value) },
    {
      title: '装配计划',
      width: 142,
      render: (_, record) => stack(shortRange(record.plannedAssemblyStart, record.plannedAssemblyEnd), '计划区间'),
    },
    {
      title: '调试计划',
      width: 142,
      render: (_, record) => stack(shortRange(record.plannedDebugStart, record.plannedDebugEnd), '计划区间'),
    },
    {
      title: '计划交付',
      dataIndex: 'plannedDeliveryDate',
      width: 124,
      render: (value, record) =>
        record.overdueDays ? (
          <div className="prod-overdue">
            <span>{fmtDate(value)}</span>
            <em>逾期 {record.overdueDays} 天</em>
          </div>
        ) : (
          fmtDate(value)
        ),
    },
    {
      title: '负责人 / 下发',
      width: 132,
      render: (_, record) => stack(record.planOwnerName || '—', record.issuedAt ? fmtDate(record.issuedAt) : '未下发'),
    },
    { title: '操作', width: 70, fixed: 'right', render: (_, record) => actionButton('notice', record) },
  ]

  const executionColumns = [
    {
      title: '执行单号',
      dataIndex: 'executionCode',
      width: 200,
      render: (value, record) => stack(value, `来源 ${record.noticeNo || '—'}`, true),
    },
    { title: '项目', width: 170, render: (_, record) => projectCell(record) },
    {
      title: '状态',
      dataIndex: 'productionStatus',
      width: 90,
      render: (value) => statusTag(PRODUCTION_STATUS, value),
    },
    {
      title: '装配',
      width: 152,
      render: (_, record) =>
        stack(
          shortRange(record.assemblyStartDate, record.assemblyEndDate),
          record.assemblyOwner?.realName ? `负责人 ${record.assemblyOwner.realName}` : '待分配',
        ),
    },
    {
      title: '调试',
      width: 156,
      render: (_, record) =>
        stack(
          shortRange(record.debugStartDate, record.debugEndDate),
          record.debugResult === 'FAIL'
            ? `未通过 · 问题 ${record.issueCount || 0}`
            : record.debugResult === 'PASS'
              ? '调试通过'
              : '待调试',
        ),
    },
    {
      title: '数量',
      dataIndex: 'assemblyQty',
      width: 72,
      align: 'right',
      render: (value) => `${qty(value)} 套`,
    },
    {
      title: 'OQC / 出货',
      width: 190,
      render: (_, record) =>
        record.latestOqcCode ? (
          <div className="prod-stack">
            <span className="prod-code">{record.latestOqcCode}</span>
            <Space size={4} wrap>
              {statusTag(OQC_STATUS, record.latestOqcStatus)}
              {record.shipmentCode ? <span className="prod-sub-code">{record.shipmentCode}</span> : null}
            </Space>
          </div>
        ) : (
          <Text type="secondary">未生成 OQC</Text>
        ),
    },
    { title: '操作', width: 70, fixed: 'right', render: (_, record) => actionButton('execution', record) },
  ]

  const oqcColumns = [
    {
      title: 'OQC 单号',
      dataIndex: 'oqcCode',
      width: 195,
      render: (value, record) => stack(value, `来源 ${record.noticeNo || '—'}`, true),
    },
    { title: '项目', width: 145, render: (_, record) => projectCell(record) },
    {
      title: '执行单',
      dataIndex: 'executionCode',
      width: 188,
      render: (value, record) =>
        stack(value, PRODUCTION_STATUS[record.executionStatus]?.text || '—', true),
    },
    { title: '状态', dataIndex: 'oqcStatus', width: 82, render: (value) => statusTag(OQC_STATUS, value) },
    {
      title: '送检 / 合格 / NG',
      width: 108,
      align: 'right',
      render: (_, record) => (
        <span>
          {qty(record.inspectionQty)} / {qty(record.passQty)} /{' '}
          <Text type={num(record.ngQty) > 0 ? 'danger' : 'secondary'}>{qty(record.ngQty)}</Text>
        </span>
      ),
    },
    {
      title: '合格率',
      width: 102,
      render: (_, record) => (
        <div className="prod-rate">
          <Progress
            percent={record.oqcStatus === 'PENDING' ? 0 : record.passRate}
            size="small"
            showInfo={false}
            strokeColor={
              record.oqcStatus === 'PENDING' ? '#cbd5e1' : record.passRate === 100 ? '#16b364' : '#f79009'
            }
          />
          <span>{record.oqcStatus === 'PENDING' ? '待检' : `${record.passRate}%`}</span>
        </div>
      ),
    },
    {
      title: '检验人 / 时间',
      width: 112,
      render: (_, record) => stack(record.inspector?.realName || '—', record.inspectedAt ? fmtTime(record.inspectedAt) : '待检验'),
    },
    {
      title: '出货 / 报关',
      width: 118,
      render: (_, record) =>
        record.shipmentCode ? (
          <div className="prod-stack">
            <span>
              <span className="prod-code">{shortCode(record.shipmentCode)}</span>{' '}
              {statusTag(SHIPMENT_STATUS, record.shipmentStatus)}
            </span>
            <em>{record.customsStatus ? `报关${CUSTOMS_STATUS[record.customsStatus]?.text || ''}` : '未报关'}</em>
          </div>
        ) : (
          <Text type="secondary">未建出货单</Text>
        ),
    },
    { title: '操作', width: 58, fixed: 'right', render: (_, record) => actionButton('oqc', record) },
  ]

  const shipmentColumns = [
    {
      title: '出货单号',
      dataIndex: 'shipmentCode',
      width: 195,
      render: (value, record) => stack(value, `通知 ${record.noticeNo || '—'}`, true),
    },
    { title: '项目', width: 170, render: (_, record) => projectCell(record) },
    {
      title: '来源 OQC',
      dataIndex: 'oqcCode',
      width: 158,
      render: (value, record) => (
        <div className="prod-stack">
          <span className="prod-code">{shortCode(value)}</span>
          <em>{record.oqc?.oqcStatus ? OQC_STATUS[record.oqc.oqcStatus]?.text : '—'}</em>
        </div>
      ),
    },
    { title: '状态', dataIndex: 'shipmentStatus', width: 88, render: (value) => statusTag(SHIPMENT_STATUS, value) },
    {
      title: '数量 / 包装',
      width: 110,
      align: 'right',
      render: (_, record) => `${qty(record.packingQty)} 套 · ${num(record.packageCount)} 件`,
    },
    {
      title: 'ETD / 实际',
      width: 134,
      render: (_, record) => (
        <div className="prod-stack">
          <span>{fmtDate(record.etd)}</span>
          <em className={record.shipDate ? (record.onTime ? 'prod-on-time' : 'prod-late') : undefined}>
            {record.shipDate ? `${record.onTime ? '准期' : '晚于 ETD'} · ${fmtDate(record.shipDate)}` : '待出货'}
          </em>
        </div>
      ),
    },
    {
      title: '承运 / 运单',
      width: 140,
      render: (_, record) => stack(record.carrier || '—', record.trackingNo || '未录运单'),
    },
    {
      title: '报关',
      width: 96,
      render: (_, record) =>
        record.customsStatus ? statusTag(CUSTOMS_STATUS, record.customsStatus) : <Text type="secondary">—</Text>,
    },
    { title: '操作', width: 58, fixed: 'right', render: (_, record) => actionButton('shipment', record) },
  ]

  const tableKey = `${tab}-${projectId}-${status}-${keyword}`

  const detailRecord = detail.record
  const drawerTitle = {
    notice: '生产通知单明细',
    execution: '生产执行单明细',
    oqc: 'OQC 出货检验明细',
    shipment: '出货单明细',
  }[detail.kind]

  const relatedExecutions = detailRecord
    ? (data?.executions || []).filter((row) => row.noticeId === detailRecord.id)
    : []
  const relatedOqc = detailRecord
    ? (data?.oqcInspections || []).filter((row) => row.executionId === detailRecord.id)
    : []

  const executionMiniColumns = [
    { title: '执行单号', dataIndex: 'executionCode', width: 230, render: (value) => <span className="prod-code">{value}</span> },
    { title: '状态', dataIndex: 'productionStatus', width: 100, render: (value) => statusTag(PRODUCTION_STATUS, value) },
    {
      title: '装配',
      width: 148,
      render: (_, record) => shortRange(record.assemblyStartDate, record.assemblyEndDate),
    },
    {
      title: '调试',
      width: 142,
      render: (_, record) => shortRange(record.debugStartDate, record.debugEndDate),
    },
    { title: '数量', dataIndex: 'assemblyQty', width: 80, align: 'right', render: (value) => `${qty(value)} 套` },
  ]

  const oqcMiniColumns = [
    { title: 'OQC 单号', dataIndex: 'oqcCode', width: 220, render: (value) => <span className="prod-code">{value}</span> },
    { title: '状态', dataIndex: 'oqcStatus', width: 100, render: (value) => statusTag(OQC_STATUS, value) },
    {
      title: '送检 / 合格 / NG',
      width: 146,
      render: (_, record) => `${qty(record.inspectionQty)} / ${qty(record.passQty)} / ${qty(record.ngQty)}`,
    },
    {
      title: '出货单',
      width: 190,
      render: (_, record) =>
        record.shipmentCode ? (
          <div className="prod-stack">
            <span className="prod-code">{record.shipmentCode}</span>
            <em>{SHIPMENT_STATUS[record.shipmentStatus]?.text || '—'}</em>
          </div>
        ) : (
          '—'
        ),
    },
  ]

  const detailDescriptions = () => {
    const record = detailRecord
    if (!record) return null

    if (detail.kind === 'notice') {
      return (
        <Descriptions size="small" column={2} bordered>
          <Descriptions.Item label="通知单号" span={2}>
            <span className="prod-code">{record.noticeNo}</span>
          </Descriptions.Item>
          <Descriptions.Item label="项目">{record.projectName || '—'}</Descriptions.Item>
          <Descriptions.Item label="项目编号">{record.projectCode || '—'}</Descriptions.Item>
          <Descriptions.Item label="版本 / 状态">
            V{record.version} {statusTag(NOTICE_STATUS, record.noticeStatus)}
          </Descriptions.Item>
          <Descriptions.Item label="计划负责人">{record.planOwnerName || '—'}</Descriptions.Item>
          <Descriptions.Item label="下发人">{record.issuerName || '—'}</Descriptions.Item>
          <Descriptions.Item label="下发时间">{fmtTime(record.issuedAt)}</Descriptions.Item>
          <Descriptions.Item label="计划启动">{fmtDate(record.plannedKickoffDate)}</Descriptions.Item>
          <Descriptions.Item label="计划交付">{fmtDate(record.plannedDeliveryDate)}</Descriptions.Item>
          <Descriptions.Item label="装配计划">
            {fullRange(record.plannedAssemblyStart, record.plannedAssemblyEnd)}
          </Descriptions.Item>
          <Descriptions.Item label="调试计划">
            {fullRange(record.plannedDebugStart, record.plannedDebugEnd)}
          </Descriptions.Item>
          <Descriptions.Item label="包装要求">{Number(record.packagingRequired) ? '需要' : '不需要'}</Descriptions.Item>
          <Descriptions.Item label="执行 / OQC / 出货">
            {record.executionCount} / {record.oqcCount} / {record.shipmentCount}
          </Descriptions.Item>
          <Descriptions.Item label="通知内容" span={2}>
            {record.noticeContent || '—'}
          </Descriptions.Item>
          <Descriptions.Item label="备注" span={2}>
            {record.remark || '—'}
          </Descriptions.Item>
        </Descriptions>
      )
    }

    if (detail.kind === 'execution') {
      return (
        <Descriptions size="small" column={2} bordered>
          <Descriptions.Item label="执行单号" span={2}>
            <span className="prod-code">{record.executionCode}</span>
          </Descriptions.Item>
          <Descriptions.Item label="项目">{record.projectName || '—'}</Descriptions.Item>
          <Descriptions.Item label="项目编号">{record.projectCode || '—'}</Descriptions.Item>
          <Descriptions.Item label="来源通知">
            <span className="prod-code-inline">{record.noticeNo || '—'}</span>
          </Descriptions.Item>
          <Descriptions.Item label="通知状态">{statusTag(NOTICE_STATUS, record.noticeStatus)}</Descriptions.Item>
          <Descriptions.Item label="生产状态">{statusTag(PRODUCTION_STATUS, record.productionStatus)}</Descriptions.Item>
          <Descriptions.Item label="装配数量">{qty(record.assemblyQty)} 套</Descriptions.Item>
          <Descriptions.Item label="装配计划">
            {fullRange(record.assemblyStartDate, record.assemblyEndDate)}
          </Descriptions.Item>
          <Descriptions.Item label="装配负责人">{record.assemblyOwner?.realName || '—'}</Descriptions.Item>
          <Descriptions.Item label="调试计划">
            {fullRange(record.debugStartDate, record.debugEndDate)}
          </Descriptions.Item>
          <Descriptions.Item label="调试负责人">{record.debugOwner?.realName || '—'}</Descriptions.Item>
          <Descriptions.Item label="调试结果">{statusTag(DEBUG_RESULT, record.debugResult)}</Descriptions.Item>
          <Descriptions.Item label="调试问题数">{record.issueCount || 0}</Descriptions.Item>
          <Descriptions.Item label="计划交付">{fmtDate(record.plannedDeliveryDate)}</Descriptions.Item>
          <Descriptions.Item label="备注">{record.remark || '—'}</Descriptions.Item>
        </Descriptions>
      )
    }

    if (detail.kind === 'oqc') {
      return (
        <Descriptions size="small" column={2} bordered>
          <Descriptions.Item label="OQC 单号" span={2}>
            <span className="prod-code">{record.oqcCode}</span>
          </Descriptions.Item>
          <Descriptions.Item label="项目">{record.projectName || '—'}</Descriptions.Item>
          <Descriptions.Item label="项目编号">{record.projectCode || '—'}</Descriptions.Item>
          <Descriptions.Item label="来源执行">
            <span className="prod-code-inline">{record.executionCode || '—'}</span>
          </Descriptions.Item>
          <Descriptions.Item label="执行状态">
            {statusTag(PRODUCTION_STATUS, record.executionStatus)}
          </Descriptions.Item>
          <Descriptions.Item label="检验状态">{statusTag(OQC_STATUS, record.oqcStatus)}</Descriptions.Item>
          <Descriptions.Item label="送检 / 合格 / NG">
            {qty(record.inspectionQty)} / {qty(record.passQty)} /{' '}
            <Text type={num(record.ngQty) > 0 ? 'danger' : 'secondary'}>{qty(record.ngQty)}</Text>
          </Descriptions.Item>
          <Descriptions.Item label="合格率">{record.oqcStatus === 'PENDING' ? '待检' : `${record.passRate}%`}</Descriptions.Item>
          <Descriptions.Item label="检验人">{record.inspector?.realName || '—'}</Descriptions.Item>
          <Descriptions.Item label="检验时间">{fmtTime(record.inspectedAt)}</Descriptions.Item>
          <Descriptions.Item label="处置方式">{record.disposition || '—'}</Descriptions.Item>
          <Descriptions.Item label="出货单">
            {record.shipmentCode ? <span className="prod-code-inline">{record.shipmentCode}</span> : '未生成'}
          </Descriptions.Item>
          <Descriptions.Item label="出货状态">
            {record.shipmentStatus ? statusTag(SHIPMENT_STATUS, record.shipmentStatus) : '—'}
          </Descriptions.Item>
          <Descriptions.Item label="报关状态">
            {record.customsStatus ? statusTag(CUSTOMS_STATUS, record.customsStatus) : '—'}
          </Descriptions.Item>
          <Descriptions.Item label="备注">{record.remark || '—'}</Descriptions.Item>
        </Descriptions>
      )
    }

    return (
      <Descriptions size="small" column={2} bordered>
        <Descriptions.Item label="出货单号" span={2}>
          <span className="prod-code">{record.shipmentCode}</span>
        </Descriptions.Item>
        <Descriptions.Item label="项目">{record.projectName || '—'}</Descriptions.Item>
        <Descriptions.Item label="项目编号">{record.projectCode || '—'}</Descriptions.Item>
        <Descriptions.Item label="来源 OQC">
          <span className="prod-code-inline">{record.oqcCode || '—'}</span>
        </Descriptions.Item>
        <Descriptions.Item label="通知单">
          <span className="prod-code-inline">{record.noticeNo || '—'}</span>
        </Descriptions.Item>
        <Descriptions.Item label="出货状态">{statusTag(SHIPMENT_STATUS, record.shipmentStatus)}</Descriptions.Item>
        <Descriptions.Item label="出货数量">{qty(record.packingQty)} 套</Descriptions.Item>
        <Descriptions.Item label="包装件数">{num(record.packageCount)} 件</Descriptions.Item>
        <Descriptions.Item label="毛重">{record.grossWeight ? `${qty(record.grossWeight)} kg` : '—'}</Descriptions.Item>
        <Descriptions.Item label="目的地">{record.destination || '—'}</Descriptions.Item>
        <Descriptions.Item label="承运商">{record.carrier || '—'}</Descriptions.Item>
        <Descriptions.Item label="运单号">{record.trackingNo || '—'}</Descriptions.Item>
        <Descriptions.Item label="ETD">{fmtDate(record.etd)}</Descriptions.Item>
        <Descriptions.Item label="实际出货">
          {record.shipDate ? `${fmtDate(record.shipDate)} · ${record.onTime ? '准期' : '晚于 ETD'}` : '待出货'}
        </Descriptions.Item>
        <Descriptions.Item label="报关单">
          {record.customsCode ? <span className="prod-code-inline">{record.customsCode}</span> : '—'}
        </Descriptions.Item>
        <Descriptions.Item label="报关状态">
          {record.customsStatus ? statusTag(CUSTOMS_STATUS, record.customsStatus) : '—'}
        </Descriptions.Item>
        <Descriptions.Item label="通知状态">{statusTag(NOTICE_STATUS, record.noticeStatus)}</Descriptions.Item>
        <Descriptions.Item label="确认人">{record.confirmer?.realName || '—'}</Descriptions.Item>
        <Descriptions.Item label="确认时间">{fmtTime(record.confirmedAt)}</Descriptions.Item>
        <Descriptions.Item label="备注" span={2}>
          {record.remark || '—'}
        </Descriptions.Item>
      </Descriptions>
    )
  }

  const s = summary

  const executionExtra = s
    ? [
        s.execWaiting ? `待装 ${s.execWaiting}` : null,
        s.execAssembling ? `装配 ${s.execAssembling}` : null,
        s.execDebugging ? `调试 ${s.execDebugging}` : null,
        s.execOqc ? `待OQC ${s.execOqc}` : null,
        s.execReady ? `待出货 ${s.execReady}` : null,
      ]
        .filter(Boolean)
        .join(' · ')
    : '加载中'

  return (
    <div className="page-wrap production-center">
      <div className="task-page-head">
        <div>
          <Title level={4} style={{ margin: 0 }}>
            生产与出货
          </Title>
          <Paragraph type="secondary" style={{ margin: '6px 0 0' }}>
            跨项目汇总生产通知、执行进度、OQC 检验与出货状态；装配调试、检验判定与出货确认进入项目详情完成。
          </Paragraph>
        </div>
        <Space wrap>
          <span className="prod-sync">数据来自 MySQL · {s ? fmtTime(data?.generatedAt) : '加载中'}</span>
          <Button icon={<ReloadOutlined />} loading={loading} onClick={load}>
            刷新
          </Button>
        </Space>
      </div>

      <Row gutter={[14, 14]} className="prod-kpi">
        <Col xs={24} sm={12} xl={6}>
          <StatCard
            icon={<FileDoneOutlined />}
            label="生产通知"
            value={s?.noticeTotal ?? '—'}
            extra={
              s ? (
                <span>
                  执行中 {s.noticeInProgress} · 完成 {s.noticeCompleted}
                  {s.noticeOverdue ? <span className="prod-overdue-text"> · 逾期 {s.noticeOverdue}</span> : null}
                </span>
              ) : (
                '加载中'
              )
            }
            tone="#2f6bff"
          />
        </Col>
        <Col xs={24} sm={12} xl={6}>
          <StatCard
            icon={<ExperimentOutlined />}
            label="未完结执行"
            value={s?.execOpen ?? '—'}
            extra={executionExtra}
            tone="#7a5af8"
          />
        </Col>
        <Col xs={24} sm={12} xl={6}>
          <StatCard
            icon={<SafetyCertificateOutlined />}
            label="待 OQC"
            value={s?.oqcPending ?? '—'}
            extra={s ? `送检 ${qty(s.oqcPendingQty)} 套 · 已判 ${s.oqcTotal - s.oqcPending} 张` : '加载中'}
            tone="#f79009"
          />
        </Col>
        <Col xs={24} sm={12} xl={6}>
          <StatCard
            icon={<TruckOutlined />}
            label="待出货"
            value={s?.shipmentDraft ?? '—'}
            extra={s ? `待出 ${qty(s.shipmentDraftQty)} 套 · 累计已出 ${s.shipmentShipped} 单` : '加载中'}
            tone="#16b364"
          />
        </Col>
      </Row>

      <Card className="prod-flow-card" styles={{ body: { padding: '14px 16px' } }} loading={!s}>
        <div className="prod-flow-head">
          <span>生产交付链路</span>
          <em>从通知下发到出货确认的跨项目流转概览</em>
        </div>
        <div className="prod-flow">
          <div className="prod-flow-step">
            <div className="prod-flow-label">生产通知</div>
            <div className="prod-flow-value">{s?.noticeTotal ?? '—'}</div>
            <div className="prod-flow-extra">执行中 {s?.noticeInProgress ?? '—'} · 完成 {s?.noticeCompleted ?? '—'}</div>
          </div>
          <div className="prod-flow-step">
            <div className="prod-flow-label">生产执行</div>
            <div className="prod-flow-value">{s?.execTotal ?? '—'}</div>
            <div className="prod-flow-extra">未完结 {s?.execOpen ?? '—'} · 已出货 {s?.execShipped ?? '—'}</div>
          </div>
          <div className="prod-flow-step">
            <div className="prod-flow-label">OQC 检验</div>
            <div className="prod-flow-value">{s?.oqcTotal ?? '—'}</div>
            <div className="prod-flow-extra">待检 {s?.oqcPending ?? '—'} · 合格 {s?.oqcPassed ?? '—'}</div>
          </div>
          <div className="prod-flow-step">
            <div className="prod-flow-label">出货确认</div>
            <div className="prod-flow-value">{s?.shipmentTotal ?? '—'}</div>
            <div className="prod-flow-extra">待出 {s?.shipmentDraft ?? '—'} · 已出 {s?.shipmentShipped ?? '—'}</div>
          </div>
        </div>
      </Card>

      <Card className="prod-main-card" styles={{ body: { padding: '16px 18px 8px' } }}>
        <Spin spinning={loading}>
          <div className="prod-toolbar">
            <Select
              className="prod-project-select"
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
              className="prod-search"
              allowClear
              prefix={<SearchOutlined />}
              value={keyword}
              onChange={(event) => setKeyword(event.target.value)}
              placeholder={
                tab === 'notices'
                  ? '搜索通知单号、项目、负责人'
                  : tab === 'executions'
                    ? '搜索执行单号、通知单、负责人、OQC'
                    : tab === 'oqc'
                      ? '搜索 OQC、执行单、项目、出货单'
                      : '搜索出货单、OQC、承运商、运单'
              }
            />
            {currentStatusOptions.length ? (
              <Select className="prod-status-select" value={status} onChange={setStatus} options={currentStatusOptions} />
            ) : null}
            <span className="prod-result-count">
              {tab === 'notices'
                ? `筛出 ${filteredNotices.length} 份通知`
                : tab === 'executions'
                  ? `筛出 ${filteredExecutions.length} 张执行单`
                  : tab === 'oqc'
                    ? `筛出 ${filteredOqc.length} 张 OQC`
                    : `筛出 ${filteredShipments.length} 张出货单`}
            </span>
          </div>

          <Tabs
            className="prod-tabs"
            activeKey={tab}
            onChange={switchTab}
            items={[
              {
                key: 'notices',
                label: (
                  <span>
                    生产通知 <span className="prod-tab-count">{s?.noticeTotal ?? 0}</span>
                  </span>
                ),
                children: (
                  <Table
                    key={`notice-${tableKey}`}
                    size="middle"
                    className="prod-table"
                    rowKey="id"
                    columns={noticeColumns}
                    dataSource={filteredNotices}
                    pagination={tablePagination(filteredNotices.length)}
                    scroll={{ x: 1150 }}
                    onRow={rowProps('notice')}
                    locale={{
                      emptyText: <Empty image={Empty.PRESENTED_IMAGE_SIMPLE} description="当前筛选下没有生产通知" />,
                    }}
                  />
                ),
              },
              {
                key: 'executions',
                label: (
                  <span>
                    生产执行 <span className="prod-tab-count">{s?.execTotal ?? 0}</span>
                  </span>
                ),
                children: (
                  <Table
                    key={`execution-${tableKey}`}
                    size="middle"
                    className="prod-table"
                    rowKey="id"
                    columns={executionColumns}
                    dataSource={filteredExecutions}
                    pagination={tablePagination(filteredExecutions.length)}
                    scroll={{ x: 1150 }}
                    onRow={rowProps('execution')}
                    locale={{
                      emptyText: <Empty image={Empty.PRESENTED_IMAGE_SIMPLE} description="当前筛选下没有生产执行单" />,
                    }}
                  />
                ),
              },
              {
                key: 'oqc',
                label: (
                  <span>
                    OQC 检验 <span className="prod-tab-count">{s?.oqcTotal ?? 0}</span>
                  </span>
                ),
                children: (
                  <Table
                    key={`oqc-${tableKey}`}
                    size="middle"
                    className="prod-table"
                    rowKey="id"
                    columns={oqcColumns}
                    dataSource={filteredOqc}
                    pagination={tablePagination(filteredOqc.length)}
                    scroll={{ x: 1150 }}
                    onRow={rowProps('oqc')}
                    locale={{
                      emptyText: <Empty image={Empty.PRESENTED_IMAGE_SIMPLE} description="当前筛选下没有 OQC 检验单" />,
                    }}
                  />
                ),
              },
              {
                key: 'shipments',
                label: (
                  <span>
                    出货单 <span className="prod-tab-count">{s?.shipmentTotal ?? 0}</span>
                  </span>
                ),
                children: (
                  <Table
                    key={`shipment-${tableKey}`}
                    size="middle"
                    className="prod-table"
                    rowKey="id"
                    columns={shipmentColumns}
                    dataSource={filteredShipments}
                    pagination={tablePagination(filteredShipments.length)}
                    scroll={{ x: 1150 }}
                    onRow={rowProps('shipment')}
                    locale={{
                      emptyText: <Empty image={Empty.PRESENTED_IMAGE_SIMPLE} description="当前筛选下没有出货单" />,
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
        className="prod-drawer"
        extra={
          detailRecord ? (
            <Tooltip title={canOpenProject ? '' : '当前账号未开通项目详情权限'}>
              <Button type="primary" disabled={!canOpenProject} onClick={() => goProject(detailRecord)}>
                进入项目详情
              </Button>
            </Tooltip>
          ) : null
        }
      >
        {detailRecord ? (
          <>
            {detailDescriptions()}
            {detail.kind === 'notice' ? (
              <>
                <div className="prod-drawer-section-title">关联执行单</div>
                <MiniTable columns={executionMiniColumns} rows={relatedExecutions} empty="通知下发后自动生成执行单" />
              </>
            ) : null}
            {detail.kind === 'execution' ? (
              <>
                <div className="prod-drawer-section-title">OQC 与出货</div>
                <MiniTable columns={oqcMiniColumns} rows={relatedOqc} empty="调试通过后生成 OQC 待检单" />
              </>
            ) : null}
            <div className="prod-drawer-note">
              <span>只读视图</span>
              <em>
                新建通知、装配调试、OQC 判定、出货确认与取消等操作，请进入项目详情「生产与出货」页签完成。
              </em>
            </div>
          </>
        ) : null}
      </Drawer>
    </div>
  )
}

