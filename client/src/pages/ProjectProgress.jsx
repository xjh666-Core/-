import { useEffect, useMemo, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { App as AntdApp, Button, Card, Checkbox, Empty, Progress, Segmented, Space, Spin, Tag, Tooltip, Typography } from 'antd'
import { CalendarOutlined, ClockCircleOutlined, FundProjectionScreenOutlined, WarningOutlined } from '@ant-design/icons'
import dayjs from 'dayjs'
import { fetchProjectProgress } from '@/api/project'

const { Title, Text } = Typography

const STATUS = {
  DRAFT: { text: '草稿', color: 'default' },
  NOT_STARTED: { text: '未开始', color: 'default' },
  IN_PROGRESS: { text: '进行中', color: 'processing' },
  DELAYED: { text: '已延期', color: 'error' },
  COMPLETED: { text: '已完成', color: 'success' },
  CLOSED: { text: '已关闭', color: 'default' },
}

const STAGE_COLOR = {
  done: '#16b364',
  running: '#2f6bff',
  delayed: '#f04438',
  pending: '#d5dbe7',
}

function dateValue(value) {
  return value ? dayjs(value).startOf('day').valueOf() : null
}

/** 甘特时间轴：以全部阶段的最早开始、最晚结束为边界，按天换算百分比 */
function buildTimeline(projects) {
  const points = []
  projects.forEach((project) => {
    project.stages.forEach((stage) => {
      if (stage.plannedStartDate) points.push(dateValue(stage.plannedStartDate))
      if (stage.plannedEndDate) points.push(dateValue(stage.plannedEndDate))
    })
    if (project.startDate) points.push(dateValue(project.startDate))
    if (project.plannedDeliveryDate) points.push(dateValue(project.plannedDeliveryDate))
  })
  if (!points.length) {
    const today = dayjs().startOf('day').valueOf()
    return { min: today, max: today + 30 * 86400000, totalDays: 30, ticks: [] }
  }
  let min = Math.min(...points)
  let max = Math.max(...points)
  min = dayjs(min).subtract(3, 'day').valueOf()
  max = dayjs(max).add(3, 'day').valueOf()
  if (max - min < 14 * 86400000) max = min + 14 * 86400000
  const totalDays = Math.max(1, Math.round((max - min) / 86400000))
  const ticks = []
  let cursor = dayjs(min).startOf('month')
  if (cursor.valueOf() < min) cursor = cursor.add(1, 'month')
  while (cursor.valueOf() <= max) {
    const left = ((cursor.valueOf() - min) / (max - min)) * 100
    if (left >= 0 && left <= 100) ticks.push({ key: cursor.format('YYYY-MM'), label: cursor.format('M月'), left })
    cursor = cursor.add(1, 'month')
  }
  return { min, max, totalDays, ticks }
}

function stageTone(stage) {
  if (Number(stage.progress) >= 100) return 'done'
  if (stage.status === 'DELAYED' || (stage.plannedEndDate && dayjs(stage.plannedEndDate).isBefore(dayjs(), 'day'))) return 'delayed'
  if (Number(stage.progress) > 0 || stage.status === 'IN_PROGRESS') return 'running'
  return 'pending'
}

function GanttRow({ project, timeline, onOpen }) {
  const range = timeline.max - timeline.min
  return (
    <div className="pd-gantt-row">
      <div className="pd-gantt-meta">
        <button type="button" className="pd-gantt-project" onClick={() => onOpen(project.id)}>
          {project.projectName}
        </button>
        <div className="pd-gantt-sub">
          <span>{project.projectCode}</span>
          <Tag color={STATUS[project.status]?.color}>{STATUS[project.status]?.text || project.status}</Tag>
        </div>
        <div className="pd-gantt-customer">{project.customerName || '—'}</div>
      </div>
      <div className="pd-gantt-track">
        {timeline.ticks.map((tick) => (
          <i key={tick.key} className="pd-gantt-grid" style={{ left: `${tick.left}%` }} />
        ))}
        <div className="pd-gantt-today" style={{ left: `${Math.min(100, Math.max(0, ((dayjs().valueOf() - timeline.min) / range) * 100))}%` }} />
        {project.stages.map((stage) => {
          if (!stage.plannedStartDate || !stage.plannedEndDate) return null
          const left = ((dateValue(stage.plannedStartDate) - timeline.min) / range) * 100
          const width = Math.max(0.8, ((dateValue(stage.plannedEndDate) - dateValue(stage.plannedStartDate)) / range) * 100)
          const tone = stageTone(stage)
          return (
            <Tooltip
              key={stage.id}
              title={
                <div className="pd-gantt-tip">
                  <b>{stage.sequenceNo}. {stage.stageName}</b>
                  <span>计划 {stage.plannedStartDate} ~ {stage.plannedEndDate}</span>
                  <span>实际 {stage.actualStartDate || '未开始'} ~ {stage.actualEndDate || (Number(stage.progress) >= 100 ? '已完成' : '进行中')}</span>
                  <span>进度 {stage.progress}%</span>
                </div>
              }
            >
              <span
                className={`pd-gantt-bar is-${tone}`}
                style={{ left: `${left}%`, width: `${width}%`, background: STAGE_COLOR[tone] }}
              >
                {width > 9 ? stage.stageName : ''}
              </span>
            </Tooltip>
          )
        })}
      </div>
      <div className="pd-gantt-progress">
        <Progress percent={project.progress} size="small" strokeColor="#2f6bff" />
        <span>{project.plannedDeliveryDate || '—'}</span>
      </div>
    </div>
  )
}

export default function ProjectProgress() {
  const { message } = AntdApp.useApp()
  const navigate = useNavigate()
  const [data, setData] = useState(null)
  const [loading, setLoading] = useState(true)
  const [scope, setScope] = useState('ACTIVE')
  const [includeClosed, setIncludeClosed] = useState(false)

  const load = async () => {
    setLoading(true)
    try {
      setData(await fetchProjectProgress({ includeClosed: includeClosed ? 1 : 0 }))
    } catch (err) {
      if (!err?.code) message.error('项目进度加载失败')
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    load()
  }, [includeClosed])

  const projects = data?.items || []

  const filtered = useMemo(() => {
    if (scope === 'ALL') return projects
    if (scope === 'ACTIVE') return projects.filter((p) => p.statusGroup === 'IN_PROGRESS')
    if (scope === 'DONE') return projects.filter((p) => ['COMPLETED', 'CLOSED'].includes(p.status))
    return projects
  }, [projects, scope])

  const timeline = useMemo(() => buildTimeline(filtered), [filtered])

  const stats = useMemo(() => {
    const active = projects.filter((p) => p.statusGroup === 'IN_PROGRESS')
    const avg = projects.length ? Math.round(projects.reduce((sum, p) => sum + p.progress, 0) / projects.length) : 0
    const risk = projects.filter((project) =>
      project.stages.some(
        (stage) => stage.plannedEndDate && Number(stage.progress) < 100 && dayjs(stage.plannedEndDate).isBefore(dayjs(), 'day'),
      ),
    ).length
    const dueSoon = projects.filter((p) => {
      if (!p.plannedDeliveryDate || ['COMPLETED', 'CLOSED'].includes(p.status)) return false
      const diff = dayjs(p.plannedDeliveryDate).diff(dayjs(), 'day')
      return diff >= 0 && diff <= 30
    }).length
    return { active: active.length, avg, risk, dueSoon }
  }, [projects])

  return (
    <div className="pd-progress-page">
      <section className="pd-progress-hero">
        <div>
          <span className="pd-progress-eyebrow">PROJECT SCHEDULE · GANTT</span>
          <Title level={2}>项目进度甘特</Title>
          <Text>按 12 段交付流程横向展开各项目计划区间，蓝色为进行中、绿色已完成、红色已超期。</Text>
        </div>
        <Button size="large" onClick={() => navigate('/project')}>
          返回项目列表
        </Button>
      </section>

      <div className="pd-progress-kpis">
        {[
          { label: '在管项目', value: stats.active, suffix: '个', icon: <FundProjectionScreenOutlined />, tone: 'blue' },
          { label: '平均阶段进度', value: stats.avg, suffix: '%', icon: <CalendarOutlined />, tone: 'green' },
          { label: '存在超期阶段', value: stats.risk, suffix: '个', icon: <WarningOutlined />, tone: 'red' },
          { label: '30 天内交付', value: stats.dueSoon, suffix: '个', icon: <ClockCircleOutlined />, tone: 'orange' },
        ].map((item) => (
          <div key={item.label} className={`pd-progress-kpi is-${item.tone}`}>
            <span className="pd-progress-kpi-icon">{item.icon}</span>
            <div>
              <b>{item.value}<em>{item.suffix}</em></b>
              <span>{item.label}</span>
            </div>
          </div>
        ))}
      </div>

      <Card className="pd-card pd-gantt-card">
        <div className="pd-gantt-toolbar">
          <Segmented
            value={scope}
            onChange={setScope}
            options={[
              { label: `在管 ${stats.active}`, value: 'ACTIVE' },
              { label: '全部', value: 'ALL' },
              { label: '已完成', value: 'DONE' },
            ]}
          />
          <Space size={16}>
            <Checkbox checked={includeClosed} onChange={(e) => setIncludeClosed(e.target.checked)}>包含已关闭项目</Checkbox>
            <Button onClick={load}>刷新</Button>
          </Space>
        </div>

        <Spin spinning={loading}>
          {filtered.length ? (
            <div className="pd-gantt-scroll">
              <div className="pd-gantt-axis">
                <div className="pd-gantt-axis-meta">项目 / 客户</div>
                <div className="pd-gantt-axis-track">
                  {timeline.ticks.map((tick) => (
                    <span key={tick.key} style={{ left: `${tick.left}%` }}>{tick.label}</span>
                  ))}
                  <em style={{ left: `${Math.min(100, Math.max(0, ((dayjs().valueOf() - timeline.min) / (timeline.max - timeline.min)) * 100))}%` }}>今天</em>
                </div>
                <div className="pd-gantt-axis-end">进度 / 计划交付</div>
              </div>
              {filtered.map((project) => (
                <GanttRow key={project.id} project={project} timeline={timeline} onOpen={(id) => navigate(`/project/${id}?tab=stages`)} />
              ))}
            </div>
          ) : (
            <Empty description="当前筛选下没有项目" />
          )}
        </Spin>
        <div className="pd-gantt-legend">
          <span><i style={{ background: STAGE_COLOR.running }} />进行中</span>
          <span><i style={{ background: STAGE_COLOR.done }} />已完成</span>
          <span><i style={{ background: STAGE_COLOR.delayed }} />超期</span>
          <span><i style={{ background: STAGE_COLOR.pending }} />未开始</span>
          <em>点击项目名称进入项目详情「阶段」页签</em>
        </div>
      </Card>
    </div>
  )
}
