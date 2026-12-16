import { useCallback, useEffect, useState } from 'react'
import { useWorkspace } from '../context/WorkspaceContext.jsx'
import { getInsights } from '../services/analysisApi.js'

export const OPPORTUNITY_BASIS_LABELS = {
  explicit_audience_demand: 'Explicit audience demand',
  inferred_audience_interest: 'Inferred audience interest',
  audience_preference: 'Audience preference',
  content_continuation: 'Content continuation',
  competitor_inspired: 'Competitor-inspired',
  niche_based_creative_suggestion: 'Niche-based creative suggestion',
}

export function humanize(value) {
  if (value == null || value === '') return 'Unknown'
  return String(value).replaceAll('_', ' ')
}

/**
 * Loads Channel DNA, audience signals, opportunities and briefs for the
 * selected live analysis. Falls back to whatever the analysis detail already
 * carries so the page renders immediately.
 */
export function useInsights() {
  const { mode, analysisId, currentAnalysis } = useWorkspace()
  const [insights, setInsights] = useState(null)
  const [error, setError] = useState(null)
  const [loading, setLoading] = useState(false)

  const load = useCallback(async (signal) => {
    if (mode !== 'live' || !analysisId) return
    setLoading(true)
    const result = await getInsights(analysisId, signal)
    if (result.error?.cancelled) return
    setLoading(false)
    if (result.error) setError(result.error.message)
    else { setError(null); setInsights(result.data) }
  }, [mode, analysisId])

  useEffect(() => {
    const controller = new AbortController()
    // eslint-disable-next-line react-hooks/set-state-in-effect
    load(controller.signal)
    return () => controller.abort()
  }, [load])

  const fallback = currentAnalysis ? {
    channel_dna: currentAnalysis.channel_dna || {},
    audience_signals: currentAnalysis.audience_signals || {},
    opportunities: currentAnalysis.opportunities || {},
    content_briefs: {},
  } : null
  return { insights: insights || fallback, error, loading, reload: () => load() }
}

