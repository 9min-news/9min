/**
 * Corpus analysis script for 9min.ch medienkritik articles.
 * Reads src/data/metadata.json and outputs statistics for quarterly and full-corpus analysis.
 *
 * Usage:
 *   npx tsx scripts/analyze-corpus.ts
 *   npx tsx scripts/analyze-corpus.ts --quarter 2026-Q4
 *   (also --quarter=2026-Q4; prints the quarter, then a comparison with the one before)
 */

import { readFileSync, readdirSync } from 'fs';
import { join } from 'path';

interface Article {
  slug: string;
  title: string;
  date: string;
  type: string;
  categories?: string[];
  themen?: string[];
  tags?: string[];
  kritisiertes_medium?: string;
  kritik_typ?: string[];
  kritik_schwere?: number;
  personen?: string[];
  institutionen?: string[];
  gesetze_vorlagen?: string[];
  these?: string;
  zusammenfassung?: string;
  quelle_format?: string;
  quelle_sendung?: string;
  quelle_redaktion?: string;
  quelle_datum?: string;
  muster_id?: string;
  dossier?: string;
  gesamt?: number | null;
}

function count<T extends string>(items: T[]): Record<string, number> {
  const result: Record<string, number> = {};
  for (const item of items) {
    result[item] = (result[item] ?? 0) + 1;
  }
  return result;
}

function sorted(obj: Record<string, number>): [string, number][] {
  return Object.entries(obj).sort((a, b) => b[1] - a[1]);
}

function banner(title: string) {
  const line = '═'.repeat(title.length + 4);
  console.log(`\n╔${line}╗`);
  console.log(`║  ${title}  ║`);
  console.log(`╚${line}╝`);
}

function section(title: string) {
  console.log(`\n── ${title} ${'─'.repeat(Math.max(0, 60 - title.length - 4))}`);
}

function printTop(obj: Record<string, number>, n = 15) {
  sorted(obj).slice(0, n).forEach(([k, v]) => {
    const bar = '█'.repeat(Math.round(v / Math.max(...Object.values(obj)) * 20));
    console.log(`  ${String(v).padStart(4)}  ${bar.padEnd(20)} ${k}`);
  });
}

const metadataPath = join(process.cwd(), 'src/data/metadata.json');
const all: Article[] = JSON.parse(readFileSync(metadataPath, 'utf-8'));

const medienkritik = all.filter(a => a.type === 'medienkritik');

// Quarter filter: --quarter 2026-Q4 or --quarter=2026-Q4
const argv = process.argv.slice(2);
const qi = argv.findIndex(a => a === '--quarter' || a.startsWith('--quarter='));
const quarterArg = qi < 0 ? undefined : argv[qi].includes('=') ? argv[qi].split('=')[1] : argv[qi + 1];

function quarterRange(key: string): [string, string] {
  const m = /^(\d{4})-Q([1-4])$/.exec(key);
  if (!m) throw new Error(`--quarter expects e.g. 2026-Q4, got "${key}"`);
  const year = Number(m[1]), q = Number(m[2]);
  const lastMonth = q * 3;
  const lastDay = new Date(Date.UTC(year, lastMonth, 0)).getUTCDate();
  const mm = (n: number) => String(n).padStart(2, '0');
  return [`${year}-${mm(lastMonth - 2)}-01`, `${year}-${mm(lastMonth)}-${mm(lastDay)}`];
}

function previousQuarter(key: string): string {
  const [y, q] = key.split('-Q').map(Number);
  return q === 1 ? `${y - 1}-Q4` : `${y}-Q${q - 1}`;
}

function inQuarter(key: string): Article[] {
  const [from, to] = quarterRange(key);
  return medienkritik.filter(a => a.date >= from && a.date <= to);
}

// Pattern titles from content/muster/M0xx-*.md
const musterTitles: Record<string, string> = {};
for (const f of readdirSync(join(process.cwd(), 'content/muster')).filter(f => f.endsWith('.md'))) {
  const text = readFileSync(join(process.cwd(), 'content/muster', f), 'utf-8');
  const id = /^id:\s*"?([^"\n]+)"?/m.exec(text)?.[1];
  const title = /^title:\s*"?([^"\n]+)"?/m.exec(text)?.[1];
  if (id && title) musterTitles[id] = title;
}

