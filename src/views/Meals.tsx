import { useState } from 'react'
import { useSettings, useToday, updateSettings } from '../lib/hooks'
import { put, remove, useCollection } from '../lib/store'
import { useAuth } from '../lib/auth'
import { addDays, cap, shortDate, startOfWeek, WEEKDAYS, WEEKDAYS_SHORT, weekdayIndex, weekNumber } from '../lib/dates'
import { addMealToShopping, CATEGORIES, suggestMeals } from '../lib/meals'
import { Empty, EmojiPicker, Field, Modal, toast } from '../components/ui'
import { uid } from '../lib/id'
import type { Meal } from '../lib/types'

export function Meals() {
  const today = useToday()
  const [weekStart, setWeekStart] = useState(startOfWeek(today))
  const [selected, setSelected] = useState(today)
  const [busy, setBusy] = useState<string | null>(null)
  const [editing, setEditing] = useState<Meal | null>(null)
  const [wishOpen, setWishOpen] = useState(false)
  const meals = useCollection('meals')
  const settings = useSettings()
  const { family } = useAuth()
  const days = Array.from({ length: 7 }, (_, i) => addDays(weekStart, i))
  const byDate = Object.fromEntries(meals.map((m) => [m.date, m]))
  const meal = byDate[selected]

  const ask = async (dates: string[], wishes = '') => {
    if (!family) { toast('Madforslag kræver, at tavlen er logget ind (Indstillinger → Sky)'); return }
    setBusy(dates.length > 1 ? 'week' : dates[0])
    try {
      const res = await suggestMeals(dates, { persons: settings.mealPersons, prefs: settings.mealPrefs, wishes, familyId: family.id })
      toast(`${res.length} ${res.length === 1 ? 'ret' : 'retter'} klar 🍽️`)
    } catch (e) {
      toast(e instanceof Error ? e.message : 'Noget gik galt')
    } finally {
      setBusy(null)
    }
  }

  const emptyDays = days.filter((d) => d >= today && !byDate[d])

  return (
    <div className="view meals-view">
      <div className="meals-main">
        <div className="toolbar">
          <button className="icon-btn big" onClick={() => setWeekStart(addDays(weekStart, -7))} aria-label="Forrige uge">‹</button>
          <h2 className="toolbar-title">Madplan uge {weekNumber(weekStart)}</h2>
          <button className="icon-btn big" onClick={() => setWeekStart(addDays(weekStart, 7))} aria-label="Næste uge">›</button>
          <button className="btn primary push-right" disabled={!!busy} onClick={() => setWishOpen(true)}>
            {busy === 'week' ? 'Claude tænker…' : '✨ Forslag til ugen'}
          </button>
        </div>
        <div className="meal-strip">
          {days.map((d) => {
            const m = byDate[d]
            return (
              <button key={d} className={`meal-day ${d === selected ? 'sel' : ''} ${d === today ? 'today' : ''} ${d < today ? 'past' : ''}`} onClick={() => setSelected(d)}>
                <span className="meal-dow">{cap(WEEKDAYS_SHORT[weekdayIndex(d)])} {shortDate(d)}</span>
                <span className="meal-emoji">{busy === d || (busy === 'week' && !m) ? '⏳' : m?.emoji || '🍽️'}</span>
                <span className="meal-name">{m?.dish ?? '—'}</span>
              </button>
            )
          })}
        </div>
        <div className="card recipe">
          <div className="row between wrap gap">
            <h2>{cap(WEEKDAYS[weekdayIndex(selected)])}{selected === today ? ' · dagens ret' : ''}</h2>
            <div className="row gap-s wrap">
              <button className="btn ghost" disabled={!!busy} onClick={() => ask([selected])}>{busy === selected ? 'Claude tænker…' : meal ? '🔄 Nyt forslag' : '✨ Foreslå en ret'}</button>
              <button className="btn ghost" onClick={() => setEditing(meal ?? { id: selected, date: selected, dish: '', emoji: '🍽️', description: '', minutes: 30, ingredients: [], steps: [], source: 'manual' })}>✏️ {meal ? 'Ret' : 'Skriv selv'}</button>
              {meal && meal.ingredients.length > 0 && (
                <button className="btn" onClick={() => { const n = addMealToShopping(meal); toast(n ? `${n} varer lagt på indkøbslisten 🛒` : 'Varerne er allerede på listen') }}>🛒 På indkøbslisten</button>
              )}
            </div>
          </div>
          {!meal && <Empty emoji="🍲">Ingen ret planlagt endnu.</Empty>}
          {meal && (
            <>
              <div className="recipe-title"><span className="recipe-emoji">{meal.emoji}</span><div><h3>{meal.dish}</h3><p className="muted">{meal.description}{meal.minutes ? ` · ca. ${meal.minutes} min.` : ''}</p></div></div>
              <div className="recipe-cols">
                {meal.ingredients.length > 0 && (
                  <div><h4>Ingredienser</h4><ul className="ingredients">{meal.ingredients.map((i, k) => <li key={k}><span>{i.name}</span><span className="muted">{i.quantity}</span></li>)}</ul></div>
                )}
                {meal.steps.length > 0 && (
                  <div><h4>Sådan gør du</h4><ol className="steps-list">{meal.steps.map((s, k) => <li key={k}>{s}</li>)}</ol></div>
                )}
              </div>
            </>
          )}
        </div>
      </div>
      <Shopping />
      {editing && <MealEditor meal={editing} onClose={() => setEditing(null)} />}
      {wishOpen && (
        <WishDialog emptyCount={emptyDays.length} onClose={() => setWishOpen(false)} onGo={(wishes, onlyEmpty) => {
          setWishOpen(false)
          const dates = onlyEmpty ? emptyDays : days.filter((d) => d >= today || weekStart > today)
          if (dates.length) ask(dates, wishes); else toast('Der er ingen dage tilbage i ugen')
        }} />
      )}
    </div>
  )
}

