import { useEffect, useMemo, useState } from 'react'
import { useNavigate, useSearchParams } from 'react-router-dom'
import {
  App as AntdApp,
  Avatar,
  Button,
  Card,
  Col,
  DatePicker,
  Descriptions,
  Drawer,
  Dropdown,
  Empty,
  Form,
  Input,
  InputNumber,
  List,
  Modal,
  Progress,
  Row,
  Select,
  Space,
  Table,
  Tabs,
  Tag,
  Typography,
} from 'antd'
import {
  CheckCircleOutlined,
  CloudDownloadOutlined,
  CloudUploadOutlined,
  DownOutlined,
  PauseCircleOutlined,
  PlayCircleOutlined,
  PlusOutlined,
  ProjectOutlined,
  ReloadOutlined,
  WarningFilled,
} from '@ant-design/icons'
import ReactECharts from 'echarts-for-react'
import dayjs from 'dayjs'
import {
  createProject,
  downloadTemplate,
  fetchProjectDetail,
  fetchProjectStats,
  fetchProjects,
  importProjects,
  updateProject,
  updateProjectStatus,
} from '@/api/project'
import { getUser, hasRole } from '@/utils/auth'

const { Text } = Typography

/** 项目状态展示口径 */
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

const RISK_LEVEL_COLOR = {
  HIGH: 'error',
  MEDIUM: 'warning',
  LOW: 'success',
}

const PROGRESS_STATUS_COLOR = {
  NORMAL: 'success',
  DELAYED: 'error',
  URGENT: 'warning',
}

const TASK_STATUS_TEXT = {
  NOT_STARTED: '未开始',
  IN_PROGRESS: '进行中',
  COMPLETED: '已完成',
  OVERDUE: '已逾期',
  BLOCKED: '受阻',
}

const TAB_ITEMS = [
  { key: 'ALL', label: '全部项目' },
  { key: '方案中', label: '方案中' },
  { key: '待出图', label: '待出图' },
  { key: '待料中', label: '待料中' },
  { key: '装配中', label: '装配中' },
  { key: '调试中', label: '调试中' },
  { key: '待出货', label: '待出货' },
  { key: '待入区', label: '待入区' },
  { key: '已出货', label: '已出货' },
]

function riskDueText(daysLeft) {
  if (daysLeft === null || daysLeft === undefined) return ''
  if (daysLeft < 0) return `已逾期 ${Math.abs(daysLeft)} 天`
  if (daysLeft === 0) return '今天到期'
  return `${daysLeft} 天后到期`
}

