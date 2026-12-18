import { useEffect, useState } from 'react'
import {
  App as AntdApp,
  Button,
  Card,
  Empty,
  Input,
  List,
  Modal,
  Popconfirm,
  Spin,
  Tag,
  Typography,
  Upload,
} from 'antd'
import { DeleteOutlined, EditOutlined, InboxOutlined } from '@ant-design/icons'
import type { UploadFile } from 'antd'
import dayjs from 'dayjs'
import { api, errMsg } from '../api/client'
import { deleteResume, listResumes, updateResume, uploadResume } from '../api/resumes'
import type { ResumeDetail, ResumeListItem } from '../types'

async function fetchResumeDetail(id: number): Promise<ResumeDetail> {
  const { data } = await api.get<ResumeDetail>(`/resumes/${id}`)
  return data
}

export default function Resumes() {
  const { message } = AntdApp.useApp()
  const [items, setItems] = useState<ResumeListItem[]>([])
  const [loading, setLoading] = useState(true)
  const [uploading, setUploading] = useState(false)
  const [editing, setEditing] = useState<ResumeDetail | null>(null)
  const [editName, setEditName] = useState('')
  const [editText, setEditText] = useState('')
  const [saving, setSaving] = useState(false)
  const [fileList, setFileList] = useState<UploadFile[]>([])

  const refresh = () =>
    listResumes()
      .then((list) => setItems(list))
      .catch((e) => message.error(errMsg(e)))

  useEffect(() => {
    refresh().finally(() => setLoading(false))
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  const handleUpload = async (file: UploadFile) => {
    const raw = file.originFileObj
    if (!raw) return
    const lower = raw.name.toLowerCase()
    if (!lower.endsWith('.pdf') && !lower.endsWith('.docx')) {
      message.error('仅支持 PDF 或 Word(.docx)文件')
      return
    }
    if (raw.size > 10 * 1024 * 1024) {
      message.error('文件超过 10MB 上限')
      return
    }
    setUploading(true)
    try {
      const created = await uploadResume(raw)
      message.success(`「${created.name}」上传并解析成功,共 ${created.char_count} 字`)
      await refresh()
    } catch (e) {
      message.error(errMsg(e))
    } finally {
      setUploading(false)
      setFileList([])
    }
  }

  const openEdit = async (item: ResumeListItem) => {
    try {
      // 列表接口不含正文,编辑前拉取详情
      const detail = await fetchResumeDetail(item.id)
      setEditing(detail)
      setEditName(detail.name)
      setEditText(detail.content_text)
    } catch (e) {
      message.error(errMsg(e))
    }
  }

  const handleSave = async () => {
    if (!editing) return
    setSaving(true)
    try {
      await updateResume(editing.id, { name: editName, content_text: editText })
      message.success('保存成功')
      setEditing(null)
      await refresh()
    } catch (e) {
      message.error(errMsg(e))
    } finally {
      setSaving(false)
    }
  }

  const handleDelete = async (item: ResumeListItem) => {
    try {
      await deleteResume(item.id)
      message.success('已删除')
      await refresh()
    } catch (e) {
      message.error(errMsg(e))
    }
  }

  return (
    <Card
      title="我的简历"
      extra={<Typography.Text type="secondary">支持多份简历,生成时按职位选用</Typography.Text>}
    >
      <Upload.Dragger
        accept=".pdf,.docx"
        maxCount={1}
        fileList={fileList}
        beforeUpload={() => false}
        customRequest={() => undefined}
        onChange={({ fileList: fl }) => {
          setFileList(fl)
          const f = fl[fl.length - 1]
          if (f?.originFileObj) handleUpload(f)
        }}
        disabled={uploading}
        style={{ marginBottom: 16 }}
      >
        {uploading ? (
          <Spin tip="正在解析简历文本,请稍候...">
            <div style={{ padding: '20px 0' }} />
          </Spin>
        ) : (
          <>
            <p className="ant-upload-drag-icon">
              <InboxOutlined />
            </p>
            <p className="ant-upload-text">点击或拖拽简历文件到此处上传</p>
            <p className="ant-upload-hint">PDF / Word(.docx),≤ 10MB,解析后可在线编辑正文</p>
          </>
        )}
      </Upload.Dragger>

      {loading ? (
        <div style={{ textAlign: 'center', padding: 40 }}>
          <Spin />
        </div>
      ) : items.length === 0 ? (
        <Empty description="还没有简历,上传第一份吧" style={{ padding: 40 }} />
      ) : (
        <List
          dataSource={items}
          renderItem={(item) => (
            <List.Item
              actions={[
                <Button
                  key="edit"
                  type="link"
                  icon={<EditOutlined />}
                  onClick={() => openEdit(item)}
                >
                  查看编辑
                </Button>,
                <Popconfirm
                  key="del"
                  title="确定删除这份简历吗?"
                  description="删除后不可恢复;已生成的历史记录仍会保留内容快照"
                  onConfirm={() => handleDelete(item)}
                >
                  <Button type="link" danger icon={<DeleteOutlined />}>
                    删除
                  </Button>
                </Popconfirm>,
              ]}
            >
              <List.Item.Meta
                title={
                  <span>
                    {item.name} <Tag>{item.file_type.toUpperCase()}</Tag>
                  </span>
                }
                description={
                  <Typography.Text type="secondary" style={{ fontSize: 12 }}>
                    {item.char_count} 字 · 上传于{' '}
                    {dayjs(item.created_at).format('YYYY-MM-DD HH:mm')} · 原文件{' '}
                    {item.original_filename}
                  </Typography.Text>
                }
              />
            </List.Item>
          )}
        />
      )}

      <Modal
        title="查看 / 编辑简历"
        open={editing !== null}
        width={720}
        onCancel={() => setEditing(null)}
        footer={[
          <Button key="cancel" onClick={() => setEditing(null)}>
            取消
          </Button>,
          <Button key="save" type="primary" loading={saving} onClick={handleSave}>
            保存
          </Button>,
        ]}
      >
        <div style={{ display: 'flex', flexDirection: 'column', gap: 12, paddingTop: 8 }}>
          <div>
            <Typography.Text type="secondary">简历名称</Typography.Text>
            <Input
              style={{ marginTop: 4 }}
              value={editName}
              maxLength={100}
              onChange={(e) => setEditName(e.target.value)}
            />
          </div>
          <div>
            <Typography.Text type="secondary">
              简历正文(可直接修改,保存后用于生成匹配)
            </Typography.Text>
            <Input.TextArea
              style={{ marginTop: 4 }}
              rows={18}
              showCount
              value={editText}
              onChange={(e) => setEditText(e.target.value)}
            />
          </div>
        </div>
      </Modal>
    </Card>
  )
}
