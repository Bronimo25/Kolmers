import { useEffect, useMemo, useRef, useState } from 'react'
import { useAgenda, timeLabel, type AgendaItem } from '../lib/agenda'
import { usePeople, usePeopleMap, useSettings, useNow, useToday } from '../lib/hooks'
import { addDays, cap, fromMinutes, longDate, shortDate, startOfWeek, toMinutes, weekNumber, WEEKDAYS, WEEKDAYS_SHORT, weekdayIndex } from '../lib/dates'
import { Avatar, toast } from '../components/ui'
import { EventEditor, IcalInfo, newEvent } from '../components/EventEditor'
import { EventSuggestion, FilePickButton, type EventDraft } from '../components/Attachments'
import { useAuth } from '../lib/auth'
import { put } from '../lib/store'
import { addSuggestedTodos, deleteFiles, matchPeople, readDocument, uploadAttachment, type DocReading } from '../lib/files'
import { ShiftPlanner } from '../components/ShiftPlanner'
import type { Attachment, CalEvent, Person } from '../lib/types'

type Mode = 'dag' | 'uge'

interface Column { id: string; label: string; person?: Person; work?: boolean }

export function useColumns(): Column[] {
  const people = usePeople()
  const settings = useSettings()
  return useMemo(() => {
    const cols: Column[] = [{ id: 'faelles', label: 'Fælles' }]
    people.filter((p) => p.inCalendar).forEach((p) => cols.push({ id: p.id, label: p.name, person: p }))
    if (settings.workPersonIds.length) cols.push({ id: 'arbejde', label: 'Arbejde', work: true })
    return cols
  }, [people, settings.workPersonIds])
}

/** Hvilke kolonner et punkt hører til */
export function columnsFor(item: AgendaItem, cols: Column[]): string[] {
  const hasWork = cols.some((c) => c.work)
  if (item.kind === 'shift' && hasWork) return ['arbejde']
  if (!item.personIds.length) return ['faelles']
  const ids = item.personIds.filter((id) => cols.some((c) => c.id === id))
  return ids.length ? ids : ['faelles']
}

