// Vedhæftede billeder og pdf'er på kalenderaftaler.
// Filerne ligger i den private Supabase-bucket `kolmers-files` under `<familyId>/...`, og kun
// familien (og hjælpere) kan se dem. Aftalen gemmer kun en reference (Attachment) i home_items.
import { useEffect, useState } from 'react'
import { supabase } from './supabase'
import { uid } from './id'
import { getAll, put } from './store'
import { todayIso } from './dates'
import type { Attachment, Person, Todo } from './types'

const BUCKET = 'kolmers-files'
export const MAX_PDF_BYTES = 10 * 1024 * 1024
/** Længste side på nedskalerede billeder. Giver typisk 0,3-1,5 MB og kan stadig læses i fuld størrelse. */
const MAX_SIDE = 2200
const TARGET_BYTES = 1.8 * 1024 * 1024

export const ACCEPT = 'image/*,application/pdf'

export function isImage(a: Pick<Attachment, 'mime'>): boolean { return a.mime.startsWith('image/') }

export function formatSize(bytes: number): string {
  if (bytes < 1024 * 1024) return `${Math.max(1, Math.round(bytes / 1024))} kB`
  return `${(bytes / 1024 / 1024).toFixed(1).replace('.', ',')} MB`
}

function loadImage(file: Blob): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file)
    const img = new Image()
    img.onload = () => { URL.revokeObjectURL(url); resolve(img) }
    img.onerror = () => { URL.revokeObjectURL(url); reject(new Error('Billedet kan ikke åbnes. Prøv et JPG- eller PNG-billede.')) }
    img.src = url
  })
}

function toBlob(canvas: HTMLCanvasElement, quality: number): Promise<Blob> {
  return new Promise((resolve, reject) => canvas.toBlob((b) => (b ? resolve(b) : reject(new Error('Billedet kunne ikke gemmes'))), 'image/jpeg', quality))
}

/** Nedskaler et foto til JPEG på højst ca. 2 MB. Mindre billeder genkodes også, så EXIF-rotation og HEIC håndteres. */
export async function shrinkImage(file: Blob): Promise<Blob> {
  const img = await loadImage(file)
  let scale = Math.min(1, MAX_SIDE / Math.max(img.naturalWidth, img.naturalHeight))
  let quality = 0.82
  for (let i = 0; i < 6; i++) {
    const canvas = document.createElement('canvas')
    canvas.width = Math.max(1, Math.round(img.naturalWidth * scale))
    canvas.height = Math.max(1, Math.round(img.naturalHeight * scale))
    const ctx = canvas.getContext('2d')!
    ctx.fillStyle = '#fff'
    ctx.fillRect(0, 0, canvas.width, canvas.height)
    ctx.drawImage(img, 0, 0, canvas.width, canvas.height)
    const blob = await toBlob(canvas, quality)
    if (blob.size <= TARGET_BYTES || i === 5) return blob
    if (quality > 0.65) quality -= 0.1
    else scale *= 0.8
  }
  throw new Error('Billedet kunne ikke gøres mindre')
}

/** Upload en fil (billede nedskaleres, pdf sendes som den er) og returnér referencen */
export async function uploadAttachment(familyId: string, file: File): Promise<Attachment> {
  if (!supabase) throw new Error('Ingen forbindelse')
  const pdf = file.type === 'application/pdf' || /\.pdf$/i.test(file.name)
  if (!pdf && !file.type.startsWith('image/') && !/\.(heic|heif|jpe?g|png|webp|gif)$/i.test(file.name)) {
    throw new Error('Kun billeder og pdf kan vedhæftes')
  }
  const id = uid('f')
  let body: Blob = file
  let mime = 'application/pdf'
  let ext = 'pdf'
  if (pdf) {
    if (file.size > MAX_PDF_BYTES) throw new Error('Pdf\'en er for stor (højst 10 MB)')
  } else {
    body = await shrinkImage(file)
    mime = 'image/jpeg'
    ext = 'jpg'
  }
  const path = `${familyId}/${id}.${ext}`
  const { error } = await supabase.storage.from(BUCKET).upload(path, body, { contentType: mime, upsert: false })
  if (error) throw new Error(error.message)
  const base = file.name.replace(/\.[^.]+$/, '') || (pdf ? 'Dokument' : 'Billede')
  return { id, path, name: `${base}.${ext}`, mime, size: body.size, addedAt: new Date().toISOString() }
}

