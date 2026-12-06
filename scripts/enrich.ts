/**
 * Deep enrichment of medienkritik articles using Venice.ai API
 *
 * Usage:
 *   VENICE_INFERENCE_KEY=xxx npx tsx scripts/enrich.ts              # new only
 *   VENICE_INFERENCE_KEY=xxx npx tsx scripts/enrich.ts --force      # re-enrich all
 *   VENICE_INFERENCE_KEY=xxx npx tsx scripts/enrich.ts --slug foo --slug bar  # specific slugs
 *   VENICE_INFERENCE_KEY=xxx npx tsx scripts/enrich.ts --muster      # link new articles to content/muster
 *     (--no-llm: literal names only, free · --limit N: at most N model calls · --dry-run: print, write nothing)
 *   VENICE_INFERENCE_KEY=xxx npx tsx scripts/enrich.ts --dossier     # link new articles to content/dossiers
 *     (same options; one model call per article, «keins» when no running story fits)
 *
 * After publishing: run plain enrich (new only), then --muster (new only; ~$0.0001 per article).
 *
 * Idempotent: skips files that already have `kritik_schwere` in frontmatter (unless --force).
 * After all files, aggregates to src/data/metadata.json.
 */

import fs from 'fs'
import path from 'path'
import matter from 'gray-matter'

const CONTENT_DIR = path.join(process.cwd(), 'content', 'medienkritik')
const META_OUT = path.join(process.cwd(), 'src', 'data', 'metadata.json')
const API_KEY = process.env.VENICE_INFERENCE_KEY
const VENICE_BASE = 'https://api.venice.ai/api/v1'
const MODEL = 'zai-org-glm-5-2'
const RATE_LIMIT_MS = 1000

const FORCE = process.argv.includes('--force')
const AGGREGATE_ONLY = process.argv.includes('--aggregate-only')
const MUSTER_MODE = process.argv.includes('--muster')
const DOSSIER_MODE = process.argv.includes('--dossier')
const DRY_RUN = process.argv.includes('--dry-run')
const NO_LLM = process.argv.includes('--no-llm')
const LIMIT = (() => {
  const i = process.argv.indexOf('--limit')
  return i >= 0 ? Number(process.argv[i + 1]) : Infinity
})()
const MUSTER_DIR = path.join(process.cwd(), 'content', 'muster')
const DOSSIER_DIR = path.join(process.cwd(), 'content', 'dossiers')
const MUSTER_MODEL = 'claude-haiku-5-5'   // public article text; cheap with thinking disabled
const DOSSIER_MODEL = 'claude-sonnet-5-5'   // haiku without thinking guessed (glaciers → Zuwanderung); topic needs judgment
const SLUG_ARGS: string[] = []
for (let i = 0; i < process.argv.length; i++) {
  if (process.argv[i] === '--slug' && process.argv[i + 1]) {
    SLUG_ARGS.push(process.argv[i + 1])
    i++
  }
}

// ---------------------------------------------------------------------------
// Taxonomies
// ---------------------------------------------------------------------------

const TAXONOMY = [
  'SRF/SRG',
  'Billag/Gebühren',
  'Abstimmungen',
  'SNB/Geldpolitik',
  'Wirtschaft',
  'Gesellschaft',
  'Demokratie',
  'Medienrecht',
  'EU/Aussenpolitik',
  'Migration',
  'Klima/Energie',
  'Zensur/Meinungsfreiheit',
  'Sicherheitspolitik',
]

const KRITIK_TYPEN = [
  'Auslassung',
  'Framing',
  'Fehlinformation',
  'Selektion',
  'Kontextmangel',
  'Interessenkonflikt',
  'Einordnungsfehler',
  'Behördenpropaganda',
  'Asymmetrie',
  'Quotenfüllung',
  'Autoritätsargument',
  'False Equivalence',
]

const QUELLE_FORMATE = ['Broadcast', 'Online-Artikel', 'Print', 'Podcast'] as const

// ---------------------------------------------------------------------------
// Types
// ---------------------------------------------------------------------------

