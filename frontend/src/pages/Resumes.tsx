import { useEffect, useRef, useState } from 'react'
import {
  Alert,
  App as AntdApp,
  Button,
  Card,
  Col,
  Collapse,
  Dropdown,
  Empty,
  Input,
  Modal,
  Popconfirm,
  Row,
  Segmented,
  Select,
  Space,
  Spin,
  Tag,
  Tooltip,
  Typography,
  Upload,
} from 'antd'
import {
  DeleteOutlined,
  EditOutlined,
  FilePdfOutlined,
  FileTextOutlined,
  FileWordOutlined,
  InboxOutlined,
  LayoutOutlined,
  PlusOutlined,
  PrinterOutlined,
  ReloadOutlined,
  SaveOutlined,
  ThunderboltOutlined,
} from '@ant-design/icons'
import type { MenuProps, UploadFile } from 'antd'
import dayjs from 'dayjs'
import { errMsg } from '../api/client'
import {
  deleteResume,
  getResume,
  listResumes,
  structureResume,
  updateResume,
  uploadResume,
} from '../api/resumes'
import ResumePreview from '../components/resume/ResumePreview'
import SectionEditModal from '../components/resume/SectionEditModal'
import type {
  ResumeDetail,
  ResumeListItem,
  ResumeSectionKey,
  ResumeTemplateStyle,
  StructuredResume,
} from '../types'

const TEMPLATE_OPTIONS: { value: ResumeTemplateStyle; label: string }[] = [
  { value: 'classic', label: '经典商务' },
  { value: 'minimal', label: '现代极简' },
  { value: 'tech', label: '技术紧凑' },
]

const EMPTY_STRUCTURED: StructuredResume = {
  basic: {
    name: '',
    title: '',
    phone: '',
    email: '',
    location: '',
    experience_years: '',
    education_level: '',
    links: [],
  },
  summary: [],
  skills: [],
  work_experience: [],
  projects: [],
  education: [],
  extras: [],
}

const SECTION_MENU_ITEMS: { key: ResumeSectionKey; label: string }[] = [
  { key: 'basic', label: '基本信息' },
  { key: 'summary', label: '个人优势' },
  { key: 'skills', label: '专业技能' },
  { key: 'work_experience', label: '工作经历' },
  { key: 'projects', label: '项目经历' },
  { key: 'education', label: '教育背景' },
  { key: 'extras', label: '其他补充(证书/荣誉等)' },
]

