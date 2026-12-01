import type { Talhao } from './dados'
import { BBOX, type LngLat } from './geo'
import { celulas, corDaRampa, grade } from './indices'

/* Solo: grade de amostragem, laudo por ponto, mapa interpolado (IDW) e calagem.
   Faixas de interpretação usuais para o Cerrado (argiloso), arredondadas para leitura. */

export interface Laudo { ponto: LngLat; ph: number; p: number; k: number; mo: number; v: number; ctc: number; exemplo?: boolean }
export type Atributo = 'ph' | 'p' | 'k' | 'mo' | 'v'
export const ATRIBUTOS: Record<Atributo, { nome: string; unidade: string; min: number; max: number; faixas: [number, string][]; casas: number }> = {
  ph: { nome: 'pH (CaCl₂)', unidade: '', min: 4.2, max: 6.2, casas: 1, faixas: [[4.4, 'Muito baixo'], [4.9, 'Baixo'], [5.5, 'Adequado'], [99, 'Alto']] },
  v: { nome: 'Saturação por bases (V%)', unidade: '%', min: 20, max: 70, casas: 0, faixas: [[35, 'Baixo'], [50, 'Médio'], [60, 'Adequado'], [999, 'Alto']] },
  p: { nome: 'Fósforo (P Mehlich)', unidade: 'mg/dm³', min: 2, max: 30, casas: 1, faixas: [[8, 'Baixo'], [15, 'Médio'], [25, 'Adequado'], [999, 'Alto']] },
  k: { nome: 'Potássio (K)', unidade: 'mg/dm³', min: 20, max: 150, casas: 0, faixas: [[40, 'Baixo'], [80, 'Médio'], [120, 'Adequado'], [999, 'Alto']] },
  mo: { nome: 'Matéria orgânica', unidade: 'g/dm³', min: 15, max: 45, casas: 0, faixas: [[20, 'Baixa'], [30, 'Média'], [40, 'Adequada'], [999, 'Alta']] },
}
export const RAMPA_SOLO: [number, number[]][] = [[0, [215, 48, 39]], [0.35, [252, 141, 89]], [0.6, [254, 224, 139]], [0.8, [145, 207, 96]], [1, [26, 152, 80]]]
export const classe = (a: Atributo, v: number) => ATRIBUTOS[a].faixas.find(([lim]) => v < lim)?.[1] ?? ''

/** Grade regular de amostragem: 1 ponto a cada ~4 ha, no centro de cada célula da grade que cai dentro do talhão. */
export function gradeAmostragem(t: Talhao, haPorPonto = 4): LngLat[] {
  const lado = Math.sqrt(haPorPonto * 10000) // metros
  const xs = t.contorno.map(p => p[0]), ys = t.contorno.map(p => p[1])
  const dLat = lado / 111320, dLng = lado / (111320 * Math.cos((t.centro[1] * Math.PI) / 180))
  const dentro = ([x, y]: LngLat) => { let r = false; const p = t.contorno; for (let i = 0, j = p.length - 1; i < p.length; j = i++) if ((p[i][1] > y) !== (p[j][1] > y) && x < ((p[j][0] - p[i][0]) * (y - p[i][1])) / (p[j][1] - p[i][1]) + p[i][0]) r = !r; return r }
  const out: LngLat[] = []
  for (let y = Math.min(...ys) + dLat / 2; y < Math.max(...ys); y += dLat) for (let x = Math.min(...xs) + dLng / 2; x < Math.max(...xs); x += dLng) if (dentro([x, y])) out.push([x, y])
  return out
}

