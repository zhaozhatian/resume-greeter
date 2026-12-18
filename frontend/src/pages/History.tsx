import { useEffect, useState } from 'react'
import {
  App as AntdApp,
  Badge,
  Button,
  Card,
  Collapse,
  Drawer,
  Popconfirm,
  Space,
  Table,
  Tag,
  Typography,
} from 'antd'
import type { ColumnsType, TablePaginationConfig } from 'antd/es/table'
import dayjs from 'dayjs'
import { deleteGeneration, getGeneration, listGenerations } from '../api/generations'
import { errMsg } from '../api/client'
import ResultView, { scoreColor } from '../components/ResultView'
import type { GenerationDetail, GenerationListItem } from '../types'

export default function History() {
  const { message } = AntdApp.useApp()
  const [items, setItems] = useState<GenerationListItem[]>([])
  const [total, setTotal] = useState(0)
  const [page, setPage] = useState(1)
  const [pageSize, setPageSize] = useState(20)
  const [loading, setLoading] = useState(true)
  const [detail, setDetail] = useState<GenerationDetail | null>(null)
  const [detailLoading, setDetailLoading] = useState(false)

  const refresh = async (p = page, ps = pageSize) => {
    setLoading(true)
    try {
      const data = await listGenerations({ page: p, page_size: ps })
      setItems(data.items)
      setTotal(data.total)
    } catch (e) {
      message.error(errMsg(e))
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    refresh()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  const openDetail = async (id: number) => {
    setDetailLoading(true)
    try {
      setDetail(await getGeneration(id))
    } catch (e) {
      message.error(errMsg(e))
    } finally {
      setDetailLoading(false)
    }
  }

  const handleDelete = async (id: number) => {
    try {
      await deleteGeneration(id)
      message.success('已删除')
      if (detail?.id === id) setDetail(null)
      await refresh()
    } catch (e) {
      message.error(errMsg(e))
    }
  }

  const handleTableChange = (pagination: TablePaginationConfig) => {
    const p = pagination.current ?? 1
    const ps = pagination.pageSize ?? 20
    setPage(p)
    setPageSize(ps)
    refresh(p, ps)
  }

  const columns: ColumnsType<GenerationListItem> = [
    {
      title: '时间',
      width: 150,
      render: (_, r) => dayjs(r.created_at).format('YYYY-MM-DD HH:mm'),
    },
    { title: '简历', dataIndex: 'resume_name_snapshot', width: 160, ellipsis: true },
    {
      title: '职位',
      dataIndex: 'job_title',
      width: 200,
      ellipsis: true,
      render: (v) => v || <Typography.Text type="secondary">未填写</Typography.Text>,
    },
    {
      title: '匹配度',
      dataIndex: 'total_score',
      width: 110,
      render: (v) =>
        v === null ? (
          '-'
        ) : (
          <Badge color={scoreColor(v)} text={<strong>{v} 分</strong>} />
        ),
      sorter: false,
    },
    {
      title: '操作',
      width: 150,
      render: (_, r) => (
        <Space>
          <Button type="link" size="small" onClick={() => openDetail(r.id)}>
            查看
          </Button>
          <Popconfirm title="确定删除这条记录吗?" onConfirm={() => handleDelete(r.id)}>
            <Button type="link" size="small" danger>
              删除
            </Button>
          </Popconfirm>
        </Space>
      ),
    },
  ]

  return (
    <Card title="历史记录" extra={<Typography.Text type="secondary">生成结果自动保存,可随时回看与复制</Typography.Text>}>
      <Table
        rowKey="id"
        columns={columns}
        dataSource={items}
        loading={loading}
        pagination={{
          current: page,
          pageSize,
          total,
          showSizeChanger: true,
          showTotal: (t) => `共 ${t} 条`,
        }}
        onChange={handleTableChange}
      />

      <Drawer
        title={
          detail ? (
            <span>
              {detail.job_title || '生成记录'}
              <Tag style={{ marginLeft: 8 }} color="blue">
                {detail.resume_name_snapshot}
              </Tag>
            </span>
          ) : (
            '生成记录'
          )
        }
        placement="right"
        width={640}
        open={detail !== null}
        onClose={() => setDetail(null)}
        destroyOnClose
      >
        {detailLoading || !detail ? (
          <div style={{ textAlign: 'center', padding: 60 }}>
            <Typography.Text type="secondary">加载中...</Typography.Text>
          </div>
        ) : detail.result ? (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
            <ResultView result={detail.result} />
            <Collapse
              items={[
                {
                  key: 'jd',
                  label: '当时的职位描述',
                  children: (
                    <Typography.Paragraph style={{ whiteSpace: 'pre-wrap', marginBottom: 0 }}>
                      {detail.job_text}
                    </Typography.Paragraph>
                  ),
                },
              ]}
            />
          </div>
        ) : (
          <Typography.Text type="danger">
            记录内容缺失({detail.error_message || '解析失败'})
          </Typography.Text>
        )}
      </Drawer>
    </Card>
  )
}