interface EnrichResult {
  categories: string[]
  themen: string[]
  tags: string[]
  kritisiertes_medium: string
  kritisierter_beitrag: string
  kritisierter_autor: string
  kritik_typ: string[]
  personen: string[]
  institutionen: string[]
  gesetze_vorlagen: string[]
  these: string
  zusammenfassung: string
  // New fields
  quelle_datum: string
  quelle_format: string
  quelle_sendung: string
  quelle_redaktion: string
  kritik_schwere: number
  muster_id: string
}

interface MetadataEntry {
  slug: string
  title: string
  date: string
  type: string
  coverImage: string
  tweetId: string
  readingTime: number
  categories: string[]
  themen: string[]
  tags: string[]
  kritisiertes_medium: string
  kritisierter_beitrag: string
  kritisierter_autor: string
  kritik_typ: string[]
  personen: string[]
  institutionen: string[]
  gesetze_vorlagen: string[]
  these: string
  zusammenfassung: string
  // New fields
  quelle_datum: string
  quelle_format: string
  quelle_sendung: string
  quelle_redaktion: string
  kritik_schwere: number
  muster_id: string
  dossier: string
  gesamt: number | null
  register: Record<string, unknown> | null
}

// ---------------------------------------------------------------------------
// Venice.ai call
// ---------------------------------------------------------------------------

