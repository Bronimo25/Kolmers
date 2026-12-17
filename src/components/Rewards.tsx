// Visning af stjerner, streaks, badges, belønninger og familiemål på Rutiner-fanen.
import { useState } from 'react'
import { usePeople, useSettings, useToday } from '../lib/hooks'
import { put, useCollection } from '../lib/store'
import { withAdult } from '../lib/lock'
import { shortDate } from '../lib/dates'
import { badgesOf, exchange, familyProgress, giveStars, goalOf, isPlaying, redeem, rewardsFor, statsOf, undoTx } from '../lib/rewards'
import type { Person } from '../lib/types'
import { Avatar, Confetti, Modal, toast } from './ui'

/** Dansk ejefald: Andreas' og Antons */
const gen = (name: string) => (/[sxz]$/i.test(name) ? `${name}'` : `${name}s`)

function useRewardData() {
  // Genberegn når noget af det, der indgår, ændrer sig
  useCollection('checks'); useCollection('stars'); useCollection('rewards'); useCollection('badges'); useCollection('family_goals'); useCollection('routines')
}

export function ScoreStrip() {
  useRewardData()
  useToday()
  const rs = useSettings().rewards
  const people = usePeople()
  const kids = people.filter((p) => isPlaying(p, rs) && p.role === 'child')
  const [badgesFor, setBadgesFor] = useState<Person | null>(null)
  const [shopFor, setShopFor] = useState<Person | null>(null)
  if (rs.mode === 'off' || kids.length === 0) return null
  return (
    <>
      {rs.mode === 'stars' && rs.familyGoalOn && <FamilyGoalBar people={people} />}
      <div className="score-strip">
        {kids.map((p) => {
          const st = statsOf(p.id)
          const badges = badgesOf(p.id, st, rs).filter((b) => b.got)
          const goal = rs.mode === 'stars' ? goalOf(p) : null
          const every = rs.streakEvery
          const toNext = every > 0 ? every - (st.streak % every) : 0
          const streakTxt = st.streak
            ? `${st.streak} ${st.streak === 1 ? 'dag' : 'dage'} i træk${rs.mode === 'stars' && rs.streakBonus > 0 && every > 0 ? ` · ${toNext} ${toNext === 1 ? 'dag' : 'dage'} til +${rs.streakBonus} ⭐` : ''}`
            : 'Klar alle rutiner i dag og start en streak'
          return (
            <div key={p.id} className="score-card" style={{ ['--c' as string]: p.color }}>
              <div className="score-top">
                <Avatar person={p} size={40} />
                <span className="score-name">{p.name}</span>
                {rs.mode === 'stars' && <span className="score-big">⭐ {st.balance}</span>}
              </div>
              <div className={`score-streak ${st.streak ? '' : 'cold'}`}>🔥 {streakTxt}</div>
              {goal && (
                <button className={`score-goal ${st.balance >= goal.cost ? 'ready' : ''}`} onClick={() => setShopFor(p)}>
                  <div className="row between"><span>{p.rewardGoalId === goal.id ? '🎯 Sparemål' : '🎯 Næste'}: {goal.emoji} {goal.title}</span><span>{Math.min(st.balance, goal.cost)}/{goal.cost}</span></div>
                  <div className="progress" style={{ ['--c' as string]: p.color }}><div style={{ width: `${Math.min(100, (st.balance / goal.cost) * 100)}%` }} /></div>
                </button>
              )}
              <div className="score-actions">
                <button className="btn" onClick={() => setBadgesFor(p)}>🏅 {badges.length} {badges.length === 1 ? 'badge' : 'badges'}</button>
                {rs.mode === 'stars' && <button className="btn" onClick={() => setShopFor(p)}>🎁 Belønninger</button>}
              </div>
              {badges.length > 0 && <div className="badge-row" title="Seneste badges">{badges.slice(-6).map((b) => <span key={b.key} title={b.title}>{b.emoji}</span>)}</div>}
            </div>
          )
        })}
      </div>
      {badgesFor && <BadgesModal person={badgesFor} onClose={() => setBadgesFor(null)} />}
      {shopFor && <RewardsModal person={shopFor} onClose={() => setShopFor(null)} />}
    </>
  )
}

function FamilyGoalBar({ people }: { people: Person[] }) {
  const [party, setParty] = useState(false)
  const fp = familyProgress(people)
  if (!fp || fp.goal.doneAt) {
    return fp?.goal.doneAt
      ? <div className="family-goal small muted">👨‍👩‍👧‍👦 {fp.goal.emoji} {fp.goal.title} er klaret! Start et nyt familiemål under Indstillinger.</div>
      : null
  }
  const { goal, total, ready } = fp
  const done = () => withAdult(() => {
    put('family_goals', { ...goal, doneAt: new Date().toISOString() })
    setParty(true); setTimeout(() => setParty(false), 2500)
    toast(`🎉 ${goal.emoji} ${goal.title}! Godt klaret alle sammen!`)
  })
  return (
    <div className={`family-goal ${ready ? 'ready' : ''}`} style={{ position: 'relative' }}>
      <div className="row between wrap gap">
        <strong>👨‍👩‍👧‍👦 Familiemål: {goal.emoji} {goal.title}</strong>
        <span className="row gap">
          <span className="score-big">{Math.min(total, goal.target)}/{goal.target} ⭐</span>
          {ready && <button className="btn primary" onClick={done}>🎉 Vi klarede det!</button>}
        </span>
      </div>
      <div className="progress"><div style={{ width: `${Math.min(100, (total / goal.target) * 100)}%` }} /></div>
      <Confetti show={party} />
    </div>
  )
}

