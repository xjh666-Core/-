import { useEffect, useState } from 'react'
import { App as AntdApp, Button, Empty, Form, Input, Spin } from 'antd'
import {
  ArrowLeftOutlined,
  IdcardOutlined,
  LockOutlined,
  SafetyCertificateOutlined,
  UserOutlined,
} from '@ant-design/icons'
import { useNavigate } from 'react-router-dom'
import { changePassword, fetchProfile, updateProfile } from '@/api/auth'
import { setAuth } from '@/utils/auth'

const USER_TYPE = {
  INTERNAL: '内部员工',
  CUSTOMER: '客户账号',
}

function positionOf(user) {
  return user?.positionName || user?.roles?.[0]?.roleName || '岗位未配置'
}

export default function AccountSettings() {
  const navigate = useNavigate()
  const { message } = AntdApp.useApp()
  const [account, setAccount] = useState(null)
  const [loading, setLoading] = useState(true)
  const [active, setActive] = useState('basic')
  const [saving, setSaving] = useState(false)
  const [changing, setChanging] = useState(false)
  const [basicForm] = Form.useForm()
  const [passwordForm] = Form.useForm()
  const newPassword = Form.useWatch('newPassword', passwordForm)

  useEffect(() => {
    let alive = true
    fetchProfile()
      .then((data) => {
        if (!alive) return
        setAccount(data.user)
        setAuth(data)
        basicForm.setFieldsValue({
          realName: data.user?.realName,
          phone: data.user?.phone,
          email: data.user?.email,
          username: data.user?.username,
          departmentName: data.user?.departmentName || '组织未配置',
          positionName: positionOf(data.user),
        })
      })
      .catch((error) => message.error(error?.message || '账号信息加载失败'))
      .finally(() => {
        if (alive) setLoading(false)
      })
    return () => {
      alive = false
    }
  }, [basicForm])

  const handleBasic = async (values) => {
    setSaving(true)
    try {
      const result = await updateProfile({
        realName: values.realName,
        phone: values.phone,
        email: values.email,
      })
      setAccount(result.user)
      setAuth(result)
      window.dispatchEvent(new Event('auth:updated'))
      basicForm.setFieldsValue({
        realName: result.user.realName,
        phone: result.user.phone,
        email: result.user.email,
      })
      message.success('基本资料已更新')
    } catch (error) {
      message.error(error?.message || '保存失败')
    } finally {
      setSaving(false)
    }
  }

  const handlePassword = async ({ oldPassword, newPassword: nextPassword }) => {
    setChanging(true)
    try {
      await changePassword({ oldPassword, newPassword: nextPassword })
      passwordForm.resetFields()
      message.success('登录密码已更新，下次登录请使用新密码')
    } catch (error) {
      message.error(error?.message || '密码修改失败')
    } finally {
      setChanging(false)
    }
  }

  if (loading) {
    return (
      <div className="page-wrap account-settings-page">
        <div className="settings-loading">
          <Spin size="large" />
          <span>正在读取账号信息…</span>
        </div>
      </div>
    )
  }

  if (!account) {
    return (
      <div className="page-wrap account-settings-page">
        <div className="settings-loading">
          <Empty description="未获取到账号信息" />
          <Button onClick={() => navigate('/home')}>返回首页</Button>
        </div>
      </div>
    )
  }

  const initial = (account.realName || account.username || 'U').slice(0, 1)
  const passwordReady = Number(newPassword?.length || 0) >= 6

  return (
    <div className="page-wrap account-settings-page">
      <header className="settings-hero">
        <div>
          <span>ACCOUNT SETTINGS</span>
          <h1>账号设置</h1>
          <p>维护个人资料与登录密码。组织、岗位与角色信息由系统管理员统一维护。</p>
        </div>
        <div className="settings-hero-account">
          <div className="settings-hero-avatar">{initial}</div>
          <div>
            <strong>{account.realName}</strong>
            <em>{positionOf(account)} · {account.departmentName || '组织未配置'}</em>
          </div>
        </div>
      </header>

      <div className="settings-layout">
        <aside className="settings-index">
          <div className="settings-index-head">
            <span>设置目录</span>
            <em>02</em>
          </div>
          <button
            type="button"
            className={active === 'basic' ? 'settings-nav-item is-active' : 'settings-nav-item'}
            onClick={() => setActive('basic')}
          >
            <span>01</span>
            <div>
              <strong>基本资料</strong>
              <em>姓名 / 手机 / 邮箱</em>
            </div>
          </button>
          <button
            type="button"
            className={active === 'security' ? 'settings-nav-item is-active' : 'settings-nav-item'}
            onClick={() => setActive('security')}
          >
            <span>02</span>
            <div>
              <strong>登录密码</strong>
              <em>修改账号登录密码</em>
            </div>
          </button>
          <div className="settings-index-note">
            <SafetyCertificateOutlined />
            <strong>账号安全</strong>
            <p>资料修改仅影响当前账号；角色、部门与权限不会随资料一并变更。</p>
          </div>
        </aside>

        <section className="settings-panel">
          {active === 'basic' ? (
            <>
              <div className="settings-panel-head">
                <div>
                  <span>01 / PROFILE</span>
                  <h2>基本资料</h2>
                  <p>姓名、手机号与邮箱会用于个人信息展示和业务联系人识别。</p>
                </div>
                <IdcardOutlined />
              </div>

              <div className="settings-identity-strip">
                <div className="settings-identity-avatar">{initial}</div>
                <div>
                  <strong>{account.realName}</strong>
                  <em>{positionOf(account)} · {account.departmentName || '组织未配置'}</em>
                </div>
                <span className={Number(account.status) === 1 ? 'settings-state is-on' : 'settings-state'}>
                  {Number(account.status) === 1 ? '账号正常' : '账号停用'}
                </span>
              </div>

              <Form form={basicForm} layout="vertical" className="settings-form" onFinish={handleBasic}>
                <div className="settings-form-grid">
                  <Form.Item
                    label="姓名"
                    name="realName"
                    rules={[
                      { required: true, message: '请输入姓名' },
                      { min: 2, max: 50, message: '姓名需为 2 至 50 个字符' },
                    ]}
                  >
                    <Input placeholder="请输入姓名" maxLength={50} />
                  </Form.Item>

                  <Form.Item
                    label="手机号"
                    name="phone"
                    rules={[{ pattern: /^[0-9+\-\s]{6,20}$/, message: '手机号格式不正确' }]}
                  >
                    <Input placeholder="请输入手机号" maxLength={20} />
                  </Form.Item>

                  <Form.Item
                    label="邮箱"
                    name="email"
                    rules={[{ type: 'email', message: '邮箱格式不正确' }]}
                  >
                    <Input placeholder="请输入邮箱" maxLength={100} />
                  </Form.Item>

                  <Form.Item label="登录账号" name="username">
                    <Input disabled />
                  </Form.Item>

                  <Form.Item label="所属部门" name="departmentName">
                    <Input disabled />
                  </Form.Item>

                  <Form.Item label="岗位" name="positionName">
                    <Input disabled />
                  </Form.Item>
                </div>

                <div className="settings-form-note">
                  <UserOutlined />
                  <span>
                    账号类型：{USER_TYPE[account.userType] || account.userType}。登录账号、部门和岗位由管理员维护，不能在此修改。
                  </span>
                </div>

                <div className="settings-actions">
                  <Button onClick={() => navigate('/profile')}>查看个人中心</Button>
                  <Button type="primary" htmlType="submit" loading={saving}>
                    保存基本资料
                  </Button>
                </div>
              </Form>
            </>
          ) : (
            <>
              <div className="settings-panel-head">
                <div>
                  <span>02 / SECURITY</span>
                  <h2>登录密码</h2>
                  <p>建议使用 6 位以上的字母、数字组合，不要与姓名或账号相同。</p>
                </div>
                <LockOutlined />
              </div>

              <div className="password-callout">
                <SafetyCertificateOutlined />
                <div>
                  <strong>密码由当前账号自行维护</strong>
                  <p>修改成功后立即生效，当前登录状态不会退出；下次登录需使用新密码。</p>
                </div>
              </div>

              <Form form={passwordForm} layout="vertical" className="settings-form password-form" onFinish={handlePassword}>
                <Form.Item
                  label="当前密码"
                  name="oldPassword"
                  rules={[{ required: true, message: '请输入当前密码' }]}
                >
                  <Input.Password placeholder="请输入当前密码" autoComplete="current-password" />
                </Form.Item>

                <Form.Item
                  label="新密码"
                  name="newPassword"
                  rules={[
                    { required: true, message: '请输入新密码' },
                    { min: 6, message: '新密码至少 6 位' },
                  ]}
                >
                  <Input.Password placeholder="至少 6 位" autoComplete="new-password" />
                </Form.Item>

                <Form.Item
                  label="确认新密码"
                  name="confirmPassword"
                  dependencies={['newPassword']}
                  rules={[
                    { required: true, message: '请再次输入新密码' },
                    ({ getFieldValue }) => ({
                      validator(_, value) {
                        if (!value || getFieldValue('newPassword') === value) return Promise.resolve()
                        return Promise.reject(new Error('两次输入的密码不一致'))
                      },
                    }),
                  ]}
                >
                  <Input.Password placeholder="再次输入新密码" autoComplete="new-password" />
                </Form.Item>

                <div className={passwordReady ? 'password-meter is-ready' : 'password-meter'}>
                  <span>
                    <i />
                    <i />
                    <i />
                    <i />
                  </span>
                  <em>{passwordReady ? '长度已满足最低要求' : '至少需要 6 位字符'}</em>
                </div>

                <div className="settings-actions">
                  <Button onClick={() => passwordForm.resetFields()}>重置</Button>
                  <Button type="primary" htmlType="submit" loading={changing}>
                    更新登录密码
                  </Button>
                </div>
              </Form>
            </>
          )}
        </section>
      </div>

      <div className="settings-back">
        <Button type="link" onClick={() => navigate('/profile')}>
          <ArrowLeftOutlined /> 返回个人中心
        </Button>
      </div>
    </div>
  )
}
