import { api } from './client'
import type { ResumeDetail, ResumeListItem } from '../types'

export async function listResumes(): Promise<ResumeListItem[]> {
  const { data } = await api.get<ResumeListItem[]>('/resumes')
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

export async function updateResume(
  id: number,
  payload: { name?: string; content_text?: string },
): Promise<ResumeDetail> {
  const { data } = await api.put<ResumeDetail>(`/resumes/${id}`, payload)
  return data
}

export async function deleteResume(id: number): Promise<void> {
  await api.delete(`/resumes/${id}`)
}
