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
  CheckCircleOutlined,
  FileDoneOutlined,
  GlobalOutlined,
  ReloadOutlined,
  SearchOutlined,
  SendOutlined,
} from '@ant-design/icons'
import dayjs from 'dayjs'
import { fetchDeliveryOverview } from '@/api/delivery'
import { hasPermission } from '@/utils/auth'

const { Title, Paragraph, Text } = Typography

const SHIPMENT_STATUS = {
  DRAFT: { text: '待出货', color: 'warning' },
  SHIPPED: { text: '已出货', color: 'success' },
  CANCELLED: { text: '已取消', color: 'default' },
}

const DELIVERY_STAGE = {
  PREPARING: { text: '待出货', color: 'default' },
  CUSTOMS: { text: '报关中', color: 'warning' },
  SIGNING: { text: '待签收', color: 'gold' },
  CLOSED: { text: '已闭环', color: 'success' },
  AFTER_SALES: { text: '拒收处理', color: 'error' },
  CANCELLED: { text: '已取消', color: 'default' },
}

const CUSTOMS_STATUS = {
  DRAFT: { text: '草稿', color: 'default' },
  SUBMITTED: { text: '已申报', color: 'warning' },
  RELEASED: { text: '已放行', color: 'success' },
  EXEMPT: { text: '免报关', color: 'blue' },
  CANCELLED: { text: '已取消', color: 'default' },
}

const CUSTOMS_TYPE = {
  NORMAL: '一般贸易',
  EXPRESS: '快件',
  EXEMPT: '免报关',
}

const DOC_STATUS = {
  PENDING: { text: '待就绪', color: 'warning' },
  READY: { text: '已就绪', color: 'success' },
  WAIVED: { text: '免交', color: 'blue' },
}

const ACCEPTANCE_STATUS = {
  PENDING: { text: '待签收', color: 'warning' },
  ACCEPTED: { text: '已签收', color: 'success' },
  CONDITIONAL: { text: '有条件接收', color: 'gold' },
  REJECTED: { text: '拒收', color: 'error' },
}

