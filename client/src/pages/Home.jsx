import { Card, Row, Col, Table, Tag, Progress, List, Typography, Space, Button } from 'antd'
import dayjs from 'dayjs'
import { getUser } from '@/utils/auth'
import {
  ProjectOutlined,
  PlayCircleOutlined,
  ClockCircleOutlined,
  CheckSquareOutlined,
  ArrowUpOutlined,
  ArrowDownOutlined,
} from '@ant-design/icons'

const { Title, Text } = Typography

/** 静态样例数据：接口完成后替换为 /api/home/overview 等接口返回值 */
const stats = [
  { key: 'total', label: '项目总数', value: 48, trend: 12, up: true, icon: ProjectOutlined, color: '#2f6bff' },
  { key: 'running', label: '进行中项目', value: 32, trend: 8, up: true, icon: PlayCircleOutlined, color: '#16b364' },
  { key: 'delay', label: '延期项目', value: 5, trend: 2, up: false, icon: ClockCircleOutlined, color: '#f79009' },
  { key: 'todo', label: '待办任务', value: 18, trend: 6, up: true, icon: CheckSquareOutlined, color: '#7a5af8' },
]

const projectColumns = [
  { title: '项目编号', dataIndex: 'code', width: 150 },
  { title: '项目名称', dataIndex: 'name' },
  { title: '客户名称', dataIndex: 'customer', width: 180 },
  {
    title: '项目状态',
    dataIndex: 'status',
    width: 100,
    render: (v) => <Tag color={v === '延期' ? 'error' : v === '规划中' ? 'default' : 'processing'}>{v}</Tag>,
  },
  { title: '计划交付', dataIndex: 'deliveryDate', width: 120 },
  {
    title: '进度',
    dataIndex: 'progress',
    width: 160,
    render: (v) => <Progress percent={v} size="small" strokeColor="#2f6bff" />,
  },
  { title: '操作', width: 80, render: () => <a>查看</a> },
]

const projectData = [
  { key: 1, code: 'PRJ-202611-001', name: '自动化生产线项目', customer: '某某科技有限公司', status: '进行中', deliveryDate: '2026-12-10', progress: 68 },
  { key: 2, code: 'PRJ-202611-002', name: '智能检测设备项目', customer: '某某制造有限公司', status: '进行中', deliveryDate: '2026-12-15', progress: 72 },
  { key: 3, code: 'PRJ-202611-003', name: '机器人工作站项目', customer: '某某电子有限公司', status: '延期', deliveryDate: '2026-11-30', progress: 45 },
  { key: 4, code: 'PRJ-202611-004', name: '自动包装设备项目', customer: '某某食品有限公司', status: '规划中', deliveryDate: '2026-12-20', progress: 0 },
  { key: 5, code: 'PRJ-202611-005', name: '精密加工设备项目', customer: '某某机械有限公司', status: '进行中', deliveryDate: '2026-12-18', progress: 78 },
]

const risks = [
  { level: '高风险', color: 'error', code: 'PRJ-202611-001', desc: '设备调试可能延期', note: '距离计划结束：3天' },
  { level: '中风险', color: 'warning', code: 'PRJ-202611-003', desc: '物料到货延迟', note: '预计延迟：5天' },
  { level: '提醒', color: 'processing', code: 'PRJ-202611-005', desc: '客户验收待确认', note: '距离截止：2天' },
]

export default function Home() {
  const currentUser = getUser()

  return (
    <div className="page-wrap">
      {/* 顶部欢迎区：后续可替换为设计稿中的工厂横幅图 */}
      <div className="home-hero">
        <Title level={3} style={{ color: '#fff', margin: 0 }}>
          你好，{currentUser?.realName || '同事'} 👋
        </Title>
        <Text style={{ color: 'rgba(255,255,255,0.85)' }}>
          今天是 {dayjs().format('YYYY年MM月DD日')}，祝你工作顺利！
        </Text>
      </div>

      {/* 指标卡片 */}
      <Row gutter={16} className="home-stats">
        {stats.map((s) => (
          <Col xs={24} sm={12} xl={6} key={s.key}>
            <Card bordered={false} className="stat-card">
              <div className="stat-card-inner">
                <div className="stat-icon" style={{ background: `${s.color}14`, color: s.color }}>
                  <s.icon style={{ fontSize: 22 }} />
                </div>
                <div>
                  <div className="stat-label">{s.label}</div>
                  <div className="stat-value">{s.value}</div>
                  <div className={`stat-trend ${s.up ? 'up' : 'down'}`}>
                    {s.up ? <ArrowUpOutlined /> : <ArrowDownOutlined />} {s.trend}%
                  </div>
                </div>
              </div>
            </Card>
          </Col>
        ))}
      </Row>

      {/* 主体区：左侧内容 + 右侧风险预警 */}
      <Row gutter={16} style={{ marginTop: 16 }}>
        <Col xs={24} xl={17}>
          <Card
            title="最新项目"
            bordered={false}
            extra={<a>更多</a>}
            styles={{ body: { paddingTop: 8 } }}
          >
            <Table
              size="middle"
              rowKey="key"
              columns={projectColumns}
              dataSource={projectData}
              pagination={false}
            />
          </Card>
        </Col>

        <Col xs={24} xl={7}>
          <Card title="风险预警" bordered={false} extra={<a>更多</a>}>
            <List
              itemLayout="vertical"
              dataSource={risks}
              split={false}
              renderItem={(item) => (
                <List.Item style={{ padding: '10px 0' }}>
                  <Space direction="vertical" size={2} style={{ width: '100%' }}>
                    <Space>
                      <Tag color={item.color}>{item.level}</Tag>
                      <Text strong>{item.code}</Text>
                    </Space>
                    <Text>{item.desc}</Text>
                    <Text type="secondary" style={{ fontSize: 12 }}>
                      {item.note}
                    </Text>
                  </Space>
                </List.Item>
              )}
            />
          </Card>
        </Col>
      </Row>

      {/* 预留区：进度统计图表 / 待办事项，按设计稿继续补充 */}
      <Row gutter={16} style={{ marginTop: 16 }}>
        <Col xs={24} xl={12}>
          <Card title="项目进度统计" bordered={false} extra={<Button type="link">近6个月</Button>}>
            <div className="chart-placeholder">图表区域（建议使用 echarts-for-react）</div>
          </Card>
        </Col>
        <Col xs={24} xl={12}>
          <Card title="待办事项" bordered={false} extra={<a>更多</a>}>
            <div className="chart-placeholder">待办列表区域</div>
          </Card>
        </Col>
      </Row>
    </div>
  )
}
