/**
 * Local question matcher for the interactive demo chat.
 *
 * There is no language model here. A question is matched to one of a fixed
 * set of answer types by keywords and phrases, and the answer is composed from
 * the demo analysis (themes, comments, opportunities). Every answer is
 * labeled as prerecorded in the UI. Questions outside these types get an
 * honest "limited demo" reply.
 */
import { OPPORTUNITY_BASIS_LABELS } from '../components/basisLabels.js'

export const SUGGESTED_QUESTIONS = [
  'What does my audience emotionally connect with?',
  'What does my audience appreciate about my content?',
  "Turn my audience's feelings into five video ideas.",
  'What topics should I create even if nobody explicitly requested them?',
  'What audience frustrations can become content opportunities?',
  'What topics are my competitors covering?',
  'How can I differentiate my next video?',
  'Why was this content opportunity recommended?',
  'Give me a content brief for my next video.',
]

const INTENTS = [
  { key: 'five_ideas', phrases: ['five video ideas', '5 video ideas', 'feelings into', 'emotions into', 'turn my audience'], words: ['ideas', 'idea', 'five', '5', 'suggest', 'suggestions', 'make', 'create', 'next'] },
  { key: 'unrequested', phrases: ['nobody explicitly', 'nobody asked', 'no one asked', 'not requested', 'without request', 'even if nobody', 'not asked', "haven't asked", 'have not asked'], words: ['unrequested', 'requested', 'explicitly', 'nobody', 'implicit', 'hidden'] },
  { key: 'emotional', phrases: ['emotionally connect', 'connect with', 'resonate', 'what do they feel', 'viewers feel', 'audience feel', 'people feel'], words: ['emotion', 'emotions', 'emotional', 'emotionally', 'feel', 'feeling', 'feelings', 'connect', 'resonate', 'nostalgia', 'relatable'] },
  { key: 'appreciation', phrases: ['appreciate about', 'like about', 'love about', 'what works', 'enjoy about'], words: ['appreciate', 'appreciation', 'praise', 'love', 'enjoy', 'favourite', 'favorite', 'like', 'liked', 'loves'] },
  { key: 'frustrations', phrases: ['pain point', 'pain points', 'what annoys', 'complain about'], words: ['frustration', 'frustrations', 'frustrated', 'complaint', 'complaints', 'complain', 'complaining', 'complained', 'pain', 'problem', 'problems', 'annoy', 'stress', 'negative', 'dislike', 'hate'] },
  { key: 'competitors', phrases: ['other channels', 'similar channels', 'competitors covering', 'competition'], words: ['competitor', 'competitors', 'competition', 'compete', 'competing', 'rival', 'rivals', 'channels'] },
  { key: 'differentiate', phrases: ['stand out', 'stand apart', 'different from', 'set me apart', 'unique angle'], words: ['differentiate', 'differentiation', 'unique', 'different', 'distinct', 'angle'] },
  { key: 'why', phrases: ['why was', 'why is', 'why did', 'why this', 'reason for', 'evidence behind', 'based on what'], words: ['why', 'reason', 'recommended', 'justify', 'evidence', 'proof', 'backed'] },
  { key: 'brief', phrases: ['content brief', 'video brief', 'script outline', 'next video plan'], words: ['brief', 'outline', 'script', 'structure', 'hook', 'thumbnail', 'plan'] },
  { key: 'requests', phrases: ['asking for', 'asked for', 'want me to make', 'requests from'], words: ['request', 'requests', 'requested', 'asking', 'demand', 'want', 'wants'] },
  { key: 'curiosity', phrases: ['behind the scenes', 'questions do', 'curious about'], words: ['questions', 'question', 'curious', 'curiosity', 'wonder'] },
]

// Common words that hint at an intent but should not decide it alone.
const WEAK = new Set(['like', 'liked', 'make', 'create', 'next', 'want', 'wants', 'channels', 'different', 'plan', 'evidence', 'question', 'problem', 'ideas', 'idea', 'suggest', 'suggestions', 'five', '5'])

