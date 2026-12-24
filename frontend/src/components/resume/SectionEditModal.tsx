import { useEffect, useState } from 'react'
import { Button, Card, Col, Input, Modal, Row, Space, Typography } from 'antd'
import { ArrowDownOutlined, ArrowUpOutlined, DeleteOutlined, PlusOutlined } from '@ant-design/icons'
import type {
  ResumeEducationItem,
  ResumeExtraSection,
  ResumeProjectItem,
  ResumeSectionKey,
  ResumeSkillGroup,
  ResumeWorkItem,
  StructuredResume,
} from '../../types'

const SECTION_TITLES: Record<ResumeSectionKey, string> = {
  basic: '编辑基本信息',
  summary: '编辑个人优势',
  skills: '编辑专业技能',
  work_experience: '编辑工作经历',
  projects: '编辑项目经历',
  education: '编辑教育背景',
  extras: '编辑其他补充信息',
}

interface SectionEditModalProps {
  open: boolean
  section: ResumeSectionKey | null
  data: StructuredResume
  saving: boolean
  onCancel: () => void
  onSave: (next: StructuredResume) => Promise<void>
}

function splitLines(text: string): string[] {
  return text
    .split(/\r?\n/)
    .map((s) => s.trim())
    .filter(Boolean)
}

function splitTags(text: string): string[] {
  return text
    .split(/[，,、/\n]+/)
    .map((s) => s.trim())
    .filter(Boolean)
}

function moveItem<T>(arr: T[], idx: number, dir: -1 | 1): T[] {
  const target = idx + dir
  if (target < 0 || target >= arr.length) return arr
  const copy = [...arr]
  ;[copy[idx], copy[target]] = [copy[target], copy[idx]]
  return copy
}

