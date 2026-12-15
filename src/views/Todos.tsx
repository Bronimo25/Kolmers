import { useMemo, useState } from 'react'
import { usePeople, usePeopleMap, useToday } from '../lib/hooks'
import { put, remove, useCollection } from '../lib/store'
import { addDays, daysBetween, relativeDay } from '../lib/dates'
import { completeTodo, REPEAT_LABEL, undoTodo } from '../lib/todos'
import { Avatar, Empty, EmojiPicker, Field, Modal, PersonPicker } from '../components/ui'
import { uid } from '../lib/id'
import type { RepeatEvery, Todo } from '../lib/types'

export function Todos() {
  const today = useToday()
  const people = usePeople()
  const todos = useCollection('todos')
  const [filter, setFilter] = useState<string[]>([])
  const [editing, setEditing] = useState<Todo | null>(null)
  const [text, setText] = useState('')
  const [emoji, setEmoji] = useState('')
  const [who, setWho] = useState<string[]>([])
  const [when, setWhen] = useState<'none' | 'today' | 'tomorrow' | 'week'>('none')

  const visible = todos.filter((t) => !filter.length || (t.personId ? filter.includes(t.personId) : filter.includes('__faelles')))

  const groups = useMemo(() => {
    const g: { key: string; title: string; items: Todo[] }[] = [
      { key: 'late', title: 'Overskredet', items: [] },
      { key: 'today', title: 'I dag', items: [] },
      { key: 'tomorrow', title: 'I morgen', items: [] },
      { key: 'week', title: 'De næste dage', items: [] },
      { key: 'later', title: 'Senere', items: [] },
      { key: 'nodate', title: 'Når der er tid', items: [] },
    ]
    for (const t of visible) {
      if (t.done) continue
      if (!t.due) g[5].items.push(t)
      else {
        const d = daysBetween(today, t.due)
        g[d < 0 ? 0 : d === 0 ? 1 : d === 1 ? 2 : d < 7 ? 3 : 4].items.push(t)
      }
    }
    g.forEach((x) => x.items.sort((a, b) => (a.due ?? '').localeCompare(b.due ?? '') || a.title.localeCompare(b.title)))
    return g.filter((x) => x.items.length)
  }, [visible, today])

  const done = visible.filter((t) => t.done).sort((a, b) => (b.doneAt ?? '').localeCompare(a.doneAt ?? ''))

  const add = () => {
    if (!text.trim()) return
    const due = when === 'today' ? today : when === 'tomorrow' ? addDays(today, 1) : when === 'week' ? addDays(today, 6) : null
    put('todos', { id: uid('t'), title: text.trim(), emoji, personId: who[0] ?? null, due, repeat: 'none', done: false, createdAt: today })
    setText('')
    setEmoji('')
  }

  return (
    <div className="view">
      <div className="todo-add card">
        <EmojiPicker value={emoji} onChange={setEmoji} />
        <input className="grow big-input" placeholder="Husk at…  (fx Køb gave til mormor)" value={text} onChange={(e) => setText(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && add()} />
        <div className="seg small">
          {([['none', 'Ingen dato'], ['today', 'I dag'], ['tomorrow', 'I morgen'], ['week', 'Denne uge']] as const).map(([k, l]) => (
            <button key={k} className={when === k ? 'on' : ''} onClick={() => setWhen(k)}>{l}</button>
          ))}
        </div>
        <button className="btn primary" onClick={add} disabled={!text.trim()}>Tilføj</button>
        <div className="todo-add-who"><PersonPicker people={people} value={who} onChange={setWho} allowNone noneLabel="Alle" /></div>
      </div>
      <div className="chip-row filter-row">
        <span className="muted small">Vis:</span>
        <button className={`chip ${filter.length === 0 ? 'chip-on' : ''}`} onClick={() => setFilter([])}>Alle</button>
        {people.map((p) => (
          <button key={p.id} className={`chip ${filter.includes(p.id) ? 'chip-on' : ''}`} onClick={() => setFilter(filter.includes(p.id) ? filter.filter((x) => x !== p.id) : [...filter, p.id])}>
            {p.emoji} {p.name}
          </button>
        ))}
      </div>
      {groups.length === 0 && <Empty emoji="🎉">Ingen opgaver lige nu. Godt gået!</Empty>}
      <div className="todo-groups">
        {groups.map((g) => (
          <section key={g.key} className={`todo-group g-${g.key}`}>
            <h3>{g.title}</h3>
            {g.items.map((t) => <TodoRow key={t.id} todo={t} onEdit={() => setEditing(t)} />)}
          </section>
        ))}
        {done.length > 0 && (
          <section className="todo-group g-done">
            <h3>Klaret <button className="link-btn" onClick={() => done.forEach((t) => remove('todos', t.id))}>Ryd</button></h3>
            {done.slice(0, 15).map((t) => <TodoRow key={t.id} todo={t} onEdit={() => setEditing(t)} />)}
          </section>
        )}
      </div>
      {editing && <TodoEditor todo={editing} onClose={() => setEditing(null)} />}
    </div>
  )
}

export function TodoRow({ todo, onEdit, compact }: { todo: Todo; onEdit?: () => void; compact?: boolean }) {
  const people = usePeopleMap()
  const today = useToday()
  const p = todo.personId ? people[todo.personId] : undefined
  const late = todo.due && !todo.done && todo.due < today
  return (
    <div className={`todo-row ${todo.done ? 'done' : ''} ${compact ? 'compact' : ''}`}>
      <button className="todo-check" onClick={() => (todo.done ? undoTodo(todo) : completeTodo(todo))} aria-label={todo.done ? 'Fortryd' : 'Klaret'}>
        {todo.done ? '✓' : ''}
      </button>
      <div className="grow todo-main" onClick={onEdit}>
        <div className="todo-title">{todo.emoji ? `${todo.emoji} ` : ''}{todo.title}</div>
        {!compact && (
          <div className="todo-meta">
            {todo.due && <span className={late ? 'late' : ''}>{relativeDay(todo.due, today)}</span>}
            {todo.repeat !== 'none' && <span>🔁 {REPEAT_LABEL[todo.repeat].toLowerCase()}</span>}
          </div>
        )}
      </div>
      {p ? <Avatar person={p} size={compact ? 26 : 32} /> : null}
    </div>
  )
}

function TodoEditor({ todo, onClose }: { todo: Todo; onClose: () => void }) {
  const people = usePeople()
  const [t, setT] = useState(todo)
  const set = (patch: Partial<Todo>) => setT({ ...t, ...patch })
  return (
    <Modal title="Ret opgave" onClose={onClose}>
      <div className="form">
        <div className="row gap">
          <EmojiPicker value={t.emoji ?? ''} onChange={(v) => set({ emoji: v })} />
          <input className="grow big-input" value={t.title} onChange={(e) => set({ title: e.target.value })} />
        </div>
        <Field label="Hvem"><PersonPicker people={people} value={t.personId ? [t.personId] : []} onChange={(v) => set({ personId: v[0] ?? null })} allowNone noneLabel="Alle" /></Field>
        <div className="row gap wrap">
          <Field label="Dato"><input type="date" value={t.due ?? ''} onChange={(e) => set({ due: e.target.value || null })} /></Field>
          <Field label="Gentag">
            <select value={t.repeat} onChange={(e) => set({ repeat: e.target.value as RepeatEvery, due: t.due ?? (e.target.value !== 'none' ? todo.createdAt : null) })}>
              {Object.entries(REPEAT_LABEL).map(([k, l]) => <option key={k} value={k}>{l}</option>)}
            </select>
          </Field>
        </div>
        <div className="row gap end">
          <button className="btn danger" onClick={() => { remove('todos', t.id); onClose() }}>Slet</button>
          <button className="btn primary" onClick={() => { put('todos', t); onClose() }} disabled={!t.title.trim()}>Gem</button>
        </div>
      </div>
    </Modal>
  )
}