export function Calendar() {
  const today = useToday()
  const [mode, setMode] = useState<Mode>(() => (window.innerWidth < 700 ? 'dag' : 'dag'))
  const [date, setDate] = useState(today)
  const [editing, setEditing] = useState<{ ev: CalEvent; occ?: string } | null>(null)
  const [info, setInfo] = useState<AgendaItem | null>(null)
  const [planner, setPlanner] = useState(false)
  const settings = useSettings()
  const people = usePeople()
  const { family } = useAuth()
  const [photoBusy, setPhotoBusy] = useState(false)
  const [fromPhoto, setFromPhoto] = useState<{ reading: DocReading; att: Attachment } | null>(null)

  // Fra billede til aftale: læg billedet op, lad Claude læse det, og vis et forslag
  const photoToEvent = async (file: File) => {
    if (!family) return
    setPhotoBusy(true)
    let att: Attachment | null = null
    try {
      att = await uploadAttachment(family.id, file)
      const reading = await readDocument(family.id, att.path, people)
      setFromPhoto({ reading, att })
    } catch (e) {
      if (att) deleteFiles([att.path])
      toast(e instanceof Error ? e.message : 'Billedet kunne ikke læses')
    } finally {
      setPhotoBusy(false)
    }
  }

  const createFromPhoto = (d: EventDraft) => {
    if (!fromPhoto) return
    const ev: CalEvent = {
      ...newEvent(d.date, d.personIds), title: d.title, emoji: d.emoji, start: d.start, end: d.end,
      note: d.note || undefined, attachments: [fromPhoto.att],
    }
    put('events', ev)
    const n = addSuggestedTodos(d.todos, d.personIds.length === 1 ? d.personIds[0] : null)
    setFromPhoto(null)
    setDate(d.date)
    toast(`Aftalen er oprettet ✓${n ? ` ${n} ${n === 1 ? 'to do' : "to do'er"} lagt på listen` : ''}`)
  }

  const step = mode === 'dag' ? 1 : 7
  const weekStart = startOfWeek(date)
  const label = mode === 'dag'
    ? `${cap(WEEKDAYS[weekdayIndex(date)])} ${longDate(date)}`
    : `Uge ${weekNumber(date)} · ${shortDate(weekStart)} – ${shortDate(addDays(weekStart, 6))}`

  const open = (item: AgendaItem) => {
    if (item.kind === 'event' && item.event) setEditing({ ev: item.event, occ: item.date })
    else if (item.kind === 'shift') setPlanner(true)
    else setInfo(item)
  }

  return (
    <div className="view calendar-view">
      <div className="toolbar">
        <div className="seg">
          <button className={mode === 'dag' ? 'on' : ''} onClick={() => setMode('dag')}>Dag</button>
          <button className={mode === 'uge' ? 'on' : ''} onClick={() => setMode('uge')}>Uge</button>
        </div>
        <div className="row gap-s">
          <button className="icon-btn big" onClick={() => setDate(addDays(date, -step))} aria-label="Forrige">‹</button>
          <button className="btn ghost" onClick={() => setDate(today)}>I dag</button>
          <button className="icon-btn big" onClick={() => setDate(addDays(date, step))} aria-label="Næste">›</button>
        </div>
        <h2 className="toolbar-title">{label}</h2>
        <div className="row gap-s push-right">
          {settings.workPersonIds.length > 0 && <button className="btn ghost" onClick={() => setPlanner(true)}>🗓️ Vagtplan</button>}
          {settings.aiDocs && family && (
            <FilePickButton className="btn ghost" label={photoBusy ? '⏳ Claude læser…' : '📷 Fra billede'} disabled={photoBusy} onPick={photoToEvent} />
          )}
          <button className="btn primary" onClick={() => setEditing({ ev: newEvent(date) })}>+ Aftale</button>
        </div>
      </div>
      {mode === 'dag'
        ? <DayView date={date} onOpen={open} onNew={(ev) => setEditing({ ev })} />
        : <WeekView weekStart={weekStart} onOpen={open} onNew={(ev) => setEditing({ ev })} onDay={(d) => { setDate(d); setMode('dag') }} />}
      {editing && <EventEditor event={editing.ev} occurrence={editing.occ} onClose={() => setEditing(null)} />}
      {info && <IcalInfo item={info} onClose={() => setInfo(null)} />}
      {planner && <ShiftPlanner start={weekStart} onClose={() => setPlanner(false)} />}
      {fromPhoto && (
        <EventSuggestion reading={fromPhoto.reading} attachment={fromPhoto.att} people={people}
          initial={{
            title: fromPhoto.reading.title, emoji: fromPhoto.reading.emoji, date: fromPhoto.reading.date || date,
            start: fromPhoto.reading.start || null, end: fromPhoto.reading.start ? fromPhoto.reading.end || null : null,
            personIds: matchPeople(fromPhoto.reading.who, people), note: fromPhoto.reading.note,
          }}
          onCreate={createFromPhoto}
          onClose={() => { deleteFiles([fromPhoto.att.path]); setFromPhoto(null) }} />
      )}
    </div>
  )
}

const HOUR = 60 // px pr. time

