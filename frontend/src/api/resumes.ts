import { api } from './client'
import type {
  ResumeDetail,
  ResumeListItem,
  ResumeTemplateStyle,
  StructuredResume,
} from '../types'

export async function listResumes(): Promise<ResumeListItem[]> {
  const { data } = await api.get<ResumeListItem[]>('/resumes')
  return data
}

export async function getResume(id: number): Promise<ResumeDetail> {
  const { data } = await api.get<ResumeDetail>(`/resumes/${id}`)
  return data
}

export async function uploadResume(file: File, name?: string): Promise<ResumeDetail> {
  const form = new FormData()
  form.append('file', file)
  if (name) form.append('name', name)
  // 上传解析较慢(pdfplumber 首次加载),单独放宽超时
  const { data } = await api.post<ResumeDetail>('/resumes', form, { timeout: 120000 })
  return data
}

/** 调用 AI 将纯文本简历解析为标准区块化结构(glm-5.3-flash 带 thinking,放宽超时到 180s) */
export async function structureResume(id: number): Promise<ResumeDetail> {
  const { data } = await api.post<ResumeDetail>(`/resumes/${id}/structure`, null, {
    timeout: 180000,
  })
  return data
}

export async function updateResume(
  id: number,
  payload: {
    name?: string
    content_text?: string
    structured?: StructuredResume
    template_style?: ResumeTemplateStyle
  },
): Promise<ResumeDetail> {
  const { data } = await api.put<ResumeDetail>(`/resumes/${id}`, payload)
  return data
}

export async function deleteResume(id: number): Promise<void> {
  await api.delete(`/resumes/${id}`)
}
