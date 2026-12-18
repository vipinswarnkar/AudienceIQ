// Checks that the interactive demo's dataset is internally consistent:
// every evidence reference resolves and every count matches the records.
// Usage: node scripts/validate-demo-data.mjs [path/to/recorded.json]
import { readFileSync } from 'node:fs'
import { buildSyntheticAnalysis } from '../src/demo/buildDemoAnalysis.js'

const file = process.argv[2]
const analysis = file ? JSON.parse(readFileSync(file, 'utf8')) : buildSyntheticAnalysis()
const errors = []
const fail = (message) => errors.push(message)

const comments = analysis.processed_comments || []
const byId = new Map(comments.map((c) => [c.comment_id, c]))
if (byId.size !== comments.length) fail('Duplicate comment ids')

const videoIds = new Set([
  ...(analysis.recent_videos || []).map((v) => v.video_id),
  ...(analysis.competitors || []).flatMap((c) => (c.recent_videos || []).map((v) => v.video_id)),
])
for (const c of comments) {
  if (videoIds.size && !videoIds.has(c.video_id)) fail(`Comment ${c.comment_id} has unknown video ${c.video_id}`)
  if (c.comment_url && /youtube\.com/.test(c.comment_url) && c.is_synthetic) fail(`Synthetic comment ${c.comment_id} links to YouTube`)
}

const signals = analysis.audience_signals || {}
const themes = signals.themes || []
const themeIds = new Set(themes.map((t) => t.theme_id))
for (const t of themes) {
  const ids = t.supporting_comment_ids || []
  if (ids.length !== t.supporting_comment_count) fail(`Theme ${t.theme_id} count ${t.supporting_comment_count} != ${ids.length} ids`)
  for (const id of ids) if (!byId.has(id)) fail(`Theme ${t.theme_id} references missing comment ${id}`)
  for (const q of t.representative_comments || []) if (!byId.has(q.comment_id)) fail(`Theme ${t.theme_id} quotes missing comment ${q.comment_id}`)
  const videos = new Set(ids.map((id) => byId.get(id)?.video_id))
  if (videos.size !== t.distinct_video_count) fail(`Theme ${t.theme_id} distinct videos ${t.distinct_video_count} != ${videos.size}`)
}
const usable = comments.filter((c) => c.embedding_eligible)
const trimmed = Boolean(analysis.dataset_info?.comments_trimmed)
if (!trimmed && signals.analyzed_comment_count !== usable.length) fail(`analyzed_comment_count ${signals.analyzed_comment_count} != ${usable.length}`)
for (const [scope, dist] of Object.entries(signals.distributions || {})) {
  for (const [kind, block] of Object.entries(dist)) {
    const total = Object.values(block.counts || {}).reduce((a, b) => a + b, 0)
    if (total !== block.denominator) fail(`Distribution ${scope}.${kind} sums to ${total}, denominator ${block.denominator}`)
  }
}

const opportunities = analysis.opportunities?.opportunities || []
const ranks = opportunities.map((o) => o.rank).sort((a, b) => a - b)
ranks.forEach((rank, i) => { if (rank !== i + 1) fail('Opportunity ranks are not 1..n') })
for (const o of opportunities) {
  const ids = o.supporting_comment_ids || []
  if (ids.length !== o.supporting_comment_count) fail(`${o.opportunity_id} count ${o.supporting_comment_count} != ${ids.length} ids`)
  for (const id of ids) if (!byId.has(id)) fail(`${o.opportunity_id} references missing comment ${id}`)
  if (o.theme_id && !themeIds.has(o.theme_id)) fail(`${o.opportunity_id} references missing theme ${o.theme_id}`)
  if (o.is_observed_demand !== (o.evidence_basis === 'explicit_audience_demand')) fail(`${o.opportunity_id} mislabels observed demand`)
  if (o.evidence_basis === 'explicit_audience_demand' && !ids.some((id) => byId.get(id)?.intent === 'explicit_content_request' || !byId.get(id)?.intent)) fail(`${o.opportunity_id} claims explicit demand without a request comment`)
  const brief = analysis.content_briefs?.[o.opportunity_id]?.current
  if (brief && brief.opportunity_id !== o.opportunity_id) fail(`Brief for ${o.opportunity_id} has wrong id`)
}

const stats = analysis.dataset_info?.comments_trimmed ? {} : (analysis.statistics || {})
if (stats.total_collected_comments != null && stats.total_collected_comments !== comments.length) fail(`total_collected_comments ${stats.total_collected_comments} != ${comments.length}`)
if (stats.eligible_comments != null && stats.eligible_comments !== usable.length) fail(`eligible_comments ${stats.eligible_comments} != ${usable.length}`)
const own = comments.filter((c) => c.source_type === 'own').length
if (stats.own_audience_comments != null && stats.own_audience_comments !== own) fail(`own_audience_comments mismatch`)

const bases = new Set(opportunities.map((o) => o.evidence_basis))
console.log(`Comments ${comments.length} (usable ${usable.length}), themes ${themes.length}, opportunities ${opportunities.length}, evidence bases ${bases.size}`)
if (errors.length) {
  console.error(`\n${errors.length} problem(s):\n- ${errors.join('\n- ')}`)
  process.exit(1)
}
console.log('Demo dataset is consistent.')
