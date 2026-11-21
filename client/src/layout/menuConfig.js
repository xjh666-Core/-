import {
  HomeOutlined,
  ProjectOutlined,
  CheckSquareOutlined,
  ShoppingCartOutlined,
  BuildOutlined,
  SafetyCertificateOutlined,
  SendOutlined,
  SolutionOutlined,
  AuditOutlined,
  BarChartOutlined,
  SettingOutlined,
} from '@ant-design/icons'

// 侧边栏菜单：与设计稿 11 个一级菜单保持一致
export const menus = [
  { key: 'home', label: '首页', path: '/home', icon: HomeOutlined },
  { key: 'project', label: '项目管理', path: '/project', icon: ProjectOutlined },
  { key: 'task', label: '任务管理', path: '/task', icon: CheckSquareOutlined },
  { key: 'material', label: '物料采购', path: '/material', icon: ShoppingCartOutlined },
  { key: 'production', label: '生产管理', path: '/production', icon: BuildOutlined },
  { key: 'quality', label: '质量管理', path: '/quality', icon: SafetyCertificateOutlined },
  { key: 'delivery', label: '交付管理', path: '/delivery', icon: SendOutlined },
  { key: 'acceptance', label: '客户验收', path: '/acceptance', icon: SolutionOutlined },
  { key: 'approval', label: '审批中心', path: '/approval', icon: AuditOutlined, badge: 3 },
  { key: 'report', label: '报表中心', path: '/report', icon: BarChartOutlined },
  { key: 'system', label: '系统管理', path: '/system', icon: SettingOutlined },
]