const fmtDate = (value) => (value ? dayjs(value).format('YYYY-MM-DD') : '—')
const fmtTime = (value) => (value ? dayjs(value).format('YYYY-MM-DD HH:mm') : '—')
const num = (value) => Number(value || 0)
const qty = (value) => {
  const n = num(value)
  return Number.isInteger(n) ? n.toLocaleString('zh-CN') : n.toFixed(3).replace(/0+$/, '').replace(/\.$/, '')
}
const weight = (value) => {
  const n = num(value)
  return Number.isInteger(n) ? n.toLocaleString('zh-CN') : n.toFixed(1)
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

function MiniTable({ columns, rows, empty = '暂无关联记录' }) {
  return (
    <Table
      size="small"
      className="ledger-detail-table"
      rowKey={(row) => `${row.__type || ''}-${row.id ?? row.declarationCode ?? row.acceptanceCode ?? row.docName}`}
      columns={columns}
      dataSource={rows || []}
      pagination={false}
      locale={{ emptyText: <Empty image={Empty.PRESENTED_IMAGE_SIMPLE} description={empty} /> }}
    />
  )
}

export default function DeliveryCenter() {
  const { message } = AntdApp.useApp()
  const navigate = useNavigate()

  const [data, setData] = useState(null)
  const [loading, setLoading] = useState(false)
  const [tab, setTab] = useState('shipments')
  const [projectId, setProjectId] = useState('ALL')
  const [status, setStatus] = useState('ALL')
  const [keyword, setKeyword] = useState('')
  const [detail, setDetail] = useState({ open: false, kind: 'shipment', record: null })

  const canOpenProject = hasPermission('menu:project')
  const summary = data?.summary
  const projects = data?.projects || []

  const load = async () => {
    setLoading(true)
    try {
      const result = await fetchDeliveryOverview()
      setData(result)
    } catch (err) {
      if (!err?.code) message.error('交付管理数据加载失败')
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    load()
  }, [])

  const statusMap =
    tab === 'shipments' ? DELIVERY_STAGE : tab === 'customs' ? CUSTOMS_STATUS : ACCEPTANCE_STATUS
  const currentStatusOptions = useMemo(() => statusOptions(statusMap), [tab])

  const projectMatch = (record) => projectId === 'ALL' || String(record.projectId || '') === String(projectId)

  const filteredShipments = (data?.shipments || []).filter(
    (record) =>
      projectMatch(record) &&
      (status === 'ALL' || record.deliveryStage === status) &&
      keywordHit(
        [
          record.shipmentCode,
          record.projectName,
          record.projectCode,
          record.noticeNo,
          record.oqcCode,
          record.customsCode,
          record.acceptanceCode,
          record.destination,
          record.trackingNo,
        ],
        keyword,
      ),
  )

  const filteredCustoms = (data?.customs || []).filter(
    (record) =>
      projectMatch(record) &&
      (status === 'ALL' || record.customsStatus === status) &&
      keywordHit(
        [
          record.declarationCode,
          record.projectName,
          record.projectCode,
          record.shipmentCode,
          record.portName,
          record.customsBroker,
          record.invoiceNo,
          record.submitterName,
          record.releaserName,
          ...(record.documents || []).map((doc) => doc.docName),
          ...(record.documents || []).map((doc) => doc.docNo),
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
          record.shipmentCode,
          record.signerName,
          record.signerTitle,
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
    navigate(`/project/${record.projectId}?tab=${kind === 'shipment' ? 'production' : 'delivery'}`)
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

  const shipmentColumns = [
    {
      title: '出货单',
      width: 184,
      render: (_, record) => (
        <div className="ledger-stack">
          <span className="ledger-code">{shortTail(record.shipmentCode, 3)}</span>
          <em>OQC {shortTail(record.oqcCode)}</em>
        </div>
      ),
    },
    { title: '项目', width: 148, render: (_, record) => projectCell(record) },
    { title: '出货状态', dataIndex: 'shipmentStatus', width: 88, render: (value) => statusTag(SHIPMENT_STATUS, value) },
    { title: '交付阶段', dataIndex: 'deliveryStage', width: 92, render: (value) => statusTag(DELIVERY_STAGE, value) },
    {
      title: '包装 / 毛重',
      width: 98,
      render: (_, record) => stack(`${qty(record.packageCount)} 件`, `${weight(record.grossWeight)} kg`),
    },
    {
      title: '计划 / 实际',
      width: 120,
      render: (_, record) => stack(fmtDate(record.etd), record.shipDate ? fmtDate(record.shipDate) : '待出货'),
    },
    {
      title: '报关',
      width: 116,
      render: (_, record) => (
        <div className="ledger-stack">
          {record.customsStatus ? statusTag(CUSTOMS_STATUS, record.customsStatus) : <Text type="secondary">未建单</Text>}
          <em>
            {shortTail(record.customsCode)} · 单证 {record.customsDocReadiness ?? 0}%
          </em>
        </div>
      ),
    },
    {
      title: '客户签收',
      width: 116,
      render: (_, record) => (
        <div className="ledger-stack">
          {record.acceptanceStatus ? statusTag(ACCEPTANCE_STATUS, record.acceptanceStatus) : <Text type="secondary">未生成</Text>}
          <em>{record.acceptanceSignDate ? fmtDate(record.acceptanceSignDate) : shortTail(record.acceptanceCode)}</em>
        </div>
      ),
    },
    { title: '操作', width: 58, fixed: 'right', render: (_, record) => actionButton('shipment', record) },
  ]

  const customsColumns = [
    {
      title: '报关单',
      width: 196,
      render: (_, record) => (
        <div className="ledger-stack">
          <span className="ledger-code">{shortTail(record.declarationCode, 3)}</span>
          <em>{shortTail(record.shipmentCode)}</em>
        </div>
      ),
    },
    { title: '项目', width: 148, render: (_, record) => projectCell(record) },
    { title: '状态', dataIndex: 'customsStatus', width: 88, render: (value) => statusTag(CUSTOMS_STATUS, value) },
    { title: '类型', dataIndex: 'customsType', width: 78, render: (value) => CUSTOMS_TYPE[value] || value || '—' },
    {
      title: '口岸 / 报关行',
      width: 144,
      render: (_, record) => stack(record.portName || '—', record.customsBroker || '—'),
    },
    {
      title: '金额',
      width: 108,
      align: 'right',
      render: (_, record) => (
        <span>
          {record.currency || 'CNY'} {num(record.amount).toLocaleString('zh-CN', { minimumFractionDigits: 2 })}
        </span>
      ),
    },
    {
      title: '单证',
      width: 118,
      render: (_, record) => (
        <div className="ledger-rate">
          <Progress
            percent={record.docReadiness}
            size="small"
            showInfo={false}
            strokeColor={
              record.docReadiness === 100 ? '#16b364' : record.docReadiness >= 60 ? '#f79009' : '#f04438'
            }
          />
          <span>
            {record.docReady + record.docWaived}/{record.docTotal} · {record.docReadiness}%
          </span>
        </div>
      ),
    },
    {
      title: '申报 / 放行',
      width: 118,
      render: (_, record) => stack(fmtDate(record.declarationDate), record.releaseDate ? fmtDate(record.releaseDate) : '待放行'),
    },
    { title: '操作', width: 58, fixed: 'right', render: (_, record) => actionButton('customs', record) },
  ]

  const acceptanceColumns = [
    {
      title: '签收单',
      width: 196,
      render: (_, record) => (
        <div className="ledger-stack">
          <span className="ledger-code">{shortTail(record.acceptanceCode, 3)}</span>
          <em>{shortTail(record.shipmentCode)}</em>
        </div>
      ),
    },
    { title: '项目', width: 150, render: (_, record) => projectCell(record) },
    { title: '状态', dataIndex: 'acceptanceStatus', width: 96, render: (value) => statusTag(ACCEPTANCE_STATUS, value) },
    { title: '签收数量', dataIndex: 'acceptedQty', width: 78, align: 'right', render: (value) => qty(value) },
    {
      title: '到货 / 签收',
      width: 122,
      render: (_, record) => stack(fmtDate(record.arrivalDate), record.signDate ? fmtDate(record.signDate) : '待签收'),
    },
    {
      title: '签收人',
      width: 112,
      render: (_, record) => stack(record.signerName || '—', record.signerTitle || '—'),
    },
    {
      title: '遗留问题',
      dataIndex: 'issueCount',
      width: 76,
      align: 'right',
      render: (value) => (num(value) > 0 ? <Text type="danger">{value} 项</Text> : <Text type="secondary">0</Text>),
    },
    { title: '操作', width: 58, fixed: 'right', render: (_, record) => actionButton('acceptance', record) },
  ]

  const tableKey = `${tab}-${projectId}-${status}-${keyword}`
  const detailRecord = detail.record
  const drawerTitle = {
    shipment: '出货批次明细',
    customs: '报关单与单证明细',
    acceptance: '客户签收明细',
  }[detail.kind]

  const relatedDeliveryColumns = [
    {
      title: '环节',
      width: 70,
      render: (_, record) => (
        <Tag bordered={false} color={record.__type === 'CUSTOMS' ? 'blue' : 'purple'}>
          {record.__type === 'CUSTOMS' ? '报关' : '签收'}
        </Tag>
      ),
    },
    { title: '单据号', width: 250, render: (_, record) => <span className="ledger-code">{record.code}</span> },
    {
      title: '状态',
      width: 100,
      render: (_, record) =>
        record.__type === 'CUSTOMS'
          ? statusTag(CUSTOMS_STATUS, record.status)
          : statusTag(ACCEPTANCE_STATUS, record.status),
    },
    {
      title: '关键日期',
      width: 110,
      render: (_, record) => fmtDate(record.date),
    },
    { title: '说明', render: (_, record) => record.info || '—' },
  ]

  const shipmentRelatedRows = detail.kind !== 'shipment' || !detailRecord
    ? []
    : [
        detailRecord.customsCode
          ? {
              __type: 'CUSTOMS',
              code: detailRecord.customsCode,
              status: detailRecord.customsStatus,
              date: detailRecord.shipmentStatus === 'SHIPPED' ? detailRecord.shipDate : detailRecord.etd,
              info: `单证就绪 ${detailRecord.customsDocReadiness}%`,
            }
          : null,
        detailRecord.acceptanceCode
          ? {
              __type: 'ACCEPTANCE',
              code: detailRecord.acceptanceCode,
              status: detailRecord.acceptanceStatus,
              date: detailRecord.acceptanceSignDate,
              info: detailRecord.acceptanceSigner ? `签收人 ${detailRecord.acceptanceSigner}` : '等待客户签收',
            }
          : null,
      ].filter(Boolean)

  const documentColumns = [
    {
      title: '单证',
      width: 190,
      render: (_, record) => stack(record.docName, record.docType),
    },
    { title: '单证号', width: 220, render: (_, record) => <span className="ledger-code">{record.docNo || '—'}</span> },
    { title: '状态', dataIndex: 'docStatus', width: 90, render: (value) => statusTag(DOC_STATUS, value) },
    {
      title: '就绪人 / 时间',
      width: 150,
      render: (_, record) => stack(record.readyUser?.realName || '—', record.readyAt ? fmtTime(record.readyAt) : '待就绪'),
    },
    { title: '备注', dataIndex: 'remark', render: (value) => value || '—' },
  ]

  const drawerDescriptions = () => {
    const record = detailRecord
    if (!record) return null

    if (detail.kind === 'shipment') {
      return (
        <Descriptions size="small" column={2} bordered>
          <Descriptions.Item label="出货单号" span={2}>
            <span className="ledger-code">{record.shipmentCode}</span>
          </Descriptions.Item>
          <Descriptions.Item label="项目">{record.projectName || '—'}</Descriptions.Item>
          <Descriptions.Item label="项目编号">{record.projectCode || '—'}</Descriptions.Item>
          <Descriptions.Item label="出货状态">{statusTag(SHIPMENT_STATUS, record.shipmentStatus)}</Descriptions.Item>
          <Descriptions.Item label="交付阶段">{statusTag(DELIVERY_STAGE, record.deliveryStage)}</Descriptions.Item>
          <Descriptions.Item label="生产通知">{record.noticeNo || '—'}</Descriptions.Item>
          <Descriptions.Item label="计划交付">{fmtDate(record.plannedDeliveryDate)}</Descriptions.Item>
          <Descriptions.Item label="OQC 来源">{record.oqcCode || '—'}</Descriptions.Item>
          <Descriptions.Item label="OQC 状态">{record.oqcStatus || '—'}</Descriptions.Item>
          <Descriptions.Item label="包装 / 件数 / 毛重">
            {qty(record.packingQty)} / {qty(record.packageCount)} / {weight(record.grossWeight)} kg
          </Descriptions.Item>
          <Descriptions.Item label="目的地">{record.destination || '—'}</Descriptions.Item>
          <Descriptions.Item label="承运商 / 运单号">
            {record.carrier || '—'} / {record.trackingNo || '—'}
          </Descriptions.Item>
          <Descriptions.Item label="计划出货 / 实际出货">
            {fmtDate(record.etd)} / {fmtDate(record.shipDate)}
          </Descriptions.Item>
          <Descriptions.Item label="确认人 / 确认时间">
            {record.confirmerName || '—'} / {fmtTime(record.confirmedAt)}
          </Descriptions.Item>
          <Descriptions.Item label="报关单">{record.customsCode || '未建单'}</Descriptions.Item>
          <Descriptions.Item label="报关状态">
            {record.customsStatus ? statusTag(CUSTOMS_STATUS, record.customsStatus) : '—'}
          </Descriptions.Item>
          <Descriptions.Item label="客户签收">{record.acceptanceCode || '未生成'}</Descriptions.Item>
          <Descriptions.Item label="签收状态">
            {record.acceptanceStatus ? statusTag(ACCEPTANCE_STATUS, record.acceptanceStatus) : '—'}
          </Descriptions.Item>
          <Descriptions.Item label="签收日期">
            {fmtDate(record.acceptanceSignDate)}
          </Descriptions.Item>
          <Descriptions.Item label="备注" span={2}>
            {record.remark || '—'}
          </Descriptions.Item>
        </Descriptions>
      )
    }

    if (detail.kind === 'customs') {
      return (
        <Descriptions size="small" column={2} bordered>
          <Descriptions.Item label="报关单号" span={2}>
            <span className="ledger-code">{record.declarationCode}</span>
          </Descriptions.Item>
          <Descriptions.Item label="项目">{record.projectName || '—'}</Descriptions.Item>
          <Descriptions.Item label="项目编号">{record.projectCode || '—'}</Descriptions.Item>
          <Descriptions.Item label="出货单">{record.shipmentCode || '—'}</Descriptions.Item>
          <Descriptions.Item label="生产通知">{record.noticeNo || '—'}</Descriptions.Item>
          <Descriptions.Item label="报关状态">{statusTag(CUSTOMS_STATUS, record.customsStatus)}</Descriptions.Item>
          <Descriptions.Item label="报关类型">{CUSTOMS_TYPE[record.customsType] || record.customsType || '—'}</Descriptions.Item>
          <Descriptions.Item label="口岸">{record.portName || '—'}</Descriptions.Item>
          <Descriptions.Item label="报关行">{record.customsBroker || '—'}</Descriptions.Item>
          <Descriptions.Item label="币种 / 金额">
            {record.currency || 'CNY'} {num(record.amount).toLocaleString('zh-CN', { minimumFractionDigits: 2 })}
          </Descriptions.Item>
          <Descriptions.Item label="发票号">{record.invoiceNo || '—'}</Descriptions.Item>
          <Descriptions.Item label="申报日期">{fmtDate(record.declarationDate)}</Descriptions.Item>
          <Descriptions.Item label="放行日期">{fmtDate(record.releaseDate)}</Descriptions.Item>
          <Descriptions.Item label="申报人 / 时间">
            {record.submitterName || '—'} / {fmtTime(record.submittedAt)}
          </Descriptions.Item>
          <Descriptions.Item label="放行人 / 时间">
            {record.releaserName || '—'} / {fmtTime(record.releasedAt)}
          </Descriptions.Item>
          <Descriptions.Item label="单证齐备">
            {record.docComplete ? '是' : '否'} · {record.docReady}/{record.docTotal} 就绪
          </Descriptions.Item>
          <Descriptions.Item label="单证就绪率">{record.docReadiness}%</Descriptions.Item>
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
        <Descriptions.Item label="出货单">{record.shipmentCode || '—'}</Descriptions.Item>
        <Descriptions.Item label="出货状态">{statusTag(SHIPMENT_STATUS, record.shipmentStatus)}</Descriptions.Item>
        <Descriptions.Item label="签收状态">{statusTag(ACCEPTANCE_STATUS, record.acceptanceStatus)}</Descriptions.Item>
        <Descriptions.Item label="签收数量">{qty(record.acceptedQty)}</Descriptions.Item>
        <Descriptions.Item label="到货日期">{fmtDate(record.arrivalDate)}</Descriptions.Item>
        <Descriptions.Item label="签收日期">{fmtDate(record.signDate)}</Descriptions.Item>
        <Descriptions.Item label="签收人">
          {record.signerName || '—'}
          {record.signerRealName ? <span style={{ color: '#98a2b3' }}>（{record.signerRealName}）</span> : null}
        </Descriptions.Item>
        <Descriptions.Item label="签收人职务">{record.signerTitle || '—'}</Descriptions.Item>
        <Descriptions.Item label="遗留问题">
          {num(record.issueCount) > 0 ? <Text type="danger">{record.issueCount} 项</Text> : '0 项'}
        </Descriptions.Item>
        <Descriptions.Item label="登记时间">{fmtTime(record.signedAt)}</Descriptions.Item>
        <Descriptions.Item label="备注" span={2}>
          {record.remark || '—'}
        </Descriptions.Item>
      </Descriptions>
    )
  }

  const s = summary

  return (
    <div className="page-wrap delivery-center">
      <div className="task-page-head">
        <div>
          <Title level={4} style={{ margin: 0 }}>
            交付管理
          </Title>
          <Paragraph type="secondary" style={{ margin: '6px 0 0' }}>
            跨项目汇总出货批次、报关单与客户签收，跟踪「出货 → 报关 → 签收 → 闭环」的交付进度；写操作进入项目详情完成。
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
            icon={<SendOutlined />}
            label="出货批次"
            value={s?.shipmentTotal ?? '—'}
            extra={s ? `待出货 ${s.shipmentDraft} · 已出货 ${s.shipmentShipped}` : '加载中'}
            tone="#2f6bff"
          />
        </Col>
        <Col xs={24} sm={12} xl={6}>
          <StatCard
            icon={<GlobalOutlined />}
            label="报关放行"
            value={s?.customsCleared ?? '—'}
            extra={s ? `报关单 ${s.customsTotal} · 草稿 ${s.customsDraft}` : '加载中'}
            tone="#7a5af8"
          />
        </Col>
        <Col xs={24} sm={12} xl={6}>
          <StatCard
            icon={<FileDoneOutlined />}
            label="单证就绪率"
            value={s ? `${s.docReadiness}%` : '—'}
            extra={s ? `就绪 ${s.docReady}/${s.docTotal} · 待办 ${s.docPending}` : '加载中'}
            tone="#14b8a6"
          />
        </Col>
        <Col xs={24} sm={12} xl={6}>
          <StatCard
            icon={<CheckCircleOutlined />}
            label="客户签收率"
            value={s ? `${s.signRate}%` : '—'}
            extra={s ? `已签收 ${s.acceptanceSigned} · 待签收 ${s.acceptancePending}` : '加载中'}
            tone="#f79009"
          />
        </Col>
      </Row>

      <Card className="ledger-flow-card" styles={{ body: { padding: '14px 16px' } }} loading={!s}>
        <div className="ledger-flow-head">
          <span>交付闭环链路</span>
          <em>出货确认、报关放行与客户签收的跨项目进度</em>
        </div>
        <div className="ledger-flow">
          <div className="ledger-flow-step">
            <div className="ledger-flow-label">已出货</div>
            <div className="ledger-flow-value">{s?.shipmentShipped ?? '—'}</div>
            <div className="ledger-flow-extra">出货批次 {s?.shipmentTotal ?? '—'} · 待出货 {s?.shipmentDraft ?? '—'}</div>
          </div>
          <div className="ledger-flow-step">
            <div className="ledger-flow-label">报关放行</div>
            <div className="ledger-flow-value">{s?.customsCleared ?? '—'}</div>
            <div className="ledger-flow-extra">报关单 {s?.customsTotal ?? '—'} · 免报关 {s?.customsExempt ?? '—'}</div>
          </div>
          <div className="ledger-flow-step">
            <div className="ledger-flow-label">客户签收</div>
            <div className="ledger-flow-value">{s?.acceptanceSigned ?? '—'}</div>
            <div className="ledger-flow-extra">签收率 {s?.signRate ?? '—'}% · 待签收 {s?.acceptancePending ?? '—'}</div>
          </div>
          <div className="ledger-flow-step">
            <div className="ledger-flow-label">交付闭环</div>
            <div className="ledger-flow-value">{s?.closedDeliveryCount ?? '—'}</div>
            <div className="ledger-flow-extra">未闭环 {s ? Math.max(0, s.shipmentTotal - s.closedDeliveryCount) : '—'} · 拒收 {s?.acceptanceRejected ?? '—'}</div>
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
                tab === 'shipments'
                  ? '搜索出货单、项目、OQC、报关单、签收单'
                  : tab === 'customs'
                    ? '搜索报关单、口岸、报关行、单证'
                    : '搜索签收单、项目、签收人'
              }
            />
            <Select className="ledger-status-select" value={status} onChange={setStatus} options={currentStatusOptions} />
            <span className="ledger-result-count">
              {tab === 'shipments'
                ? `筛出 ${filteredShipments.length} 个出货批次`
                : tab === 'customs'
                  ? `筛出 ${filteredCustoms.length} 张报关单`
                  : `筛出 ${filteredAcceptances.length} 张签收单`}
            </span>
          </div>

          <Tabs
            className="ledger-tabs"
            activeKey={tab}
            onChange={switchTab}
            items={[
              {
                key: 'shipments',
                label: (
                  <span>
                    出货批次 <span className="ledger-tab-count">{s?.shipmentTotal ?? 0}</span>
                  </span>
                ),
                children: (
                  <Table
                    key={`shipments-${tableKey}`}
                    size="middle"
                    className="ledger-table"
                    rowKey="id"
                    columns={shipmentColumns}
                    dataSource={filteredShipments}
                    pagination={tablePagination(filteredShipments.length)}
                    scroll={{ x: 1150 }}
                    onRow={rowProps('shipment')}
                    locale={{
                      emptyText: <Empty image={Empty.PRESENTED_IMAGE_SIMPLE} description="当前筛选下没有出货批次" />,
                    }}
                  />
                ),
              },
              {
                key: 'customs',
                label: (
                  <span>
                    报关单 <span className="ledger-tab-count">{s?.customsTotal ?? 0}</span>
                  </span>
                ),
                children: (
                  <Table
                    key={`customs-${tableKey}`}
                    size="middle"
                    className="ledger-table"
                    rowKey="id"
                    columns={customsColumns}
                    dataSource={filteredCustoms}
                    pagination={tablePagination(filteredCustoms.length)}
                    scroll={{ x: 1150 }}
                    onRow={rowProps('customs')}
                    locale={{
                      emptyText: <Empty image={Empty.PRESENTED_IMAGE_SIMPLE} description="当前筛选下没有报关单" />,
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
        width="min(1020px, 94vw)"
        open={detail.open}
        onClose={closeDetail}
        title={drawerTitle}
        destroyOnClose
        className="ledger-drawer"
        extra={
          detailRecord ? (
            <Tooltip title={canOpenProject ? '' : '当前账号未开通项目详情权限'}>
              <Button type="primary" disabled={!canOpenProject} onClick={() => goProject(detailRecord, detail.kind)}>
                进入项目详情
              </Button>
            </Tooltip>
          ) : null
        }
      >
        {detailRecord ? (
          <>
            {drawerDescriptions()}
            {detail.kind === 'shipment' ? (
              <>
                <div className="ledger-drawer-section-title">报关与签收联动</div>
                <MiniTable columns={relatedDeliveryColumns} rows={shipmentRelatedRows} empty="尚未生成报关或签收单据" />
              </>
            ) : null}
            {detail.kind === 'customs' ? (
              <>
                <div className="ledger-drawer-section-title">
                  报关单证 <Text type="secondary">（{detailRecord.docReady}/{detailRecord.docTotal} 就绪）</Text>
                </div>
                <MiniTable columns={documentColumns} rows={detailRecord.documents || []} empty="没有报关单证" />
              </>
            ) : null}
            <div className="ledger-drawer-note">
              <span>只读视图</span>
              <em>报关放行、单证状态、客户签收与出货确认请进入项目详情「报关与签收」「生产与出货」页签完成。</em>
            </div>
          </>
        ) : null}
      </Drawer>
    </div>
  )
}
