import { Scene } from './Scene'
import { addDays, cap, dayPart, longDate, seasonOf, weekNumber, WEEKDAYS, weekdayIndex, type Season } from '../lib/dates'
import { useNow } from '../lib/hooks'
import { clothingTip, describe, useWeather } from '../lib/weather'

const SEASON_EMOJI: Record<Season, string> = { vinter: '❄️', forår: '🌷', sommer: '☀️', efterår: '🍂' }
// Hver ugedag har sin egen farve, så børnene kan genkende dagen
export const DAY_COLORS = ['#c8553d', '#3d8a7a', '#6b7fd7', '#b8607e', '#e2a93b', '#5a9a4a', '#8a6fb8']

export function DayHeader({ date, compact }: { date: string; compact?: boolean }) {
  const now = useNow(30000)
  const weather = useWeather()
  const season = seasonOf(date)
  const part = dayPart(now.getHours() * 60 + now.getMinutes())
  const dow = weekdayIndex(date)
  const clock = now.toLocaleTimeString('da-DK', { hour: '2-digit', minute: '2-digit' })
  const w = weather ? describe(weather.code) : null
  return (
    <header className={`day-header ${compact ? 'compact' : ''} part-${part}`}>
      <Scene season={season} part={part} />
      <div className="day-header-text">
        <div className="day-kicker">I dag er det</div>
        <div className="day-name" style={{ color: DAY_COLORS[dow] }}>{cap(WEEKDAYS[dow])}</div>
        <div className="day-date">{longDate(date)}</div>
        {!compact && (
          <div className="day-yt">
            I går var det {WEEKDAYS[weekdayIndex(addDays(date, -1))]} · I morgen bliver det {WEEKDAYS[weekdayIndex(addDays(date, 1))]}
          </div>
        )}
        <div className="day-chips">
          <span className="pill">{SEASON_EMOJI[season]} {cap(season)}</span>
          <span className="pill">Uge {weekNumber(date)}</span>
          {w && weather && <span className="pill">{w.emoji} {weather.temp}° <span className="muted-inline">({weather.min}°/{weather.max}°)</span></span>}
        </div>
        {!compact && weather && <div className="day-tip">{clothingTip(weather)}</div>}
      </div>
      <div className="day-clock">{clock}</div>
    </header>
  )
}
