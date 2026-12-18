import { Button, Card, Tag, Typography, App as AntdApp } from 'antd'
import { CopyOutlined } from '@ant-design/icons'
import { copyText } from './copyText'
import type { Greeting } from '../types'

const STYLE_COLORS: Record<string, string> = {
  亮点直击型: 'blue',
  成果导向型: 'green',
  真诚稳重型: 'purple',
}

export default function GreetingCard({ greeting }: { greeting: Greeting }) {
  const { message } = AntdApp.useApp()

  const handleCopy = async () => {
    const ok = await copyText(greeting.text)
    if (ok) {
      message.success('已复制到剪贴板')
    } else {
      message.error('复制失败,请手动选中文本复制')
    }
  }

  return (
    <Card
      size="small"
      title={
        <span>
          <Tag color={STYLE_COLORS[greeting.style] ?? 'default'}>{greeting.style}</Tag>
          <Typography.Text type="secondary" style={{ fontSize: 12 }}>
            {greeting.text.length} 字
          </Typography.Text>
        </span>
      }
      extra={
        <Button size="small" icon={<CopyOutlined />} onClick={handleCopy}>
          一键复制
        </Button>
      }
    >
      <Typography.Paragraph style={{ marginBottom: 0, whiteSpace: 'pre-wrap' }}>
        {greeting.text}
      </Typography.Paragraph>
    </Card>
  )
}
