// Vagtplan: vælg en vagttype som "pensel" og tryk på dagene. Hurtigt at taste en hel måned ind.
import { useState } from 'react'
import { Modal, Avatar } from './ui'
import { usePeopleMap, useSettings, useToday } from '../lib/hooks'
import { put, remove, useCollection } from '../lib/store'
import { addDays, cap, shortDate, WEEKDAYS_SHORT, weekNumber } from '../lib/dates'
import type { Shift } from '../lib/types'

export function ShiftPlanner({ start, onClose }: { start: string; onClose: () => void }) {
  const settings = useSettings()
  const people = usePeopleMap()
  const shifts = useCollection('shifts')
  const today = useToday()
  const [personId, setPersonId] = useState(settings.workPersonIds[0] ?? '')
  const [brush, setBrush] = useState<string>(settings.shiftPresets[0]?.id ?? '')
  const [from, setFrom] = useState(start)
  const weeks = 5
  const presets = settings.shiftPresets
  const byDate = Object.fromEntries(shifts.filter((s) => s.personId === personId).map((s) => [s.date, s]))

  const paint = (date: string) => {
    const id = `${personId}|${date}`
    const cur = byDate[date]
    if (brush === 'slet' || (cur && cur.presetId === brush)) { if (cur) remove('shifts', id); return }
    const p = presets.find((x) => x.id === brush)
    if (!p) return
    const s: Shift = { id, personId, date, presetId: p.id, start: p.start, end: p.end }
    put('shifts', s)
  }

  return (
    <Modal title="Vagtplan" onClose={onClose} wide>
      {settings.workPersonIds.length > 1 && (
        <div className="chip-row mb">
          {settings.workPersonIds.map((id) => people[id] && (
            <button key={id} className={`chip ${id === personId ? 'chip-on' : ''}`} onClick={() => setPersonId(id)}>
              {people[id].emoji} {people[id].name}
            </button>
          ))}
        </div>
      )}
      <p className="muted">Vælg en vagt og tryk på dagene for {people[personId]?.name ?? 'personen'}. Tryk igen for at fjerne.</p>
      <div className="chip-row mb">
        {presets.map((p) => (
          <button key={p.id} className={`chip brush ${brush === p.id ? 'chip-on' : ''}`}
            style={brush === p.id ? { background: p.color, borderColor: p.color, color: '#fff' } : { borderColor: p.color }}
            onClick={() => setBrush(p.id)}>
            {p.name}{p.start ? ` ${p.start}–${p.end}` : ''}
          </button>
        ))}
        <button className={`chip ${brush === 'slet' ? 'chip-on' : ''}`} onClick={() => setBrush('slet')}>🧽 Visk ud</button>
      </div>
      <div className="row gap-s mb">
        <button className="btn ghost" onClick={() => setFrom(addDays(from, -28))}>‹ Tidligere</button>
        <button className="btn ghost" onClick={() => setFrom(addDays(from, 28))}>Senere ›</button>
      </div>
      <div className="shift-grid">
        <div />
        {[1, 2, 3, 4, 5, 6, 0].map((d) => <div key={d} className="shift-dow">{cap(WEEKDAYS_SHORT[d])}</div>)}
        {Array.from({ length: weeks }, (_, w) => {
          const ws = addDays(from, w * 7)
          return (
            <div key={w} style={{ display: 'contents' }}>
              <div className="shift-week">Uge {weekNumber(ws)}</div>
              {Array.from({ length: 7 }, (_, i) => {
                const d = addDays(ws, i)
                const s = byDate[d]
                const p = s && presets.find((x) => x.id === s.presetId)
                return (
                  <button key={d} className={`shift-cell ${d === today ? 'today' : ''}`} onClick={() => paint(d)}
                    style={p ? { background: p.color, color: '#fff', borderColor: p.color } : undefined}>
                    <span className="shift-date">{shortDate(d)}</span>
                    <span className="shift-name">{p ? p.short : s ? s.title ?? 'Vagt' : ''}</span>
                  </button>
                )
              })}
            </div>
          )
        })}
      </div>
      <div className="row end mt"><span className="muted small">{people[personId] && <Avatar person={people[personId]} size={22} />} Vagttyper rettes under Indstillinger.</span></div>
    </Modal>
  )
}
