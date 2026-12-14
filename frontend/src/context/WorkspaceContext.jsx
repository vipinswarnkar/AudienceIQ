import { createContext, useContext, useEffect, useMemo, useState } from 'react'
import { checkHealth } from '../services/channelApi.js'
import { demoWorkspace } from '../data/demo/workspace.js'

const WorkspaceContext = createContext(null)

export function WorkspaceProvider({ children }) {
  const [mode, setModeState] = useState(() => localStorage.getItem('audienceiq-mode') || 'demo')
  const [selectedChannel, setSelectedChannel] = useState(() => mode === 'demo' ? demoWorkspace.channel : null)
  const [currentAnalysis, setCurrentAnalysis] = useState(() => mode === 'demo' ? demoWorkspace : null)
  const [processedComments, setProcessedComments] = useState(() => mode === 'demo' ? demoWorkspace.comments : [])
  const [competitors, setCompetitors] = useState(() => mode === 'demo' ? demoWorkspace.competitors : [])
  const [statistics, setStatistics] = useState(() => mode === 'demo' ? demoWorkspace.statistics : null)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState(null)
  const [backend, setBackend] = useState({ status: 'checking', data: null })
  const [history, setHistory] = useState(() => {
    try { return JSON.parse(localStorage.getItem('audienceiq-history') || '[]') } catch { return [] }
  })

  useEffect(() => {
    localStorage.setItem('audienceiq-mode', mode)
  }, [mode])

  useEffect(() => {
    const reduced = localStorage.getItem('audienceiq-reduced-motion') === 'true'
    document.documentElement.dataset.reducedMotion = reduced ? 'true' : 'false'
  }, [])

  useEffect(() => {
    const controller = new AbortController()
    checkHealth(controller.signal).then((result) => {
      setBackend(result.error
        ? { status: 'offline', data: null, error: result.error.message }
        : { status: 'online', data: result.data })
    })
    return () => controller.abort()
  }, [])

  function setMode(nextMode) {
    setModeState(nextMode)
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
    }
  }

  function applyLiveAnalysis(result) {
    setSelectedChannel(result.channel)
    setCurrentAnalysis(result)
    setProcessedComments(result.processed_comments || [])
    setCompetitors(result.competitors || [])
    setStatistics(result.statistics || null)
    setHistory((items) => {
      const next = [{
        id: crypto.randomUUID(),
        channel: result.channel?.channel_name || 'Unknown channel',
        date: new Date().toISOString(),
        competitors: result.competitors?.length || 0,
        comments: result.comments?.length || 0,
        status: 'completed',
      }, ...items].slice(20)
      localStorage.setItem('audienceiq-history', JSON.stringify(next))
      return next
    })
  }

  const value = useMemo(() => ({
    mode, setMode, selectedChannel, setSelectedChannel, currentAnalysis, setCurrentAnalysis,
    competitors, setCompetitors, processedComments, setProcessedComments, statistics, setStatistics,
    loading, setLoading, error, setError, backend, history, applyLiveAnalysis,
  }), [mode, selectedChannel, currentAnalysis, competitors, processedComments, statistics, loading, error, backend, history])

  return <WorkspaceContext.Provider value={value}>{children}</WorkspaceContext.Provider>
}

export function useWorkspace() {
  const context = useContext(WorkspaceContext)
  if (!context) throw new Error('useWorkspace must be used inside WorkspaceProvider')
  return context
}
