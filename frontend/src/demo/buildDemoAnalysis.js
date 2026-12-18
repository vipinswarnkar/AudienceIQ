/**
 * Builds the interactive demo's analysis in the same shape the FastAPI backend
 * returns, so the existing dashboard components render it unchanged.
 *
 * demoAnalysis.js prefers a sanitized recorded analysis when one exists and
 * otherwise uses this synthetic build. This file has no Vite-only code, so
 * scripts/validate-demo-data.mjs can run it under plain Node.
 *
 * All counts, distributions, evidence lists and ranks below are computed from
 * the comment rows, so every statistic agrees with the evidence shown.
 */
import {
  BRIEFS, CHANNEL, COMMENT_ROWS, COMPETITORS, DATASET_INFO, NICHE,
  OPPORTUNITIES, OWN_VIDEOS, THEMES,
} from './sampleDataset.js'
import { OPPORTUNITY_BASIS_LABELS } from '../components/basisLabels.js'

const BASIS_PRIORITY = {
  explicit_audience_demand: 5, inferred_audience_interest: 4, audience_preference: 4,
  competitor_inspired: 3, content_continuation: 3, niche_based_creative_suggestion: 1,
}

function sortedCounts(values) {
  const counts = {}
  for (const value of values) counts[value] = (counts[value] || 0) + 1
  return Object.fromEntries(Object.entries(counts).sort((a, b) => b[1] - a[1]))
}

function median(values) {
  const sorted = [...values].sort((a, b) => a - b)
  const mid = Math.floor(sorted.length / 2)
  return sorted.length % 2 ? sorted[mid] : (sorted[mid - 1] + sorted[mid]) / 2
}

