import fs from 'fs'
import path from 'path'
import matter from 'gray-matter'
import type { RegisterRow } from './metadata'

const CONTENT_DIR = path.join(process.cwd(), 'content')

export type AudioMeta = {
  file: string
  duration: number
  size: number
  recorded: string
}

export type VerfassungKriterium = { stufe: number; begruendung: string }
export type Verfassung = {
  gesamt: number
  sachgerecht: VerfassungKriterium
  vielfalt: VerfassungKriterium
  meinungsbildung: VerfassungKriterium
  ombudsstelle: 'aussichtsreich' | 'möglich' | 'unwahrscheinlich'
  satz: string
  at?: string
}

export type Beanstandung = {
  publikation: string
  publiziert: string   // YYYY-MM-DD, date of the critiqued publication (deadline: +20 days)
  format: 'online' | 'sendung'
  punkte: { id: string; grund: string; zitat: string; text: string; kurz: string }[]
}

export interface ArticleFrontmatter {
  title: string
  subtitle?: string
  lead?: string
  date: string
  updated?: string
  status: 'draft' | 'published'
  type: 'chronik' | 'analyse' | 'grundlage' | 'medienkritik' | 'bericht'
  tags?: string[]
  themen?: string[]
  categories?: string[]
  outlet?: string
  readingTime?: number
  coverImage?: string
  tweetId?: string
  seriesIndex?: number
  series?: string
  related?: string[]
  audio?: AudioMeta
  seo?: { description?: string; canonical?: string }
  image?: { og?: string; alt?: string }
  // Enrichment fields (written by scripts/enrich.ts)
  kritisiertes_medium?: string
  kritisierter_beitrag?: string
  kritisierter_autor?: string
  kritik_typ?: string[]
  personen?: string[]
  institutionen?: string[]
  gesetze_vorlagen?: string[]
  these?: string
  zusammenfassung?: string
  // Extended source attribution
  quelle_url?: string
  quelle_datum?: string
  quelle_format?: string
  quelle_sendung?: string
  quelle_redaktion?: string
  // Editorial
  kritik_schwere?: 1 | 2 | 3
  verfassung?: Verfassung
  beanstandung?: Beanstandung
  verwandte_artikel?: string[]
  muster_id?: string
  dossier?: string
  register?: RegisterRow
}

export interface Article {
  slug: string
  type: 'chronik' | 'analyse' | 'grundlage' | 'medienkritik' | 'bericht'
  frontmatter: ArticleFrontmatter
  content: string
}

// Muster have their own route (/muster/…), «Der Tag» too (/tag/…); docs are internal notes. None is an article at /<slug>.
const NON_ARTICLE_DIRS = ['muster', 'docs', 'tag']

function getAllMarkdownFiles(): Array<{ filePath: string; slug: string }> {
  if (!fs.existsSync(CONTENT_DIR)) return []

  const results: Array<{ filePath: string; slug: string }> = []
  const typeDirs = fs.readdirSync(CONTENT_DIR, { withFileTypes: true })
    .filter((d: fs.Dirent) => d.isDirectory() && !NON_ARTICLE_DIRS.includes(d.name))
    .map((d: fs.Dirent) => d.name)

  for (const typeDir of typeDirs) {
    const dirPath = path.join(CONTENT_DIR, typeDir)
    const files = fs.readdirSync(dirPath).filter((f: string) => f.endsWith('.md'))
    for (const file of files) {
      results.push({ filePath: path.join(dirPath, file), slug: file.replace(/\.md$/, '') })
    }
  }

  return results
}

function parseArticle(filePath: string, slug: string): Article {
  const raw = fs.readFileSync(filePath, 'utf-8')
  const { data, content } = matter(raw)
  return {
    slug,
    type: data.type as Article['type'],
    frontmatter: data as ArticleFrontmatter,
    content,
  }
}

export function getAllArticles(): Article[] {
  return getAllMarkdownFiles()
    .map(({ filePath, slug }) => parseArticle(filePath, slug))
    .filter(a => a.frontmatter.status === 'published')
    .sort((a, b) => new Date(b.frontmatter.date).getTime() - new Date(a.frontmatter.date).getTime())
}

// Lists (Archiv, Medienkritik) ship to the client: only the fields the filter shows, never the body.
export type ListArticle = {
  slug: string
  frontmatter: Pick<ArticleFrontmatter, 'title' | 'date' | 'coverImage' | 'categories' | 'kritik_typ' | 'kritisiertes_medium' | 'kritik_schwere' | 'muster_id'>
}

export function toListArticle({ slug, frontmatter: f }: Article): ListArticle {
  return {
    slug,
    frontmatter: {
      title: f.title, date: f.date, coverImage: f.coverImage, categories: f.categories,
      kritik_typ: f.kritik_typ, kritisiertes_medium: f.kritisiertes_medium,
      kritik_schwere: f.kritik_schwere, muster_id: f.muster_id,
    },
  }
}

export function getArticlesByType(type: Article['type']): Article[] {
  return getAllArticles().filter(a => a.type === type)
}

export function getArticle(slug: string): Article | null {
  const files = getAllMarkdownFiles()
  const match = files.find(f => f.slug === slug)
  if (!match) return null
  return parseArticle(match.filePath, match.slug)
}

export function getAllSlugs(): string[] {
  return getAllMarkdownFiles().map(f => f.slug)
}

export function getArticlesByCategory(category: string): Article[] {
  return getAllArticles().filter(a =>
    a.frontmatter.categories?.includes(category)
  )
}

export function getAllCategories(): string[] {
  const set = new Set<string>()
  getAllArticles().forEach(a =>
    a.frontmatter.categories?.forEach(c => set.add(c))
  )
  return Array.from(set).sort()
}

export function getAllKritikTypen(): string[] {
  const set = new Set<string>()
  getAllArticles().forEach(a =>
    a.frontmatter.kritik_typ?.forEach(k => set.add(k))
  )
  return Array.from(set).sort()
}

export function getAllMedien(): string[] {
  const set = new Set<string>()
  getAllArticles().forEach(a => {
    const m = a.frontmatter.kritisiertes_medium
    if (m && m.length > 0) set.add(m)
  })
  return Array.from(set).sort()
}

export function getArticlesByKritikTyp(typ: string): Article[] {
  return getAllArticles().filter(a => a.frontmatter.kritik_typ?.includes(typ))
}

export function getArticlesByMedium(medium: string): Article[] {
  return getAllArticles().filter(a => a.frontmatter.kritisiertes_medium === medium)
}