export default function Resumes() {
  const { message } = AntdApp.useApp()
  const [items, setItems] = useState<ResumeListItem[]>([])
  const [listLoading, setListLoading] = useState(true)
  const [uploading, setUploading] = useState(false)
  const [fileList, setFileList] = useState<UploadFile[]>([])

  const [selectedId, setSelectedId] = useState<number | null>(null)
  const [detail, setDetail] = useState<ResumeDetail | null>(null)
  const [detailLoading, setDetailLoading] = useState(false)
  const [structuringId, setStructuringId] = useState<number | null>(null)

  const [viewMode, setViewMode] = useState<'template' | 'raw'>('template')
  const [rawText, setRawText] = useState('')
  const [savingRaw, setSavingRaw] = useState(false)

  const [editingSection, setEditingSection] = useState<ResumeSectionKey | null>(null)
  const [savingSection, setSavingSection] = useState(false)

  const [renameOpen, setRenameOpen] = useState(false)
  const [renameValue, setRenameValue] = useState('')
  const [renaming, setRenaming] = useState(false)

  const activeIdRef = useRef<number | null>(null)

  const syncListItem = (updated: ResumeDetail) => {
    setItems((prev) =>
      prev.map((it) =>
        it.id === updated.id
          ? {
              id: updated.id,
              name: updated.name,
              original_filename: updated.original_filename,
              file_type: updated.file_type,
              char_count: updated.char_count,
              has_structured: updated.has_structured,
              template_style: updated.template_style,
              created_at: updated.created_at,
              updated_at: updated.updated_at,
            }
          : it,
      ),
    )
  }

  const loadDetail = async (id: number) => {
    activeIdRef.current = id
    setSelectedId(id)
    setDetailLoading(true)
    try {
      const data = await getResume(id)
      if (activeIdRef.current !== id) return
      setDetail(data)
      setRawText(data.content_text)
    } catch (e) {
      if (activeIdRef.current === id) {
        message.error(errMsg(e))
      }
    } finally {
      if (activeIdRef.current === id) {
        setDetailLoading(false)
      }
    }
  }

  const refreshList = async (preferredId?: number | null) => {
    try {
      const list = await listResumes()
      setItems(list)
      if (list.length === 0) {
        activeIdRef.current = null
        setSelectedId(null)
        setDetail(null)
        setRawText('')
        return
      }
      const targetId =
        preferredId !== undefined
          ? preferredId
          : activeIdRef.current && list.some((i) => i.id === activeIdRef.current)
            ? activeIdRef.current
            : list[0].id
      if (targetId !== null) {
        await loadDetail(targetId)
      }
    } catch (e) {
      message.error(errMsg(e))
    }
  }

  useEffect(() => {
    refreshList().finally(() => setListLoading(false))
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  const runStructure = async (id: number, quietStart = false) => {
    setStructuringId(id)
    if (!quietStart) {
      message.info('AI 正在解析简历结构并按模板排版,约需 10~40 秒…')
    }
    try {
      const updated = await structureResume(id)
      syncListItem(updated)
      if (activeIdRef.current === id) {
        setDetail(updated)
        setRawText(updated.content_text)
        setViewMode('template')
      }
      message.success('智能排版完成,已按模块结构化呈现')
    } catch (e) {
      message.error(`智能排版失败:${errMsg(e)}(原文已保留,可随时点击重试)`)
    } finally {
      setStructuringId((cur) => (cur === id ? null : cur))
    }
  }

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
      message.success(`「${created.name}」上传成功,正在自动进行 AI 结构化排版…`)
      const list = await listResumes()
      setItems(list)
      activeIdRef.current = created.id
      setSelectedId(created.id)
      setDetail(created)
      setRawText(created.content_text)
      setViewMode('template')
      setUploading(false)
      setFileList([])
      // 上传完成后自动触发 AI 区块化排版
      await runStructure(created.id, true)
    } catch (e) {
      message.error(errMsg(e))
      setUploading(false)
      setFileList([])
    }
  }

  const handleDelete = async (item: ResumeListItem) => {
    try {
      await deleteResume(item.id)
      message.success('已删除')
      const remaining = items.filter((i) => i.id !== item.id)
      setItems(remaining)
      if (selectedId === item.id) {
        if (remaining.length > 0) {
          await loadDetail(remaining[0].id)
        } else {
          activeIdRef.current = null
          setSelectedId(null)
          setDetail(null)
          setRawText('')
        }
      }
    } catch (e) {
      message.error(errMsg(e))
    }
  }

  const handleTemplateChange = async (style: ResumeTemplateStyle) => {
    if (!detail) return
    const prev = detail.template_style
    setDetail({ ...detail, template_style: style })
    try {
      const updated = await updateResume(detail.id, { template_style: style })
      setDetail(updated)
      syncListItem(updated)
    } catch (e) {
      setDetail({ ...detail, template_style: prev })
      message.error(errMsg(e))
    }
  }

  const handleSaveSection = async (nextStructured: StructuredResume) => {
    if (!detail) return
    setSavingSection(true)
    try {
      const updated = await updateResume(detail.id, { structured: nextStructured })
      setDetail(updated)
      setRawText(updated.content_text)
      syncListItem(updated)
      setEditingSection(null)
      message.success('区块已更新并同步至简历正文')
    } catch (e) {
      message.error(errMsg(e))
    } finally {
      setSavingSection(false)
    }
  }

  const handleSaveRaw = async (reStructureAfter = false) => {
    if (!detail) return
    setSavingRaw(true)
    try {
      const updated = await updateResume(detail.id, { content_text: rawText })
      setDetail(updated)
      syncListItem(updated)
      message.success('原始文本已保存')
      if (reStructureAfter) {
        setSavingRaw(false)
        await runStructure(detail.id)
        return
      }
    } catch (e) {
      message.error(errMsg(e))
    } finally {
      setSavingRaw(false)
    }
  }

  const handleRename = async () => {
    if (!detail) return
    const trimmed = renameValue.trim()
    if (!trimmed) {
      message.warning('简历名称不能为空')
      return
    }
    setRenaming(true)
    try {
      const updated = await updateResume(detail.id, { name: trimmed })
      setDetail(updated)
      syncListItem(updated)
      setRenameOpen(false)
      message.success('重命名成功')
    } catch (e) {
      message.error(errMsg(e))
    } finally {
      setRenaming(false)
    }
  }

  const addSectionMenu: MenuProps = {
    items: SECTION_MENU_ITEMS.map((s) => ({ key: s.key, label: s.label })),
    onClick: ({ key }) => setEditingSection(key as ResumeSectionKey),
  }

  const isStructuringCurrent = detail !== null && structuringId === detail.id
  const rawDirty = detail !== null && rawText !== detail.content_text

  return (
    <Row gutter={[16, 16]} align="top">
      {/* 左侧栏:上传 + 简历清单 */}
      <Col xs={24} lg={7} xl={6} className="no-print">
        <Card
          size="small"
          title="我的简历"
          extra={<Typography.Text type="secondary">{items.length} 份</Typography.Text>}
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
            disabled={uploading || structuringId !== null}
            style={{ marginBottom: 14, padding: '8px 0' }}
          >
            {uploading ? (
              <Spin tip="正在解析文件…">
                <div style={{ padding: '12px 0' }} />
              </Spin>
            ) : (
              <div style={{ padding: '4px 8px' }}>
                <p style={{ margin: '0 0 4px', fontSize: 22, color: '#3b5bdb' }}>
                  <InboxOutlined />
                </p>
                <p style={{ margin: 0, fontSize: 13, fontWeight: 500 }}>点击或拖拽上传简历</p>
                <p style={{ margin: '2px 0 0', fontSize: 12, color: '#8c8c8c' }}>
                  PDF / Word(.docx) ≤10MB,自动智能排版
                </p>
              </div>
            )}
          </Upload.Dragger>

          {listLoading ? (
            <div style={{ textAlign: 'center', padding: 32 }}>
              <Spin />
            </div>
          ) : items.length === 0 ? (
            <Empty
              image={Empty.PRESENTED_IMAGE_SIMPLE}
              description="上传第一份简历开始体验"
              style={{ padding: '20px 0' }}
            />
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
              {items.map((item) => {
                const active = item.id === selectedId
                const parsingThis = structuringId === item.id
                return (
                  <div
                    key={item.id}
                    className={`resume-sidebar-item ${active ? 'active' : ''}`}
                    onClick={() => {
                      if (item.id !== selectedId) loadDetail(item.id)
                    }}
                  >
                    <div
                      style={{
                        display: 'flex',
                        justifyContent: 'space-between',
                        alignItems: 'flex-start',
                        gap: 8,
                      }}
                    >
                      <Typography.Text
                        strong
                        ellipsis={{ tooltip: item.name }}
                        style={{ fontSize: 14, flex: 1 }}
                      >
                        {item.file_type === 'pdf' ? (
                          <FilePdfOutlined style={{ color: '#e03131', marginRight: 6 }} />
                        ) : (
                          <FileWordOutlined style={{ color: '#2b44b5', marginRight: 6 }} />
                        )}
                        {item.name}
                      </Typography.Text>
                      <Popconfirm
                        title="确定删除这份简历吗?"
                        description="删除后不可恢复;历史生成记录仍会保留快照"
                        onConfirm={(e) => {
                          e?.stopPropagation()
                          handleDelete(item)
                        }}
                        onCancel={(e) => e?.stopPropagation()}
                      >
                        <Button
                          type="text"
                          size="small"
                          danger
                          icon={<DeleteOutlined />}
                          onClick={(e) => e.stopPropagation()}
                          style={{ marginTop: -2, marginRight: -6 }}
                        />
                      </Popconfirm>
                    </div>

                    <div
                      style={{
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'space-between',
                        marginTop: 8,
                        gap: 6,
                      }}
                    >
                      <Space size={4}>
                        {parsingThis ? (
                          <Tag color="processing" style={{ marginInlineEnd: 0 }}>
                            排版中…
                          </Tag>
                        ) : item.has_structured ? (
                          <Tag color="blue" style={{ marginInlineEnd: 0 }}>
                            已模板化
                          </Tag>
                        ) : (
                          <Tag style={{ marginInlineEnd: 0 }}>纯文本</Tag>
                        )}
                        <Typography.Text type="secondary" style={{ fontSize: 12 }}>
                          {item.char_count} 字
                        </Typography.Text>
                      </Space>
                      <Typography.Text type="secondary" style={{ fontSize: 11 }}>
                        {dayjs(item.updated_at).format('MM-DD HH:mm')}
                      </Typography.Text>
                    </div>
                  </div>
                )
              })}
            </div>
          )}
        </Card>
      </Col>

      {/* 右侧主画布:简历模板呈现与编辑 */}
      <Col xs={24} lg={17} xl={18}>
        {detailLoading ? (
          <Card style={{ textAlign: 'center', padding: 80 }}>
            <Spin size="large" tip="加载简历内容…">
              <div style={{ height: 80 }} />
            </Spin>
          </Card>
        ) : !detail ? (
          <Card style={{ textAlign: 'center', padding: 80 }}>
            <Empty
              image={Empty.PRESENTED_IMAGE_SIMPLE}
              description="在左侧上传或选择一份简历,这里将以规范的模块模板呈现"
            />
          </Card>
        ) : (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
            {/* 顶部操作工具栏 */}
            <Card size="small" className="no-print" styles={{ body: { padding: '12px 16px' } }}>
              <div
                style={{
                  display: 'flex',
                  flexWrap: 'wrap',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  gap: 12,
                }}
              >
                <div style={{ display: 'flex', alignItems: 'center', gap: 8, minWidth: 0 }}>
                  <Typography.Title level={5} style={{ margin: 0 }} ellipsis>
                    {detail.name}
                  </Typography.Title>
                  <Tooltip title="重命名">
                    <Button
                      size="small"
                      type="text"
                      icon={<EditOutlined />}
                      onClick={() => {
                        setRenameValue(detail.name)
                        setRenameOpen(true)
                      }}
                    />
                  </Tooltip>
                  <Typography.Text type="secondary" style={{ fontSize: 12 }}>
                    {detail.char_count} 字 · {detail.original_filename}
                  </Typography.Text>
                </div>

                <Space wrap size={8}>
                  <Segmented
                    size="middle"
                    value={viewMode}
                    onChange={(v) => setViewMode(v as 'template' | 'raw')}
                    options={[
                      { label: '模板视图', value: 'template', icon: <LayoutOutlined /> },
                      { label: '原始文本', value: 'raw', icon: <FileTextOutlined /> },
                    ]}
                  />

                  {viewMode === 'template' && detail.structured && (
                    <>
                      <Select
                        size="middle"
                        style={{ width: 112 }}
                        value={detail.template_style}
                        options={TEMPLATE_OPTIONS}
                        onChange={handleTemplateChange}
                      />

                      <Dropdown menu={addSectionMenu} trigger={['click']}>
                        <Button icon={<PlusOutlined />}>编辑区块</Button>
                      </Dropdown>

                      <Popconfirm
                        title="重新进行 AI 智能排版?"
                        description="将按当前原始文本重新拆解区块,覆盖你对模板区块的手动调整"
                        onConfirm={() => runStructure(detail.id)}
                      >
                        <Tooltip title="按原始文本重新 AI 拆块">
                          <Button
                            icon={<ReloadOutlined />}
                            loading={isStructuringCurrent}
                            disabled={structuringId !== null && !isStructuringCurrent}
                          >
                            重新排版
                          </Button>
                        </Tooltip>
                      </Popconfirm>

                      <Tooltip title="打印或另存为 PDF">
                        <Button icon={<PrinterOutlined />} onClick={() => window.print()}>
                          导出 PDF
                        </Button>
                      </Tooltip>
                    </>
                  )}
                </Space>
              </div>
            </Card>

            {/* 内容主体 */}
            {viewMode === 'template' ? (
              isStructuringCurrent ? (
                <Card style={{ textAlign: 'center', padding: '72px 24px' }}>
                  <Spin
                    size="large"
                    tip="AI 正在将简历内容拆分为标准区块(基本信息 / 优势 / 技能 / 工作 / 项目 / 教育)…"
                  >
                    <div style={{ height: 96 }} />
                  </Spin>
                  <Typography.Text type="secondary" style={{ fontSize: 12 }}>
                    预计需要 10~40 秒,仅忠实提取原文信息,不会凭空编造
                  </Typography.Text>
                </Card>
              ) : detail.structured ? (
                <>
                  <div className="no-print" style={{ paddingLeft: 4 }}>
                    <Typography.Text type="secondary" style={{ fontSize: 12 }}>
                      提示:鼠标悬停在任意简历区块上,点击右上角「编辑」可就地修改该区块,保存后自动同步用于招呼语匹配。
                    </Typography.Text>
                  </div>
                  <ResumePreview
                    data={detail.structured}
                    templateStyle={detail.template_style}
                    fallbackTitle={detail.name}
                    onEditSection={(sec) => setEditingSection(sec)}
                  />
                </>
              ) : (
                <Card>
                  <div style={{ textAlign: 'center', padding: '32px 16px 24px' }}>
                    <LayoutOutlined style={{ fontSize: 40, color: '#3b5bdb', marginBottom: 12 }} />
                    <Typography.Title level={4} style={{ marginBottom: 8 }}>
                      这份简历尚未进行结构化排版
                    </Typography.Title>
                    <Typography.Paragraph
                      type="secondary"
                      style={{ maxWidth: 480, margin: '0 auto 20px' }}
                    >
                      点击下方按钮,AI 将把纯文本简历智能拆分为「个人名片、个人优势、专业技能、工作经历、项目经历、教育背景」等标准区块,并以精美的简历模板清晰呈现。
                    </Typography.Paragraph>
                    <Space>
                      <Button
                        type="primary"
                        size="large"
                        icon={<ThunderboltOutlined />}
                        loading={isStructuringCurrent}
                        disabled={structuringId !== null}
                        onClick={() => runStructure(detail.id)}
                      >
                        一键 AI 智能排版
                      </Button>
                      <Button size="large" onClick={() => setViewMode('raw')}>
                        查看原始文本
                      </Button>
                    </Space>
                  </div>

                  <Collapse
                    ghost
                    items={[
                      {
                        key: 'preview-raw',
                        label: '展开预览当前提取的原始纯文本',
                        children: (
                          <Typography.Paragraph
                            style={{
                              whiteSpace: 'pre-wrap',
                              marginBottom: 0,
                              maxHeight: 360,
                              overflowY: 'auto',
                              background: '#fafafa',
                              padding: 14,
                              borderRadius: 6,
                              fontSize: 13,
                            }}
                          >
                            {detail.content_text}
                          </Typography.Paragraph>
                        ),
                      },
                    ]}
                  />
                </Card>
              )
            ) : (
              <Card
                size="small"
                title="原始文本视图"
                extra={
                  <Space>
                    <Button
                      icon={<SaveOutlined />}
                      disabled={!rawDirty}
                      loading={savingRaw}
                      onClick={() => handleSaveRaw(false)}
                    >
                      保存原文
                    </Button>
                    <Button
                      type="primary"
                      icon={<ThunderboltOutlined />}
                      loading={savingRaw || isStructuringCurrent}
                      disabled={structuringId !== null && !isStructuringCurrent}
                      onClick={() => handleSaveRaw(true)}
                    >
                      {rawDirty ? '保存并智能排版' : '按原文智能排版'}
                    </Button>
                  </Space>
                }
              >
                <Alert
                  type="info"
                  showIcon
                  style={{ marginBottom: 12 }}
                  message="说明:原始文本可直接核对 PDF/Word 提取是否有漏字;修改后可点「保存并智能排版」同步刷新模板视图。"
                />
                <Input.TextArea
                  rows={22}
                  showCount
                  value={rawText}
                  onChange={(e) => setRawText(e.target.value)}
                />
              </Card>
            )}
          </div>
        )}
      </Col>

      {/* 区块级结构化编辑弹窗 */}
      <SectionEditModal
        open={editingSection !== null}
        section={editingSection}
        data={detail?.structured ?? EMPTY_STRUCTURED}
        saving={savingSection}
        onCancel={() => setEditingSection(null)}
        onSave={handleSaveSection}
      />

      {/* 重命名弹窗 */}
      <Modal
        title="重命名简历"
        open={renameOpen}
        onCancel={() => setRenameOpen(false)}
        onOk={handleRename}
        confirmLoading={renaming}
        okText="保存"
        cancelText="取消"
      >
        <Input
          style={{ marginTop: 8 }}
          value={renameValue}
          maxLength={100}
          placeholder="请输入简历名称"
          onChange={(e) => setRenameValue(e.target.value)}
          onPressEnter={handleRename}
        />
      </Modal>
    </Row>
  )
}
