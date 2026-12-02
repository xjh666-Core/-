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
  '方案中': { text: '方案中', color: 'processing' },
  '方案': { text: '方案中', color: 'processing' },
  '待工程出图纸下 BOM': { text: '待出图', color: 'warning' },
  '待工程出图纸下BOM': { text: '待出图', color: 'warning' },
  '待料中': { text: '待料中', color: 'warning' },
  '装配中': { text: '装配中', color: 'processing' },
  '调试中': { text: '调试中', color: 'processing' },
  '待出货': { text: '待出货', color: 'orange' },
  '待客户通知出货': { text: '待出货', color: 'orange' },
  '待PO出货': { text: '待出货', color: 'orange' },
  '已出货待入区': { text: '待入区', color: 'cyan' },
  '已出货，待入区': { text: '待入区', color: 'cyan' },
  '已出货': { text: '已出货', color: 'success' },
  '已完成': { text: '已出货', color: 'success' },
  '结束': { text: '已出货', color: 'success' },
  // 英文 Key 兼容
  CONCEPT: { text: '方案中', color: 'processing' },
  PENDING_DRAWING: { text: '待出图', color: 'warning' },
  PENDING_MATERIAL: { text: '待料中', color: 'warning' },
  ASSEMBLING: { text: '装配中', color: 'processing' },
  DEBUGGING: { text: '调试中', color: 'processing' },
  PENDING_SHIPMENT: { text: '待出货', color: 'orange' },
  SHIPPED_PENDING_ENTRY: { text: '待入区', color: 'cyan' },
  SHIPPED: { text: '已出货', color: 'success' },
  COMPLETED: { text: '已出货', color: 'success' },
  CLOSED: { text: '已关闭', color: 'default' },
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
      title: '项目专案',
      dataIndex: 'projectCode',
      fixed: 'left',
      width: 130,
      align: 'center',
      render: (text) => <Text strong>{text}</Text>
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
      width: 150,
      align: 'center',
      render: (value) => {
        const meta = PROJECT_STATUS[value]
        if (meta) {
          return <Tag color={meta.color}>{meta.text}</Tag>
        }
        // 如果不在映射表中，直接显示原始文字（用于兼容 Excel 中的多样化状态）
        return <Tag color="blue">{value}</Tag>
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
        // 处理 Excel 中的“低风险”、“中风险”等文字
        let tagColor = 'success'
        if (value?.includes('高')) tagColor = 'error'
        if (value?.includes('中')) tagColor = 'warning'
        return <Tag color={tagColor}>{value}</Tag>
      },
    },
    {
      title: 'ETA',
      dataIndex: 'eta',
      width: 120,
      align: 'center',
    },
    {
      title: '项目进度',
      dataIndex: 'progress',
      width: 160,
      align: 'center',
      render: (progress, record) => (

        <div className="home-progress-cell" style={{ minWidth: 120 }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 4, fontSize: 12 }}>
            <Text type="secondary" ellipsis title={record.currentStage} style={{ maxWidth: 90 }}>
              {record.currentStage}
            </Text>
            <Text strong>{progress}%</Text>
          </div>
          <Progress
            percent={progress}
            size="small"
            showInfo={false}
            strokeColor={progress >= 100 ? '#16b364' : '#2f6bff'}
            trailColor="#f2f4f7"
            style={{ margin: 0 }}
          />
        </div>
      ),
    },
    {
      title: '操作',
      key: 'action',
      fixed: 'right',
      width: 80,
      align: 'center',
      render: (_, row) => (
        <Button type="link" size="small" onClick={(e) => {
          e.stopPropagation()
          navigate(`/project/${row.id}`)
        }}>
          查看
        </Button>
      ),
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
                进行中 <b>{summary.activeProjects ?? '—'}</b> · 已出货 <b>{summary.completedProjects ?? '—'}</b>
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
            title="随机项目"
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
              scroll={{ x: 1500 }}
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
                      <Tag color={RISK_LEVEL_COLOR[risk.level] || 'default'}>{risk.levelLabel}</Tag>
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
