import apiClient, { normalizeApiError } from './apiClient.js'

export async function checkHealth(signal) {
  try {
    const response = await apiClient.get('/health', { signal })
    return { data: response.data, error: null }
  } catch (error) {
    return { data: null, error: normalizeApiError(error) }
  }
}

export async function validateChannel(channelUrl, maxVideos = 5, signal) {
  try {
    const response = await apiClient.post('/api/channel/validate', { channel_url: channelUrl, max_videos: maxVideos }, { signal })
    return { data: response.data, error: null }
  } catch (error) {
    return { data: null, error: normalizeApiError(error) }
  }
}

export async function getPublicSettings(signal) {
  try {
    const response = await apiClient.get('/api/settings', { signal })
    return { data: response.data, error: null }
  } catch (error) {
    return { data: null, error: normalizeApiError(error) }
  }
}