function DayView({ date, onOpen, onNew }: { date: string; onOpen: (i: AgendaItem) => void; onNew: (e: CalEvent) => void }) {
  const cols = useColumns()
  const people = usePeopleMap()
  const settings = useSettings()
  const { byDate, icalLoading } = useAgenda(addDays(date, -1), addDays(date, 1))
  const now = useNow(60000)
  const today = useToday()
  const scroller = useRef<HTMLDivElement>(null)
  const startH = settings.dayStart
  const endH = settings.dayEnd
  const gridH = (endH - startH) * HOUR

  // Nattevagter fra i går, der fortsætter i dag
  const items = useMemo(() => {
    const list = [...(byDate[date] ?? [])]
    for (const i of byDate[addDays(date, -1)] ?? []) {
      const s = toMinutes(i.start), e = toMinutes(i.end)
      if (i.kind === 'shift' && s !== null && e !== null && e < s) list.push({ ...i, key: i.key + ':fortsat', date, start: '00:00', title: `${i.title} (fortsat)` })
    }
    return list
  }, [byDate, date])

  useEffect(() => {
    const el = scroller.current
    if (!el) return
    const target = date === today ? now.getHours() - 1 : 7
    el.scrollTop = Math.max(0, (target - startH) * HOUR)
  }, [date]) // eslint-disable-line react-hooks/exhaustive-deps

  const allDay = items.filter((i) => !i.start)
  const timed = items.filter((i) => i.start)
  const nowMin = now.getHours() * 60 + now.getMinutes()
  const showNow = date === today && nowMin >= startH * 60 && nowMin <= endH * 60

  return (
    <div className="dayview" style={{ ['--cols' as string]: cols.length }}>
      <div className="dv-head">
        <div className="dv-gutter" />
        {cols.map((c) => (
          <div key={c.id} className="dv-colhead" style={{ borderColor: c.person?.color ?? (c.work ? '#8a8f98' : '#c9bfae') }}>
            {c.person ? <Avatar person={c.person} size={30} /> : <span className="avatar" style={{ width: 30, height: 30, background: c.work ? '#8a8f98' : '#d9d4cb' }}>{c.work ? '💼' : '🏠'}</span>}
            <span>{c.label}</span>
          </div>
        ))}
      </div>
      <div className="dv-allday">
        <div className="dv-gutter small muted">hele dagen</div>
        {cols.map((c) => (
          <div key={c.id} className="dv-allday-cell" onClick={(e) => { if (e.target === e.currentTarget && !c.work) onNew(newEvent(date, c.person ? [c.person.id] : [])) }}>
            {allDay.filter((i) => columnsFor(i, cols).includes(c.id)).map((i) => (
              <Chip key={i.key} item={i} onClick={() => onOpen(i)} person={c.work ? people[i.personIds[0]] : undefined} rowColor={c.person?.color} />
            ))}
          </div>
        ))}
      </div>
      <div className="dv-scroll" ref={scroller}>
        <div className="dv-grid" style={{ height: gridH }}>
          <div className="dv-gutter">
            {Array.from({ length: endH - startH }, (_, h) => (
              <div key={h} className="dv-hour-label" style={{ top: h * HOUR }}>{String(startH + h).padStart(2, '0')}</div>
            ))}
          </div>
          {cols.map((c) => {
            const mine = timed.filter((i) => columnsFor(i, cols).includes(c.id))
            const laid = layout(mine)
            return (
              <div key={c.id} className="dv-col" onClick={(e) => {
                if (e.target !== e.currentTarget || c.work) return
                const rect = (e.currentTarget as HTMLDivElement).getBoundingClientRect()
                const min = Math.floor(((e.clientY - rect.top) / HOUR) * 2) * 30 + startH * 60
                onNew(newEvent(date, c.person ? [c.person.id] : [], fromMinutes(min)))
              }}>
                {Array.from({ length: endH - startH }, (_, h) => <div key={h} className="dv-line" style={{ top: h * HOUR }} />)}
                {laid.map(({ item, lane, lanes }) => {
                  const s = Math.max(toMinutes(item.start)!, startH * 60)
                  let e = toMinutes(item.end) ?? s + 45
                  if (e <= s) e = endH * 60
                  e = Math.min(e, endH * 60)
                  if (toMinutes(item.start)! >= endH * 60) return null
                  const color = item.kind === 'event' ? (item.personIds.length === 1 ? people[item.personIds[0]]?.color : undefined) ?? c.person?.color ?? '#a39a8c' : item.color
                  return (
                    <button key={item.key} className={`dv-event kind-${item.kind}`}
                      style={{ top: (s - startH * 60) * HOUR / 60, height: Math.max(26, (e - s) * HOUR / 60 - 2), left: `${(lane / lanes) * 100}%`, width: `${100 / lanes}%`, ['--c' as string]: color }}
                      onClick={() => onOpen(item)}>
                      <span className="dv-ev-title">{item.emoji ? `${item.emoji} ` : ''}{item.title}{item.event?.attachments?.length ? ' 📎' : ''}</span>
                      <span className="dv-ev-time">{timeLabel(item)}{c.work && people[item.personIds[0]] ? ` · ${people[item.personIds[0]].name}` : ''}{item.kind === 'ical' ? ` · ${item.source}` : ''}</span>
                    </button>
                  )
                })}
              </div>
            )
          })}
          {showNow && <div className="now-line" style={{ top: (nowMin - startH * 60) * HOUR / 60 }} />}
        </div>
      </div>
      {icalLoading && <div className="loading-dot">Henter kalendere…</div>}
    </div>
  )
}

