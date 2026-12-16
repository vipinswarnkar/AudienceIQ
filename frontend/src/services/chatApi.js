import apiClient, { normalizeApiError } from './apiClient.js'

export async function sendChatMessage(
  question,
  datasetId,
  { chatSessionId, filters, topK = 10 } = {},
  signal,
) {
  try {
    const response = await apiClient.post(
      '/api/chat',
      {
        question,
        dataset_id: datasetId,
        chat_session_id: chatSessionId || undefined,
        filters: filters || {},
        top_k: topK,
      },
      // AI answers can take a while on free models (retries, fallback models).
      { signal, timeout: 180000 },
    )
    return { data: response.data, error: null }
  } catch (error) {
    return { data: null, error: normalizeApiError(error) }
  }
}

export async function getChatHistory(chatSessionId, datasetId, signal) {
  try {
    const response = await apiClient.get(
      `/api/chat/${chatSessionId}/history`,
      { params: { dataset_id: datasetId }, signal },
    )
    return { data: response.data, error: null }
  } catch (error) {
    return { data: null, error: normalizeApiError(error) }
  }
}
