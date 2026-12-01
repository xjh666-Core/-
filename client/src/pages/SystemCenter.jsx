import { useEffect, useState } from 'react'
import {
  Avatar,
  Button,
  Card,
  Col,
  DatePicker,
  Empty,
  Form,
  Input,
  Modal,
  Popconfirm,
  Row,
  Segmented,
  Select,
  Space,
  Table,
  Tag,
  Typography,
} from 'antd'
import {
  ApartmentOutlined,
  EditOutlined,
  KeyOutlined,
  LockOutlined,
  PlusOutlined,
  ReloadOutlined,
  SafetyCertificateOutlined,
  StopOutlined,
  TeamOutlined,
  UserOutlined,
} from '@ant-design/icons'
import dayjs from 'dayjs'
import {
  createSystemUser,
  fetchSystemDepartments,
  fetchSystemOptions,
  fetchSystemOverview,
  fetchSystemRoles,
  fetchSystemUsers,
  resetSystemUserPassword,
  updateSystemUser,
  updateSystemUserStatus,
} from '@/api/system'

const { Text } = Typography

const AVATAR_COLORS = ['#2f6bff', '#13a8a8', '#7c5cff', '#e8833a', '#2f9e44', '#c2418e', '#3d7ea6', '#8a6d3b']

const ROLE_COLORS = {
  ADMIN: 'red',
  PROJECT_MANAGER: 'blue',
  PROJECT_ENGINEER: 'geekblue',
  CUSTOMER: 'purple',
  QUALITY: 'green',
  PURCHASER: 'orange',
  FINANCE: 'gold',
}

const CATEGORY_COLORS = {
  决策层: 'red',
  管理层: 'blue',
  执行层: 'cyan',
  交付支持层: 'geekblue',
  售后服务层: 'purple',
}

function avatarColor(id) {
  return AVATAR_COLORS[Number(id) % AVATAR_COLORS.length]
}

function shortDate(value) {
  return value ? dayjs(value).format('YYYY-MM-DD') : '—'
}

function StatBlock({ label, value, suffix, hint }) {
  return (
    <div className="sys-stat">
      <div className="sys-stat-label">{label}</div>
      <div className="sys-stat-value">
        {value}
        {suffix ? <span className="sys-stat-suffix">{suffix}</span> : null}
      </div>
      {hint ? <div className="sys-stat-hint">{hint}</div> : null}
    </div>
  )
}

