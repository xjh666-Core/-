import { useEffect, useState, useMemo, useCallback } from 'react'
import { useNavigate } from 'react-router-dom'
import {
  Badge,
  Calendar,
  Card,
  Col,
  Row,
  Space,
  Tag,
  Typography,
  Tooltip,
  Empty,
  Spin,
  Button,
  Progress,
  Checkbox,
  App,
  Modal,
  Form,
  Input,
  Select,
  DatePicker,
  TimePicker,
  Popconfirm,
} from 'antd'
import dayjs from 'dayjs'
import 'dayjs/locale/zh-cn'
import { fetchProjectProgress } from '@/api/project'
import { fetchTasks, updateTask, createTask, deleteTask } from '@/api/task'
import {
  CalendarOutlined,
  ProjectOutlined,
  CheckSquareOutlined,
  ClockCircleOutlined,
  LeftOutlined,
  RightOutlined,
  PlusOutlined,
  EditOutlined,
  DeleteOutlined,
  BulbOutlined,
  UnorderedListOutlined,
  HistoryOutlined,
} from '@ant-design/icons'

dayjs.locale('zh-cn')

const { Title, Text } = Typography

const TASK_STATUS_COLOR = {
  NOT_STARTED: '#d9d9d9',
  IN_PROGRESS: '#1890ff',
  OVERDUE: '#ff4d4f',
  BLOCKED: '#faad14',
  COMPLETED: '#52c41a',
}

