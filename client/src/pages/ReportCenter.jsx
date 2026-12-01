import { useEffect, useMemo, useState } from 'react'
import { App as AntdApp, Button, Empty, Spin } from 'antd'
import { PrinterOutlined, ReloadOutlined } from '@ant-design/icons'
import ReactECharts from 'echarts-for-react'
import { fetchReportOverview } from '@/api/reports'

const REPORTS = [
  { key: 'executive', no: '01', title: '经营总览', subtitle: '资金流 / 项目组合' },
  { key: 'portfolio', no: '02', title: '项目台账', subtitle: '12 个项目全量' },
  { key: 'delivery', no: '03', title: '交付履约', subtitle: '出货 / 报关 / 签收' },
  { key: 'quality', no: '04', title: '质量报表', subtitle: 'IQC / OQC / 验收' },
  { key: 'workload', no: '05', title: '任务负荷', subtitle: '完成 / 逾期 / 人员' },
]

const STATUS_META = {
  IN_PROGRESS: { label: '执行中', tone: 'teal' },
  DELAYED: { label: '延期', tone: 'amber' },
  COMPLETED: { label: '已交付', tone: 'green' },
  CLOSED: { label: '已结项', tone: 'ink' },
}
const DELIVERY_META = {
  NOT_STARTED: { label: '未启动', tone: 'muted' },
  PREPARING: { label: '待出货', tone: 'amber' },
  CUSTOMS: { label: '报关中', tone: 'amber' },
  SIGNING: { label: '待签收', tone: 'teal' },
  CLOSED: { label: '已闭环', tone: 'green' },
  AFTER_SALES: { label: '售后处理', tone: 'red' },
  CANCELLED: { label: '已取消', tone: 'muted' },
}
const CUSTOMS_META = {
  DRAFT: { label: '草稿', tone: 'muted' },
  SUBMITTED: { label: '已申报', tone: 'amber' },
  RELEASED: { label: '已放行', tone: 'green' },
  EXEMPT: { label: '免报关', tone: 'teal' },
  CANCELLED: { label: '已取消', tone: 'muted' },
}
const ACCEPTANCE_META = {
  PENDING: { label: '待签收', tone: 'amber' },
  ACCEPTED: { label: '已签收', tone: 'green' },
  CONDITIONAL: { label: '有条件接收', tone: 'amber' },
  REJECTED: { label: '拒收', tone: 'red' },
}
const QUALITY_META = {
  PASS: { label: '合格', tone: 'green' },
  PENDING: { label: '待判', tone: 'amber' },
  FAIL: { label: '异常', tone: 'red' },
  NONE: { label: '未覆盖', tone: 'muted' },
}
const HEALTH_META = {
  HEALTHY: { label: '平稳', tone: 'green' },
  WATCH: { label: '关注', tone: 'amber' },
  RISK: { label: '预警', tone: 'red' },
}

function fmtDate(value) {
  if (!value) return '—'
  return String(value).slice(0, 10)
}

