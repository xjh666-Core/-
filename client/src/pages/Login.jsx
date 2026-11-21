import { useState } from 'react'
import { App as AntdApp, Button, Form, Input, Typography } from 'antd'
import { UserOutlined, LockOutlined, ArrowRightOutlined } from '@ant-design/icons'
import { useNavigate } from 'react-router-dom'
import { login } from '@/api/auth'
import { setAuth } from '@/utils/auth'

const { Title, Text } = Typography

export default function Login() {
  const { message } = AntdApp.useApp()
  const navigate = useNavigate()
  const [loading, setLoading] = useState(false)

  const onFinish = async (values) => {
    setLoading(true)
    try {
      const data = await login(values)
      setAuth(data)
      message.success(`欢迎回来，${data.user.realName}`)
      navigate('/home', { replace: true })
    } catch (err) {
      // 错误提示已由 request 拦截器统一处理
    } finally {
      setLoading(false)
    }
  }

  return (
    <div className="login-page">
      <div className="login-shell">
        <div className="login-brand">
          <div className="login-brand-badge">PD</div>
          <Title level={2} style={{ color: '#fff', margin: '18px 0 8px' }}>
            项目交付管理系统
          </Title>
          <Text style={{ color: 'rgba(226,236,255,0.72)', letterSpacing: 1 }}>
            PROJECT DELIVERY MANAGEMENT
          </Text>

          <ul className="login-points">
            <li>项目全过程时间轴，阶段进度一目了然</li>
            <li>跨部门任务协同，责任与时限清晰</li>
            <li>审批、检验、验收全程留痕可追溯</li>
          </ul>

          <div className="login-brand-footer">© 2026 制造企业项目交付管理平台 · 毕业设计</div>
        </div>

        <div className="login-form-panel">
          <Title level={3} style={{ margin: 0 }}>
            账号登录
          </Title>
          <Text type="secondary">请使用企业分配的账号进入系统</Text>

          <Form
            layout="vertical"
            size="large"
            style={{ marginTop: 26 }}
            initialValues={{ username: 'zhangsan', password: '123456' }}
            onFinish={onFinish}
          >
            <Form.Item
              name="username"
              label="登录账号"
              rules={[{ required: true, message: '请输入登录账号' }]}
            >
              <Input prefix={<UserOutlined />} placeholder="如 zhangsan" allowClear />
            </Form.Item>

            <Form.Item
              name="password"
              label="密码"
              rules={[{ required: true, message: '请输入密码' }]}
            >
              <Input.Password prefix={<LockOutlined />} placeholder="请输入密码" />
            </Form.Item>

            <Button
              type="primary"
              htmlType="submit"
              block
              size="large"
              loading={loading}
              icon={<ArrowRightOutlined />}
              iconPosition="end"
            >
              登 录
            </Button>
          </Form>

          <div className="login-demo">
            <Text type="secondary" style={{ fontSize: 12 }}>
              演示账号：zhangsan / lisi / wangwu / admin，密码均为 123456
            </Text>
          </div>
        </div>
      </div>
    </div>
  )
}
