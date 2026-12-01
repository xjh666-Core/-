import { useState, useEffect, useRef } from 'react'
import { Layout, Menu, Input, Badge, Avatar, Dropdown, Breadcrumb, Space, Button, App as AntdApp, Empty, Spin } from 'antd'
import {
  MenuFoldOutlined,
  MenuUnfoldOutlined,
  SearchOutlined,
  BellOutlined,
  UserOutlined,
  SettingOutlined,
  LogoutOutlined,
  ProjectOutlined,
  CheckSquareOutlined,
  TeamOutlined,
  WarningOutlined,
  ReloadOutlined,
  RightOutlined,
} from '@ant-design/icons'
import { Outlet, useLocation, useNavigate } from 'react-router-dom'
import { menus } from './menuConfig'
import { getUser, getPermissions, setAuth, clearAuth } from '@/utils/auth'
import { fetchProfile } from '@/api/auth'
import { fetchApprovalSummary } from '@/api/approval'
import { fetchGlobalSearch, fetchNotifications } from '@/api/workspace'
import logo from '@/assets/logo.svg'

const { Header, Sider, Content } = Layout

export default function BasicLayout() {
  const [collapsed, setCollapsed] = useState(false)
  const [currentUser, setCurrentUser] = useState(() => getUser())
  const location = useLocation()
  const navigate = useNavigate()
  const { message } = AntdApp.useApp()

  // 权限以 localStorage 初始化，进入系统后拉一次 /auth/profile 校准（角色变更、旧 token 都能纠正）
  const [granted, setGranted] = useState(() => getPermissions())
  useEffect(() => {
    let alive = true
    fetchProfile()
      .then((data) => {
        if (!alive) return
        setAuth(data)
        setGranted(data.permissions || [])
        setCurrentUser(data.user || null)
      })
      .catch(() => {})
    return () => {
      alive = false
    }
  }, [])

  // 个人中心 / 账号设置修改资料后，顶栏同步刷新
  useEffect(() => {
    const syncAccount = () => setCurrentUser(getUser())
    window.addEventListener('auth:updated', syncAccount)
    return () => window.removeEventListener('auth:updated', syncAccount)
  }, [])

  // 审批中心待办数量：进入系统后拉一次，审批动作后由页面派发 approval:refresh 事件刷新
  const [pendingApprovals, setPendingApprovals] = useState(0)
  useEffect(() => {
    if (!granted.includes('menu:approval')) {
      setPendingApprovals(0)
      return undefined
    }
    let alive = true
    const loadPending = () => {
      fetchApprovalSummary()
        .then((data) => {
          if (alive) setPendingApprovals(Number(data.pending) || 0)
        })
        .catch(() => {})
    }
    loadPending()
    window.addEventListener('approval:refresh', loadPending)
    return () => {
      alive = false
      window.removeEventListener('approval:refresh', loadPending)
    }
  }, [granted])

  // ---------- 顶栏全局搜索 ----------
  const searchRef = useRef(null)
  const [searchText, setSearchText] = useState('')
  const [searchOpen, setSearchOpen] = useState(false)
  const [searchLoading, setSearchLoading] = useState(false)
  const [searchGroups, setSearchGroups] = useState([])
  const [searchTotal, setSearchTotal] = useState(0)

  useEffect(() => {
    const keyword = searchText.trim()
    if (!keyword) {
      setSearchGroups([])
      setSearchTotal(0)
      setSearchLoading(false)
      return undefined
    }

    let alive = true
    const timer = setTimeout(() => {
      setSearchLoading(true)
      fetchGlobalSearch(keyword)
        .then((data) => {
          if (!alive) return
          setSearchGroups(data.groups || [])
          setSearchTotal(Number(data.total) || 0)
        })
        .catch(() => {})
        .finally(() => {
          if (alive) setSearchLoading(false)
        })
    }, 260)

    return () => {
      alive = false
      clearTimeout(timer)
    }
  }, [searchText])

  useEffect(() => {
    if (!searchOpen) return undefined
    const closeOnOutside = (event) => {
      if (!searchRef.current?.contains(event.target)) setSearchOpen(false)
    }
    document.addEventListener('mousedown', closeOnOutside)
    return () => document.removeEventListener('mousedown', closeOnOutside)
  }, [searchOpen])

  const goToSearchResult = (item) => {
    setSearchOpen(false)
    setSearchText('')
    navigate(item.path)
  }

  const submitSearch = () => {
    const keyword = searchText.trim()
    if (!keyword) return
    const first = searchGroups[0]?.items?.[0]
    if (first) goToSearchResult(first)
    else navigate(`/project?keyword=${encodeURIComponent(keyword)}`)
  }

  // ---------- 顶栏通知 ----------
  const [notifyOpen, setNotifyOpen] = useState(false)
  const [notifyLoading, setNotifyLoading] = useState(false)
  const [notifications, setNotifications] = useState({ total: 0, groups: [] })

  const loadNotifications = () => {
    setNotifyLoading(true)
    fetchNotifications()
      .then((data) => setNotifications({ total: Number(data.total) || 0, groups: data.groups || [] }))
      .catch(() => {})
      .finally(() => setNotifyLoading(false))
  }

  useEffect(() => {
    loadNotifications()
    const refresh = () => loadNotifications()
    window.addEventListener('notification:refresh', refresh)
    return () => window.removeEventListener('notification:refresh', refresh)
  }, [])

  useEffect(() => {
    setSearchOpen(false)
    setNotifyOpen(false)
  }, [location.pathname])

  const goToNotification = (item) => {
    setNotifyOpen(false)
    navigate(item.path)
  }

  const SEARCH_ICONS = {
    project: <ProjectOutlined />,
    task: <CheckSquareOutlined />,
    issue: <WarningOutlined />,
    customer: <TeamOutlined />,
  }

  // 按后端返回的菜单权限过滤侧边栏：不同角色看到不同菜单
  const navMenus = (() => {
    const allowed = menus.filter((m) => m.key === 'calendar' || granted.includes(m.permission || `menu:${m.key}`))
    return allowed.length ? allowed : menus.filter((m) => m.key === 'home')
  })()

  const current =
    [...navMenus].sort((a, b) => b.path.length - a.path.length).find((m) => location.pathname.startsWith(m.path)) || navMenus[0]
  const accountPageTitle =
    location.pathname === '/profile' ? '个人中心' : location.pathname === '/settings' ? '账号设置' : ''

  const menuItems = navMenus.map((m) => ({
    key: m.key,
    icon: <m.icon />,
    label:
      m.key === 'approval' && pendingApprovals > 0 ? (
        <span className="menu-with-badge">
          {m.label}
          <Badge count={pendingApprovals} size="small" overflowCount={99} />
        </span>
      ) : (
        m.label
      ),
  }))

  const userMenu = {
    items: [
      { key: 'profile', icon: <UserOutlined />, label: '个人中心' },
      { key: 'setting', icon: <SettingOutlined />, label: '账号设置' },
      { type: 'divider' },
      { key: 'logout', icon: <LogoutOutlined />, label: '退出登录', danger: true },
    ],
  }

  const handleUserMenu = ({ key }) => {
    if (key === 'logout') {
      clearAuth()
      message.success('已退出登录')
      navigate('/login', { replace: true })
      return
    }
    if (key === 'profile') {
      navigate('/profile')
      return
    }
    if (key === 'setting') {
      navigate('/settings')
      return
    }
  }

  return (
    <Layout className="app-layout">
      <Sider
        width={208}
        collapsedWidth={64}
        collapsible
        collapsed={collapsed}
        trigger={null}
        className="app-sider"
      >
        <div className="app-logo">
          <img src={logo} alt="logo" />
          {!collapsed && (
            <div className="app-logo-text">
              <div className="app-logo-title">项目交付管理系统</div>
              <div className="app-logo-sub">Project Delivery Management</div>
            </div>
          )}
        </div>
        <Menu
          mode="inline"
          theme="dark"
          selectedKeys={accountPageTitle ? [] : [current.key]}
          items={menuItems}
          onClick={({ key }) => {
            const target = navMenus.find((m) => m.key === key)
            if (target) navigate(target.path)
          }}
        />
        {!collapsed && <div className="app-sider-footer">© 2026 精实测控</div>}
      </Sider>

      <Layout>
        <Header className="app-header">
          <Space size={16}>
            <Button
              type="text"
              icon={collapsed ? <MenuUnfoldOutlined /> : <MenuFoldOutlined />}
              onClick={() => setCollapsed(!collapsed)}
            />
            <Breadcrumb
              items={[
                { title: '首页' },
                ...(accountPageTitle
                  ? [{ title: accountPageTitle }]
                  : current.key === 'home'
                    ? []
                    : [{ title: current.label }]),
              ]}
            />
          </Space>

          <Space size={18} align="center">
            <div className="app-search-wrap" ref={searchRef}>
              <Input
                className="app-search"
                allowClear
                value={searchText}
                prefix={<SearchOutlined />}
                placeholder="搜索项目、任务、客户..."
                onChange={(e) => {
                  setSearchText(e.target.value)
                  setSearchOpen(Boolean(e.target.value.trim()))
                }}
                onFocus={() => {
                  if (searchText.trim()) setSearchOpen(true)
                }}
                onPressEnter={submitSearch}
                onKeyDown={(e) => {
                  if (e.key === 'Escape') setSearchOpen(false)
                }}
              />
              {searchOpen && searchText.trim() ? (
                <div className="top-search-panel">
                  <div className="top-search-head">
                    <span>搜索结果</span>
                    <em>{searchLoading ? '检索中…' : `${searchTotal} 条匹配`}</em>
                  </div>
                  {searchLoading ? (
                    <div className="top-search-loading">
                      <Spin size="small" /> <span>正在检索项目、任务与客户数据</span>
                    </div>
                  ) : searchGroups.length ? (
                    <div className="top-search-body">
                      {searchGroups.map((group) => (
                        <div key={group.key} className="top-search-group">
                          <div className="top-search-group-title">
                            {group.title}
                            <span>{group.items.length}</span>
                          </div>
                          {group.items.map((item) => (
                            <button
                              key={item.key}
                              type="button"
                              className="top-search-item"
                              onClick={() => goToSearchResult(item)}
                            >
                              <span className={`top-search-icon tone-${item.type}`}>
                                {SEARCH_ICONS[item.type]}
                              </span>
                              <span className="top-search-copy">
                                <strong>{item.title}</strong>
                                <em>{item.subtitle}</em>
                              </span>
                              {item.tag ? <span className="top-search-tag">{item.tag}</span> : null}
                              <RightOutlined className="top-search-arrow" />
                            </button>
                          ))}
                        </div>
                      ))}
                    </div>
                  ) : (
                    <Empty
                      image={Empty.PRESENTED_IMAGE_SIMPLE}
                      description={`没有找到与「${searchText.trim()}」相关的内容`}
                    />
                  )}
                  <div className="top-search-foot">
                    <a onClick={() => goToSearchResult({ path: `/project?keyword=${encodeURIComponent(searchText.trim())}` })}>
                      在项目列表中查看「{searchText.trim()}」
                    </a>
                    <span>Enter 打开首条结果</span>
                  </div>
                </div>
              ) : null}
            </div>

            <Dropdown
              open={notifyOpen}
              trigger={['click']}
              placement="bottomRight"
              arrow
              onOpenChange={(open) => {
                setNotifyOpen(open)
                if (open) loadNotifications()
              }}
              popupRender={() => (
                <div className="top-notify-panel">
                  <div className="top-notify-head">
                    <span>
                      通知中心
                      <em>{notifications.total ? `${notifications.total} 项待处理` : '暂无待办'}</em>
                    </span>
                    <Button
                      type="text"
                      size="small"
                      icon={<ReloadOutlined spin={notifyLoading} />}
                      onClick={loadNotifications}
                    >
                      刷新
                    </Button>
                  </div>
                  {notifyLoading && !notifications.groups.length ? (
                    <div className="top-search-loading">
                      <Spin size="small" /> <span>正在汇总实时业务数据</span>
                    </div>
                  ) : notifications.groups.length ? (
                    <div className="top-notify-body">
                      {notifications.groups.map((group) => (
                        <div key={group.key} className="top-notify-group">
                          <div className="top-notify-group-title">
                            <span className={`top-dot tone-${group.tone}`} />
                            {group.title}
                            <em>{group.count}</em>
                          </div>
                          {group.items.map((item) => (
                            <button
                              key={item.id}
                              type="button"
                              className="top-notify-item"
                              onClick={() => goToNotification(item)}
                            >
                              <span className="top-notify-copy">
                                <strong>{item.title}</strong>
                                <em>{item.description}</em>
                              </span>
                              {item.time ? <span className="top-notify-time">{item.time}</span> : null}
                            </button>
                          ))}
                        </div>
                      ))}
                    </div>
                  ) : (
                    <Empty
                      image={Empty.PRESENTED_IMAGE_SIMPLE}
                      description="当前没有待审批、待办任务或临期项目"
                      style={{ margin: '18px 0' }}
                    />
                  )}
                  <div className="top-notify-foot">通知由审批、任务、问题与交付数据实时汇总</div>
                </div>
              )}
            >
              <Badge count={notifications.total} size="small" overflowCount={99}>
                <Button type="text" icon={<BellOutlined />} />
              </Badge>
            </Dropdown>
            <Dropdown menu={{ items: userMenu.items, onClick: handleUserMenu }} placement="bottomRight">
              <Space className="app-user" size={8}>
                <Avatar size={30} icon={<UserOutlined />} style={{ background: '#2f6bff' }} />
                <span className="app-user-copy">
                  <strong>{currentUser?.realName || '未登录'}</strong>
                  <em>
                    {currentUser?.positionName || currentUser?.roles?.[0]?.roleName || '员工'}
                  </em>
                </span>
              </Space>
            </Dropdown>
          </Space>
        </Header>

        <Content className="app-content">
          <Outlet />
        </Content>
      </Layout>
    </Layout>
  )
}