function WishDialog({ emptyCount, onClose, onGo }: { emptyCount: number; onClose: () => void; onGo: (wishes: string, onlyEmpty: boolean) => void }) {
  const settings = useSettings()
  const [wishes, setWishes] = useState('')
  const [onlyEmpty, setOnlyEmpty] = useState(emptyCount > 0)
  return (
    <Modal title="Forslag fra Claude" onClose={onClose}>
      <div className="form">
        <Field label="Ønsker til ugen (valgfrit)"><input autoFocus placeholder="Fx fisk én dag, noget med pasta, tacofredag" value={wishes} onChange={(e) => setWishes(e.target.value)} /></Field>
        <Field label="Faste ønsker og allergier (gemmes)"><input value={settings.mealPrefs} placeholder="Fx ingen nødder, Andreas kan ikke lide svampe" onChange={(e) => updateSettings({ mealPrefs: e.target.value })} /></Field>
        <Field label="Antal personer"><input type="number" min={1} max={12} value={settings.mealPersons} onChange={(e) => updateSettings({ mealPersons: +e.target.value || 4 })} /></Field>
        {emptyCount > 0 && <label className="check-label"><input type="checkbox" checked={onlyEmpty} onChange={(e) => setOnlyEmpty(e.target.checked)} /> Kun de {emptyCount} dage uden ret</label>}
        <p className="muted small">Retterne kommer med opskrift. Du lægger selv ingredienserne på indkøbslisten.</p>
        <div className="row end"><button className="btn primary" onClick={() => onGo(wishes, onlyEmpty)}>✨ Lav forslag</button></div>
      </div>
    </Modal>
  )
}

