/**
 * Build-time application mode.
 *
 * VITE_APP_MODE=demo  Frontend-only interactive demo. Uses the bundled sample
 *                     dataset, never calls the backend, no keys needed.
 *                     This is the default for production builds (Vercel).
 * VITE_APP_MODE=live  Full-stack app. Talks to the FastAPI backend and keeps the
 *                     Demo/Live switch. This is the default for `npm run dev`.
 */
const requested = String(import.meta.env.VITE_APP_MODE || '').trim().toLowerCase()

export const APP_MODE = requested === 'demo' || requested === 'live'
  ? requested
  : (import.meta.env.PROD ? 'demo' : 'live')

/** True when the build can only ever show the interactive demo. */
export const DEMO_ONLY = APP_MODE === 'demo'

export const GITHUB_URL = import.meta.env.VITE_GITHUB_URL || 'https://github.com/vipinswarnkar/AudienceIQ'

/**
 * Product walkthrough video. A path under /public (default) or an external
 * URL. YouTube links are embedded only after the visitor presses play.
 * Leave the file missing to show the "coming soon" placeholder.
 */
export const DEMO_VIDEO_URL = import.meta.env.VITE_DEMO_VIDEO_URL || '/demo/audienceiq-demo.mp4'
export const DEMO_VIDEO_POSTER = import.meta.env.VITE_DEMO_VIDEO_POSTER || ''

/** localStorage keys owned by the interactive demo; Reset demo clears them. */
export const DEMO_STORAGE_PREFIX = 'audienceiq-demo-'
