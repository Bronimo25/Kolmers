import { useState } from 'react'
import { useCollection } from '../lib/store'
import { checkId, toggleStep } from '../lib/routines'
import type { Person, Routine } from '../lib/types'
import { Avatar, Confetti, toast } from './ui'
import { useSettings } from '../lib/hooks'
import { afterToggle, badgesOf, isPlaying, statsOf, stepStars } from '../lib/rewards'

const CHEERS = ['Sejt klaret! 🎉', 'Super godt! ⭐', 'Du er en stjerne! 🌟', 'Flot arbejde! 💪', 'High five! 🙌']

export function RoutineCard({ routine, person, date, compact, onEdit }: { routine: Routine; person?: Person; date: string; compact?: boolean; onEdit?: () => void }) {
  const checks = useCollection('checks')
  useCollection('stars')
  const rs = useSettings().rewards
  const playing = isPlaying(person, rs)
  const stats = playing && person ? statsOf(person.id) : null
  const done = checks.find((c) => c.id === checkId(date, routine.id))?.done ?? []
  const [party, setParty] = useState(false)
  const count = routine.steps.filter((s) => done.includes(s.id)).length
  const total = routine.steps.length
  const all = total > 0 && count === total
  const color = person?.color ?? '#3d8a7a'

  const celebrate = () => { setParty(true); setTimeout(() => setParty(false), 2200) }
  const tap = (stepId: string) => {
    const before = playing && person ? badgesOf(person.id) : []
    const on = toggleStep(date, routine.id, stepId)
    const msgs = playing && person ? afterToggle(person.id, routine, date, before) : []
    if (msgs.length) toast(msgs.join('  ·  '))
    if (on && (count + 1 === total || msgs.some((m) => m.includes('badge')))) celebrate()
  }

  return (
    <div className={`routine-card ${compact ? 'compact' : ''} ${all ? 'all-done' : ''}`} style={{ ['--c' as string]: color }}>
      <div className="routine-head">
        {person && <Avatar person={person} size={compact ? 34 : 44} />}
        <div className="grow">
          <div className="routine-who">{person?.name}</div>
          <div className="routine-title">{routine.title}</div>
        </div>
        {stats && (
          <div className="routine-score">
            {stats.streak > 0 && <span title="Dage i træk">🔥 {stats.streak}</span>}
            {rs.mode === 'stars' && <span title="Stjerner">⭐ {stats.balance}</span>}
          </div>
        )}
        <div className="routine-count">{count}/{total}</div>
        {onEdit && <button className="icon-btn" onClick={onEdit} aria-label="Ret rutine">✏️</button>}
      </div>
      <div className="progress"><div style={{ width: `${total ? (count / total) * 100 : 0}%` }} /></div>
      {all ? (
        <div className="routine-done">{CHEERS[(routine.id.length + date.length + total) % CHEERS.length]}</div>
      ) : null}
      <div className="steps">
        {routine.steps.map((s) => {
          const on = done.includes(s.id)
          return (
            <button key={s.id} className={`step ${on ? 'on' : ''}`} onClick={() => tap(s.id)}>
              <span className="step-emoji">{s.emoji}</span>
              <span className="step-text">{s.text}</span>
              {playing && rs.mode === 'stars' && !on && !compact && <span className="step-stars">+{stepStars(s)}⭐</span>}
              <span className="step-check">{on ? '✓' : ''}</span>
            </button>
          )
        })}
      </div>
      <Confetti show={party} />
    </div>
  )
}
