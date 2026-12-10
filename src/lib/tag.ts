import fs from 'fs'
import path from 'path'
import matter from 'gray-matter'

// «Der Tag»: the daily Swiss briefing. One file per day, content/tag/<YYYY-MM-DD>.md, written by the
// vault (`run tag build` + `export`). The stories live in the frontmatter; the body is a machine note.

export interface Link {
  source: string
  link: string
  abo?: boolean         // paywalled outlet (tag.yaml paywall)
}

export interface Meldung {
  headline: string
  link: string
  source: string
  abo?: boolean
  text?: string
  text_source?: string
  kontext?: string
  kontext_source?: string
  auch?: Link[]
  srf_fehlt?: boolean   // ≥4 outlets, no SRF feed headline and no srf.ch search hit (checked by hand)
}

export interface Rubrik {
  key: string
  title: string
  meldungen: Meldung[]
}

export interface Ausgabe {
  datum: string        // 2026-12-09
  built: string
  rubriken: Rubrik[]
  anzahl: number
}

const DIR = path.join(process.cwd(), 'content', 'tag')
const ID = /^\d{4}-\d{2}-\d{2}$/

export function ausgabeIds(): string[] {
  if (!fs.existsSync(DIR)) return []
  return fs.readdirSync(DIR)
    .filter(f => ID.test(f.replace(/\.md$/, '')) && f.endsWith('.md'))
    .map(f => f.replace(/\.md$/, ''))
    .sort()
    .reverse()
}

export function getAusgabe(datum: string): Ausgabe | null {
  const f = path.join(DIR, `${datum}.md`)
  if (!ID.test(datum) || !fs.existsSync(f)) return null
  const d = matter(fs.readFileSync(f, 'utf8')).data as Record<string, unknown>
  const sections = (d.sections as { key: string; title: string }[] | undefined) ?? []
  const rubriken = sections
    .map(s => ({ key: s.key, title: s.title, meldungen: (d[s.key] as Meldung[] | undefined) ?? [] }))
    .filter(r => r.meldungen.length > 0)
  return {
    datum,
    built: String(d.built ?? ''),
    rubriken,
    anzahl: rubriken.reduce((n, r) => n + r.meldungen.length, 0),
  }
}

export function latestAusgabe(): Ausgabe | null {
  const [id] = ausgabeIds()
  return id ? getAusgabe(id) : null
}

/** «Mittwoch, 9. Dezember 2026» */
export function ausgabeDatum(datum: string): string {
  return new Date(`${datum}T12:00:00Z`).toLocaleDateString('de-CH', {
    weekday: 'long', day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC',
  })
}
