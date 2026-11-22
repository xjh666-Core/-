import { useState, useEffect } from 'react'
import { Layout, Menu, Input, Badge, Avatar, Dropdown, Breadcrumb, Space, Button, App as AntdApp } from 'antd'
import {
  MenuFoldOutlined,
  MenuUnfoldOutlined,
  SearchOutlined,
  BellOutlined,
  UserOutlined,
  SettingOutlined,
  LogoutOutlined,
} from '@ant-design/icons'
import { Outlet, useLocation, useNavigate } from 'react-router-dom'
import { menus } from './menuConfig'
import { getUser, getPermissions, setAuth, clearAuth } from '@/utils/auth'
import { fetchProfile } from '@/api/auth'
import { fetchApprovalSummary } from '@/api/approval'
import logo from '@/assets/logo.svg'

const { Header, Sider, Content } = Layout

export default function BasicLayout() {
  const [collapsed, setCollapsed] = useState(false)
  const location = useLocation()
  const navigate = useNavigate()
  const { message } = AntdApp.useApp()
  const currentUser = getUser()

  // 权限以 localStorage 初始化，进入系统后拉一次 /auth/profile 校准（角色变更、旧 token 都能纠正）
  const [granted, setGranted] = useState(() => getPermissions())
  useEffect(() => {
    let alive = true
    fetchProfile()
      .then((data) => {
        if (!alive) return
        setAuth(data)
        setGranted(data.permissions || [])
      })
      .catch(() => {})
    return () => {
      alive = false
    }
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

  // 按后端返回的菜单权限过滤侧边栏：不同角色看到不同菜单
  const navMenus = (() => {
    const allowed = menus.filter((m) => granted.includes(`menu:${m.key}`))
    return allowed.length ? allowed : menus.filter((m) => m.key === 'home')
  })()

  const current = navMenus.find((m) => location.pathname.startsWith(m.path)) || navMenus[0]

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
    message.info('该功能待开发')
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
          selectedKeys={[current.key]}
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
              items={[{ title: '首页' }, ...(current.key === 'home' ? [] : [{ title: current.label }])]}
            />
          </Space>

          <Space size={18} align="center">
            <Input
              className="app-search"
              allowClear
              prefix={<SearchOutlined />}
              placeholder="搜索项目、任务、客户..."
            />
            <Badge count={5} size="small">
              <Button type="text" icon={<BellOutlined />} />
            </Badge>
            <Dropdown menu={{ items: userMenu.items, onClick: handleUserMenu }} placement="bottomRight">
              <Space className="app-user" size={8}>
                <Avatar size={30} icon={<UserOutlined />} style={{ background: '#2f6bff' }} />
                <span>{currentUser?.realName || '未登录'}</span>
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