async function enrich(title: string, body: string): Promise<EnrichResult> {
  const systemPrompt = `Du bist Analyst für Schweizer Medienkritik. Analysiere diesen Artikel von 9min.ch.
9min's Methode: empirische Disziplin, Trennung von Fakten und Narrativen, Adressierbarkeit von Verantwortung.

Antworte NUR mit validem JSON ohne Erklärung oder Markdown-Codeblock, exakt dieses Schema:
{
  "categories": string[],
  "themen": string[],
  "tags": string[],
  "kritisiertes_medium": string,
  "kritisierter_beitrag": string,
  "kritisierter_autor": string,
  "kritik_typ": string[],
  "personen": string[],
  "institutionen": string[],
  "gesetze_vorlagen": string[],
  "these": string,
  "zusammenfassung": string,
  "quelle_datum": string,
  "quelle_format": string,
  "quelle_sendung": string,
  "quelle_redaktion": string,
  "kritik_schwere": number,
  "muster_id": string
}

Regeln:
- categories: 1–3 Werte aus TAXONOMY
- themen: 2–5 präzise Themen auf Deutsch
- tags: 3–8 deutsche Stichworte
- kritisiertes_medium: IMMER AUSFÜLLEN. Identifiziere die primäre Quelle, die kritisiert oder analysiert wird:
  * Traditionelle Medien: exakter Name, z.B. "SRF News", "SRF Tagesschau", "Tages-Anzeiger", "NZZ"
  * Behörden/Regierung: z.B. "Bundesrat", "Bund", "EDA", "BAG", "EJPD", "BFM", "SNB", "SECO"
  * Internationale Institutionen: z.B. "EU-Rat", "EU-Kommission", "OSZE", "WHO", "IWF"
  * Politische Akteure: z.B. "SVP", "SP", "Parlament" — wenn deren Kommunikation analysiert wird
  * Wenn mehrere Quellen: nenne die wichtigste
  * Nur wenn der Artikel wirklich keine externe Quelle analysiert (reine 9min-Eigenanalyse): "9min.ch"
  * NIEMALS leer lassen
- kritisierter_beitrag: Titel/Bezeichnung des kritisierten Beitrags, Rede, Dokuments oder Videos, oder ""
- kritisierter_autor: Name des Journalisten, Politikers oder Autors falls genannt, oder ""
- kritik_typ: 1–3 Werte aus KRITIK_TYPEN — welche Kommunikationsfehler macht die kritisierte Quelle?
  WICHTIG — Definitionen (verwechsle diese NICHT):
  * Auslassung: FEHLENDE Information — wesentliche Fakten werden weggelassen ("was nicht gesagt wird")
  * Fehlinformation: FALSCHE Information — sachlich unrichtige Aussagen werden als wahr präsentiert (selten; nur wenn explizit falsche Fakten belegt sind)
  * Framing: Die Darstellungsweise verzerrt die Wahrnehmung, obwohl die Fakten stimmen könnten
  * Kontextmangel: Fakten fehlt der nötige historische/sachliche Hintergrund — nicht dieselbe wie Auslassung (hier ist der Sachverhalt bekannt, der Rahmen fehlt)
  * Selektion: Einseitige Quellen- oder Stimmenwahl, um eine Sichtweise zu stützen
  * Behördenpropaganda: Amtliche Kommunikation unkritisch als Journalismus ausgegeben
  * Asymmetrie: Gleiche Sachverhalte werden ungleich behandelt
  * Interessenkonflikt: Berichterstattung durch institutionelle/persönliche Interessen beeinflusst
  * Einordnungsfehler: Falscher Bedeutungsrahmen/Kategorie für ein Ereignis
  * Autoritätsargument: Expertenmeinungen werden als Fakten präsentiert ohne Grundlage zu hinterfragen
  * Quotenfüllung: Schein-Ausgewogenheit durch schwache/bedeutungslose Gegenstimmen
  * False Equivalence: Ungleichwertige Positionen werden als gleichwertig behandelt
- personen: namentlich genannte Personen
- institutionen: genannte Institutionen, Behörden, Medien
- gesetze_vorlagen: genannte Gesetze, Initiativen, Abstimmungsvorlagen
- these: Kernthese des Artikels in 1 präzisen Satz auf Deutsch
- zusammenfassung: 2–3 Sätze neutrale Zusammenfassung auf Deutsch
- quelle_datum: Erscheinungsdatum des kritisierten Beitrags als ISO-Datum (YYYY-MM-DD), oder "" wenn unbekannt
- quelle_format: eines von QUELLE_FORMATE oder "" wenn unbekannt — bei Behördentext/Rede: "Online-Artikel"
- quelle_sendung: Name der Sendung/Serie (z.B. "Tagesschau", "Echo der Zeit"), oder ""
- quelle_redaktion: Redaktion/Ressort (z.B. "SRF News", "Inland"), oder ""
- kritik_schwere: 1 (leicht, handwerklicher Fehler) | 2 (mittel, verzerrtes Bild) | 3 (schwerwiegend, schadet dem demokratischen Diskurs messbar)
- muster_id: leer lassen ("")

TAXONOMY: ${JSON.stringify(TAXONOMY)}
KRITIK_TYPEN: ${JSON.stringify(KRITIK_TYPEN)}
QUELLE_FORMATE: ${JSON.stringify(QUELLE_FORMATE)}`

  const resp = await fetch(`${VENICE_BASE}/chat/completions`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${API_KEY}`,
    },
    body: JSON.stringify({
      model: MODEL,
      messages: [
        { role: 'system', content: systemPrompt },
        { role: 'user', content: `Titel: ${title}\n\n${body}` },
      ],
      temperature: 0.1,
      max_tokens: 2500,
    }),
  })

  if (!resp.ok) {
    const err = await resp.text()
    throw new Error(`Venice API ${resp.status}: ${err}`)
  }

  const data = await resp.json() as { choices: Array<{ message: { content: string } }> }
  let raw = data.choices[0].message.content.trim()

  // Strip markdown code fences if present
  raw = raw.replace(/^```(?:json)?\s*/i, '').replace(/\s*```$/, '').trim()

  const parsed = JSON.parse(raw) as EnrichResult
  return parsed
}

// ---------------------------------------------------------------------------
// Validation helpers
// ---------------------------------------------------------------------------

function filterEnum(values: unknown, allowed: string[]): string[] {
  if (!Array.isArray(values)) return []
  return (values as unknown[]).filter(v => typeof v === 'string' && allowed.includes(v)) as string[]
}

function toStringArray(values: unknown): string[] {
  if (!Array.isArray(values)) return []
  return (values as unknown[]).filter(v => typeof v === 'string' && (v as string).length > 0) as string[]
}

function toStr(value: unknown): string {
  return typeof value === 'string' ? value : ''
}

function toSchwere(value: unknown): 1 | 2 | 3 {
  const n = Number(value)
  if (n === 1 || n === 2 || n === 3) return n as 1 | 2 | 3
  return 2
}

function validate(raw: EnrichResult): EnrichResult {
  const format = toStr(raw.quelle_format)
  return {
    categories: filterEnum(raw.categories, TAXONOMY),
    themen: toStringArray(raw.themen).slice(0, 5),
    tags: toStringArray(raw.tags).slice(0, 8),
    kritisiertes_medium: toStr(raw.kritisiertes_medium),
    kritisierter_beitrag: toStr(raw.kritisierter_beitrag),
    kritisierter_autor: toStr(raw.kritisierter_autor),
    kritik_typ: filterEnum(raw.kritik_typ, KRITIK_TYPEN).slice(0, 3),
    personen: toStringArray(raw.personen),
    institutionen: toStringArray(raw.institutionen),
    gesetze_vorlagen: toStringArray(raw.gesetze_vorlagen),
    these: toStr(raw.these),
    zusammenfassung: toStr(raw.zusammenfassung),
    quelle_datum: /^\d{4}-\d{2}-\d{2}$/.test(toStr(raw.quelle_datum)) ? toStr(raw.quelle_datum) : '',
    quelle_format: (QUELLE_FORMATE as readonly string[]).includes(format) ? format : '',
    quelle_sendung: toStr(raw.quelle_sendung),
    quelle_redaktion: toStr(raw.quelle_redaktion),
    kritik_schwere: toSchwere(raw.kritik_schwere),
    muster_id: '',
  }
}

// ---------------------------------------------------------------------------
// Reading time
// ---------------------------------------------------------------------------

function readingTime(body: string): number {
  const words = body.trim().split(/\s+/).length
  return Math.max(1, Math.round(words / 200))
}

// ---------------------------------------------------------------------------
// Main
// ---------------------------------------------------------------------------

// ---------------------------------------------------------------------------
// Muster: link each critique to one pattern of the catalog in content/muster
// ---------------------------------------------------------------------------

// Literal house names as they appear in the articles' category paragraph (any article form/case ending).
const MUSTER_NAMES: Record<string, RegExp> = {
  M001: /Alternativlosigkeit/i,
  M004: /Auswahl als Einbahnstrasse/i,
  M005: /Behörde als neutrale[nr]? Quelle/i,
  M006: /Kausalität als Wetter/i,
  M007: /Plan als Befund/i,
  M008: /Konstruktion als Befund/i,
  M009: /interne[n]? Zeuge/i,
  M010: /Unsichtbare[n]? als Nebensache/i,
  M011: /Personalisierung als Entpolitisierung/i,
  M012: /Empathie ohne Massstab/i,
  M013: /Teilerfolg als Beruhigung/i,
  M014: /importierte[n]? Zeuge/i,
  M015: /Angst als Exportartikel/i,
  M016: /Pathologisierung als Anhörungsersatz/i,
  M017: /zweierlei Mass/i,
}

function loadCatalog(): { id: string; title: string; subtitle: string }[] {
  return fs.readdirSync(MUSTER_DIR).filter(f => f.endsWith('.md')).sort().map(f => {
    const { data } = matter(fs.readFileSync(path.join(MUSTER_DIR, f), 'utf-8'))
    return { id: String(data.id), title: String(data.title), subtitle: String(data.subtitle) }
  })
}

/** The paragraph naming the mechanism: «Das Muster …», else the last third of the body. */
function musterPassage(content: string): string {
  const paras = content.split(/\n\s*\n/)
  const named = paras.find(p => /^(Das|Dieses) Muster\b/.test(p.trim()))
  return named ?? content.slice(Math.floor(content.length * 0.6))
}

function matchLiteral(content: string): string {
  const passage = musterPassage(content)
  for (const text of [passage, content]) {
    let best = ''
    let bestPos = Infinity
    for (const [id, re] of Object.entries(MUSTER_NAMES)) {
      const m = re.exec(text)
      if (m && m.index < bestPos) { best = id; bestPos = m.index }
    }
    if (best) return best
  }
  return ''
}

async function classify(title: string, these: string, summary: string, content: string, catalog: ReturnType<typeof loadCatalog>): Promise<string> {
  // Specific patterns first: listed first, the broad M001–M003 became a catch-all in the first run.
  const broad = ['M001', 'M002', 'M003']
  const list = [...catalog.filter(m => !broad.includes(m.id)), ...catalog.filter(m => broad.includes(m.id))]
    .map(m => `${m.id}: ${m.title} — ${m.subtitle}`).join('\n')
  // Newer critiques name the mechanism in one paragraph; older ones only carry it in opening and ending.
  const named = content.split(/\n\s*\n/).find(p => /^(Das|Dieses) Muster\b/.test(p.trim()))
  const excerpt = named
    ? named.slice(0, 2500)
    : `${content.slice(0, 1500)}\n[…]\n${content.slice(-800)}`
  const resp = await fetch(`${VENICE_BASE}/chat/completions`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${API_KEY}` },
    body: JSON.stringify({
      model: MUSTER_MODEL,
      messages: [
        { role: 'system', content: `Ordne eine Medienkritik von 9min.ch dem Muster aus diesem Katalog zu, das ihren Kernvorwurf am besten beschreibt. Die allgemeinen Muster M001 (Alternativlosigkeit), M002 (Auslassung) und M003 (fehlender Kontext) nur, wenn kein spezifischeres passt; M001 nur, wenn die Kritik ausdrücklich fehlende Alternativen bemängelt. Misst der Beitrag gleiche Sachverhalte je nach Akteur verschieden, ist es M017. «keins» nur für Texte ohne konkreten Vorwurf an einen Beitrag (Grundsatztexte, Programmschriften). Antworte NUR mit der ID (z.B. M006) oder «keins».\n\n${list}` },
        { role: 'user', content: `Titel: ${title}\nThese: ${these}\nZusammenfassung: ${summary}\n\nAuszug:\n${excerpt}` },
      ],
      temperature: 0,
      max_tokens: 10,
      // Without these the model spends max_tokens on reasoning and Venice prepends ~1100 tokens of its own prompt.
      venice_parameters: { disable_thinking: true, include_venice_system_prompt: false },
    }),
  })
  if (!resp.ok) throw new Error(`Venice API ${resp.status}: ${await resp.text()}`)
  const data = await resp.json() as { choices: Array<{ message: { content: string } }> }
  const answer = (data.choices[0].message.content ?? '').trim()
  if (process.env.DEBUG_MUSTER) console.log(`       raw: ${JSON.stringify(answer)}`)
  const id = answer.match(/M\d{3}/)?.[0] ?? ''
  return catalog.some(m => m.id === id) ? id : 'keins'
}

