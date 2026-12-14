import { useEffect, useMemo, useState } from 'react'
import { CalendarDays, LayoutList, Plus } from 'lucide-react'
import { SectionHeading, EmptyState } from '../components/ui.jsx'

const defaultItems = [
  { id: 'p1', title: 'End-to-end RAG deployment', date: '2026-12-20', format: 'Tutorial', status: 'Planned', source: 'Synthetic opportunity opp-1', notes: 'Demo item stored in this browser only.' },
  { id: 'p2', title: 'RAG evaluation metrics', date: '2027-01-08', format: 'Explainer', status: 'Idea', source: 'Synthetic opportunity opp-2', notes: 'Local demo plan.' },
]

export default function PlannerPage() {
  const [view, setView] = useState('calendar')
  const [items, setItems] = useState(() => {
    try { return JSON.parse(localStorage.getItem('audienceiq-planner') || 'null') || defaultItems } catch { return defaultItems }
  })

  useEffect(() => localStorage.setItem('audienceiq-planner', JSON.stringify(items)), [items])

  const dates = useMemo(() => {
    const result = []
    for (let day = 14; day <= 21; day++) result.push(`2026-12-${day}`)
    return result
  }, [])

  function addPlan() {
    const next = {
      id: crypto.randomUUID(),
      title: 'New local content idea',
      date: '2026-12-22',
      format: 'Video',
      status: 'Idea',
      source: 'Local browser entry',
      notes: 'Stored only in localStorage.',
    }
    setItems((value) => [next, ...value])
  }

  return (
    <div className="page-stack">
      <SectionHeading eyebrow="Local browser storage" title="Content Planner" description="Planning data stays on this device and does not synchronize across accounts or devices." action={<button className="primary-button" type="button" onClick={addPlan}><Plus size={15} /> Add idea</button>} />
      <div className="planner-toolbar">
        <button type="button" className={view === 'calendar' ? 'active' : ''} onClick={() => setView('calendar')}><CalendarDays size={16} /> Calendar</button>
        <button type="button" className={view === 'list' ? 'active' : ''} onClick={() => setView('list')}><LayoutList size={16} /> List</button>
      </div>
      {view === 'calendar' ? (
        <article className="panel calendar-panel">
          <div className="calendar-header"><span>December 2026</span></div>
          <div className="calendar-grid">
            {dates.map((date) => (
              <div className="calendar-day" key={date}>
                <span>{date.slice(-2)}</span>
                {items.filter((item) => item.date === date).map((item) => <button type="button" key={item.id}><b>{item.title}</b><small>{item.status}</small></button>)}
              </div>
            ))}
          </div>
        </article>
      ) : (
        <div className="plan-list">
          {items.length ? items.map((item) => (
            <article className="plan-card" key={item.id}>
              <div><span>{item.status}</span><h3>{item.title}</h3><p>{item.source}</p></div>
              <dl><div><dt>Format</dt><dd>{item.format}</dd></div><div><dt>Date</dt><dd>{item.date}</dd></div></dl>
            </article>
          )) : <EmptyState title="No planned content" description="Add an idea to begin." />}
        </div>
      )}
    </div>
  )
}
