// Vejret fra Open-Meteo (gratis, ingen nøgle). Slås til ved at vælge by under Indstillinger.
import { useEffect, useState } from 'react'
import { useSettings } from './hooks'

export interface Weather { temp: number; code: number; max: number; min: number; rain: number }

const CODES: [number[], string, string][] = [
  [[0], '☀️', 'Sol'],
  [[1, 2], '🌤️', 'Let skyet'],
  [[3], '☁️', 'Overskyet'],
  [[45, 48], '🌫️', 'Tåge'],
  [[51, 53, 55, 56, 57], '🌦️', 'Støvregn'],
  [[61, 63, 65, 66, 67, 80, 81, 82], '🌧️', 'Regn'],
  [[71, 73, 75, 77, 85, 86], '🌨️', 'Sne'],
  [[95, 96, 99], '⛈️', 'Torden'],
]

export function describe(code: number): { emoji: string; text: string } {
  const hit = CODES.find(([c]) => c.includes(code))
  return hit ? { emoji: hit[1], text: hit[2] } : { emoji: '🌡️', text: '' }
}

export function clothingTip(w: Weather): string {
  if ([71, 73, 75, 77, 85, 86].includes(w.code)) return 'Flyverdragt, hue og vanter ❄️'
  if (w.rain >= 50) return 'Husk regntøj og gummistøvler ☔'
  if (w.max <= 5) return 'Husk hue og vanter 🧤'
  if (w.max <= 12) return 'Tag en varm jakke på 🧥'
  if (w.max >= 22) return 'Husk solcreme og drikkedunk 🧴'
  return 'Jakke og gode sko 👟'
}

let cache: { key: string; at: number; data: Weather } | null = null

export function useWeather(): Weather | null {
  const { weatherPlace } = useSettings()
  const [w, setW] = useState<Weather | null>(null)
  useEffect(() => {
    if (!weatherPlace) { setW(null); return }
    const key = `${weatherPlace.lat},${weatherPlace.lon}`
    const load = () => {
      if (cache && cache.key === key && Date.now() - cache.at < 30 * 60000) { setW(cache.data); return }
      fetch(`https://api.open-meteo.com/v1/forecast?latitude=${weatherPlace.lat}&longitude=${weatherPlace.lon}&current=temperature_2m,weather_code&daily=temperature_2m_max,temperature_2m_min,precipitation_probability_max&timezone=Europe%2FCopenhagen&forecast_days=1`)
        .then((r) => r.json())
        .then((d) => {
          const data: Weather = {
            temp: Math.round(d.current.temperature_2m), code: d.current.weather_code,
            max: Math.round(d.daily.temperature_2m_max[0]), min: Math.round(d.daily.temperature_2m_min[0]),
            rain: d.daily.precipitation_probability_max[0] ?? 0,
          }
          cache = { key, at: Date.now(), data }
          setW(data)
        })
        .catch(() => { /* intet vejr uden net */ })
    }
    load()
    const t = setInterval(load, 30 * 60000)
    return () => clearInterval(t)
  }, [weatherPlace])
  return w
}

export async function searchPlace(q: string): Promise<{ name: string; lat: number; lon: number }[]> {
  const r = await fetch(`https://geocoding-api.open-meteo.com/v1/search?name=${encodeURIComponent(q)}&count=5&language=da&countryCode=DK`)
  const d = await r.json()
  return (d.results ?? []).map((x: { name: string; admin1?: string; latitude: number; longitude: number }) => ({
    name: x.admin1 ? `${x.name}, ${x.admin1}` : x.name, lat: x.latitude, lon: x.longitude,
  }))
}
