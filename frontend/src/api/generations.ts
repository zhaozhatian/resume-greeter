import { api } from './client'
import type { GenerationDetail, GenerationListOut } from '../types'

export interface GenerationListParams {
  page: number
  page_size: number
}

export async function listGenerations(params: GenerationListParams) {
  const { data } = await api.get<GenerationListOut>('/generations', { params })
  return data
}

export async function getGeneration(id: number): Promise<GenerationDetail> {
  const { data } = await api.get<GenerationDetail>(`/generations/${id}`)
  return data
}

export async function deleteGeneration(id: number): Promise<void> {
  await api.delete(`/generations/${id}`)
}

/** 发起生成:glm-5.3-flash 带 thinking 约 10~60 秒,单独放宽超时到 180s */
export async function createGeneration(payload: {
  resume_id: number
  job_text: string
  job_title?: string | null
  job_source?: 'text' | 'image'
}): Promise<GenerationDetail> {
  const { data } = await api.post<GenerationDetail>('/generations', payload, {
    timeout: 180000,
  })
  return data
}

/** 职位截图识别(GLM 多模态) */
export async function extractJobFromImage(file: File): Promise<string> {
  const form = new FormData()
  form.append('image', file)
  const { data } = await api.post<{ job_text: string }>('/jobs/extract', form, {
    timeout: 120000,
  })
  return data.job_text
}
