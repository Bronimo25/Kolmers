import { useState } from 'react'
import { useToday } from '../lib/hooks'
import { put, remove, useCollection } from '../lib/store'
import { cap, MONTHS, MONTHS_SHORT, parseIso } from '../lib/dates'
import { EmojiPicker, Empty, Field, Modal } from '../components/ui'
import { uid } from '../lib/id'
import type { YearItem } from '../lib/types'

const SEASON_COLORS = ['#9fc3e6', '#9fc3e6', '#a9d68f', '#a9d68f', '#a9d68f', '#f2cf6b', '#f2cf6b', '#f2cf6b', '#e6a26a', '#e6a26a', '#e6a26a', '#9fc3e6']

export function YearWheel() {
  const today = useToday()
  const now = parseIso(today)
  const curMonth = now.getMonth() + 1
  const year = now.getFullYear()
  const items = useCollection('yearwheel')
  const [month, setMonth] = useState(curMonth)
  const [editing, setEditing] = useState<YearItem | null>(null)
  const list = items.filter((i) => i.month === month).sort((a, b) => a.title.localeCompare(b.title))
  const next = items.filter((i) => i.month === (curMonth % 12) + 1)

  const R = 170, r = 78, C = 200
  const arc = (m: number) => {
    const a0 = ((m - 1) / 12) * Math.PI * 2 - Math.PI / 2
    const a1 = (m / 12) * Math.PI * 2 - Math.PI / 2
    const p = (rad: number, a: number) => `${C + rad * Math.cos(a)} ${C + rad * Math.sin(a)}`
    return `M ${p(r, a0)} L ${p(R, a0)} A ${R} ${R} 0 0 1 ${p(R, a1)} L ${p(r, a1)} A ${r} ${r} 0 0 0 ${p(r, a0)} Z`
  }
  const label = (m: number, rad: number) => {
    const a = ((m - 0.5) / 12) * Math.PI * 2 - Math.PI / 2
    return { x: C + rad * Math.cos(a), y: C + rad * Math.sin(a) }
  }
  const dayAngle = ((now.getMonth() + (now.getDate() - 1) / 31) / 12) * Math.PI * 2 - Math.PI / 2

  return (
    <div className="view yearwheel-view">
      <div className="wheel-wrap card">
        <svg viewBox="-10 -10 420 420" className="wheel" role="img" aria-label="Årshjul">
          {Array.from({ length: 12 }, (_, i) => i + 1).map((m) => {
            const l = label(m, (R + r) / 2 + 22)
            const d = label(m, (R + r) / 2 - 20)
            const count = items.filter((x) => x.month === m).length
            const doneAll = count > 0 && items.filter((x) => x.month === m).every((x) => x.doneYears.includes(year))
            return (
              <g key={m} onClick={() => setMonth(m)} className="wheel-seg">
                <path d={arc(m)} fill={SEASON_COLORS[m - 1]} opacity={m === month ? 1 : 0.55} stroke="#fffaf2" strokeWidth={3} />
                <text x={l.x} y={l.y} textAnchor="middle" dominantBaseline="middle" className={`wheel-label ${m === curMonth ? 'cur' : ''}`}>{cap(MONTHS_SHORT[m - 1])}</text>
                {count > 0 && (
                  <g>
                    <circle cx={d.x} cy={d.y} r={11} fill={doneAll ? '#3d8a7a' : '#fffaf2'} />
                    <text x={d.x} y={d.y + 1} textAnchor="middle" dominantBaseline="middle" className={`wheel-count ${doneAll ? 'done' : ''}`}>{doneAll ? '✓' : count}</text>
                  </g>
                )}
              </g>
            )
          })}
          <path d={`M ${C + (R + 4) * Math.cos(dayAngle)} ${C + (R + 4) * Math.sin(dayAngle)} L ${C + (R + 20) * Math.cos(dayAngle - 0.06)} ${C + (R + 20) * Math.sin(dayAngle - 0.06)} L ${C + (R + 20) * Math.cos(dayAngle + 0.06)} ${C + (R + 20) * Math.sin(dayAngle + 0.06)} Z`} fill="#c8553d" />
          <line x1={C + (r - 4) * Math.cos(dayAngle)} y1={C + (r - 4) * Math.sin(dayAngle)} x2={C + (r + 6) * Math.cos(dayAngle)} y2={C + (r + 6) * Math.sin(dayAngle)} stroke="#c8553d" strokeWidth={4} strokeLinecap="round" />
          <circle cx={C} cy={C} r={r - 10} fill="#fffaf2" />
          <text x={C} y={C - 10} textAnchor="middle" className="wheel-center-year">{year}</text>
          <text x={C} y={C + 18} textAnchor="middle" className="wheel-center-sub">{cap(MONTHS[curMonth - 1])}</text>
        </svg>
        <p className="muted small center">Den røde pil viser, hvor vi er i året. Tryk på en måned.</p>
      </div>
      <div className="wheel-side">
        <div className="card">
          <div className="row between">
            <h2>{cap(MONTHS[month - 1])}{month === curMonth ? ' · nu' : ''}</h2>
            <button className="btn primary" onClick={() => setEditing({ id: uid('y'), month, title: '', emoji: '📌', note: '', doneYears: [] })}>+ Husk</button>
          </div>
          {list.length === 0 && <Empty emoji="🗓️">Intet at huske i {MONTHS[month - 1]} endnu.</Empty>}
          <ul className="year-list">
            {list.map((i) => {
              const done = i.doneYears.includes(year)
              return (
                <li key={i.id} className={done ? 'done' : ''}>
                  <button className="todo-check" onClick={() => put('yearwheel', { ...i, doneYears: done ? i.doneYears.filter((y) => y !== year) : [...i.doneYears, year] })}>{done ? '✓' : ''}</button>
                  <div className="grow" onClick={() => setEditing(i)}>
                    <div className="todo-title">{i.emoji} {i.title}</div>
                    {i.note && <div className="todo-meta">{i.note}</div>}
                  </div>
                </li>
              )
            })}
          </ul>
          <p className="muted small">Fluebenet gælder for {year} og er væk igen næste år.</p>
        </div>
        {month === curMonth && next.length > 0 && (
          <div className="card soft">
            <h3>Snart: {MONTHS[curMonth % 12]}</h3>
            <ul className="plain">{next.map((i) => <li key={i.id}>{i.emoji} {i.title}</li>)}</ul>
          </div>
        )}
      </div>
      {editing && <YearEditor item={editing} onClose={() => setEditing(null)} />}
    </div>
  )
}