function analyzeSet(articles: Article[], label: string) {
  banner(label);

  // Date range
  const dates = articles.map(a => a.date).sort();
  console.log(`\n  Articles: ${articles.length}`);
  console.log(`  Date range: ${dates[0]} → ${dates[dates.length - 1]}`);

  // Monthly distribution
  section('Monthly distribution');
  const byMonth = count(articles.map(a => a.date.slice(0, 7)));
  sorted(byMonth).forEach(([m, v]) => console.log(`  ${m}  ${String(v).padStart(4)}  ${'▪'.repeat(v)}`));

  // Kritik severity
  section('Kritik severity (kritik_schwere)');
  const schwere = count(articles.map(a => String(a.kritik_schwere ?? 'n/a')));
  sorted(schwere).forEach(([k, v]) => console.log(`  Schwere ${k}: ${v} (${Math.round(v / articles.length * 100)}%)`));

  // Kritik types
  section('Kritik types (kritik_typ)');
  const ktyps = count(articles.flatMap(a => a.kritik_typ ?? []));
  printTop(ktyps);

  // Categories
  section('Categories');
  const cats = count(articles.flatMap(a => a.categories ?? []));
  printTop(cats);

  // Media criticized
  section('Kritisiertes Medium (top 20)');
  const media = count(articles.map(a => a.kritisiertes_medium ?? 'unbekannt').filter(Boolean));
  printTop(media, 20);

  // Source format
  section('Quelle Format');
  const formats = count(articles.map(a => a.quelle_format ?? 'n/a').filter(s => s !== 'n/a'));
  printTop(formats);

  // Source Sendung
  section('Quelle Sendung (top 20)');
  const sendungen = count(articles.map(a => a.quelle_sendung ?? '').filter(Boolean));
  printTop(sendungen, 20);

  // Top persons
  section('Top Personen (top 20)');
  const personen = count(articles.flatMap(a => a.personen ?? []));
  printTop(personen, 20);

  // Top institutions
  section('Top Institutionen (top 20)');
  const institutionen = count(articles.flatMap(a => a.institutionen ?? []));
  printTop(institutionen, 20);

  // Top laws/proposals
  section('Gesetze & Vorlagen (top 15)');
  const gesetze = count(articles.flatMap(a => a.gesetze_vorlagen ?? []));
  printTop(gesetze, 15);

  // Fields that exist since Q4 2026
  const rated = articles.filter(a => typeof a.gesamt === 'number');
  if (rated.length) {
    section(`Verfassungs-Rating (gesamt), ${rated.length} of ${articles.length} rated`);
    sorted(count(rated.map(a => String(a.gesamt)))).sort((a, b) => a[0].localeCompare(b[0]))
      .forEach(([k, v]) => console.log(`  Gesamt ${k}: ${v} (${Math.round(v / rated.length * 100)}%)`));

    section('Verfassungs-Rating by month');
    const months = [...new Set(rated.map(a => a.date.slice(0, 7)))].sort();
    for (const m of months) {
      const c = count(rated.filter(a => a.date.startsWith(m)).map(a => String(a.gesamt)));
      console.log(`  ${m}  1: ${c['1'] ?? 0}  2: ${c['2'] ?? 0}  3: ${c['3'] ?? 0}`);
    }
  }

  const withDossier = articles.filter(a => a.dossier && a.dossier !== 'keins');
  if (withDossier.length) {
    section(`Dossiers (${withDossier.length} of ${articles.length} assigned)`);
    printTop(count(withDossier.map(a => a.dossier!)), 20);
  }

  const withMuster = articles.filter(a => a.muster_id);
  if (withMuster.length) {
    section(`Muster (${withMuster.length} of ${articles.length} assigned)`);
    printTop(count(withMuster.map(a => `${a.muster_id} ${musterTitles[a.muster_id!] ?? '?'}`)), 20);
  }

  // Strongest cases: Verfassungs-Rating 3 where rated, else Schwere 3
  const top = rated.length
    ? articles.filter(a => a.gesamt === 3)
    : articles.filter(a => a.kritik_schwere === 3);
  section(`${rated.length ? 'Gesamt-3' : 'Schwere-3'} articles (${top.length})`);
  top.sort((a, b) => a.date.localeCompare(b.date)).forEach(a => {
    console.log(`\n  [${a.date}] ${a.title}`);
    console.log(`  /${a.slug}`);
    console.log(`  Medium: ${a.kritisiertes_medium ?? ''} · Dossier: ${a.dossier ?? '-'} · Muster: ${a.muster_id ?? '-'}`);
    if (a.kritik_typ?.length) console.log(`  Typ: ${a.kritik_typ.join(', ')}`);
    if (a.these) console.log(`  These: ${a.these}`);
  });

  // Themen
  section('Themen (top 25)');
  const themen = count(articles.flatMap(a => a.themen ?? []));
  printTop(themen, 25);
}

function compare(prevKey: string, curKey: string) {
  const prev = inQuarter(prevKey), cur = inQuarter(curKey);
  banner(`${prevKey} vs ${curKey} (fields both quarters have)`);
  if (!prev.length || !cur.length) { console.log('\n  one of the quarters is empty'); return; }
  const pct = (n: number, d: number) => `${Math.round(n / d * 100)}%`;
  const row = (label: string, p: string, c: string) =>
    console.log(`  ${label.padEnd(28)} ${p.padStart(12)} ${c.padStart(12)}`);
  console.log('');
  row('', prevKey, curKey);
  row('Articles', String(prev.length), String(cur.length));
  const s3 = (xs: Article[]) => xs.filter(a => a.kritik_schwere === 3).length;
  row('Schwere 3', pct(s3(prev), prev.length), pct(s3(cur), cur.length));

  for (const [title, pick] of [
    ['Kritik types (share of articles)', (a: Article) => a.kritik_typ ?? []],
    ['Categories (share of articles)', (a: Article) => a.categories ?? []],
    ['Medium (share of articles)', (a: Article) => [a.kritisiertes_medium ?? '']],
  ] as [string, (a: Article) => string[]][]) {
    section(title);
    const p = count(prev.flatMap(pick)), c = count(cur.flatMap(pick));
    const keys = sorted(c).slice(0, 12).map(([k]) => k).filter(Boolean);
    for (const k of keys) {
      row(k.slice(0, 28), `${p[k] ?? 0} (${pct(p[k] ?? 0, prev.length)})`, `${c[k]} (${pct(c[k], cur.length)})`);
    }
  }
}

if (quarterArg) {
  const set = inQuarter(quarterArg);
  analyzeSet(set, `${quarterArg} — ${set.length} articles`);
  compare(previousQuarter(quarterArg), quarterArg);
} else {
  analyzeSet(medienkritik, `FULL CORPUS — ${medienkritik.length} medienkritik articles`);
}
