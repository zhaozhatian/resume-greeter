// 与后端 schemas.py 对应的 TS 类型(前后端数据契约)

export interface User {
  id: number
  username: string
  created_at: string
}

export interface ResumeListItem {
  id: number
  name: string
  original_filename: string
  file_type: string
  char_count: number
  created_at: string
  updated_at: string
}

export interface ResumeDetail extends ResumeListItem {
  content_text: string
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
