import axios from 'axios'

export const API_BASE_URL = import.meta.env.VITE_API_BASE_URL || 'http://127.0.0.1:8001'

const apiClient = axios.create({
  baseURL: API_BASE_URL,
  timeout: 30000,
  headers: { Accept: 'application/json' },
})

// The interactive demo must never reach a backend. The workspace context keeps
// this in step with the visible mode, and every request is refused while it is
// 'demo', so a missed code path fails loudly instead of silently calling out.
let requestMode = 'live'
export function setRequestMode(mode) { requestMode = mode }
export const DEMO_REQUEST_BLOCKED = 'DEMO_REQUEST_BLOCKED'

apiClient.interceptors.request.use((config) => {
  if (requestMode === 'demo') {
    const error = new Error('Backend requests are disabled in the interactive demo')
    error.code = DEMO_REQUEST_BLOCKED
    return Promise.reject(error)
  }
  return config
})

export function normalizeApiError(error) {
  if (axios.isCancel(error)) return { message: 'Request cancelled', cancelled: true }
  if (error.code === DEMO_REQUEST_BLOCKED) return { message: 'Not available in the interactive demo. Run the full-stack app for live analysis.', demoBlocked: true }
  if (error.response) {
    const detail = error.response.data?.detail
    if (Array.isArray(detail)) return { message: detail.map((item) => item.msg).join(', '), status: error.response.status }
    return { message: typeof detail === 'string' ? detail : `Request failed (${error.response.status})`, status: error.response.status }
  }
  if (error.code === 'ECONNABORTED') return { message: 'The backend request timed out' }
  return { message: 'Cannot reach the AudienceIQ backend' }
}

export default apiClient
