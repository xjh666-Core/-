import { useEffect, useMemo, useState } from 'react'
import { App as AntdApp, Button, Empty, Spin } from 'antd'
import {
  ApartmentOutlined,
  ArrowRightOutlined,
  IdcardOutlined,
  MailOutlined,
  PhoneOutlined,
  SafetyCertificateOutlined,
  SettingOutlined,
} from '@ant-design/icons'
import { useNavigate } from 'react-router-dom'
import { fetchOrganization, fetchProfile } from '@/api/auth'
import OrganizationDrawer from '@/components/OrganizationDrawer'
import { setAuth } from '@/utils/auth'

const USER_TYPE = {
  INTERNAL: '内部员工',
  CUSTOMER: '客户账号',
}

function fmtDate(value, withTime = false) {
  if (!value) return '未登记'
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return '未登记'
  const pad = (number) => String(number).padStart(2, '0')
  const text = `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`
  return withTime ? `${text} ${pad(date.getHours())}:${pad(date.getMinutes())}` : text
}

function roleNames(user) {
  const names = (user?.roles || []).map((role) => role.roleName).filter(Boolean)
  return names.length ? names : ['未分配角色']
}

export default function Profile() {
  const navigate = useNavigate()
  const { message } = AntdApp.useApp()
  const [account, setAccount] = useState(null)
  const [permissions, setPermissions] = useState([])
  const [loading, setLoading] = useState(true)
  const [organization, setOrganization] = useState(null)
  const [orgOpen, setOrgOpen] = useState(false)
  const [orgLoading, setOrgLoading] = useState(false)

  useEffect(() => {
    let alive = true
    fetchProfile()
      .then((data) => {
        if (!alive) return
        setAccount(data.user)
        setPermissions(data.permissions || [])
        setAuth(data)
      })
      .catch((error) => message.error(error?.message || '个人信息加载失败'))
      .finally(() => {
        if (alive) setLoading(false)
      })
    return () => {
      alive = false
    }
  }, [])

  const identity = useMemo(() => {
    if (!account) return null
    const name = account.realName || account.username || '未登录'
    return {
      name,
      initial: name.slice(0, 1),
      position: account.positionName || account.roles?.[0]?.roleName || '岗位未配置',
      department: account.departmentName || '组织未配置',
      roles: roleNames(account),
    }
  }, [account])

  const entries = useMemo(
    () =>
      [
        { key: 'task', no: '01', title: '任务管理', desc: '查看我负责的任务与进度', path: '/task', permission: 'menu:task' },
        { key: 'approval', no: '02', title: '审批中心', desc: '处理待我审批的单据', path: '/approval', permission: 'menu:approval' },
        { key: 'project', no: '03', title: '项目管理', desc: '进入项目列表与项目详情', path: '/project', permission: 'menu:project' },
        { key: 'report', no: '04', title: '报表中心', desc: '查看跨项目经营报表', path: '/report', permission: 'menu:report' },
      ].filter((item) => permissions.includes(item.permission)),
    [permissions],
  )

  const openOrganization = () => {
    setOrgOpen(true)
    if (organization || orgLoading) return

    setOrgLoading(true)
    fetchOrganization()
      .then((data) => setOrganization(data))
      .catch((error) => {
        setOrgOpen(false)
        message.error(error?.message || '组织架构加载失败')
      })
      .finally(() => setOrgLoading(false))
  }

  if (loading) {
    return (
      <div className="page-wrap profile-page">
        <div className="profile-loading">
          <Spin size="large" />
          <span>正在加载个人档案…</span>
        </div>
      </div>
    )
  }

  if (!account || !identity) {
    return (
      <div className="page-wrap profile-page">
        <div className="profile-loading">
          <Empty description="未获取到个人资料" />
          <Button onClick={() => navigate('/home')}>返回首页</Button>
        </div>
      </div>
    )
  }

  return (
    <div className="page-wrap profile-page">
      <section className="profile-cover">
        <div className="profile-cover-main">
          <div className="profile-avatar" aria-hidden="true">
            {identity.initial}
          </div>
          <div className="profile-identity">
            <span className="profile-overline">EMPLOYEE PROFILE / 个人档案</span>
            <div className="profile-name-row">
              <h1>{identity.name}</h1>
              <button
                type="button"
                className="profile-position"
                onClick={openOrganization}
                title="查看组织架构"
              >
                {identity.position}
                <ApartmentOutlined />
              </button>
            </div>
            <p>
              {identity.department}
              <span>·</span>
              @{account.username}
              <span>·</span>
              {Number(account.status) === 1 ? '账号正常' : '账号停用'}
            </p>
          </div>
          <div className="profile-cover-actions">
            <Button type="text" className="profile-action-primary" onClick={() => navigate('/settings')}>
              <SettingOutlined />
              账号设置
            </Button>
            <Button type="text" className="profile-action-ghost" onClick={() => navigate('/home')}>
              返回工作台
            </Button>
          </div>
        </div>

        <div className="profile-facts">
          <button type="button" className="profile-fact is-link" onClick={openOrganization}>
            <span>岗位</span>
            <strong>{identity.position}</strong>
            <em>
              当前主岗位 · 查看组织 <ArrowRightOutlined />
            </em>
          </button>
          <div className="profile-fact">
            <span>部门</span>
            <strong>{identity.department}</strong>
            <em>组织归属</em>
          </div>
          <div className="profile-fact">
            <span>角色</span>
            <strong>{identity.roles[0]}</strong>
            <em>{identity.roles.length > 1 ? `另有 ${identity.roles.length - 1} 个角色` : '系统权限身份'}</em>
          </div>
          <div className="profile-fact">
            <span>最近登录</span>
            <strong>{fmtDate(account.lastLoginTime, true)}</strong>
            <em>本账号登录记录</em>
          </div>
        </div>
      </section>

      <div className="profile-grid">
        <section className="profile-panel">
          <div className="profile-panel-head">
            <div>
              <span>01 / POSITION</span>
              <h2>岗位与组织</h2>
            </div>
            <IdcardOutlined />
          </div>
          <dl className="profile-definition">
            <div>
              <dt>职位</dt>
              <dd className="profile-position-cell">
                <span>{identity.position}</span>
                <button
                  type="button"
                  className="profile-org-entry"
                  onClick={openOrganization}
                >
                  <ApartmentOutlined />
                  查看组织
                </button>
              </dd>
            </div>
            <div>
              <dt>所属部门</dt>
              <dd>{identity.department}</dd>
            </div>
            <div>
              <dt>系统角色</dt>
              <dd className="profile-role-list">
                {identity.roles.map((role) => (
                  <span key={role}>{role}</span>
                ))}
              </dd>
            </div>
            <div>
              <dt>入职日期</dt>
              <dd>{fmtDate(account.joinedAt)}</dd>
            </div>
            <div>
              <dt>账号类型</dt>
              <dd>{USER_TYPE[account.userType] || account.userType || '内部员工'}</dd>
            </div>
          </dl>
        </section>

        <section className="profile-panel">
          <div className="profile-panel-head">
            <div>
              <span>02 / CONTACT</span>
              <h2>联系与账号</h2>
            </div>
            <SafetyCertificateOutlined />
          </div>
          <dl className="profile-definition">
            <div>
              <dt>登录账号</dt>
              <dd>{account.username}</dd>
            </div>
            <div>
              <dt>手机号</dt>
              <dd>
                <PhoneOutlined /> {account.phone || '未填写'}
              </dd>
            </div>
            <div>
              <dt>邮箱</dt>
              <dd>
                <MailOutlined /> {account.email || '未填写'}
              </dd>
            </div>
            <div>
              <dt>账号创建</dt>
              <dd>{fmtDate(account.createdAt)}</dd>
            </div>
            <div>
              <dt>账号状态</dt>
              <dd>
                <span className={Number(account.status) === 1 ? 'profile-status is-on' : 'profile-status'}>
                  {Number(account.status) === 1 ? '正常使用' : '已停用'}
                </span>
              </dd>
            </div>
          </dl>
        </section>
      </div>

      {entries.length > 0 && (
        <section className="profile-access">
          <div className="profile-panel-head">
            <div>
              <span>03 / WORKSPACE</span>
              <h2>我的工作入口</h2>
            </div>
            <em>按当前角色权限展示</em>
          </div>
          <div className="profile-entry-grid">
            {entries.map((entry) => (
              <button key={entry.key} type="button" onClick={() => navigate(entry.path)}>
                <span className="profile-entry-no">{entry.no}</span>
                <span className="profile-entry-copy">
                  <strong>{entry.title}</strong>
                  <em>{entry.desc}</em>
                </span>
                <ArrowRightOutlined />
              </button>
            ))}
          </div>
        </section>
      )}

      <div className="profile-security-strip">
        <div>
          <SafetyCertificateOutlined />
          <span>需要修改姓名、电话或登录密码？</span>
        </div>
        <Button type="link" onClick={() => navigate('/settings')}>
          前往账号设置 <ArrowRightOutlined />
        </Button>
      </div>

      <OrganizationDrawer
        open={orgOpen}
        onClose={() => setOrgOpen(false)}
        data={organization}
        loading={orgLoading}
      />
    </div>
  )
}