/** Laudo de exemplo: acompanha o vigor da imagem (onde a lavoura é pior, o solo tende a estar mais ácido e pobre). */
export async function laudosExemplo(t: Talhao, pontos: LngLat[], data: string): Promise<Laudo[]> {
  const g = await grade(data, 'ndvi'), [W, S, E, N] = BBOX
  const vs = Array.from(celulas(t.pct, g.w, g.h), i => g.v[i]).sort((a, b) => a - b), med = vs[Math.floor(vs.length / 2)] || 0.6
  return pontos.map((p, i) => {
    const gx = Math.min(g.w - 1, Math.max(0, Math.floor(((p[0] - W) / (E - W)) * g.w))), gy = Math.min(g.h - 1, Math.max(0, Math.floor(((N - p[1]) / (N - S)) * g.h)))
    const rel = Math.max(-1, Math.min(1, (g.v[gy * g.w + gx] - med) / 0.15)) // -1 pior, +1 melhor que a mediana
    const h = ((i * 7919 + t.num * 104729) % 1000) / 1000 - 0.5 // ruído determinístico
    const v = 45 + rel * 10 + h * 8, ctc = 8.5 + h * 1.5
    return { ponto: p, ph: +(5.0 + rel * 0.35 + h * 0.3).toFixed(1), v: Math.round(v), ctc: +ctc.toFixed(1), p: +(13 + rel * 6 + h * 5).toFixed(1), k: Math.round(80 + rel * 30 + h * 25), mo: Math.round(28 + rel * 5 + h * 4), exemplo: true }
  })
}

/** Calcário (t/ha) pelo método da saturação por bases: NC = (V2 − V1) × CTC / PRNT. */
export const calagem = (l: Pick<Laudo, 'v' | 'ctc'>, v2 = 60, prnt = 85) => Math.max(0, ((v2 - l.v) * l.ctc) / prnt)

/** Mapa interpolado (IDW) de um atributo dentro do talhão, imagem do tamanho da cena. */
export async function mapaSolo(t: Talhao, laudos: Laudo[], a: Atributo, data: string) {
  const g = await grade(data, 'ndvi'), ids = celulas(t.pct, g.w, g.h), [W, S, E, N] = BBOX, cfg = ATRIBUTOS[a]
  const c = document.createElement('canvas'); c.width = g.w; c.height = g.h
  const x = c.getContext('2d')!, im = x.createImageData(g.w, g.h)
  const pts = laudos.map(l => ({ x: ((l.ponto[0] - W) / (E - W)) * g.w, y: ((N - l.ponto[1]) / (N - S)) * g.h, v: l[a] }))
  const cont = [0, 0, 0, 0]
  for (const i of ids) {
    const cx = i % g.w, cy = Math.floor(i / g.w)
    let sw = 0, sv = 0
    for (const p of pts) { const w = 1 / ((p.x - cx) ** 2 + (p.y - cy) ** 2 + 0.5) ** 1.5; sw += w; sv += w * p.v }
    const v = sw ? sv / sw : cfg.min
    im.data.set([...corDaRampa(RAMPA_SOLO, (v - cfg.min) / (cfg.max - cfg.min)), 220], i * 4)
    cont[Math.max(0, cfg.faixas.findIndex(([lim]) => v < lim))]++
  }
  x.putImageData(im, 0, 0)
  return { url: c.toDataURL('image/png'), frac: cont.map(n => n / Math.max(1, ids.length)) }
}

/** Mapa interpolado (IDW) de valores quaisquer (ex.: produtividade da colhedora), com a rampa vermelho-verde. */
export async function mapaValores(t: Talhao, pts0: { pos: LngLat; v: number }[], vmin: number, vmax: number, data: string) {
  const g = await grade(data, 'ndvi'), ids = celulas(t.pct, g.w, g.h), [W, S, E, N] = BBOX
  const c = document.createElement('canvas'); c.width = g.w; c.height = g.h
  const x = c.getContext('2d')!, im = x.createImageData(g.w, g.h)
  // muitos pontos de colhedora: usa só os que caem perto do talhão e até 1500 deles
  const pts = pts0.map(p => ({ x: ((p.pos[0] - W) / (E - W)) * g.w, y: ((N - p.pos[1]) / (N - S)) * g.h, v: p.v })).filter((_, i, a) => a.length < 1500 || i % Math.ceil(a.length / 1500) === 0)
  for (const i of ids) {
    const cx = i % g.w, cy = Math.floor(i / g.w)
    let sw = 0, sv = 0
    for (const p of pts) { const w = 1 / ((p.x - cx) ** 2 + (p.y - cy) ** 2 + 0.5) ** 1.5; sw += w; sv += w * p.v }
    im.data.set([...corDaRampa(RAMPA_SOLO, ((sw ? sv / sw : vmin) - vmin) / Math.max(1e-6, vmax - vmin)), 220], i * 4)
  }
  x.putImageData(im, 0, 0)
  return c.toDataURL('image/png')
}