function MealEditor({ meal, onClose }: { meal: Meal; onClose: () => void }) {
  const [m, setM] = useState(meal)
  const [ingText, setIngText] = useState(meal.ingredients.map((i) => (i.quantity ? `${i.quantity} ${i.name}` : i.name)).join('\n'))
  const [stepText, setStepText] = useState(meal.steps.join('\n'))
  const meals = useCollection('meals')
  const exists = meals.some((x) => x.id === meal.id)
  const save = () => {
    const ingredients = ingText.split('\n').map((l) => l.trim()).filter(Boolean).map((l) => {
      const mm = l.match(/^([\d.,½¼]+\s*(?:g|kg|ml|dl|l|stk|spsk|tsk|dåse|dåser|pk|pakke|bdt)?\.?)\s+(.+)$/i)
      return mm ? { quantity: mm[1], name: mm[2], category: 'Andet' } : { quantity: '', name: l, category: 'Andet' }
    })
    put('meals', { ...m, dish: m.dish.trim(), ingredients, steps: stepText.split('\n').map((s) => s.trim()).filter(Boolean), source: meal.source })
    onClose()
  }
  return (
    <Modal title="Ret på dagen" onClose={onClose}>
      <div className="form">
        <div className="row gap">
          <EmojiPicker value={m.emoji} onChange={(v) => setM({ ...m, emoji: v })} />
          <input className="grow big-input" autoFocus placeholder="Fx Frikadeller med kartofler" value={m.dish} onChange={(e) => setM({ ...m, dish: e.target.value })} />
        </div>
        <Field label="Kort beskrivelse"><input value={m.description} onChange={(e) => setM({ ...m, description: e.target.value })} /></Field>
        <Field label="Ingredienser (én pr. linje)"><textarea rows={5} value={ingText} onChange={(e) => setIngText(e.target.value)} placeholder={'500 g hakket svinekød\n1 kg kartofler'} /></Field>
        <Field label="Fremgangsmåde (ét trin pr. linje)"><textarea rows={4} value={stepText} onChange={(e) => setStepText(e.target.value)} /></Field>
        <div className="row gap end">
          {exists && <button className="btn danger" onClick={() => { remove('meals', m.id); onClose() }}>Fjern ret</button>}
          <button className="btn primary" disabled={!m.dish.trim()} onClick={save}>Gem</button>
        </div>
      </div>
    </Modal>
  )
}

function Shopping() {
  const items = useCollection('shopping')
  const [text, setText] = useState('')
  const open = items.filter((i) => !i.done)
  const bought = items.filter((i) => i.done)
  const add = () => {
    const name = text.trim()
    if (!name) return
    put('shopping', { id: uid('i'), name, quantity: '', category: 'Andet', done: false, source: 'manual', createdAt: new Date().toISOString().slice(0, 10) })
    setText('')
  }
  return (
    <aside className="card shopping">
      <h2>🛒 Indkøbsliste</h2>
      <div className="row gap-s">
        <input className="grow" placeholder="Tilføj vare…" value={text} onChange={(e) => setText(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && add()} />
        <button className="btn" onClick={add}>+</button>
      </div>
      {open.length === 0 && <p className="muted center">Listen er tom.</p>}
      {CATEGORIES.map((c) => {
        const list = open.filter((i) => (CATEGORIES.includes(i.category) ? i.category : 'Andet') === c).sort((a, b) => a.name.localeCompare(b.name))
        if (!list.length) return null
        return (
          <div key={c} className="shop-cat">
            <h4>{c}</h4>
            {list.map((i) => (
              <label key={i.id} className="shop-item">
                <input type="checkbox" checked={false} onChange={() => put('shopping', { ...i, done: true })} />
                <span className="grow">{i.name}</span>
                <span className="muted small">{i.quantity}</span>
              </label>
            ))}
          </div>
        )
      })}
      {bought.length > 0 && (
        <div className="shop-cat bought">
          <h4>Købt <button className="link-btn" onClick={() => bought.forEach((i) => remove('shopping', i.id))}>Ryd</button></h4>
          {bought.map((i) => (
            <label key={i.id} className="shop-item done">
              <input type="checkbox" checked onChange={() => put('shopping', { ...i, done: false })} />
              <span className="grow">{i.name}</span>
            </label>
          ))}
        </div>
      )}
    </aside>
  )
}