async function linkMuster() {
  const catalog = loadCatalog()
  const files = fs.readdirSync(CONTENT_DIR).filter(f => f.endsWith('.md')).sort()
    .filter(f => SLUG_ARGS.length === 0 || SLUG_ARGS.includes(f.replace(/\.md$/, '')))
  const counts: Record<string, number> = {}
  let llmCalls = 0
  for (const file of files) {
    const filePath = path.join(CONTENT_DIR, file)
    const { data, content } = matter(fs.readFileSync(filePath, 'utf-8'))
    if (data.muster_id && !FORCE) continue
    let id = matchLiteral(content)
    let how = 'literal'
    if (!id) {
      if (NO_LLM || llmCalls >= LIMIT) continue
      if (!API_KEY) { console.error('Missing VENICE_INFERENCE_KEY env var'); process.exit(1) }
      try {
        id = await classify(String(data.title ?? ''), String(data.these ?? ''), String(data.zusammenfassung ?? ''), content, catalog)
      } catch (e) {
        console.error(`  ✗  ${file}: ${e}`)
        continue
      }
      llmCalls++
      how = 'llm'
      await new Promise(r => setTimeout(r, 300))
    }
    counts[id] = (counts[id] ?? 0) + 1
    console.log(`  ${id.padEnd(5)} ${how.padEnd(7)} ${file}`)
    if (!DRY_RUN) {
      data.muster_id = id
      fs.writeFileSync(filePath, matter.stringify(content, data))
    }
  }
  console.log(`\nMuster: ${llmCalls} model calls${DRY_RUN ? ' (dry run, nothing written)' : ''}`)
  for (const [id, n] of Object.entries(counts).sort()) console.log(`  ${id}: ${n}`)
  if (!DRY_RUN) aggregate()
}

