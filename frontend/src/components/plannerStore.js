import { DEMO_STORAGE_PREFIX } from '../config/appMode.js'

export function plannerKey(mode) {
  return mode === 'demo' ? `${DEMO_STORAGE_PREFIX}planner` : 'audienceiq-planner'
}

export function readPlanner(mode, fallback = []) {
  try {
    return JSON.parse(localStorage.getItem(plannerKey(mode)) || 'null') || fallback
  } catch {
    return fallback
  }
}

export function writePlanner(mode, items) {
  localStorage.setItem(plannerKey(mode), JSON.stringify(items))
}

export function isoDateFromToday(days) {
  const date = new Date()
  date.setDate(date.getDate() + days)
  return date.toISOString().slice(0, 10)
}

export function plannerItemFromOpportunity(opportunity, days = 7) {
  return {
    id: `plan-${opportunity.opportunity_id}`,
    opportunityId: opportunity.opportunity_id,
    title: opportunity.suggested_title,
    date: isoDateFromToday(days),
    format: opportunity.content_format || 'Video',
    status: 'Idea',
    source: `${opportunity.opportunity_id} · ${opportunity.evidence_basis_label || opportunity.evidence_basis}`,
    notes: opportunity.opening_hook || '',
  }
}

/** Adds an opportunity once. Returns false when it was already planned. */
export function addOpportunityToPlanner(mode, opportunity, defaults = []) {
  const items = readPlanner(mode, defaults)
  if (items.some((item) => item.opportunityId === opportunity.opportunity_id)) return false
  writePlanner(mode, [plannerItemFromOpportunity(opportunity, 7 + items.length * 3), ...items])
  return true
}
