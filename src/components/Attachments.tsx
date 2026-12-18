import { useRef, useState } from 'react'
import { Modal, Field, PersonPicker, EmojiPicker } from './ui'
import { ACCEPT, formatSize, isImage, useFileUrl, type DocReading, type DocTodo } from '../lib/files'
import { longDate, relativeDay, WEEKDAYS, weekdayIndex } from '../lib/dates'
import type { Attachment, Person } from '../lib/types'

/** Knap der åbner fil-vælgeren (på tablet: kamera eller billeder) */
export function FilePickButton({ label, onPick, disabled, className = 'btn' }: { label: string; onPick: (f: File) => void; disabled?: boolean; className?: string }) {
  const ref = useRef<HTMLInputElement>(null)
  return (
    <>
      <button type="button" className={className} disabled={disabled} onClick={() => ref.current?.click()}>{label}</button>
      <input ref={ref} type="file" accept={ACCEPT} hidden onChange={(e) => {
        const f = e.target.files?.[0]
        e.target.value = ''
        if (f) onPick(f)
      }} />
    </>
  )
}

function Thumb({ att, onOpen }: { att: Attachment; onOpen: () => void }) {
  const url = useFileUrl(isImage(att) ? att.path : null)
  return (
    <button type="button" className="att-thumb" onClick={onOpen} title={att.name}>
      {isImage(att)
        ? (url ? <img src={url} alt={att.name} loading="lazy" /> : <span className="att-icon">🖼️</span>)
        : <span className="att-icon">📄</span>}
      <span className="att-name">{att.name}</span>
    </button>
  )
}

/** Vedhæftninger på en aftale: små billeder, der åbner i fuld størrelse */
export function AttachmentList({ items, onRemove, onRead, readingId, canRead }: {
  items: Attachment[]
  onRemove?: (a: Attachment) => void
  onRead?: (a: Attachment) => void
  readingId?: string | null
  canRead?: boolean
}) {
  const [open, setOpen] = useState<Attachment | null>(null)
  if (!items.length) return null
  return (
    <div className="att-list">
      {items.map((a) => (
        <div key={a.id} className="att-item">
          <Thumb att={a} onOpen={() => setOpen(a)} />
          <div className="att-actions">
            {canRead && onRead && (
              <button type="button" className="btn small-btn" disabled={!!readingId} onClick={() => onRead(a)}>
                {readingId === a.id ? '⏳ Læser…' : '✨ Læs for mig'}
              </button>
            )}
            {onRemove && <button type="button" className="icon-btn" aria-label={`Fjern ${a.name}`} onClick={() => onRemove(a)}>✕</button>}
          </div>
        </div>
      ))}
      {open && <Viewer att={open} onClose={() => setOpen(null)} />}
    </div>
  )
}

export function Viewer({ att, onClose }: { att: Attachment; onClose: () => void }) {
  const url = useFileUrl(att.path)
  return (
    <Modal title={att.name} onClose={onClose} wide>
      {!url && <p className="muted center">Henter…</p>}
      {url && isImage(att) && <img className="att-full" src={url} alt={att.name} />}
      {url && !isImage(att) && <iframe className="att-pdf" src={url} title={att.name} />}
      <div className="row between gap wrap" style={{ marginTop: 10 }}>
        <span className="muted small">{formatSize(att.size)}</span>
        {url && <a className="btn" href={url} target="_blank" rel="noreferrer">Åbn i fuld størrelse ↗</a>}
      </div>
    </Modal>
  )
}

function dayLabel(d: string): string {
  return `${WEEKDAYS[weekdayIndex(d)]} ${longDate(d)}`
}

function TodoChoices({ todos, picked, setPicked }: { todos: DocTodo[]; picked: boolean[]; setPicked: (p: boolean[]) => void }) {
  if (!todos.length) return null
  return (
    <Field label="Forslag til to do'er og påmindelser">
      <div className="doc-todos">
        {todos.map((t, i) => (
          <label key={i} className="check-label doc-todo">
            <input type="checkbox" checked={picked[i]} onChange={(e) => setPicked(picked.map((v, j) => (j === i ? e.target.checked : v)))} />
            <span>{t.emoji || '📝'} {t.title}{t.due && <span className="muted-inline"> · {relativeDay(t.due).toLowerCase()}</span>}</span>
          </label>
        ))}
      </div>
    </Field>
  )
}

export interface NoteChoice {
  note: string | null
  when: { date: string; start: string | null; end: string | null } | null
  todos: DocTodo[]
}

