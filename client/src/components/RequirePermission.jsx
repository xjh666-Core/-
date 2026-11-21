import { useNavigate } from 'react-router-dom'
import { Button, Result } from 'antd'
import { hasPermission } from '@/utils/auth'

/**
 * 路由级权限守卫
 *
 * 用法（在 router/index.jsx 里）：
 *   <RequirePermission permission="menu:project">
 *     <ProjectList />
 *   </RequirePermission>
 *
 * - permission 传后端返回的权限码（菜单级形如 menu:project，按钮级可自定义如 project:create）
 * - 未授权时展示 403 页面，不跳转，避免和侧边栏过滤出现来回跳
 * - 不传 permission 时直接放行，便于先接页面、后补权限
 */
export default function RequirePermission({ permission, children }) {
  const navigate = useNavigate()

  if (!permission || hasPermission(permission)) return children

  return (
    <Result
      status="403"
      title="403"
      subTitle="当前账号没有访问该页面的权限，请联系系统管理员开通后重试。"
      extra={
        <Button type="primary" onClick={() => navigate('/home', { replace: true })}>
          返回首页
        </Button>
      }
    />
  )
}
