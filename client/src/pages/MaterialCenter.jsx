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
  Segmented,
  Select,
  Space,
  Spin,
  Table,
  Tabs,
  Tag,
  Typography,
} from 'antd'
import {
  AuditOutlined,
  DatabaseOutlined,
  ExperimentOutlined,
  ReloadOutlined,
  SearchOutlined,
  TruckOutlined,
} from '@ant-design/icons'
import dayjs from 'dayjs'
import { fetchMaterialOverview } from '@/api/material'

const { Title, Paragraph } = Typography

const BOM_TYPE = {
  MECHANICAL: '机械',
  ELECTRICAL: '电气',
  ELECTRONIC: '电子',
}

const MATERIAL_TYPE = {
  STANDARD: '标准件',
  MACHINED: '机加件',
  PURCHASED: '外购件',
  OUTSOURCE: '外协件',
}

const BOM_STATUS = {
  DRAFT: { text: '草稿', color: 'warning' },
  RELEASED: { text: '已发布', color: 'success' },
  ARCHIVED: { text: '已归档', color: 'default' },
}

const PR_STATUS = {
  DRAFT: { text: '草稿', color: 'default' },
  SUBMITTED: { text: '待审批', color: 'warning' },
  APPROVED: { text: '已批准', color: 'success' },
  REJECTED: { text: '已驳回', color: 'error' },
  ORDERED: { text: '已转采购', color: 'processing' },
  CANCELLED: { text: '已取消', color: 'default' },
}

const PO_STATUS = {
  DRAFT: { text: '待下单', color: 'default' },
  ISSUED: { text: '已下单', color: 'processing' },
  PARTIAL: { text: '部分收货', color: 'warning' },
  RECEIVED: { text: '已完成', color: 'success' },
  CANCELLED: { text: '已取消', color: 'default' },
}

const IQC_STATUS = {
  PENDING: { text: '待检', color: 'warning' },
  PASSED: { text: '合格', color: 'success' },
  FAILED: { text: '不合格', color: 'error' },
  CONCESSION: { text: '让步接收', color: 'gold' },
}

const STOCK_STATUS = {
  DRAFT: { text: '待确认', color: 'warning' },
  CONFIRMED: { text: '已入库', color: 'success' },
  CANCELLED: { text: '已取消', color: 'default' },
}

const SUPPLIER_STATUS = {
  ACTIVE: { text: '合作中', color: 'success' },
  INACTIVE: { text: '停用', color: 'default' },
}

const IQC_RESULT = {
  PENDING: { text: '待检', color: 'warning' },
  PASS: { text: '合格', color: 'success' },
  FAIL: { text: '不合格', color: 'error' },
  CONCESSION: { text: '让步', color: 'gold' },
}

const SUPPLIER_CATEGORY = {
  MECHANICAL: '机械',
  ELECTRICAL: '电气',
  ELECTRONIC: '电子',
  STANDARD: '标准件',
  MACHINED: '机加件',
  OTHER: '其他',
}

const STATUS_MAPS = {
  boms: BOM_STATUS,
  requisitions: PR_STATUS,
  orders: PO_STATUS,
  inspections: IQC_STATUS,
  stockins: STOCK_STATUS,
  suppliers: SUPPLIER_STATUS,
}

const STATUS_FILTERS = {
  boms: BOM_STATUS,
  requisitions: PR_STATUS,
  orders: PO_STATUS,
  inspections: IQC_STATUS,
  stockins: STOCK_STATUS,
  suppliers: SUPPLIER_STATUS,
}

const fmtDate = (value) => (value ? dayjs(value).format('YYYY-MM-DD') : '—')
const fmtTime = (value) => (value ? dayjs(value).format('YYYY-MM-DD HH:mm') : '—')
const num = (value) => Number(value || 0)
const qty = (value) => {
  const n = num(value)
  return Number.isInteger(n) ? n.toLocaleString('zh-CN') : n.toFixed(3).replace(/0+$/, '').replace(/\.$/, '')
}
const money = (value) =>
  `¥${num(value).toLocaleString('zh-CN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`
const moneyShort = (value) => {
  const n = num(value)
  return n >= 10000 ? `¥${(n / 10000).toFixed(2)} 万` : `¥${n.toLocaleString('zh-CN', { maximumFractionDigits: 0 })}`
}
const overdueDays = (value) => {
  if (!value) return 0
  const diff = dayjs().startOf('day').diff(dayjs(value).startOf('day'), 'day')
  return diff > 0 ? diff : 0
}
const keywordHit = (values, keyword) =>
  !keyword || values.filter(Boolean).join(' ').toLowerCase().includes(keyword.toLowerCase())
const itemsHit = (items, keyword) =>
  !keyword ||
  (items || []).some((item) =>
    keywordHit([item.materialCode, item.materialName, item.specModel, item.supplierName], keyword),
  )
const statusTag = (map, value) => {
  const meta = map[value] || { text: value || '—', color: 'default' }
  return <Tag color={meta.color} bordered={false}>{meta.text}</Tag>
}
const statusOptions = (map) => [
  { value: 'ALL', label: '全部状态' },
  ...Object.entries(map).map(([value, meta]) => ({ value, label: meta.text })),
]

const projectCell = (record) => (
  <div className="mat-project-cell">
    <span>{record.projectName || '—'}</span>
    <em>{record.projectCode || ''}</em>
  </div>
)

