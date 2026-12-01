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
  ClockCircleOutlined,
  ProjectOutlined,
  ReloadOutlined,
  SearchOutlined,
  SafetyCertificateOutlined,
} from '@ant-design/icons'
import dayjs from 'dayjs'
import { fetchQualityOverview } from '@/api/quality'
import { hasPermission } from '@/utils/auth'

const { Title, Paragraph, Text } = Typography

const INSPECTION_STATUS = {
  PENDING: { text: '待检验', color: 'warning' },
  PASSED: { text: '合格', color: 'success' },
  FAILED: { text: '不合格', color: 'error' },
  CONCESSION: { text: '让步接收', color: 'gold' },
}

const PROJECT_QUALITY_STATUS = {
  FAIL: { text: '存在不合格', color: 'error' },
  PENDING: { text: '待检验', color: 'warning' },
  PASS: { text: '全部合格', color: 'success' },
  NONE: { text: '未检验', color: 'default' },
}

const DISPOSITION = {
  RETURN: '退货',
  REPLACE: '换货',
  CONCESSION: '让步接收',
}

const PRODUCTION_STATUS = {
  WAITING: '待装配',
  ASSEMBLY: '装配中',
  DEBUGGING: '调试中',
  OQC: '待 OQC',
  READY: '待出货',
  SHIPPED: '已出货',
}

const SHIPMENT_STATUS = {
  DRAFT: '待出货',
  SHIPPED: '已出货',
  CANCELLED: '已取消',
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
  <div className="qc-project-cell">
    <span>{record.projectName || '—'}</span>
    <em>{record.projectCode || ''}</em>
  </div>
)

const stack = (title, sub, mono = false) => (
  <div className="qc-stack">
    <span className={mono ? 'qc-code' : undefined}>{title || '—'}</span>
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
      className="qc-detail-table"
      rowKey={(row) =>
        `${row.__type || ''}-${row.id ?? row.inspectionCode ?? row.oqcCode ?? row.materialCode ?? row.materialName}`
      }
      columns={columns}
      dataSource={rows || []}
      pagination={false}
      locale={{ emptyText: <Empty image={Empty.PRESENTED_IMAGE_SIMPLE} description={empty} /> }}
    />
  )
}

