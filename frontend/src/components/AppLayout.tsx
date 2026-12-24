import { Layout, Menu, Popconfirm, Typography, App as AntdApp } from 'antd'
import {
  MessageOutlined,
  FileTextOutlined,
  HistoryOutlined,
  LogoutOutlined,
} from '@ant-design/icons'
import { Outlet, useLocation, useNavigate } from 'react-router-dom'
import { useAuth } from '../auth/AuthContext'

const { Header, Content, Footer } = Layout

const MENU_ITEMS = [
  { key: '/', icon: <MessageOutlined />, label: '招呼语生成' },
  { key: '/resumes', icon: <FileTextOutlined />, label: '我的简历' },
  { key: '/history', icon: <HistoryOutlined />, label: '历史记录' },
]

export default function AppLayout() {
  const navigate = useNavigate()
  const location = useLocation()
  const { user, logout } = useAuth()
  const { message } = AntdApp.useApp()

  return (
    <Layout style={{ minHeight: '100vh' }}>
      <Header
        className="no-print"
        style={{
          display: 'flex',
          alignItems: 'center',
          gap: 24,
          background: '#fff',
          borderBottom: '1px solid #f0f0f0',
          paddingInline: 24,
        }}
      >
        <Typography.Title level={4} style={{ margin: 0, whiteSpace: 'nowrap' }}>
          招呼语助手
        </Typography.Title>
        <Menu
          mode="horizontal"
          selectedKeys={[location.pathname]}
          items={MENU_ITEMS}
          onClick={({ key }) => navigate(key)}
          style={{ flex: 1, minWidth: 320, borderBottom: 'none' }}
        />
        <Popconfirm
          title="确定退出登录吗?"
          onConfirm={() => {
            logout()
            message.success('已退出登录')
            navigate('/login')
          }}
        >
          <span style={{ cursor: 'pointer', whiteSpace: 'nowrap', color: '#666' }}>
            <LogoutOutlined /> {user?.username ?? ''}
          </span>
        </Popconfirm>
      </Header>
      <Content
        className="app-content-shell"
        style={{ padding: 24, maxWidth: 1280, width: '100%', margin: '0 auto' }}
      >
        <Outlet />
      </Content>
      <Footer className="no-print" style={{ textAlign: 'center', color: '#bbb', fontSize: 12 }}>
        招呼语助手 · AI 生成内容仅供参考,请核实后使用
      </Footer>
    </Layout>
  )
}
