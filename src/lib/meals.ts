import { supabase } from './supabase'
import { getAll, put } from './store'
import { addDays, todayIso } from './dates'
import { uid } from './id'
import type { Meal, ShoppingItem } from './types'

export const CATEGORIES = ['Frugt og grønt', 'Kød og fisk', 'Mejeri', 'Brød', 'Kolonial', 'Frost', 'Andet']

export async function suggestMeals(dates: string[], opts: { persons: number; prefs: string; wishes: string; familyId?: string }): Promise<Meal[]> {
  if (!supabase) throw new Error('Ingen forbindelse')
  const recent = getAll('meals').filter((m) => m.date >= addDays(todayIso(), -21)).map((m) => m.dish)
  const { data, error } = await supabase.functions.invoke('kolmers-madplan', { body: { dates, ...opts, recent } })
  if (error) {
    let msg = 'Madforslaget kunne ikke laves lige nu.'
    try { const body = await (error as { context?: Response }).context?.json(); if (body?.error) msg = body.error } catch { /* standard */ }
    throw new Error(msg)
  }
  const days = (data?.days ?? []) as Omit<Meal, 'id' | 'source'>[]
  const meals = days.map((d) => ({ ...d, id: d.date, source: 'ai' as const }))
  meals.forEach((m) => put('meals', m))
  return meals
}

export function addMealToShopping(meal: Meal): number {
  const existing = getAll('shopping').filter((s) => !s.done)
  let n = 0
  for (const ing of meal.ingredients) {
    if (existing.some((s) => s.mealDate === meal.date && s.name.toLowerCase() === ing.name.toLowerCase())) continue
    const item: ShoppingItem = {
      id: uid('i'), name: ing.name, quantity: ing.quantity, category: CATEGORIES.includes(ing.category) ? ing.category : 'Andet',
      done: false, source: 'meal', mealDate: meal.date, createdAt: todayIso(),
    }
    put('shopping', item)
    n++
  }
  return n
}