export default function CalendarKanban() {
  const navigate = useNavigate()
  const { message } = App.useApp()
  const [projects, setProjects] = useState([])
  const [tasks, setTasks] = useState([])
  const [loading, setLoading] = useState(true)
  const [selectedDate, setSelectedDate] = useState(dayjs())
  const [month, setMonth] = useState(dayjs())
  const [viewMode, setViewMode] = useState('date') // 'date' | 'unscheduled' | 'all'
  const [now, setNow] = useState(new Date())
  const [taskModalOpen, setTaskModalOpen] = useState(false)
  const [form] = Form.useForm()
  const [saving, setSaving] = useState(false)
  const [actionLoading, setActionLoading] = useState({}) // 记录正在操作的任务ID
  const [onlyUncompleted, setOnlyUncompleted] = useState(false) // 是否仅显示未完成

  // 时钟逻辑
  useEffect(() => {
    const timer = setInterval(() => setNow(new Date()), 1000)
    return () => clearInterval(timer)
  }, [])

  const loadData = async () => {
    setLoading(true)
    try {
      const [projectRes, taskRes] = await Promise.all([
        fetchProjectProgress({ includeClosed: 1 }),
        fetchTasks({ pageSize: 1000 }),
      ])
      setProjects(projectRes.items || [])
      setTasks(taskRes.list || [])
    } catch (e) {
      console.error('Failed to load calendar data', e)
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    loadData()
  }, [])

  // 数据索引映射
  const dateMap = useMemo(() => {
    const map = new Map()

    // 项目交付节点
    projects.forEach((p) => {
      if (p.plannedDeliveryDate) {
        const date = p.plannedDeliveryDate
        const existing = map.get(date) ?? []
        existing.push({
          type: 'project',
          id: p.id,
          title: p.projectName,
          code: p.projectCode,
          status: p.status,
          completed: p.status === 'CLOSED',
        })
        map.set(date, existing)
      }
    })

    // 任务截止节点
    tasks.forEach((t) => {
      if (t.plannedEndAt) {
        const date = dayjs(t.plannedEndAt).format('YYYY-MM-DD')
        const existing = map.get(date) ?? []
        existing.push({
          type: 'task',
          id: t.id,
          title: t.taskName,
          code: t.taskCode,
          status: t.taskStatus,
          priority: t.priority,
          projectCode: t.projectCode,
          completed: t.taskStatus === 'COMPLETED',
          dueTime: t.plannedEndAt, // 包含具体时间
        })
        map.set(date, existing)
      }
    })

    return map
  }, [projects, tasks])

  const unscheduledTasks = useMemo(
    () => tasks.filter((t) => !t.plannedEndAt).sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt)),
    [tasks]
  )

  const allSortedTasks = useMemo(() => {
    return [...tasks].sort((a, b) => {
      // 有时间的排前面，没时间的排后面
      if (a.plannedEndAt && b.plannedEndAt) {
        return new Date(a.plannedEndAt) - new Date(b.plannedEndAt)
      }
      if (a.plannedEndAt) return -1
      if (b.plannedEndAt) return 1
      return new Date(b.createdAt) - new Date(a.createdAt)
    })
  }, [tasks])

  const selectedDateStr = selectedDate.format('YYYY-MM-DD')
  const selectedDateItems = useMemo(() => {
    const items = dateMap.get(selectedDateStr) ?? []
    return [...items].sort((a, b) => {
      if (a.type === 'project' && b.type === 'task') return -1
      if (a.type === 'task' && b.type === 'project') return 1
      if (a.dueTime && b.dueTime) return new Date(a.dueTime) - new Date(b.dueTime)
      return 0
    })
  }, [dateMap, selectedDateStr])

  const todayStr = dayjs().format('YYYY-MM-DD')
  const todayItems = useMemo(() => dateMap.get(todayStr) ?? [], [dateMap, todayStr])

  const recentTasks = useMemo(() => {
    return [...tasks].sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt)).slice(0, 5)
  }, [tasks])

  const stats = useMemo(() => {
    const total = tasks.length
    const done = tasks.filter((t) => t.taskStatus === 'COMPLETED').length
    const rate = total > 0 ? Math.round((done / total) * 100) : 0
    const todayTotal = todayItems.length
    const todayDone = todayItems.filter((t) => t.completed).length

    // 按状态统计分布
    const statusMap = {}
    tasks.forEach((t) => {
      statusMap[t.taskStatus] = (statusMap[t.taskStatus] || 0) + 1
    })

    return { total, done, rate, todayTotal, todayDone, statusMap }
  }, [tasks, todayItems])

  // 任务状态切换
  const handleToggleTask = async (item, completed) => {
    if (item.type === 'project') {
      message.info('项目交付节点请在项目管理中更新状态')
      return
    }
    
    setActionLoading(prev => ({ ...prev, [item.id]: true }))
    try {
      const newStatus = completed ? 'COMPLETED' : 'IN_PROGRESS'
      await updateTask(item.id, { taskStatus: newStatus })
      message.success('状态已更新')
      await loadData()
    } catch (e) {
      message.error('更新失败')
    } finally {
      setActionLoading(prev => ({ ...prev, [item.id]: false }))
    }
  }

  // 删除任务
  const handleDeleteTask = async (id) => {
    setActionLoading(prev => ({ ...prev, [id]: true }))
    try {
      await deleteTask(id)
      message.success('任务已删除')
      await loadData()
    } catch (e) {
      message.error('删除失败')
    } finally {
      setActionLoading(prev => ({ ...prev, [id]: false }))
    }
  }

  // 提交新待办
  const handleAddTaskSubmit = async (values) => {
    setSaving(true)
    try {
      let plannedEndAt = null
      if (values.date) {
        let dateObj = values.date
        if (values.time) {
          dateObj = dateObj.hour(values.time.hour()).minute(values.time.minute()).second(0)
        } else {
          dateObj = dateObj.hour(23).minute(59).second(59) // 默认当天结束
        }
        plannedEndAt = dateObj.format('YYYY-MM-DD HH:mm:ss')
      }

      await createTask({
        taskName: values.taskName,
        taskDescription: values.taskDescription,
        projectId: values.projectId,
        plannedEndAt: plannedEndAt,
        plannedStartAt: dayjs().format('YYYY-MM-DD HH:mm:ss'),
        priority: 'MEDIUM',
      })

      message.success('待办已添加')
      setTaskModalOpen(false)
      form.resetFields()
      loadData()
    } catch (e) {
      console.error('Failed to add task', e)
    } finally {
      setSaving(false)
    }
  }

  // 自定义日历格子
  const fullCellRender = (date) => {
    const isToday = date.isSame(dayjs(), 'day')
    const isSelected = date.isSame(selectedDate, 'day')
    const isOutside = !date.isSame(month, 'month')
    const key = date.format('YYYY-MM-DD')
    const items = dateMap.get(key) ?? []

    const dots = []
    items.forEach((item) => {
      if (item.completed) return
      const color = item.type === 'project' ? '#faad14' : TASK_STATUS_COLOR[item.status] || '#1890ff'
      if (!dots.includes(color) && dots.length < 3) {
        dots.push(color)
      }
    })

    const extra = items.filter((i) => !i.completed).length - dots.length

    return (
      <div
        className={`custom-day-cell ${isToday ? 'is-today' : ''} ${isSelected ? 'is-selected' : ''} ${
          isOutside ? 'is-outside' : ''
        }`}
        onClick={() => {
          setSelectedDate(date)
          setViewMode('date')
        }}
      >
        <div className="day-number">{date.date()}</div>
        <div className="day-dots">
          {dots.map((color, idx) => (
            <span key={idx} className="dot" style={{ backgroundColor: isSelected ? '#fff' : color }} />
          ))}
          {extra > 0 && <span className="extra-count">+{extra}</span>}
        </div>
      </div>
    )
  }

  const displayItems = useMemo(() => {
    let baseItems = []
    if (viewMode === 'unscheduled') {
      baseItems = unscheduledTasks.map(t => ({ 
        ...t, 
        type: 'task', 
        title: t.taskName, 
        code: t.taskCode, 
        completed: t.taskStatus === 'COMPLETED',
        dueTime: t.plannedEndAt
      }))
    } else if (viewMode === 'all') {
      baseItems = allSortedTasks.map(t => ({ 
        ...t, 
        type: 'task', 
        title: t.taskName, 
        code: t.taskCode, 
        completed: t.taskStatus === 'COMPLETED',
        dueTime: t.plannedEndAt
      }))
    } else {
      baseItems = selectedDateItems
    }

    if (onlyUncompleted) {
      return baseItems.filter(item => !item.completed)
    }
    return baseItems
  }, [viewMode, unscheduledTasks, allSortedTasks, selectedDateItems, onlyUncompleted])

  return (
    <div className="calendar-page-container">
      {/* 左侧主区域 */}
      <div className="calendar-main">
        {/* 顶部标题与信息 */}
        <div className="calendar-header">
          <div className="header-left">
            <div className="brand">
              <CalendarOutlined className="brand-icon" />
              <Title level={4} style={{ margin: 0 }}>日程看板</Title>
            </div>
            <div className="date-display">
              <span className="current-date">{dayjs(now).format('YYYY年M月D日')}</span>
              <span className="current-weekday">{dayjs(now).format('dddd')}</span>
            </div>
          </div>
          <div className="header-right">
            <Space size="large">
              <div className="month-picker">
                <Button
                  icon={<LeftOutlined />}
                  type="text"
                  onClick={() => setMonth(month.subtract(1, 'month'))}
                />
                <span className="current-month">{month.format('YYYY年MM月')}</span>
                <Button
                  icon={<RightOutlined />}
                  type="text"
                  onClick={() => setMonth(month.add(1, 'month'))}
                />
              </div>
              <Button
                type="primary"
                icon={<PlusOutlined />}
                onClick={() => {
                  form.resetFields()
                  setTaskModalOpen(true)
                }}
              >
                新建任务
              </Button>
            </Space>
          </div>
        </div>

        {/* 统计概览 - 统一风格，更加精简 */}
        <div className="stats-overview">
          <div className={`stat-item clickable ${viewMode === 'all' ? 'active' : ''}`} onClick={() => setViewMode('all')}>
            <div className="stat-icon-box blue">
              <CheckSquareOutlined />
            </div>
            <div className="stat-info">
              <div className="label">总待办事项</div>
              <div className="value-group">
                <span className="main-value">{stats.total}</span>
                <span className="sub-value">/ {stats.done} 已完成</span>
              </div>
            </div>
          </div>
          <div 
            className={`stat-item clickable ${(viewMode === 'date' && selectedDate.isSame(dayjs(), 'day')) ? 'active' : ''}`} 
            onClick={() => {
              setSelectedDate(dayjs())
              setViewMode('date')
            }}
          >
            <div className="stat-icon-box orange">
              <CalendarOutlined />
            </div>
            <div className="stat-info">
              <div className="label">今日计划</div>
              <div className="value-group">
                <span className="main-value">{stats.todayTotal}</span>
                <span className="sub-value">/ {stats.todayDone} 已完成</span>
              </div>
            </div>
          </div>
          <div className="stat-item">
            <div className="stat-info">
              <div className="label">整体完成率</div>
              <div className="progress-group">
                <span className="percent-text">{stats.rate}%</span>
                <Progress percent={stats.rate} size={[100, 8]} showInfo={false} strokeColor="#2f6bff" />
              </div>
            </div>
          </div>
        </div>

        {/* 中间核心：大日历 */}
        <div className="calendar-section">
          <Calendar
            fullscreen={false}
            headerRender={() => null}
            value={month}
            onSelect={setSelectedDate}
            fullCellRender={fullCellRender}
          />
        </div>
      </div>

      {/* 右侧面板 - 任务详情列表 */}
      <div className="calendar-sidebar">
        <div className="sidebar-tabs">
          <div 
            className={`tab-item ${viewMode === 'date' ? 'active' : ''}`}
            onClick={() => setViewMode('date')}
          >
            选中日程
          </div>
          <div 
            className={`tab-item ${viewMode === 'unscheduled' ? 'active' : ''}`}
            onClick={() => setViewMode('unscheduled')}
          >
            待排期事项 {unscheduledTasks.length > 0 && <span className="tab-count">{unscheduledTasks.length}</span>}
          </div>
        </div>

        <div className="sidebar-content">
          <div className="content-header">
            <div className="header-top">
              <Title level={4} style={{ margin: 0 }}>
                {viewMode === 'unscheduled' ? '待排期' : (viewMode === 'all' ? '全部待办' : selectedDate.format('MM月DD日'))}
              </Title>
              <div className="header-actions">
                <Checkbox 
                  checked={onlyUncompleted} 
                  onChange={(e) => setOnlyUncompleted(e.target.checked)}
                >
                  仅未完成
                </Checkbox>
              </div>
            </div>
            <div className="header-stats">
              <Text type="secondary">
                {onlyUncompleted ? '未完成' : '共'} {displayItems.length} 个事项
                {!onlyUncompleted && ` · ${displayItems.filter(i => i.completed).length} 已完成`}
              </Text>
            </div>
          </div>

          <div className="task-list">
            {displayItems.length === 0 ? (
              <div className="empty-state">
                <Empty image={Empty.PRESENTED_IMAGE_SIMPLE} description="暂无记录" />
              </div>
            ) : (
              displayItems.map(item => (
                <div key={item.id} className={`task-card ${item.completed ? 'completed' : ''} ${actionLoading[item.id] ? 'loading' : ''}`}>
                  <div className="task-card-left">
                    {item.type === 'task' ? (
                      <Checkbox
                        checked={item.completed}
                        disabled={actionLoading[item.id]}
                        onChange={(e) => handleToggleTask(item, e.target.checked)}
                      />
                    ) : (
                      <div className="project-node-icon">
                        <ProjectOutlined style={{ color: '#faad14' }} />
                      </div>
                    )}
                  </div>
                  <div className="task-card-content">
                    <div className="task-card-top">
                      <span className="task-name" onClick={() => item.type === 'project' ? navigate(`/project/${item.id}`) : navigate(`/task?keyword=${item.code}`)}>
                        {item.title}
                      </span>
                      {item.type === 'task' && (
                        <Popconfirm
                          title="确定删除此待办吗？"
                          onConfirm={() => handleDeleteTask(item.id)}
                          okText="确定"
                          cancelText="取消"
                        >
                          <DeleteOutlined className="delete-icon" />
                        </Popconfirm>
                      )}
                    </div>
                    <div className="task-card-bottom">
                      <Tag color={item.type === 'project' ? 'orange' : 'blue'} bordered={false} className="code-tag">
                        {item.code}
                      </Tag>
                      {item.dueTime && (
                        <span className="time-info">
                          <ClockCircleOutlined /> 
                          {viewMode === 'all' ? dayjs(item.dueTime).format('MM-DD HH:mm') : dayjs(item.dueTime).format('HH:mm')}
                        </span>
                      )}
                    </div>
                  </div>
                </div>
              ))
            )}
          </div>
        </div>
      </div>

      <Modal
        title="添加待办"
        open={taskModalOpen}
        onCancel={() => setTaskModalOpen(false)}
        onOk={() => form.submit()}
        confirmLoading={saving}
        destroyOnClose
      >
        <Form
          form={form}
          layout="vertical"
          onFinish={handleAddTaskSubmit}
        >
          <Form.Item
            name="taskName"
            label="待办内容"
            rules={[{ required: true, message: '请输入待办内容' }]}
          >
            <Input placeholder="要做什么？" />
          </Form.Item>

          <Form.Item
            name="taskDescription"
            label="备注"
          >
            <Input.TextArea placeholder="添加备注（可选）" rows={3} />
          </Form.Item>

          <Form.Item
            name="projectId"
            label="归属项目"
            rules={[{ required: true, message: '请选择归属项目' }]}
          >
            <Select placeholder="关联项目管理的项目">
              {projects.map(p => (
                <Select.Option key={p.id} value={p.id}>
                  [{p.projectCode}] {p.projectName}
                </Select.Option>
              ))}
            </Select>
          </Form.Item>

          <Row gutter={16}>
            <Col span={12}>
              <Form.Item
                name="date"
                label="日期"
              >
                <DatePicker style={{ width: '100%' }} placeholder="不填则入未排期" />
              </Form.Item>
            </Col>
            <Col span={12}>
              <Form.Item
                name="time"
                label="时间"
              >
                <TimePicker format="HH:mm" style={{ width: '100%' }} placeholder="可选时间" />
              </Form.Item>
            </Col>
          </Row>
        </Form>
      </Modal>

      <style dangerouslySetInnerHTML={{ __html: `
        .calendar-page-container {
          display: flex;
          height: calc(100vh - 64px);
          background: #f8f9fb;
          overflow: hidden;
          font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, 'Helvetica Neue', Arial;
        }

        /* 左侧主区域 */
        .calendar-main {
          flex: 1;
          display: flex;
          flex-direction: column;
          padding: 24px 32px;
          overflow-y: auto;
          gap: 24px;
        }

        .calendar-header {
          display: flex;
          justify-content: space-between;
          align-items: center;
        }

        .header-left {
          display: flex;
          align-items: baseline;
          gap: 16px;
        }

        .brand {
          display: flex;
          align-items: center;
          gap: 8px;
        }

        .brand-icon {
          font-size: 22px;
          color: #2f6bff;
        }

        .date-display {
          display: flex;
          align-items: center;
          gap: 8px;
          font-size: 14px;
          color: #667085;
        }

        .current-date {
          font-weight: 500;
          color: #1d2939;
        }

        .month-picker {
          display: flex;
          align-items: center;
          background: #fff;
          padding: 4px;
          border-radius: 8px;
          border: 1px solid #e4e7ec;
        }

        .current-month {
          font-weight: 600;
          padding: 0 12px;
          min-width: 100px;
          text-align: center;
        }

        /* 统计概览 */
        .stats-overview {
          display: grid;
          grid-template-columns: repeat(3, 1fr);
          gap: 16px;
        }

        .stat-item {
          background: #fff;
          padding: 16px 20px;
          border-radius: 12px;
          border: 1px solid #e4e7ec;
          display: flex;
          align-items: center;
          gap: 16px;
          transition: all 0.2s;
        }

        .stat-item:hover {
          border-color: #2f6bff;
          box-shadow: 0 4px 12px rgba(47,107,255,0.05);
        }

        .stat-item.clickable {
          cursor: pointer;
        }

        .stat-item.active {
          border-color: #2f6bff;
          background: #eff4ff;
          box-shadow: 0 4px 12px rgba(47,107,255,0.1);
        }

        .stat-icon-box {
          width: 48px;
          height: 48px;
          border-radius: 10px;
          display: flex;
          align-items: center;
          justify-content: center;
          font-size: 20px;
        }

        .stat-icon-box.blue { background: #eff4ff; color: #2f6bff; }
        .stat-icon-box.orange { background: #fff7ed; color: #f97316; }

        .stat-info .label {
          font-size: 13px;
          color: #667085;
          margin-bottom: 4px;
        }

        .value-group {
          display: flex;
          align-items: baseline;
          gap: 8px;
        }

        .main-value {
          font-size: 24px;
          font-weight: 700;
          color: #101828;
        }

        .sub-value {
          font-size: 12px;
          color: #98a2b3;
        }

        .progress-group {
          display: flex;
          align-items: center;
          gap: 12px;
          width: 100%;
        }

        .percent-text {
          font-size: 20px;
          font-weight: 700;
          color: #101828;
        }

        /* 日历区域 */
        .calendar-section {
          background: #fff;
          border-radius: 16px;
          border: 1px solid #e4e7ec;
          padding: 20px;
          flex: 1;
        }

        .ant-picker-calendar {
          background: transparent !important;
        }

        .ant-picker-calendar-date {
          margin: 0 !important;
          padding: 0 !important;
          height: auto !important;
        }

        .custom-day-cell {
          height: 90px;
          padding: 8px;
          margin: 2px;
          border-radius: 10px;
          display: flex;
          flex-direction: column;
          align-items: center;
          justify-content: center;
          gap: 6px;
          transition: all 0.2s;
          border: 1px solid transparent;
        }

        .custom-day-cell:hover {
          background: #f9fafb;
          border-color: #eaecf0;
        }

        .custom-day-cell.is-selected {
          background: #2f6bff !important;
          color: #fff;
          border-color: #2f6bff;
          box-shadow: 0 8px 16px rgba(47,107,255,0.2);
        }

        .custom-day-cell.is-today:not(.is-selected) {
          background: #eff4ff;
          border-color: #d1e0ff;
        }

        .custom-day-cell.is-outside {
          opacity: 0.3;
        }

        .day-number {
          font-size: 16px;
          font-weight: 600;
          line-height: 1;
        }

        .day-dots {
          display: flex;
          gap: 4px;
          justify-content: center;
          align-items: center;
          min-height: 8px;
        }

        .dot {
          width: 6px;
          height: 6px;
          border-radius: 50%;
        }

        .extra-count {
          font-size: 10px;
          color: #98a2b3;
        }

        .is-selected .extra-count {
          color: rgba(255,255,255,0.7);
        }

        /* 右侧侧边栏 */
        .calendar-sidebar {
          width: 400px;
          background: #fff;
          border-left: 1px solid #e4e7ec;
          display: flex;
          flex-direction: column;
        }

        .sidebar-tabs {
          display: flex;
          padding: 16px 20px 0;
          gap: 24px;
          border-bottom: 1px solid #f2f4f7;
        }

        .tab-item {
          padding-bottom: 12px;
          font-size: 15px;
          font-weight: 600;
          color: #667085;
          cursor: pointer;
          position: relative;
        }

        .tab-item.active {
          color: #2f6bff;
        }

        .tab-item.active::after {
          content: '';
          position: absolute;
          bottom: 0;
          left: 0;
          right: 0;
          height: 2px;
          background: #2f6bff;
        }

        .tab-count {
          font-size: 11px;
          background: #f2f4f7;
          color: #667085;
          padding: 1px 6px;
          border-radius: 10px;
          margin-left: 4px;
        }

        .tab-item.active .tab-count {
          background: #eff4ff;
          color: #2f6bff;
        }

        .sidebar-content {
          flex: 1;
          padding: 24px 20px;
          overflow-y: auto;
        }

        .header-top {
          display: flex;
          justify-content: space-between;
          align-items: center;
          margin-bottom: 8px;
        }

        .header-actions {
          display: flex;
          align-items: center;
          gap: 12px;
        }

        .header-actions .ant-checkbox-wrapper {
          font-size: 13px;
          color: #667085;
        }

        .weekday-tag {
          font-size: 12px;
          background: #f2f4f7;
          color: #475467;
          padding: 2px 8px;
          border-radius: 4px;
        }

        .header-stats {
          margin-bottom: 24px;
        }

        .task-list {
          display: flex;
          flex-direction: column;
          gap: 12px;
        }

        .task-card {
          display: flex;
          padding: 16px;
          background: #fff;
          border: 1px solid #e4e7ec;
          border-radius: 12px;
          gap: 12px;
          transition: all 0.3s cubic-bezier(0.4, 0, 0.2, 1);
        }

        .task-card:hover {
          border-color: #2f6bff;
          transform: translateY(-2px);
          box-shadow: 0 4px 12px rgba(0,0,0,0.05);
        }

        .task-card.completed {
          background: #f9fafb;
          border-color: #f2f4f7;
          opacity: 0.5;
          filter: grayscale(0.8) blur(0.2px);
          transform: scale(0.98);
        }

        .task-card.completed .task-name {
          text-decoration: line-through;
          text-decoration-thickness: 1.5px;
          color: #98a2b3;
        }

        .task-card.loading {
          pointer-events: none;
          background: #f2f4f7;
        }

        .task-card-left {
          padding-top: 2px;
        }

        .project-node-icon {
          width: 16px;
          height: 16px;
          display: flex;
          align-items: center;
          justify-content: center;
        }

        .task-card-content {
          flex: 1;
          display: flex;
          flex-direction: column;
          gap: 8px;
        }

        .task-card-top {
          display: flex;
          justify-content: space-between;
          align-items: flex-start;
          gap: 8px;
        }

        .task-name {
          font-size: 14px;
          font-weight: 600;
          color: #101828;
          cursor: pointer;
          flex: 1;
        }

        .delete-icon {
          color: #98a2b3;
          font-size: 14px;
          cursor: pointer;
          transition: color 0.2s;
          padding-top: 4px;
        }

        .delete-icon:hover {
          color: #ff4d4f;
        }

        .task-card-bottom {
          display: flex;
          justify-content: space-between;
          align-items: center;
        }

        .code-tag {
          margin: 0;
          font-size: 11px;
          padding: 0 6px;
        }

        .time-info {
          font-size: 12px;
          color: #667085;
          display: flex;
          align-items: center;
          gap: 4px;
        }

        .empty-state {
          padding-top: 40px;
        }
      `}} />
    </div>
  )
}