/** Forslag til en eksisterende aftale: note, evt. dato/tid og to do'er. Intet bruges uden ja. */
export function NoteSuggestion({ reading, current, onApply, onClose }: {
  reading: DocReading
  current: { date: string; start: string | null; end: string | null }
  onApply: (c: NoteChoice) => void
  onClose: () => void
}) {
  const [note, setNote] = useState(reading.note)
  const [useNote, setUseNote] = useState(!!reading.note)
  const differs = !!reading.date && (reading.date !== current.date || (!!reading.start && reading.start !== current.start) || (!!reading.end && reading.end !== current.end))
  const [useWhen, setUseWhen] = useState(differs)
  const [picked, setPicked] = useState(reading.todos.map(() => true))
  const nothing = !reading.readable || (!reading.note && !differs && !reading.todos.length)
  return (
    <Modal title="✨ Claudes forslag" onClose={onClose}>
      {nothing ? (
        <>
          <p>Claude kunne ikke finde noget at foreslå i dokumentet.</p>
          <div className="row end"><button className="btn" onClick={onClose}>OK</button></div>
        </>
      ) : (
        <div className="form">
          <p className="muted small">Se forslaget igennem. Kun det, du sætter flueben ved, bliver brugt.</p>
          {reading.note && (
            <div>
              <label className="check-label"><input type="checkbox" checked={useNote} onChange={(e) => setUseNote(e.target.checked)} /> Tilføj til noten</label>
              <textarea rows={3} value={note} onChange={(e) => setNote(e.target.value)} disabled={!useNote} aria-label="Foreslået note" />
            </div>
          )}
          {differs && (
            <label className="check-label">
              <input type="checkbox" checked={useWhen} onChange={(e) => setUseWhen(e.target.checked)} />
              <span>Brug tiden fra dokumentet: {dayLabel(reading.date)}{reading.start ? ` kl. ${reading.start}${reading.end ? `–${reading.end}` : ''}` : ''}</span>
            </label>
          )}
          <TodoChoices todos={reading.todos} picked={picked} setPicked={setPicked} />
          <div className="row gap end">
            <button className="btn ghost" onClick={onClose}>Nej tak</button>
            <button className="btn primary" onClick={() => onApply({
              note: useNote && note.trim() ? note.trim() : null,
              when: differs && useWhen ? { date: reading.date, start: reading.start || current.start, end: reading.start ? (reading.end || null) : current.end } : null,
              todos: reading.todos.filter((_, i) => picked[i]),
            })}>Brug valgte</button>
          </div>
        </div>
      )}
    </Modal>
  )
}

export interface EventDraft {
  title: string
  emoji: string
  date: string
  start: string | null
  end: string | null
  personIds: string[]
  note: string
  todos: DocTodo[]
}

/** Forslag til en ny aftale ud fra et billede af en seddel. Oprettes først, når man trykker på knappen. */
export function EventSuggestion({ reading, attachment, people, initial, onCreate, onClose }: {
  reading: DocReading
  attachment: Attachment
  people: Person[]
  initial: Omit<EventDraft, 'todos'>
  onCreate: (d: EventDraft) => void
  onClose: () => void
}) {
  const [d, setD] = useState(initial)
  const [allDay, setAllDay] = useState(!initial.start)
  const [picked, setPicked] = useState(reading.todos.map(() => true))
  const set = (patch: Partial<typeof d>) => setD({ ...d, ...patch })
  return (
    <Modal title="✨ Ny aftale fra billede" onClose={onClose}>
      <div className="form">
        {!reading.readable
          ? <p className="muted small">Claude kunne ikke finde en aftale i billedet. Du kan selv udfylde den, så bliver billedet vedhæftet.</p>
          : <p className="muted small">Se forslaget igennem og ret det til. Aftalen oprettes først, når du trykker på knappen.</p>}
        <AttachmentList items={[attachment]} />
        <div className="row gap">
          <EmojiPicker value={d.emoji} onChange={(v) => set({ emoji: v })} />
          <input className="grow big-input" placeholder="Hvad skal der ske?" value={d.title} onChange={(e) => set({ title: e.target.value })} />
        </div>
        <Field label="Hvem">
          <PersonPicker people={people} value={d.personIds} onChange={(v) => set({ personIds: v })} multi allowNone />
        </Field>
        <div className="row gap wrap">
          <Field label="Dato"><input type="date" value={d.date} onChange={(e) => set({ date: e.target.value })} /></Field>
          <label className="check-label"><input type="checkbox" checked={allDay} onChange={(e) => setAllDay(e.target.checked)} /> Hele dagen</label>
          {!allDay && (
            <>
              <Field label="Fra"><input type="time" value={d.start ?? ''} onChange={(e) => set({ start: e.target.value || null })} /></Field>
              <Field label="Til"><input type="time" value={d.end ?? ''} onChange={(e) => set({ end: e.target.value || null })} /></Field>
            </>
          )}
        </div>
        <Field label="Note"><textarea rows={3} value={d.note} onChange={(e) => set({ note: e.target.value })} /></Field>
        <TodoChoices todos={reading.todos} picked={picked} setPicked={setPicked} />
        <div className="row gap end">
          <button className="btn ghost" onClick={onClose}>Annullér</button>
          <button className="btn primary" disabled={!d.title.trim() || !d.date} onClick={() => onCreate({
            ...d, title: d.title.trim(), note: d.note.trim(),
            start: allDay ? null : d.start || '08:00', end: allDay ? null : d.end,
            todos: reading.todos.filter((_, i) => picked[i]),
          })}>Opret aftale</button>
        </div>
      </div>
    </Modal>
  )
}
