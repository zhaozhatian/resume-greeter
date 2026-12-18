import { api } from './client'
import type { User } from '../types'

export async function register(username: string, password: string): Promise<User> {
  const { data } = await api.post<User>('/auth/register', { username, password })
  return data
}

export async function login(
  username: string,
  password: string,
): Promise<{ access_token: string }> {
  const { data } = await api.post<{ access_token: string }>('/auth/login', {
    username,
    password,
  })
  return data
}

export async function fetchMe(): Promise<User> {
  const { data } = await api.get<User>('/auth/me')
  return data
}
