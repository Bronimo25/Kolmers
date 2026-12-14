import { useState } from 'react'
import { usePeople, useToday } from '../lib/hooks'
import { getOne, put, remove, useCollection } from '../lib/store'
import { withAdult } from '../lib/lock'
import { uid } from '../lib/id'
import { formatKr, relativeDay } from '../lib/dates'
import { Avatar, Empty, EmojiPicker, Field, Modal, toast } from '../components/ui'
import type { MoneyGoal, MoneySetup, Person, Pot } from '../lib/types'

type Action = { kind: 'spent' | 'save' | 'other' | 'setup' | 'goal'; person: Person; goal?: MoneyGoal }

export function Money() {
  const people = usePeople()
  const kids = people.filter((p) => p.role === 'child')
  const [action, setAction] = useState<Action | null>(null)
  return (
    <div className="view">
      {kids.length === 0 && <Empty emoji="🐷">Tilføj børnene under Indstillinger.</Empty>}
      <div className="money-grid">
        {kids.map((k) => <KidMoney key={k.id} person={k} onAction={(a) => withAdult(() => setAction(a))} />)}
      </div>
      <p className="hint">💡 Brugepenge må bruges nu. Sparegrisen er til noget større. Kun voksne kan ændre beløbene, hvis der er sat en voksen-kode.</p>
      {action && <MoneyDialog action={action} onClose={() => setAction(null)} />}
    </div>
  )
}

function useBalances(personId: string) {
  const tx = useCollection('money_tx').filter((t) => t.personId === personId)
  const spend = tx.filter((t) => t.pot === 'spend').reduce((s, t) => s + t.amount, 0)
  const save = tx.filter((t) => t.pot === 'save').reduce((s, t) => s + t.amount, 0)
  return { tx: [...tx].sort((a, b) => b.date.localeCompare(a.date) || b.id.localeCompare(a.id)), spend, save }
}

function KidMoney({ person, onAction }: { person: Person; onAction: (a: Action) => void }) {
  const today = useToday()
  const { tx, spend, save } = useBalances(person.id)
  const setup = useCollection('money_setup').find((s) => s.id === person.id)
  const goals = useCollection('money_goals').filter((g) => g.personId === person.id)

  const payWeekly = () => withAdult(() => {
    if (!setup || setup.weekly <= 0) { onAction({ kind: 'setup', person }); return }
    const toSave = Math.round(setup.weekly * setup.savePct) / 100
    const toSpend = setup.weekly - toSave
    if (toSpend) put('money_tx', { id: uid('m'), personId: person.id, pot: 'spend', amount: toSpend, note: 'Ugepenge', date: today })
    if (toSave) put('money_tx', { id: uid('m'), personId: person.id, pot: 'save', amount: toSave, note: 'Ugepenge til sparegrisen', date: today })
    put('money_setup', { ...setup, lastPaid: today })
    toast(`${person.name} fik ${formatKr(setup.weekly)} 💰`)
  })

  return (
    <div className="card money-card" style={{ ['--c' as string]: person.color }}>
      <div className="row gap">
        <Avatar person={person} size={48} />
        <div className="grow">
          <h2>{person.name}</h2>
          <div className="muted small">
            {setup?.weekly ? `${formatKr(setup.weekly)} om ugen · ${setup.savePct}% til sparegrisen` : 'Ingen ugepenge sat op'}
            {setup?.lastPaid ? ` · sidst ${relativeDay(setup.lastPaid, today).toLowerCase()}` : ''}
          </div>
        </div>
        <button className="icon-btn" onClick={() => onAction({ kind: 'setup', person })} aria-label="Indstil">⚙️</button>
      </div>
      <div className="jars">
        <div className="jar spend"><div className="jar-emoji">👛</div><div className="jar-label">Brugepenge</div><div className="jar-amount">{formatKr(spend)}</div></div>
        <div className="jar save"><div className="jar-emoji">🐷</div><div className="jar-label">Sparegris</div><div className="jar-amount">{formatKr(save)}</div></div>
      </div>
      <div className="money-actions">
        <button className="btn" onClick={payWeekly}>💰 Ugepenge</button>
        <button className="btn" onClick={() => onAction({ kind: 'spent', person })}>🛍️ Brugt</button>
        <button className="btn" onClick={() => onAction({ kind: 'save', person })}>🐷 Spar op</button>
        <button className="btn ghost" onClick={() => onAction({ kind: 'other', person })}>± Andet</button>
      </div>
      <div className="goals">
        {goals.map((g) => {
          const pct = Math.max(0, Math.min(100, (save / g.target) * 100))
          return (
            <div key={g.id} className="goal" onClick={() => onAction({ kind: 'goal', person, goal: g })}>
              <div className="row between"><span>{g.emoji} {g.title}</span><span className="muted small">{formatKr(Math.max(0, save))} af {formatKr(g.target)}</span></div>
              <div className="progress"><div style={{ width: `${pct}%` }} /></div>
              {pct >= 100 && <div className="small">🎉 Der er sparet nok op!</div>}
            </div>
          )
        })}
        <button className="link-btn" onClick={() => onAction({ kind: 'goal', person })}>+ Sparemål</button>
      </div>
      {tx.length > 0 && (
        <details className="history">
          <summary>Seneste bevægelser</summary>
          <ul>
            {tx.slice(0, 12).map((t) => (
              <li key={t.id}>
                <span>{t.pot === 'save' ? '🐷' : '👛'} {t.note}</span>
                <span className="muted small">{relativeDay(t.date, today)}</span>
                <span className={t.amount < 0 ? 'neg' : 'pos'}>{t.amount > 0 ? '+' : ''}{formatKr(t.amount)}</span>
                <button className="icon-btn tiny" onClick={() => withAdult(() => remove('money_tx', t.id))} aria-label="Slet">✕</button>
              </li>
            ))}
          </ul>
        </details>
      )}
    </div>
  )
}

