/**
 * The analysis the interactive demo shows.
 *
 * 1. src/demo/recorded/*.json: a sanitized recorded analysis created with
 *    `npm run demo:import` (see README). Used when present.
 * 2. Otherwise the hand-written synthetic sample from sampleDataset.js.
 */
import { buildSyntheticAnalysis } from './buildDemoAnalysis.js'

function loadRecorded() {
  const files = import.meta.glob('./recorded/*.json', { eager: true, import: 'default' })
  const first = Object.values(files)[0]
  if (!first) return null
  return {
    ...first,
    is_demo: true,
    dataset_info: { kind: 'recorded', label: 'Recorded analysis', ...(first.dataset_info || {}) },
    collection: first.collection || first.statistics?.collection || {},
    content_briefs: first.content_briefs || {},
  }
}

export const demoAnalysis = loadRecorded() || buildSyntheticAnalysis()
export const isSyntheticDemo = demoAnalysis.dataset_info?.kind !== 'recorded'
export const demoCommentsById = Object.fromEntries(demoAnalysis.processed_comments.map((c) => [c.comment_id, c]))
export const demoVideos = [
  ...(demoAnalysis.recent_videos || []).map((v) => ({ video_id: v.video_id, title: v.title, source_type: 'own', channel_name: demoAnalysis.channel?.channel_name })),
  ...demoAnalysis.competitors.flatMap((c) => (c.recent_videos || []).map((v) => ({ video_id: v.video_id, title: v.title, source_type: 'competitor', channel_name: c.channel_name }))),
]