// ---------------------------------------------------------------------------
// Dossiers: link each critique to the running story it belongs to (content/dossiers)
// ---------------------------------------------------------------------------

function loadDossiers(): { slug: string; title: string; frage: string; umfasst: string }[] {
  return fs.readdirSync(DOSSIER_DIR).filter(f => f.endsWith('.md')).sort().map(f => {
    const { data } = matter(fs.readFileSync(path.join(DOSSIER_DIR, f), 'utf-8'))
    return { slug: f.replace(/\.md$/, ''), title: String(data.title), frage: String(data.frage ?? ''), umfasst: String(data.umfasst ?? '') }
  })
}

async function classifyDossier(data: Record<string, unknown>, content: string, dossiers: ReturnType<typeof loadDossiers>): Promise<string> {
  // Numbered codes: the model copies «D03» reliably, slugs it paraphrases.
  const code = (i: number) => `D${String(i + 1).padStart(2, '0')}`
  const list = dossiers.map((d, i) => `${code(i)} ${d.title}: ${d.umfasst}`).join('\n')
  const meta = ['themen', 'gesetze_vorlagen', 'institutionen']
    .map(k => `${k}: ${Array.isArray(data[k]) ? (data[k] as string[]).join(', ') : ''}`).join('\n')
  const resp = await fetch(`${VENICE_BASE}/chat/completions`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${API_KEY}` },
    body: JSON.stringify({
      model: DOSSIER_MODEL,
      messages: [
        { role: 'system', content: `Ordne eine Medienkritik von 9min.ch dem Dossier zu, dessen laufende Geschichte sie im Kern behandelt. Massgeblich ist das Sachthema des kritisierten Beitrags, nicht ein Nebenaspekt und nicht die Kritik an SRF selbst (SRF ist in fast allen Beiträgen das kritisierte Medium; srg-haushaltsabgabe nur, wenn es um die SRG als Institution, ihre Finanzierung oder Abstimmungen über sie geht). Fällt das Sachthema unter «Umfasst» eines Dossiers, ordne es zu. «keins» nur, wenn das Thema in keinem Dossier vorkommt (z.B. Auslandspolitik ohne Schweizer Bezug, Gesellschaftsthemen, Kriminalfälle, Kultur). Antworte NUR mit dem Code (z.B. D03) oder «keins».\n\n${list}` },
        { role: 'user', content: `Titel: ${data.title ?? ''}\nThese: ${data.these ?? ''}\nZusammenfassung: ${data.zusammenfassung ?? ''}\n${meta}\n\nAnfang:\n${content.slice(0, 1200)}` },
      ],
      temperature: 0,
      max_tokens: 15,
      venice_parameters: { disable_thinking: true, include_venice_system_prompt: false },
    }),
  })
  if (!resp.ok) throw new Error(`Venice API ${resp.status}: ${await resp.text()}`)
  const out = await resp.json() as { choices: Array<{ message: { content: string } }> }
  const raw = out.choices[0].message.content ?? ''
  if (process.env.DEBUG_MUSTER) console.log(`       raw: ${JSON.stringify(raw)}`)
  const i = Number(raw.match(/D(\d{2})/)?.[1] ?? 0) - 1
  return dossiers[i]?.slug ?? 'keins'
}

async function linkDossiers() {
  const dossiers = loadDossiers()
  const files = fs.readdirSync(CONTENT_DIR).filter(f => f.endsWith('.md')).sort().reverse()   // newest slugs are not sorted by date; order only matters for --limit
    .filter(f => SLUG_ARGS.length === 0 || SLUG_ARGS.includes(f.replace(/\.md$/, '')))
  if (!API_KEY) { console.error('Missing VENICE_INFERENCE_KEY env var'); process.exit(1) }
  const counts: Record<string, number> = {}
  let calls = 0
  for (const file of files) {
    if (calls >= LIMIT) break
    const filePath = path.join(CONTENT_DIR, file)
    const { data, content } = matter(fs.readFileSync(filePath, 'utf-8'))
    if (data.status !== 'published' || (data.dossier && !FORCE)) continue
    let slug: string
    try {
      slug = await classifyDossier(data, content, dossiers)
    } catch (e) {
      console.error(`  ✗  ${file}: ${e}`)
      continue
    }
    calls++
    counts[slug] = (counts[slug] ?? 0) + 1
    console.log(`  ${slug.padEnd(22)} ${file}`)
    if (!DRY_RUN) {
      data.dossier = slug
      fs.writeFileSync(filePath, matter.stringify(content, data))
    }
    await new Promise(r => setTimeout(r, 300))
  }
  console.log(`\nDossiers: ${calls} model calls${DRY_RUN ? ' (dry run, nothing written)' : ''}`)
  for (const [k, n] of Object.entries(counts).sort((a, b) => b[1] - a[1])) console.log(`  ${k}: ${n}`)
  if (!DRY_RUN) aggregate()
}

async function main() {
  if (AGGREGATE_ONLY) {
    aggregate()
    return
  }
  if (MUSTER_MODE) {
    await linkMuster()
    return
  }
  if (DOSSIER_MODE) {
    await linkDossiers()
    return
  }
  if (!API_KEY) {
    console.error('Missing VENICE_INFERENCE_KEY env var')
    process.exit(1)
  }

  const allFiles = fs.readdirSync(CONTENT_DIR).filter(f => f.endsWith('.md')).sort()

  const files = SLUG_ARGS.length > 0
    ? allFiles.filter(f => SLUG_ARGS.includes(f.replace(/\.md$/, '')))
    : allFiles

  if (SLUG_ARGS.length > 0) {
    console.log(`Targeting ${files.length} specific article(s): ${files.join(', ')}`)
  }
  if (FORCE) console.log('--force: re-enriching already-enriched articles')

  let done = 0
  let skipped = 0
  let errors = 0

  for (const file of files) {
    const filePath = path.join(CONTENT_DIR, file)
    const raw = fs.readFileSync(filePath, 'utf-8')
    const { data, content } = matter(raw)

    const alreadyEnriched = data.kritik_schwere !== undefined && data.kritik_schwere !== null && data.kritik_schwere !== ''
    if (alreadyEnriched && !FORCE) {
      console.log(`  skip  ${file}`)
      skipped++
      continue
    }

    const title = String(data.title ?? '')

    try {
      const result = validate(await enrich(title, content))

      data.categories = result.categories
      data.themen = result.themen
      data.tags = result.tags
      data.kritisiertes_medium = result.kritisiertes_medium
      data.kritisierter_beitrag = result.kritisierter_beitrag
      data.kritisierter_autor = result.kritisierter_autor
      data.kritik_typ = result.kritik_typ
      data.personen = result.personen
      data.institutionen = result.institutionen
      data.gesetze_vorlagen = result.gesetze_vorlagen
      data.these = result.these
      data.zusammenfassung = result.zusammenfassung
      data.quelle_datum = result.quelle_datum
      data.quelle_format = result.quelle_format
      data.quelle_sendung = result.quelle_sendung
      data.quelle_redaktion = result.quelle_redaktion
      data.kritik_schwere = result.kritik_schwere
      // muster_id left blank — manual curation only

      const updated = matter.stringify(content, data)
      fs.writeFileSync(filePath, updated)

      console.log(`  ✓  ${file}`)
      console.log(`       categories:  [${result.categories.join(', ')}]`)
      console.log(`       kritik_typ:  [${result.kritik_typ.join(', ')}]`)
      console.log(`       schwere:     ${result.kritik_schwere}`)
      console.log(`       medium:      ${result.kritisiertes_medium || '—'}`)
      console.log(`       quelle_fmt:  ${result.quelle_format || '—'}`)
      console.log(`       these:       ${result.these.slice(0, 80)}`)

      done++
    } catch (e) {
      console.error(`  ✗  ${file}: ${e}`)
      errors++
    }

    await new Promise(r => setTimeout(r, RATE_LIMIT_MS))
  }

  console.log(`\nEnrichment done: ${done} enriched, ${skipped} skipped, ${errors} errors`)
  aggregate()
}

void main()

// ---------------------------------------------------------------------------
// Aggregate metadata.json
// ---------------------------------------------------------------------------

function aggregate() {
  console.log('\nAggregating metadata.json…')

  const allFiles = fs.readdirSync(CONTENT_DIR).filter(f => f.endsWith('.md')).sort()
  const entries: MetadataEntry[] = []

  for (const file of allFiles) {
    const filePath = path.join(CONTENT_DIR, file)
    const raw = fs.readFileSync(filePath, 'utf-8')
    const { data, content } = matter(raw)

    if (data.status !== 'published') continue

    const slug = file.replace(/\.md$/, '')

    entries.push({
      slug,
      title: String(data.title ?? ''),
      date: String(data.date ?? ''),
      type: String(data.type ?? 'medienkritik'),
      coverImage: String(data.coverImage ?? ''),
      tweetId: String(data.tweetId ?? ''),
      readingTime: typeof data.readingTime === 'number' ? data.readingTime : readingTime(content),
      categories: Array.isArray(data.categories) ? data.categories as string[] : [],
      themen: Array.isArray(data.themen) ? data.themen as string[] : [],
      tags: Array.isArray(data.tags) ? data.tags as string[] : [],
      kritisiertes_medium: String(data.kritisiertes_medium ?? ''),
      kritisierter_beitrag: String(data.kritisierter_beitrag ?? ''),
      kritisierter_autor: String(data.kritisierter_autor ?? ''),
      kritik_typ: Array.isArray(data.kritik_typ) ? data.kritik_typ as string[] : [],
      personen: Array.isArray(data.personen) ? data.personen as string[] : [],
      institutionen: Array.isArray(data.institutionen) ? data.institutionen as string[] : [],
      gesetze_vorlagen: Array.isArray(data.gesetze_vorlagen) ? data.gesetze_vorlagen as string[] : [],
      these: String(data.these ?? ''),
      zusammenfassung: String(data.zusammenfassung ?? ''),
      quelle_datum: String(data.quelle_datum ?? ''),
      quelle_format: String(data.quelle_format ?? ''),
      quelle_sendung: String(data.quelle_sendung ?? ''),
      quelle_redaktion: String(data.quelle_redaktion ?? ''),
      kritik_schwere: typeof data.kritik_schwere === 'number' ? data.kritik_schwere as 1 | 2 | 3 : 2,
      muster_id: String(data.muster_id ?? ''),
      dossier: String(data.dossier ?? ''),
      gesamt: typeof data.verfassung?.gesamt === 'number' ? data.verfassung.gesamt : null,
      register: data.register && typeof data.register === 'object' ? data.register : null,
    })
  }

  entries.sort((a, b) => b.date.localeCompare(a.date))

  fs.mkdirSync(path.dirname(META_OUT), { recursive: true })
  fs.writeFileSync(META_OUT, JSON.stringify(entries, null, 2))
  console.log(`✓ Wrote ${entries.length} entries to src/data/metadata.json`)
}