export default function QualityCenter() {
  const { message } = AntdApp.useApp()
  const navigate = useNavigate()

  const [data, setData] = useState(null)
  const [loading, setLoading] = useState(false)
  const [tab, setTab] = useState('iqc')
  const [projectId, setProjectId] = useState('ALL')
  const [status, setStatus] = useState('ALL')
  const [keyword, setKeyword] = useState('')
  const [detail, setDetail] = useState({ open: false, kind: 'iqc', record: null })

  const canOpenProject = hasPermission('menu:project')
  const summary = data?.summary
  const projects = data?.projects || []

  const load = async () => {
    setLoading(true)
    try {
      const result = await fetchQualityOverview()
      setData(result)
    } catch (err) {
      if (!err?.code) message.error('质量与检验数据加载失败')
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    load()
  }, [])

  const statusMap = tab === 'projects' ? PROJECT_QUALITY_STATUS : INSPECTION_STATUS
  const currentStatusOptions = useMemo(() => statusOptions(statusMap), [tab])

  const projectMatch = (record) => projectId === 'ALL' || String(record.projectId || '') === String(projectId)

  const filteredIqc = (data?.incomingInspections || []).filter(
    (record) =>
      projectMatch(record) &&
      (status === 'ALL' || record.inspectionStatus === status) &&
      keywordHit(
        [
          record.inspectionCode,
          record.projectName,
          record.projectCode,
          record.poCode,
          record.supplierName,
          record.inspectorName,
          ...(record.items || []).map((item) => item.materialName),
          ...(record.items || []).map((item) => item.materialCode),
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
          record.shipmentCode,
          record.projectName,
          record.projectCode,
          record.inspectorName,
        ],
        keyword,
      ),
  )

  const filteredProjectQuality = (data?.projectQuality || []).filter(
    (record) =>
      projectMatch(record) &&
      (status === 'ALL' || record.qualityStatus === status) &&
      keywordHit([record.projectName, record.projectCode], keyword),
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
    const tabPath = kind === 'iqc' ? 'warehouse' : kind === 'oqc' ? 'production' : ''
    navigate(`/project/${record.projectId}${tabPath ? `?tab=${tabPath}` : ''}`)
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

  const iqcColumns = [
    {
      title: '检验单号',
      dataIndex: 'inspectionCode',
      width: 178,
      render: (value) => <span className="qc-code">{shortTail(value)}</span>,
    },
    { title: '项目', width: 148, render: (_, record) => projectCell(record) },
    {
      title: '采购单 / 供应商',
      width: 180,
      render: (_, record) => stack(shortTail(record.poCode, 2), record.supplierName || '—', true),
    },
    {
      title: '状态',
      dataIndex: 'inspectionStatus',
      width: 88,
      render: (value) => statusTag(INSPECTION_STATUS, value),
    },
    {
      title: '数量 / 合格 / NG',
      width: 118,
      align: 'right',
      render: (_, record) => (
        <span>
          {qty(record.totalQty)} / {qty(record.passQty)} /{' '}
          <Text type={num(record.ngQty) > 0 ? 'danger' : 'secondary'}>{qty(record.ngQty)}</Text>
        </span>
      ),
    },
    {
      title: '合格率',
      width: 100,
      render: (_, record) => (
        <div className="qc-rate">
          <Progress
            percent={record.inspectionStatus === 'PENDING' ? 0 : record.passRate}
            size="small"
            showInfo={false}
            strokeColor={
              record.inspectionStatus === 'PENDING' ? '#cbd5e1' : record.inspectionStatus === 'FAILED' ? '#f04438' : '#16b364'
            }
          />
          <span>{record.inspectionStatus === 'PENDING' ? '待检' : `${record.passRate}%`}</span>
        </div>
      ),
    },
    {
      title: '检验人 / 时间',
      width: 118,
      render: (_, record) =>
        stack(record.inspectorName || '—', record.inspectedAt ? fmtTime(record.inspectedAt) : '待检验'),
    },
    {
      title: '处置',
      width: 100,
      render: (_, record) =>
        record.disposition ? (
          <Tag bordered={false} color={record.disposition === 'CONCESSION' ? 'gold' : 'blue'}>
            {DISPOSITION[record.disposition] || record.disposition}
          </Tag>
        ) : (
          <Text type="secondary">待判定</Text>
        ),
    },
    { title: '操作', width: 58, fixed: 'right', render: (_, record) => actionButton('iqc', record) },
  ]

  const oqcColumns = [
    {
      title: 'OQC 单号',
      dataIndex: 'oqcCode',
      width: 188,
      render: (value) => <span className="qc-code">{shortTail(value)}</span>,
    },
    { title: '项目', width: 150, render: (_, record) => projectCell(record) },
    {
      title: '执行单',
      width: 176,
      render: (_, record) =>
        stack(shortTail(record.executionCode, 2), PRODUCTION_STATUS[record.executionStatus] || record.executionStatus || '—'),
    },
    { title: '状态', dataIndex: 'oqcStatus', width: 82, render: (value) => statusTag(INSPECTION_STATUS, value) },
    {
      title: '送检 / 合格 / NG',
      width: 112,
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
      width: 100,
      render: (_, record) => (
        <div className="qc-rate">
          <Progress
            percent={record.oqcStatus === 'PENDING' ? 0 : record.passRate}
            size="small"
            showInfo={false}
            strokeColor={record.oqcStatus === 'PENDING' ? '#cbd5e1' : record.passRate === 100 ? '#16b364' : '#f79038'}
          />
          <span>{record.oqcStatus === 'PENDING' ? '待检' : `${record.passRate}%`}</span>
        </div>
      ),
    },
    {
      title: '检验人 / 时间',
      width: 114,
      render: (_, record) =>
        stack(record.inspectorName || '—', record.inspectedAt ? fmtTime(record.inspectedAt) : '待检验'),
    },
    {
      title: '出货单',
      width: 118,
      render: (_, record) =>
        record.shipmentCode ? (
          <div className="qc-stack">
            <span className="qc-code">{shortTail(record.shipmentCode)}</span>
            <em>{SHIPMENT_STATUS[record.shipmentStatus] || record.shipmentStatus || '—'}</em>
          </div>
        ) : (
          <Text type="secondary">未生成</Text>
        ),
    },
    { title: '操作', width: 58, fixed: 'right', render: (_, record) => actionButton('oqc', record) },
  ]

  const projectQualityColumns = [
    { title: '项目', width: 210, render: (_, record) => projectCell(record) },
    {
      title: '来料检验',
      width: 148,
      render: (_, record) => stack(`${record.iqcTotal} 批`, `待检 ${record.iqcPending} · 合格 ${record.iqcPassed}`, false),
    },
    {
      title: '出货检验',
      width: 148,
      render: (_, record) => stack(`${record.oqcTotal} 批`, `待检 ${record.oqcPending} · 合格 ${record.oqcPassed}`, false),
    },
    {
      title: '检验数量',
      width: 122,
      render: (_, record) => stack(`IQC ${qty(record.iqcQty)}`, `OQC ${qty(record.oqcQty)}`),
    },
    {
      title: '合格率',
      width: 112,
      render: (_, record) => (
        <div className="qc-rate">
          <Progress
            percent={record.judgedTotal ? record.passRate : 0}
            size="small"
            showInfo={false}
            strokeColor={record.qualityStatus === 'FAIL' ? '#f04438' : record.qualityStatus === 'PENDING' ? '#f79009' : '#16b364'}
          />
          <span>{record.judgedTotal ? `${record.passRate}%` : '待检'}</span>
        </div>
      ),
    },
    {
      title: '质量状态',
      dataIndex: 'qualityStatus',
      width: 112,
      render: (value) => statusTag(PROJECT_QUALITY_STATUS, value),
    },
    { title: '操作', width: 58, fixed: 'right', render: (_, record) => actionButton('project', record) },
  ]

  const tableKey = `${tab}-${projectId}-${status}-${keyword}`

  const detailRecord = detail.record
  const drawerTitle = {
    iqc: '来料检验明细',
    oqc: 'OQC 出货检验明细',
    project: '项目质量档案',
  }[detail.kind]

  const projectIqc = detail.kind === 'project' && detailRecord
    ? (data?.incomingInspections || []).filter((row) => row.projectId === detailRecord.projectId)
    : []
  const projectOqc = detail.kind === 'project' && detailRecord
    ? (data?.oqcInspections || []).filter((row) => row.projectId === detailRecord.projectId)
    : []

  const itemColumns = [
    {
      title: '物料 / 编码',
      width: 230,
      render: (_, record) => (
        <div className="qc-stack">
          <span>{record.materialName}</span>
          <em>{record.materialCode || '—'}</em>
        </div>
      ),
    },
    { title: '规格型号', dataIndex: 'specModel', width: 140, render: (value) => value || '—' },
    {
      title: '到货 / 合格 / NG',
      width: 130,
      align: 'right',
      render: (_, record) => `${qty(record.receivedQty)} / ${qty(record.passQty)} / ${qty(record.ngQty)}`,
    },
    { title: '判定', dataIndex: 'result', width: 88, render: (value) => statusTag(INSPECTION_STATUS, value) },
    { title: '备注', dataIndex: 'remark', render: (value) => value || '—' },
  ]

  const projectInspectionColumns = [
    {
      title: '类型',
      width: 72,
      render: (_, record) => (
        <Tag bordered={false} color={record.__type === 'IQC' ? 'blue' : 'purple'}>
          {record.__type}
        </Tag>
      ),
    },
    {
      title: '检验单号',
      width: 230,
      render: (_, record) => <span className="qc-code">{record.inspectionCode || record.oqcCode}</span>,
    },
    {
      title: '状态',
      width: 90,
      render: (_, record) => statusTag(INSPECTION_STATUS, record.inspectionStatus || record.oqcStatus),
    },
    {
      title: '数量 / 合格 / NG',
      width: 130,
      align: 'right',
      render: (_, record) =>
        `${qty(record.totalQty ?? record.inspectionQty)} / ${qty(record.passQty)} / ${qty(record.ngQty)}`,
    },
    {
      title: '检验时间',
      width: 126,
      render: (_, record) => (record.inspectedAt ? fmtDate(record.inspectedAt) : '待检验'),
    },
  ]

  const projectInspectionRows = [
    ...projectIqc.map((row) => ({ ...row, __type: 'IQC' })),
    ...projectOqc.map((row) => ({ ...row, __type: 'OQC' })),
  ]

  const detailDescriptions = () => {
    const record = detailRecord
    if (!record) return null

    if (detail.kind === 'iqc') {
      return (
        <Descriptions size="small" column={2} bordered>
          <Descriptions.Item label="检验单号" span={2}>
            <span className="qc-code">{record.inspectionCode}</span>
          </Descriptions.Item>
          <Descriptions.Item label="项目">{record.projectName || '—'}</Descriptions.Item>
          <Descriptions.Item label="项目编号">{record.projectCode || '—'}</Descriptions.Item>
          <Descriptions.Item label="采购单">
            <span className="qc-code-inline">{record.poCode || '—'}</span>
          </Descriptions.Item>
          <Descriptions.Item label="供应商">{record.supplierName || '—'}</Descriptions.Item>
          <Descriptions.Item label="检验状态">{statusTag(INSPECTION_STATUS, record.inspectionStatus)}</Descriptions.Item>
          <Descriptions.Item label="处置方式">
            {record.disposition ? DISPOSITION[record.disposition] || record.disposition : '待判定'}
          </Descriptions.Item>
          <Descriptions.Item label="到货 / 合格 / NG">
            {qty(record.totalQty)} / {qty(record.passQty)} / <Text type={num(record.ngQty) > 0 ? 'danger' : 'secondary'}>{qty(record.ngQty)}</Text>
          </Descriptions.Item>
          <Descriptions.Item label="合格率">
            {record.inspectionStatus === 'PENDING' ? '待检' : `${record.passRate}%`}
          </Descriptions.Item>
          <Descriptions.Item label="检验人">{record.inspectorName || '—'}</Descriptions.Item>
          <Descriptions.Item label="检验时间">{fmtTime(record.inspectedAt)}</Descriptions.Item>
          <Descriptions.Item label="到货时间">{fmtTime(record.receivedAt)}</Descriptions.Item>
          <Descriptions.Item label="检验明细">{record.itemCount} 项</Descriptions.Item>
          <Descriptions.Item label="备注" span={2}>
            {record.remark || '—'}
          </Descriptions.Item>
        </Descriptions>
      )
    }

    if (detail.kind === 'oqc') {
      return (
        <Descriptions size="small" column={2} bordered>
          <Descriptions.Item label="OQC 单号" span={2}>
            <span className="qc-code">{record.oqcCode}</span>
          </Descriptions.Item>
          <Descriptions.Item label="项目">{record.projectName || '—'}</Descriptions.Item>
          <Descriptions.Item label="项目编号">{record.projectCode || '—'}</Descriptions.Item>
          <Descriptions.Item label="执行单">
            <span className="qc-code-inline">{record.executionCode || '—'}</span>
          </Descriptions.Item>
          <Descriptions.Item label="生产状态">
            {PRODUCTION_STATUS[record.executionStatus] || record.executionStatus || '—'}
          </Descriptions.Item>
          <Descriptions.Item label="来源通知">
            <span className="qc-code-inline">{record.noticeNo || '—'}</span>
          </Descriptions.Item>
          <Descriptions.Item label="计划交付">{fmtDate(record.plannedDeliveryDate)}</Descriptions.Item>
          <Descriptions.Item label="检验状态">{statusTag(INSPECTION_STATUS, record.oqcStatus)}</Descriptions.Item>
          <Descriptions.Item label="处置方式">
            {record.disposition ? DISPOSITION[record.disposition] || record.disposition : '待判定'}
          </Descriptions.Item>
          <Descriptions.Item label="送检 / 合格 / NG">
            {qty(record.inspectionQty)} / {qty(record.passQty)} / <Text type={num(record.ngQty) > 0 ? 'danger' : 'secondary'}>{qty(record.ngQty)}</Text>
          </Descriptions.Item>
          <Descriptions.Item label="合格率">
            {record.oqcStatus === 'PENDING' ? '待检' : `${record.passRate}%`}
          </Descriptions.Item>
          <Descriptions.Item label="检验人">{record.inspectorName || '—'}</Descriptions.Item>
          <Descriptions.Item label="检验时间">{fmtTime(record.inspectedAt)}</Descriptions.Item>
          <Descriptions.Item label="出货单">
            {record.shipmentCode ? <span className="qc-code-inline">{record.shipmentCode}</span> : '未生成'}
          </Descriptions.Item>
          <Descriptions.Item label="出货状态">
            {SHIPMENT_STATUS[record.shipmentStatus] || record.shipmentStatus || '—'}
          </Descriptions.Item>
          <Descriptions.Item label="备注" span={2}>
            {record.remark || '—'}
          </Descriptions.Item>
        </Descriptions>
      )
    }

    return (
      <Descriptions size="small" column={2} bordered>
        <Descriptions.Item label="项目" span={2}>{record.projectName || '—'}</Descriptions.Item>
        <Descriptions.Item label="项目编号">{record.projectCode || '—'}</Descriptions.Item>
        <Descriptions.Item label="质量状态">{statusTag(PROJECT_QUALITY_STATUS, record.qualityStatus)}</Descriptions.Item>
        <Descriptions.Item label="来料检验">
          {record.iqcTotal} 批 · 待检 {record.iqcPending}
        </Descriptions.Item>
        <Descriptions.Item label="出货检验">
          {record.oqcTotal} 批 · 待检 {record.oqcPending}
        </Descriptions.Item>
        <Descriptions.Item label="检验数量">
          IQC {qty(record.iqcQty)} / OQC {qty(record.oqcQty)}
        </Descriptions.Item>
        <Descriptions.Item label="合格率">
          {record.judgedTotal ? `${record.passRate}%` : '待检'}
        </Descriptions.Item>
        <Descriptions.Item label="不合格数量">
          {qty(record.ngQty)}
        </Descriptions.Item>
        <Descriptions.Item label="已判 / 待判">
          {record.judgedTotal} / {record.pendingTotal}
        </Descriptions.Item>
      </Descriptions>
    )
  }

  const s = summary

  return (
    <div className="page-wrap quality-center">
      <div className="task-page-head">
        <div>
          <Title level={4} style={{ margin: 0 }}>
            质量与检验
          </Title>
          <Paragraph type="secondary" style={{ margin: '6px 0 0' }}>
            跨项目汇总来料 IQC 与出货 OQC 检验结果、待判批次和项目质量状态；检验判定与处置进入项目详情完成。
          </Paragraph>
        </div>
        <Space wrap>
          <span className="qc-sync">数据来自 MySQL · {s ? fmtTime(data?.generatedAt) : '加载中'}</span>
          <Button icon={<ReloadOutlined />} loading={loading} onClick={load}>
            刷新
          </Button>
        </Space>
      </div>

      <Row gutter={[14, 14]} className="qc-kpi">
        <Col xs={24} sm={12} xl={6}>
          <StatCard
            icon={<SafetyCertificateOutlined />}
            label="检验批次"
            value={s?.inspectionTotal ?? '—'}
            extra={s ? `IQC ${s.iqcTotal} · OQC ${s.oqcTotal}` : '加载中'}
            tone="#0f9f6e"
          />
        </Col>
        <Col xs={24} sm={12} xl={6}>
          <StatCard
            icon={<ClockCircleOutlined />}
            label="待判批次"
            value={s?.pendingTotal ?? '—'}
            extra={s ? `来料 ${s.iqcPending} · 出货 ${s.oqcPending}` : '加载中'}
            tone="#f79009"
          />
        </Col>
        <Col xs={24} sm={12} xl={6}>
          <StatCard
            icon={<CheckCircleOutlined />}
            label="已判合格率"
            value={s?.judgedTotal ? `${s.overallPassRate}%` : '—'}
            extra={s ? `已判 ${s.judgedTotal} 批 · NG ${s.ngTotal}` : '加载中'}
            tone="#14b8a6"
          />
        </Col>
        <Col xs={24} sm={12} xl={6}>
          <StatCard
            icon={<ProjectOutlined />}
            label="覆盖项目"
            value={s?.inspectionProjectCount ?? '—'}
            extra={s ? `全部 ${s.projectTotal} 个 · 未覆盖 ${s.uncoveredProjectCount} 个` : '加载中'}
            tone="#2f6bff"
          />
        </Col>
      </Row>

      <Card className="qc-flow-card" styles={{ body: { padding: '14px 16px' } }} loading={!s}>
        <div className="qc-flow-head">
          <span>质量检验链路</span>
          <em>从来料到出货的检验覆盖与判定结果</em>
        </div>
        <div className="qc-flow">
          <div className="qc-flow-step">
            <div className="qc-flow-label">来料检验</div>
            <div className="qc-flow-value">{s?.iqcTotal ?? '—'}</div>
            <div className="qc-flow-extra">待检 {s?.iqcPending ?? '—'} · 合格 {s?.iqcPassed ?? '—'}</div>
          </div>
          <div className="qc-flow-step">
            <div className="qc-flow-label">出货检验</div>
            <div className="qc-flow-value">{s?.oqcTotal ?? '—'}</div>
            <div className="qc-flow-extra">待检 {s?.oqcPending ?? '—'} · 合格 {s?.oqcPassed ?? '—'}</div>
          </div>
          <div className="qc-flow-step">
            <div className="qc-flow-label">已判批次</div>
            <div className="qc-flow-value">{s?.judgedTotal ?? '—'}</div>
            <div className="qc-flow-extra">合格率 {s?.overallPassRate ?? '—'}% · NG {s?.ngTotal ?? '—'}</div>
          </div>
          <div className="qc-flow-step">
            <div className="qc-flow-label">检验覆盖</div>
            <div className="qc-flow-value">{s?.inspectionProjectCount ?? '—'}</div>
            <div className="qc-flow-extra">全部 {s?.projectTotal ?? '—'} 个项目 · 未覆盖 {s?.uncoveredProjectCount ?? '—'}</div>
          </div>
        </div>
      </Card>

      <Card className="qc-main-card" styles={{ body: { padding: '16px 18px 8px' } }}>
        <Spin spinning={loading}>
          <div className="qc-toolbar">
            <Select
              className="qc-project-select"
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
              className="qc-search"
              allowClear
              prefix={<SearchOutlined />}
              value={keyword}
              onChange={(event) => setKeyword(event.target.value)}
              placeholder={
                tab === 'iqc'
                  ? '搜索检验单、采购单、供应商、物料'
                  : tab === 'oqc'
                    ? '搜索 OQC、执行单、出货单、项目'
                    : '搜索项目名称或编号'
              }
            />
            <Select className="qc-status-select" value={status} onChange={setStatus} options={currentStatusOptions} />
            <span className="qc-result-count">
              {tab === 'iqc'
                ? `筛出 ${filteredIqc.length} 张来料检验`
                : tab === 'oqc'
                  ? `筛出 ${filteredOqc.length} 张 OQC`
                  : `筛出 ${filteredProjectQuality.length} 个项目`}
            </span>
          </div>

          <Tabs
            className="qc-tabs"
            activeKey={tab}
            onChange={switchTab}
            items={[
              {
                key: 'iqc',
                label: (
                  <span>
                    来料检验 <span className="qc-tab-count">{s?.iqcTotal ?? 0}</span>
                  </span>
                ),
                children: (
                  <Table
                    key={`iqc-${tableKey}`}
                    size="middle"
                    className="qc-table"
                    rowKey="id"
                    columns={iqcColumns}
                    dataSource={filteredIqc}
                    pagination={tablePagination(filteredIqc.length)}
                    scroll={{ x: 1150 }}
                    onRow={rowProps('iqc')}
                    locale={{
                      emptyText: <Empty image={Empty.PRESENTED_IMAGE_SIMPLE} description="当前筛选下没有来料检验" />,
                    }}
                  />
                ),
              },
              {
                key: 'oqc',
                label: (
                  <span>
                    出货检验 <span className="qc-tab-count">{s?.oqcTotal ?? 0}</span>
                  </span>
                ),
                children: (
                  <Table
                    key={`oqc-${tableKey}`}
                    size="middle"
                    className="qc-table"
                    rowKey="id"
                    columns={oqcColumns}
                    dataSource={filteredOqc}
                    pagination={tablePagination(filteredOqc.length)}
                    scroll={{ x: 1150 }}
                    onRow={rowProps('oqc')}
                    locale={{
                      emptyText: <Empty image={Empty.PRESENTED_IMAGE_SIMPLE} description="当前筛选下没有 OQC 检验" />,
                    }}
                  />
                ),
              },
              {
                key: 'projects',
                label: (
                  <span>
                    项目质量 <span className="qc-tab-count">{s?.inspectionProjectCount ?? 0}</span>
                  </span>
                ),
                children: (
                  <Table
                    key={`project-${tableKey}`}
                    size="middle"
                    className="qc-table"
                    rowKey="projectId"
                    columns={projectQualityColumns}
                    dataSource={filteredProjectQuality}
                    pagination={tablePagination(filteredProjectQuality.length, 7)}
                    scroll={{ x: 1150 }}
                    onRow={rowProps('project')}
                    locale={{
                      emptyText: <Empty image={Empty.PRESENTED_IMAGE_SIMPLE} description="当前筛选下没有质量档案" />,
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
        className="qc-drawer"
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
            {detailDescriptions()}
            {detail.kind === 'iqc' ? (
              <>
                <div className="qc-drawer-section-title">检验物料明细</div>
                <MiniTable columns={itemColumns} rows={detailRecord.items || []} empty="没有检验物料明细" />
              </>
            ) : null}
            {detail.kind === 'project' ? (
              <>
                <div className="qc-drawer-section-title">项目检验记录</div>
                <MiniTable columns={projectInspectionColumns} rows={projectInspectionRows} empty="该项目暂无检验记录" />
              </>
            ) : null}
            <div className="qc-drawer-note">
              <span>只读视图</span>
              <em>
                来料判定 / 入库请进入项目详情「来料与库存」页签，OQC 判定 / 出货请在「生产与出货」页签完成。
              </em>
            </div>
          </>
        ) : null}
      </Drawer>
    </div>
  )
}
