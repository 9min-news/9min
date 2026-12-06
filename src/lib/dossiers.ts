import fs from 'fs'
import path from 'path'
import matter from 'gray-matter'
import { loadMetadata, type MetadataEntry } from './metadata'

const DOSSIER_DIR = path.join(process.cwd(), 'content', 'dossiers')

/** A dated event outside 9min (vote, decision, ruling) that anchors a dossier's timeline. */
export interface Ereignis {
  datum: string
  was: string
  quelle: string
}

export interface Dossier {
  slug: string
  title: string
  frage: string
  status: 'offen' | 'geschlossen'
  ereignisse: Ereignis[]
  content: string
  beitraege: MetadataEntry[]   // the critiques tagged with this dossier, newest first
  seit: string                 // date of the first critique
  zuletzt: string              // date of the newest critique
}

/** One step on the Zeitachse: a 9min critique or an outside event. */
export type Station =
  | { kind: 'beitrag'; datum: string; entry: MetadataEntry }
  | { kind: 'ereignis'; datum: string; ereignis: Ereignis }

function parse(slug: string, metadata: MetadataEntry[]): Dossier | undefined {
  const filePath = path.join(DOSSIER_DIR, `${slug}.md`)
  if (!/^[a-z0-9-]+$/.test(slug) || !fs.existsSync(filePath)) return undefined
  const { data, content } = matter(fs.readFileSync(filePath, 'utf-8'))
  const beitraege = metadata
    .filter(e => e.dossier === slug)
    .sort((a, b) => b.date.localeCompare(a.date))
  return {
    slug,
    title: String(data.title ?? slug),
    frage: String(data.frage ?? ''),
    status: data.status === 'geschlossen' ? 'geschlossen' : 'offen',
    ereignisse: Array.isArray(data.ereignisse)
      ? (data.ereignisse as Ereignis[]).map(e => ({ datum: String(e.datum), was: String(e.was), quelle: String(e.quelle ?? '') }))
      : [],
    content,
    beitraege,
    seit: beitraege[beitraege.length - 1]?.date ?? '',
    zuletzt: beitraege[0]?.date ?? '',
  }
}

/** All dossiers, most recently active first. */
export function getAllDossiers(): Dossier[] {
  if (!fs.existsSync(DOSSIER_DIR)) return []
  const metadata = loadMetadata()
  return fs.readdirSync(DOSSIER_DIR)
    .filter(f => f.endsWith('.md'))
    .map(f => parse(f.replace(/\.md$/, ''), metadata)!)
    .sort((a, b) => b.zuletzt.localeCompare(a.zuletzt) || b.beitraege.length - a.beitraege.length)
}

export function getDossier(slug: string): Dossier | undefined {
  return parse(slug, loadMetadata())
}

/** Critiques and events merged into one timeline, newest first. */
export function zeitachse(d: Dossier): Station[] {
  const stations: Station[] = [
    ...d.beitraege.map(entry => ({ kind: 'beitrag' as const, datum: entry.date, entry })),
    ...d.ereignisse.map(ereignis => ({ kind: 'ereignis' as const, datum: ereignis.datum, ereignis })),
  ]
  return stations.sort((a, b) => b.datum.localeCompare(a.datum))
}

/** For the line on an article page: title and size of the article's dossier. */
export function dossierIndex(): Record<string, { title: string; count: number; seit: string }> {
  return Object.fromEntries(getAllDossiers().map(d => [d.slug, { title: d.title, count: d.beitraege.length, seit: d.seit }]))
}
