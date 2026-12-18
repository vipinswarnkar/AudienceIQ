import { OPPORTUNITY_BASIS_LABELS } from './basisLabels.js'

/** Plain-text version of a content brief, for copy and download. */
export function briefToText(brief, opportunity, { synthetic = false } = {}) {
  if (!brief) return ''
  const lines = []
  const push = (...items) => lines.push(...items)
  push(`AudienceIQ content brief: ${opportunity?.suggested_title || brief.titles?.[0] || brief.opportunity_id}`)
  if (synthetic) push('Illustrative brief from the AudienceIQ interactive demo (synthetic sample data).')
  push('')
  if (brief.titles?.length) { push('TITLE OPTIONS'); brief.titles.forEach((t, i) => push(`${i + 1}. ${t}`)); push('') }
  for (const [label, value] of [
    ['CORE CONCEPT', brief.core_concept],
    ['EMOTIONAL CONNECTION', brief.emotional_connection],
    ['TARGET AUDIENCE (HYPOTHESIS)', brief.target_audience_hypothesis],
    ['OPENING HOOK', brief.opening_hook],
  ]) if (value) push(label, value, '')
  if (brief.video_structure?.length) {
    push('VIDEO STRUCTURE')
    brief.video_structure.forEach((s, i) => push(`${i + 1}. ${s.section}${s.purpose ? ` (${s.purpose})` : ''}${s.notes ? `: ${s.notes}` : ''}`))
    push('')
  }
  if (brief.key_points?.length) { push('KEY SCENES AND POINTS'); brief.key_points.forEach((p) => push(`- ${p}`)); push('') }
  for (const [label, value] of [
    ['THUMBNAIL CONCEPT', brief.thumbnail_concept],
    ['DIFFERENTIATION', brief.differentiation_angle],
  ]) if (value) push(label, value, '')
  const evidence = brief.supporting_evidence
  if (evidence) {
    push('EVIDENCE')
    push(`Basis: ${OPPORTUNITY_BASIS_LABELS[evidence.evidence_basis] || evidence.evidence_basis}`)
    push(`Supporting comments: ${evidence.supporting_comment_count ?? 0}${evidence.supporting_comment_ids?.length ? ` (${evidence.supporting_comment_ids.join(', ')})` : ''}`)
    if (opportunity?.evidence_limitations) push(`Limits: ${opportunity.evidence_limitations}`)
  }
  return lines.join('\n').trim() + '\n'
}

export async function copyText(text) {
  try {
    await navigator.clipboard.writeText(text)
    return true
  } catch {
    // Clipboard access can be denied (insecure context, permissions).
    const area = document.createElement('textarea')
    area.value = text
    area.setAttribute('readonly', '')
    area.style.position = 'fixed'
    area.style.opacity = '0'
    document.body.appendChild(area)
    area.select()
    const ok = document.execCommand?.('copy') ?? false
    area.remove()
    return ok
  }
}

export function downloadText(filename, text) {
  const blob = new Blob([text], { type: 'text/plain;charset=utf-8' })
  const url = URL.createObjectURL(blob)
  const link = document.createElement('a')
  link.href = url
  link.download = filename
  document.body.appendChild(link)
  link.click()
  link.remove()
  setTimeout(() => URL.revokeObjectURL(url), 1000)
}

export function briefFilename(opportunity, brief) {
  const base = (opportunity?.suggested_title || brief?.titles?.[0] || brief?.opportunity_id || 'brief')
    .toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 60)
  return `audienceiq-brief-${base || 'brief'}.txt`
}
