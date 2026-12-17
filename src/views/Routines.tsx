import { useMemo, useState } from 'react'
import { usePeople, useSettings, useToday } from '../lib/hooks'
import { put, remove, useCollection, getOne } from '../lib/store'
import { activeOn, currentSlot, SLOTS } from '../lib/routines'
import { RoutineCard } from '../components/RoutineCard'
import { ScoreStrip } from '../components/Rewards'
import { stepStars } from '../lib/rewards'
import { Empty, EmojiPicker, Field, Modal, PersonPicker } from '../components/ui'
import { withAdult } from '../lib/lock'
import { uid } from '../lib/id'
import { cap, WEEKDAYS_SHORT } from '../lib/dates'
import type { Routine, RoutineSlot } from '../lib/types'

export function Routines() {
  const today = useToday()
  const people = usePeople()
  const routines = useCollection('routines')
  const [slot, setSlot] = useState<RoutineSlot>(currentSlot())
  const [editing, setEditing] = useState<Routine | null>(null)
  const kids = people.filter((p) => p.role === 'child')
  const owners = people.filter((p) => p.role === 'child' || routines.some((r) => r.personId === p.id))

  const bySlot = useMemo(() => routines.filter((r) => r.slot === slot).sort((a, b) => a.order - b.order), [routines, slot])

  const create = (personId?: string) => withAdult(() => setEditing({
    id: uid('r'), personId: personId ?? kids[0]?.id ?? people[0]?.id ?? '', slot, title: SLOTS.find((s) => s.id === slot)!.label,
    steps: [], days: slot === 'evening' ? [0, 1, 2, 3, 4, 5, 6] : [1, 2, 3, 4, 5], order: routines.length,
  }))

  return (
    <div className="view">
      <div className="toolbar">
        <div className="seg big">
          {SLOTS.map((s) => (
            <button key={s.id} className={slot === s.id ? 'on' : ''} onClick={() => setSlot(s.id)}>{s.emoji} {s.label}</button>
          ))}
        </div>
        <button className="btn primary push-right" onClick={() => create()}>+ Ny rutine</button>
      </div>
      <ScoreStrip />
      {owners.length === 0 && <Empty emoji="🧒">Tilføj børnene under Indstillinger.</Empty>}
      <div className="routine-columns">
        {owners.map((p) => {
          const mine = bySlot.filter((r) => r.personId === p.id)
          return (
            <div key={p.id} className="routine-col">
              {mine.map((r) => (
                <div key={r.id} className={activeOn(r, today) ? '' : 'inactive-today'}>
                  {!activeOn(r, today) && <div className="muted small center">Ikke i dag ({r.days.map((d) => WEEKDAYS_SHORT[d]).join(', ')})</div>}
                  <RoutineCard routine={r} person={p} date={today} onEdit={() => withAdult(() => setEditing(r))} />
                </div>
              ))}
              {mine.length === 0 && (
                <button className="add-tile" onClick={() => create(p.id)}>+ {SLOTS.find((s) => s.id === slot)!.label}-rutine til {p.name}</button>
              )}
            </div>
          )
        })}
      </div>
      <p className="hint">💡 Korte lister virker bedst: 3–6 punkter pr. rutine. Afkrydsningerne nulstilles hver nat.</p>
      {editing && <RoutineEditor routine={editing} onClose={() => setEditing(null)} />}
    </div>
  )
}

function RoutineEditor({ routine, onClose }: { routine: Routine; onClose: () => void }) {
  const people = usePeople()
  const starsOn = useSettings().rewards.mode === 'stars'
  const [r, setR] = useState<Routine>(routine)
  const [newText, setNewText] = useState('')
  const [newEmoji, setNewEmoji] = useState('⭐')
  const exists = !!getOne('routines', routine.id)
  const set = (patch: Partial<Routine>) => setR({ ...r, ...patch })
  const addStep = () => {
    if (!newText.trim()) return
    set({ steps: [...r.steps, { id: uid('s'), text: newText.trim(), emoji: newEmoji }] })
    setNewText('')
    setNewEmoji('⭐')
  }
  const move = (i: number, d: number) => {
    const steps = [...r.steps]
    const [x] = steps.splice(i, 1)
    steps.splice(Math.max(0, Math.min(steps.length, i + d)), 0, x)
    set({ steps })
  }
  return (
    <Modal title={exists ? 'Ret rutine' : 'Ny rutine'} onClose={onClose}>
      <div className="form">
        <Field label="Navn"><input value={r.title} onChange={(e) => set({ title: e.target.value })} /></Field>
        <Field label="Hvis rutine"><PersonPicker people={people} value={[r.personId]} onChange={(v) => v[0] && set({ personId: v[0] })} /></Field>
        <Field label="Tidspunkt">
          <div className="chip-row">
            {SLOTS.map((s) => <button type="button" key={s.id} className={`chip ${r.slot === s.id ? 'chip-on' : ''}`} onClick={() => set({ slot: s.id })}>{s.emoji} {s.label}</button>)}
          </div>
        </Field>
        <Field label="Dage">
          <div className="chip-row">
            {[1, 2, 3, 4, 5, 6, 0].map((d) => (
              <button type="button" key={d} className={`chip ${r.days.includes(d) ? 'chip-on' : ''}`}
                onClick={() => set({ days: r.days.includes(d) ? r.days.filter((x) => x !== d) : [...r.days, d] })}>{cap(WEEKDAYS_SHORT[d])}</button>
            ))}
          </div>
        </Field>
        <div className="field"><span>Punkter</span>
          <ul className="edit-list">
            {r.steps.map((s, i) => (
              <li key={s.id}>
                <EmojiPicker value={s.emoji} onChange={(v) => set({ steps: r.steps.map((x) => (x.id === s.id ? { ...x, emoji: v } : x)) })} />
                <input className="grow" value={s.text} onChange={(e) => set({ steps: r.steps.map((x) => (x.id === s.id ? { ...x, text: e.target.value } : x)) })} />
                {starsOn && <label className="row gap-s small" title="Stjerner for punktet"><input type="number" min={0} max={20} style={{ width: 56 }} value={stepStars(s)} onChange={(e) => set({ steps: r.steps.map((x) => (x.id === s.id ? { ...x, stars: Math.max(0, +e.target.value) } : x)) })} />⭐</label>}
                <button className="icon-btn" onClick={() => move(i, -1)} aria-label="Op">↑</button>
                <button className="icon-btn" onClick={() => move(i, 1)} aria-label="Ned">↓</button>
                <button className="icon-btn" onClick={() => set({ steps: r.steps.filter((x) => x.id !== s.id) })} aria-label="Fjern">✕</button>
              </li>
            ))}
            <li>
              <EmojiPicker value={newEmoji} onChange={setNewEmoji} />
              <input className="grow" placeholder="Nyt punkt, fx Vask hænder" value={newText} onChange={(e) => setNewText(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && addStep()} />
              <button className="btn" onClick={addStep}>Tilføj</button>
            </li>
          </ul>
          {r.steps.length > 6 && <p className="warn">Listen er lang. Overvej at dele den i to rutiner, så den er nem at overskue.</p>}
        </div>
        <div className="row gap end">
          {exists && <button className="btn danger" onClick={() => { remove('routines', r.id); onClose() }}>Slet rutine</button>}
          <button className="btn primary" onClick={() => { put('routines', r); onClose() }} disabled={!r.title.trim()}>Gem</button>
        </div>
      </div>
    </Modal>
  )
}
