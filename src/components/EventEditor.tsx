import { useState } from 'react'
import { Modal, Field, PersonPicker, EmojiPicker } from './ui'
import { usePeople } from '../lib/hooks'
import { put, remove, getOne } from '../lib/store'
import { uid } from '../lib/id'
import type { CalEvent } from '../lib/types'
import type { AgendaItem } from '../lib/agenda'
import { timeLabel } from '../lib/agenda'
import { relativeDay, cap, WEEKDAYS, weekdayIndex } from '../lib/dates'

export function newEvent(date: string, personIds: string[] = [], start: string | null = null): CalEvent {
  let end: string | null = null
  if (start) {
    const [h, m] = start.split(':').map(Number)
    end = `${String(Math.min(h + 1, 23)).padStart(2, '0')}:${String(m).padStart(2, '0')}`
  }
  return { id: uid('ev'), title: '', date, start, end, personIds, repeat: 'none', emoji: '' }
}

export function EventEditor({ event, occurrence, onClose }: { event: CalEvent; occurrence?: string; onClose: () => void }) {
  const people = usePeople()
  const [e, setE] = useState<CalEvent>(event)
  const [allDay, setAllDay] = useState(!event.start)
  const exists = !!getOne('events', event.id)
  const set = (patch: Partial<CalEvent>) => setE({ ...e, ...patch })

  const save = () => {
    if (!e.title.trim()) return
    put('events', { ...e, title: e.title.trim(), start: allDay ? null : e.start || '08:00', end: allDay ? null : e.end })
    onClose()
  }

  return (
    <Modal title={exists ? 'Ret aftale' : 'Ny aftale'} onClose={onClose}>
      <div className="form">
        <div className="row gap">
          <EmojiPicker value={e.emoji ?? ''} onChange={(v) => set({ emoji: v })} />
          <input className="grow big-input" autoFocus placeholder="Hvad skal der ske?" value={e.title}
            onChange={(ev) => set({ title: ev.target.value })} onKeyDown={(ev) => ev.key === 'Enter' && save()} />
        </div>
        <Field label="Hvem">
          <PersonPicker people={people} value={e.personIds} onChange={(v) => set({ personIds: v })} multi allowNone />
        </Field>
        <div className="row gap wrap">
          <Field label="Dato"><input type="date" value={e.date} onChange={(ev) => set({ date: ev.target.value })} /></Field>
          <label className="check-label"><input type="checkbox" checked={allDay} onChange={(ev) => setAllDay(ev.target.checked)} /> Hele dagen</label>
          {!allDay && (
            <>
              <Field label="Fra"><input type="time" value={e.start ?? ''} onChange={(ev) => set({ start: ev.target.value })} /></Field>
              <Field label="Til"><input type="time" value={e.end ?? ''} onChange={(ev) => set({ end: ev.target.value || null })} /></Field>
            </>
          )}
        </div>
        <div className="row gap wrap">
          <label className="check-label">
            <input type="checkbox" checked={e.repeat === 'weekly'} onChange={(ev) => set({ repeat: ev.target.checked ? 'weekly' : 'none' })} />
            Hver {WEEKDAYS[weekdayIndex(e.date)]}
          </label>
          {e.repeat === 'weekly' && (
            <Field label="Indtil (valgfrit)"><input type="date" value={e.repeatUntil ?? ''} onChange={(ev) => set({ repeatUntil: ev.target.value || null })} /></Field>
          )}
        </div>
        <Field label="Note"><textarea rows={2} value={e.note ?? ''} onChange={(ev) => set({ note: ev.target.value })} /></Field>
        <div className="row gap end">
          {exists && e.repeat === 'weekly' && occurrence && (
            <button className="btn ghost" onClick={() => { put('events', { ...event, skip: [...(event.skip ?? []), occurrence] }); onClose() }}>
              Aflys kun {relativeDay(occurrence).toLowerCase()}
            </button>
          )}
          {exists && <button className="btn danger" onClick={() => { remove('events', e.id); onClose() }}>Slet</button>}
          <button className="btn primary" onClick={save} disabled={!e.title.trim()}>Gem</button>
        </div>
      </div>
    </Modal>
  )
}

/** Skrivebeskyttet info om en begivenhed fra en ekstern kalender */
export function IcalInfo({ item, onClose }: { item: AgendaItem; onClose: () => void }) {
  return (
    <Modal title={item.title} onClose={onClose}>
      <p><strong>{cap(relativeDay(item.date))}</strong> · {timeLabel(item)}</p>
      <p className="muted">Fra kalenderen <strong>{item.source}</strong>. Den er kun til info og rettes i den kalender, den kommer fra.</p>
    </Modal>
  )
}