function YearEditor({ item, onClose }: { item: YearItem; onClose: () => void }) {
  const [i, setI] = useState(item)
  const items = useCollection('yearwheel')
  const exists = items.some((x) => x.id === item.id)
  return (
    <Modal title={exists ? 'Ret punkt' : 'Nyt punkt i årshjulet'} onClose={onClose}>
      <div className="form">
        <div className="row gap">
          <EmojiPicker value={i.emoji} onChange={(v) => setI({ ...i, emoji: v })} />
          <input className="grow big-input" autoFocus placeholder="Fx Skift til vinterdæk" value={i.title} onChange={(e) => setI({ ...i, title: e.target.value })} />
        </div>
        <Field label="Måned">
          <select value={i.month} onChange={(e) => setI({ ...i, month: +e.target.value })}>
            {MONTHS.map((m, k) => <option key={k} value={k + 1}>{cap(m)}</option>)}
          </select>
        </Field>
        <Field label="Note"><input value={i.note ?? ''} onChange={(e) => setI({ ...i, note: e.target.value })} /></Field>
        <div className="row gap end">
          {exists && <button className="btn danger" onClick={() => { remove('yearwheel', i.id); onClose() }}>Slet</button>}
          <button className="btn primary" disabled={!i.title.trim()} onClick={() => { put('yearwheel', i); onClose() }}>Gem</button>
        </div>
      </div>
    </Modal>
  )
}
