import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { App as AntdApp, Button, Card, Form, Input, Tabs, Typography } from 'antd'
import { LockOutlined, UserOutlined } from '@ant-design/icons'
import { fetchMe, login, register } from '../api/auth'
import { setToken } from '../api/token'
import { errMsg } from '../api/client'
import { useAuth } from '../auth/AuthContext'

interface FormValues {
  username: string
  password: string
}

export default function Login() {
  const navigate = useNavigate()
  const { login: onLoginSuccess } = useAuth()
  const { message } = AntdApp.useApp()
  const [loading, setLoading] = useState<'login' | 'register' | null>(null)

  const handleLogin = async (values: FormValues) => {
    setLoading('login')
    try {
      const { access_token } = await login(values.username.trim(), values.password)
      // 必须先落 localStorage 再调 fetchMe:请求拦截器从 localStorage 取 token 注入
      // Authorization 头,顺序反了会导致 /me 无凭证返回 401
      setToken(access_token)
      const me = await fetchMe()
      onLoginSuccess(access_token, me)
      message.success(`欢迎回来,${me.username}`)
      navigate('/', { replace: true })
    } catch (e) {
      message.error(errMsg(e))
    } finally {
      setLoading(null)
    }
  }

  const handleRegister = async (values: FormValues) => {
    setLoading('register')
    try {
      await register(values.username.trim(), values.password)
      message.success('注册成功,请登录')
      // 注册成功后直接走登录,省一次输入
      const { access_token } = await login(values.username.trim(), values.password)
      // 必须先落 localStorage 再调 fetchMe:请求拦截器从 localStorage 取 token 注入
      // Authorization 头,顺序反了会导致 /me 无凭证返回 401
      setToken(access_token)
      const me = await fetchMe()
      onLoginSuccess(access_token, me)
      navigate('/', { replace: true })
    } catch (e) {
      message.error(errMsg(e))
    } finally {
      setLoading(null)
    }
  }

  const commonForm = (onFinish: (v: FormValues) => void, btnKey: 'login' | 'register') => (
    <Form onFinish={onFinish} autoComplete="off">
      <Form.Item
        name="username"
        rules={[
          { required: true, message: '请输入用户名' },
          { min: 3, max: 30, message: '用户名长度 3~30 个字符' },
        ]}
      >
        <Input prefix={<UserOutlined />} placeholder="用户名(3~30 个字符)" size="large" />
      </Form.Item>
      <Form.Item
        name="password"
        rules={[
          { required: true, message: '请输入密码' },
          { min: 6, max: 64, message: '密码长度 6~64 个字符' },
        ]}
      >
        <Input.Password prefix={<LockOutlined />} placeholder="密码(至少 6 位)" size="large" />
      </Form.Item>
      <Form.Item style={{ marginBottom: 0 }}>
        <Button
          type="primary"
          htmlType="submit"
          size="large"
          block
          loading={loading === btnKey}
        >
          {btnKey === 'login' ? '登录' : '注册并登录'}
        </Button>
      </Form.Item>
    </Form>
  )

  return (
    <div
      style={{
        minHeight: '100vh',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        background: '#f5f6fa',
        padding: 16,
      }}
    >
      <Card style={{ width: 400 }}>
        <Typography.Title level={3} style={{ textAlign: 'center', marginBottom: 4 }}>
          招呼语助手
        </Typography.Title>
        <Typography.Paragraph
          type="secondary"
          style={{ textAlign: 'center', marginBottom: 24 }}
        >
          AI 帮你写出让 HR 一眼注意到的招呼语
        </Typography.Paragraph>
        <Tabs
          centered
          items={[
            { key: 'login', label: '登录', children: commonForm(handleLogin, 'login') },
            { key: 'register', label: '注册', children: commonForm(handleRegister, 'register') },
          ]}
        />
      </Card>
    </div>
  )
}
