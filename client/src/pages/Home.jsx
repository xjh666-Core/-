import { useEffect, useMemo, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { Button, Card, Col, Empty, Progress, Row, Space, Table, Tag, Typography } from 'antd'
import ReactECharts from 'echarts-for-react'
import dayjs from 'dayjs'
import { getUser } from '@/utils/auth'
import { fetchDashboard } from '@/api/dashboard'
import {
  ArrowRightOutlined,
  CheckCircleOutlined,
  ClockCircleOutlined,
  ProjectOutlined,
  SafetyCertificateOutlined,
  ThunderboltOutlined,
  WarningOutlined,
} from '@ant-design/icons'

const { Title, Text } = Typography

const PROJECT_STATUS = {
  DRAFT: { text: '未开始', color: 'default' },
  NOT_STARTED: { text: '未开始', color: 'default' },
  IN_PROGRESS: { text: '进行中', color: 'processing' },
  DELAYED: { text: '延期', color: 'error' },
  COMPLETED: { text: '已完成', color: 'success' },
  CLOSED: { text: '已关闭', color: 'default' },
}

const RISK_COLOR = { HIGH: 'error', MEDIUM: 'warning', LOW: 'processing' }

const money = (value) => `¥${Number(value || 0).toLocaleString('zh-CN')}`
const wan = (value) => `¥${(Number(value || 0) / 10000).toFixed(1)} 万`

function KpiCard({ icon, label, value, foot, tone }) {
  return (
    <Card className="home-kpi" variant="borderless">
      <div className="home-kpi-top">
        <span className="home-kpi-label">{label}</span>
        <span className="home-kpi-icon" style={{ color: tone, background: `${tone}14` }}>
          {icon}
        </span>
      </div>
      <div className="home-kpi-value">{value ?? '—'}</div>
      <div className="home-kpi-foot">{foot}</div>
    </Card>
  )
}

export default function Home() {
  const navigate = useNavigate()
  const currentUser = getUser()
  const [data, setData] = useState(null)
  const [loading, setLoading] = useState(true)

  const load = async () => {
    setLoading(true)
    try {
      setData(await fetchDashboard())
    } catch (e) {
      /* 接口层已提示 */
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    load()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  const summary = data?.summary || {}
  const projects = data?.projects || []
  const risks = data?.risks || []
  const upcoming = (data?.upcoming || []).slice(0, 5)
  const approvals = data?.approvals || []
  const canApprove = data?.canApprove

  const taskChartOption = useMemo(() => {
    const distribution = data?.taskDistribution || []
    return {
      tooltip: {
        trigger: 'item',
        formatter: (params) => `${params.name}<br/><b>${params.value}</b> 项 · ${params.percent}%`,
      },
      legend: {
        bottom: 0,
        left: 'center',
        icon: 'circle',
        itemWidth: 7,
        itemHeight: 7,
        itemGap: 16,
        textStyle: { color: '#667085', fontSize: 12 },
      },
      graphic: [
        {
          type: 'text',
          left: 'center',
          top: '31%',
          style: {
            text: String(summary.taskTotal ?? '—'),
            fill: '#1d2939',
            fontSize: 30,
            fontWeight: 700,
            textAlign: 'center',
          },
        },
        {
          type: 'text',
          left: 'center',
          top: '47%',
          style: {
            text: '任务总数',
            fill: '#98a2b3',
            fontSize: 12,
            textAlign: 'center',
          },
        },
      ],
      series: [
        {
          name: '任务分布',
          type: 'pie',
          radius: ['55%', '74%'],
          center: ['50%', '42%'],
          avoidLabelOverlap: true,
          itemStyle: { borderColor: '#fff', borderWidth: 2, borderRadius: 6 },
          label: { show: false },
          labelLine: { show: false },
          data: distribution.map((item) => ({
            name: item.label,
            value: item.count,
            itemStyle: { color: item.color },
          })),
        },
      ],
    }
  }, [data, summary.taskTotal])

  const projectColumns = [
    {
      title: '项目',
      dataIndex: 'projectName',
      ellipsis: true,
      render: (value, row) => (
        <Space direction="vertical" size={0} style={{ width: '100%' }}>
          <Text strong className="home-project-name" ellipsis={{ tooltip: value }}>
            {value}
          </Text>
          <Text type="secondary" className="home-cell-sub">
            {row.projectCode}
          </Text>
        </Space>
      ),
    },
    {
      title: '客户',
      dataIndex: 'customerName',
      width: '20%',
      ellipsis: true,
    },
    {
      title: '当前阶段',
      dataIndex: 'currentStage',
      width: 120,
      align: 'center',
      render: (value) => <Tag className="home-stage-tag">{value}</Tag>,
    },
    {
      title: '计划交付',
      dataIndex: 'plannedDeliveryDate',
      width: 120,
      render: (value, row) => (
        <Space direction="vertical" size={0}>
          <Text>{value || '—'}</Text>
          {row.deliveryDaysLeft != null ? (
            <Text type={row.deliveryDaysLeft < 0 ? 'danger' : 'secondary'} className="home-cell-sub">
              {row.deliveryDaysLeft < 0
                ? `逾期 ${Math.abs(row.deliveryDaysLeft)} 天`
                : row.deliveryDaysLeft === 0
                  ? '今天交付'
                  : `剩 ${row.deliveryDaysLeft} 天`}
            </Text>
          ) : null}
        </Space>
      ),
    },
    {
      title: '项目进度',
      dataIndex: 'progress',
      width: 160,
      render: (value, row) => (
        <Progress
          percent={Number(value) || 0}
          size="small"
          strokeColor={row.statusGroup === 'DELAYED' ? '#f04438' : '#2f6bff'}
        />
      ),
    },
    {
      title: '状态',
      dataIndex: 'projectStatus',
      width: 100,
      align: 'center',
      render: (value) => {
        const meta = PROJECT_STATUS[value] || { text: value, color: 'default' }
        return <Tag color={meta.color} style={{ margin: 0 }}>{meta.text}</Tag>
      },
    },
  ]

  return (
    <div className="page-wrap home-dashboard">
      <div className="home-hero home-hero-dashboard">
        <div className="home-hero-main">
          <div className="home-hero-eyebrow">项目交付驾驶舱</div>
          <Title level={3} className="home-hero-title">
            你好，{currentUser?.realName || '同事'} 👋
          </Title>
          <Text className="home-hero-sub">
            今天是 {dayjs().format('YYYY年MM月DD日 dddd')} · 在执行 {summary.activeProjects ?? '—'} 个项目 ·{' '}
            {summary.pendingTasks ?? '—'} 项任务待推进
          </Text>
        </div>
        <div className="home-hero-side">
          <div className="home-hero-side-label">在执行合同额</div>
          <div className="home-hero-side-value">{wan(summary.activeContractAmount)}</div>
          <div className="home-hero-side-note">
            <SafetyCertificateOutlined /> 累计合同 {wan(summary.contractAmount)}
          </div>
        </div>
      </div>

      <Row gutter={16} className="home-stats">
        <Col xs={24} sm={12} xl={6}>
          <KpiCard
            icon={<ProjectOutlined />}
            label="项目总数"
            value={summary.projectTotal}
            foot={
              <>
                在执行 <b>{summary.activeProjects ?? '—'}</b> · 已交付 <b>{summary.completedProjects ?? '—'}</b>
                <span className="home-kpi-rate">交付率 {summary.deliveryRate ?? '—'}%</span>
              </>
            }
            tone="#2f6bff"
          />
        </Col>
        <Col xs={24} sm={12} xl={6}>
          <KpiCard
            icon={<ThunderboltOutlined />}
            label="进行中项目"
            value={summary.inProgressProjects}
            foot={
              <>
                待推进阶段节点，延期 <b className="home-danger-text">{summary.delayedProjects ?? '—'}</b> 个项目
              </>
            }
            tone="#16b364"
          />
        </Col>
        <Col xs={24} sm={12} xl={6}>
          <KpiCard
            icon={<WarningOutlined />}
            label="待办任务"
            value={summary.pendingTasks}
            foot={
              <>
                逾期 <b className="home-danger-text">{summary.overdueTasks ?? '—'}</b> · 7 天内到期{' '}
                <b>{summary.dueSoonTasks ?? '—'}</b>
                <span className="home-kpi-rate">完成率 {summary.completionRate ?? '—'}%</span>
              </>
            }
            tone="#7f56d9"
          />
        </Col>
        <Col xs={24} sm={12} xl={6}>
          <KpiCard
            icon={<ClockCircleOutlined />}
            label="待我审批"
            value={summary.pendingApprovals}
            foot={
              <>
                待审金额 <b>{wan(summary.pendingAmount)}</b> · 未闭环问题{' '}
                <b className="home-danger-text">{summary.openIssues ?? '—'}</b>
              </>
            }
            tone="#f79009"
          />
        </Col>
      </Row>

      <Row gutter={16} className="home-main-row">
        <Col xs={24} xl={16}>
          <Card
            variant="borderless"
            className="home-panel"
            title="重点项目"
            extra={
              <Button type="link" size="small" onClick={() => navigate('/project')}>
                项目列表 <ArrowRightOutlined />
              </Button>
            }
            styles={{ body: { paddingTop: 8 } }}
          >
            <Table
              size="middle"
              rowKey="id"
              loading={loading}
              columns={projectColumns}
              dataSource={projects}
              pagination={false}
              onRow={(row) => ({ onClick: () => navigate(`/project/${row.id}`), style: { cursor: 'pointer' } })}
              locale={{ emptyText: <Empty image={Empty.PRESENTED_IMAGE_SIMPLE} description="暂无在执行项目" /> }}
            />
          </Card>
        </Col>
        <Col xs={24} xl={8}>
          <Card
            variant="borderless"
            className="home-panel home-risk-panel"
            title="风险预警"
            extra={
              <Text type="secondary" className="home-panel-extra">
                {risks.length} 条需关注
              </Text>
            }
          >
            {risks.length ? (
              <div className="home-risk-list">
                {risks.map((risk) => (
                  <div
                    key={risk.key}
                    className="home-risk-item"
                    onClick={() => risk.projectId && navigate(`/project/${risk.projectId}`)}
                  >
                    <div className="home-risk-head">
                      <Tag color={RISK_COLOR[risk.level] || 'default'}>{risk.levelLabel}</Tag>
                      <span className="home-risk-project">{risk.projectCode}</span>
                      <span className="home-risk-note">{risk.note}</span>
                    </div>
                    <div className="home-risk-title" title={risk.title}>
                      {risk.title}
                    </div>
                    <div className="home-risk-sub">{risk.projectName}</div>
                  </div>
                ))}
              </div>
            ) : (
              <Empty image={Empty.PRESENTED_IMAGE_SIMPLE} description="暂无风险" />
            )}
          </Card>
        </Col>
      </Row>

      <Row gutter={16} className="home-bottom-row">
        <Col xs={24} xl={8}>
          <Card
            variant="borderless"
            className="home-panel home-bottom-panel"
            title="任务分布"
            extra={
              <Button type="link" size="small" onClick={() => navigate('/task')}>
                任务管理 <ArrowRightOutlined />
              </Button>
            }
          >
            <ReactECharts option={taskChartOption} style={{ height: 210 }} notMerge lazyUpdate />
            <div className="home-chart-foot">
              <span>
                <WarningOutlined /> 逾期 {summary.overdueTasks ?? '—'} 项
              </span>
              <span>
                <ClockCircleOutlined /> 7 天内到期 {summary.dueSoonTasks ?? '—'} 项
              </span>
            </div>
          </Card>
        </Col>
        <Col xs={24} xl={8}>
          <Card
            variant="borderless"
            className="home-panel home-bottom-panel"
            title="近期节点"
            extra={
              <Button type="link" size="small" onClick={() => navigate('/task')}>
                全部任务 <ArrowRightOutlined />
              </Button>
            }
          >
            {upcoming.length ? (
              <div className="home-upcoming-list">
                {upcoming.map((item) => (
                  <div
                    key={item.id}
                    className="home-upcoming-item"
                    onClick={() => navigate(`/project/${item.projectId}`)}
                  >
                    <div className={`home-date-chip ${item.daysLeft <= 1 ? 'is-urgent' : ''}`}>
                      <b>{dayjs(item.plannedEndAt).format('MM-DD')}</b>
                      <span>{item.dueText}</span>
                    </div>
                    <div className="home-upcoming-body">
                      <div className="home-upcoming-title">{item.taskName}</div>
                      <div className="home-upcoming-sub">
                        {item.projectCode} · {item.ownerName}
                      </div>
                    </div>
                    {item.priority === 'HIGH' ? <Tag color="error">高</Tag> : null}
                  </div>
                ))}
              </div>
            ) : (
              <Empty image={Empty.PRESENTED_IMAGE_SIMPLE} description="近 14 天没有到期任务" />
            )}
          </Card>
        </Col>
        <Col xs={24} xl={8}>
          <Card
            variant="borderless"
            className="home-panel home-bottom-panel"
            title="待我审批"
            extra={
              <Button type="link" size="small" onClick={() => navigate('/approval')}>
                审批中心 <ArrowRightOutlined />
              </Button>
            }
          >
            {canApprove && approvals.length ? (
              <div className="home-approval-list">
                {approvals.map((item) => (
                  <div key={item.key} className="home-approval-item" onClick={() => navigate('/approval')}>
                    <Tag color={item.type === 'COST' ? 'processing' : 'purple'}>{item.typeName}</Tag>
                    <div className="home-approval-body">
                      <div className="home-approval-title">{item.docNo}</div>
                      <div className="home-approval-sub">{item.projectName}</div>
                    </div>
                    <div className="home-approval-amount">{money(item.amount)}</div>
                  </div>
                ))}
              </div>
            ) : (
              <Empty
                image={Empty.PRESENTED_IMAGE_SIMPLE}
                description={canApprove ? '暂无待审批单据' : '当前账号没有审批权限'}
              />
            )}
            {canApprove && approvals.length ? (
              <div className="home-approval-foot">
                <CheckCircleOutlined /> 共 {summary.pendingApprovals} 笔 · 待审金额 {money(summary.pendingAmount)}
              </div>
            ) : null}
          </Card>
        </Col>
      </Row>
    </div>
  )
}
