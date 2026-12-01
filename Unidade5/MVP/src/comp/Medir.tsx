import { useEffect, useState } from 'react'
import { AnimatePresence, motion } from 'motion/react'
import { Copy, Crosshair, Mountain, PenLine, Ruler, X } from 'lucide-react'
import { aviso } from './Pecas'
import { DATA_ATUAL, area, num, type Unidade } from '../lib/dados'
import { areaHa, distM, lngLatParaPct, type LngLat } from '../lib/geo'
import { mediaIndice } from '../lib/indices'
import { altitudes } from '../lib/relevo'

export type Ferramenta = 'regua' | 'area' | 'perfil' | 'coord'
export const FERRAMENTAS: [Ferramenta, string, typeof Ruler][] = [['regua', 'Distância', Ruler], ['area', 'Área', PenLine], ['perfil', 'Perfil', Mountain], ['coord', 'Coordenada', Crosshair]]

/** Barra de ferramentas de medição e o resultado de cada uma. */
export function Medir({ modo, setModo, pts, limpa, u }: { modo: Ferramenta | null; setModo: (m: Ferramenta | null) => void; pts: LngLat[]; limpa: () => void; u: Unidade }) {
  const [ndvi, setNdvi] = useState<number | null>(null)
  const [alt, setAlt] = useState<{ d: number; e: number }[]>([])
  const dist = pts.slice(1).reduce((s, p, i) => s + distM(pts[i], p), 0)
  const ha = modo === 'area' && pts.length >= 3 ? areaHa(pts) : 0
  useEffect(() => {
    setNdvi(null)
    if (modo === 'area' && pts.length >= 3) mediaIndice(pts.map(lngLatParaPct), DATA_ATUAL, 'ndvi').then(v => setNdvi(Number.isNaN(v) ? null : v)).catch(() => {})
  }, [modo, pts])
  useEffect(() => {
    setAlt([])
    if (modo !== 'perfil' || pts.length < 2) return
    // 40 amostras ao longo da linha
    const amostras: { p: LngLat; d: number }[] = []
    const tot = pts.slice(1).reduce((s, p, i) => s + distM(pts[i], p), 0)
    for (let k = 0; k <= 40; k++) {
      let alvo = (k / 40) * tot, i = 0
      while (i < pts.length - 2 && alvo > distM(pts[i], pts[i + 1])) { alvo -= distM(pts[i], pts[i + 1]); i++ }
      const seg = distM(pts[i], pts[i + 1]) || 1, f = Math.min(1, alvo / seg)
      amostras.push({ p: [pts[i][0] + (pts[i + 1][0] - pts[i][0]) * f, pts[i][1] + (pts[i + 1][1] - pts[i][1]) * f], d: (k / 40) * tot })
    }
    altitudes(amostras.map(a => a.p)).then(es => setAlt(es.map((e, i) => ({ d: amostras[i].d, e })))).catch(() => aviso('Relevo indisponível sem internet'))
  }, [modo, pts])

  const W = 300, H = 90, emin = Math.min(...alt.map(a => a.e)), emax = Math.max(...alt.map(a => a.e)), dm = alt.length ? alt[alt.length - 1].d : 1
  const linha = alt.map((a, i) => `${i ? 'L' : 'M'}${((a.d / dm) * W).toFixed(1)} ${(6 + (1 - (a.e - emin) / Math.max(1, emax - emin)) * (H - 12)).toFixed(1)}`).join(' ')

  return (
    <>
      <div className="absolute right-3 top-24 z-[6] flex flex-col gap-1 rounded-2xl bg-[rgb(255_255_255/0.96)] p-1 shadow-[var(--fy-shadow)]" role="toolbar" aria-label="Medir no mapa">
        {FERRAMENTAS.map(([k, n, Ic]) => (
          <button key={k} type="button" aria-pressed={modo === k} title={n} aria-label={n} onClick={() => { limpa(); setModo(modo === k ? null : k) }}
            className={`grid h-9 w-9 place-items-center rounded-xl ${modo === k ? 'bg-[var(--fy-950)] text-white' : 'hover:bg-muted'}`}><Ic className="h-[18px] w-[18px]" /></button>
        ))}
      </div>
      <AnimatePresence>
        {modo && (
          <motion.div initial={{ opacity: 0, y: -8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} className="absolute right-16 top-24 z-[6] w-[320px] rounded-2xl bg-[rgb(255_255_255/0.97)] p-3 text-[13px] shadow-[var(--fy-pop)]">
            <div className="flex items-center justify-between gap-2"><b>{FERRAMENTAS.find(f => f[0] === modo)![1]}</b><button type="button" aria-label="Fechar medição" onClick={() => { limpa(); setModo(null) }} className="grid h-7 w-7 place-items-center rounded-full hover:bg-muted"><X className="h-4 w-4" /></button></div>
            {!pts.length && <p className="mt-1 text-muted-foreground">{modo === 'coord' ? 'Toque num ponto do mapa.' : modo === 'area' ? 'Toque nos cantos da área.' : 'Toque nos pontos da linha.'}</p>}
            {modo === 'regua' && pts.length > 1 && <p className="mt-1 text-[22px] font-semibold tabular-nums">{dist >= 1000 ? num(dist / 1000, 2) + ' km' : num(dist, 0) + ' m'}</p>}
            {modo === 'area' && pts.length >= 3 && <div className="mt-1 grid grid-cols-2 gap-2"><div><p className="text-muted-foreground">Área</p><p className="text-[20px] font-semibold tabular-nums">{area(ha, u)}</p></div><div><p className="text-muted-foreground">NDVI médio</p><p className="text-[20px] font-semibold tabular-nums">{ndvi != null ? num(ndvi) : '-'}</p></div></div>}
            {modo === 'perfil' && alt.length > 1 && <>
              <p className="mt-1 text-muted-foreground">{num(dm / 1000, 2)} km · de {num(emin, 0)} a {num(emax, 0)} m (desnível {num(emax - emin, 0)} m)</p>
              <svg viewBox={`0 0 ${W} ${H}`} className="mt-1 h-auto w-full" role="img" aria-label="Perfil de elevação da linha"><path d={`${linha} L${W} ${H} L0 ${H} Z`} fill="rgb(216 179 101 / .3)" /><path d={linha} fill="none" stroke="#8c510a" strokeWidth={2} /></svg>
            </>}
            {modo === 'coord' && pts[0] && <div className="mt-1 flex items-center gap-2"><code className="flex-1 rounded-lg bg-muted px-2 py-1.5 tabular-nums">{pts[0][1].toFixed(6)}, {pts[0][0].toFixed(6)}</code>
              <button type="button" aria-label="Copiar coordenada" onClick={() => navigator.clipboard.writeText(`${pts[0][1].toFixed(6)}, ${pts[0][0].toFixed(6)}`).then(() => aviso('Coordenada copiada'), () => aviso('Não consegui copiar'))} className="grid h-8 w-8 place-items-center rounded-lg bg-muted"><Copy className="h-4 w-4" /></button></div>}
            {pts.length > 0 && modo !== 'coord' && <button type="button" onClick={limpa} className="mt-2 text-[12.5px] font-semibold text-[var(--fy-text)]">Recomeçar</button>}
          </motion.div>
        )}
      </AnimatePresence>
    </>
  )
}