export function buildSyntheticAnalysis() {
  const videos = new Map()
  for (const video of OWN_VIDEOS) videos.set(video.video_id, { ...video, channel_name: CHANNEL.channel_name, channel_id: CHANNEL.channel_id, source_type: 'own' })
  for (const competitor of COMPETITORS) {
    for (const video of competitor.videos) videos.set(video.video_id, { ...video, channel_name: competitor.channel_name, channel_id: competitor.channel_id, source_type: 'competitor' })
  }

  const comments = COMMENT_ROWS.map(([id, videoId, text, language, likes, emotion, intent, themeId, quality]) => {
    const video = videos.get(videoId)
    if (!video) throw new Error(`Demo comment ${id} points to unknown video ${videoId}`)
    if (themeId && !THEMES[themeId]) throw new Error(`Demo comment ${id} points to unknown theme ${themeId}`)
    const eligible = !quality
    return {
      comment_id: id,
      original_text: text,
      cleaned_text: text,
      embedding_text: eligible ? text.toLowerCase() : '',
      source_type: video.source_type,
      channel_id: video.channel_id,
      channel_name: video.channel_name,
      video_id: videoId,
      video_title: video.title,
      video_url: null,
      comment_url: null,
      like_count: likes,
      reply_count: Math.round(likes / 14),
      language,
      script: language === 'hindi' ? 'devanagari' : 'latin',
      is_noise: quality === 'noise',
      is_suspected_spam: quality === 'spam',
      embedding_eligible: eligible,
      quality_flags: quality === 'noise' ? ['too_short'] : quality === 'spam' ? ['promotional_link'] : [],
      duplicate_text_count: 1,
      emotion: eligible ? emotion : null,
      intent: eligible ? intent : null,
      theme_id: eligible ? themeId : null,
      is_synthetic: true,
    }
  })
  const usable = comments.filter((c) => c.embedding_eligible)
  const byId = Object.fromEntries(comments.map((c) => [c.comment_id, c]))
  const quote = (c) => ({
    comment_id: c.comment_id, text: c.original_text, video_id: c.video_id, video_title: c.video_title,
    comment_url: null, channel_name: c.channel_name, source_type: c.source_type, like_count: c.like_count, language: c.language,
  })
  const topQuotes = (list, n = 3) => [...list].sort((a, b) => b.like_count - a.like_count).slice(0, n).map(quote)

  // Audience signals
  const distribution = (list, field, label) => {
    const labeled = list.map((c) => c[field] || 'unknown')
    return {
      method: 'rule-based',
      denominator: list.length,
      counts: sortedCounts(labeled),
      note: `${list.length} usable comments. Labels are synthetic and stand in for the multilingual ${label} rules.`,
    }
  }
  const scope = (list) => ({ emotions: distribution(list, 'emotion', 'emotion'), intents: distribution(list, 'intent', 'intent') })

  const themes = Object.entries(THEMES).map(([themeId, theme]) => {
    const members = usable.filter((c) => c.theme_id === themeId)
    const own = members.filter((c) => c.source_type === 'own').length
    const competitor = members.length - own
    const videoIds = [...new Set(members.map((c) => c.video_id))]
    return {
      theme_id: themeId,
      ...theme,
      labeled_by: 'synthetic',
      supporting_comment_ids: members.map((c) => c.comment_id),
      supporting_comment_count: members.length,
      supporting_video_ids: videoIds,
      distinct_video_count: videoIds.length,
      source_counts: { own, competitor },
      source_type: own && competitor ? 'both' : own ? 'own' : 'competitor',
      total_likes: members.reduce((sum, c) => sum + c.like_count, 0),
      grouping_method: 'hand-grouped sample (stands in for semantic clustering)',
      rule_emotion_counts: sortedCounts(members.map((c) => c.emotion)),
      rule_intent_counts: sortedCounts(members.map((c) => c.intent)),
      representative_comments: topQuotes(members),
    }
  }).sort((a, b) => b.supporting_comment_count - a.supporting_comment_count)
  const themeById = Object.fromEntries(themes.map((t) => [t.theme_id, t]))
  const clustered = themes.reduce((sum, t) => sum + t.supporting_comment_count, 0)

  const audienceSignals = {
    version: 1,
    analyzed_comment_count: usable.length,
    clustered_comment_count: clustered,
    unclustered_comment_count: usable.length - clustered,
    theme_count: themes.length,
    themes,
    distributions: {
      all: scope(usable),
      own: scope(usable.filter((c) => c.source_type === 'own')),
      competitor: scope(usable.filter((c) => c.source_type === 'competitor')),
    },
    llm_labeled_subset: 0,
    method: {
      labels: 'Synthetic labels written with the dataset. In the full app, multilingual rules label every usable comment.',
      grouping: 'Hand-grouped sample. In the full app, multilingual embeddings are clustered with agglomerative clustering.',
      naming: 'Written by hand. In the full app, an AI model names each theme from a few representative comments.',
    },
    limitations: [
      'Synthetic sample: comments were written by hand to demonstrate the product, not collected from YouTube.',
      'Emotions are interpretations of comment text, not measurements of how viewers feel.',
      `Only ${usable.length} usable comments. Real analyses usually contain hundreds or thousands.`,
    ],
  }

  // Channel DNA
  const ownViews = OWN_VIDEOS.map((v) => v.view_count)
  const medianViews = median(ownViews)
  const dates = OWN_VIDEOS.map((v) => new Date(v.published_at).getTime()).sort((a, b) => a - b)
  const gaps = dates.slice(1).map((d, i) => Math.round((d - dates[i]) / 86400000))
  const performance = OWN_VIDEOS.map((v) => {
    const ratio = Math.round((v.view_count / medianViews) * 100) / 100
    return {
      video_id: v.video_id, title: v.title, view_count: v.view_count, views_vs_median: ratio,
      performance: ratio >= 1.3 ? 'above_typical' : ratio <= 0.7 ? 'below_typical' : 'typical',
    }
  })
  const channelDna = {
    version: 1,
    verified: {
      channel_name: CHANNEL.channel_name,
      subscriber_count: CHANNEL.subscriber_count,
      total_views: CHANNEL.view_count,
      total_videos: CHANNEL.video_count,
      videos_analyzed: OWN_VIDEOS.length,
      upload_cadence: { median_days_between_uploads: median(gaps), analyzed_span_days: Math.round((dates.at(-1) - dates[0]) / 86400000) },
      relative_performance: { median_views: medianViews, videos: performance, note: 'Compared with this channel\'s own median, never with other channels.' },
    },
    inferred: {
      primary_niche: NICHE.primary_niche,
      sub_niches: NICHE.sub_niches,
      niche_source: 'synthetic sample',
      recurring_topics: [
        { topic: 'Exams and results', video_count: 2, video_ids: ['lbd-v01', 'lbd-v06'] },
        { topic: 'Classroom characters', video_count: 2, video_ids: ['lbd-v02', 'lbd-v03'] },
        { topic: 'School memories', video_count: 2, video_ids: ['lbd-v04', 'lbd-v05'] },
        { topic: 'Group work and tuition', video_count: 2, video_ids: ['lbd-v07', 'lbd-v08'] },
      ],
      content_formats: { distribution: sortedCounts(OWN_VIDEOS.map((v) => v.format)), method: 'from titles' },
      content_series: [],
      content_language: NICHE.content_language,
      creator_style: NICHE.creator_style,
      target_audience_hypotheses: NICHE.target_audience_hypotheses,
      style_source: 'synthetic sample',
    },
    top_performing_videos: performance.filter((p) => p.performance === 'above_typical').sort((a, b) => b.views_vs_median - a.views_vs_median),
    limitations: ['Views and channel facts are fictional. In the full app they come from the YouTube Data API.'],
  }

  // Opportunities
  const opportunities = OPPORTUNITIES.map((opportunity) => {
    const theme = opportunity.theme_id ? themeById[opportunity.theme_id] : null
    let support = theme ? theme.supporting_comment_ids.map((id) => byId[id]) : []
    if (opportunity.source_video_id) {
      support = usable.filter((c) => c.video_id === opportunity.source_video_id && c.theme_id === 'T2')
    }
    const videoIds = [...new Set(support.map((c) => c.video_id))]
    const sourceVideo = opportunity.source_video_id ? OWN_VIDEOS.find((v) => v.video_id === opportunity.source_video_id) : null
    return {
      ...opportunity,
      generated_by: 'synthetic',
      evidence_basis_label: OPPORTUNITY_BASIS_LABELS[opportunity.evidence_basis],
      is_observed_demand: opportunity.evidence_basis === 'explicit_audience_demand',
      expressed_emotion: theme?.expressed_emotion || (sourceVideo ? 'relatability' : null),
      underlying_interest: theme?.underlying_interest || (sourceVideo ? 'More of a format that already works on this channel' : 'A fresh angle on the channel\'s niche'),
      supporting_comment_ids: support.map((c) => c.comment_id),
      supporting_comment_count: support.length,
      supporting_video_ids: videoIds,
      representative_comments: topQuotes(support),
      similar_existing_upload: sourceVideo ? sourceVideo.title : null,
      ranking_factors: {
        basis_priority: BASIS_PRIORITY[opportunity.evidence_basis],
        supporting_comment_count: support.length,
        distinct_source_videos: videoIds.length,
        niche_relevance: 'high',
        similarity_to_existing_upload: sourceVideo ? 'sequel' : 'low',
        duplicate_penalty: false,
      },
    }
  }).sort((a, b) => (
    b.ranking_factors.basis_priority - a.ranking_factors.basis_priority
    || b.supporting_comment_count - a.supporting_comment_count
    || b.ranking_factors.distinct_source_videos - a.ranking_factors.distinct_source_videos
  )).map((o, index) => ({ ...o, rank: index + 1 }))

  const opportunitiesBlock = {
    version: 1,
    opportunities,
    has_explicit_demand: opportunities.some((o) => o.is_observed_demand),
    ranking_method: 'Ordered by evidence type first (explicit demand, then inferred interest and preferences, then competitor and continuation ideas, then niche ideas), then by number of supporting comments and distinct videos. No views or virality are predicted.',
    basis_labels: OPPORTUNITY_BASIS_LABELS,
    limitations: [
      'Only explicit audience demand means viewers asked for the video. Every other basis is an interpretation.',
      'Synthetic sample: ideas and evidence illustrate the method and are not research about a real channel.',
    ],
  }

  // Content briefs
  const contentBriefs = Object.fromEntries(opportunities.map((o) => {
    const brief = {
      ...BRIEFS[o.opportunity_id],
      opening_hook: o.opening_hook,
      differentiation_angle: o.differentiation_angle,
      opportunity_id: o.opportunity_id,
      supporting_evidence: {
        evidence_basis: o.evidence_basis,
        supporting_comment_count: o.supporting_comment_count,
        supporting_comment_ids: o.supporting_comment_ids,
        theme_id: o.theme_id,
      },
      generated_by: 'prerecorded',
      revision_instruction: null,
      warnings: [],
      created_at: DATASET_INFO.analyzed_at,
      version: 1,
    }
    return [o.opportunity_id, { current: brief, versions: [brief] }]
  }))

  // Collection coverage and statistics
  const perVideoTarget = 8
  const countsByVideo = sortedCounts(comments.map((c) => c.video_id))
  const own = comments.filter((c) => c.source_type === 'own').length
  const noise = comments.filter((c) => c.is_noise).length
  const spam = comments.filter((c) => c.is_suspected_spam).length
  const collection = {
    videos_attempted: videos.size,
    requested_comments: videos.size * perVideoTarget,
    collected_comments: comments.length,
    unique_comments: comments.length,
    own_comments: own,
    competitor_comments: comments.length - own,
    eligible_comments: usable.length,
    skipped_comments: comments.length - usable.length,
    sampling_strategy: { comments_per_video: perVideoTarget },
    comments_by_strategy: { relevance: comments.length, time: 0 },
    skipped_breakdown: { suspected_spam: spam, noise, emoji_only_reactions: 0 },
    api_pages_from_cache: 0,
    api_pages_fetched: 0,
    reused_embeddings: 0,
    sample_note: 'Synthetic sample: these comments were written by hand, not collected from YouTube. Real analyses collect up to the configured limit per video.',
    videos_with_disabled_comments: [],
    videos_below_limit: [...videos.values()]
      .filter((v) => (countsByVideo[v.video_id] || 0) < perVideoTarget)
      .map((v) => ({ video_id: v.video_id, video_title: v.title, collected: countsByVideo[v.video_id] || 0 })),
    videos_failed: [],
    videos_unavailable: [],
  }
  const statistics = {
    total_collected_comments: comments.length,
    own_audience_comments: own,
    competitor_audience_comments: comments.length - own,
    competitor_count: COMPETITORS.length,
    videos_analyzed: videos.size,
    own_videos_analyzed: OWN_VIDEOS.length,
    eligible_comments: usable.length,
    noise_comments: noise,
    spam_comments: spam,
    language_distribution: sortedCounts(comments.map((c) => c.language)),
    collection,
  }

  const competitors = COMPETITORS.map((competitor, index) => ({
    ...competitor,
    rank: index + 1,
    channel_url: null,
    comments_collected: comments.filter((c) => c.channel_id === competitor.channel_id).length,
    recent_videos: competitor.videos.map((v) => ({ video_id: v.video_id, title: v.title, url: null })),
  }))

  return {
    analysis_id: 'demo-analysis',
    dataset_id: 'demo-dataset',
    status: 'completed',
    is_demo: true,
    dataset_info: DATASET_INFO,
    channel: { ...CHANNEL, channel_url: null, thumbnail: null },
    niche: NICHE,
    recent_videos: OWN_VIDEOS.map((v) => ({ ...v, url: null })),
    competitors,
    processed_comments: comments,
    statistics,
    collection,
    channel_dna: channelDna,
    audience_signals: audienceSignals,
    opportunities: opportunitiesBlock,
    content_briefs: contentBriefs,
  }
}