export default function SectionEditModal({
  open,
  section,
  data,
  saving,
  onCancel,
  onSave,
}: SectionEditModalProps) {
  const [draft, setDraft] = useState<StructuredResume>(data)
  // 用纯文本草稿编辑“多行要点 / 逗号分隔技能”,避免输入过程中过滤空格和换行
  const [linksText, setLinksText] = useState('')
  const [summaryText, setSummaryText] = useState('')
  const [skillInputs, setSkillInputs] = useState<string[]>([])
  const [workHighlights, setWorkHighlights] = useState<string[]>([])
  const [projTechInputs, setProjTechInputs] = useState<string[]>([])
  const [projHighlights, setProjHighlights] = useState<string[]>([])
  const [eduHighlights, setEduHighlights] = useState<string[]>([])
  const [extraItemsText, setExtraItemsText] = useState<string[]>([])

  useEffect(() => {
    if (!open || !section) return
    const cloned: StructuredResume = JSON.parse(JSON.stringify(data))
    // 若用户点击“添加某区块”但原本为空,自动塞入一条空白项方便直接填写
    if (section === 'skills' && cloned.skills.length === 0) {
      cloned.skills.push({ category: '核心技能', items: [] })
    }
    if (section === 'work_experience' && cloned.work_experience.length === 0) {
      cloned.work_experience.push({
        company: '',
        role: '',
        period: '',
        location: '',
        highlights: [],
      })
    }
    if (section === 'projects' && cloned.projects.length === 0) {
      cloned.projects.push({
        name: '',
        role: '',
        period: '',
        tech_stack: [],
        summary: '',
        highlights: [],
      })
    }
    if (section === 'education' && cloned.education.length === 0) {
      cloned.education.push({
        school: '',
        major: '',
        degree: '',
        period: '',
        highlights: [],
      })
    }
    if (section === 'extras' && cloned.extras.length === 0) {
      cloned.extras.push({ title: '证书与荣誉', items: [] })
    }

    setDraft(cloned)
    setLinksText(cloned.basic.links.join('\n'))
    setSummaryText(cloned.summary.join('\n'))
    setSkillInputs(cloned.skills.map((g) => g.items.join('、')))
    setWorkHighlights(cloned.work_experience.map((w) => w.highlights.join('\n')))
    setProjTechInputs(cloned.projects.map((p) => p.tech_stack.join(', ')))
    setProjHighlights(cloned.projects.map((p) => p.highlights.join('\n')))
    setEduHighlights(cloned.education.map((e) => e.highlights.join('\n')))
    setExtraItemsText(cloned.extras.map((ex) => ex.items.join('\n')))
  }, [open, section, data])

  if (!section) return null

  const handleConfirm = async () => {
    const next: StructuredResume = JSON.parse(JSON.stringify(draft))
    if (section === 'basic') {
      next.basic.links = splitLines(linksText)
    } else if (section === 'summary') {
      next.summary = splitLines(summaryText)
    } else if (section === 'skills') {
      next.skills = next.skills
        .map((g, i) => ({
          category: g.category.trim(),
          items: splitTags(skillInputs[i] ?? ''),
        }))
        .filter((g) => g.category || g.items.length > 0)
    } else if (section === 'work_experience') {
      next.work_experience = next.work_experience
        .map((w, i) => ({
          company: w.company.trim(),
          role: w.role.trim(),
          period: w.period.trim(),
          location: w.location.trim(),
          highlights: splitLines(workHighlights[i] ?? ''),
        }))
        .filter((w) => w.company || w.role || w.highlights.length > 0)
    } else if (section === 'projects') {
      next.projects = next.projects
        .map((p, i) => ({
          name: p.name.trim(),
          role: p.role.trim(),
          period: p.period.trim(),
          tech_stack: splitTags(projTechInputs[i] ?? ''),
          summary: p.summary.trim(),
          highlights: splitLines(projHighlights[i] ?? ''),
        }))
        .filter((p) => p.name || p.summary || p.highlights.length > 0)
    } else if (section === 'education') {
      next.education = next.education
        .map((e, i) => ({
          school: e.school.trim(),
          major: e.major.trim(),
          degree: e.degree.trim(),
          period: e.period.trim(),
          highlights: splitLines(eduHighlights[i] ?? ''),
        }))
        .filter((e) => e.school || e.major || e.degree)
    } else if (section === 'extras') {
      next.extras = next.extras
        .map((ex, i) => ({
          title: ex.title.trim(),
          items: splitLines(extraItemsText[i] ?? ''),
        }))
        .filter((ex) => ex.title || ex.items.length > 0)
    }
    await onSave(next)
  }

  return (
    <Modal
      title={SECTION_TITLES[section]}
      open={open}
      width={720}
      onCancel={onCancel}
      destroyOnClose
      footer={[
        <Button key="cancel" onClick={onCancel}>
          取消
        </Button>,
        <Button key="save" type="primary" loading={saving} onClick={handleConfirm}>
          保存并同步正文
        </Button>,
      ]}
    >
      <div style={{ maxHeight: '68vh', overflowY: 'auto', paddingRight: 4, paddingTop: 8 }}>
        {/* 1. 基本信息 */}
        {section === 'basic' && (
          <Row gutter={[12, 12]}>
            <Col xs={24} sm={12}>
              <Typography.Text type="secondary">姓名</Typography.Text>
              <Input
                style={{ marginTop: 4 }}
                value={draft.basic.name}
                onChange={(e) =>
                  setDraft({ ...draft, basic: { ...draft.basic, name: e.target.value } })
                }
              />
            </Col>
            <Col xs={24} sm={12}>
              <Typography.Text type="secondary">求职意向 / 头衔</Typography.Text>
              <Input
                style={{ marginTop: 4 }}
                placeholder="如:高级后端工程师"
                value={draft.basic.title}
                onChange={(e) =>
                  setDraft({ ...draft, basic: { ...draft.basic, title: e.target.value } })
                }
              />
            </Col>
            <Col xs={24} sm={12}>
              <Typography.Text type="secondary">手机号</Typography.Text>
              <Input
                style={{ marginTop: 4 }}
                value={draft.basic.phone}
                onChange={(e) =>
                  setDraft({ ...draft, basic: { ...draft.basic, phone: e.target.value } })
                }
              />
            </Col>
            <Col xs={24} sm={12}>
              <Typography.Text type="secondary">邮箱</Typography.Text>
              <Input
                style={{ marginTop: 4 }}
                value={draft.basic.email}
                onChange={(e) =>
                  setDraft({ ...draft, basic: { ...draft.basic, email: e.target.value } })
                }
              />
            </Col>
            <Col xs={24} sm={8}>
              <Typography.Text type="secondary">所在城市</Typography.Text>
              <Input
                style={{ marginTop: 4 }}
                placeholder="如:上海"
                value={draft.basic.location}
                onChange={(e) =>
                  setDraft({ ...draft, basic: { ...draft.basic, location: e.target.value } })
                }
              />
            </Col>
            <Col xs={24} sm={8}>
              <Typography.Text type="secondary">工作年限</Typography.Text>
              <Input
                style={{ marginTop: 4 }}
                placeholder="如:5年工作经验"
                value={draft.basic.experience_years}
                onChange={(e) =>
                  setDraft({
                    ...draft,
                    basic: { ...draft.basic, experience_years: e.target.value },
                  })
                }
              />
            </Col>
            <Col xs={24} sm={8}>
              <Typography.Text type="secondary">最高学历</Typography.Text>
              <Input
                style={{ marginTop: 4 }}
                placeholder="如:本科 / 硕士"
                value={draft.basic.education_level}
                onChange={(e) =>
                  setDraft({
                    ...draft,
                    basic: { ...draft.basic, education_level: e.target.value },
                  })
                }
              />
            </Col>
            <Col span={24}>
              <Typography.Text type="secondary">
                个人链接(GitHub / 博客 / 作品集,每行一条)
              </Typography.Text>
              <Input.TextArea
                style={{ marginTop: 4 }}
                rows={3}
                placeholder="https://github.com/..."
                value={linksText}
                onChange={(e) => setLinksText(e.target.value)}
              />
            </Col>
          </Row>
        )}

        {/* 2. 个人优势 */}
        {section === 'summary' && (
          <div>
            <Typography.Text type="secondary">每行一条优势要点(留空并保存可隐藏该区块)</Typography.Text>
            <Input.TextArea
              style={{ marginTop: 6 }}
              rows={8}
              placeholder="例如:5年互联网后端开发经验,熟悉高并发分布式系统设计与性能调优"
              value={summaryText}
              onChange={(e) => setSummaryText(e.target.value)}
            />
          </div>
        )}

        {/* 3. 专业技能 */}
        {section === 'skills' && (
          <Space direction="vertical" style={{ width: '100%' }} size={12}>
            {draft.skills.map((g: ResumeSkillGroup, idx: number) => (
              <Card
                key={idx}
                size="small"
                title={`技能分组 ${idx + 1}`}
                extra={
                  <Space size={4}>
                    <Button
                      size="small"
                      type="text"
                      icon={<ArrowUpOutlined />}
                      disabled={idx === 0}
                      onClick={() => {
                        setDraft({ ...draft, skills: moveItem(draft.skills, idx, -1) })
                        setSkillInputs(moveItem(skillInputs, idx, -1))
                      }}
                    />
                    <Button
                      size="small"
                      type="text"
                      icon={<ArrowDownOutlined />}
                      disabled={idx === draft.skills.length - 1}
                      onClick={() => {
                        setDraft({ ...draft, skills: moveItem(draft.skills, idx, 1) })
                        setSkillInputs(moveItem(skillInputs, idx, 1))
                      }}
                    />
                    <Button
                      size="small"
                      type="text"
                      danger
                      icon={<DeleteOutlined />}
                      onClick={() => {
                        setDraft({
                          ...draft,
                          skills: draft.skills.filter((_, i) => i !== idx),
                        })
                        setSkillInputs(skillInputs.filter((_, i) => i !== idx))
                      }}
                    />
                  </Space>
                }
              >
                <Row gutter={[10, 10]}>
                  <Col xs={24} sm={8}>
                    <Typography.Text type="secondary">分类名</Typography.Text>
                    <Input
                      style={{ marginTop: 4 }}
                      placeholder="如:前端框架"
                      value={g.category}
                      onChange={(e) => {
                        const next = [...draft.skills]
                        next[idx] = { ...g, category: e.target.value }
                        setDraft({ ...draft, skills: next })
                      }}
                    />
                  </Col>
                  <Col xs={24} sm={16}>
                    <Typography.Text type="secondary">技能标签(逗号、顿号或换行分隔)</Typography.Text>
                    <Input.TextArea
                      style={{ marginTop: 4 }}
                      rows={2}
                      placeholder="React、TypeScript、Vite、Ant Design"
                      value={skillInputs[idx] ?? ''}
                      onChange={(e) => {
                        const next = [...skillInputs]
                        next[idx] = e.target.value
                        setSkillInputs(next)
                      }}
                    />
                  </Col>
                </Row>
              </Card>
            ))}
            <Button
              type="dashed"
              block
              icon={<PlusOutlined />}
              onClick={() => {
                setDraft({
                  ...draft,
                  skills: [...draft.skills, { category: '', items: [] }],
                })
                setSkillInputs([...skillInputs, ''])
              }}
            >
              添加技能分组
            </Button>
          </Space>
        )}

        {/* 4. 工作经历 */}
        {section === 'work_experience' && (
          <Space direction="vertical" style={{ width: '100%' }} size={12}>
            {draft.work_experience.map((w: ResumeWorkItem, idx: number) => (
              <Card
                key={idx}
                size="small"
                title={w.company || `工作经历 ${idx + 1}`}
                extra={
                  <Space size={4}>
                    <Button
                      size="small"
                      type="text"
                      icon={<ArrowUpOutlined />}
                      disabled={idx === 0}
                      onClick={() => {
                        setDraft({
                          ...draft,
                          work_experience: moveItem(draft.work_experience, idx, -1),
                        })
                        setWorkHighlights(moveItem(workHighlights, idx, -1))
                      }}
                    />
                    <Button
                      size="small"
                      type="text"
                      icon={<ArrowDownOutlined />}
                      disabled={idx === draft.work_experience.length - 1}
                      onClick={() => {
                        setDraft({
                          ...draft,
                          work_experience: moveItem(draft.work_experience, idx, 1),
                        })
                        setWorkHighlights(moveItem(workHighlights, idx, 1))
                      }}
                    />
                    <Button
                      size="small"
                      type="text"
                      danger
                      icon={<DeleteOutlined />}
                      onClick={() => {
                        setDraft({
                          ...draft,
                          work_experience: draft.work_experience.filter((_, i) => i !== idx),
                        })
                        setWorkHighlights(workHighlights.filter((_, i) => i !== idx))
                      }}
                    />
                  </Space>
                }
              >
                <Row gutter={[10, 10]}>
                  <Col xs={24} sm={12}>
                    <Typography.Text type="secondary">公司名称</Typography.Text>
                    <Input
                      style={{ marginTop: 4 }}
                      value={w.company}
                      onChange={(e) => {
                        const next = [...draft.work_experience]
                        next[idx] = { ...w, company: e.target.value }
                        setDraft({ ...draft, work_experience: next })
                      }}
                    />
                  </Col>
                  <Col xs={24} sm={12}>
                    <Typography.Text type="secondary">职位名称</Typography.Text>
                    <Input
                      style={{ marginTop: 4 }}
                      value={w.role}
                      onChange={(e) => {
                        const next = [...draft.work_experience]
                        next[idx] = { ...w, role: e.target.value }
                        setDraft({ ...draft, work_experience: next })
                      }}
                    />
                  </Col>
                  <Col xs={24} sm={12}>
                    <Typography.Text type="secondary">在职时间</Typography.Text>
                    <Input
                      style={{ marginTop: 4 }}
                      placeholder="如:2022.03 - 2025.06"
                      value={w.period}
                      onChange={(e) => {
                        const next = [...draft.work_experience]
                        next[idx] = { ...w, period: e.target.value }
                        setDraft({ ...draft, work_experience: next })
                      }}
                    />
                  </Col>
                  <Col xs={24} sm={12}>
                    <Typography.Text type="secondary">地点(可选)</Typography.Text>
                    <Input
                      style={{ marginTop: 4 }}
                      placeholder="如:北京"
                      value={w.location}
                      onChange={(e) => {
                        const next = [...draft.work_experience]
                        next[idx] = { ...w, location: e.target.value }
                        setDraft({ ...draft, work_experience: next })
                      }}
                    />
                  </Col>
                  <Col span={24}>
                    <Typography.Text type="secondary">核心职责与业绩要点(每行一条)</Typography.Text>
                    <Input.TextArea
                      style={{ marginTop: 4 }}
                      rows={5}
                      value={workHighlights[idx] ?? ''}
                      onChange={(e) => {
                        const next = [...workHighlights]
                        next[idx] = e.target.value
                        setWorkHighlights(next)
                      }}
                    />
                  </Col>
                </Row>
              </Card>
            ))}
            <Button
              type="dashed"
              block
              icon={<PlusOutlined />}
              onClick={() => {
                setDraft({
                  ...draft,
                  work_experience: [
                    ...draft.work_experience,
                    { company: '', role: '', period: '', location: '', highlights: [] },
                  ],
                })
                setWorkHighlights([...workHighlights, ''])
              }}
            >
              添加工作经历
            </Button>
          </Space>
        )}

        {/* 5. 项目经历 */}
        {section === 'projects' && (
          <Space direction="vertical" style={{ width: '100%' }} size={12}>
            {draft.projects.map((p: ResumeProjectItem, idx: number) => (
              <Card
                key={idx}
                size="small"
                title={p.name || `项目经历 ${idx + 1}`}
                extra={
                  <Space size={4}>
                    <Button
                      size="small"
                      type="text"
                      icon={<ArrowUpOutlined />}
                      disabled={idx === 0}
                      onClick={() => {
                        setDraft({ ...draft, projects: moveItem(draft.projects, idx, -1) })
                        setProjTechInputs(moveItem(projTechInputs, idx, -1))
                        setProjHighlights(moveItem(projHighlights, idx, -1))
                      }}
                    />
                    <Button
                      size="small"
                      type="text"
                      icon={<ArrowDownOutlined />}
                      disabled={idx === draft.projects.length - 1}
                      onClick={() => {
                        setDraft({ ...draft, projects: moveItem(draft.projects, idx, 1) })
                        setProjTechInputs(moveItem(projTechInputs, idx, 1))
                        setProjHighlights(moveItem(projHighlights, idx, 1))
                      }}
                    />
                    <Button
                      size="small"
                      type="text"
                      danger
                      icon={<DeleteOutlined />}
                      onClick={() => {
                        setDraft({
                          ...draft,
                          projects: draft.projects.filter((_, i) => i !== idx),
                        })
                        setProjTechInputs(projTechInputs.filter((_, i) => i !== idx))
                        setProjHighlights(projHighlights.filter((_, i) => i !== idx))
                      }}
                    />
                  </Space>
                }
              >
                <Row gutter={[10, 10]}>
                  <Col xs={24} sm={12}>
                    <Typography.Text type="secondary">项目名称</Typography.Text>
                    <Input
                      style={{ marginTop: 4 }}
                      value={p.name}
                      onChange={(e) => {
                        const next = [...draft.projects]
                        next[idx] = { ...p, name: e.target.value }
                        setDraft({ ...draft, projects: next })
                      }}
                    />
                  </Col>
                  <Col xs={24} sm={6}>
                    <Typography.Text type="secondary">担任角色</Typography.Text>
                    <Input
                      style={{ marginTop: 4 }}
                      value={p.role}
                      onChange={(e) => {
                        const next = [...draft.projects]
                        next[idx] = { ...p, role: e.target.value }
                        setDraft({ ...draft, projects: next })
                      }}
                    />
                  </Col>
                  <Col xs={24} sm={6}>
                    <Typography.Text type="secondary">时间</Typography.Text>
                    <Input
                      style={{ marginTop: 4 }}
                      value={p.period}
                      onChange={(e) => {
                        const next = [...draft.projects]
                        next[idx] = { ...p, period: e.target.value }
                        setDraft({ ...draft, projects: next })
                      }}
                    />
                  </Col>
                  <Col span={24}>
                    <Typography.Text type="secondary">技术栈 / 关键词(逗号或顿号分隔)</Typography.Text>
                    <Input
                      style={{ marginTop: 4 }}
                      placeholder="Python, FastAPI, Redis, Docker"
                      value={projTechInputs[idx] ?? ''}
                      onChange={(e) => {
                        const next = [...projTechInputs]
                        next[idx] = e.target.value
                        setProjTechInputs(next)
                      }}
                    />
                  </Col>
                  <Col span={24}>
                    <Typography.Text type="secondary">项目简介(可选)</Typography.Text>
                    <Input
                      style={{ marginTop: 4 }}
                      value={p.summary}
                      onChange={(e) => {
                        const next = [...draft.projects]
                        next[idx] = { ...p, summary: e.target.value }
                        setDraft({ ...draft, projects: next })
                      }}
                    />
                  </Col>
                  <Col span={24}>
                    <Typography.Text type="secondary">核心职责与成果(每行一条)</Typography.Text>
                    <Input.TextArea
                      style={{ marginTop: 4 }}
                      rows={4}
                      value={projHighlights[idx] ?? ''}
                      onChange={(e) => {
                        const next = [...projHighlights]
                        next[idx] = e.target.value
                        setProjHighlights(next)
                      }}
                    />
                  </Col>
                </Row>
              </Card>
            ))}
            <Button
              type="dashed"
              block
              icon={<PlusOutlined />}
              onClick={() => {
                setDraft({
                  ...draft,
                  projects: [
                    ...draft.projects,
                    { name: '', role: '', period: '', tech_stack: [], summary: '', highlights: [] },
                  ],
                })
                setProjTechInputs([...projTechInputs, ''])
                setProjHighlights([...projHighlights, ''])
              }}
            >
              添加项目经历
            </Button>
          </Space>
        )}

        {/* 6. 教育背景 */}
        {section === 'education' && (
          <Space direction="vertical" style={{ width: '100%' }} size={12}>
            {draft.education.map((edu: ResumeEducationItem, idx: number) => (
              <Card
                key={idx}
                size="small"
                title={edu.school || `教育背景 ${idx + 1}`}
                extra={
                  <Button
                    size="small"
                    type="text"
                    danger
                    icon={<DeleteOutlined />}
                    onClick={() => {
                      setDraft({
                        ...draft,
                        education: draft.education.filter((_, i) => i !== idx),
                      })
                      setEduHighlights(eduHighlights.filter((_, i) => i !== idx))
                    }}
                  />
                }
              >
                <Row gutter={[10, 10]}>
                  <Col xs={24} sm={12}>
                    <Typography.Text type="secondary">学校</Typography.Text>
                    <Input
                      style={{ marginTop: 4 }}
                      value={edu.school}
                      onChange={(e) => {
                        const next = [...draft.education]
                        next[idx] = { ...edu, school: e.target.value }
                        setDraft({ ...draft, education: next })
                      }}
                    />
                  </Col>
                  <Col xs={24} sm={12}>
                    <Typography.Text type="secondary">专业</Typography.Text>
                    <Input
                      style={{ marginTop: 4 }}
                      value={edu.major}
                      onChange={(e) => {
                        const next = [...draft.education]
                        next[idx] = { ...edu, major: e.target.value }
                        setDraft({ ...draft, education: next })
                      }}
                    />
                  </Col>
                  <Col xs={24} sm={12}>
                    <Typography.Text type="secondary">学历</Typography.Text>
                    <Input
                      style={{ marginTop: 4 }}
                      placeholder="本科 / 硕士"
                      value={edu.degree}
                      onChange={(e) => {
                        const next = [...draft.education]
                        next[idx] = { ...edu, degree: e.target.value }
                        setDraft({ ...draft, education: next })
                      }}
                    />
                  </Col>
                  <Col xs={24} sm={12}>
                    <Typography.Text type="secondary">起止时间</Typography.Text>
                    <Input
                      style={{ marginTop: 4 }}
                      placeholder="2017.09 - 2021.06"
                      value={edu.period}
                      onChange={(e) => {
                        const next = [...draft.education]
                        next[idx] = { ...edu, period: e.target.value }
                        setDraft({ ...draft, education: next })
                      }}
                    />
                  </Col>
                  <Col span={24}>
                    <Typography.Text type="secondary">荣誉 / GPA / 主修课程(每行一条,可选)</Typography.Text>
                    <Input.TextArea
                      style={{ marginTop: 4 }}
                      rows={3}
                      value={eduHighlights[idx] ?? ''}
                      onChange={(e) => {
                        const next = [...eduHighlights]
                        next[idx] = e.target.value
                        setEduHighlights(next)
                      }}
                    />
                  </Col>
                </Row>
              </Card>
            ))}
            <Button
              type="dashed"
              block
              icon={<PlusOutlined />}
              onClick={() => {
                setDraft({
                  ...draft,
                  education: [
                    ...draft.education,
                    { school: '', major: '', degree: '', period: '', highlights: [] },
                  ],
                })
                setEduHighlights([...eduHighlights, ''])
              }}
            >
              添加教育背景
            </Button>
          </Space>
        )}

        {/* 7. 其他补充 */}
        {section === 'extras' && (
          <Space direction="vertical" style={{ width: '100%' }} size={12}>
            {draft.extras.map((ex: ResumeExtraSection, idx: number) => (
              <Card
                key={idx}
                size="small"
                title={ex.title || `补充区块 ${idx + 1}`}
                extra={
                  <Button
                    size="small"
                    type="text"
                    danger
                    icon={<DeleteOutlined />}
                    onClick={() => {
                      setDraft({
                        ...draft,
                        extras: draft.extras.filter((_, i) => i !== idx),
                      })
                      setExtraItemsText(extraItemsText.filter((_, i) => i !== idx))
                    }}
                  />
                }
              >
                <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                  <div>
                    <Typography.Text type="secondary">小标题(如:证书与荣誉 / 开源作品 / 语言能力)</Typography.Text>
                    <Input
                      style={{ marginTop: 4 }}
                      value={ex.title}
                      onChange={(e) => {
                        const next = [...draft.extras]
                        next[idx] = { ...ex, title: e.target.value }
                        setDraft({ ...draft, extras: next })
                      }}
                    />
                  </div>
                  <div>
                    <Typography.Text type="secondary">条目内容(每行一条)</Typography.Text>
                    <Input.TextArea
                      style={{ marginTop: 4 }}
                      rows={4}
                      value={extraItemsText[idx] ?? ''}
                      onChange={(e) => {
                        const next = [...extraItemsText]
                        next[idx] = e.target.value
                        setExtraItemsText(next)
                      }}
                    />
                  </div>
                </div>
              </Card>
            ))}
            <Button
              type="dashed"
              block
              icon={<PlusOutlined />}
              onClick={() => {
                setDraft({
                  ...draft,
                  extras: [...draft.extras, { title: '', items: [] }],
                })
                setExtraItemsText([...extraItemsText, ''])
              }}
            >
              添加补充区块
            </Button>
          </Space>
        )}
      </div>
    </Modal>
  )
}
