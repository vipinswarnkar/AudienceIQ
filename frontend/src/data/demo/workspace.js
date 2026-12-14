export const demoChannel = {
  channel_id: 'UC-SYNTH-EXAMPLE',
  channel_name: 'The Build Journal',
  description: 'Synthetic workspace: practical software engineering, AI projects and builder workflows.',
  thumbnail: null,
  subscriber_count: 128400,
  view_count: 8420000,
  video_count: 86,
}

export const demoNiche = {
  primary_niche: 'Generative AI education',
  sub_niches: ['Large language models', 'RAG projects', 'Python development'],
  target_audience: 'Intermediate developers building practical AI applications',
  content_style: 'Project-based tutorials',
  language: 'English and Hinglish',
  search_keywords: ['RAG tutorial', 'Python AI project', 'LLM application'],
}

export const demoCompetitors = [
  {
    channel_id: 'UC-SYNTH-C1',
    channel_name: 'Applied AI Notes',
    description: 'Synthetic competitor focused on production AI systems.',
    subscriber_count: 94000,
    view_count: 5100000,
    video_count: 64,
    similarity_score: 0.78,
    rank: 1,
    matched_keywords: ['RAG tutorial', 'LLM application'],
    comments_collected: 146,
    recent_videos: [
      { video_id: 'demo-v1', title: 'Building a production RAG system', url: null },
      { video_id: 'demo-v2', title: 'Choosing a vector database', url: null },
    ],
  },
  {
    channel_id: 'UC-SYNTH-C2',
    channel_name: 'Code With Context',
    description: 'Synthetic competitor creating Python and AI tutorials.',
    subscriber_count: 152000,
    view_count: 11200000,
    video_count: 112,
    similarity_score: 0.71,
    rank: 2,
    matched_keywords: ['Python AI project', 'RAG tutorial'],
    comments_collected: 118,
    recent_videos: [{ video_id: 'demo-v3', title: 'LangChain from first principles', url: null }],
  },
]

export const demoComments = [
  {
    comment_id: 'SYNTH-C1', video_id: 'demo-v1', channel_id: 'UC-SYNTH-C1', channel_name: 'Applied AI Notes',
    video_title: 'Building a production RAG system', video_url: null, comment_url: null, source_type: 'competitor',
    original_text: 'Bhai RAG ka complete end-to-end project banao', cleaned_text: 'Bhai RAG ka complete end-to-end project banao',
    embedding_text: 'Bhai RAG ka complete end-to-end project banao', language: 'hinglish', script: 'latin',
    like_count: 84, reply_count: 12, published_at: '2026-11-18T10:30:00Z', quality_flags: [],
    is_noise: false, is_suspected_spam: false, embedding_eligible: true, duplicate_text_count: 3,
  },
  {
    comment_id: 'SYNTH-C2', video_id: 'demo-v1', channel_id: 'UC-SYNTH-C1', channel_name: 'Applied AI Notes',
    video_title: 'Building a production RAG system', video_url: null, comment_url: null, source_type: 'competitor',
    original_text: 'Please explain how to evaluate RAG responses', cleaned_text: 'Please explain how to evaluate RAG responses',
    embedding_text: 'Please explain how to evaluate RAG responses', language: 'english', script: 'latin',
    like_count: 61, reply_count: 7, published_at: '2026-11-21T08:15:00Z', quality_flags: [],
    is_noise: false, is_suspected_spam: false, embedding_eligible: true, duplicate_text_count: 2,
  },
  {
    comment_id: 'SYNTH-C3', video_id: 'demo-v2', channel_id: 'UC-SYNTH-C1', channel_name: 'Applied AI Notes',
    video_title: 'Choosing a vector database', video_url: null, comment_url: null, source_type: 'competitor',
    original_text: 'Hindi mein next vector database comparison chahiye', cleaned_text: 'Hindi mein next vector database comparison chahiye',
    embedding_text: 'Hindi mein next vector database comparison chahiye', language: 'hinglish', script: 'latin',
    like_count: 45, reply_count: 3, published_at: '2026-11-25T14:20:00Z', quality_flags: [],
    is_noise: false, is_suspected_spam: false, embedding_eligible: true, duplicate_text_count: 1,
  },
  {
    comment_id: 'SYNTH-O1', video_id: 'demo-own-1', channel_id: 'UC-SYNTH-EXAMPLE', channel_name: 'The Build Journal',
    video_title: 'How I built an AI assistant', video_url: null, comment_url: null, source_type: 'own',
    original_text: 'Please make a part 2 on deployment', cleaned_text: 'Please make a part 2 on deployment',
    embedding_text: 'Please make a part 2 on deployment', language: 'english', script: 'latin',
    like_count: 39, reply_count: 5, published_at: '2026-11-28T09:45:00Z', quality_flags: [],
    is_noise: false, is_suspected_spam: false, embedding_eligible: true, duplicate_text_count: 4,
  },
  {
    comment_id: 'SYNTH-O2', video_id: 'demo-own-2', channel_id: 'UC-SYNTH-EXAMPLE', channel_name: 'The Build Journal',
    video_title: 'RAG basics', video_url: null, comment_url: null, source_type: 'own',
    original_text: 'Not working with the latest Python package', cleaned_text: 'Not working with the latest Python package',
    embedding_text: 'Not working with the latest Python package', language: 'english', script: 'latin',
    like_count: 22, reply_count: 8, published_at: '2026-12-01T17:10:00Z', quality_flags: [],
    is_noise: false, is_suspected_spam: false, embedding_eligible: true, duplicate_text_count: 2,
  },
]

export const demoStatistics = {
  comments_collected: 264,
  competitors_analyzed: 2,
  videos_analyzed: 11,
  embedding_eligible_comments: 238,
  own_comments: 118,
  competitor_comments: 146,
  language_distribution: { english: 112, hinglish: 84, hindi: 38, unknown: 30 },
  quality_distribution: { eligible: 238, noise: 16, suspected_spam: 10 },
}

export const demoOpportunities = [
  { id: 'opp-1', title: 'End-to-end RAG project deployment', ownDemand: 42, competitorDemand: 68,
    gap: 'Own channel has an overview but no complete deployment series.', evidence: ['SYNTH-C1', 'SYNTH-O1'] },
  { id: 'opp-2', title: 'Evaluating RAG answers with practical metrics', ownDemand: 31, competitorDemand: 54,
    gap: 'Evaluation appears requested more often than it is explained.', evidence: ['SYNTH-C2'] },
]

export const demoWorkspace = {
  channel: demoChannel,
  niche: demoNiche,
  competitors: demoCompetitors,
  comments: demoComments,
  statistics: demoStatistics,
  opportunities: demoOpportunities,
  lastAnalysis: '2026-12-12T18:30:00Z',
}
