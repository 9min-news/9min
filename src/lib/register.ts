import fs from 'fs'
import path from 'path'
import matter from 'gray-matter'
import { loadMetadata, type RegisterRow } from './metadata'

const REGISTER_DIR = path.join(process.cwd(), 'content', 'register')

export const ARTEN = ['Fehlprognose', 'Fehlentscheid', 'Kostenüberschreitung', 'Falschmeldung', 'Regelverstoss'] as const
export const FOLGEN = ['keine', 'intern geprüft', 'Korrektur', 'Rücktritt', 'Gericht', 'Volksentscheid', 'offen'] as const
export const SRF = ['berichtet', 'kaum', 'nicht', 'verharmlost'] as const

export type Eintrag = RegisterRow & {
  id: string
  artikel?: string        // slug of the 9min critique the row comes from
  artikelTitel?: string
}

/** Rows that break the enums or lack a source stop the build: the register only works if every row holds. */
function check(row: Eintrag): Eintrag {
  const where = `Rechenschaft «${row.id}»`
  if (!row.quelle?.startsWith('http')) throw new Error(`${where}: quelle fehlt`)
  if (!/^\d{4}(-\d{2}){0,2}$/.test(row.datum)) throw new Error(`${where}: datum «${row.datum}»`)
  if (!(ARTEN as readonly string[]).includes(row.art)) throw new Error(`${where}: art «${row.art}»`)
  if (!(FOLGEN as readonly string[]).includes(row.folge)) throw new Error(`${where}: folge «${row.folge}»`)
  if (row.srf && !(SRF as readonly string[]).includes(row.srf)) throw new Error(`${where}: srf «${row.srf}»`)
  return row
}

function normalize(data: Record<string, unknown>, id: string): Eintrag {
  return {
    id,
    datum: String(data.datum ?? ''),
    wer: String(data.wer ?? ''),
    was: String(data.was ?? ''),
    art: String(data.art ?? ''),
    kosten_chf: typeof data.kosten_chf === 'number' ? data.kosten_chf : undefined,
    folge: String(data.folge ?? ''),
    folge_detail: data.folge_detail ? String(data.folge_detail) : undefined,
    srf: data.srf ? String(data.srf) : undefined,
    quelle: String(data.quelle ?? ''),
    dossier: data.dossier ? String(data.dossier) : undefined,
  }
}

/** Standalone cases (content/register/*.md) and rows carried by critiques, newest first. */
export function getRegister(): Eintrag[] {
  const standalone = fs.existsSync(REGISTER_DIR)
    ? fs.readdirSync(REGISTER_DIR).filter(f => f.endsWith('.md')).map(f => {
        const { data } = matter(fs.readFileSync(path.join(REGISTER_DIR, f), 'utf-8'))
        return normalize(data, f.replace(/\.md$/, ''))
      })
    : []
  const fromCritiques = loadMetadata()
    .filter(e => e.register)
    .map(e => ({ ...normalize(e.register as unknown as Record<string, unknown>, e.slug), artikel: e.slug, artikelTitel: e.title, dossier: e.register!.dossier ?? (e.dossier || undefined) }))
  return [...standalone, ...fromCritiques].map(check).sort((a, b) => b.datum.localeCompare(a.datum))
}

/** The compounding numbers at the top of the register. */
export function figures(rows: Eintrag[]) {
  const kosten = rows.reduce((s, r) => s + (r.kosten_chf ?? 0), 0)
  const ohne = rows.filter(r => r.folge === 'keine' || r.folge === 'intern geprüft').length
  const ruecktritt = rows.filter(r => r.folge === 'Rücktritt').length
  const seit = rows.length ? rows[rows.length - 1].datum.slice(0, 4) : ''
  return { total: rows.length, kosten, ohne, ruecktritt, seit }
}

/** «1,2 Mrd.» / «115 Mio.» */
export function chf(n: number): string {
  // House style writes «2,5 Mrd.»; de-CH would print «2.5»
  if (n >= 1e9) return `${(n / 1e9).toFixed(1).replace(/\.0$/, '').replace('.', ',')} Mrd.`
  if (n >= 1e6) return `${Math.round(n / 1e6).toLocaleString('de-CH')} Mio.`
  return n.toLocaleString('de-CH')
}