function MoneyDialog({ action, onClose }: { action: Action; onClose: () => void }) {
  const today = useToday()
  const { person, kind } = action
  const [amount, setAmount] = useState('')
  const [note, setNote] = useState('')
  const [pot, setPot] = useState<Pot>('spend')
  const [sign, setSign] = useState<1 | -1>(1)
  const setup0 = getOne('money_setup', person.id) ?? { id: person.id, weekly: 0, savePct: 20, lastPaid: null }
  const [setup, setSetup] = useState<MoneySetup>(setup0)
  const [goal, setGoal] = useState<MoneyGoal>(action.goal ?? { id: uid('g'), personId: person.id, title: '', emoji: '🎯', target: 200 })
  const n = parseFloat(amount.replace(',', '.'))
  const valid = !isNaN(n) && n > 0

  const tx = (p: Pot, a: number, txt: string) => put('money_tx', { id: uid('m'), personId: person.id, pot: p, amount: a, note: txt, date: today })

  if (kind === 'setup') {
    return (
      <Modal title={`Ugepenge til ${person.name}`} onClose={onClose}>
        <div className="form">
          <Field label="Beløb pr. uge (kr.)"><input type="number" inputMode="decimal" value={setup.weekly} onChange={(e) => setSetup({ ...setup, weekly: +e.target.value })} /></Field>
          <Field label={`Til sparegrisen: ${setup.savePct}%`}><input type="range" min={0} max={100} step={5} value={setup.savePct} onChange={(e) => setSetup({ ...setup, savePct: +e.target.value })} /></Field>
          <div className="row gap end"><button className="btn primary" onClick={() => { put('money_setup', setup); onClose() }}>Gem</button></div>
        </div>
      </Modal>
    )
  }
  if (kind === 'goal') {
    return (
      <Modal title="Sparemål" onClose={onClose}>
        <div className="form">
          <div className="row gap">
            <EmojiPicker value={goal.emoji} onChange={(v) => setGoal({ ...goal, emoji: v })} />
            <input className="grow big-input" placeholder="Hvad spares der op til?" value={goal.title} onChange={(e) => setGoal({ ...goal, title: e.target.value })} />
          </div>
          <Field label="Beløb (kr.)"><input type="number" inputMode="decimal" value={goal.target} onChange={(e) => setGoal({ ...goal, target: +e.target.value })} /></Field>
          <div className="row gap end">
            {action.goal && <button className="btn danger" onClick={() => { remove('money_goals', goal.id); onClose() }}>Slet</button>}
            <button className="btn primary" disabled={!goal.title.trim() || goal.target <= 0} onClick={() => { put('money_goals', goal); onClose() }}>Gem</button>
          </div>
        </div>
      </Modal>
    )
  }
  const title = kind === 'spent' ? `${person.name} har brugt penge` : kind === 'save' ? 'Flyt til sparegrisen' : 'Andet beløb'
  const go = () => {
    if (!valid) return
    if (kind === 'spent') tx('spend', -n, note || 'Brugt')
    else if (kind === 'save') { tx('spend', -n, 'Flyttet til sparegrisen'); tx('save', n, note || 'Sparet op') }
    else tx(pot, sign * n, note || (sign > 0 ? 'Indsat' : 'Hævet'))
    onClose()
  }
  return (
    <Modal title={title} onClose={onClose}>
      <div className="form">
        {kind === 'other' && (
          <>
            <div className="seg"><button className={sign > 0 ? 'on' : ''} onClick={() => setSign(1)}>+ Ind</button><button className={sign < 0 ? 'on' : ''} onClick={() => setSign(-1)}>− Ud</button></div>
            <div className="seg"><button className={pot === 'spend' ? 'on' : ''} onClick={() => setPot('spend')}>👛 Brugepenge</button><button className={pot === 'save' ? 'on' : ''} onClick={() => setPot('save')}>🐷 Sparegris</button></div>
          </>
        )}
        <Field label="Beløb (kr.)"><input autoFocus type="number" inputMode="decimal" value={amount} onChange={(e) => setAmount(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && go()} /></Field>
        <Field label={kind === 'spent' ? 'Hvad blev der købt?' : 'Note'}><input value={note} onChange={(e) => setNote(e.target.value)} placeholder={kind === 'other' ? 'Fx Fødselsdagspenge fra farmor' : ''} /></Field>
        <div className="row gap end"><button className="btn primary" disabled={!valid} onClick={go}>Gem</button></div>
      </div>
    </Modal>
  )
}