const materialNameCell = (_, record) => (
  <div className="mat-stack">
    <span>{record.materialName || '—'}</span>
    <em>{record.specModel || '—'}</em>
  </div>
)

const bomItemColumns = [
  { title: '物料', width: 220, render: materialNameCell },
  {
    title: '编码',
    dataIndex: 'materialCode',
    width: 140,
    render: (value) => <span className="mat-code">{value || '—'}</span>,
  },
  {
    title: '数量 / 单位',
    width: 92,
    align: 'right',
    render: (_, record) => `${qty(record.quantity)} ${record.unit || ''}`,
  },
  {
    title: '类型 / 供应商',
    width: 150,
    render: (_, record) => (
      <div className="mat-stack">
        <span>{MATERIAL_TYPE[record.materialType] || record.materialType || '—'}</span>
        <em>{record.supplierName || '—'}</em>
      </div>
    ),
  },
  { title: '单价', dataIndex: 'unitPrice', width: 84, align: 'right', render: money },
  { title: '金额', dataIndex: 'amount', width: 100, align: 'right', render: money },
]

const prItemColumns = [
  { title: '物料', width: 240, render: materialNameCell },
  {
    title: '编码',
    dataIndex: 'materialCode',
    width: 150,
    render: (value) => <span className="mat-code">{value || '—'}</span>,
  },
  {
    title: '数量 / 单位',
    width: 92,
    align: 'right',
    render: (_, record) => `${qty(record.quantity)} ${record.unit || ''}`,
  },
  { title: '供应商', dataIndex: 'supplierName', width: 130, ellipsis: true, render: (value) => value || '—' },
  { title: '金额', dataIndex: 'amount', width: 108, align: 'right', render: money },
]

const poItemColumns = [
  { title: '物料', width: 240, render: materialNameCell },
  {
    title: '编码',
    dataIndex: 'materialCode',
    width: 150,
    render: (value) => <span className="mat-code">{value || '—'}</span>,
  },
  {
    title: '订购 / 已收',
    width: 100,
    align: 'right',
    render: (_, record) => `${qty(record.quantity)} / ${qty(record.receivedQty)}`,
  },
  { title: '单价', dataIndex: 'unitPrice', width: 88, align: 'right', render: money },
  { title: '金额', dataIndex: 'amount', width: 108, align: 'right', render: money },
]

const iqcItemColumns = [
  { title: '物料', width: 240, render: materialNameCell },
  {
    title: '编码',
    dataIndex: 'materialCode',
    width: 150,
    render: (value) => <span className="mat-code">{value || '—'}</span>,
  },
  { title: '到货', dataIndex: 'receivedQty', width: 76, align: 'right', render: qty },
  {
    title: '合格 / 不合格',
    width: 118,
    align: 'right',
    render: (_, record) => `${qty(record.passQty)} / ${qty(record.ngQty)}`,
  },
  {
    title: '判定',
    dataIndex: 'result',
    width: 86,
    render: (value) => statusTag(IQC_RESULT, value),
  },
]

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

function ItemTable({ columns, rows, empty = '暂无明细' }) {
  return (
    <Table
      size="small"
      className="mat-detail-table"
      rowKey="id"
      columns={columns}
      dataSource={rows || []}
      pagination={false}
      locale={{ emptyText: <Empty image={Empty.PRESENTED_IMAGE_SIMPLE} description={empty} /> }}
    />
  )
}