const STOP = new Set('a an and are as at be by can could do does for from give how i in is it me my of on or our should show tell that the their them they this to video videos viewers audience what when where which who why will with would you your about'.split(' '))

function tokens(text) {
  return String(text || '').toLowerCase().replace(/[^\p{L}\p{M}\p{N}\s']/gu, ' ').split(/\s+/).filter(Boolean)
}

function scoreIntent(question) {
  const lower = question.toLowerCase()
  const words = new Set(tokens(question))
  let best = { key: null, score: 0 }
  for (const intent of INTENTS) {
    let score = 0
    for (const phrase of intent.phrases) if (lower.includes(phrase)) score += 3
    for (const word of intent.words) if (words.has(word)) score += WEAK.has(word) ? 0.5 : 1
    if (score > best.score) best = { key: intent.key, score }
  }
  return best
}

const pct = (part, whole) => (whole ? Math.round((part / whole) * 100) : 0)
const cite = (id) => `[${id}]`
const plural = (n, word) => `${n} ${word}${n === 1 ? '' : 's'}`

function quoteLine(c) {
  if (!c) return ''
  const text = c.text || c.original_text || ''
  return `"${text.length > 120 ? `${text.slice(0, 117)}...` : text}" ${cite(c.comment_id)}`
}

export function createChatEngine(analysis) {
  const themes = analysis.audience_signals?.themes || []
  const opportunities = analysis.opportunities?.opportunities || []
  const competitors = analysis.competitors || []
  const comments = analysis.processed_comments || []
  const byTheme = Object.fromEntries(themes.map((t) => [t.theme_id, t]))
  const oppById = Object.fromEntries(opportunities.map((o) => [o.opportunity_id, o]))
  const usableCount = analysis.audience_signals?.analyzed_comment_count || comments.length
  const ownThemes = themes.filter((t) => t.source_type !== 'competitor')
  const ideaFor = (theme) => opportunities.find((o) => o.theme_id === theme.theme_id)
  const channel = analysis.channel?.channel_name || 'your channel'

  function result(content, refs) {
    const evidence = [...new Set(refs.evidence || [])]
    const themeIds = [...new Set(refs.themes || [])]
    const opportunityIds = [...new Set(refs.opportunities || [])]
    return {
      content,
      evidence,
      themes: themeIds,
      opportunities: opportunityIds,
      bases: [...new Set(opportunityIds.map((id) => oppById[id]?.evidence_basis).filter(Boolean))],
    }
  }

  const answers = {
    emotional() {
      const list = ownThemes.filter((t) => t.audience_intent !== 'complaint').slice(0, 4)
      const lines = ['**What your audience says**']
      const refs = { evidence: [], themes: [], opportunities: [] }
      for (const t of list) {
        const q = t.representative_comments?.[0]
        lines.push(`- **${cap(t.expressed_emotion)}** (${t.supporting_comment_count} comments, ${t.theme_id}): ${t.underlying_interest}. ${quoteLine(q)}`)
        refs.themes.push(t.theme_id); if (q) refs.evidence.push(q.comment_id)
      }
      lines.push('', '**My suggestions**')
      for (const t of list.slice(0, 3)) {
        const idea = ideaFor(t)
        if (idea) { lines.push(`- ${cap(t.expressed_emotion)} → **${idea.suggested_title}** (${idea.evidence_basis_label}).`); refs.opportunities.push(idea.opportunity_id) }
      }
      lines.push('', 'Emotions are read from comment wording. They are interpretations, not measurements.')
      return result(lines.join('\n'), refs)
    },
    appreciation() {
      const list = themes.filter((t) => ['specific_appreciation', 'preference', 'generic_appreciation'].includes(t.audience_intent) || (t.rule_intent_counts?.specific_appreciation || 0) > 0)
        .filter((t) => t.source_type !== 'competitor').slice(0, 3)
      const refs = { evidence: [], themes: [], opportunities: [] }
      const lines = ['**What your audience says**']
      if (!list.length) lines.push('- No theme in this analysis is mainly about specific appreciation.')
      for (const t of list) {
        const quotes = (t.representative_comments || []).slice(0, 2)
        lines.push(`- **${t.title}** (${t.supporting_comment_count} comments, ${t.theme_id}).`)
        quotes.forEach((q) => { lines.push(`  ${quoteLine(q)}`); refs.evidence.push(q.comment_id) })
        refs.themes.push(t.theme_id)
      }
      const idea = list.map(ideaFor).find(Boolean)
      lines.push('', '**My suggestions**')
      if (idea) { lines.push(`- Give the thing viewers praise more screen time: **${idea.suggested_title}**. ${idea.why_fits_creator}`); refs.opportunities.push(idea.opportunity_id) }
      lines.push('- Specific praise ("her timing is perfect") is more useful than "nice video", because it tells you what to keep.')
      return result(lines.join('\n'), refs)
    },
    five_ideas() {
      const list = opportunities.filter((o) => o.expressed_emotion && o.supporting_comment_count > 0).slice(0, 5)
      const refs = { evidence: [], themes: [], opportunities: list.map((o) => o.opportunity_id) }
      const lines = ['Five ideas built from what viewers feel, each traced to its evidence:', '']
      list.forEach((o, i) => {
        lines.push(`${i + 1}. **${o.suggested_title}**`)
        lines.push(`- ${cap(o.expressed_emotion)} → ${o.underlying_interest} → ${o.evidence_basis_label}, ${plural(o.supporting_comment_count, 'comment')}.`)
        const q = o.representative_comments?.[0]
        if (q) { lines.push(`- ${quoteLine(q)}`); refs.evidence.push(q.comment_id) }
        if (o.theme_id) refs.themes.push(o.theme_id)
      })
      lines.push('', `Only ${OPPORTUNITY_BASIS_LABELS.explicit_audience_demand.toLowerCase()} means viewers asked for the video. The others are interpretations of how they feel.`)
      return result(lines.join('\n'), refs)
    },
    unrequested() {
      const list = opportunities.filter((o) => !o.is_observed_demand).slice(0, 5)
      const refs = { evidence: [], themes: [], opportunities: list.map((o) => o.opportunity_id) }
      const lines = ['Most viewers never write "please make a video on...". These ideas come from feelings, preferences, your uploads, competitors and your niche:', '']
      for (const o of list) {
        lines.push(`- **${o.suggested_title}** (${o.evidence_basis_label}${o.supporting_comment_count ? `, ${plural(o.supporting_comment_count, 'comment')}` : ', no comment evidence'}). ${o.why_appeals}`)
        if (o.theme_id) refs.themes.push(o.theme_id)
        if (o.representative_comments?.[0]) refs.evidence.push(o.representative_comments[0].comment_id)
      }
      lines.push('', 'Treat these as hypotheses to test, for example with a short or a community post first.')
      return result(lines.join('\n'), refs)
    },
    frustrations() {
      const list = themes.filter((t) => ['frustration', 'disappointment', 'confusion'].includes(t.expressed_emotion) || ['pain_point', 'complaint', 'unmet_need'].includes(t.audience_intent))
      const refs = { evidence: [], themes: list.map((t) => t.theme_id), opportunities: [] }
      const lines = ['**What your audience says**']
      if (!list.length) lines.push('- No strong frustration theme was found.')
      for (const t of list) {
        const q = t.representative_comments?.[0]
        const where = t.source_type === 'competitor' ? 'competitor audience' : t.source_type === 'both' ? 'both audiences' : 'your audience'
        lines.push(`- **${t.title}** (${where}, ${t.supporting_comment_count} comments). ${quoteLine(q)}`)
        if (q) refs.evidence.push(q.comment_id)
      }
      lines.push('', '**My suggestions**')
      for (const t of list) {
        const idea = ideaFor(t)
        if (idea) { lines.push(`- Turn it into content: **${idea.suggested_title}**. ${idea.differentiation_angle}`); refs.opportunities.push(idea.opportunity_id) }
        else if (t.audience_intent === 'complaint') lines.push(`- ${t.theme_id} is production feedback, not a topic. Fix it in editing: ${t.underlying_interest.toLowerCase()}.`)
        else if (t.source_type === 'competitor') lines.push(`- ${t.theme_id} appears only in a competitor audience. Worth watching, but your viewers have not raised it.`)
      }
      lines.push('', 'Handle pressure topics with care: the pain behind some of these comments is real.')
      return result(lines.join('\n'), refs)
    },
    competitors() {
      const refs = { evidence: [], themes: [], opportunities: [] }
      const lines = ['**What competitors cover**']
      for (const c of competitors) lines.push(`- **${c.channel_name}**: ${(c.recent_videos || []).map((v) => v.title).join('; ') || 'no recent videos stored'}.`)
      const shared = themes.filter((t) => t.source_type === 'both')
      const only = themes.filter((t) => t.source_type === 'competitor')
      lines.push('', '**What their audiences say**')
      for (const t of [...shared, ...only]) {
        const q = (t.representative_comments || []).find((c) => c.source_type === 'competitor') || t.representative_comments?.[0]
        lines.push(`- ${t.source_type === 'both' ? 'Shared with your audience' : 'Only in competitor audiences'}: **${t.title}** ${quoteLine(q)}`)
        refs.themes.push(t.theme_id); if (q) refs.evidence.push(q.comment_id)
      }
      const ideas = opportunities.filter((o) => o.evidence_basis === 'competitor_inspired')
      if (ideas.length) {
        lines.push('', '**My suggestions**')
        ideas.forEach((o) => { lines.push(`- **${o.suggested_title}**: ${o.differentiation_angle}`); refs.opportunities.push(o.opportunity_id) })
      }
      return result(lines.join('\n'), refs)
    },
    differentiate() {
      const refs = { evidence: [], themes: [], opportunities: [] }
      const strengths = themes.filter((t) => t.source_type === 'own' && ['specific_appreciation', 'preference', 'question'].includes(t.audience_intent))
      const lines = ['**What only your audience responds to**']
      for (const t of strengths) {
        const q = t.representative_comments?.[0]
        lines.push(`- **${t.title}** ${quoteLine(q)}`)
        refs.themes.push(t.theme_id); if (q) refs.evidence.push(q.comment_id)
      }
      lines.push('', '**How to stand apart**')
      for (const o of opportunities.filter((x) => x.differentiation_angle).slice(0, 4)) {
        lines.push(`- **${o.suggested_title}**: ${o.differentiation_angle}`)
        refs.opportunities.push(o.opportunity_id)
      }
      lines.push('', 'Your recurring characters and small-cast sketch format are the clearest difference from the storytime and vlog channels in this sample.')
      return result(lines.join('\n'), refs)
    },
    why(question, context) {
      const o = pickOpportunity(question, context) || opportunities[0]
      if (!o) return null
      const theme = o.theme_id ? byTheme[o.theme_id] : null
      const quotes = (o.representative_comments || []).slice(0, 2)
      const lines = [
        `**Why "${o.suggested_title}" (${o.opportunity_id}) was recommended**`,
        `- **Basis:** ${o.evidence_basis_label}. ${o.is_observed_demand ? 'Viewers asked for this directly.' : 'Nobody asked for this exact video; it is an interpretation.'}`,
        `- **Evidence:** ${o.supporting_comment_count ? `${plural(o.supporting_comment_count, 'comment')} across ${plural(o.supporting_video_ids?.length || 0, 'video')}` : 'no comment evidence'}${theme ? ` in theme ${theme.theme_id} (${theme.title})` : ''}.`,
      ]
      if (o.expressed_emotion) lines.push(`- **Feeling to idea:** ${cap(o.expressed_emotion)} → ${o.underlying_interest} → ${o.suggested_title}.`)
      lines.push(`- **Why it fits ${channel}:** ${o.why_fits_creator}`)
      lines.push(`- **Rank:** #${o.rank}, ordered by evidence type first, then by supporting comments.`)
      quotes.forEach((q) => lines.push(`- ${quoteLine(q)}`))
      if (o.evidence_limitations) lines.push('', `Limits: ${o.evidence_limitations}`)
      return result(lines.join('\n'), { evidence: quotes.map((q) => q.comment_id), themes: theme ? [theme.theme_id] : [], opportunities: [o.opportunity_id] })
    },
    brief(question, context) {
      const o = pickOpportunity(question, context) || opportunities[0]
      const brief = o && analysis.content_briefs?.[o.opportunity_id]?.current
      if (!brief) return null
      const lines = [
        `**Content brief: ${o.suggested_title}** (${o.opportunity_id}, ${o.evidence_basis_label})`,
        '',
        `**Titles:** ${brief.titles.join(' / ')}`,
        `**Concept:** ${brief.core_concept}`,
        `**Emotional connection:** ${brief.emotional_connection}`,
        `**Hook:** "${brief.opening_hook}"`,
        '**Structure:**',
        ...brief.video_structure.map((s, i) => `- ${i + 1}. ${s.section}: ${s.notes}`),
        `**Thumbnail:** ${brief.thumbnail_concept}`,
        `**Differentiation:** ${brief.differentiation_angle}`,
        '',
        'Open Content Studio to copy or download the full brief.',
      ]
      return { ...result(lines.join('\n'), { evidence: (o.representative_comments || []).map((q) => q.comment_id), themes: o.theme_id ? [o.theme_id] : [], opportunities: [o.opportunity_id] }), briefOpportunityId: o.opportunity_id }
    },
    requests() {
      const list = themes.filter((t) => t.audience_intent === 'explicit_content_request' || (t.rule_intent_counts?.explicit_content_request || 0) > 0)
      const refs = { evidence: [], themes: list.map((t) => t.theme_id), opportunities: [] }
      const lines = ['**What viewers explicitly asked for**']
      if (!list.length) lines.push('- No comment in this analysis explicitly asked for a video.')
      for (const t of list) {
        lines.push(`- **${t.title}** (${t.rule_intent_counts?.explicit_content_request || t.supporting_comment_count} requests).`)
        for (const q of (t.representative_comments || []).slice(0, 2)) { lines.push(`  ${quoteLine(q)}`); refs.evidence.push(q.comment_id) }
        const idea = ideaFor(t)
        if (idea) refs.opportunities.push(idea.opportunity_id)
      }
      const suggestion = comments.filter((c) => c.intent === 'suggestion' && c.embedding_eligible)
      if (suggestion.length) {
        lines.push('', `Also ${plural(suggestion.length, 'softer suggestion')}, for example ${quoteLine({ ...suggestion[0], text: suggestion[0].original_text })}`)
        refs.evidence.push(suggestion[0].comment_id)
      }
      lines.push('', `Explicit requests are the strongest evidence type, but they are rare: ${pct(list.reduce((s, t) => s + (t.rule_intent_counts?.explicit_content_request || 0), 0), usableCount)}% of usable comments here.`)
      return result(lines.join('\n'), refs)
    },
    curiosity() {
      const list = themes.filter((t) => t.audience_intent === 'question' || t.expressed_emotion === 'curiosity')
      const refs = { evidence: [], themes: list.map((t) => t.theme_id), opportunities: [] }
      const lines = ['**What viewers are curious about**']
      for (const t of list) {
        for (const q of (t.representative_comments || []).slice(0, 3)) { lines.push(`- ${quoteLine(q)}`); refs.evidence.push(q.comment_id) }
        const idea = ideaFor(t)
        if (idea) { lines.push('', `**My suggestion:** ${idea.suggested_title}. ${idea.evidence_limitations}`); refs.opportunities.push(idea.opportunity_id) }
      }
      return result(lines.join('\n'), refs)
    },
  }

  function pickOpportunity(question, context) {
    const idMatch = question.match(/\bO\d+\b/i)
    if (idMatch && oppById[idMatch[0].toUpperCase()]) return oppById[idMatch[0].toUpperCase()]
    const words = new Set(tokens(question).filter((w) => !STOP.has(w) && w.length > 3))
    let best = null
    let bestScore = 0
    for (const o of opportunities) {
      const score = tokens(o.suggested_title).filter((w) => words.has(w)).length
      if (score > bestScore) { best = o; bestScore = score }
    }
    if (bestScore >= 1) return best
    const last = context?.lastOpportunityIds?.[0]
    return last ? oppById[last] : null
  }

  // Keyword search over comments, for questions about a specific topic.
  function topicSearch(question) {
    const words = tokens(question).filter((w) => !STOP.has(w) && w.length > 3)
    if (!words.length) return null
    const hits = comments.filter((c) => c.embedding_eligible && words.some((w) => c.original_text.toLowerCase().includes(w)))
    if (hits.length < 2) return null
    const top = [...hits].sort((a, b) => b.like_count - a.like_count).slice(0, 4)
    const themeIds = [...new Set(hits.map((c) => c.theme_id).filter(Boolean))]
    const lines = [`**Comments that mention ${words.filter((w) => hits.some((c) => c.original_text.toLowerCase().includes(w))).map((w) => `"${w}"`).join(', ')}**`]
    top.forEach((c) => lines.push(`- ${quoteLine({ ...c, text: c.original_text })} (${c.source_type === 'competitor' ? c.channel_name : 'your audience'})`))
    if (themeIds.length) lines.push('', `These belong to ${themeIds.map((id) => `${id} (${byTheme[id]?.title})`).join(', ')}.`)
    lines.push('', 'This is a simple keyword search of the sample comments. In the full app, the chat retrieves comments by meaning and an AI model writes the answer.')
    const opps = opportunities.filter((o) => themeIds.includes(o.theme_id)).map((o) => o.opportunity_id)
    return result(lines.join('\n'), { evidence: top.map((c) => c.comment_id), themes: themeIds, opportunities: opps })
  }

  function limited() {
    return {
      ...result([
        'This question is outside what the interactive demo can answer. The demo has no AI model: it matches questions to a fixed set of prerecorded answer types built from the sample analysis.',
        '',
        'Try one of the suggested questions, or ask about emotions, appreciation, frustrations, requests, competitors, differentiation, a specific idea (for example "why O3?") or a content brief.',
        '',
        'The full-stack app answers open questions with retrieval over real comments and an AI model.',
      ].join('\n'), {}),
      unsupported: true,
    }
  }

  return {
    answer(question, context = {}) {
      const text = String(question || '').trim()
      if (!text) return limited()
      const exact = SUGGESTED_QUESTIONS.findIndex((q) => q.toLowerCase() === text.toLowerCase())
      const forced = ['emotional', 'appreciation', 'five_ideas', 'unrequested', 'frustrations', 'competitors', 'differentiate', 'why', 'brief'][exact]
      let { key, score } = forced ? { key: forced, score: 9 } : scoreIntent(text)
      // "O3?" alone, or a question naming an idea, is asking about that idea.
      if (!forced && /\bO\d+\b/i.test(text) && key !== 'brief') { key = 'why'; score = Math.max(score, 1) }
      const response = key && score >= 1 ? answers[key](text, context) : null
      const final = response || topicSearch(text) || limited()
      return { ...final, matched: response ? key : final.unsupported ? 'unsupported' : 'topic_search' }
    },
  }
}

function cap(value) {
  const text = String(value || '').replaceAll('_', ' ')
  return text.charAt(0).toUpperCase() + text.slice(1)
}
