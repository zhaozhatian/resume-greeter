import { Button, Empty } from 'antd'
import {
  BankOutlined,
  ClockCircleOutlined,
  CodeOutlined,
  EditOutlined,
  EnvironmentOutlined,
  LinkOutlined,
  MailOutlined,
  PhoneOutlined,
  ProjectOutlined,
  ReadOutlined,
  StarOutlined,
  ToolOutlined,
  TrophyOutlined,
  UserOutlined,
} from '@ant-design/icons'
import type { ResumeSectionKey, ResumeTemplateStyle, StructuredResume } from '../../types'
import './resumeTemplates.css'

interface ResumePreviewProps {
  data: StructuredResume
  templateStyle: ResumeTemplateStyle
  fallbackTitle?: string
  onEditSection?: (section: ResumeSectionKey) => void
}

function safeHref(url: string): string {
  const trimmed = url.trim()
  if (/^https?:\/\//i.test(trimmed)) return trimmed
  return `https://${trimmed}`
}

export default function ResumePreview({
  data,
  templateStyle,
  fallbackTitle,
  onEditSection,
}: ResumePreviewProps) {
  const { basic, summary, skills, work_experience, projects, education, extras } = data

  const hasHeaderMeta = Boolean(
    basic.phone ||
      basic.email ||
      basic.location ||
      basic.experience_years ||
      basic.education_level ||
      basic.links.length > 0,
  )

  const hasAnyBody =
    summary.length > 0 ||
    skills.length > 0 ||
    work_experience.length > 0 ||
    projects.length > 0 ||
    education.length > 0 ||
    extras.length > 0

  const renderEditBtn = (section: ResumeSectionKey, darkBg = false) => {
    if (!onEditSection) return null
    return (
      <Button
        size="small"
        type={darkBg ? 'default' : 'text'}
        icon={<EditOutlined />}
        className="resume-section-edit-btn no-print"
        onClick={() => onEditSection(section)}
        style={
          darkBg
            ? {
                background: 'rgba(255,255,255,0.16)',
                color: '#fff',
                borderColor: 'rgba(255,255,255,0.35)',
              }
            : undefined
        }
      >
        编辑
      </Button>
    )
  }

  return (
    <div className="resume-canvas-stage">
      <article className={`resume-sheet resume-tpl-${templateStyle}`}>
        {/* 1. 头部个人名片区 */}
        <header className="resume-header resume-header-block">
          {renderEditBtn('basic', templateStyle === 'classic')}
          <div className="resume-header-top">
            <h1 className="resume-name">{basic.name || fallbackTitle || '未填写姓名'}</h1>
            {basic.title && <div className="resume-role-title">{basic.title}</div>}
          </div>

          {hasHeaderMeta && (
            <div className="resume-meta-list">
              {basic.experience_years && (
                <span className="resume-meta-item">
                  <ClockCircleOutlined />
                  {basic.experience_years}
                </span>
              )}
              {basic.education_level && (
                <span className="resume-meta-item">
                  <ReadOutlined />
                  {basic.education_level}
                </span>
              )}
              {basic.location && (
                <span className="resume-meta-item">
                  <EnvironmentOutlined />
                  {basic.location}
                </span>
              )}
              {basic.phone && (
                <span className="resume-meta-item">
                  <PhoneOutlined />
                  {basic.phone}
                </span>
              )}
              {basic.email && (
                <span className="resume-meta-item">
                  <MailOutlined />
                  {basic.email}
                </span>
              )}
              {basic.links.map((link, idx) => (
                <span key={idx} className="resume-meta-item">
                  <LinkOutlined />
                  <a href={safeHref(link)} target="_blank" rel="noreferrer">
                    {link}
                  </a>
                </span>
              ))}
            </div>
          )}
        </header>

        {/* 正文区块 */}
        <div className="resume-body">
          {!hasAnyBody && (
            <Empty
              image={Empty.PRESENTED_IMAGE_SIMPLE}
              description="当前结构化内容为空，点击右上角「添加区块」或「重新智能排版」填充内容"
              style={{ padding: '40px 0' }}
            />
          )}

          {/* 2. 个人优势 / 简介 */}
          {summary.length > 0 && (
            <section className="resume-section">
              {renderEditBtn('summary')}
              <h2 className="resume-section-heading">
                <span className="resume-section-icon">
                  <UserOutlined />
                </span>
                <span>个人优势</span>
              </h2>
              <div className="resume-summary-box">
                <ul className="resume-bullets" style={{ marginTop: 0 }}>
                  {summary.map((item, idx) => (
                    <li key={idx}>{item}</li>
                  ))}
                </ul>
              </div>
            </section>
          )}

          {/* 3. 专业技能 */}
          {skills.length > 0 && (
            <section className="resume-section">
              {renderEditBtn('skills')}
              <h2 className="resume-section-heading">
                <span className="resume-section-icon">
                  <ToolOutlined />
                </span>
                <span>专业技能</span>
              </h2>
              <div className="resume-skills-grid">
                {skills.map((group, idx) => (
                  <div key={idx} className="resume-skill-row">
                    <div className="resume-skill-cat">{group.category}</div>
                    <div className="resume-skill-tags">
                      {group.items.map((skill, sIdx) => (
                        <span key={sIdx} className="resume-skill-pill">
                          {skill}
                        </span>
                      ))}
                    </div>
                  </div>
                ))}
              </div>
            </section>
          )}

          {/* 4. 工作经历 */}
          {work_experience.length > 0 && (
            <section className="resume-section">
              {renderEditBtn('work_experience')}
              <h2 className="resume-section-heading">
                <span className="resume-section-icon">
                  <BankOutlined />
                </span>
                <span>工作经历</span>
              </h2>
              <div
                className={`resume-entry-list ${
                  templateStyle === 'classic' ? 'resume-timeline' : ''
                }`}
              >
                {work_experience.map((work, idx) => (
                  <div key={idx} className="resume-entry">
                    <div className="resume-entry-head">
                      <div className="resume-entry-title-group">
                        {work.company && (
                          <span className="resume-entry-primary">{work.company}</span>
                        )}
                        {work.role && (
                          <span className="resume-entry-secondary">{work.role}</span>
                        )}
                        {work.location && (
                          <span className="resume-entry-location">· {work.location}</span>
                        )}
                      </div>
                      {work.period && <span className="resume-entry-period">{work.period}</span>}
                    </div>
                    {work.highlights.length > 0 && (
                      <ul className="resume-bullets">
                        {work.highlights.map((h, hIdx) => (
                          <li key={hIdx}>{h}</li>
                        ))}
                      </ul>
                    )}
                  </div>
                ))}
              </div>
            </section>
          )}

          {/* 5. 项目经历 */}
          {projects.length > 0 && (
            <section className="resume-section">
              {renderEditBtn('projects')}
              <h2 className="resume-section-heading">
                <span className="resume-section-icon">
                  <ProjectOutlined />
                </span>
                <span>项目经历</span>
              </h2>
              <div className="resume-entry-list">
                {projects.map((proj, idx) => (
                  <div key={idx} className="resume-entry">
                    <div className="resume-entry-head">
                      <div className="resume-entry-title-group">
                        {proj.name && <span className="resume-entry-primary">{proj.name}</span>}
                        {proj.role && (
                          <span className="resume-entry-secondary">{proj.role}</span>
                        )}
                      </div>
                      {proj.period && <span className="resume-entry-period">{proj.period}</span>}
                    </div>
                    {proj.tech_stack.length > 0 && (
                      <div className="resume-tech-stack">
                        {proj.tech_stack.map((tech, tIdx) => (
                          <span key={tIdx} className="resume-tech-tag">
                            <CodeOutlined style={{ marginRight: 3, fontSize: 10 }} />
                            {tech}
                          </span>
                        ))}
                      </div>
                    )}
                    {proj.summary && <p className="resume-entry-summary">{proj.summary}</p>}
                    {proj.highlights.length > 0 && (
                      <ul className="resume-bullets">
                        {proj.highlights.map((h, hIdx) => (
                          <li key={hIdx}>{h}</li>
                        ))}
                      </ul>
                    )}
                  </div>
                ))}
              </div>
            </section>
          )}

          {/* 6. 教育背景 */}
          {education.length > 0 && (
            <section className="resume-section">
              {renderEditBtn('education')}
              <h2 className="resume-section-heading">
                <span className="resume-section-icon">
                  <ReadOutlined />
                </span>
                <span>教育背景</span>
              </h2>
              <div className="resume-entry-list">
                {education.map((edu, idx) => (
                  <div key={idx} className="resume-entry">
                    <div className="resume-entry-head">
                      <div className="resume-entry-title-group">
                        {edu.school && <span className="resume-entry-primary">{edu.school}</span>}
                        {edu.major && <span className="resume-entry-secondary">{edu.major}</span>}
                        {edu.degree && <span className="resume-entry-location">{edu.degree}</span>}
                      </div>
                      {edu.period && <span className="resume-entry-period">{edu.period}</span>}
                    </div>
                    {edu.highlights.length > 0 && (
                      <ul className="resume-bullets">
                        {edu.highlights.map((h, hIdx) => (
                          <li key={hIdx}>{h}</li>
                        ))}
                      </ul>
                    )}
                  </div>
                ))}
              </div>
            </section>
          )}

          {/* 7. 其他补充(证书/荣誉/开源/语言等) */}
          {extras.length > 0 && (
            <section className="resume-section">
              {renderEditBtn('extras')}
              <h2 className="resume-section-heading">
                <span className="resume-section-icon">
                  <StarOutlined />
                </span>
                <span>其他信息</span>
              </h2>
              <div className="resume-extras-list">
                {extras.map((ex, idx) => (
                  <div key={idx} className="resume-entry">
                    {ex.title && (
                      <div className="resume-extra-group-title">
                        <TrophyOutlined style={{ marginRight: 6, color: '#6b7280' }} />
                        {ex.title}
                      </div>
                    )}
                    {ex.items.length > 0 && (
                      <ul className="resume-bullets">
                        {ex.items.map((item, iIdx) => (
                          <li key={iIdx}>{item}</li>
                        ))}
                      </ul>
                    )}
                  </div>
                ))}
              </div>
            </section>
          )}
        </div>
      </article>
    </div>
  )
}