export function BadgesModal({ person, onClose }: { person: Person; onClose: () => void }) {
  useRewardData()
  const list = badgesOf(person.id)
  const got = list.filter((b) => b.got)
  const locked = list.filter((b) => !b.got)
  return (
    <Modal title={`🏅 ${gen(person.name)} badges`} onClose={onClose} wide>
      {got.length === 0 && <p className="muted">Ingen badges endnu. Kryds det første punkt af, så kommer det første!</p>}
      <div className="badge-grid">
        {got.map((b) => <div key={b.key} className={`badge ${b.tier}`}><span className="bd-emoji">{b.emoji}</span><span>{b.title}</span></div>)}
      </div>
      {locked.length > 0 && <h3>Næste badges</h3>}
      <div className="badge-grid">
        {locked.map((b) => <div key={b.key} className="badge locked"><span className="bd-emoji">{b.emoji}</span><span>{b.title}</span><span className="bd-prog">{b.have}/{b.need}</span></div>)}
      </div>
    </Modal>
  )
}

export function RewardsModal({ person, onClose }: { person: Person; onClose: () => void }) {
  useRewardData()
  useCollection('people')
  const rs = useSettings().rewards
  const st = statsOf(person.id)
  const rewards = rewardsFor(person.id)
  const tx = useCollection('stars').filter((t) => t.personId === person.id).sort((a, b) => b.createdAt.localeCompare(a.createdAt)).slice(0, 12)
  const [give, setGive] = useState(5)
  const [note, setNote] = useState('')
  const [packs, setPacks] = useState(1)
  const [party, setParty] = useState(false)
  const setGoal = (id: string | null) => put('people', { ...person, rewardGoalId: id })
  const takeReward = (r: typeof rewards[number]) => withAdult(() => {
    redeem(person.id, r)
    setParty(true); setTimeout(() => setParty(false), 2200)
    toast(`🎁 ${person.name} fik ${r.emoji} ${r.title}!`)
  })
  const maxPacks = rs.exchange ? Math.floor(st.balance / rs.exchange.stars) : 0
  return (
    <Modal title={`🎁 ${person.name} · ⭐ ${st.balance}`} onClose={onClose} wide>
      {rewards.length === 0 && <p className="muted">Der er ingen belønninger endnu. En voksen kan lave dem under Indstillinger → Stjerner og belønninger.</p>}
      <div className="reward-list">
        {rewards.map((r) => {
          const chosen = person.rewardGoalId === r.id
          return (
            <div key={r.id} className={`reward-row ${chosen ? 'goal' : ''}`}>
              <span className="r-emoji">{r.emoji}</span>
              <span className="r-title">{r.title}{chosen ? ' 🎯' : ''}</span>
              <span className="r-cost">{r.cost} ⭐</span>
              <button className="btn ghost" onClick={() => setGoal(chosen ? null : r.id)}>{chosen ? 'Fjern mål' : '🎯 Spar op'}</button>
              <button className="btn primary" disabled={st.balance < r.cost} onClick={() => takeReward(r)}>Indløs</button>
            </div>
          )
        })}
      </div>
      <p className="muted small">Indløsning kræver en voksen{rewards.length ? '. Med 🎯 vælger barnet, hvad det sparer op til.' : '.'}</p>

      {rs.exchange && (
        <>
          <h3>💰 Veksl til lommepenge</h3>
          <p className="small muted">{rs.exchange.stars} ⭐ = {rs.exchange.kr} kr. Pengene lægges i pungen under Lommepenge.</p>
          <div className="row gap wrap">
            <input type="number" min={1} max={Math.max(1, maxPacks)} value={packs} onChange={(e) => setPacks(Math.max(1, +e.target.value))} style={{ width: 80 }} aria-label="Antal" />
            <span>× {rs.exchange.stars} ⭐ = <strong>{packs * rs.exchange.kr} kr.</strong></span>
            <button className="btn" disabled={packs > maxPacks} onClick={() => withAdult(() => { exchange(person.id, packs); toast(`💰 ${packs * rs.exchange!.kr} kr. lagt i ${gen(person.name)} pung`) })}>Veksl</button>
          </div>
        </>
      )}

      <h3>✋ Giv eller tag stjerner</h3>
      <div className="row gap wrap">
        <input type="number" value={give} onChange={(e) => setGive(+e.target.value)} style={{ width: 80 }} aria-label="Stjerner" />
        <input className="grow" placeholder="Fx Hjalp med opvasken" value={note} onChange={(e) => setNote(e.target.value)} />
        <button className="btn" disabled={!give} onClick={() => withAdult(() => { giveStars(person.id, give, note.trim() || (give > 0 ? 'Ekstra stjerner' : 'Trukket fra')); setNote(''); toast(`${give > 0 ? '+' : ''}${give} ⭐ til ${person.name}`) })}>Gem</button>
      </div>

      {tx.length > 0 && (
        <>
          <h3>Seneste</h3>
          <ul className="tx-list">
            {tx.map((t) => (
              <li key={t.id}>
                <span className="muted">{shortDate(t.date)}</span>
                <span className="grow">{t.note}</span>
                <strong>{t.stars > 0 ? '+' : ''}{t.stars} ⭐</strong>
                {(t.kind === 'manual' || t.kind === 'redeem') && <button className="icon-btn tiny" aria-label="Fortryd" onClick={() => withAdult(() => undoTx(t.id))}>✕</button>}
              </li>
            ))}
          </ul>
          <p className="muted small">Punkterne fra rutinerne tæller med i saldoen, men vises ikke her.</p>
        </>
      )}
      <Confetti show={party} />
    </Modal>
  )
}
