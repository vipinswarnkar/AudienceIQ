import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react'
import { checkHealth } from '../services/channelApi.js'
import {
  getAnalysis,
  getAnalysisStatistics,
  listAnalyses,
} from '../services/analysisApi.js'
import { demoAnalysis } from '../demo/demoAnalysis.js'
import { DEMO_ONLY, DEMO_STORAGE_PREFIX } from '../config/appMode.js'
import { setRequestMode } from '../services/apiClient.js'

const demoWorkspace = {
  ...demoAnalysis,
  comments: demoAnalysis.processed_comments,
}

function initialMode() {
  if (DEMO_ONLY) return 'demo'
  return localStorage.getItem('audienceiq-mode') || 'demo'
}

const WorkspaceContext = createContext(null)

export function WorkspaceProvider({ children }) {
  const [mode, setModeState] = useState(() => {
    const value = initialMode()
    setRequestMode(value)
    return value
  })
  const [demoVersion, setDemoVersion] = useState(0)
  const [selectedChannel, setSelectedChannel] = useState(() => mode === 'demo' ? demoWorkspace.channel : null)
  const [currentAnalysis, setCurrentAnalysis] = useState(() => mode === 'demo' ? demoWorkspace : null)
  const [processedComments, setProcessedComments] = useState(() => mode === 'demo' ? demoWorkspace.comments : [])
  const [competitors, setCompetitors] = useState(() => mode === 'demo' ? demoWorkspace.competitors : [])
  const [statistics, setStatistics] = useState(() => mode === 'demo' ? demoWorkspace.statistics : null)
  const [analysisId, setAnalysisId] = useState(null)
  const [datasetId, setDatasetId] = useState(null)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState(null)
  const [backend, setBackend] = useState(() => (mode === 'demo'
    ? { status: 'not_used', data: null }
    : { status: 'checking', data: null }))
  const [history, setHistory] = useState(() => {
    try { return JSON.parse(localStorage.getItem('audienceiq-history') || '[]') } catch { return [] }
  })

  useEffect(() => {
    if (!DEMO_ONLY) localStorage.setItem('audienceiq-mode', mode)
  }, [mode])

  useEffect(() => {
    const reduced = localStorage.getItem('audienceiq-reduced-motion') === 'true'
    document.documentElement.dataset.reducedMotion = reduced ? 'true' : 'false'
  }, [])

  // The demo never contacts the backend, so only check health in live mode.
  useEffect(() => {
    if (mode !== 'live') return undefined
    const controller = new AbortController()
    checkHealth(controller.signal).then((result) => {
      if (result.error?.cancelled) return
      setBackend(result.error
        ? { status: 'offline', data: null, error: result.error.message }
        : { status: 'online', data: result.data })
    })
    return () => controller.abort()
  }, [mode])

  const setMode = useCallback((nextMode) => {
    if (DEMO_ONLY && nextMode !== 'demo') return
    setRequestMode(nextMode)
    setModeState(nextMode)
    setBackend(nextMode === 'demo' ? { status: 'not_used', data: null } : { status: 'checking', data: null })
    setError(null)
    if (nextMode === 'demo') {
      setSelectedChannel(demoWorkspace.channel)
      setCurrentAnalysis(demoWorkspace)
      setProcessedComments(demoWorkspace.comments)
      setCompetitors(demoWorkspace.competitors)
      setStatistics(demoWorkspace.statistics)
    } else {
      setSelectedChannel(null)
      setCurrentAnalysis(null)
      setProcessedComments([])
      setCompetitors([])
      setStatistics(null)
      setAnalysisId(null)
      setDatasetId(null)
    }
  }, [])

  const loadLiveHistory = useCallback(async () => {
    const result = await listAnalyses(20, 0)
    if (result.error) {
      setError(result.error.message)
      setHistory([])
      return
    }
    setHistory(
      (result.data?.items || []).map((item) => ({
        id: item.analysis_id,
        analysisId: item.analysis_id,
        datasetId: item.dataset_id,
        channel: item.channel?.channel_name || 'Channel unavailable',
        date: item.created_at,
        competitors: item.competitors?.length || 0,
        comments: item.statistics?.total_comments || item.processed_comments?.length || 0,
        status: item.status,
      })),
    )
  }, [])

  const openLiveAnalysis = useCallback(async (analysisIdToOpen) => {
    setLoading(true)
    setError(null)
    const detailResult = await getAnalysis(analysisIdToOpen)
    if (detailResult.error) {
      setError(detailResult.error.message)
      setLoading(false)
      return false
    }
    const detail = detailResult.data
    if (detail.status !== 'completed') {
      setError(`Analysis is ${detail.status}`)
      setLoading(false)
      return false
    }

    const statsResult = await getAnalysisStatistics(analysisIdToOpen)
    const liveStatistics = statsResult.error ? detail.statistics : statsResult.data
    setAnalysisId(detail.analysis_id)
    setDatasetId(detail.dataset_id)
    setSelectedChannel(detail.channel)
    setCurrentAnalysis(detail)
    setProcessedComments(detail.processed_comments || [])
    setCompetitors(detail.competitors || [])
    setStatistics(liveStatistics)
    setLoading(false)
    return true
  }, [])

  function applyLiveAnalysis(result) {
    setSelectedChannel(result.channel)
    setCurrentAnalysis(result)
    setProcessedComments(result.processed_comments || [])
    setCompetitors(result.competitors || [])
    setStatistics(result.statistics || null)
    setAnalysisId(result.analysis_id || null)
    setDatasetId(result.dataset_id || null)
    setHistory((items) => {
      const next = [{
        id: crypto.randomUUID(),
        channel: result.channel?.channel_name || 'Unknown channel',
        date: new Date().toISOString(),
        competitors: result.competitors?.length || 0,
        comments: result.comments?.length || 0,
        status: 'completed',
      }, ...items].slice(0, 20)
      localStorage.setItem('audienceiq-history', JSON.stringify(next))
      return next
    })
  }

  // Clears everything the demo saved in this browser and remounts the pages.
  const resetDemo = useCallback(() => {
    Object.keys(localStorage)
      .filter((key) => key.startsWith(DEMO_STORAGE_PREFIX))
      .forEach((key) => localStorage.removeItem(key))
    setDemoVersion((value) => value + 1)
  }, [])

  const value = useMemo(() => ({
    mode, setMode, demoOnly: DEMO_ONLY, demoVersion, resetDemo, selectedChannel, setSelectedChannel, currentAnalysis, setCurrentAnalysis,
    competitors, setCompetitors, processedComments, setProcessedComments, statistics, setStatistics,
    analysisId, datasetId, loadLiveHistory, openLiveAnalysis,
    loading, setLoading, error, setError, backend, history, applyLiveAnalysis,
  }), [
    mode,
    demoVersion,
    resetDemo,
    selectedChannel,
    currentAnalysis,
    competitors,
    processedComments,
    statistics,
    loading,
    error,
    backend,
    history,
    analysisId,
    datasetId,
    setMode,
    loadLiveHistory,
    openLiveAnalysis,
  ])

  return <WorkspaceContext.Provider value={value}>{children}</WorkspaceContext.Provider>
}

export function useWorkspace() {
  const context = useContext(WorkspaceContext)
  if (!context) throw new Error('useWorkspace must be used inside WorkspaceProvider')
  return context
}