function fmtTime(value) {
  if (!value) return '—'
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return '—'
  const pad = (number) => String(number).padStart(2, '0')
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())} ${pad(date.getHours())}:${pad(date.getMinutes())}`
}

function money(value, digits = 1) {
  const wan = Number(value || 0) / 10000
  return `¥${wan.toLocaleString('zh-CN', { minimumFractionDigits: digits, maximumFractionDigits: digits })} 万`
}

function percent(value, fallback = '—') {
  return Number(value) ? `${Number(value).toFixed(1)}%` : fallback
}

function shortCode(value) {
  const parts = String(value || '').split('-')
  return parts.length > 2 ? `${parts[parts.length - 3]}-${parts[parts.length - 2]}-${parts[parts.length - 1]}` : value
}

function statusPill(meta) {
  if (!meta) return <span className="report-state tone-muted">—</span>
  return <span className={`report-state tone-${meta.tone}`}>{meta.label}</span>
}

function progressMark(value) {
  const progress = Number(value || 0)
  return (
    <span className="report-progress">
      <span className="report-progress-track">
        <i style={{ width: `${progress}%` }} />
      </span>
      <em>{progress}%</em>
    </span>
  )
}

function reportPeriod(value) {
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return '—'
  return `${date.getFullYear()} / ${String(date.getMonth() + 1).padStart(2, '0')}`
}

function SheetHead({ item, summary, active, period }) {
  const noteMap = {
    executive: '合同、开票、回款与项目组合',
    portfolio: '全量项目执行状态与经营健康度',
    delivery: '从出货到签收的交付履约记录',
    quality: '检验批次、验收覆盖与遗留问题',
    workload: '任务完成节奏与责任人负荷',
  }
  return (
    <div className="report-sheet-head">
      <div className="report-sheet-number">{item.no}</div>
      <div className="report-sheet-title">
        <span className="report-sheet-eyebrow">MANAGEMENT REPORT / {active === 'executive' ? 'MONTHLY' : 'OPERATIONS'}</span>
        <h2>{item.title}</h2>
        <p>{noteMap[item.key]}</p>
      </div>
      <div className="report-sheet-meta">
        <span>报告期</span>
        <strong>{period}</strong>
        <em>覆盖 {summary?.projectTotal ?? '—'} 个项目</em>
      </div>
    </div>
  )
}

function StatusMark({ kind, value }) {
  const meta =
    kind === 'project'
      ? STATUS_META[value]
      : kind === 'delivery'
        ? DELIVERY_META[value]
        : kind === 'customs'
          ? CUSTOMS_META[value]
          : kind === 'acceptance'
            ? ACCEPTANCE_META[value]
            : kind === 'quality'
              ? QUALITY_META[value]
              : HEALTH_META[value]
  return statusPill(meta)
}

export default function ReportCenter() {
  const { message } = AntdApp.useApp()
  const [data, setData] = useState(null)
  const [loading, setLoading] = useState(true)
  const [active, setActive] = useState('executive')

  const load = async (silent = false) => {
    if (!silent) setLoading(true)
    try {
      const result = await fetchReportOverview()
      setData(result)
    } catch (error) {
      message.error(error?.message || '报表数据加载失败')
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    load()
  }, [])

  const summary = data?.summary
  const period = reportPeriod(data?.generatedAt)
  const periodNo = period.replace(' / ', '-')
  const current = REPORTS.find((item) => item.key === active) || REPORTS[0]
  const activeProjects = useMemo(
    () =>
      (data?.projects || [])
        .filter((project) => project.statusGroup !== 'COMPLETED' && project.statusGroup !== 'CLOSED')
        .sort((a, b) => String(a.plannedDeliveryDate || '9999').localeCompare(String(b.plannedDeliveryDate || '9999'))),
    [data],
  )

  const trendOption = useMemo(() => {
    if (!data?.financeTrend) return {}
    const labels = data.financeTrend.map((item) => `${Number(item.month.slice(5, 7))} 月`)
    return {
      animationDuration: 600,
      color: ['#c2410c', '#0f766e'],
      grid: { left: 16, right: 22, top: 42, bottom: 28, containLabel: true },
      legend: {
        right: 2,
        top: 0,
        itemWidth: 14,
        itemHeight: 8,
        textStyle: { color: '#5b675f', fontSize: 11 },
        data: ['开票额', '回款额'],
      },
      tooltip: {
        trigger: 'axis',
        backgroundColor: '#17251f',
        borderWidth: 0,
        textStyle: { color: '#fff' },
        axisPointer: { type: 'shadow', shadowStyle: { color: 'rgba(36,53,46,.06)' } },
        formatter: (params) =>
          `<div style="font-size:11px;opacity:.72;margin-bottom:4px">${params[0]?.axisValue || ''}</div>` +
          params
            .map(
              (item) =>
                `<div style="display:flex;justify-content:space-between;gap:22px;font-size:12px;line-height:22px"><span>${item.marker}${item.seriesName}</span><b>${money(item.value, 1)}</b></div>`,
            )
            .join(''),
      },
      xAxis: {
        type: 'category',
        data: labels,
        axisLine: { lineStyle: { color: '#bdb7a9' } },
        axisTick: { show: false },
        axisLabel: { color: '#5b675f', fontSize: 11 },
      },
      yAxis: {
        type: 'value',
        splitLine: { lineStyle: { color: '#e5e0d5', type: 'dashed' } },
        axisLabel: {
          color: '#8a928c',
          fontSize: 10,
          formatter: (value) => `${Math.round(Number(value) / 10000)}万`,
        },
      },
      series: [
        {
          name: '开票额',
          type: 'bar',
          barWidth: 18,
          data: data.financeTrend.map((item) => item.invoiceAmount),
          itemStyle: { color: '#c2410c', borderRadius: [0, 0, 0, 0] },
        },
        {
          name: '回款额',
          type: 'line',
          data: data.financeTrend.map((item) => item.receiptAmount),
          symbol: 'circle',
          symbolSize: 7,
          lineStyle: { width: 2, color: '#0f766e' },
          itemStyle: { color: '#0f766e', borderColor: '#fffdf7', borderWidth: 2 },
        },
      ],
    }
  }, [data])

  if (loading && !data) {
    return (
      <div className="page-wrap report-center">
        <div className="report-loading">
          <Spin size="large" />
          <span>正在编排经营报表…</span>
        </div>
      </div>
    )
  }

  if (!data) {
    return (
      <div className="page-wrap report-center">
        <div className="report-loading">
          <Empty description="报表数据加载失败" />
          <Button icon={<ReloadOutlined />} onClick={load}>
            重新加载
          </Button>
        </div>
      </div>
    )
  }

  const number = (value) => Number(value || 0).toLocaleString('zh-CN')
  const totalProject = summary.projectTotal || 1

  return (
    <div className="page-wrap report-center">
      <header className="report-masthead">
        <div className="report-masthead-rule">
          <span>PROJECT DELIVERY / MANAGEMENT REPORT</span>
          <span>NO. {periodNo} · INTERNAL</span>
        </div>
        <div className="report-masthead-main">
          <div className="report-masthead-copy">
            <span className="report-masthead-kicker">经营 · 交付 · 质量 · 任务</span>
            <h1>报表中心</h1>
            <p>把跨项目数据收束成可阅读的经营报表：先看资金与组合，再看项目台账、交付履约、质量闸门和任务负荷。</p>
          </div>
          <div className="report-masthead-actions">
            <div className="report-asof">
              <span>DATA CUT</span>
              <strong>{fmtTime(data.generatedAt)}</strong>
              <em>数据来自 MySQL</em>
            </div>
            <div className="report-actions">
              <Button type="text" icon={<PrinterOutlined />} onClick={() => window.print()}>
                打印当前报表
              </Button>
              <Button type="text" icon={<ReloadOutlined />} loading={loading} onClick={() => load(true)}>
                刷新
              </Button>
            </div>
          </div>
        </div>
        <div className="report-summary-strip">
          <div className="report-strip-item">
            <span>合同总额</span>
            <strong>{money(summary.contractAmount)}</strong>
            <em>在执行 {summary.activeProjects} 个项目</em>
          </div>
          <div className="report-strip-item">
            <span>已回款</span>
            <strong>{money(summary.receivedAmount)}</strong>
            <em>回款率 {summary.collectionRate}%</em>
          </div>
          <div className="report-strip-item">
            <span>应收账款</span>
            <strong>{money(summary.receivableAmount)}</strong>
            <em>已开票 {money(summary.issuedAmount)}</em>
          </div>
          <div className="report-strip-item">
            <span>交付闭环</span>
            <strong>{number(summary.closedDelivery)} <small>单</small></strong>
            <em>已签收 {summary.acceptanceSigned} / {summary.acceptanceTotal}</em>
          </div>
          <div className="report-strip-item">
            <span>任务逾期</span>
            <strong className={summary.taskOverdue ? 'is-risk' : ''}>{number(summary.taskOverdue)} <small>条</small></strong>
            <em>完成率 {summary.taskCompletionRate}%</em>
          </div>
        </div>
      </header>

      <div className="report-body">
        <aside className="report-index">
          <div className="report-index-head">
            <span>报告目录</span>
            <em>05</em>
          </div>
          {REPORTS.map((item) => {
            const count =
              item.key === 'portfolio'
                ? summary.projectTotal
                : item.key === 'delivery'
                  ? summary.shipmentTotal
                  : item.key === 'quality'
                    ? summary.incomingTotal + summary.oqcTotal
                    : item.key === 'workload'
                      ? summary.taskTotal
                      : null
            return (
              <button
                key={item.key}
                type="button"
                className={`report-index-item ${active === item.key ? 'is-active' : ''}`}
                onClick={() => setActive(item.key)}
              >
                <span className="report-index-no">{item.no}</span>
                <span className="report-index-copy">
                  <strong>{item.title}</strong>
                  <em>{item.subtitle}</em>
                </span>
                {count != null ? <span className="report-index-count">{count}</span> : <span className="report-index-arrow">→</span>}
              </button>
            )
          })}
          <div className="report-index-foot">
            <span>口径说明</span>
            <p>只读报表，不写入业务单据；金额按项目合同与已确认状态汇总。</p>
          </div>
        </aside>

        <main className="report-paper">
          <article className="report-sheet">
            <SheetHead item={current} summary={summary} active={active} period={period} />

            {active === 'executive' ? (
              <>
                <div className="report-executive-grid">
                  <section className="report-chart-panel">
                    <div className="report-block-head">
                      <div>
                        <span>01 / CASH FLOW</span>
                        <h3>开票与回款节奏</h3>
                      </div>
                      <em>按月 · 单位万元</em>
                    </div>
                    <ReactECharts option={trendOption} style={{ height: 252 }} notMerge lazyUpdate />
                    <div className="report-chart-foot">
                      <span><i className="dot amber" />开票额</span>
                      <span><i className="dot teal" />回款额</span>
                      <em>9 月回款与开票持平，10–11 月回款继续增长</em>
                    </div>
                  </section>

                  <section className="report-figure-panel">
                    <div className="report-block-head">
                      <div>
                        <span>02 / KEY FIGURES</span>
                        <h3>经营刻度</h3>
                      </div>
                      <em>截至本报告期</em>
                    </div>
                    <div className="report-figure-list">
                      <div className="report-figure">
                        <span>开票覆盖率</span>
                        <strong>{summary.invoiceRate}%</strong>
                        <em>{money(summary.issuedAmount)} / {money(summary.contractAmount)}</em>
                      </div>
                      <div className="report-figure">
                        <span>回款完成率</span>
                        <strong>{summary.collectionRate}%</strong>
                        <em>{money(summary.receivedAmount)} 已到账</em>
                      </div>
                      <div className="report-figure">
                        <span>已批 CA 成本</span>
                        <strong>{money(summary.costAmount)}</strong>
                        <em>含待批版本，按项目最新 CA 汇总</em>
                      </div>
                      <div className="report-figure">
                        <span>采购执行额</span>
                        <strong>{money(summary.purchaseAmount)}</strong>
                        <em>不含已取消采购订单</em>
                      </div>
                      <div className="report-figure report-figure--wide">
                        <span>待开票金额</span>
                        <strong>{money(summary.draftInvoiceAmount)}</strong>
                        <em>草稿发票尚未计入已开票口径</em>
                      </div>
                    </div>
                  </section>
                </div>

                <section className="report-band">
                  <div className="report-band-head">
                    <div>
                      <span>03 / PORTFOLIO MIX</span>
                      <h3>项目组合</h3>
                    </div>
                    <em>{summary.projectTotal} 个项目 · 在执行 {summary.activeProjects} · 延期 {summary.delayedProjects}</em>
                  </div>
                  <div className="report-band-track">
                    {data.statusMix.map((item) => (
                      <span
                        key={item.key}
                        style={{ width: `${(item.count / totalProject) * 100}%`, background: item.color }}
                        title={`${item.label} ${item.count} 个`}
                      />
                    ))}
                  </div>
                  <div className="report-band-legend">
                    {data.statusMix.map((item) => (
                      <span key={item.key}>
                        <i style={{ background: item.color }} />
                        {item.label}
                        <strong>{item.count}</strong>
                      </span>
                    ))}
                  </div>
                </section>

                <section className="report-table-section">
                  <div className="report-table-head">
                    <div>
                      <span>04 / ACTIVE PROJECTS</span>
                      <h3>在执行项目</h3>
                    </div>
                    <em>按计划交付日期排序 · 共 {activeProjects.length} 项</em>
                  </div>
                  <div className="report-table-scroll">
                    <table className="report-table">
                      <thead>
                        <tr>
                          <th>项目 / 客户</th>
                          <th>项目经理</th>
                          <th>阶段</th>
                          <th>进度</th>
                          <th className="is-right">合同额</th>
                          <th className="is-right">已回款</th>
                          <th className="is-center">任务</th>
                          <th>经营信号</th>
                        </tr>
                      </thead>
                      <tbody>
                        {activeProjects.map((project) => (
                          <tr key={project.id}>
                            <td>
                              <div className="report-project-cell">
                                <strong>{project.projectName}</strong>
                                <span>{project.projectCode} · {project.customerName}</span>
                              </div>
                            </td>
                            <td>{project.managerName}</td>
                            <td>
                              <div className="report-stage-cell">
                                <strong>{project.currentStage}</strong>
                                <span>{fmtDate(project.plannedDeliveryDate)} 交付</span>
                              </div>
                            </td>
                            <td>{progressMark(project.progress)}</td>
                            <td className="is-right is-money">{money(project.contractAmount)}</td>
                            <td className="is-right">
                              <div className="report-money-cell">
                                <strong>{money(project.receivedAmount)}</strong>
                                <span>{project.collectionRate}% 已回</span>
                              </div>
                            </td>
                            <td className="is-center">
                              <span className={project.taskOverdue ? 'report-task-count is-risk' : 'report-task-count'}>
                                {project.taskCompleted}/{project.taskTotal}
                              </span>
                              {project.taskOverdue ? <em className="report-cell-note">{project.taskOverdue} 条逾期</em> : null}
                            </td>
                            <td>{statusPill(HEALTH_META[project.health])}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </section>
              </>
            ) : null}

            {active === 'portfolio' ? (
              <>
                <div className="report-portfolio-summary">
                  <div><span>全部项目</span><strong>{summary.projectTotal}</strong><em>覆盖全部客户</em></div>
                  <div><span>在执行</span><strong>{summary.activeProjects}</strong><em>含草稿与待启动</em></div>
                  <div><span>延期</span><strong className="is-risk">{summary.delayedProjects}</strong><em>需重点跟进</em></div>
                  <div><span>已交付 / 结项</span><strong>{summary.completedProjects}</strong><em>交付闭环完成</em></div>
                </div>

                <section className="report-table-section report-table-section--flush">
                  <div className="report-table-head">
                    <div>
                      <span>PROJECT LEDGER</span>
                      <h3>全量项目台账</h3>
                    </div>
                    <em>金额为合同额与已回款 · 任务为已完成 / 总数</em>
                  </div>
                  <div className="report-table-scroll">
                    <table className="report-table report-table--dense">
                      <thead>
                        <tr>
                          <th>项目 / 客户</th>
                          <th>经理</th>
                          <th>状态</th>
                          <th>阶段 / 进度</th>
                          <th>计划交付</th>
                          <th className="is-right">合同额</th>
                          <th className="is-right">已回款</th>
                          <th className="is-center">任务</th>
                          <th>风险</th>
                        </tr>
                      </thead>
                      <tbody>
                        {data.projects.map((project) => (
                          <tr key={project.id}>
                            <td>
                              <div className="report-project-cell">
                                <strong>{project.projectName}</strong>
                                <span>{project.projectCode} · {project.customerName}</span>
                              </div>
                            </td>
                            <td>{project.managerName}</td>
                            <td>{statusPill(STATUS_META[project.statusGroup])}</td>
                            <td>
                              <div className="report-stage-cell">
                                <strong>{project.currentStage}</strong>
                                {progressMark(project.progress)}
                              </div>
                            </td>
                            <td>{fmtDate(project.plannedDeliveryDate)}</td>
                            <td className="is-right is-money">{money(project.contractAmount)}</td>
                            <td className="is-right">
                              <div className="report-money-cell">
                                <strong>{money(project.receivedAmount)}</strong>
                                <span>{project.collectionRate}% 已回</span>
                              </div>
                            </td>
                            <td className="is-center">
                              <span className={project.taskOverdue ? 'report-task-count is-risk' : 'report-task-count'}>
                                {project.taskCompleted}/{project.taskTotal}
                              </span>
                            </td>
                            <td>{statusPill(HEALTH_META[project.health])}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </section>
              </>
            ) : null}

            {active === 'delivery' ? (
              <>
                <div className="report-delivery-layout">
                  <section className="report-milestone-panel">
                    <div className="report-block-head">
                      <div>
                        <span>DELIVERY LADDER</span>
                        <h3>交付履约阶梯</h3>
                      </div>
                      <em>出货 → 报关 → 签收 → 闭环</em>
                    </div>
                    <div className="report-milestones">
                      {data.deliveryMilestones.map((item, index) => (
                        <div className="report-milestone" key={item.key}>
                          <div className="report-milestone-no">{String(index + 1).padStart(2, '0')}</div>
                          <div className="report-milestone-main">
                            <div className="report-milestone-label">
                              <strong>{item.label}</strong>
                              <span>{item.note}</span>
                            </div>
                            <div className="report-milestone-track">
                              <i style={{ width: `${item.total ? (item.value / item.total) * 100 : 0}%` }} />
                            </div>
                          </div>
                          <div className="report-milestone-value">
                            <strong>{item.value}</strong>
                            <span>/ {item.total}</span>
                          </div>
                        </div>
                      ))}
                    </div>
                  </section>

                  <section className="report-delivery-side">
                    <div className="report-block-head">
                      <div>
                        <span>CONTRACT CLOSURE</span>
                        <h3>交付口径</h3>
                      </div>
                    </div>
                    <div className="report-delivery-note">
                      <p>交付阶段由出货单状态、报关放行状态与客户签收状态联合推导；任一节点缺失都停留在当前阶段。</p>
                      <dl>
                        <div><dt>待出货</dt><dd>{data.shipments.filter((item) => item.deliveryStage === 'PREPARING').length}</dd></div>
                        <div><dt>待签收</dt><dd>{data.shipments.filter((item) => item.deliveryStage === 'SIGNING').length}</dd></div>
                        <div><dt>已闭环</dt><dd>{summary.closedDelivery}</dd></div>
                        <div><dt>签收率</dt><dd>{percent((summary.acceptanceSigned / summary.acceptanceTotal) * 100)}</dd></div>
                      </dl>
                    </div>
                  </section>
                </div>

                <section className="report-table-section">
                  <div className="report-table-head">
                    <div>
                      <span>SHIPMENT REGISTER</span>
                      <h3>出货批次登记</h3>
                    </div>
                    <em>共 {summary.shipmentTotal} 单 · 已出货 {summary.shipmentShipped}</em>
                  </div>
                  <div className="report-table-scroll">
                    <table className="report-table">
                      <thead>
                        <tr>
                          <th>出货单</th>
                          <th>项目</th>
                          <th>交付阶段</th>
                          <th>报关</th>
                          <th>客户签收</th>
                          <th>ETD / 实出</th>
                          <th className="is-right">件数 / 毛重</th>
                        </tr>
                      </thead>
                      <tbody>
                        {data.shipments.map((item) => (
                          <tr key={item.id}>
                            <td><span className="report-code">{shortCode(item.shipmentCode)}</span></td>
                            <td>
                              <div className="report-project-cell">
                                <strong>{item.projectName}</strong>
                                <span>{item.projectCode}</span>
                              </div>
                            </td>
                            <td>{statusPill(DELIVERY_META[item.deliveryStage])}</td>
                            <td>{statusPill(CUSTOMS_META[item.customsStatus] || { label: '未建单', tone: 'muted' })}</td>
                            <td>{statusPill(ACCEPTANCE_META[item.acceptanceStatus] || { label: '未生成', tone: 'muted' })}</td>
                            <td>
                              <div className="report-date-cell">
                                <span>{fmtDate(item.etd)}</span>
                                <em>{item.shipDate ? fmtDate(item.shipDate) : '待出货'}</em>
                              </div>
                            </td>
                            <td className="is-right">
                              <div className="report-money-cell">
                                <strong>{item.packageCount} 件</strong>
                                <span>{Number(item.grossWeight || 0).toLocaleString('zh-CN')} kg</span>
                              </div>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </section>
              </>
            ) : null}

            {active === 'quality' ? (
              <>
                <div className="report-quality-hero">
                  <div className="report-quality-score">
                    <span>已判检验合格率</span>
                    <strong>{summary.qualityPassRate}<small>%</small></strong>
                    <em>已判 {summary.judgedQuality} 批 · NG 数量 0</em>
                  </div>
                  <div className="report-quality-triptych">
                    <div>
                      <span>来料 IQC</span>
                      <strong>{summary.incomingTotal}<small> 批</small></strong>
                      <em>合格 {summary.incomingPassed} · 待检 {summary.incomingPending}</em>
                    </div>
                    <div>
                      <span>出货 OQC</span>
                      <strong>{summary.oqcTotal}<small> 批</small></strong>
                      <em>合格 {summary.oqcPassed} · 待检 {summary.oqcPending}</em>
                    </div>
                    <div>
                      <span>正式验收</span>
                      <strong>{summary.batchTotal}<small> 批</small></strong>
                      <em>通过 {summary.batchPassed} · 待验收 {summary.batchPending}</em>
                    </div>
                  </div>
                </div>

                <div className="report-quality-bars">
                  {[
                    { label: '来料检验', value: summary.incomingPassed, total: summary.incomingTotal, note: `待检 ${summary.incomingPending}` },
                    { label: '出货检验', value: summary.oqcPassed, total: summary.oqcTotal, note: `待检 ${summary.oqcPending}` },
                    { label: '验收批次', value: summary.batchPassed, total: summary.batchTotal, note: `待验收 ${summary.batchPending}` },
                  ].map((item) => (
                    <div className="report-quality-bar" key={item.label}>
                      <span>{item.label}</span>
                      <div className="report-quality-bar-track">
                        <i style={{ width: `${item.total ? (item.value / item.total) * 100 : 0}%` }} />
                      </div>
                      <strong>{item.value}/{item.total}</strong>
                      <em>{item.note}</em>
                    </div>
                  ))}
                </div>

                <section className="report-table-section">
                  <div className="report-table-head">
                    <div>
                      <span>QUALITY BY PROJECT</span>
                      <h3>项目质量覆盖</h3>
                    </div>
                    <em>IQC + OQC 已判合格率 · 验收批次单列</em>
                  </div>
                  <div className="report-table-scroll">
                    <table className="report-table report-table--dense">
                      <thead>
                        <tr>
                          <th>项目</th>
                          <th className="is-center">IQC</th>
                          <th className="is-center">OQC</th>
                          <th className="is-center">验收批次</th>
                          <th className="is-right">检验数量</th>
                          <th className="is-center">合格率</th>
                          <th>质量状态</th>
                        </tr>
                      </thead>
                      <tbody>
                        {data.projects.map((project) => (
                          <tr key={project.id}>
                            <td>
                              <div className="report-project-cell">
                                <strong>{project.projectName}</strong>
                                <span>{project.projectCode} · {project.qualityStatus === 'NONE' ? '尚未覆盖' : '已纳入质量档案'}</span>
                              </div>
                            </td>
                            <td className="is-center">{project.incomingTotal} 批</td>
                            <td className="is-center">{project.oqcTotal} 批</td>
                            <td className="is-center">{project.batchTotal} 批</td>
                            <td className="is-right">
                              <div className="report-money-cell">
                                <strong>{project.incomingQty + project.oqcQty}</strong>
                                <span>NG {project.incomingNgQty + project.oqcNgQty}</span>
                              </div>
                            </td>
                            <td className="is-center">
                              <span className={project.qualityStatus === 'FAIL' ? 'report-rate is-risk' : 'report-rate'}>
                                {project.qualityStatus === 'NONE' ? '—' : `${project.qualityPassRate}%`}
                              </span>
                            </td>
                            <td>{statusPill(QUALITY_META[project.qualityStatus])}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </section>
              </>
            ) : null}

            {active === 'workload' ? (
              <>
                <div className="report-workload-layout">
                  <div className="report-workload-lead">
                    <span className="report-workload-kicker">TASK EXECUTION</span>
                    <strong>{summary.taskCompletionRate}<small>%</small></strong>
                    <p>任务完成率 · {summary.taskCompleted} / {summary.taskTotal} 条已完成</p>
                    <div className="report-workload-flags">
                      <div><span>进行中</span><strong>{summary.taskInProgress}</strong></div>
                      <div><span>未开始</span><strong>{summary.taskNotStarted}</strong></div>
                      <div className={summary.taskOverdue ? 'is-risk' : ''}><span>逾期</span><strong>{summary.taskOverdue}</strong></div>
                    </div>
                  </div>
                  <div className="report-owner-list">
                    <div className="report-block-head">
                      <div>
                        <span>OWNER LOAD</span>
                        <h3>责任人负荷</h3>
                      </div>
                      <em>按任务总数排序</em>
                    </div>
                    {data.owners.map((owner) => (
                      <div className="report-owner-row" key={owner.name}>
                        <div className="report-owner-name">
                          <strong>{owner.name}</strong>
                          <span>{owner.total} 条 · 完成 {owner.completed}</span>
                        </div>
                        <div className="report-owner-track">
                          <i className="done" style={{ width: `${(owner.completed / owner.total) * 100}%` }} />
                          <i className="doing" style={{ width: `${(owner.inProgress / owner.total) * 100}%` }} />
                          <i className="todo" style={{ width: `${(owner.notStarted / owner.total) * 100}%` }} />
                        </div>
                        <div className="report-owner-value">
                          <strong>{owner.completionRate}%</strong>
                          <em>{owner.overdue ? `${owner.overdue} 条逾期` : '无逾期'}</em>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>

                <section className="report-table-section">
                  <div className="report-table-head">
                    <div>
                      <span>PROJECT EXECUTION</span>
                      <h3>项目任务矩阵</h3>
                    </div>
                    <em>共 {summary.taskTotal} 条任务 · 逾期 {summary.taskOverdue} 条</em>
                  </div>
                  <div className="report-table-scroll">
                    <table className="report-table report-table--dense">
                      <thead>
                        <tr>
                          <th>项目</th>
                          <th className="is-center">总数</th>
                          <th className="is-center">完成</th>
                          <th className="is-center">进行中</th>
                          <th className="is-center">未开始</th>
                          <th className="is-center">逾期</th>
                          <th>完成度</th>
                        </tr>
                      </thead>
                      <tbody>
                        {data.projects.map((project) => (
                          <tr key={project.id}>
                            <td>
                              <div className="report-project-cell">
                                <strong>{project.projectName}</strong>
                                <span>{project.projectCode} · {project.managerName}</span>
                              </div>
                            </td>
                            <td className="is-center">{project.taskTotal}</td>
                            <td className="is-center">{project.taskCompleted}</td>
                            <td className="is-center">{project.taskInProgress}</td>
                            <td className="is-center">{project.taskNotStarted}</td>
                            <td className="is-center">
                              <span className={project.taskOverdue ? 'report-rate is-risk' : 'report-rate'}>
                                {project.taskOverdue}
                              </span>
                            </td>
                            <td>{progressMark(project.taskCompletionRate)}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </section>
              </>
            ) : null}

            <footer className="report-sheet-foot">
              <span>PROJECT DELIVERY MANAGEMENT SYSTEM · REPORT CENTER</span>
              <em>只读报表 · 数据截至 {fmtTime(data.generatedAt)}</em>
            </footer>
          </article>
        </main>
      </div>
    </div>
  )
}
