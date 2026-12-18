import { useEffect, useRef, useState, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import type { Person } from '../lib/types'
import { answerPin, usePinRequest } from '../lib/lock'

// Åbne vinduer, så Escape kun lukker det øverste
const modalStack: object[] = []

export function Modal({ title, onClose, children, wide }: { title: string; onClose: () => void; children: ReactNode; wide?: boolean }) {
  const closeRef = useRef(onClose)
  useEffect(() => { closeRef.current = onClose })
  useEffect(() => {
    const token = {}
    modalStack.push(token)
    const k = (e: KeyboardEvent) => { if (e.key === 'Escape' && modalStack[modalStack.length - 1] === token) closeRef.current() }
    window.addEventListener('keydown', k)
    return () => { window.removeEventListener('keydown', k); modalStack.splice(modalStack.indexOf(token), 1) }
  }, [])
  // Portal til body, så et vindue åbnet inde i et andet vindue ikke klippes af det
  return createPortal(
    <div className="modal-backdrop" onMouseDown={(e) => { if (e.target === e.currentTarget) onClose() }}>
      <div className={`modal ${wide ? 'modal-wide' : ''}`} role="dialog" aria-label={title}>
        <div className="modal-head">
          <h2>{title}</h2>
          <button className="icon-btn" onClick={onClose} aria-label="Luk">✕</button>
        </div>
        <div className="modal-body">{children}</div>
      </div>
    </div>,
    document.body,
  )
}

export function Avatar({ person, size = 36 }: { person?: Person; size?: number }) {
  if (!person) return <span className="avatar" style={{ width: size, height: size, background: '#d9d4cb', fontSize: size * 0.5 }}>🏠</span>
  return (
    <span className="avatar" style={{ width: size, height: size, background: person.color, fontSize: size * 0.55 }} title={person.name}>
      {person.emoji}
    </span>
  )
}

export function PersonPicker({ people, value, onChange, multi, allowNone, noneLabel = 'Fælles' }: {
  people: Person[]; value: string[]; onChange: (v: string[]) => void; multi?: boolean; allowNone?: boolean; noneLabel?: string
}) {
  return (
    <div className="chip-row">
      {allowNone && (
        <button type="button" className={`chip ${value.length === 0 ? 'chip-on' : ''}`} onClick={() => onChange([])}>
          🏠 {noneLabel}
        </button>
      )}
      {people.map((p) => {
        const on = value.includes(p.id)
        return (
          <button
            type="button" key={p.id} className={`chip ${on ? 'chip-on' : ''}`}
            style={on ? { background: p.color, borderColor: p.color, color: '#fff' } : { borderColor: p.color }}
            onClick={() => {
              if (multi) onChange(on ? value.filter((x) => x !== p.id) : [...value, p.id])
              else onChange(on && allowNone ? [] : [p.id])
            }}
          >
            {p.emoji} {p.name}
          </button>
        )
      })}
    </div>
  )
}

const EMOJIS = ['⭐', '🎒', '🧼', '🪥', '👕', '🥣', '🍎', '✏️', '📖', '😴', '🛁', '🧸', '⚽', '🎨', '🎵', '🏊', '🚲', '🐶', '🧹', '🗑️', '🪴', '🛒', '🎁', '🍽️', '🧺', '🚗', '🏥', '🎂', '🎉', '📞', '💡', '🧾', '🌱', '❄️', '☀️', '🍂', '🎄', '🏠']

export function EmojiPicker({ value, onChange }: { value: string; onChange: (v: string) => void }) {
  const [open, setOpen] = useState(false)
  return (
    <div className="emoji-picker">
      <button type="button" className="emoji-btn" onClick={() => setOpen(!open)}>{value || '⭐'}</button>
      {open && (
        <div className="emoji-grid">
          {EMOJIS.map((e) => <button type="button" key={e} onClick={() => { onChange(e); setOpen(false) }}>{e}</button>)}
          <input aria-label="Eget emoji" placeholder="Eget" maxLength={4} onChange={(ev) => { if (ev.target.value) { onChange(ev.target.value); setOpen(false) } }} />
        </div>
      )}
    </div>
  )
}

export function Field({ label, children }: { label: string; children: ReactNode }) {
  return <label className="field"><span>{label}</span>{children}</label>
}

export function Empty({ emoji, children }: { emoji: string; children: ReactNode }) {
  return <div className="empty"><div className="empty-emoji">{emoji}</div><div>{children}</div></div>
}

export function PinDialog() {
  const open = usePinRequest()
  const [code, setCode] = useState('')
  const [wrong, setWrong] = useState(false)
  const ref = useRef<HTMLInputElement>(null)
  useEffect(() => { if (open) { setCode(''); setWrong(false); setTimeout(() => ref.current?.focus(), 50) } }, [open])
  if (!open) return null
  const press = (d: string) => {
    const next = (code + d).slice(0, 6)
    setCode(next)
    setWrong(false)
    if (next.length >= 4 && answerPin(next)) setCode('')
    else if (next.length >= 6) { setWrong(true); setCode('') }
  }
  return (
    <Modal title="Kun for voksne" onClose={() => answerPin(null)}>
      <p className="muted center">Indtast voksen-koden for at redigere.</p>
      <input ref={ref} className="pin-display" type="password" inputMode="numeric" value={code} readOnly aria-label="PIN" />
      {wrong && <p className="error center">Forkert kode</p>}
      <div className="pin-pad">
        {['1', '2', '3', '4', '5', '6', '7', '8', '9', '', '0', '⌫'].map((d, i) => (
          <button key={i} disabled={!d} onClick={() => (d === '⌫' ? setCode(code.slice(0, -1)) : press(d))}>{d}</button>
        ))}
      </div>
    </Modal>
  )
}

let toastSet: ((t: string) => void) | null = null
export function toast(text: string) { toastSet?.(text) }

export function Toaster() {
  const [text, setText] = useState('')
  useEffect(() => {
    toastSet = (t) => { setText(t); setTimeout(() => setText((cur) => (cur === t ? '' : cur)), 3200) }
    return () => { toastSet = null }
  }, [])
  return text ? <div className="toast" role="status">{text}</div> : null
}

export function Confetti({ show }: { show: boolean }) {
  if (!show) return null
  const bits = Array.from({ length: 28 }, (_, i) => i)
  const colors = ['#e07a5f', '#3d8a7a', '#6b7fd7', '#e2a93b', '#b8607e']
  return (
    <div className="confetti" aria-hidden>
      {bits.map((i) => (
        <span key={i} style={{ left: `${(i * 37) % 100}%`, background: colors[i % colors.length], animationDelay: `${(i % 7) * 0.08}s` }} />
      ))}
    </div>
  )
}
