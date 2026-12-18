// Turns a completed analysis from your local AudienceIQ backend into a
// sanitized, recorded dataset for the interactive demo.
//
//   node scripts/import-analysis.mjs --api http://127.0.0.1:8001 --id <analysis_id>
//   node scripts/import-analysis.mjs --file exported-analysis.json
//
// Options:
//   --out <path>           default src/demo/recorded/recorded-analysis.json
//   --keep-links           keep public YouTube comment and video links (off by default)
//   --max-comments <n>     keep at most n comments that no theme or idea cites
//   --anonymize-channels   replace channel names with "Your channel" / "Competitor 1..n"
//
// What is removed: comment author names, author channel ids and avatars,
// comment links (unless --keep-links), raw API payloads, warnings and errors.
// Read the output before committing it: you decide whether it is fit to publish.
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { dirname, resolve } from 'node:path'

const args = process.argv.slice(2)
const flag = (name) => args.includes(`--${name}`)
const option = (name) => { const i = args.indexOf(`--${name}`); return i >= 0 ? args[i + 1] : undefined }
const outPath = resolve(option('out') || 'src/demo/recorded/recorded-analysis.json')
const keepLinks = flag('keep-links')
const maxComments = option('max-comments') ? Number(option('max-comments')) : Infinity
const anonymize = flag('anonymize-channels')

async function load() {
  if (option('file')) return JSON.parse(readFileSync(option('file'), 'utf8'))
  const api = option('api'); const id = option('id')
  if (!api || !id) {
    console.error('Usage: node scripts/import-analysis.mjs --api http://127.0.0.1:8001 --id <analysis_id>  (or --file <json>)')
    process.exit(2)
  }
  const get = async (path) => {
    const response = await fetch(`${api.replace(/\/$/, '')}${path}`)
    if (!response.ok) throw new Error(`${path} returned ${response.status}`)
    return response.json()
  }
  const [detail, insights, statistics] = await Promise.all([
    get(`/api/analyses/${id}`), get(`/api/analyses/${id}/insights`), get(`/api/analyses/${id}/statistics`),
  ])
  return { ...detail, ...insights, statistics_summary: statistics }
}

const AUTHOR_KEYS = /^(author|author_.*|.*_author|commenter.*|profile_image.*|avatar.*)$/i
function stripAuthors(value) {
  if (Array.isArray(value)) return value.map(stripAuthors)
  if (value && typeof value === 'object') {
    return Object.fromEntries(Object.entries(value)
      .filter(([key]) => !AUTHOR_KEYS.test(key))
      .filter(([key]) => keepLinks || !['comment_url', 'video_url', 'author_url'].includes(key))
      .map(([key, v]) => [key, stripAuthors(v)]))
  }
  return value
}

const raw = await load()
if (raw.status && raw.status !== 'completed') throw new Error(`Analysis status is ${raw.status}; only completed analyses can be imported`)
let data = stripAuthors(raw)

// Optional channel-name anonymization.
if (anonymize) {
  const names = new Map([[data.channel?.channel_name, 'Your channel']])
  ;(data.competitors || []).forEach((c, i) => names.set(c.channel_name, `Competitor ${i + 1}`))
  let text = JSON.stringify(data)
  for (const [from, to] of names) if (from) text = text.split(JSON.stringify(from).slice(1, -1)).join(to)
  data = JSON.parse(text)
}

const themes = data.audience_signals?.themes || []
const opportunities = data.opportunities?.opportunities || []
const cited = new Set([
  ...themes.flatMap((t) => t.supporting_comment_ids || []),
  ...opportunities.flatMap((o) => o.supporting_comment_ids || []),
])
const themeOf = new Map(themes.flatMap((t) => (t.supporting_comment_ids || []).map((id) => [id, t.theme_id])))
let comments = (data.processed_comments || []).map((c) => ({ ...c, theme_id: themeOf.get(c.comment_id) || null }))
const uncited = comments.filter((c) => !cited.has(c.comment_id))
const trimmed = Number.isFinite(maxComments) && uncited.length > maxComments
if (trimmed) {
  const keep = new Set(uncited.slice(0, maxComments).map((c) => c.comment_id))
  comments = comments.filter((c) => cited.has(c.comment_id) || keep.has(c.comment_id))
}

const statistics = data.statistics_summary || data.statistics || {}
const out = {
  dataset_info: {
    kind: 'recorded',
    label: 'Recorded analysis',
    description: 'Recorded with the full AudienceIQ app and replayed in the browser. Comment authors removed.',
    analyzed_at: data.created_at || null,
    comments_trimmed: trimmed,
    links_kept: keepLinks,
    channels_anonymized: anonymize,
  },
  analysis_id: 'recorded-demo',
  dataset_id: 'recorded-demo',
  status: 'completed',
  channel: data.channel || {},
  niche: data.niche_analysis || {},
  recent_videos: data.recent_videos || [],
  competitors: data.competitors || [],
  processed_comments: comments,
  statistics: { ...statistics, collection: data.collection || data.statistics?.collection || {} },
  collection: data.collection || data.statistics?.collection || {},
  channel_dna: data.channel_dna || {},
  audience_signals: data.audience_signals || {},
  opportunities: data.opportunities || {},
  content_briefs: data.content_briefs || {},
}

mkdirSync(dirname(outPath), { recursive: true })
writeFileSync(outPath, `${JSON.stringify(out, null, 2)}\n`)
console.log(`Wrote ${outPath}`)
console.log(`${comments.length} comments, ${themes.length} themes, ${opportunities.length} opportunities, ${Object.keys(out.content_briefs).length} briefs`)
console.log('Next: npm run demo:validate -- ' + outPath + '  then review the file before committing it.')
