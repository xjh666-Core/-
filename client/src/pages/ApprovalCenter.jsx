import { useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import {
  App as AntdApp,
  Button,
  Card,
  Col,
  Empty,
  Form,
  Input,
  Modal,
  Popconfirm,
  Row,
  Space,
  Table,
  Tabs,
  Tag,
  Typography,
} from 'antd'
import {
  AuditOutlined,
  CheckCircleOutlined,
  ClockCircleOutlined,
  CloseCircleOutlined,
  FileTextOutlined,
  ReloadOutlined,
  SearchOutlined,
} from '@ant-design/icons'
import dayjs from 'dayjs'
import { fetchApprovalSummary, fetchApprovals } from '@/api/approval'
import { approveCostAnalysis, approveRequisition, rejectCostAnalysis, rejectRequisition } from '@/api/project'

const { Text, Title, Paragraph } = Typography

const COST_STATUS = {
  DRAFT: { text: '草稿', color: 'default' },
  SUBMITTED: { text: '待审批', color: 'processing' },
  APPROVED: { text: '已通过', color: 'success' },
  ORDERED: { text: '已下单', color: 'blue' },
  CANCELLED: { text: '已取消', color: 'default' },
  REJECTED: { text: '已驳回', color: 'error' },
  ARCHIVED: { text: '已归档', color: 'default' },
}

const money = (v) =>
  `${Number(v || 0).toLocaleString('zh-CN', { minimumFractionDigits: 2 })} 元`

const fmt = (v, pattern = 'YYYY-MM-DD HH:mm') => (v ? dayjs(v).format(pattern) : '—')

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

export default function ApprovalCenter() {
  const { message } = AntdApp.useApp()
  const navigate = useNavigate()
  const [rejectForm] = Form.useForm()

  const [tab, setTab] = useState('todo')
  const [list, setList] = useState([])
  const [total, setTotal] = useState(0)
  const [page, setPage] = useState(1)
  const [pageSize, setPageSize] = useState(10)
  const [keyword, setKeyword] = useState('')
  const [query, setQuery] = useState('')
  const [hint, setHint] = useState('')
  const [canApprove, setCanApprove] = useState(false)
  const [summary, setSummary] = useState(null)
  const [loading, setLoading] = useState(false)
  const [saving, setSaving] = useState(false)
  const [rejectTarget, setRejectTarget] = useState(null)

  const load = async () => {
    setLoading(true)
    try {
      const [payload, stats] = await Promise.all([
        fetchApprovals({ tab, page, pageSize, keyword: query }),
        fetchApprovalSummary(),
      ])
      setList(payload.list || [])
      setTotal(payload.total || 0)
      setHint(payload.hint || '')
      setCanApprove(Boolean(payload.canApprove))
      setSummary(stats)
    } catch (e) {
      /* 接口层已提示 */
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    load()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tab, page, pageSize, query])

  const refreshAll = async () => {
    await load()
    window.dispatchEvent(new Event('approval:refresh'))
  }

  const handleApprove = async (row) => {
    try {
      if (row.type === 'PURCHASE') {
        await approveRequisition(row.projectId, row.id)
      } else {
        await approveCostAnalysis(row.projectId, row.id)
      }
      message.success(`已通过 ${row.docNo}`)
      await refreshAll()
    } catch (e) {
      /* 接口层已提示 */
    }
  }

  const submitReject = async () => {
    const values = await rejectForm.validateFields()
    setSaving(true)
    try {
      if (rejectTarget.type === 'PURCHASE') {
        await rejectRequisition(rejectTarget.projectId, rejectTarget.id, values.reason)
      } else {
        await rejectCostAnalysis(rejectTarget.projectId, rejectTarget.id, values.reason)
      }
      message.success(`已驳回 ${rejectTarget.docNo}`)
      setRejectTarget(null)
      rejectForm.resetFields()
      await refreshAll()
    } finally {
      setSaving(false)
    }
  }

  const switchTab = (key) => {
    setTab(key)
    setPage(1)
  }

  const search = (value) => {
    setKeyword(value)
    setQuery(value.trim())
    setPage(1)
  }

  const columns = [
    {
      title: '单据编号',
      dataIndex: 'docNo',
      width: 270,
      render: (v, r) => (
        <div className="ap-doc-cell">
          <Space size={6}>
            <FileTextOutlined style={{ color: '#2f6bff' }} />
            <Text strong>{v}</Text>
            <Tag className="ap-type-tag">{r.type === 'PURCHASE' ? '采购' : 'CA'}</Tag>
          </Space>
          <div className="ap-doc-sub">{r.typeName} · 版本 V{r.version}</div>
        </div>
      ),
    },
    {
      title: '所属项目',
      dataIndex: 'projectName',
      ellipsis: true,
      render: (v, r) => (
        <div className="ap-project-cell">
          <a onClick={() => navigate(`/project/${r.projectId}?tab=${r.type === 'PURCHASE' ? 'material' : 'docs'}`)}>{v || '—'}</a>
          <div className="ap-doc-sub">{r.projectCode}</div>
        </div>
      ),
    },
    {
      title: '金额',
      dataIndex: 'amount',
      width: 140,
      align: 'right',
      render: (v) => <Text strong className="ap-amount">{money(v)}</Text>,
    },
    {
      title: '申请人',
      dataIndex: 'applicant',
      width: 110,
      render: (v) => v?.realName || '—',
    },
    {
      title: '提交时间',
      dataIndex: 'submittedAt',
      width: 150,
      render: (v) => fmt(v),
    },
    tab === 'done'
      ? {
          title: '审批时间',
          dataIndex: 'approvedAt',
          width: 150,
          render: (v) => fmt(v),
        }
      : null,
    {
      title: '状态',
      dataIndex: 'status',
      width: 96,
      render: (v) => <Tag color={COST_STATUS[v]?.color}>{COST_STATUS[v]?.text || v}</Tag>,
    },
    {
      title: '操作',
      key: 'action',
      width: 170,
      render: (_, r) => (
        <Space size={4}>
          <Button size="small" type="link" onClick={() => navigate(`/project/${r.projectId}?tab=docs`)}>
            查看
          </Button>
          {tab === 'todo' && canApprove ? (
            <>
              <Popconfirm title={`确认通过 ${r.docNo}？`} okText="通过" onConfirm={() => handleApprove(r)}>
                <Button size="small" type="primary">
                  通过
                </Button>
              </Popconfirm>
              <Button
                size="small"
                danger
                onClick={() => {
                  rejectForm.resetFields()
                  setRejectTarget(r)
                }}
              >
                驳回
              </Button>
            </>
          ) : null}
        </Space>
      ),
    },
  ].filter(Boolean)

  const pending = summary?.pending ?? 0
  const tabs = [
    { key: 'todo', label: `待我审批（${summary?.tabs?.todo ?? 0}）` },
    { key: 'done', label: `已办（${summary?.tabs?.done ?? 0}）` },
    { key: 'mine', label: `我发起（${summary?.tabs?.mine ?? 0}）` },
  ]

  return (
    <div className="page-wrap ap-page">
      <div className="page-title-block ap-title">
        <div>
          <Title level={4} style={{ margin: 0 }}>
            审批中心
          </Title>
          <Paragraph type="secondary" style={{ margin: '6px 0 0' }}>
            集中处理项目单据审批：已接入 CA 成本分析与采购申请，后续生产通知单、验收单按同一列表扩展
          </Paragraph>
        </div>
        <Button icon={<ReloadOutlined />} onClick={refreshAll}>
          刷新
        </Button>
      </div>

      <Row gutter={16} className="ap-stats">
        <Col xs={12} lg={6}>
          <StatCard
            icon={<ClockCircleOutlined />}
            label="待我审批"
            value={pending}
            extra={`待审批金额 ${money(summary?.pendingAmount)}`}
            tone="#f79009"
          />
        </Col>
        <Col xs={12} lg={6}>
          <StatCard
            icon={<CheckCircleOutlined />}
            label="我已通过"
            value={summary?.approvedMine ?? 0}
            extra="按审批人统计"
            tone="#16b364"
          />
        </Col>
        <Col xs={12} lg={6}>
          <StatCard
            icon={<CloseCircleOutlined />}
            label="我已驳回"
            value={summary?.rejectedMine ?? 0}
            extra="驳回后可修改重提"
            tone="#f04438"
          />
        </Col>
        <Col xs={12} lg={6}>
          <StatCard
            icon={<AuditOutlined />}
            label="平均审批时长"
            value={summary?.avgHours ? `${summary.avgHours} h` : '—'}
            extra="近 60 条已通过单据"
            tone="#7b5cff"
          />
        </Col>
      </Row>

      <Card className="ap-list-card" styles={{ body: { padding: '8px 20px 20px' } }}>
        <Tabs
          activeKey={tab}
          onChange={switchTab}
          items={tabs.map((t) => ({ key: t.key, label: t.label }))}
          tabBarExtraContent={
            <Input
              allowClear
              value={keyword}
              onChange={(e) => setKeyword(e.target.value)}
              onPressEnter={() => search(keyword)}
              onBlur={() => search(keyword)}
              prefix={<SearchOutlined />}
              placeholder="搜单据编号 / 项目名称"
              style={{ width: 240 }}
            />
          }
        />

        <Table
          rowKey="id"
          loading={loading}
          dataSource={list}
          columns={columns}
          scroll={{ x: 1080 }}
          locale={{
            emptyText: (
              <Empty
                image={Empty.PRESENTED_IMAGE_SIMPLE}
                description={
                  tab === 'todo' && !canApprove
                    ? hint || '当前账号没有审批权限'
                    : { todo: '没有待审批单据', done: '还没有审批记录', mine: '还没有发起过单据' }[tab]
                }
              />
            ),
          }}
          pagination={{
            current: page,
            pageSize,
            total,
            showSizeChanger: true,
            showTotal: (t) => `共 ${t} 条`,
            onChange: (p, ps) => {
              setPage(p)
              setPageSize(ps)
            },
          }}
        />
      </Card>

      <Modal
        title={`驳回${rejectTarget?.typeName || '单据'} · ${rejectTarget?.docNo || ''}`}
        open={Boolean(rejectTarget)}
        okText="确认驳回"
        okButtonProps={{ danger: true, loading: saving }}
        onOk={submitReject}
        onCancel={() => {
          setRejectTarget(null)
          rejectForm.resetFields()
        }}
        destroyOnHidden
      >
        <Form form={rejectForm} layout="vertical">
          <Form.Item
            name="reason"
            label="驳回理由"
            rules={[{ required: true, whitespace: true, message: '请填写驳回理由' }]}
          >
            <Input.TextArea rows={3} maxLength={200} showCount placeholder="例如：人工工时估算偏高，请按 100 小时重算" />
          </Form.Item>
        </Form>
      </Modal>
    </div>
  )
}
