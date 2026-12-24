// 与后端 schemas.py 对应的 TS 类型(前后端数据契约)

export interface User {
  id: number
  username: string
  created_at: string
}

export type ResumeTemplateStyle = 'classic' | 'minimal' | 'tech'

export interface ResumeBasic {
  name: string
  title: string
  phone: string
  email: string
  location: string
  experience_years: string
  education_level: string
  links: string[]
}

export interface ResumeSkillGroup {
  category: string
  items: string[]
}

export interface ResumeWorkItem {
  company: string
  role: string
  period: string
  location: string
  highlights: string[]
}

export interface ResumeProjectItem {
  name: string
  role: string
  period: string
  tech_stack: string[]
  summary: string
  highlights: string[]
}

export interface ResumeEducationItem {
  school: string
  major: string
  degree: string
  period: string
  highlights: string[]
}

export interface ResumeExtraSection {
  title: string
  items: string[]
}

export interface StructuredResume {
  basic: ResumeBasic
  summary: string[]
  skills: ResumeSkillGroup[]
  work_experience: ResumeWorkItem[]
  projects: ResumeProjectItem[]
  education: ResumeEducationItem[]
  extras: ResumeExtraSection[]
}

export type ResumeSectionKey =
  | 'basic'
  | 'summary'
  | 'skills'
  | 'work_experience'
  | 'projects'
  | 'education'
  | 'extras'

export interface ResumeListItem {
  id: number
  name: string
  original_filename: string
  file_type: string
  char_count: number
  has_structured: boolean
  template_style: ResumeTemplateStyle
  created_at: string
  updated_at: string
}

export interface ResumeDetail extends ResumeListItem {
  content_text: string
  structured: StructuredResume | null
}

export interface Dimension {
  name: string
  score: number
  comment: string
}

export interface Greeting {
  style: string
  text: string
}

export interface AnalysisResult {
  total_score: number
  summary: string
  dimensions: Dimension[]
  gaps: string[]
  risks: string[]
  greetings: Greeting[]
}

export interface GenerationListItem {
  id: number
  resume_name_snapshot: string
  job_title: string | null
  total_score: number | null
  status: string
  created_at: string
}

export interface GenerationDetail extends GenerationListItem {
  job_text: string
  job_source: string
  model: string
  result: AnalysisResult | null
  error_message: string | null
}

export interface GenerationListOut {
  items: GenerationListItem[]
  total: number
  page: number
  page_size: number
}
