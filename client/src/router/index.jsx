import { Routes, Route, Navigate } from 'react-router-dom'
import BasicLayout from '@/layout/BasicLayout'
import Login from '@/pages/Login'
import Home from '@/pages/Home'
import Placeholder from '@/pages/Placeholder'
import ProjectList from '@/pages/ProjectList'
import ProjectDetail from '@/pages/ProjectDetail'
import ProjectProgress from '@/pages/ProjectProgress'
import CalendarKanban from '@/pages/CalendarKanban'
import ApprovalCenter from '@/pages/ApprovalCenter'
import TaskCenter from '@/pages/TaskCenter'
import MaterialCenter from '@/pages/MaterialCenter'
import ProductionCenter from '@/pages/ProductionCenter'
import QualityCenter from '@/pages/QualityCenter'
import DeliveryCenter from '@/pages/DeliveryCenter'
import AcceptanceCenter from '@/pages/AcceptanceCenter'
import ReportCenter from '@/pages/ReportCenter'
import SystemCenter from '@/pages/SystemCenter'
import Profile from '@/pages/Profile'
import AccountSettings from '@/pages/AccountSettings'
import RequirePermission from '@/components/RequirePermission'
import { menus } from '@/layout/menuConfig'
import { getToken } from '@/utils/auth'

/** 未登录访问业务页面时回到登录页 */
function RequireAuth({ children }) {
  return getToken() ? children : <Navigate to="/login" replace />
}

/** 按菜单 key 生成权限码，与后端 sys_permission.permission_code 保持一致 */
const menuPerm = (key) => `menu:${key}`

/**
 * 路由表
 * - /login 公开
 * - 其余页面需要登录 + 菜单权限（后端 RBAC）
 * - 各菜单目前都指向 Placeholder 占位页；开发某个页面时，
 *   在 src/pages/ 下新建组件，把 Placeholder 替换掉即可，权限包装保持不变
 */
export default function AppRoutes() {
  return (
    <Routes>
      <Route path="/login" element={<Login />} />

      <Route
        path="/"
        element={
          <RequireAuth>
            <BasicLayout />
          </RequireAuth>
        }
      >
        <Route index element={<Navigate to="/home" replace />} />

        {/* 首页对所有角色开放 */}
        <Route path="home" element={<Home />} />

        {/* 个人中心与账号设置：仅要求登录，不绑菜单权限 */}
        <Route path="profile" element={<Profile />} />
        <Route path="settings" element={<AccountSettings />} />

        {menus
          .filter((m) => m.key !== 'home')
          .map((m) => {
            const element =
              m.key === 'project' ? (
                <ProjectList />
              ) : m.key === 'progress' ? (
                <ProjectProgress />
              ) : m.key === 'calendar' ? (
                <CalendarKanban />
              ) : m.key === 'task' ? (
                <TaskCenter />
              ) : m.key === 'approval' ? (
                <ApprovalCenter />
              ) : m.key === 'material' ? (
                <MaterialCenter />
              ) : m.key === 'production' ? (
                <ProductionCenter />
              ) : m.key === 'quality' ? (
                <QualityCenter />
              ) : m.key === 'delivery' ? (
                <DeliveryCenter />
              ) : m.key === 'acceptance' ? (
                <AcceptanceCenter />
              ) : m.key === 'report' ? (
                <ReportCenter />
              ) : m.key === 'system' ? (
                <SystemCenter />
              ) : (
                <Placeholder title={m.label} />
              )

            return (
              <Route
                key={m.key}
                path={m.path.replace(/^\//, '')}
                element={
                  m.key === 'calendar' ? (
                    element
                  ) : (
                    <RequirePermission permission={m.permission || menuPerm(m.key)}>
                      {element}
                    </RequirePermission>
                  )
                }
              />
            )
          })}

        {/* 项目详情页（挂在「项目管理」菜单下授权） */}
        <Route
          path="project/:id"
          element={
            <RequirePermission permission="menu:project">
              <ProjectDetail />
            </RequirePermission>
          }
        />

        <Route path="*" element={<Placeholder title="页面不存在" />} />
      </Route>
    </Routes>
  )
}
