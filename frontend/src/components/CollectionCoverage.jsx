import { useState } from 'react'

function Stat({ label, value, detail }) {
  return (
    <div className="coverage-stat">
      <span>{label}</span>
      <b>{(value ?? 0).toLocaleString()}</b>
      {detail && <small>{detail}</small>}
    </div>
  )
}

function VideoList({ title, videos }) {
  if (!videos?.length) return null
  return (
    <div className="coverage-videos">
      <h4>{title} ({videos.length})</h4>
      <ul>
        {videos.map((video) => (
          <li key={`${video.video_id}-${title}`}>
            {video.video_title || video.video_id}
            {video.collected !== undefined && ` · ${video.collected} collected`}
            {video.reason && ` · ${video.reason.replaceAll('_', ' ')}`}
          </li>
        ))}
      </ul>
    </div>
  )
}

export default function CollectionCoverage({ collection }) {
  const [showVideos, setShowVideos] = useState(false)
  if (!collection || !collection.videos_attempted) return null
  const strategy = collection.comments_by_strategy || {}
  return (
    <article className="panel collection-coverage">
      <h3>Collection coverage</h3>
      <div className="coverage-grid">
        <Stat label="Requested" value={collection.requested_comments} detail={`${collection.sampling_strategy?.comments_per_video ?? '?'} per video × ${collection.videos_attempted} videos`} />
        <Stat label="Collected" value={collection.collected_comments} detail={`${strategy.relevance ?? 0} relevance · ${strategy.time ?? 0} recent`} />
        <Stat label="Unique" value={collection.unique_comments} detail={`${collection.own_comments ?? 0} own · ${collection.competitor_comments ?? 0} competitor`} />
        <Stat label="Eligible for analysis" value={collection.eligible_comments} detail={`${collection.skipped_comments ?? 0} skipped`} />
      </div>
      {collection.skipped_breakdown && (
        <p className="coverage-note">
          Skipped: {collection.skipped_breakdown.suspected_spam ?? 0} suspected spam, {collection.skipped_breakdown.noise ?? 0} noise,
          {' '}{collection.skipped_breakdown.emoji_only_reactions ?? 0} emoji-only reactions (kept as reactions, not embedded).
          {collection.api_pages_from_cache > 0 && ` ${collection.api_pages_from_cache} of ${collection.api_pages_fetched} API pages came from cache.`}
          {collection.reused_embeddings > 0 && ` ${collection.reused_embeddings} embeddings were reused from earlier analyses.`}
        </p>
      )}
      <p className="coverage-note">{collection.sample_note}</p>
      {(collection.videos_with_disabled_comments?.length > 0 || collection.videos_below_limit?.length > 0 || collection.videos_failed?.length > 0) && (
        <>
          <button className="secondary-button" type="button" onClick={() => setShowVideos((value) => !value)}>
            {showVideos ? 'Hide' : 'Show'} videos with fewer comments
          </button>
          {showVideos && (
            <div className="coverage-video-grid">
              <VideoList title="Comments disabled" videos={collection.videos_with_disabled_comments} />
              <VideoList title="Unavailable or failed" videos={[...(collection.videos_unavailable || []), ...(collection.videos_failed || [])]} />
              <VideoList title="Fewer comments than requested" videos={collection.videos_below_limit} />
            </div>
          )}
        </>
      )}
    </article>
  )
}