export default function SystemCenter() {
  const [view, setView] = useState('users')
  const [overview, setOverview] = useState(null)
  const [options, setOptions] = useState({ departments: [], roles: [] })
  const [roles, setRoles] = useState([])
  const [departments, setDepartments] = useState([])
  const [userState, setUserState] = useState({ list: [], total: 0, page: 1, pageSize: 10 })
  const [userLoading, setUserLoading] = useState(false)
  const [keyword, setKeyword] = useState('')
  const [statusFilter, setStatusFilter] = useState(undefined)
  const [userModal, setUserModal] = useState({ open: false, record: null })
  const [saving, setSaving] = useState(false)
  const [form] = Form.useForm()

  const loadUsers = async (page = 1, pageSize = userState.pageSize) => {
    setUserLoading(true)
    try {
      const data = await fetchSystemUsers({
        page,
        pageSize,
        keyword: keyword || undefined,
        status: statusFilter === undefined ? undefined : statusFilter,
      })
      setUserState({
        list: data.list || [],
        total: data.total || 0,
        page: data.page || page,
        pageSize: data.pageSize || pageSize,
      })
    } catch (e) {
      // 请求层已提示
    } finally {
      setUserLoading(false)
    }
  }

  const loadOverview = async () => {
    try {
      setOverview(await fetchSystemOverview())
    } catch (e) {
      // 请求层已提示
    }
  }

  const loadStatic = async () => {
    try {
      const [optionData, roleData, departmentData] = await Promise.all([
        fetchSystemOptions(),
        fetchSystemRoles(),
        fetchSystemDepartments(),
      ])
      setOptions(optionData || { departments: [], roles: [] })
      setRoles(roleData?.list || [])
      setDepartments(departmentData?.list || [])
    } catch (e) {
      // 请求层已提示
    }
  }

  useEffect(() => {
    loadOverview()
    loadStatic()
  }, [])

  useEffect(() => {
    loadUsers(1)
  }, [keyword, statusFilter])

  const openCreate = () => {
    form.resetFields()
    form.setFieldsValue({
      password: '123456',
      joinedAt: dayjs(),
      roleIds: [],
    })
    setUserModal({ open: true, record: null })
  }

  const openEdit = (record) => {
    form.resetFields()
    form.setFieldsValue({
      realName: record.realName,
      phone: record.phone,
      email: record.email,
      departmentId: record.departmentId || undefined,
      positionName: record.positionName || '',
      joinedAt: record.joinedAt ? dayjs(record.joinedAt) : null,
      roleIds: (record.roles || []).map((r) => Number(r.id)),
      username: record.username,
    })
    setUserModal({ open: true, record })
  }

  const saveUser = async () => {
    const values = await form.validateFields()
    setSaving(true)
    try {
      const payload = {
        realName: values.realName,
        phone: values.phone,
        email: values.email,
        departmentId: values.departmentId || null,
        positionName: values.positionName || '',
        joinedAt: values.joinedAt ? values.joinedAt.format('YYYY-MM-DD') : null,
        roleIds: values.roleIds || [],
      }
      if (userModal.record) {
        await updateSystemUser(userModal.record.id, payload)
      } else {
        await createSystemUser({
          ...payload,
          username: values.username,
          password: values.password,
        })
      }
      setUserModal({ open: false, record: null })
      await Promise.all([loadUsers(userState.page), loadOverview(), loadStatic()])
    } catch (e) {
      // 请求层已提示
    } finally {
      setSaving(false)
    }
  }

  const toggleStatus = async (record) => {
    try {
      await updateSystemUserStatus(record.id, record.status === 1 ? 0 : 1)
      await Promise.all([loadUsers(userState.page), loadOverview()])
    } catch (e) {
      // 请求层已提示
    }
  }

  const resetPassword = async (record) => {
    try {
      await resetSystemUserPassword(record.id, { newPassword: '123456' })
      await loadUsers(userState.page)
    } catch (e) {
      // 请求层已提示
    }
  }

  const userColumns = [
    {
      title: '用户',
      key: 'user',
      width: 190,
      fixed: 'left',
      render: (_, record) => (
        <Space size={10}>
          <Avatar style={{ background: avatarColor(record.id), fontWeight: 600 }}>
            {record.realName?.slice(0, 1)}
          </Avatar>
          <Space direction="vertical" size={0}>
            <Text strong>{record.realName}</Text>
            <Text type="secondary" className="sys-cell-sub">
              {record.username} · {record.userType === 'CUSTOMER' ? '客户账号' : '内部账号'}
            </Text>
          </Space>
        </Space>
      ),
    },
    {
      title: '角色',
      key: 'roles',
      width: 220,
      render: (_, record) =>
        record.roles?.length ? (
          <Space size={[4, 4]} wrap>
            {record.roles.map((r) => (
              <Tag key={r.id} color={ROLE_COLORS[r.roleCode] || 'blue'}>
                {r.roleName}
              </Tag>
            ))}
          </Space>
        ) : (
          <Text type="secondary">未分配角色</Text>
        ),
    },
    {
      title: '部门 / 岗位',
      key: 'department',
      width: 190,
      render: (_, record) =>
        record.departmentName ? (
          <Space direction="vertical" size={0}>
            <Text>{record.departmentName}</Text>
            <Text type="secondary" className="sys-cell-sub">
              {record.positionName || '岗位未配置'}
            </Text>
          </Space>
        ) : (
          <Text type="secondary">未归属部门</Text>
        ),
    },
    {
      title: '入职日期',
      dataIndex: 'joinedAt',
      width: 110,
      render: shortDate,
    },
    {
      title: '最近登录',
      dataIndex: 'lastLoginTime',
      width: 130,
      render: (v) => (v ? dayjs(v).format('MM-DD HH:mm') : '—'),
    },
    {
      title: '状态',
      dataIndex: 'status',
      width: 86,
      render: (v) =>
        Number(v) === 1 ? <Tag color="green">启用</Tag> : <Tag color="default">已停用</Tag>,
    },
    {
      title: '动作',
      key: 'action',
      width: 210,
      fixed: 'right',
      render: (_, record) => (
        <Space size={10}>
          <a onClick={() => openEdit(record)}>编辑</a>
          {record.status === 1 ? (
            <Popconfirm
              title={`停用 ${record.realName} 的账号？`}
              description="停用后该账号无法登录，已登录会话将在下次请求时失效。"
              okText="停用"
              cancelText="取消"
              onConfirm={() => toggleStatus(record)}
              disabled={record.username === 'admin'}
            >
              <a className={record.username === 'admin' ? 'sys-link-disabled' : ''}>
                {record.username === 'admin' ? '不可停用' : '停用'}
              </a>
            </Popconfirm>
          ) : (
            <Popconfirm
              title={`启用 ${record.realName} 的账号？`}
              okText="启用"
              cancelText="取消"
              onConfirm={() => toggleStatus(record)}
            >
              <a>启用</a>
            </Popconfirm>
          )}
          <Popconfirm
            title="重置密码"
            description="密码将重置为 123456，请通知本人登录后修改。"
            okText="重置"
            cancelText="取消"
            onConfirm={() => resetPassword(record)}
          >
            <a>重置密码</a>
          </Popconfirm>
        </Space>
      ),
    },
  ]

  const roleCards = roles.map((role) => (
    <div key={role.id} className="sys-role-card">
      <div className="sys-role-head">
        <Space size={8}>
          <span className="sys-role-icon">
            <SafetyCertificateOutlined />
          </span>
          <Space direction="vertical" size={0}>
            <Text strong className="sys-role-name">
              {role.roleName}
            </Text>
            <Text type="secondary" className="sys-cell-sub">
              {role.roleCode}
            </Text>
          </Space>
        </Space>
        <Tag color={CATEGORY_COLORS[role.category] || 'blue'}>{role.category}</Tag>
      </div>
      {role.description ? <div className="sys-role-desc">{role.description}</div> : null}
      <div className="sys-role-meta">
        <span>
          <TeamOutlined /> {role.userCount} 人
        </span>
        <span>
          <KeyOutlined /> {role.permissions?.length || 0} 个权限点
        </span>
        {role.isSystem ? <Tag color="red">内置</Tag> : <Tag>业务角色</Tag>}
      </div>
      <div className="sys-role-perms">
        {role.permissions?.length ? (
          role.permissions.map((p) => (
            <Tag key={p.id} className="sys-perm-tag">
              {p.name}
            </Tag>
          ))
        ) : (
          <Text type="secondary">尚未授予菜单权限</Text>
        )}
      </div>
    </div>
  ))

  const deptCards = departments.map((dept) => (
    <div key={dept.id} className="sys-dept-card">
      <div className="sys-dept-head">
        <Space size={10}>
          <span className="sys-dept-icon">
            <ApartmentOutlined />
          </span>
          <Space direction="vertical" size={0}>
            <Text strong className="sys-role-name">
              {dept.name}
            </Text>
            <Text type="secondary" className="sys-cell-sub">
              {dept.code} · {dept.members.length} 人
            </Text>
          </Space>
        </Space>
        {dept.status === 1 ? <Tag color="green">启用</Tag> : <Tag>停用</Tag>}
      </div>
      {dept.description ? <div className="sys-role-desc">{dept.description}</div> : null}
      <div className="sys-dept-manager">
        部门负责人：
        {dept.manager?.realName || dept.supervisor?.realName || '未指定'}
      </div>
      <div className="sys-dept-members">
        {dept.members.length ? (
          dept.members.map((m) => (
            <span key={`${m.id}-${m.positionName}`} className="sys-member-chip">
              <Avatar size={20} style={{ background: avatarColor(m.id), fontSize: 11 }}>
                {m.realName?.slice(0, 1)}
              </Avatar>
              <span>{m.realName}</span>
              <em>{m.positionName}</em>
            </span>
          ))
        ) : (
          <Text type="secondary">暂无在岗成员</Text>
        )}
      </div>
    </div>
  ))

  return (
    <div className="page-wrap sys-page">
      <div className="page-hero sys-hero">
        <div className="sys-hero-left">
          <div className="sys-eyebrow">SYSTEM ADMINISTRATION · RBAC</div>
          <h2 className="page-hero-title">系统管理</h2>
          <div className="page-hero-sub">
            账号、角色与组织一处维护；角色决定菜单入口与后端接口权限，部门决定组织归属与在岗信息。
          </div>
        </div>
        <div className="sys-hero-right">
          <div className="sys-hero-pill">
            <span>启用账号</span>
            <strong>{overview?.userActive ?? '—'}</strong>
          </div>
          <div className="sys-hero-pill">
            <span>业务角色</span>
            <strong>{overview?.roleTotal ?? '—'}</strong>
          </div>
          <div className="sys-hero-pill">
            <span>组织部门</span>
            <strong>{overview?.departmentTotal ?? '—'}</strong>
          </div>
        </div>
      </div>

      <div className="sys-stat-grid">
        <StatBlock
          label="账号总数"
          value={overview?.userTotal ?? '—'}
          suffix="个"
          hint={`内部 ${overview?.internalUsers ?? '—'} · 客户 ${overview?.customerUsers ?? '—'}`}
        />
        <StatBlock
          label="启用 / 停用"
          value={`${overview?.userActive ?? '—'} / ${overview?.userDisabled ?? '—'}`}
          hint="停用账号不能登录"
        />
        <StatBlock
          label="角色与授权"
          value={overview?.roleTotal ?? '—'}
          suffix="个角色"
          hint={`${overview?.roleAssignments ?? '—'} 次角色分配`}
        />
        <StatBlock
          label="菜单权限点"
          value={overview?.permissionTotal ?? '—'}
          suffix="个"
          hint="11 个一级菜单统一鉴权"
        />
      </div>

      <div className="sys-toolbar">
        <Segmented
          value={view}
          onChange={setView}
          options={[
            { label: `账号管理 ${userState.total}`, value: 'users', icon: <UserOutlined /> },
            { label: `角色权限 ${roles.length}`, value: 'roles', icon: <SafetyCertificateOutlined /> },
            { label: `组织部门 ${departments.length}`, value: 'departments', icon: <ApartmentOutlined /> },
          ]}
        />
        <Space size={8}>
          {view === 'users' ? (
            <>
              <Input.Search
                allowClear
                placeholder="搜索姓名、账号或手机号"
                style={{ width: 240 }}
                onSearch={(v) => setKeyword(v.trim())}
              />
              <Select
                allowClear
                placeholder="账号状态"
                style={{ width: 120 }}
                value={statusFilter}
                onChange={setStatusFilter}
                options={[
                  { value: '1', label: '启用' },
                  { value: '0', label: '已停用' },
                ]}
              />
              <Button icon={<ReloadOutlined />} onClick={() => loadUsers(userState.page)}>
                刷新
              </Button>
              <Button type="primary" icon={<PlusOutlined />} onClick={openCreate}>
                新增账号
              </Button>
            </>
          ) : (
            <Button icon={<ReloadOutlined />} onClick={loadStatic}>
              刷新
            </Button>
          )}
        </Space>
      </div>

      {view === 'users' ? (
        <Card className="sys-panel">
          <Table
            rowKey="id"
            size="middle"
            loading={userLoading}
            columns={userColumns}
            dataSource={userState.list}
            scroll={{ x: 1120 }}
            pagination={{
              current: userState.page,
              pageSize: userState.pageSize,
              total: userState.total,
              showSizeChanger: true,
              pageSizeOptions: [10, 20, 50],
              showTotal: (total) => `共 ${total} 个账号`,
              onChange: (page, pageSize) => loadUsers(page, pageSize),
            }}
            locale={{
              emptyText: <Empty image={Empty.PRESENTED_IMAGE_SIMPLE} description="没有匹配的账号" />,
            }}
          />
        </Card>
      ) : null}

      {view === 'roles' ? (
        <>
          <div className="sys-section-note">
            <Space size={8}>
              <LockOutlined />
              <span>角色权限为只读矩阵：菜单权限点由开发期授权脚本统一维护，避免误改导致业务入口失效。</span>
            </Space>
          </div>
          <div className="sys-role-grid">{roleCards}</div>
        </>
      ) : null}

      {view === 'departments' ? (
        <>
          <div className="sys-section-note">
            <Space size={8}>
              <ApartmentOutlined />
              <span>部门归属与岗位信息随账号编辑同步更新；部门负责人用于组织架构与个人中心展示。</span>
            </Space>
          </div>
          <div className="sys-dept-grid">{deptCards}</div>
        </>
      ) : null}

      <Modal
        open={userModal.open}
        title={userModal.record ? `编辑账号 · ${userModal.record.realName}` : '新增账号'}
        okText={userModal.record ? '保存' : '创建账号'}
        cancelText="取消"
        width={640}
        confirmLoading={saving}
        onOk={saveUser}
        onCancel={() => {
          setUserModal({ open: false, record: null })
          form.resetFields()
        }}
        destroyOnHidden
      >
        <Form form={form} layout="vertical" preserve={false} disabled={saving}>
          <Row gutter={12}>
            <Col span={12}>
              <Form.Item
                name="username"
                label="登录账号"
                rules={[
                  { required: true, message: '请输入登录账号' },
                  {
                    pattern: /^[a-zA-Z][a-zA-Z0-9_]{2,29}$/,
                    message: '以字母开头，3-30 位字母、数字或下划线',
                  },
                ]}
              >
                <Input placeholder="如：zhaoshi" disabled={Boolean(userModal.record)} />
              </Form.Item>
            </Col>
            <Col span={12}>
              <Form.Item
                name="realName"
                label="姓名"
                rules={[{ required: true, whitespace: true, message: '请输入姓名' }]}
              >
                <Input placeholder="真实姓名" maxLength={50} />
              </Form.Item>
            </Col>
          </Row>

          {!userModal.record ? (
            <Form.Item
              name="password"
              label="初始密码"
              rules={[
                { required: true, message: '请输入初始密码' },
                { min: 6, message: '密码至少 6 位' },
              ]}
            >
              <Input.Password placeholder="默认 123456，可自行设置" />
            </Form.Item>
          ) : null}

          <Row gutter={12}>
            <Col span={12}>
              <Form.Item
                name="phone"
                label="手机号"
                rules={[{ pattern: /^[0-9+\-\s]{6,20}$/, message: '手机号格式不正确' }]}
              >
                <Input placeholder="选填" maxLength={20} />
              </Form.Item>
            </Col>
            <Col span={12}>
              <Form.Item
                name="email"
                label="邮箱"
                rules={[{ type: 'email', message: '邮箱格式不正确' }]}
              >
                <Input placeholder="选填" maxLength={100} />
              </Form.Item>
            </Col>
          </Row>

          <Row gutter={12}>
            <Col span={12}>
              <Form.Item name="departmentId" label="所属部门">
                <Select
                  allowClear
                  placeholder="选择主部门"
                  options={options.departments.map((d) => ({ value: d.id, label: d.name }))}
                />
              </Form.Item>
            </Col>
            <Col span={12}>
              <Form.Item name="positionName" label="岗位">
                <Input placeholder="如：项目经理" maxLength={100} />
              </Form.Item>
            </Col>
          </Row>

          <Row gutter={12}>
            <Col span={12}>
              <Form.Item name="joinedAt" label="入职日期">
                <DatePicker style={{ width: '100%' }} />
              </Form.Item>
            </Col>
            <Col span={12}>
              <Form.Item
                name="roleIds"
                label="角色"
                rules={[{ required: true, type: 'array', min: 1, message: '至少分配一个角色' }]}
              >
                <Select
                  mode="multiple"
                  showSearch
                  optionFilterProp="label"
                  placeholder="可选择多个角色"
                  options={options.roles.map((r) => ({
                    value: r.id,
                    label: `${r.name}（${r.code}）`,
                  }))}
                />
              </Form.Item>
            </Col>
          </Row>
          <Text type="secondary">
            多角色按并集授予菜单与接口权限；客户账号请选择「客户用户」角色并归属客户企业。
          </Text>
        </Form>
      </Modal>
    </div>
  )
}