function layout(items: AgendaItem[]): { item: AgendaItem; lane: number; lanes: number }[] {
  const sorted = [...items].sort((a, b) => toMinutes(a.start)! - toMinutes(b.start)!)
  const out: { item: AgendaItem; lane: number; lanes: number; end: number }[] = []
  let group: typeof out = []
  let groupEnd = -1
  const flush = () => { const n = Math.max(...group.map((g) => g.lane)) + 1; group.forEach((g) => (g.lanes = n)); group = [] }
  for (const item of sorted) {
    const s = toMinutes(item.start)!
    let e = toMinutes(item.end) ?? s + 45
    if (e <= s) e = 24 * 60
    if (s >= groupEnd && group.length) flush()
    const used = new Set(group.filter((g) => g.end > s).map((g) => g.lane))
    let lane = 0
    while (used.has(lane)) lane++
    const entry = { item, lane, lanes: 1, end: e }
    group.push(entry)
    out.push(entry)
    groupEnd = Math.max(groupEnd, e)
  }
  if (group.length) flush()
  return out
}

export function Chip({ item, onClick, person, showTime = true, rowColor }: { item: AgendaItem; onClick?: () => void; person?: Person; showTime?: boolean; rowColor?: string }) {
  const people = usePeopleMap()
  const color = item.kind === 'event'
    ? rowColor ?? (item.personIds.length === 1 ? people[item.personIds[0]]?.color : undefined) ?? '#a39a8c'
    : item.color
  return (
    <button className={`chip-ev kind-${item.kind}`} style={{ ['--c' as string]: color }} onClick={(e) => { e.stopPropagation(); onClick?.() }}>
      {person && <span className="chip-ev-who">{person.emoji}</span>}
      {showTime && item.start && <span className="chip-ev-time">{item.start}</span>}
      <span className="chip-ev-title">{item.emoji ? `${item.emoji} ` : ''}{item.title}</span>
      {item.kind === 'ical' && <span className="chip-ev-src" title={item.source}>🔗</span>}
      {!!item.event?.attachments?.length && <span className="chip-ev-src" title="Vedhæftet fil">📎</span>}
    </button>
  )
}

function WeekView({ weekStart, onOpen, onNew, onDay }: { weekStart: string; onOpen: (i: AgendaItem) => void; onNew: (e: CalEvent) => void; onDay: (d: string) => void }) {
  const cols = useColumns()
  const people = usePeopleMap()
  const today = useToday()
  const { byDate } = useAgenda(weekStart, addDays(weekStart, 7))
  const days = Array.from({ length: 7 }, (_, i) => addDays(weekStart, i))
  return (
    <div className="weekview" style={{ ['--rows' as string]: cols.length }}>
      <div className="wv-corner" />
      {days.map((d) => (
        <button key={d} className={`wv-dayhead ${d === today ? 'today' : ''}`} onClick={() => onDay(d)}>
          <span className="wv-dow">{cap(WEEKDAYS_SHORT[weekdayIndex(d)])}</span>
          <span className="wv-date">{shortDate(d)}</span>
        </button>
      ))}
      {cols.map((c) => (
        <div key={c.id} className="wv-row" style={{ display: 'contents' }}>
          <div className="wv-rowhead" style={{ borderColor: c.person?.color ?? '#c9bfae' }}>
            {c.person ? <Avatar person={c.person} size={28} /> : <span className="avatar" style={{ width: 28, height: 28, background: c.work ? '#8a8f98' : '#d9d4cb' }}>{c.work ? '💼' : '🏠'}</span>}
            <span>{c.label}</span>
          </div>
          {days.map((d) => (
            <div key={d} className={`wv-cell ${d === today ? 'today' : ''}`}
              onClick={(e) => { if (e.target === e.currentTarget && !c.work) onNew(newEvent(d, c.person ? [c.person.id] : [])) }}>
              {(byDate[d] ?? []).filter((i) => columnsFor(i, cols).includes(c.id)).map((i) => (
                <Chip key={i.key} item={i} onClick={() => onOpen(i)} person={c.work ? people[i.personIds[0]] : undefined} rowColor={c.person?.color} />
              ))}
            </div>
          ))}
        </div>
      ))}
    </div>
  )
}

