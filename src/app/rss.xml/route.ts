import { getAllArticles } from '@/lib/content'
import { ausgabeIds, getAusgabe, ausgabeDatum } from '@/lib/tag'

// The footer has always linked /rss.xml: critiques, essays and «Der Tag», newest first, built at deploy.
export const dynamic = 'force-static'

const BASE = 'https://9min.ch'

function esc(s: string): string {
  return s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;')
}

export function GET() {
  const artikel = getAllArticles().slice(0, 30).map(a => ({
    title: a.frontmatter.title,
    link: `${BASE}/${a.slug}`,
    date: new Date(a.frontmatter.date),
    description: a.frontmatter.seo?.description ?? a.frontmatter.lead ?? '',
  }))
  const tage = ausgabeIds().slice(0, 14).map(getAusgabe).filter(a => a !== null).map(a => ({
    title: `Der Tag · ${ausgabeDatum(a.datum)}`,
    link: `${BASE}/tag/${a.datum}`,
    date: new Date(a.built || `${a.datum}T06:00:00+01:00`),
    description: a.rubriken.flatMap(r => r.meldungen).slice(0, 5).map(m => m.headline).join(' · '),
  }))
  const items = [...artikel, ...tage]
    .sort((x, y) => y.date.getTime() - x.date.getTime())
    .map(i => `    <item>
      <title>${esc(i.title)}</title>
      <link>${i.link}</link>
      <guid>${i.link}</guid>
      <pubDate>${i.date.toUTCString()}</pubDate>
      <description>${esc(String(i.description))}</description>
    </item>`)
    .join('\n')
  const xml = `<?xml version="1.0" encoding="UTF-8"?>
<rss version="2.0">
  <channel>
    <title>9min</title>
    <link>${BASE}</link>
    <description>Schweizer Medienkritik und der Tag in der Schweiz.</description>
    <language>de-CH</language>
${items}
  </channel>
</rss>
`
  return new Response(xml, { headers: { 'Content-Type': 'application/rss+xml; charset=utf-8' } })
}
