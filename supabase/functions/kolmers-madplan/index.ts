// Kolmers: madplan med opskrifter lavet af Claude.
// Returnerer retter med ingredienser og fremgangsmåde. Appen gemmer selv planen og
// lægger ingredienserne på indkøbslisten (tabellen home_items).
// Kræver secret KOLMERS_ANTHROPIC_API_KEY (egen nøgle, adskilt fra Bronimo/Smartfamilies ANTHROPIC_API_KEY). Loft pr. familie: families.ai_monthly_cap.
import Anthropic from 'npm:@anthropic-ai/sdk@^1.20.0'
import { createClient } from 'npm:@supabase/supabase-js@2'

const cors = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
}
const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...cors, 'Content-Type': 'application/json' } })

const CATEGORIES = ['Frugt og grønt', 'Kød og fisk', 'Mejeri', 'Brød', 'Kolonial', 'Frost', 'Andet']

const dish = {
  type: 'object',
  additionalProperties: false,
  required: ['date', 'dish', 'emoji', 'description', 'minutes', 'ingredients', 'steps'],
  properties: {
    date: { type: 'string' },
    dish: { type: 'string' },
    emoji: { type: 'string' },
    description: { type: 'string' },
    minutes: { type: 'integer' },
    ingredients: {
      type: 'array',
      items: {
        type: 'object',
        additionalProperties: false,
        required: ['name', 'quantity', 'category'],
        properties: { name: { type: 'string' }, quantity: { type: 'string' }, category: { type: 'string', enum: CATEGORIES } },
      },
    },
    steps: { type: 'array', items: { type: 'string' } },
  },
}
const schema = { type: 'object', additionalProperties: false, required: ['days'], properties: { days: { type: 'array', items: dish } } }

const SYSTEM = `Du laver madplaner med opskrifter til en dansk børnefamilie med travle hverdage.
Lav præcis én aftensret for hver af de datoer, du får. Brug almindelige råvarer fra et dansk supermarked.
Hverdagsretter tager højst 40 minutter; weekenden må gerne tage længere. Variér mellem kød, fisk og vegetar, og lav børnevenlig mad.
Respektér altid allergier og familiens ønsker, og gentag ikke retter, der står som "spist for nylig".
description er én kort, venlig sætning. emoji er én emoji, der passer til retten.
ingredients er til det oplyste antal personer med mængder i almindelige enheder (fx "500 g", "1 dåse", "2 stk").
Udelad salt, peber, olie, sukker, mel og vand fra ingredienserne. steps er 3 til 7 korte, klare trin.
Skriv alt på dansk.`

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors })
  if (req.method !== 'POST') return json({ error: 'Metode ikke tilladt' }, 405)

  const auth = req.headers.get('Authorization') ?? ''
  const url = Deno.env.get('SUPABASE_URL')!
  const userClient = createClient(url, Deno.env.get('SUPABASE_ANON_KEY')!, { global: { headers: { Authorization: auth } } })
  const { data: { user } } = await userClient.auth.getUser()
  if (!user) return json({ error: 'Du skal være logget ind' }, 401)

  let body: { familyId?: string; dates?: string[]; wishes?: string; persons?: number; recent?: string[]; prefs?: string } = {}
  try { body = await req.json() } catch { /* tomt */ }

  const admin = createClient(url, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!)
  // Familien appen viser (medlem eller hjælper), ellers brugerens egen familie
  let familyId = ''
  if (body.familyId) {
    const { data: ok } = await userClient.rpc('is_member', { fid: body.familyId })
    if (ok) familyId = body.familyId
  }
  if (!familyId) {
    const { data: member } = await admin.from('family_members').select('family_id').eq('user_id', user.id).maybeSingle()
    if (!member) return json({ error: 'Ingen familie fundet' }, 404)
    familyId = member.family_id as string
  }
  const { data: family } = await admin.from('families').select('household_size, meal_prefs, ai_monthly_cap').eq('id', familyId).single()

  const dates = (body.dates ?? []).filter((d) => /^\d{4}-\d{2}-\d{2}$/.test(d)).slice(0, 7)
  if (!dates.length) return json({ error: 'Ingen datoer' }, 400)

  const { data: ok } = await admin.rpc('claim_ai_use', { fid: familyId, cap: family!.ai_monthly_cap })
  if (!ok) return json({ error: 'I har brugt månedens madforslag. Der kommer nye den 1.' }, 429)

  try {
    const anthropic = new Anthropic({ apiKey: Deno.env.get('KOLMERS_ANTHROPIC_API_KEY') })
    const weekday = (d: string) => new Date(d + 'T12:00:00Z').toLocaleDateString('da-DK', { weekday: 'long', timeZone: 'UTC' })
    const userText = [
      `Datoer: ${dates.map((d) => `${d} (${weekday(d)})`).join(', ')}.`,
      `Antal personer: ${Math.min(Math.max(body.persons ?? family!.household_size ?? 4, 1), 12)}.`,
      family!.meal_prefs ? `Familiens faste ønsker og allergier: ${family!.meal_prefs}` : '',
      body.prefs ? `Familiens faste ønsker og allergier: ${String(body.prefs).slice(0, 400)}` : '',
      body.wishes ? `Ønsker lige nu: ${String(body.wishes).slice(0, 400)}` : '',
      body.recent?.length ? `Spist for nylig: ${body.recent.slice(0, 20).join(', ')}` : '',
    ].filter(Boolean).join('\n')

    const msg = await anthropic.messages.create({
      model: 'claude-haiku-5-5',
      max_tokens: 16000,
      output_config: { effort: 'low', format: { type: 'json_schema', schema } },
      system: SYSTEM,
      messages: [{ role: 'user', content: userText }],
    })
    if (msg.stop_reason === 'refusal') throw new Error('refusal')
    const text = msg.content.find((b) => b.type === 'text')
    if (!text || text.type !== 'text') throw new Error('Tomt svar')
    const out = JSON.parse(text.text) as { days: { date: string }[] }
    console.log(JSON.stringify({ family: familyId, days: dates.length, in: msg.usage.input_tokens, out: msg.usage.output_tokens }))
    return json({ days: out.days.filter((d) => dates.includes(d.date)) })
  } catch (e) {
    console.error(e)
    await admin.rpc('release_ai_use', { fid: familyId })
    return json({ error: 'Madforslaget kunne ikke laves lige nu. Prøv igen om lidt.' }, 502)
  }
})