export default function MaterialCenter() {
  const { message } = AntdApp.useApp()
  const navigate = useNavigate()

  const [data, setData] = useState(null)
  const [loading, setLoading] = useState(false)
  const [tab, setTab] = useState('requisitions')
  const [warehouseView, setWarehouseView] = useState('inspections')
  const [projectId, setProjectId] = useState('ALL')
  const [status, setStatus] = useState('ALL')
  const [keyword, setKeyword] = useState('')
  const [detail, setDetail] = useState({ open: false, kind: 'bom', record: null })

  const load = async () => {
    setLoading(true)
    try {
      const result = await fetchMaterialOverview()
      setData(result)
    } catch (err) {
      if (!err?.code) message.error('物料与采购数据加载失败')
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    load()
  }, [])

  const summary = data?.summary
  const projects = data?.projects || []

  const currentFilterMap = useMemo(() => {
    if (tab !== 'warehouse') return STATUS_FILTERS[tab] || null
    if (warehouseView === 'inspections') return STATUS_FILTERS.inspections
    if (warehouseView === 'stockins') return STATUS_FILTERS.stockins
    return null
  }, [tab, warehouseView])

  const currentStatusOptions = useMemo(
    () => (currentFilterMap ? statusOptions(currentFilterMap) : []),
    [currentFilterMap],
  )

  const projectMatch = (record) =>
    projectId === 'ALL' || String(record.projectId || '') === String(projectId)

  const filteredBoms = (data?.boms || []).filter(
    (record) =>
      projectMatch(record) &&
      (status === 'ALL' || record.bomStatus === status) &&
      (keywordHit([record.bomCode, record.projectName, record.projectCode, BOM_TYPE[record.bomType]], keyword) ||
        itemsHit(record.items, keyword)),
  )

  const filteredRequisitions = (data?.requisitions || []).filter(
    (record) =>
      projectMatch(record) &&
      (status === 'ALL' || record.reqStatus === status) &&
      (keywordHit(
        [record.reqCode, record.projectName, record.projectCode, record.requesterName],
        keyword,
      ) ||
        itemsHit(record.items, keyword)),
  )

  const filteredOrders = (data?.orders || []).filter(
    (record) =>
      projectMatch(record) &&
      (status === 'ALL' || record.poStatus === status) &&
      (keywordHit(
        [record.poCode, record.projectName, record.projectCode, record.supplierName, record.requisitionCode],
        keyword,
      ) ||
        itemsHit(record.items, keyword)),
  )

  const filteredInspections = (data?.inspections || []).filter(
    (record) =>
      projectMatch(record) &&
      (status === 'ALL' || record.inspectionStatus === status) &&
      (keywordHit([record.inspectionCode, record.projectName, record.poCode, record.supplierName], keyword) ||
        itemsHit(record.items, keyword)),
  )

  const filteredInventory = (data?.inventory || []).filter(
    (record) =>
      projectMatch(record) &&
      keywordHit([record.materialCode, record.materialName, record.specModel, record.projectName], keyword),
  )

  const filteredStockIns = (data?.stockIns || []).filter(
    (record) =>
      projectMatch(record) &&
      (status === 'ALL' || record.stockInStatus === status) &&
      keywordHit([record.stockInCode, record.projectName, record.poCode, record.warehouse], keyword),
  )

  const filteredSuppliers = (data?.suppliers || []).filter(
    (record) =>
      (status === 'ALL' || record.supplierStatus === status) &&
      keywordHit(
        [record.supplierCode, record.supplierName, record.shortName, record.contactName, record.contactPhone],
        keyword,
      ),
  )

  const switchTab = (next) => {
    setStatus('ALL')
    setTab(next)
  }

  const switchWarehouseView = (next) => {
    setStatus('ALL')
    setWarehouseView(next)
  }

  const openDetail = (kind, record, event) => {
    event?.stopPropagation()
    setDetail({ open: true, kind, record })
  }

  const closeDetail = () => setDetail((prev) => ({ ...prev, open: false }))

  const goProject = (record, targetTab) => {
    if (!record?.projectId) return
    navigate(`/project/${record.projectId}?tab=${targetTab}`)
  }

  const focusSupplierOrders = (record) => {
    setTab('orders')
    setProjectId('ALL')
    setStatus('ALL')
    setKeyword(record.supplierName)
  }

  const rowProps = (kind) => (record) => ({
    onClick: () => openDetail(kind, record),
    style: { cursor: 'pointer' },
  })

  const actionButton = (kind, record, text = '明细') => (
    <Button type="link" size="small" onClick={(event) => openDetail(kind, record, event)}>
      {text}
    </Button>
  )

  const bomColumns = [
    {
      title: 'BOM 编号',
      dataIndex: 'bomCode',
      width: 196,
      render: (value) => <span className="mat-code">{value}</span>,
    },
    { title: '项目', width: 190, render: (_, record) => projectCell(record) },
    { title: '类型', dataIndex: 'bomType', width: 76, render: (value) => BOM_TYPE[value] || value || '—' },
    {
      title: '版本 / 状态',
      width: 118,
      render: (_, record) => (
        <Space size={6}>
          <span className="mat-version">V{record.version}</span>
          {statusTag(BOM_STATUS, record.bomStatus)}
        </Space>
      ),
    },
    {
      title: '明细',
      width: 78,
      align: 'right',
      render: (_, record) => `${record.itemCount || 0} 项`,
    },
    { title: '金额', dataIndex: 'totalAmount', width: 118, align: 'right', render: money },
    {
      title: '编制 / 发布',
      width: 150,
      render: (_, record) => (
        <div className="mat-stack">
          <span>{record.preparedByName || '—'}</span>
          <em>{record.releasedAt ? fmtDate(record.releasedAt) : '未发布'}</em>
        </div>
      ),
    },
    {
      title: '操作',
      width: 78,
      fixed: 'right',
      render: (_, record) => actionButton('bom', record),
    },
  ]

  const requisitionColumns = [
    {
      title: '申请编号',
      dataIndex: 'reqCode',
      width: 178,
      render: (value) => <span className="mat-code">{value}</span>,
    },
    { title: '项目', width: 190, render: (_, record) => projectCell(record) },
    { title: '状态', dataIndex: 'reqStatus', width: 96, render: (value) => statusTag(PR_STATUS, value) },
    {
      title: '明细',
      width: 78,
      align: 'right',
      render: (_, record) => `${record.itemCount || 0} 项`,
    },
    { title: '金额', dataIndex: 'totalAmount', width: 122, align: 'right', render: money },
    { title: '需求日期', dataIndex: 'requiredDate', width: 106, render: fmtDate },
    {
      title: '申请人 / 提交',
      width: 150,
      render: (_, record) => (
        <div className="mat-stack">
          <span>{record.requesterName || '—'}</span>
          <em>{fmtTime(record.submittedAt)}</em>
        </div>
      ),
    },
    {
      title: '操作',
      width: 78,
      fixed: 'right',
      render: (_, record) => actionButton('requisition', record),
    },
  ]

  const orderColumns = [
    {
      title: '采购单号',
      dataIndex: 'poCode',
      width: 190,
      render: (value) => <span className="mat-code">{value}</span>,
    },
    { title: '项目', width: 184, render: (_, record) => projectCell(record) },
    { title: '供应商', dataIndex: 'supplierName', width: 132, ellipsis: true },
    { title: '状态', dataIndex: 'poStatus', width: 100, render: (value) => statusTag(PO_STATUS, value) },
    { title: '金额', dataIndex: 'totalAmount', width: 116, align: 'right', render: money },
    {
      title: '收货进度',
      width: 150,
      render: (_, record) => (
        <div className="mat-progress">
          <Progress
            percent={record.progress}
            size="small"
            showInfo={false}
            strokeColor={record.progress === 100 ? '#16b364' : record.progress > 0 ? '#f79009' : '#98a2b3'}
          />
          <span>
            {qty(record.receivedQty)} / {qty(record.totalQty)}
          </span>
        </div>
      ),
    },
    {
      title: '预计到货',
      dataIndex: 'expectedDate',
      width: 130,
      render: (value, record) => {
        const late = ['DRAFT', 'ISSUED', 'PARTIAL'].includes(record.poStatus) ? overdueDays(value) : 0
        return late ? (
          <div className="mat-overdue">
            <span>{fmtDate(value)}</span>
            <em>逾期 {late} 天</em>
          </div>
        ) : (
          fmtDate(value)
        )
      },
    },
    {
      title: '操作',
      width: 78,
      fixed: 'right',
      render: (_, record) => actionButton('order', record),
    },
  ]

  const inspectionColumns = [
    {
      title: '检验单号',
      dataIndex: 'inspectionCode',
      width: 210,
      render: (value) => <span className="mat-code">{value}</span>,
    },
    { title: '项目', width: 184, render: (_, record) => projectCell(record) },
    {
      title: '采购单 / 供应商',
      width: 190,
      render: (_, record) => (
        <div className="mat-stack">
          <span className="mat-code-inline">{record.poCode || '—'}</span>
          <em>{record.supplierName || '—'}</em>
        </div>
      ),
    },
    { title: '状态', dataIndex: 'inspectionStatus', width: 92, render: (value) => statusTag(IQC_STATUS, value) },
    { title: '到货数量', dataIndex: 'totalQty', width: 88, align: 'right', render: qty },
    { title: '合格 / 不合格', width: 112, align: 'right', render: (_, record) => `${qty(record.passQty)} / ${qty(record.ngQty)}` },
    { title: '到货时间', dataIndex: 'receivedAt', width: 126, render: fmtDate },
    {
      title: '操作',
      width: 78,
      fixed: 'right',
      render: (_, record) => actionButton('inspection', record),
    },
  ]

  const inventoryColumns = [
    { title: '项目', width: 190, render: (_, record) => projectCell(record) },
    {
      title: '物料编码',
      dataIndex: 'materialCode',
      width: 160,
      render: (value) => <span className="mat-code">{value}</span>,
    },
    { title: '物料名称', dataIndex: 'materialName', width: 160, ellipsis: true },
    { title: '规格型号', dataIndex: 'specModel', width: 190, ellipsis: true, render: (value) => value || '—' },
    { title: '单位', dataIndex: 'unit', width: 60, render: (value) => value || '—' },
    { title: '入库数量', dataIndex: 'inQty', width: 100, align: 'right', render: qty },
    { title: '领用数量', dataIndex: 'outQty', width: 100, align: 'right', render: qty },
    {
      title: '结存数量',
      dataIndex: 'balanceQty',
      width: 104,
      align: 'right',
      render: (value) => <span className="mat-balance">{qty(value)}</span>,
    },
  ]

  const stockInColumns = [
    {
      title: '入库单号',
      dataIndex: 'stockInCode',
      width: 190,
      render: (value) => <span className="mat-code">{value}</span>,
    },
    { title: '项目', width: 190, render: (_, record) => projectCell(record) },
    {
      title: '采购单 / 检验',
      width: 200,
      render: (_, record) => (
        <div className="mat-stack">
          <span className="mat-code-inline">{record.poCode || '—'}</span>
          <em>{record.inspectionCode || '—'}</em>
        </div>
      ),
    },
    { title: '仓库', dataIndex: 'warehouse', width: 100, render: (value) => value || '—' },
    { title: '状态', dataIndex: 'stockInStatus', width: 96, render: (value) => statusTag(STOCK_STATUS, value) },
    { title: '数量', dataIndex: 'totalQty', width: 86, align: 'right', render: qty },
    { title: '金额', dataIndex: 'totalAmount', width: 116, align: 'right', render: money },
    { title: '确认时间', dataIndex: 'confirmedAt', width: 140, render: fmtTime },
    {
      title: '操作',
      width: 78,
      fixed: 'right',
      render: (_, record) => actionButton('stock', record),
    },
  ]

  const supplierColumns = [
    {
      title: '供应商编码',
      dataIndex: 'supplierCode',
      width: 134,
      render: (value) => <span className="mat-code">{value}</span>,
    },
    {
      title: '供应商名称',
      width: 200,
      render: (_, record) => (
        <div className="mat-stack">
          <span>{record.supplierName}</span>
          <em>{record.shortName || '—'}</em>
        </div>
      ),
    },
    {
      title: '类别',
      dataIndex: 'category',
      width: 82,
      render: (value) => SUPPLIER_CATEGORY[value] || value || '—',
    },
    {
      title: '联系人 / 电话',
      width: 150,
      render: (_, record) => (
        <div className="mat-stack">
          <span>{record.contactName || '—'}</span>
          <em>{record.contactPhone || '—'}</em>
        </div>
      ),
    },
    { title: '状态', dataIndex: 'supplierStatus', width: 88, render: (value) => statusTag(SUPPLIER_STATUS, value) },
    { title: '采购单', dataIndex: 'orderCount', width: 76, align: 'right', render: (value) => `${value || 0} 张` },
    { title: '在途', dataIndex: 'openOrderCount', width: 70, align: 'right', render: (value) => `${value || 0} 张` },
    { title: '累计采购金额', dataIndex: 'purchaseAmount', width: 128, align: 'right', render: money },
    {
      title: '操作',
      width: 96,
      fixed: 'right',
      render: (_, record) => (
        <Button type="link" size="small" onClick={() => focusSupplierOrders(record)}>
          查看采购
        </Button>
      ),
    },
  ]

  const tablePagination = (total, pageSize = 8) => ({
    pageSize,
    total,
    showSizeChanger: false,
    showTotal: (value) => `共 ${value} 条`,
    size: 'small',
  })

  const tableKey = `${projectId}-${status}-${keyword}`

  const renderDrawerTitle = () => {
    if (detail.kind === 'bom') return 'BOM 明细'
    if (detail.kind === 'requisition') return '采购申请明细'
    if (detail.kind === 'order') return '采购订单明细'
    if (detail.kind === 'inspection') return '来料检验明细'
    if (detail.kind === 'stock') return '入库单明细'
    return '明细'
  }

  const detailRecord = detail.record

  const detailItems = () => {
    if (!detailRecord) return null
    if (detail.kind === 'bom') return <ItemTable columns={bomItemColumns} rows={detailRecord.items} />
    if (detail.kind === 'requisition') return <ItemTable columns={prItemColumns} rows={detailRecord.items} />
    if (detail.kind === 'order') return <ItemTable columns={poItemColumns} rows={detailRecord.items} />
    if (detail.kind === 'inspection') return <ItemTable columns={iqcItemColumns} rows={detailRecord.items} />
    return null
  }

  const detailDescriptions = () => {
    const record = detailRecord
    if (!record) return null

    if (detail.kind === 'bom') {
      return (
        <Descriptions size="small" column={2} bordered>
          <Descriptions.Item label="BOM编号" span={2}>
            <span className="mat-code">{record.bomCode}</span>
          </Descriptions.Item>
          <Descriptions.Item label="项目">{record.projectName || '—'}</Descriptions.Item>
          <Descriptions.Item label="项目编号">{record.projectCode || '—'}</Descriptions.Item>
          <Descriptions.Item label="类型">{BOM_TYPE[record.bomType] || record.bomType || '—'}</Descriptions.Item>
          <Descriptions.Item label="版本/状态">
            V{record.version} {statusTag(BOM_STATUS, record.bomStatus)}
          </Descriptions.Item>
          <Descriptions.Item label="明细项">{record.itemCount || 0} 项</Descriptions.Item>
          <Descriptions.Item label="金额">{money(record.totalAmount)}</Descriptions.Item>
          <Descriptions.Item label="编制人">{record.preparedByName || '—'}</Descriptions.Item>
          <Descriptions.Item label="发布人">{record.releasedByName || '—'}</Descriptions.Item>
          <Descriptions.Item label="发布日期">{fmtTime(record.releasedAt)}</Descriptions.Item>
          <Descriptions.Item label="备注">{record.remark || '—'}</Descriptions.Item>
        </Descriptions>
      )
    }

    if (detail.kind === 'requisition') {
      return (
        <Descriptions size="small" column={2} bordered>
          <Descriptions.Item label="申请编号" span={2}>
            <span className="mat-code">{record.reqCode}</span>
          </Descriptions.Item>
          <Descriptions.Item label="项目">{record.projectName || '—'}</Descriptions.Item>
          <Descriptions.Item label="项目编号">{record.projectCode || '—'}</Descriptions.Item>
          <Descriptions.Item label="状态">{statusTag(PR_STATUS, record.reqStatus)}</Descriptions.Item>
          <Descriptions.Item label="版本">V{record.version}</Descriptions.Item>
          <Descriptions.Item label="明细项">{record.itemCount || 0} 项</Descriptions.Item>
          <Descriptions.Item label="金额">{money(record.totalAmount)}</Descriptions.Item>
          <Descriptions.Item label="需求日期">{fmtDate(record.requiredDate)}</Descriptions.Item>
          <Descriptions.Item label="申请人">{record.requesterName || '—'}</Descriptions.Item>
          <Descriptions.Item label="提交时间">{fmtTime(record.submittedAt)}</Descriptions.Item>
          <Descriptions.Item label="批准时间">{fmtTime(record.approvedAt)}</Descriptions.Item>
        </Descriptions>
      )
    }

    if (detail.kind === 'order') {
      return (
        <Descriptions size="small" column={2} bordered>
          <Descriptions.Item label="采购单号" span={2}>
            <span className="mat-code">{record.poCode}</span>
          </Descriptions.Item>
          <Descriptions.Item label="项目">{record.projectName || '—'}</Descriptions.Item>
          <Descriptions.Item label="项目编号">{record.projectCode || '—'}</Descriptions.Item>
          <Descriptions.Item label="供应商">{record.supplierName || '—'}</Descriptions.Item>
          <Descriptions.Item label="采购申请">
            <span className="mat-code-inline">{record.requisitionCode || '—'}</span>
          </Descriptions.Item>
          <Descriptions.Item label="状态">{statusTag(PO_STATUS, record.poStatus)}</Descriptions.Item>
          <Descriptions.Item label="金额">{money(record.totalAmount)}</Descriptions.Item>
          <Descriptions.Item label="下单日期">{fmtDate(record.orderDate)}</Descriptions.Item>
          <Descriptions.Item label="预计到货">{fmtDate(record.expectedDate)}</Descriptions.Item>
          <Descriptions.Item label="订购 / 已收 / 未收">
            {qty(record.totalQty)} / {qty(record.receivedQty)} / {qty(record.openQty)}
          </Descriptions.Item>
          <Descriptions.Item label="发出时间">{fmtTime(record.issuedAt)}</Descriptions.Item>
          <Descriptions.Item label="收货时间">{fmtTime(record.receivedAt)}</Descriptions.Item>
        </Descriptions>
      )
    }

    if (detail.kind === 'inspection') {
      return (
        <Descriptions size="small" column={2} bordered>
          <Descriptions.Item label="检验单号" span={2}>
            <span className="mat-code">{record.inspectionCode}</span>
          </Descriptions.Item>
          <Descriptions.Item label="项目">{record.projectName || '—'}</Descriptions.Item>
          <Descriptions.Item label="项目编号">{record.projectCode || '—'}</Descriptions.Item>
          <Descriptions.Item label="采购单">
            <span className="mat-code-inline">{record.poCode || '—'}</span>
          </Descriptions.Item>
          <Descriptions.Item label="供应商">{record.supplierName || '—'}</Descriptions.Item>
          <Descriptions.Item label="状态">{statusTag(IQC_STATUS, record.inspectionStatus)}</Descriptions.Item>
          <Descriptions.Item label="到货数量">{qty(record.totalQty)}</Descriptions.Item>
          <Descriptions.Item label="合格 / 不合格">
            {qty(record.passQty)} / {qty(record.ngQty)}
          </Descriptions.Item>
          <Descriptions.Item label="处置方式">{record.disposition || '—'}</Descriptions.Item>
          <Descriptions.Item label="到货时间">{fmtTime(record.receivedAt)}</Descriptions.Item>
          <Descriptions.Item label="检验时间">{fmtTime(record.inspectedAt)}</Descriptions.Item>
        </Descriptions>
      )
    }

    if (detail.kind === 'stock') {
      return (
        <Descriptions size="small" column={2} bordered>
          <Descriptions.Item label="入库单号" span={2}>
            <span className="mat-code">{record.stockInCode}</span>
          </Descriptions.Item>
          <Descriptions.Item label="项目">{record.projectName || '—'}</Descriptions.Item>
          <Descriptions.Item label="项目编号">{record.projectCode || '—'}</Descriptions.Item>
          <Descriptions.Item label="采购单">
            <span className="mat-code-inline">{record.poCode || '—'}</span>
          </Descriptions.Item>
          <Descriptions.Item label="来料检验">
            <span className="mat-code-inline">{record.inspectionCode || '—'}</span>
          </Descriptions.Item>
          <Descriptions.Item label="仓库">{record.warehouse || '—'}</Descriptions.Item>
          <Descriptions.Item label="状态">{statusTag(STOCK_STATUS, record.stockInStatus)}</Descriptions.Item>
          <Descriptions.Item label="数量">{qty(record.totalQty)}</Descriptions.Item>
          <Descriptions.Item label="金额">{money(record.totalAmount)}</Descriptions.Item>
          <Descriptions.Item label="确认时间">{fmtTime(record.confirmedAt)}</Descriptions.Item>
        </Descriptions>
      )
    }

    return null
  }

  const s = summary

  return (
    <div className="page-wrap material-center">
      <div className="task-page-head">
        <div>
          <Title level={4} style={{ margin: 0 }}>
            物料与采购
          </Title>
          <Paragraph type="secondary" style={{ margin: '6px 0 0' }}>
            跨项目汇总 BOM、采购申请、采购订单、来料检验与库存；具体业务操作进入项目详情完成。
          </Paragraph>
        </div>
        <Space wrap>
          <span className="mat-sync">数据来自 MySQL · {s ? fmtTime(data?.generatedAt) : '加载中'}</span>
          <Button icon={<ReloadOutlined />} loading={loading} onClick={load}>
            刷新
          </Button>
        </Space>
      </div>

      <Row gutter={[14, 14]} className="mat-kpi">
        <Col xs={24} sm={12} xl={6}>
          <StatCard
            icon={<AuditOutlined />}
            label="待审批申请"
            value={s?.prPending ?? '—'}
            extra={s ? `待审金额 ${moneyShort(s.prPendingAmount)} · 申请共 ${s.prTotal} 份` : '加载中'}
            tone="#f79009"
          />
        </Col>
        <Col xs={24} sm={12} xl={6}>
          <StatCard
            icon={<TruckOutlined />}
            label="采购在途"
            value={s?.poOpen ?? '—'}
            extra={
              s
                ? `未收 ${qty(s.openQty)} 件 · ${moneyShort(s.openAmount)} · 逾期 ${s.poOverdue} 单`
                : '加载中'
            }
            tone="#2f6bff"
          />
        </Col>
        <Col xs={24} sm={12} xl={6}>
          <StatCard
            icon={<ExperimentOutlined />}
            label="IQC 待检"
            value={s?.iqcPending ?? '—'}
            extra={s ? `到货 ${qty(s.iqcPendingQty)} 件 · 待确认入库 ${s.stockInPending} 单` : '加载中'}
            tone="#7a5af8"
          />
        </Col>
        <Col xs={24} sm={12} xl={6}>
          <StatCard
            icon={<DatabaseOutlined />}
            label="库存结存"
            value={s?.inventorySku ?? '—'}
            extra={
              s
                ? `结存 ${qty(s.inventoryBalanceQty)} · 入库 ${qty(s.inventoryInQty)} · 领用 ${qty(s.inventoryOutQty)}`
                : '加载中'
            }
            tone="#16b364"
          />
        </Col>
      </Row>

      <Card className="mat-flow-card" styles={{ body: { padding: '14px 16px' } }} loading={!s}>
        <div className="mat-flow-head">
          <span>物料保障链路</span>
          <em>从 BOM 到入库的跨项目流转概览</em>
        </div>
        <div className="mat-flow">
          <div className="mat-flow-step">
            <div className="mat-flow-label">BOM</div>
            <div className="mat-flow-value">{s?.bomTotal ?? '—'}</div>
            <div className="mat-flow-extra">已发布 {s?.bomReleased ?? '—'} · 草稿 {s?.bomDraft ?? '—'}</div>
          </div>
          <div className="mat-flow-step">
            <div className="mat-flow-label">采购申请</div>
            <div className="mat-flow-value">{s?.prTotal ?? '—'}</div>
            <div className="mat-flow-extra">待审批 {s?.prPending ?? '—'} · 已转采购 {s?.prOrdered ?? '—'}</div>
          </div>
          <div className="mat-flow-step">
            <div className="mat-flow-label">采购订单</div>
            <div className="mat-flow-value">{s?.poTotal ?? '—'}</div>
            <div className="mat-flow-extra">在途 {s?.poOpen ?? '—'} · 已收货 {s?.poReceived ?? '—'}</div>
          </div>
          <div className="mat-flow-step">
            <div className="mat-flow-label">来料检验</div>
            <div className="mat-flow-value">{s?.iqcTotal ?? '—'}</div>
            <div className="mat-flow-extra">待检 {s?.iqcPending ?? '—'} 批 · 到货 {qty(s?.iqcPendingQty)} 件</div>
          </div>
          <div className="mat-flow-step">
            <div className="mat-flow-label">入库</div>
            <div className="mat-flow-value">{s?.stockInTotal ?? '—'}</div>
            <div className="mat-flow-extra">待确认 {s?.stockInPending ?? '—'} · 结存 {qty(s?.inventoryBalanceQty)}</div>
          </div>
        </div>
      </Card>

      <Card className="mat-main-card" styles={{ body: { padding: '16px 18px 8px' } }}>
        <Spin spinning={loading}>
          <div className="mat-toolbar">
            {tab !== 'suppliers' ? (
              <Select
                className="mat-project-select"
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
            ) : null}
            <Input
              className="mat-search"
              allowClear
              prefix={<SearchOutlined />}
              value={keyword}
              onChange={(event) => setKeyword(event.target.value)}
              placeholder={
                tab === 'suppliers'
                  ? '搜索供应商名称、编码、联系人'
                  : tab === 'warehouse' && warehouseView === 'inventory'
                    ? '搜索物料编码、名称、规格'
                    : '搜索单号、项目、供应商、物料'
              }
            />
            {currentStatusOptions.length ? (
              <Select
                className="mat-status-select"
                value={status}
                onChange={setStatus}
                options={currentStatusOptions}
              />
            ) : null}
            <span className="mat-result-count">
              {tab === 'warehouse'
                ? warehouseView === 'inspections'
                  ? `筛出 ${filteredInspections.length} 条来料检验`
                  : warehouseView === 'inventory'
                    ? `筛出 ${filteredInventory.length} 条库存物料`
                    : `筛出 ${filteredStockIns.length} 条入库记录`
                : tab === 'suppliers'
                  ? `筛出 ${filteredSuppliers.length} 家供应商`
                  : tab === 'boms'
                    ? `筛出 ${filteredBoms.length} 份 BOM`
                    : tab === 'requisitions'
                      ? `筛出 ${filteredRequisitions.length} 份申请`
                      : `筛出 ${filteredOrders.length} 张采购单`}
            </span>
          </div>

          <Tabs
            className="mat-tabs"
            activeKey={tab}
            onChange={switchTab}
            items={[
              {
                key: 'requisitions',
                label: (
                  <span>
                    采购申请 <span className="mat-tab-count">{s?.prTotal ?? 0}</span>
                  </span>
                ),
                children: (
                  <Table
                    key={`pr-${tableKey}`}
                    size="middle"
                    className="mat-table"
                    rowKey="id"
                    columns={requisitionColumns}
                    dataSource={filteredRequisitions}
                    pagination={tablePagination(filteredRequisitions.length)}
                    scroll={{ x: 1050 }}
                    onRow={rowProps('requisition')}
                    locale={{ emptyText: <Empty image={Empty.PRESENTED_IMAGE_SIMPLE} description="当前筛选下没有采购申请" /> }}
                  />
                ),
              },
              {
                key: 'orders',
                label: (
                  <span>
                    采购订单 <span className="mat-tab-count">{s?.poTotal ?? 0}</span>
                  </span>
                ),
                children: (
                  <Table
                    key={`po-${tableKey}`}
                    size="middle"
                    className="mat-table"
                    rowKey="id"
                    columns={orderColumns}
                    dataSource={filteredOrders}
                    pagination={tablePagination(filteredOrders.length, 8)}
                    scroll={{ x: 1120 }}
                    onRow={rowProps('order')}
                    locale={{ emptyText: <Empty image={Empty.PRESENTED_IMAGE_SIMPLE} description="当前筛选下没有采购订单" /> }}
                  />
                ),
              },
              {
                key: 'boms',
                label: (
                  <span>
                    BOM <span className="mat-tab-count">{s?.bomTotal ?? 0}</span>
                  </span>
                ),
                children: (
                  <Table
                    key={`bom-${tableKey}`}
                    size="middle"
                    className="mat-table"
                    rowKey="id"
                    columns={bomColumns}
                    dataSource={filteredBoms}
                    pagination={tablePagination(filteredBoms.length)}
                    scroll={{ x: 1040 }}
                    onRow={rowProps('bom')}
                    locale={{ emptyText: <Empty image={Empty.PRESENTED_IMAGE_SIMPLE} description="当前筛选下没有 BOM" /> }}
                  />
                ),
              },
              {
                key: 'warehouse',
                label: (
                  <span>
                    来料与库存 <span className="mat-tab-count">{(s?.iqcTotal ?? 0) + (s?.stockInTotal ?? 0)}</span>
                  </span>
                ),
                children: (
                  <div className="mat-warehouse">
                    <Segmented
                      size="small"
                      value={warehouseView}
                      onChange={switchWarehouseView}
                      options={[
                        { value: 'inspections', label: `来料检验 ${s?.iqcTotal ?? 0}` },
                        { value: 'inventory', label: `库存结存 ${s?.inventorySku ?? 0}` },
                        { value: 'stockins', label: `入库记录 ${s?.stockInTotal ?? 0}` },
                      ]}
                    />
                    {warehouseView === 'inspections' ? (
                      <Table
                        key={`iqc-${tableKey}`}
                        size="middle"
                        className="mat-table"
                        rowKey="id"
                        columns={inspectionColumns}
                        dataSource={filteredInspections}
                        pagination={tablePagination(filteredInspections.length, 8)}
                        scroll={{ x: 1000 }}
                        onRow={rowProps('inspection')}
                        locale={{
                          emptyText: <Empty image={Empty.PRESENTED_IMAGE_SIMPLE} description="当前筛选下没有来料检验" />,
                        }}
                      />
                    ) : warehouseView === 'inventory' ? (
                      <Table
                        key={`inv-${tableKey}`}
                        size="middle"
                        className="mat-table"
                        rowKey={(record) => `${record.projectId}-${record.materialCode || record.materialName}`}
                        columns={inventoryColumns}
                        dataSource={filteredInventory}
                        pagination={tablePagination(filteredInventory.length, 10)}
                        scroll={{ x: 940 }}
                        locale={{
                          emptyText: (
                            <Empty image={Empty.PRESENTED_IMAGE_SIMPLE} description="当前筛选下没有库存记录" />
                          ),
                        }}
                      />
                    ) : (
                      <Table
                        key={`stock-${tableKey}`}
                        size="middle"
                        className="mat-table"
                        rowKey="id"
                        columns={stockInColumns}
                        dataSource={filteredStockIns}
                        pagination={tablePagination(filteredStockIns.length, 8)}
                        scroll={{ x: 1060 }}
                        onRow={rowProps('stock')}
                        locale={{
                          emptyText: <Empty image={Empty.PRESENTED_IMAGE_SIMPLE} description="当前筛选下没有入库记录" />,
                        }}
                      />
                    )}
                  </div>
                ),
              },
              {
                key: 'suppliers',
                label: (
                  <span>
                    供应商 <span className="mat-tab-count">{s?.supplierTotal ?? 0}</span>
                  </span>
                ),
                children: (
                  <Table
                    key={`supplier-${tableKey}`}
                    size="middle"
                    className="mat-table"
                    rowKey="id"
                    columns={supplierColumns}
                    dataSource={filteredSuppliers}
                    pagination={tablePagination(filteredSuppliers.length, 8)}
                    scroll={{ x: 1000 }}
                    locale={{ emptyText: <Empty image={Empty.PRESENTED_IMAGE_SIMPLE} description="当前筛选下没有供应商" /> }}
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
        title={renderDrawerTitle()}
        destroyOnClose
        className="mat-drawer"
        extra={
          detailRecord ? (
            <Button
              type="primary"
              onClick={() =>
                goProject(
                  detailRecord,
                  detail.kind === 'inspection' || detail.kind === 'stock' ? 'warehouse' : 'material',
                )
              }
            >
              进入项目详情
            </Button>
          ) : null
        }
      >
        {detailRecord ? (
          <>
            {detailDescriptions()}
            <div className="mat-drawer-section-title">单据明细</div>
            {detailItems()}
            <div className="mat-drawer-note">
              <span>只读视图</span>
              <em>新建、审批、收货、检验、出入库等操作请进入项目详情对应页签完成。</em>
            </div>
          </>
        ) : null}
      </Drawer>
    </div>
  )
}
