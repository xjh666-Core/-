import { useEffect, useMemo, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import {
  App as AntdApp,
  Button,
  Card,
  Checkbox,
  Col,
  Descriptions,
  Divider,
  Drawer,
  Empty,
  Form,
  Input,
  InputNumber,
  Modal,
  Popconfirm,
  Progress,
  Row,
  Segmented,
  Select,
  Space,
  Table,
  Tag,
  Typography,
} from 'antd'
import {
  AppstoreOutlined,
  BarsOutlined,
  CheckCircleOutlined,
  ClockCircleOutlined,
  EditOutlined,
  HolderOutlined,
  PlusOutlined,
  ReloadOutlined,
  SearchOutlined,
  ThunderboltOutlined,
  WarningOutlined,
} from '@ant-design/icons'
import dayjs from 'dayjs'
import {
  createTask,
  fetchTaskDetail,
  fetchTaskMeta,
  fetchTaskStats,
  fetchTasks,
  taskAction,
  updateTask,
} from '@/api/task'

const { Text, Title, Paragraph } = Typography

const TASK_STATUS = {
  NOT_STARTED: { text: '未开始', color: 'default' },
  IN_PROGRESS: { text: '进行中', color: 'processing' },
  OVERDUE: { text: '已逾期', color: 'error' },
  BLOCKED: { text: '受阻', color: 'warning' },
  COMPLETED: { text: '已完成', color: 'success' },
}

const PRIORITY = {
  HIGH: { text: '高', color: 'error', tone: '#f04438' },
  MEDIUM: { text: '中', color: 'warning', tone: '#f79009' },
  LOW: { text: '低', color: 'default', tone: '#8c9bb0' },
}

const PROJECT_STATUS = {
  DRAFT: '未开始',
  NOT_STARTED: '未开始',
  IN_PROGRESS: '进行中',
  COMPLETED: '已完成',
  DELAYED: '延期',
  CLOSED: '已关闭',
}

const STATUS_OPTIONS = [
  { value: 'ALL', label: '全部状态' },
  { value: 'NOT_STARTED', label: '未开始' },
  { value: 'IN_PROGRESS', label: '进行中' },
  { value: 'OVERDUE', label: '逾期 / 已逾期' },
  { value: 'BLOCKED', label: '受阻' },
  { value: 'COMPLETED', label: '已完成' },
]

const BOARD_COLUMNS = [
  { key: 'NOT_STARTED', title: '未开始', color: '#98a2b3', tone: '#f2f4f7' },
  { key: 'IN_PROGRESS', title: '进行中', color: '#2f6bff', tone: '#eef4ff' },
  { key: 'BLOCKED', title: '受阻', color: '#f79009', tone: '#fff6e8' },
  { key: 'COMPLETED', title: '已完成', color: '#16b364', tone: '#ecfdf3' },
]

const groupOfTask = (task) => {
  if (!task) return 'NOT_STARTED'
  if (task.taskStatus === 'COMPLETED') return 'COMPLETED'
  if (task.taskStatus === 'BLOCKED') return 'BLOCKED'
  if (task.taskStatus === 'OVERDUE' || task.taskStatus === 'IN_PROGRESS') return 'IN_PROGRESS'
  return 'NOT_STARTED'
}

const fmt = (value, pattern = 'YYYY-MM-DD') => (value ? dayjs(value).format(pattern) : '—')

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

export default function TaskCenter() {
  const { message, modal } = AntdApp.useApp()
  const navigate = useNavigate()
  const [taskForm] = Form.useForm()
  const [progressForm] = Form.useForm()

  const [stats, setStats] = useState(null)
  const [meta, setMeta] = useState({ projects: [], users: [], canCreate: false, canEditAll: false })
  const [rows, setRows] = useState([])
  const [total, setTotal] = useState(0)
  const [page, setPage] = useState(1)
  const [pageSize, setPageSize] = useState(10)
  const [loading, setLoading] = useState(false)
  const [saving, setSaving] = useState(false)

  const [view, setView] = useState('list')
  const [boardRows, setBoardRows] = useState([])
  const [boardTotal, setBoardTotal] = useState(0)
  const [boardLoading, setBoardLoading] = useState(false)
  const [dragTaskId, setDragTaskId] = useState(null)
  const [dragOverColumn, setDragOverColumn] = useState(null)

  const [keywordInput, setKeywordInput] = useState('')
  const [filters, setFilters] = useState({
    keyword: '',
    projectId: undefined,
    status: 'ALL',
    priority: undefined,
    ownerId: undefined,
    mine: false,
  })

  const [taskModalOpen, setTaskModalOpen] = useState(false)
  const [editing, setEditing] = useState(null)
  const [selectedProjectId, setSelectedProjectId] = useState(null)

  const [detailOpen, setDetailOpen] = useState(false)
  const [detail, setDetail] = useState(null)
  const [detailLoading, setDetailLoading] = useState(false)

  const [progressOpen, setProgressOpen] = useState(false)
  const [progressTarget, setProgressTarget] = useState(null)

  const projectOptions = useMemo(
    () =>
      (meta.projects || []).map((p) => ({
        value: p.id,
        label: `${p.projectCode} · ${p.projectName}`,
      })),
    [meta.projects],
  )

  const currentProject = useMemo(
    () => (meta.projects || []).find((p) => Number(p.id) === Number(selectedProjectId)),
    [meta.projects, selectedProjectId],
  )

  const stageOptions = useMemo(
    () =>
      (currentProject?.stages || []).map((s) => ({
        value: s.id,
        label: `${String(s.sequenceNo).padStart(2, '0')} ${s.stageName}`,
      })),
    [currentProject],
  )

  const ownerOptions = useMemo(
    () => (meta.users || []).map((u) => ({ value: u.id, label: u.realName })),
    [meta.users],
  )

  const filterParams = () => ({
    keyword: filters.keyword || undefined,
    projectId: filters.projectId || undefined,
    status: filters.status,
    priority: filters.priority || undefined,
    ownerId: filters.ownerId || undefined,
    mine: filters.mine ? 1 : undefined,
  })

  const boardGroups = useMemo(() => {
    const groups = Object.fromEntries(BOARD_COLUMNS.map((c) => [c.key, []]))
    boardRows.forEach((row) => {
      groups[groupOfTask(row)].push(row)
    })
    return groups
  }, [boardRows])

  const loadStats = async () => {
    try {
      setStats(await fetchTaskStats())
    } catch (e) {
      /* 接口层已提示 */
    }
  }

  const loadList = async () => {
    setLoading(true)
    try {
      const payload = await fetchTasks({
        page,
        pageSize,
        ...filterParams(),
      })
      setRows(payload.list || [])
      setTotal(payload.total || 0)
    } catch (e) {
      /* 接口层已提示 */
    } finally {
      setLoading(false)
    }
  }

  const loadBoard = async () => {
    setBoardLoading(true)
    try {
      const payload = await fetchTasks({ page: 1, pageSize: 100, ...filterParams() })
      setBoardRows(payload.list || [])
      setBoardTotal(payload.total || 0)
    } catch (e) {
      /* 接口层已提示 */
    } finally {
      setBoardLoading(false)
    }
  }

  useEffect(() => {
    fetchTaskMeta()
      .then((data) => setMeta(data))
      .catch(() => {})
    loadStats()
  }, [])

  useEffect(() => {
    if (view === 'board') loadBoard()
    else loadList()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [page, pageSize, filters, view])

  const refresh = async () => {
    await Promise.all([view === 'board' ? loadBoard() : loadList(), loadStats()])
  }

  const changeFilter = (key, value) => {
    setPage(1)
    setFilters((prev) => ({ ...prev, [key]: value }))
  }

  const applyKeyword = () => {
    changeFilter('keyword', keywordInput.trim())
  }

  const resetFilters = () => {
    setKeywordInput('')
    setPage(1)
    setFilters({ keyword: '', projectId: undefined, status: 'ALL', priority: undefined, ownerId: undefined, mine: false })
  }

  const openCreate = () => {
    setEditing(null)
    setSelectedProjectId(null)
    taskForm.resetFields()
    taskForm.setFieldsValue({
      priority: 'MEDIUM',
      plannedStartAt: dayjs().format('YYYY-MM-DD'),
      plannedEndAt: dayjs().add(7, 'day').format('YYYY-MM-DD'),
    })
    setTaskModalOpen(true)
  }

  const openEdit = (row) => {
    setEditing(row)
    setSelectedProjectId(row.projectId)
    taskForm.resetFields()
    taskForm.setFieldsValue({
      projectId: row.projectId,
      stageId: row.stageId || undefined,
      taskName: row.taskName,
      taskDescription: row.taskDescription,
      responsibleUserId: row.responsibleUserId || undefined,
      priority: row.priority,
      plannedStartAt: row.plannedStartAt ? String(row.plannedStartAt).slice(0, 10) : undefined,
      plannedEndAt: row.plannedEndAt ? String(row.plannedEndAt).slice(0, 10) : undefined,
      estimatedHours: row.estimatedHours != null ? Number(row.estimatedHours) : undefined,
    })
    setTaskModalOpen(true)
  }

  const openDetail = async (row) => {
    setDetailOpen(true)
    setDetailLoading(true)
    setDetail(null)
    try {
      setDetail(await fetchTaskDetail(row.id))
    } catch (e) {
      setDetailOpen(false)
    } finally {
      setDetailLoading(false)
    }
  }

  const reloadDetail = async (id) => {
    if (!detailOpen) return
    try {
      setDetail(await fetchTaskDetail(id))
    } catch (e) {
      /* 接口层已提示 */
    }
  }

  const saveTask = async () => {
    const values = await taskForm.validateFields()
    if (
      values.plannedEndAt &&
      values.plannedStartAt &&
      dayjs(values.plannedEndAt).isBefore(dayjs(values.plannedStartAt), 'day')
    ) {
      message.error('计划完成日期不能早于计划开始日期')
      return
    }
    setSaving(true)
    try {
      const payload = {
        projectId: values.projectId,
        stageId: values.stageId || null,
        taskName: values.taskName,
        taskDescription: values.taskDescription || null,
        responsibleUserId: values.responsibleUserId || null,
        priority: values.priority,
        plannedStartAt: values.plannedStartAt || null,
        plannedEndAt: values.plannedEndAt || null,
        estimatedHours: values.estimatedHours ?? null,
      }
      if (editing) {
        await updateTask(editing.id, payload)
        message.success('任务已更新')
      } else {
        await createTask(payload)
        message.success('任务已创建')
      }
      setTaskModalOpen(false)
      await refresh()
      if (editing && detailOpen) await reloadDetail(editing.id)
    } catch (e) {
      /* 接口层已提示 */
    } finally {
      setSaving(false)
    }
  }

  const handleAction = async (task, action, payload = {}) => {
    try {
      const updated = await taskAction(task.id, { action, ...payload })
      const map = {
        start: '任务已开始',
        progress: '任务进度已更新',
        complete: '任务已完成',
        reopen: '任务已重新打开',
        block: '任务已标记为受阻',
      }
      message.success(map[action] || '任务已更新')
      await refresh()
      if (detailOpen) setDetail(updated)
    } catch (e) {
      /* 接口层已提示 */
    }
  }

  const openProgress = (task) => {
    setProgressTarget(task)
    progressForm.setFieldsValue({ progress: Number(task.progress) || 0 })
    setProgressOpen(true)
  }

  const submitProgress = async () => {
    const values = await progressForm.validateFields()
    await handleAction(progressTarget, 'progress', { progress: values.progress })
    setProgressOpen(false)
  }

  const moveTaskTo = (task, column) => {
    if (!task) return
    if (!task.canEdit) {
      message.warning('当前账号没有该任务的维护权限')
      return
    }
    if (groupOfTask(task) === column) return

    if (column === 'NOT_STARTED') {
      modal.confirm({
        title: '将任务移回未开始？',
        content: '任务进度会归零，实际开始与完成时间会被清空。',
        okText: '移回未开始',
        okButtonProps: { danger: true },
        onOk: () => handleAction(task, 'progress', { progress: 0 }),
      })
      return
    }
    if (column === 'COMPLETED') {
      handleAction(task, 'complete')
      return
    }
    if (column === 'BLOCKED') {
      handleAction(task, 'block')
      return
    }
    if (column === 'IN_PROGRESS') {
      handleAction(task, task.taskStatus === 'COMPLETED' ? 'reopen' : 'start')
    }
  }

  const dropToColumn = (event, column) => {
    event.preventDefault()
    const rawId = event.dataTransfer.getData('text/task-id') || dragTaskId
    setDragOverColumn(null)
    setDragTaskId(null)
    if (!rawId) return
    const task = boardRows.find((row) => Number(row.id) === Number(rawId))
    moveTaskTo(task, column)
  }

  const columns = [
    {
      title: '任务',
      dataIndex: 'taskName',
      width: 250,
      render: (value, row) => (
        <Space direction="vertical" size={0}>
          <Text strong className="task-name" ellipsis>
            {value}
          </Text>
          <Text type="secondary" className="pd-cell-sub">
            {row.taskCode || '未编号'}
          </Text>
        </Space>
      ),
    },
    {
      title: '所属项目',
      dataIndex: 'projectName',
      width: 190,
      render: (value, row) => (
        <Space direction="vertical" size={0}>
          <Text>{value}</Text>
          <Text type="secondary" className="pd-cell-sub">
            {row.projectCode}
          </Text>
        </Space>
      ),
    },
    {
      title: '阶段',
      dataIndex: 'stageName',
      width: 150,
      ellipsis: true,
    },
    {
      title: '负责人',
      dataIndex: 'ownerName',
      width: 92,
      render: (value) => value || '—',
    },
    {
      title: '优先级',
      dataIndex: 'priority',
      width: 82,
      render: (value) => <Tag color={PRIORITY[value]?.color}>{PRIORITY[value]?.text || value}</Tag>,
    },
    {
      title: '计划完成',
      dataIndex: 'plannedEndAt',
      width: 128,
      render: (value, row) => (
        <Space direction="vertical" size={0}>
          <Text>{fmt(value)}</Text>
          {row.isOverdue ? (
            <Text type="danger" className="pd-cell-sub">
              {row.dueText}
            </Text>
          ) : row.taskStatus === 'COMPLETED' ? null : (
            <Text type="secondary" className="pd-cell-sub">
              {row.dueText}
            </Text>
          )}
        </Space>
      ),
    },
    {
      title: '进度',
      dataIndex: 'progress',
      width: 145,
      render: (value, row) => (
        <Progress
          percent={Math.round(Number(value) || 0)}
          size="small"
          strokeColor={row.taskStatus === 'COMPLETED' ? '#16b364' : row.isOverdue ? '#f04438' : '#2f6bff'}
        />
      ),
    },
    {
      title: '状态',
      dataIndex: 'taskStatus',
      width: 92,
      render: (value) => <Tag color={TASK_STATUS[value]?.color}>{TASK_STATUS[value]?.text || value}</Tag>,
    },
    {
      title: '操作',
      width: 150,
      fixed: 'right',
      render: (_, row) => (
        <Space size={2}>
          <Button type="link" size="small" onClick={() => openDetail(row)}>
            详情
          </Button>
          {row.canEdit ? (
            <Button type="link" size="small" icon={<EditOutlined />} onClick={() => openEdit(row)}>
              编辑
            </Button>
          ) : null}
          {row.canEdit && row.taskStatus !== 'COMPLETED' ? (
            <Button type="link" size="small" onClick={() => openProgress(row)}>
              进度
            </Button>
          ) : null}
        </Space>
      ),
    },
  ]

  const detailStatus = detail ? TASK_STATUS[detail.taskStatus] : null
  const activeTask = detail && detail.taskStatus !== 'COMPLETED'

  return (
    <div className="page-wrap task-center">
      <div className="task-page-head">
        <div>
          <Title level={4} style={{ margin: 0 }}>
            任务管理
          </Title>
          <Paragraph type="secondary" style={{ margin: '6px 0 0' }}>
            跨项目查看任务、负责人和计划节点，直接推进进度与闭环。
          </Paragraph>
        </div>
        <Space wrap>
          <Segmented
            value={view}
            onChange={setView}
            options={[
              { value: 'list', label: <Space size={4}><BarsOutlined />列表</Space> },
              { value: 'board', label: <Space size={4}><AppstoreOutlined />看板</Space> },
            ]}
          />
          <Button icon={<ReloadOutlined />} onClick={refresh}>
            刷新
          </Button>
          {meta.canCreate ? (
            <Button type="primary" icon={<PlusOutlined />} onClick={openCreate}>
              新建任务
            </Button>
          ) : null}
        </Space>
      </div>

      <Row gutter={[14, 14]} className="task-stats">
        <Col xs={24} sm={12} xl={6}>
          <StatCard
            icon={<CheckCircleOutlined />}
            label="任务总数"
            value={stats?.total ?? '—'}
            extra={stats ? `覆盖 ${stats.projectCount} 个项目` : '加载中'}
            tone="#2f6bff"
          />
        </Col>
        <Col xs={24} sm={12} xl={6}>
          <StatCard
            icon={<ThunderboltOutlined />}
            label="进行中"
            value={stats?.inProgress ?? '—'}
            extra={stats ? `高优先级待办 ${stats.highPriority} 项` : '加载中'}
            tone="#16b364"
          />
        </Col>
        <Col xs={24} sm={12} xl={6}>
          <StatCard
            icon={<WarningOutlined />}
            label="逾期任务"
            value={stats?.overdue ?? '—'}
            extra={stats ? `7 天内到期 ${stats.dueSoon} 项` : '加载中'}
            tone="#f04438"
          />
        </Col>
        <Col xs={24} sm={12} xl={6}>
          <StatCard
            icon={<ClockCircleOutlined />}
            label="已完成"
            value={stats?.completed ?? '—'}
            extra={stats ? `完成率 ${stats.completionRate}%` : '加载中'}
            tone="#7f56d9"
          />
        </Col>
      </Row>

      <Card className="pd-card task-list-card">
        <div className="task-toolbar">
          <Input
            allowClear
            prefix={<SearchOutlined />}
            placeholder="搜索任务名称、编号、描述"
            value={keywordInput}
            onChange={(e) => setKeywordInput(e.target.value)}
            onPressEnter={applyKeyword}
            style={{ width: 260 }}
          />
          <Button type="primary" onClick={applyKeyword}>
            查询
          </Button>
          <Select
            allowClear
            showSearch
            optionFilterProp="label"
            placeholder="全部项目"
            options={projectOptions}
            value={filters.projectId}
            onChange={(value) => changeFilter('projectId', value)}
            style={{ width: 220 }}
          />
          <Select
            options={STATUS_OPTIONS}
            value={filters.status}
            onChange={(value) => changeFilter('status', value)}
            style={{ width: 148 }}
          />
          <Select
            allowClear
            placeholder="全部优先级"
            options={[
              { value: 'HIGH', label: '高优先级' },
              { value: 'MEDIUM', label: '中优先级' },
              { value: 'LOW', label: '低优先级' },
            ]}
            value={filters.priority}
            onChange={(value) => changeFilter('priority', value)}
            style={{ width: 128 }}
          />
          <Select
            allowClear
            showSearch
            optionFilterProp="label"
            placeholder="全部负责人"
            options={ownerOptions}
            value={filters.ownerId}
            onChange={(value) => changeFilter('ownerId', value)}
            style={{ width: 140 }}
          />
          <Checkbox checked={filters.mine} onChange={(e) => changeFilter('mine', e.target.checked)}>
            只看我的
          </Checkbox>
          <Button onClick={resetFilters}>重置</Button>
        </div>

        {view === 'board' ? (
          <div className="task-board-wrap">
            {boardTotal > 100 ? (
              <Text type="secondary" className="task-board-note">
                当前筛选共 {boardTotal} 条，看板展示前 100 条，请缩小筛选范围查看剩余任务。
              </Text>
            ) : null}
            <div className="task-board">
              {BOARD_COLUMNS.map((col) => {
                const items = boardGroups[col.key] || []
                return (
                  <div
                    key={col.key}
                    className={`task-board-column ${dragOverColumn === col.key ? 'is-over' : ''}`}
                    onDragOver={(event) => {
                      event.preventDefault()
                      event.dataTransfer.dropEffect = 'move'
                      if (dragOverColumn !== col.key) setDragOverColumn(col.key)
                    }}
                    onDragLeave={(event) => {
                      if (!event.currentTarget.contains(event.relatedTarget)) setDragOverColumn(null)
                    }}
                    onDrop={(event) => dropToColumn(event, col.key)}
                  >
                    <div className="task-board-column-head">
                      <span className="task-board-dot" style={{ background: col.color }} />
                      <span className="task-board-column-title">{col.title}</span>
                      <span className="task-board-count" style={{ color: col.color, background: col.tone }}>
                        {items.length}
                      </span>
                    </div>
                    <div className="task-board-column-body">
                      {items.length ? (
                        items.map((task) => (
                          <div
                            key={task.id}
                            className={`task-board-card ${dragTaskId === task.id ? 'is-dragging' : ''}`}
                            draggable={Boolean(task.canEdit)}
                            onDragStart={(event) => {
                              if (!task.canEdit) {
                                event.preventDefault()
                                return
                              }
                              setDragTaskId(task.id)
                              event.dataTransfer.effectAllowed = 'move'
                              event.dataTransfer.setData('text/task-id', String(task.id))
                            }}
                            onDragEnd={() => {
                              setDragTaskId(null)
                              setDragOverColumn(null)
                            }}
                            onClick={() => openDetail(task)}
                          >
                            <div className="task-board-card-top">
                              <Tag color={PRIORITY[task.priority]?.color} className="task-board-priority">
                                {PRIORITY[task.priority]?.text || task.priority}
                              </Tag>
                              {task.canEdit ? (
                                <HolderOutlined className="task-board-handle" title="拖动卡片推进状态" />
                              ) : null}
                            </div>
                            <Text strong ellipsis={{ tooltip: task.taskName }} className="task-board-card-title">
                              {task.taskName}
                            </Text>
                            <Text type="secondary" className="task-board-card-code">
                              {task.taskCode}
                            </Text>
                            <div className="task-board-project" title={task.projectName}>
                              {task.projectName}
                            </div>
                            <div className="task-board-stage">{task.stageName}</div>
                            <Progress
                              percent={Math.round(Number(task.progress) || 0)}
                              size="small"
                              showInfo={false}
                              strokeColor={
                                task.taskStatus === 'COMPLETED' ? '#16b364' : task.isOverdue ? '#f04438' : '#2f6bff'
                              }
                            />
                            <div className="task-board-meta">
                              <span>{task.ownerName}</span>
                              <span className={task.isOverdue ? 'is-overdue' : ''}>
                                {task.taskStatus === 'COMPLETED' ? '已完成' : task.isOverdue ? task.dueText : fmt(task.plannedEndAt)}
                              </span>
                            </div>
                          </div>
                        ))
                      ) : (
                        <div className="task-board-empty">{dragTaskId ? '松手放到这里' : '暂无任务'}</div>
                      )}
                    </div>
                  </div>
                )
              })}
            </div>
          </div>
        ) : (
          <Table
            rowKey="id"
            size="middle"
            loading={loading}
            dataSource={rows}
            columns={columns}
            scroll={{ x: 1200 }}
            pagination={{
              current: page,
              pageSize,
              total,
              showSizeChanger: true,
              pageSizeOptions: [10, 20, 50],
              showTotal: (count) => `共 ${count} 条任务`,
              onChange: (nextPage, nextSize) => {
                setPage(nextPage)
                setPageSize(nextSize)
              },
            }}
            locale={{
              emptyText: <Empty image={Empty.PRESENTED_IMAGE_SIMPLE} description="没有符合筛选条件的任务" />,
            }}
          />
        )}
      </Card>

      <Modal
        title={editing ? '编辑任务' : '新建任务'}
        open={taskModalOpen}
        onCancel={() => setTaskModalOpen(false)}
        onOk={saveTask}
        confirmLoading={saving}
        okText={editing ? '保存' : '创建任务'}
        width={680}
        zIndex={1200}
        destroyOnHidden
        forceRender
      >
        <Form form={taskForm} layout="vertical" preserve={false}>
          <Row gutter={16}>
            <Col span={12}>
              <Form.Item name="projectId" label="所属项目" rules={[{ required: true, message: '请选择所属项目' }]}>
                <Select
                  showSearch
                  optionFilterProp="label"
                  placeholder="选择项目"
                  options={projectOptions}
                  disabled={Boolean(editing)}
                  onChange={(value) => {
                    setSelectedProjectId(value)
                    taskForm.resetFields(['stageId'])
                  }}
                />
              </Form.Item>
            </Col>
            <Col span={12}>
              <Form.Item name="stageId" label="所属阶段">
                <Select
                  allowClear
                  showSearch
                  optionFilterProp="label"
                  placeholder={selectedProjectId ? '选择阶段' : '请先选择项目'}
                  options={stageOptions}
                  disabled={!selectedProjectId}
                />
              </Form.Item>
            </Col>
          </Row>
          <Form.Item name="taskName" label="任务名称" rules={[{ required: true, message: '请填写任务名称' }]}>
            <Input placeholder="例如：机械结构设计" maxLength={200} />
          </Form.Item>
          <Row gutter={16}>
            <Col span={12}>
              <Form.Item name="responsibleUserId" label="负责人">
                <Select allowClear showSearch optionFilterProp="label" placeholder="选择负责人" options={ownerOptions} />
              </Form.Item>
            </Col>
            <Col span={12}>
              <Form.Item name="priority" label="优先级" rules={[{ required: true, message: '请选择优先级' }]}>
                <Select
                  options={[
                    { value: 'HIGH', label: '高' },
                    { value: 'MEDIUM', label: '中' },
                    { value: 'LOW', label: '低' },
                  ]}
                />
              </Form.Item>
            </Col>
          </Row>
          <Row gutter={16}>
            <Col span={12}>
              <Form.Item name="plannedStartAt" label="计划开始">
                <Input type="date" />
              </Form.Item>
            </Col>
            <Col span={8}>
              <Form.Item name="plannedEndAt" label="计划完成">
                <Input type="date" />
              </Form.Item>
            </Col>
            <Col span={4}>
              <Form.Item name="estimatedHours" label="预计工时">
                <InputNumber min={0} step={0.5} precision={1} placeholder="h" style={{ width: '100%' }} />
              </Form.Item>
            </Col>
          </Row>
          <Form.Item name="taskDescription" label="任务说明">
            <Input.TextArea rows={3} maxLength={1000} showCount placeholder="补充交付要求、依赖或验收口径" />
          </Form.Item>
        </Form>
      </Modal>

      <Modal
        title="更新任务进度"
        open={progressOpen}
        onCancel={() => setProgressOpen(false)}
        onOk={submitProgress}
        confirmLoading={saving}
        width={440}
        zIndex={1200}
        destroyOnHidden
        forceRender
      >
        <Paragraph type="secondary" style={{ marginTop: 0 }}>
          {progressTarget?.taskName}
        </Paragraph>
        <Form form={progressForm} layout="vertical" preserve={false}>
          <Form.Item name="progress" label="当前进度（%）" rules={[{ required: true, message: '请填写进度' }]}>
            <InputNumber min={0} max={100} precision={0} style={{ width: '100%' }} />
          </Form.Item>
        </Form>
        <Text type="secondary">填写 100 会将任务直接标记为已完成。</Text>
      </Modal>

      <Drawer
        title={
          detail ? (
            <Space direction="vertical" size={2}>
              <Text strong>{detail.taskName}</Text>
              <Text type="secondary" style={{ fontSize: 12 }}>
                {detail.taskCode}
              </Text>
            </Space>
          ) : (
            '任务详情'
          )
        }
        width={560}
        open={detailOpen}
        onClose={() => setDetailOpen(false)}
        loading={detailLoading}
        extra={
          detail?.canEdit ? (
            <Button size="small" icon={<EditOutlined />} onClick={() => openEdit(detail)}>
              编辑
            </Button>
          ) : null
        }
      >
        {detail ? (
          <>
            <div className="task-detail-hero">
              <div className="task-detail-progress">
                <Progress
                  percent={Math.round(Number(detail.progress) || 0)}
                  strokeColor={detail.taskStatus === 'COMPLETED' ? '#16b364' : '#2f6bff'}
                />
              </div>
              <Space wrap>
                <Tag color={detailStatus?.color}>{detailStatus?.text || detail.taskStatus}</Tag>
                <Tag color={PRIORITY[detail.priority]?.color}>{PRIORITY[detail.priority]?.text || detail.priority}优先级</Tag>
                {detail.isOverdue ? <Tag color="error">{detail.dueText}</Tag> : null}
              </Space>
            </div>

            <Descriptions column={2} size="small" bordered className="task-detail-desc">
              <Descriptions.Item label="所属项目" span={2}>
                <a onClick={() => navigate(`/project/${detail.projectId}`)}>
                  {detail.projectCode} · {detail.projectName}
                </a>
              </Descriptions.Item>
              <Descriptions.Item label="所属阶段">{detail.stageName}</Descriptions.Item>
              <Descriptions.Item label="负责人">{detail.ownerName}</Descriptions.Item>
              <Descriptions.Item label="计划开始">{fmt(detail.plannedStartAt)}</Descriptions.Item>
              <Descriptions.Item label="计划完成">{fmt(detail.plannedEndAt)}</Descriptions.Item>
              <Descriptions.Item label="实际开始">{fmt(detail.actualStartAt)}</Descriptions.Item>
              <Descriptions.Item label="实际完成">{fmt(detail.actualEndAt)}</Descriptions.Item>
              <Descriptions.Item label="预计工时">
                {detail.estimatedHours != null ? `${Number(detail.estimatedHours)} h` : '—'}
              </Descriptions.Item>
              <Descriptions.Item label="实际工时">
                {detail.actualHours != null ? `${Number(detail.actualHours)} h` : '—'}
              </Descriptions.Item>
            </Descriptions>

            <Divider orientation="left" plain>
              任务说明
            </Divider>
            <Paragraph className="task-detail-note">
              {detail.taskDescription || '未填写任务说明。'}
            </Paragraph>

            <Divider orientation="left" plain>
              协作人员
            </Divider>
            {detail.collaborators?.length ? (
              <Space wrap>
                {detail.collaborators.map((c) => (
                  <Tag key={c.id}>{c.userName}</Tag>
                ))}
              </Space>
            ) : (
              <Text type="secondary">暂无协作人员</Text>
            )}

            {detail.canEdit ? (
              <div className="task-detail-actions">
                {activeTask && detail.taskStatus !== 'IN_PROGRESS' ? (
                  <Button onClick={() => handleAction(detail, 'start')}>开始任务</Button>
                ) : null}
                {activeTask ? <Button onClick={() => openProgress(detail)}>更新进度</Button> : null}
                {activeTask && detail.taskStatus !== 'BLOCKED' ? (
                  <Button onClick={() => handleAction(detail, 'block')}>标记受阻</Button>
                ) : null}
                {activeTask ? (
                  <Popconfirm title="确认将该任务标记为已完成？" onConfirm={() => handleAction(detail, 'complete')}>
                    <Button type="primary">完成任务</Button>
                  </Popconfirm>
                ) : (
                  <Popconfirm title="重新打开后任务回到进行中，是否继续？" onConfirm={() => handleAction(detail, 'reopen')}>
                    <Button>重新打开</Button>
                  </Popconfirm>
                )}
              </div>
            ) : null}
          </>
        ) : null}
      </Drawer>
    </div>
  )
}