export async function deleteFiles(paths: string[]) {
  if (!supabase || !paths.length) return
  const { error } = await supabase.storage.from(BUCKET).remove(paths)
  if (error) console.warn('Kunne ikke slette filer', error)
}

const urlCache = new Map<string, { url: string; until: number }>()

/** Midlertidigt link (1 time) til at vise en privat fil */
export async function fileUrl(path: string): Promise<string> {
  const hit = urlCache.get(path)
  if (hit && hit.until > Date.now()) return hit.url
  if (!supabase) throw new Error('Ingen forbindelse')
  const { data, error } = await supabase.storage.from(BUCKET).createSignedUrl(path, 3600)
  if (error || !data) throw new Error(error?.message ?? 'Filen blev ikke fundet')
  urlCache.set(path, { url: data.signedUrl, until: Date.now() + 50 * 60 * 1000 })
  return data.signedUrl
}

export function useFileUrl(path: string | null): string | null {
  const [url, setUrl] = useState<string | null>(() => (path ? urlCache.get(path)?.url ?? null : null))
  useEffect(() => {
    let alive = true
    if (!path) { setUrl(null); return }
    fileUrl(path).then((u) => { if (alive) setUrl(u) }).catch(() => { if (alive) setUrl(null) })
    return () => { alive = false }
  }, [path])
  return url
}

// ---------- "Læs for mig" ----------

export interface DocTodo { title: string; emoji: string; due: string }

export interface DocReading {
  readable: boolean
  title: string
  emoji: string
  date: string
  start: string
  end: string
  note: string
  who: string[]
  todos: DocTodo[]
}

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/
const TIME_RE = /^([01]\d|2[0-3]):[0-5]\d$/

/** Claude læser filen og foreslår note, tid og to do'er. Intet gemmes. */
export async function readDocument(familyId: string, path: string, people: Person[], context = ''): Promise<DocReading> {
  if (!supabase) throw new Error('Ingen forbindelse')
  const { data, error } = await supabase.functions.invoke('kolmers-laes', {
    body: { familyId, path, today: todayIso(), people: people.map((p) => p.name), context },
  })
  if (error) {
    let msg = 'Dokumentet kunne ikke læses lige nu.'
    try { const b = await (error as { context?: Response }).context?.json(); if (b?.error) msg = b.error } catch { /* standard */ }
    throw new Error(msg)
  }
  const r = data as Partial<DocReading>
  const str = (v: unknown, max = 400) => (typeof v === 'string' ? v.trim().slice(0, max) : '')
  return {
    readable: r.readable !== false,
    title: str(r.title, 80),
    emoji: str(r.emoji, 8),
    date: DATE_RE.test(str(r.date)) ? str(r.date) : '',
    start: TIME_RE.test(str(r.start)) ? str(r.start) : '',
    end: TIME_RE.test(str(r.end)) ? str(r.end) : '',
    note: str(r.note, 600),
    who: Array.isArray(r.who) ? r.who.map((w) => str(w, 40)).filter(Boolean) : [],
    todos: Array.isArray(r.todos)
      ? r.todos.slice(0, 6).map((t) => ({ title: str(t?.title, 100), emoji: str(t?.emoji, 8), due: DATE_RE.test(str(t?.due)) ? str(t?.due) : '' })).filter((t) => t.title)
      : [],
  }
}

/** Navne fra Claude → person-id'er i familien */
export function matchPeople(names: string[], people: Person[]): string[] {
  const lower = names.map((n) => n.toLowerCase())
  return people.filter((p) => lower.some((n) => n === p.name.toLowerCase() || n.split(/\s+/)[0] === p.name.toLowerCase())).map((p) => p.id)
}

/** Læg de valgte forslag på to do-listen (springer dem over, der allerede står der) */
export function addSuggestedTodos(todos: DocTodo[], personId: string | null = null): number {
  const open = getAll('todos').filter((t) => !t.done).map((t) => t.title.toLowerCase())
  let n = 0
  for (const s of todos) {
    if (open.includes(s.title.toLowerCase())) continue
    const todo: Todo = {
      id: uid('t'), title: s.title, emoji: s.emoji || '📝', personId, due: s.due || null, repeat: 'none', done: false, createdAt: todayIso(),
    }
    put('todos', todo)
    n++
  }
  return n
}
