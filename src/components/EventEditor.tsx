import { useState } from 'react'
import { Modal, Field, PersonPicker, EmojiPicker, toast } from './ui'
import { AttachmentList, FilePickButton, NoteSuggestion, type NoteChoice } from './Attachments'
import { usePeople, useSettings } from '../lib/hooks'
import { useAuth } from '../lib/auth'
import { addSuggestedTodos, deleteFiles, readDocument, uploadAttachment, type DocReading } from '../lib/files'
import { put, remove, getOne } from '../lib/store'
import { uid } from '../lib/id'
import type { Attachment, CalEvent } from '../lib/types'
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
  const settings = useSettings()
  const { family } = useAuth()
  const [e, setE] = useState<CalEvent>(event)
  const [allDay, setAllDay] = useState(!event.start)
  const [uploading, setUploading] = useState(false)
  const [readingId, setReadingId] = useState<string | null>(null)
  const [suggestion, setSuggestion] = useState<{ reading: DocReading; att: Attachment } | null>(null)
  // Filer lagt op i dette vindue (slettes igen, hvis man lukker uden at gemme)
  const [added, setAdded] = useState<string[]>([])
  const exists = !!getOne('events', event.id)
  const set = (patch: Partial<CalEvent>) => setE((cur) => ({ ...cur, ...patch }))
  const attachments = e.attachments ?? []
  const savedPaths = (event.attachments ?? []).map((a) => a.path)

  const save = () => {
    if (!e.title.trim()) return
    put('events', { ...e, title: e.title.trim(), start: allDay ? null : e.start || '08:00', end: allDay ? null : e.end })
    const keep = new Set(attachments.map((a) => a.path))
    deleteFiles(savedPaths.filter((p) => !keep.has(p)))
    onClose()
  }

  const cancel = () => {
    deleteFiles(added)
    onClose()
  }

  const attach = async (file: File) => {
    if (!family) return
    setUploading(true)
    try {
      const att = await uploadAttachment(family.id, file)
      setAdded((a) => [...a, att.path])
      setE((cur) => ({ ...cur, attachments: [...(cur.attachments ?? []), att] }))
    } catch (err) {
      toast(err instanceof Error ? err.message : 'Filen kunne ikke vedhæftes')
    } finally {
      setUploading(false)
    }
  }

  const detach = (a: Attachment) => {
    if (added.includes(a.path)) { deleteFiles([a.path]); setAdded(added.filter((p) => p !== a.path)) }
    set({ attachments: attachments.filter((x) => x.id !== a.id) })
  }

  const read = async (a: Attachment) => {
    if (!family) return
    setReadingId(a.id)
    try {
      const reading = await readDocument(family.id, a.path, people, e.title)
      setSuggestion({ reading, att: a })
    } catch (err) {
      toast(err instanceof Error ? err.message : 'Dokumentet kunne ikke læses')
    } finally {
      setReadingId(null)
    }
  }

  const apply = (c: NoteChoice) => {
    const patch: Partial<CalEvent> = {}
    if (c.note) patch.note = e.note?.trim() ? `${e.note.trim()}\n${c.note}` : c.note
    if (c.when) {
      patch.date = c.when.date
      patch.start = c.when.start
      patch.end = c.when.end
      setAllDay(!c.when.start)
    }
    set(patch)
    const n = addSuggestedTodos(c.todos, e.personIds.length === 1 ? e.personIds[0] : null)
    setSuggestion(null)
    toast(n ? `${n} ${n === 1 ? 'to do' : "to do'er"} lagt på listen ✓ Husk at gemme aftalen` : 'Husk at gemme aftalen')
  }

  return (
    <Modal title={exists ? 'Ret aftale' : 'Ny aftale'} onClose={cancel}>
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
        <Field label="Note"><textarea rows={Math.min(6, Math.max(2, (e.note ?? '').split('\n').length))} value={e.note ?? ''} onChange={(ev) => set({ note: ev.target.value })} /></Field>
        <div className="att-section">
          <AttachmentList items={attachments} onRemove={detach} onRead={read} readingId={readingId} canRead={settings.aiDocs && !!family} />
          {family
            ? <FilePickButton className="btn ghost" label={uploading ? '⏳ Lægger op…' : '📎 Vedhæft billede eller pdf'} disabled={uploading} onPick={attach} />
            : <p className="muted small">📎 Billeder og pdf'er kan vedhæftes, når tavlen er logget ind (Indstillinger → Sky).</p>}
        </div>
        <div className="row gap end">
          {exists && e.repeat === 'weekly' && occurrence && (
            <button className="btn ghost" onClick={() => { put('events', { ...event, skip: [...(event.skip ?? []), occurrence] }); cancel() }}>
              Aflys kun {relativeDay(occurrence).toLowerCase()}
            </button>
          )}
          {exists && <button className="btn danger" onClick={() => { remove('events', e.id); deleteFiles([...savedPaths, ...added]); onClose() }}>Slet</button>}
          <button className="btn primary" onClick={save} disabled={!e.title.trim() || uploading}>Gem</button>
        </div>
      </div>
      {suggestion && (
        <NoteSuggestion reading={suggestion.reading} current={{ date: e.date, start: allDay ? null : e.start, end: allDay ? null : e.end }}
          onApply={apply} onClose={() => setSuggestion(null)} />
      )}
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
