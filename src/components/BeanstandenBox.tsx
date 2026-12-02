'use client'
// Beanstanden-Box: Leser stellen aus den Punkten der Kritik ihre eigene Beanstandung bei der
// Ombudsstelle SRG.D zusammen (Art. 92 RTVG) und reichen sie selbst ein. 9min speichert nichts.
// Daten aus dem Frontmatter `beanstandung` (9min-Hub, nur bei Abweichung ≥ 3/4).
// Die Frist wird im Browser gerechnet: die Seite ist statisch, die Box verschwindet nach 20 Tagen.
import { useEffect, useMemo, useState } from 'react'
import type { Beanstandung } from '@/lib/content'

const FORMULAR = 'https://www.srgd.ch/ombudsstelle/beanstandung-einreichen/'
const FRIST_TAGE = 20
const serif = "'GT Sectra', Georgia, serif"
const rot = '#B04040'

function fristEnde(publiziert: string): Date {
  const [y, m, d] = publiziert.split('-').map(Number)
  return new Date(y, m - 1, d + FRIST_TAGE, 23, 59, 59)
}

const datum = (d: Date) =>
  `${d.getDate()}.${d.getMonth() + 1}.${d.getFullYear()}`

export function BeanstandenBox({ b, url }: { b: Beanstandung; url?: string }) {
  const [tageNoch, setTageNoch] = useState<number | null>(null)
  const [gewaehlt, setGewaehlt] = useState<string[]>(() => b.punkte.slice(0, 2).map((p) => p.id))
  const [eigen, setEigen] = useState('')
  const [kopiert, setKopiert] = useState(false)
  const ende = fristEnde(b.publiziert)

  useEffect(() => {
    setTageNoch(Math.ceil((ende.getTime() - Date.now()) / 86_400_000))
  }, [b.publiziert]) // eslint-disable-line react-hooks/exhaustive-deps

  const brief = useMemo(() => {
    const punkte = b.punkte.filter((p) => gewaehlt.includes(p.id))
    const gruende = Array.from(new Set(punkte.map((p) => p.grund))).join('; ')
    const [y, m, d] = b.publiziert.split('-').map(Number)
    return [
      'Beanstandung gemäss Art. 92 RTVG',
      '',
      `Publikation: SRF, ${b.publikation}, ${b.format === 'online' ? 'online publiziert' : 'ausgestrahlt'} am ${d}.${m}.${y}`,
      ...(url ? [`URL: ${url}`] : []),
      '',
      `Ich beanstande die Publikation wegen: ${gruende}.`,
      '',
      ...punkte.map((p, i) => `${i + 1}. Im Beitrag heisst es: «${p.zitat}» ${p.text}`),
      ...(eigen.trim() ? ['', eigen.trim()] : []),
      '',
      '[Name, Vorname, Postadresse]',
    ].join('\n')
  }, [b, gewaehlt, eigen, url])

  if (tageNoch === null || tageNoch < 0 || b.punkte.length === 0) return null

  const umschalten = (id: string) =>
    setGewaehlt((g) => (g.includes(id) ? g.filter((x) => x !== id) : [...g, id]))

  const kopieren = async () => {
    try {
      await navigator.clipboard.writeText(brief)
      setKopiert(true)
    } catch {
      setKopiert(false)
    }
  }

  const knopf = {
    fontFamily: serif, fontSize: '14px', padding: '9px 14px', borderRadius: '2px',
    border: `1px solid ${rot}`, cursor: 'pointer', textDecoration: 'none',
  } as const

  return (
    <aside aria-label="Beanstanden" style={{
      border: '1px solid #D4D0C8', borderTop: `3px solid ${rot}`, borderRadius: '2px',
      padding: '24px 24px 20px', margin: '24px 0 0', background: '#FBFAF7',
    }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', gap: '12px', flexWrap: 'wrap' }}>
        <span style={{ fontFamily: serif, fontSize: '11px', letterSpacing: '0.12em', textTransform: 'uppercase', color: '#8A9C8A' }}>
          Beanstanden · Ombudsstelle SRG.D
        </span>
        <span style={{ fontFamily: serif, fontSize: '11px', letterSpacing: '0.1em', textTransform: 'uppercase', color: rot }}>
          {tageNoch === 0 ? 'Frist endet heute' : `Noch ${tageNoch} ${tageNoch === 1 ? 'Tag' : 'Tage'}`} · bis {datum(ende)}
        </span>
      </div>

      <p style={{ margin: '14px 0 16px', fontSize: '14px', lineHeight: 1.55, color: '#1A2E1A' }}>
        Jede Person kann diesen SRF-Beitrag bei der Ombudsstelle beanstanden. Sie wählen die Punkte, reichen
        selbst ein, mit Namen und Postadresse. 9min speichert nichts und sendet nichts.
      </p>

      <fieldset style={{ border: 0, padding: 0, margin: 0, display: 'grid', gap: '10px' }}>
        <legend style={{ fontFamily: serif, fontSize: '14px', color: '#1A2E1A', marginBottom: '8px' }}>Punkte</legend>
        {b.punkte.map((p) => (
          <label key={p.id} style={{ display: 'grid', gridTemplateColumns: '20px 1fr', gap: '8px', cursor: 'pointer' }}>
            <input type="checkbox" checked={gewaehlt.includes(p.id)} onChange={() => umschalten(p.id)}
              style={{ marginTop: '3px', accentColor: rot }} />
            <span>
              <span style={{ fontFamily: serif, fontSize: '15px', color: '#1A2E1A' }}>{p.kurz}</span>
              <span style={{ display: 'block', fontSize: '12px', color: '#8A9C8A', marginTop: '2px' }}>{p.grund}</span>
            </span>
          </label>
        ))}
      </fieldset>

      <label style={{ display: 'block', margin: '18px 0 0' }}>
        <span style={{ fontFamily: serif, fontSize: '14px', color: '#1A2E1A' }}>Ihr eigener Satz (empfohlen)</span>
        <textarea value={eigen} onChange={(e) => setEigen(e.target.value)} rows={2}
          placeholder="Was hat Sie am Beitrag gestört?"
          style={{ display: 'block', width: '100%', boxSizing: 'border-box', marginTop: '6px', padding: '8px',
            fontSize: '14px', border: '1px solid #D4D0C8', borderRadius: '2px', background: '#fff', resize: 'vertical' }} />
      </label>

      <details style={{ margin: '14px 0 0' }}>
        <summary style={{ cursor: 'pointer', fontSize: '13px', color: '#4A5C4A' }}>Text ansehen</summary>
        <pre style={{ whiteSpace: 'pre-wrap', fontFamily: 'inherit', fontSize: '13px', lineHeight: 1.5,
          color: '#1A2E1A', background: '#fff', border: '1px solid #E8E4DC', padding: '12px', margin: '8px 0 0' }}>
          {brief}
        </pre>
      </details>

      <div style={{ display: 'flex', gap: '10px', flexWrap: 'wrap', margin: '16px 0 0' }}>
        <button type="button" onClick={kopieren} disabled={gewaehlt.length === 0}
          style={{ ...knopf, background: rot, color: '#fff', opacity: gewaehlt.length === 0 ? 0.5 : 1 }}>
          {kopiert ? 'Kopiert ✓' : 'Text kopieren'}
        </button>
        <a href={FORMULAR} target="_blank" rel="noopener noreferrer" style={{ ...knopf, color: rot, background: 'transparent' }}>
          Zum Formular der Ombudsstelle ↗
        </a>
      </div>

      <p style={{ margin: '14px 0 0', fontSize: '11px', lineHeight: 1.5, color: '#8A9C8A' }}>
        Nur beanstanden, wenn Sie den Beitrag selbst gelesen oder gehört haben. Ein eigener Satz zählt mehr als
        ein gleichlautender Text: Gleiche Beanstandungen beantwortet die Ombudsstelle gemeinsam. Frist: 20 Tage
        nach der Veröffentlichung (Art. 92 RTVG).
      </p>
    </aside>
  )
}
