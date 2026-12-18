import { useEffect, useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { CalendarDays, LayoutList, Plus, Trash2 } from 'lucide-react'
import { useWorkspace } from '../context/WorkspaceContext.jsx'
import { EmptyState, SectionHeading } from '../components/ui.jsx'
import { isoDateFromToday, plannerItemFromOpportunity, readPlanner, writePlanner } from '../components/plannerStore.js'

const STATUSES = ['Idea', 'Scripting', 'Filming', 'Editing', 'Published']

export default function PlannerPage() {
  const { mode, currentAnalysis } = useWorkspace()
  const isDemo = mode === 'demo'
  const defaults = useMemo(() => (isDemo
    ? (currentAnalysis?.opportunities?.opportunities || []).slice(0, 3).map((o, i) => plannerItemFromOpportunity(o, 2 + i * 4))
    : []), [isDemo, currentAnalysis])
  const [view, setView] = useState('calendar')
  const [items, setItems] = useState(() => readPlanner(mode, defaults))

  useEffect(() => writePlanner(mode, items), [mode, items])

  const dates = useMemo(() => Array.from({ length: 14 }, (_, day) => isoDateFromToday(day)), [])
  const outside = items.filter((item) => !dates.includes(item.date))

  function addPlan() {
    setItems((value) => [{
      id: crypto.randomUUID(),
      title: 'New content idea',
      date: isoDateFromToday(3),
      format: 'Video',
      status: 'Idea',
      source: 'Added by hand',
      notes: 'Stored only in this browser.',
    }, ...value])
  }
  const update = (id, patch) => setItems((value) => value.map((item) => (item.id === id ? { ...item, ...patch } : item)))
  const remove = (id) => setItems((value) => value.filter((item) => item.id !== id))

  return (
    <div className="page-stack">
      <SectionHeading
        eyebrow="Saved in this browser only"
        title="Content Planner"
        description={isDemo ? 'Starts with the top sample ideas. Add more with "Add to planner" on any opportunity. Reset demo in Settings clears it.' : 'Planning data stays on this device and does not sync across devices.'}
        action={<button className="primary-button" type="button" onClick={addPlan}><Plus size={15} /> Add idea</button>}
      />
      <div className="planner-toolbar">
        <button type="button" className={view === 'calendar' ? 'active' : ''} onClick={() => setView('calendar')} aria-pressed={view === 'calendar'}><CalendarDays size={16} /> Next 14 days</button>
        <button type="button" className={view === 'list' ? 'active' : ''} onClick={() => setView('list')} aria-pressed={view === 'list'}><LayoutList size={16} /> List</button>
      </div>
      {view === 'calendar' ? (
        <article className="panel calendar-panel">
          <div className="calendar-grid">
            {dates.map((date) => (
              <div className="calendar-day" key={date}>
                <span>{new Date(`${date}T00:00:00`).toLocaleDateString(undefined, { weekday: 'short', day: 'numeric', month: 'short' })}</span>
                {items.filter((item) => item.date === date).map((item) => (
                  <button type="button" key={item.id} onClick={() => setView('list')} title="Open in list view"><b>{item.title}</b><small>{item.status}</small></button>
                ))}
              </div>
            ))}
          </div>
          {outside.length > 0 && <p className="muted-note">{outside.length} planned item{outside.length === 1 ? '' : 's'} outside these two weeks. See the list view.</p>}
        </article>
      ) : (
        <div className="plan-list">
          {items.length ? items.map((item) => (
            <article className="plan-card" key={item.id}>
              <div>
                <span>{item.source}</span>
                <input className="plan-title-input" value={item.title} onChange={(e) => update(item.id, { title: e.target.value })} aria-label="Title" />
                {item.notes && <p>{item.notes}</p>}
                {item.opportunityId && <Link className="link-button" to={`/app/opportunities?focus=${item.opportunityId}`}>View opportunity {item.opportunityId}</Link>}
              </div>
              <dl>
                <div><dt>Status</dt><dd><select value={item.status} onChange={(e) => update(item.id, { status: e.target.value })} aria-label="Status">{STATUSES.map((s) => <option key={s}>{s}</option>)}</select></dd></div>
                <div><dt>Date</dt><dd><input type="date" value={item.date} onChange={(e) => update(item.id, { date: e.target.value })} aria-label="Date" /></dd></div>
                <div><dt>Remove</dt><dd><button type="button" className="icon-button" onClick={() => remove(item.id)} aria-label={`Remove ${item.title}`}><Trash2 size={15} /></button></dd></div>
              </dl>
            </article>
          )) : <EmptyState title="No planned content" description="Add an idea, or use Add to planner on a content opportunity." />}
        </div>
      )}
    </div>
  )
}
