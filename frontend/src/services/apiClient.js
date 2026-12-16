import axios from 'axios'

export const API_BASE_URL = import.meta.env.VITE_API_BASE_URL || 'http://127.0.0.1:8001'

const apiClient = axios.create({
  baseURL: API_BASE_URL,
  timeout: 30000,
  headers: { Accept: 'application/json' },
})

export function normalizeApiError(error) {
  if (axios.isCancel(error)) return { message: 'Request cancelled', cancelled: true }
  if (error.response) {
    const detail = error.response.data?.detail
    if (Array.isArray(detail)) return { message: detail.map((item) => item.msg).join(', '), status: error.response.status }
    return { message: typeof detail === 'string' ? detail : `Request failed (${error.response.status})`, status: error.response.status }
  }
  if (error.code === 'ECONNABORTED') return { message: 'The backend request timed out' }
  return { message: 'Cannot reach the AudienceIQ backend' }
}

export default apiClient
