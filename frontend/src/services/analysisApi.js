import apiClient, { normalizeApiError } from './apiClient.js'

export async function startAnalysis(
  channelUrl,
  maxVideos = 10,
  options = {},
  signal,
) {
  try {
    const response = await apiClient.post(
      '/api/analyses',
      {
        channel_url: channelUrl,
        preset: options.preset ?? 'standard',
        max_videos: maxVideos,
        max_competitors: options.maxCompetitors ?? 3,
        max_competitor_videos: options.maxCompetitorVideos ?? 5,
        max_comments_per_video: options.maxCommentsPerVideo ?? 50,
      },
      { signal },
    )
    return { data: response.data, error: null }
  } catch (error) {
    return { data: null, error: normalizeApiError(error) }
  }
}

export async function retryAnalysis(analysisId, signal) {
  try {
    const response = await apiClient.post(`/api/analyses/${analysisId}/retry`, null, { signal })
    return { data: response.data, error: null }
  } catch (error) {
    return { data: null, error: normalizeApiError(error) }
  }
}

export async function getAnalysisStatus(analysisId, signal) {
  try {
    const response = await apiClient.get(`/api/analyses/${analysisId}/status`, { signal })
    return { data: response.data, error: null }
  } catch (error) {
    return { data: null, error: normalizeApiError(error) }
  }
}

export async function getAnalysis(analysisId, signal) {
  try {
    const response = await apiClient.get(`/api/analyses/${analysisId}`, { signal })
    return { data: response.data, error: null }
  } catch (error) {
    return { data: null, error: normalizeApiError(error) }
  }
}

export async function listAnalyses(limit = 20, offset = 0, signal) {
  try {
    const response = await apiClient.get('/api/analyses', {
      params: { limit, offset },
      signal,
    })
    return { data: response.data, error: null }
  } catch (error) {
    return { data: null, error: normalizeApiError(error) }
  }
}

export async function getAnalysisCompetitors(analysisId, signal) {
  try {
    const response = await apiClient.get(`/api/analyses/${analysisId}/competitors`, { signal })
    return { data: response.data, error: null }
  } catch (error) {
    return { data: null, error: normalizeApiError(error) }
  }
}

export async function getAnalysisComments(
  analysisId,
  { limit = 20, offset = 0, sourceType, language, search, quality } = {},
  signal,
) {
  try {
    const response = await apiClient.get(`/api/analyses/${analysisId}/comments`, {
      params: {
        limit,
        offset,
        source_type: sourceType || undefined,
        language: language || undefined,
        search: search || undefined,
        quality: quality && quality !== 'all' ? quality : undefined,
      },
      signal,
    })
    return { data: response.data, error: null }
  } catch (error) {
    return { data: null, error: normalizeApiError(error) }
  }
}

export async function getAnalysisStatistics(analysisId, signal) {
  try {
    const response = await apiClient.get(`/api/analyses/${analysisId}/statistics`, { signal })
    return { data: response.data, error: null }
  } catch (error) {
    return { data: null, error: normalizeApiError(error) }
  }
}

export async function getInsights(analysisId, signal) {
  try {
    const response = await apiClient.get(`/api/analyses/${analysisId}/insights`, { signal })
    return { data: response.data, error: null }
  } catch (error) {
    return { data: null, error: normalizeApiError(error) }
  }
}

export async function generateBrief(analysisId, opportunityId, { regenerate = false } = {}, signal) {
  try {
    const response = await apiClient.post(
      `/api/analyses/${analysisId}/opportunities/${opportunityId}/brief`,
      null,
      { params: { regenerate: regenerate || undefined }, signal, timeout: 120000 },
    )
    return { data: response.data, error: null }
  } catch (error) {
    return { data: null, error: normalizeApiError(error) }
  }
}

export async function refineBrief(analysisId, opportunityId, instruction, signal) {
  try {
    const response = await apiClient.post(
      `/api/analyses/${analysisId}/opportunities/${opportunityId}/brief/refine`,
      { instruction },
      { signal, timeout: 120000 },
    )
    return { data: response.data, error: null }
  } catch (error) {
    return { data: null, error: normalizeApiError(error) }
  }
}