export default function ProjectList() {
  const { message, modal } = AntdApp.useApp()
  const navigate = useNavigate()
  const [searchParams] = useSearchParams()

  const [stats, setStats] = useState(null)
  const [tab, setTab] = useState('ALL')
  const [keyword, setKeyword] = useState(() => searchParams.get('keyword') || '')

  // 顶栏搜索或通知跳转会带上 keyword 查询参数，这里同步到筛选条件
  useEffect(() => {
    const next = searchParams.get('keyword') || ''
    setKeyword(next)
    setPage(1)
  }, [searchParams])
  const [page, setPage] = useState(1)
  const [pageSize, setPageSize] = useState(10)
  const [rows, setRows] = useState([])
  const [total, setTotal] = useState(0)
  const [loading, setLoading] = useState(false)
  const [selectedKeys, setSelectedKeys] = useState([])

  const [createOpen, setCreateOpen] = useState(false)
  const [creating, setCreating] = useState(false)
  const [importing, setImporting] = useState(false)
  const [form] = Form.useForm()

  const [editOpen, setEditOpen] = useState(false)
  const [editRecord, setEditRecord] = useState(null)
  const [editLoading, setEditLoading] = useState(false)
  const [editing, setEditing] = useState(false)
  const [editForm] = Form.useForm()
  const canManageProject = hasRole('ADMIN', 'PROJECT_MANAGER')

  const [detailOpen, setDetailOpen] = useState(false)
  const [detail, setDetail] = useState(null)
  const [detailLoading, setDetailLoading] = useState(false)

  const loadStats = async () => {
    try {
      setStats(await fetchProjectStats())
    } catch (e) {
      // 错误提示已由 request 拦截器统一处理
    }
  }

  const loadList = async (override = {}) => {
    setLoading(true)
    try {
      const data = await fetchProjects({
        page: override.page ?? page,
        pageSize: override.pageSize ?? pageSize,
        status: override.status ?? tab,
        keyword: override.keyword ?? (keyword || undefined),
      })
      setRows(data.list || [])
      setTotal(data.total || 0)
    } catch (e) {
      setRows([])
      setTotal(0)
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    loadStats()
  }, [])

  useEffect(() => {
    loadList()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tab, page, pageSize, keyword])

  const openDetail = async (record) => {
    setDetailOpen(true)
    setDetail(null)
    setDetailLoading(true)
    try {
      setDetail(await fetchProjectDetail(record.id))
    } catch (e) {
      setDetailOpen(false)
    } finally {
      setDetailLoading(false)
    }
  }

  const submitCreate = async () => {
    try {
      const values = await form.validateFields()
      setCreating(true)
      const payload = {
        ...values,
        startDate: values.startDate.format('YYYY-MM-DD'),
        plannedDeliveryDate: values.plannedDeliveryDate.format('YYYY-MM-DD'),
        projectManagerId: getUser()?.id,
      }
      const created = await createProject(payload)
      message.success(`项目创建成功，编号 ${created.projectCode}`)
      setCreateOpen(false)
      form.resetFields()
      setTab('ALL')
      setPage(1)
      await loadStats()
      await loadList({ status: 'ALL', page: 1 })
    } catch (e) {
      // 表单校验失败不提示，接口错误由拦截器提示
    } finally {
      setCreating(false)
    }
  }

  const openEdit = async (record) => {
    setEditOpen(true)
    setEditLoading(true)
    setEditRecord(record)
    try {
      const detail = await fetchProjectDetail(record.id)
      setEditRecord(detail)
      editForm.setFieldsValue({
        projectName: detail.projectName,
        startDate: detail.startDate ? dayjs(detail.startDate) : null,
        plannedDeliveryDate: detail.plannedDeliveryDate ? dayjs(detail.plannedDeliveryDate) : null,
        contractNo: detail.contractNo || '',
        contractAmount: detail.contractAmount ? Number(detail.contractAmount) : null,
        projectDescription: detail.projectDescription || '',
      })
    } catch {
      setEditOpen(false)
    } finally {
      setEditLoading(false)
    }
  }

  const submitEdit = async () => {
    try {
      const values = await editForm.validateFields()
      setEditing(true)
      await updateProject(editRecord.id, {
        ...values,
        startDate: values.startDate.format('YYYY-MM-DD'),
        plannedDeliveryDate: values.plannedDeliveryDate.format('YYYY-MM-DD'),
      })
      message.success('项目信息已更新')
      setEditOpen(false)
      setEditRecord(null)
      await Promise.all([loadStats(), loadList()])
    } catch (e) {
      // 表单校验失败不提示，接口错误由拦截器统一提示
    } finally {
      setEditing(false)
    }
  }

  const toggleProjectStatus = (record) => {
    const closing = record.projectStatus !== 'CLOSED'
    modal.confirm({
      title: closing ? '关闭项目' : '重新开启项目',
      content: closing
        ? `确认关闭「${record.projectName}」？关闭后项目进入已关闭台账，仍可查看历史数据。`
        : `确认重新开启「${record.projectName}」？项目将回到进行中状态。`,
      okText: closing ? '关闭项目' : '重新开启',
      okButtonProps: closing ? { danger: true } : undefined,
      onOk: async () => {
        await updateProjectStatus(record.id, closing ? 'CLOSED' : 'IN_PROGRESS')
        message.success(closing ? '项目已关闭' : '项目已重新开启')
        await Promise.all([loadStats(), loadList()])
      },
    })
  }

  const handleDownloadTemplate = async () => {
    try {
      const blob = await downloadTemplate()
      const url = window.URL.createObjectURL(new Blob([blob]))
      const link = document.createElement('a')
      link.href = url
      link.setAttribute('download', '项目导入模板.xlsx')
      document.body.appendChild(link)
      link.click()
      link.remove()
    } catch (e) {
      // 错误已处理
    }
  }

  const handleImport = () => {
    const input = document.createElement('input')
    input.type = 'file'
    input.accept = '.xlsx, .xls'
    input.onchange = async (e) => {
      const file = e.target.files[0]
      if (!file) return
      
      modal.confirm({
        title: '确认导入',
        content: '导入 Excel 将会覆盖现有项目数据（基于代号匹配或全量更新），是否继续？',
        onOk: async () => {
          setImporting(true)
          try {
            const res = await importProjects(file)
            message.success(res.message || '导入成功')
            await Promise.all([loadStats(), loadList()])
          } catch (err) {
            // 错误已处理
          } finally {
            setImporting(false)
          }
        }
      })
    }
    input.click()
  }
  const tabCounts = stats?.tabCounts || {}
  const deliveryRate = stats?.deliveryRate ?? 0
  const projectTotal = stats?.total ?? 0

  const statCards = [
    {
      key: 'all',
      label: '项目总数',
      value: tabCounts.ALL ?? 0,
      icon: <ProjectOutlined />,
      iconBg: 'linear-gradient(135deg,#e8f0ff,#d6e4ff)',
      iconColor: '#2f6bff',
      foot: `${stats?.statusDistribution?.length || 0} 种阶段状态`,
      footColor: '#6b7a90',
    },
    {
      key: 'running',
      label: '进行中项目',
      value: tabCounts.IN_PROGRESS ?? 0,
      icon: <PlayCircleOutlined />,
      iconBg: 'linear-gradient(135deg,#e7f8ef,#d3f3e2)',
      iconColor: '#16b364',
      foot: `占比 ${projectTotal ? Math.round(((tabCounts.IN_PROGRESS || 0) / projectTotal) * 100) : 0}%`,
      footColor: '#16b364',
    },
    {
      key: 'delayed',
      label: '延期项目',
      value: tabCounts.DELAYED ?? 0,
      icon: <PauseCircleOutlined />,
      iconBg: 'linear-gradient(135deg,#fff3e6,#ffe7cc)',
      iconColor: '#f79009',
      foot: tabCounts.DELAYED ? '需要重点跟进' : '暂无延期项目',
      footColor: tabCounts.DELAYED ? '#f79009' : '#8a99ad',
    },
    {
      key: 'done',
      label: '已完成项目',
      value: tabCounts.COMPLETED ?? 0,
      icon: <CheckCircleOutlined />,
      iconBg: 'linear-gradient(135deg,#eaf1ff,#dbe8ff)',
      iconColor: '#2f6bff',
      foot: `出货率 ${deliveryRate}%`,
      footColor: '#2f6bff',
    },
  ]

  const barOption = useMemo(() => {
    const months = stats?.monthlyProgress || []
    return {
      tooltip: { trigger: 'axis', axisPointer: { type: 'shadow' } },
      legend: {
        data: ['已完成', '进行中', '延期'],
        right: 0,
        top: 0,
        itemWidth: 10,
        itemHeight: 10,
        textStyle: { color: '#6b7a90', fontSize: 12 },
      },
      grid: { left: 6, right: 6, top: 38, bottom: 2, containLabel: true },
      xAxis: {
        type: 'category',
        data: months.map((m) => m.label),
        axisTick: { show: false },
        axisLine: { lineStyle: { color: '#e8eef8' } },
        axisLabel: { color: '#6b7a90', fontSize: 12 },
      },
      yAxis: {
        type: 'value',
        minInterval: 1,
        axisLabel: { color: '#8a99ad', fontSize: 12 },
        splitLine: { lineStyle: { color: '#f2f6fc' } },
      },
      series: [
        {
          name: '已完成',
          type: 'bar',
          stack: 'total',
          barWidth: 20,
          itemStyle: { color: '#9ec5ff' },
          data: months.map((m) => m.completed),
        },
        {
          name: '进行中',
          type: 'bar',
          stack: 'total',
          itemStyle: { color: '#2f6bff' },
          data: months.map((m) => m.inProgress),
        },
        {
          name: '延期',
          type: 'bar',
          stack: 'total',
          itemStyle: { color: '#f79009', borderRadius: [6, 6, 0, 0] },
          data: months.map((m) => m.delayed),
        },
      ],
    }
  }, [stats])

  const pieOption = useMemo(() => {
    const items = stats?.statusDistribution || []
    const colors = ['#2f6bff', '#8b5cf6', '#12b76a', '#f79009', '#0ea5e9', '#94a3b8', '#722ed1', '#13c2c2', '#52c41a']
    return {
      tooltip: { trigger: 'item', formatter: '{b}<br/>{c} 个 ({d}%)' },
      legend: {
        orient: 'vertical',
        right: 0,
        top: 'middle',
        itemWidth: 8,
        itemHeight: 8,
        itemGap: 10,
        icon: 'circle',
        textStyle: { color: '#4a5a70', fontSize: 11 },
        formatter: (name) => {
          const hit = items.find((t) => t.label === name)
          return `${name.slice(0, 8)}    ${hit ? hit.percent : 0}%`
        },
      },
      title: {
        text: String(stats?.total ?? 0),
        subtext: '项目总数',
        left: '30%',
        top: '38%',
        textAlign: 'center',
        textStyle: { fontSize: 22, fontWeight: 700, color: '#12294a' },
        subtextStyle: { fontSize: 12, color: '#8a99ad' },
      },
      series: [
        {
          type: 'pie',
          radius: ['45%', '70%'],
          center: ['31%', '50%'],
          avoidLabelOverlap: true,
          itemStyle: { borderColor: '#fff', borderWidth: 2, borderRadius: 4 },
          label: { show: false },
          labelLine: { show: false },
          data: items.map((t, i) => ({
            name: t.label,
            value: t.count,
            itemStyle: { color: colors[i % colors.length] },
          })),
        },
      ],
    }
  }, [stats])

  const columns = [
    {
      title: '项目专案',
      dataIndex: 'projectCode',
      width: 130,
      fixed: 'left',
      align: 'center',
      render: (v, record) => (
        <a className="project-name-link" onClick={() => navigate(`/project/${record.id}`)}>
          <Text strong>{v}</Text>
        </a>
      ),
    },
    {
      title: '项目名称',
      dataIndex: 'projectName',
      width: 250,
      ellipsis: true,
    },
    {
      title: '项目号',
      dataIndex: 'projectNo',
      width: 120,
      align: 'center',
    },
    {
      title: '数量',
      dataIndex: 'quantity',
      width: 80,
      align: 'center',
    },
    {
      title: '出货地点',
      dataIndex: 'shippingLocation',
      width: 150,
      ellipsis: true,
    },
    {
      title: '出货国家',
      dataIndex: 'shippingCountry',
      width: 100,
      align: 'center',
    },
    {
      title: 'PA',
      dataIndex: 'paName',
      width: 100,
      align: 'center',
    },
    {
      title: 'PM',
      dataIndex: 'managerName',
      width: 100,
      align: 'center',
    },
    {
      title: '项目状态',
      dataIndex: 'projectStatus',
      width: 160,
      align: 'center',
      render: (v) => {
        const meta = STATUS_META[v] || { text: v, color: 'default', dot: '#8c9bb0' }
        return (
          <Tag color={meta.color || 'blue'}>{meta.text}</Tag>
        )
      },
    },
    {
      title: '风险等级',
      dataIndex: 'riskLevel',
      width: 100,
      align: 'center',
      render: (value) => {
        const color = RISK_LEVEL_COLOR[value]
        if (color) {
          return <Tag color={color}>{value === 'HIGH' ? '高' : value === 'MEDIUM' ? '中' : '低'}</Tag>
        }
        let tagColor = 'success'
        if (value?.includes('高')) tagColor = 'error'
        if (value?.includes('中')) tagColor = 'warning'
        return <Tag color={tagColor}>{value}</Tag>
      },
    },
    {
      title: 'ETA',
      dataIndex: 'eta',
      width: 110,
      align: 'center',
    },
    {
      title: '项目进度',
      dataIndex: 'progress',
      width: 165,
      align: 'center',
      render: (progress, record) => (

        <div className="stage-cell">
          <div className="stage-cell-top">
            <Text type="secondary" ellipsis title={record.currentStage} style={{ maxWidth: 90, fontSize: 12 }}>
              {record.currentStage}
            </Text>
            <span className="stage-pct">{progress}%</span>
          </div>
          <Progress
            percent={progress}
            showInfo={false}
            size="small"
            strokeColor={progress >= 100 ? '#16b364' : '#2f6bff'}
            trailColor="#eef3fb"
          />
        </div>
      ),
    },
    {
      title: '操作',
      key: 'action',
      width: 125,
      fixed: 'right',
      render: (_, record) => (
        <Space size={4} className="project-actions">
          <a onClick={() => navigate(`/project/${record.id}`)}>详情</a>
          {canManageProject ? <a onClick={() => openEdit(record)}>编辑</a> : null}
          <Dropdown
            menu={{
              items: [
                { key: 'preview', label: '快速预览' },
                ...(canManageProject
                  ? [
                      { key: 'edit', label: '编辑项目信息' },
                      { key: 'members', label: '维护项目成员' },
                      {
                        key: 'status',
                        label: record.projectStatus === 'CLOSED' ? '重新开启项目' : '关闭项目',
                        danger: record.projectStatus !== 'CLOSED',
                      },
                    ]
                  : []),
              ],
              onClick: ({ key }) => {
                if (key === 'preview') return openDetail(record)
                if (key === 'edit') return openEdit(record)
                if (key === 'members') return navigate(`/project/${record.id}?tab=members`)
                if (key === 'status') return toggleProjectStatus(record)
                return null
              },
            }}
          >
            <a>
              更多 <DownOutlined style={{ fontSize: 10 }} />
            </a>
          </Dropdown>
        </Space>
      ),
    },
  ]

  return (
    <div className="page-wrap">
      {/* 顶部标题区 */}
      <div className="page-hero">
        <h2 className="page-hero-title">项目管理</h2>
        <div className="page-hero-sub">统一管理项目全生命周期，实时掌握项目进度与交付风险</div>
      </div>

      {/* 指标卡 + 项目总览 */}
      <div className="project-stat-grid">
        {statCards.map((c) => (
          <div key={c.key} className="project-stat-item">
            <Card className="stat-card" styles={{ body: { padding: '18px 20px' } }}>
              <div className="stat-card-inner">
                <div className="stat-icon" style={{ background: c.iconBg, color: c.iconColor }}>
                  {c.icon}
                </div>
                <div>
                  <div className="stat-label">{c.label}</div>
                  <div className="stat-value">{c.value}</div>
                  <div className="stat-trend" style={{ color: c.footColor }}>
                    {c.foot}
                  </div>
                </div>
              </div>
            </Card>
          </div>
        ))}
        <div className="project-stat-item">
          <Card className="overview-card" styles={{ body: { padding: '18px 20px' } }}>
            <div className="overview-text">
              <div className="stat-label" style={{ color: '#3a5b8c' }}>
                项目总览
              </div>
              <div className="overview-rate">{deliveryRate}%</div>
              <div className="overview-desc" title="已完成 + 已关闭 / 项目总数">
                整体交付率
              </div>
            </div>
            <Progress
              type="circle"
              percent={deliveryRate}
              size={54}
              strokeColor={{ '0%': '#2f6bff', '100%': '#6aa8ff' }}
              trailColor="rgba(255,255,255,0.7)"
              format={() => ''}
            />
          </Card>
        </div>
      </div>

      {/* 列表 */}
      <Card className="project-panel" styles={{ body: { padding: '8px 20px 16px' } }}>
        <Tabs
          activeKey={tab}
          onChange={(key) => {
            setTab(key)
            setPage(1)
          }}
          items={TAB_ITEMS.map((t) => ({
            key: t.key,
            label: `${t.label}（${tabCounts[t.key] ?? 0}）`,
          }))}
          tabBarExtraContent={
            <Space wrap size={8} className="tab-toolbar">
              {selectedKeys.length > 0 && <Text type="secondary">已选 {selectedKeys.length} 项</Text>}
              <Input.Search
                allowClear
                placeholder="项目名称 / 代号 / 项目号"
                style={{ width: 240 }}
                onSearch={(v) => {
                  setKeyword(v.trim())
                  setPage(1)
                }}
              />
              <Button
                icon={<ReloadOutlined />}
                onClick={() => {
                  loadStats()
                  loadList()
                }}
              >
                刷新
              </Button>
              {canManageProject && (
                <Dropdown
                  menu={{
                    items: [
                      {
                        key: 'import',
                        label: '导入Excel文件',
                        icon: <CloudUploadOutlined />,
                        onClick: handleImport,
                      },
                      {
                        key: 'template',
                        label: '下载模板',
                        icon: <CloudDownloadOutlined />,
                        onClick: handleDownloadTemplate,
                      },
                    ],
                  }}
                  trigger={['hover']}
                >
                  <Button icon={<CloudUploadOutlined />} loading={importing}>
                    导入项目 <DownOutlined style={{ fontSize: 10 }} />
                  </Button>
                </Dropdown>
              )}
              <Button type="primary" icon={<PlusOutlined />} onClick={() => setCreateOpen(true)}>
                新建项目
              </Button>
            </Space>
          }
        />

        <Table
          rowKey="id"
          size="middle"
          loading={loading}
          columns={columns}
          dataSource={rows}
          scroll={{ x: 1900 }}
          rowSelection={{
            selectedRowKeys: selectedKeys,
            onChange: (keys) => setSelectedKeys(keys),
          }}
          pagination={{
            current: page,
            pageSize,
            total,
            showSizeChanger: true,
            pageSizeOptions: ['10', '20', '50'],
            showTotal: (t) => `共 ${t} 个项目`,
            onChange: (p, size) => {
              if (size !== pageSize) {
                setPageSize(size)
                setPage(1)
              } else {
                setPage(p)
              }
            },
          }}
        />
      </Card>

      {/* 底部三块 */}
      <Row gutter={[16, 16]} className="project-bottom">
        <Col xs={24} lg={9}>
          <Card
            className="stat-card"
            title={<span className="card-title">项目进度统计</span>}
            extra={<Text type="secondary" style={{ fontSize: 12 }}>近 6 个月</Text>}
            styles={{ body: { padding: '6px 12px 10px' } }}
          >
            <ReactECharts option={barOption} style={{ height: 240 }} notMerge lazyUpdate />
          </Card>
        </Col>
        <Col xs={24} lg={8}>
          <Card
            className="stat-card"
            title={<span className="card-title">项目状态分布</span>}
            styles={{ body: { padding: '6px 16px 10px' } }}
          >
            {stats?.statusDistribution?.length ? (
              <ReactECharts option={pieOption} style={{ height: 240 }} notMerge lazyUpdate />
            ) : (
              <Empty image={Empty.PRESENTED_IMAGE_SIMPLE} description="暂无项目数据" />
            )}
          </Card>
        </Col>
        <Col xs={24} lg={7}>
          <Card
            className="stat-card"
            title={
              <span className="card-title">
                <WarningFilled style={{ color: '#f79009', marginRight: 6 }} />
                风险预警
              </span>
            }
            styles={{ body: { padding: '4px 16px 8px' } }}
          >
            <div className="risk-total">
              共 {stats?.riskTotal ?? stats?.riskAlerts?.length ?? 0} 项风险待处理
            </div>
            {stats?.riskAlerts?.length ? (
              <List
                split={false}
                dataSource={stats.riskAlerts}
                renderItem={(item) => (
                  <List.Item className="risk-item">
                    <div className="risk-row">
                      <Tag
                        bordered={false}
                        color={RISK_LEVEL_COLOR[item.level] || 'default'}
                      >
                        {item.levelLabel}
                      </Tag>
                      <span className="risk-code">{item.projectCode}</span>
                      <span className="risk-title" title={item.title}>
                        {item.title}
                      </span>
                      <span className={`risk-due ${item.daysLeft !== null && item.daysLeft <= 3 ? 'urgent' : ''}`}>
                        {riskDueText(item.daysLeft)}
                      </span>
                    </div>
                  </List.Item>
                )}
              />
            ) : (
              <Empty image={Empty.PRESENTED_IMAGE_SIMPLE} description="暂无风险预警" />
            )}
          </Card>
        </Col>
      </Row>

      {/* 新建项目 */}
      <Modal
        open={createOpen}
        title="新建项目"
        okText="创建"
        cancelText="取消"
        confirmLoading={creating}
        width={640}
        onOk={submitCreate}
        onCancel={() => {
          setCreateOpen(false)
          form.resetFields()
        }}
        destroyOnHidden
      >
        <Form
          form={form}
          layout="vertical"
          preserve={false}
          initialValues={{
            startDate: dayjs(),
            plannedDeliveryDate: dayjs().add(60, 'day'),
          }}
        >
          <Form.Item
            name="projectName"
            label="项目名称"
            rules={[{ required: true, message: '请输入项目名称' }]}
          >
            <Input placeholder="如：自动化生产线项目" maxLength={100} allowClear />
          </Form.Item>

          <Row gutter={12}>
            <Col span={12}>
              <Form.Item
                name="startDate"
                label="计划开始日期"
                rules={[{ required: true, message: '请选择开始日期' }]}
              >
                <DatePicker style={{ width: '100%' }} allowClear={false} />
              </Form.Item>
            </Col>
            <Col span={12}>
              <Form.Item
                name="plannedDeliveryDate"
                label="计划交付日期"
                rules={[{ required: true, message: '请选择交付日期' }]}
              >
                <DatePicker style={{ width: '100%' }} allowClear={false} />
              </Form.Item>
            </Col>
          </Row>

          <Row gutter={12}>
            <Col span={12}>
              <Form.Item name="contractNo" label="合同编号">
                <Input placeholder="如 HT-2026-013" allowClear />
              </Form.Item>
            </Col>
            <Col span={12}>
              <Form.Item name="contractAmount" label="合同金额（元）">
                <InputNumber min={0} style={{ width: '100%' }} placeholder="如 1200000" />
              </Form.Item>
            </Col>
          </Row>

          <Form.Item name="projectDescription" label="项目描述">
            <Input.TextArea rows={3} maxLength={500} showCount placeholder="设备组成、工艺要求、交付范围等" />
          </Form.Item>
        </Form>
      </Modal>

      {/* 编辑项目 */}
      <Modal
        open={editOpen}
        title={`编辑项目${editRecord ? ` · ${editRecord.projectCode}` : ''}`}
        okText="保存"
        cancelText="取消"
        confirmLoading={editing}
        width={640}
        onOk={submitEdit}
        onCancel={() => {
          setEditOpen(false)
          setEditRecord(null)
          editForm.resetFields()
        }}
        destroyOnHidden
      >
        <Form form={editForm} layout="vertical" preserve={false} disabled={editLoading}>
          <Form.Item
            name="projectName"
            label="项目名称"
            rules={[{ required: true, message: '请输入项目名称' }]}
          >
            <Input placeholder="如：自动化生产线项目" maxLength={100} allowClear />
          </Form.Item>

          <Row gutter={12}>
            <Col span={12}>
              <Form.Item
                name="startDate"
                label="计划开始日期"
                rules={[{ required: true, message: '请选择开始日期' }]}
              >
                <DatePicker style={{ width: '100%' }} allowClear={false} />
              </Form.Item>
            </Col>
            <Col span={12}>
              <Form.Item
                name="plannedDeliveryDate"
                label="计划交付日期"
                rules={[{ required: true, message: '请选择交付日期' }]}
              >
                <DatePicker style={{ width: '100%' }} allowClear={false} />
              </Form.Item>
            </Col>
          </Row>

          <Row gutter={12}>
            <Col span={12}>
              <Form.Item name="contractNo" label="合同编号">
                <Input placeholder="如 HT-2026-013" allowClear />
              </Form.Item>
            </Col>
            <Col span={12}>
              <Form.Item name="contractAmount" label="合同金额（元）">
                <InputNumber min={0} style={{ width: '100%' }} placeholder="如 1200000" />
              </Form.Item>
            </Col>
          </Row>

          <Form.Item name="projectDescription" label="项目描述">
            <Input.TextArea rows={3} maxLength={500} showCount placeholder="设备组成、工艺要求、交付范围等" />
          </Form.Item>
        </Form>
      </Modal>

      {/* 项目详情抽屉（详情页正式版下一步开发） */}
      <Drawer
        open={detailOpen}
        width={760}
        title={detail ? `${detail.projectName}（${detail.projectCode}）` : '项目详情'}
        onClose={() => setDetailOpen(false)}
        loading={detailLoading}
      >
        {detail && (
          <>
            <Descriptions
              column={2}
              size="small"
              bordered
              items={[
                { key: 'code', label: '项目专案', children: detail.projectCode },
                { key: 'no', label: '项目号', children: detail.projectNo || '—' },
                { key: 'name', label: '项目名称', children: detail.projectName },
                { key: 'quantity', label: '数量', children: detail.quantity || 1 },
                { key: 'location', label: '出货地点', children: detail.shippingLocation || '—' },
                { key: 'country', label: '出货国家', children: detail.shippingCountry || '—' },
                { key: 'pa', label: 'PA', children: detail.paName || '—' },
                { key: 'manager', label: 'PM', children: detail.managerName || '—' },
                {
                  key: 'status',
                  label: '项目状态',
                  children: STATUS_META[detail.projectStatus]?.text || detail.projectStatus,
                },
                { key: 'risk', label: '风险等级', children: detail.riskLevel || '—' },
                { key: 'start', label: '开始日期', children: detail.startDate || '—' },
                { key: 'plan', label: '计划交付', children: detail.plannedDeliveryDate || '—' },
                { key: 'eta', label: 'ETA', children: detail.eta || '—' },
                { key: 'progress', label: '整体进度', children: `${detail.progress ?? 0}%` },
              ]}
            />

            <div className="drawer-section">
              <div className="drawer-section-title">整体进度</div>
              <Progress percent={detail.progress ?? 0} strokeColor="#2f6bff" />
            </div>

            <div className="drawer-section">
              <div className="drawer-section-title">阶段进度</div>
              <div className="drawer-stages">
                {(detail.stages || []).map((s) => (
                  <div key={s.id} className="drawer-stage-row">
                    <div className="drawer-stage-name">
                      {s.sequenceNo}. {s.stageName}
                    </div>
                    <Progress
                      percent={Number(s.progress) || 0}
                      size="small"
                      strokeColor={Number(s.progress) >= 100 ? '#16b364' : '#2f6bff'}
                      style={{ width: 260 }}
                    />
                    <span className="drawer-stage-date">
                      {s.plannedStartDate || '—'} ~ {s.plannedEndDate || '—'}
                    </span>
                  </div>
                ))}
              </div>
            </div>

            <div className="drawer-section">
              <div className="drawer-section-title">项目任务（{(detail.tasks || []).length}）</div>
              <Table
                rowKey="id"
                size="small"
                pagination={false}
                dataSource={detail.tasks || []}
                columns={[
                  { title: '任务名称', dataIndex: 'taskName', ellipsis: true },
                  {
                    title: '负责人',
                    dataIndex: ['responsible', 'realName'],
                    width: 90,
                    render: (v) => v || '—',
                  },
                  {
                    title: '进度',
                    dataIndex: 'progress',
                    width: 110,
                    render: (v) => (
                      <Progress percent={Number(v) || 0} size="small" strokeColor="#2f6bff" />
                    ),
                  },
                  {
                    title: '状态',
                    dataIndex: 'taskStatus',
                    width: 90,
                    render: (v) => TASK_STATUS_TEXT[v] || v,
                  },
                ]}
              />
            </div>
          </>
        )}
      </Drawer>
    </div>
  )
}
