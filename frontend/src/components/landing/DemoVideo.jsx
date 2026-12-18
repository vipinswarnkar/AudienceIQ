import { useEffect, useRef, useState } from 'react'
import { Clapperboard, Maximize, Pause, Play, Volume2, VolumeX } from 'lucide-react'

function youTubeId(url) {
  const match = String(url).match(/(?:youtube\.com\/(?:watch\?v=|embed\/|shorts\/)|youtu\.be\/)([\w-]{11})/)
  return match ? match[1] : null
}

function formatTime(seconds) {
  if (!Number.isFinite(seconds)) return '0:00'
  const m = Math.floor(seconds / 60)
  const s = Math.floor(seconds % 60)
  return `${m}:${String(s).padStart(2, '0')}`
}

function ComingSoon({ checking }) {
  return (
    <div className="video-placeholder" role="img" aria-label="Product walkthrough coming soon">
      <span className="video-placeholder-icon"><Clapperboard size={26} /></span>
      <h3>{checking ? 'Looking for the walkthrough…' : 'Product walkthrough coming soon'}</h3>
      <p>A recorded tour of AudienceIQ will appear here. Until then, the interactive demo shows the full workflow with a sample channel.</p>
    </div>
  )
}

/**
 * Walkthrough player. Shows a placeholder until a real video loads, so the
 * page never pretends a recording exists. YouTube links are embedded only
 * after the visitor presses play.
 */
export default function DemoVideo({ src, poster }) {
  const ytId = youTubeId(src || '')
  const videoRef = useRef(null)
  const frameRef = useRef(null)
  const [status, setStatus] = useState(src ? 'checking' : 'missing')
  const [playing, setPlaying] = useState(false)
  const [muted, setMuted] = useState(false)
  const [time, setTime] = useState(0)
  const [duration, setDuration] = useState(0)
  const [ytStarted, setYtStarted] = useState(false)

  useEffect(() => {
    const onChange = () => setPlaying((value) => value && !!videoRef.current && !videoRef.current.paused)
    document.addEventListener('fullscreenchange', onChange)
    return () => document.removeEventListener('fullscreenchange', onChange)
  }, [])

  if (!src) return <ComingSoon />

  if (ytId) {
    return (
      <div className="video-frame" ref={frameRef}>
        {ytStarted ? (
          <iframe
            title="AudienceIQ product walkthrough"
            src={`https://www.youtube-nocookie.com/embed/${ytId}?autoplay=1&rel=0`}
            allow="autoplay; encrypted-media; picture-in-picture; fullscreen"
            allowFullScreen
          />
        ) : (
          <button type="button" className="video-poster-button" onClick={() => setYtStarted(true)} style={poster ? { backgroundImage: `url(${poster})` } : undefined}>
            <span className="video-play-badge"><Play size={26} /></span>
            <span>Play walkthrough (loads YouTube)</span>
          </button>
        )}
      </div>
    )
  }

  const toggle = () => {
    const video = videoRef.current
    if (!video) return
    if (video.paused) video.play().catch(() => {}); else video.pause()
  }
  const fullscreen = () => {
    const el = frameRef.current
    if (!el) return
    if (document.fullscreenElement) document.exitFullscreen?.()
    else (el.requestFullscreen || el.webkitRequestFullscreen)?.call(el)
  }

  return (
    <div className={`video-frame ${status}`} ref={frameRef}>
      <video
        ref={videoRef}
        src={src}
        poster={poster || undefined}
        preload="metadata"
        playsInline
        onLoadedMetadata={(e) => { setStatus('ready'); setDuration(e.currentTarget.duration) }}
        onError={() => setStatus('missing')}
        onPlay={() => setPlaying(true)}
        onPause={() => setPlaying(false)}
        onEnded={() => setPlaying(false)}
        onTimeUpdate={(e) => setTime(e.currentTarget.currentTime)}
        onClick={toggle}
        onKeyDown={(e) => { if (e.key === ' ' || e.key === 'k') { e.preventDefault(); toggle() } }}
        tabIndex={status === 'ready' ? 0 : -1}
        aria-label="AudienceIQ product walkthrough"
        hidden={status !== 'ready'}
      />
      {status !== 'ready' && <ComingSoon checking={status === 'checking'} />}
      {status === 'ready' && (
        <>
          {!playing && (
            <button type="button" className="video-play-overlay" onClick={toggle} aria-label="Play walkthrough">
              <span className="video-play-badge"><Play size={28} /></span>
            </button>
          )}
          <div className="video-controls">
            <button type="button" onClick={toggle} aria-label={playing ? 'Pause' : 'Play'}>{playing ? <Pause size={16} /> : <Play size={16} />}</button>
            <input
              type="range"
              min={0}
              max={duration || 0}
              step="0.1"
              value={time}
              onChange={(e) => { if (videoRef.current) videoRef.current.currentTime = Number(e.target.value) }}
              aria-label="Seek"
              style={{ '--progress': `${duration ? (time / duration) * 100 : 0}%` }}
            />
            <span className="video-time">{formatTime(time)} / {formatTime(duration)}</span>
            <button type="button" onClick={() => { const video = videoRef.current; if (video) { video.muted = !video.muted; setMuted(video.muted) } }} aria-label={muted ? 'Unmute' : 'Mute'}>{muted ? <VolumeX size={16} /> : <Volume2 size={16} />}</button>
            <button type="button" onClick={fullscreen} aria-label="Fullscreen"><Maximize size={16} /></button>
          </div>
        </>
      )}
    </div>
  )
}
