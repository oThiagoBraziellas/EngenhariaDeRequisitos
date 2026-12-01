import { useEffect, useState } from 'react'
import type { Pct } from './geo'

/* Índices reais do Sentinel-2 L2A (Planetary Computer), grade 325 × 271 (~20 m).
   Cada PNG guarda (índice + 1) / 2 × 250. Gerados por scripts/baixa-indices (ver README). */

export type Indice = 'ndvi' | 'ndwi' | 'ndre' | 'msavi'
export interface Passagem { d: string; safra: '2526' | '2425'; nuvem: number; ndvi: number }

export const INDICES: Record<Indice, { nome: string; curto: string; desc: string; rampa: [number, number[]][]; min: number; max: number }> = {
  ndvi: { nome: 'Vigor (NDVI)', curto: 'NDVI', desc: 'Quantidade de folha verde', min: 0.1, max: 0.95,
    rampa: [[0, [165, 0, 38]], [0.3, [244, 109, 67]], [0.55, [254, 224, 139]], [0.75, [166, 217, 106]], [1, [26, 152, 80]]] },
  ndwi: { nome: 'Água na planta (NDWI)', curto: 'NDWI', desc: 'Umidade da folhagem (B8A × B11)', min: -0.3, max: 0.5,
    rampa: [[0, [140, 81, 10]], [0.3, [216, 179, 101]], [0.5, [246, 232, 195]], [0.7, [128, 205, 193]], [1, [1, 102, 94]]] },
  ndre: { nome: 'Nitrogênio (NDRE)', curto: 'NDRE', desc: 'Clorofila e nitrogênio (red-edge)', min: 0.05, max: 0.6,
    rampa: [[0, [158, 1, 66]], [0.3, [244, 109, 67]], [0.55, [254, 224, 139]], [0.75, [171, 221, 164]], [1, [50, 136, 189]]] },
  msavi: { nome: 'Cobertura (MSAVI)', curto: 'MSAVI', desc: 'Vigor descontando o solo exposto', min: 0, max: 0.9,
    rampa: [[0, [140, 81, 10]], [0.35, [223, 194, 125]], [0.6, [199, 234, 229]], [0.8, [90, 180, 172]], [1, [1, 102, 94]]] },
}

export function corDaRampa(st: [number, number[]][], v: number) {
  const x = Math.max(0, Math.min(1, v))
  for (let i = 1; i < st.length; i++) if (x <= st[i][0]) {
    const [a, ca] = st[i - 1], [b, cb] = st[i], f = (x - a) / (b - a)
    return ca.map((c, k) => Math.round(c + (cb[k] - c) * f))
  }
  return st[st.length - 1][1]
}

let lista: Promise<Passagem[]> | null = null
export function passagens(): Promise<Passagem[]> {
  if (!lista) lista = fetch(`${import.meta.env.BASE_URL}indices/indice.json`).then(r => r.ok ? r.json() : []).catch(() => [])
  return lista
}
export function usePassagens() {
  const [p, setP] = useState<Passagem[]>([])
  useEffect(() => { passagens().then(setP) }, [])
  return p
}

interface Grade { w: number; h: number; v: Float32Array }
const cache = new Map<string, Promise<Grade>>()
export function grade(d: string, idx: Indice): Promise<Grade> {
  const k = d + idx
  let p = cache.get(k)
  if (!p) {
    p = new Promise((ok, erro) => {
      const im = new Image()
      im.onload = () => {
        const c = document.createElement('canvas'); c.width = im.width; c.height = im.height
        const x = c.getContext('2d', { willReadFrequently: true })!; x.drawImage(im, 0, 0)
        const px = x.getImageData(0, 0, c.width, c.height).data, v = new Float32Array(c.width * c.height)
        for (let i = 0; i < v.length; i++) v[i] = (px[i * 4] / 250) * 2 - 1
        ok({ w: c.width, h: c.height, v })
      }
      im.onerror = () => { cache.delete(k); erro(new Error('índice ' + k)) }
      im.src = `${import.meta.env.BASE_URL}indices/${d}-${idx}.png`
    })
    cache.set(k, p)
  }
  return p
}

/** Células da grade dentro do polígono (em % da cena). */
const mascaras = new Map<string, Int32Array>()
export function celulas(pct: Pct[], w: number, h: number) {
  const k = JSON.stringify(pct) + w
  let m = mascaras.get(k)
  if (!m) {
    const c = document.createElement('canvas'); c.width = w; c.height = h
    const x = c.getContext('2d', { willReadFrequently: true })!
    x.beginPath(); pct.forEach((q, i) => x[i ? 'lineTo' : 'moveTo']((q[0] / 100) * w, (q[1] / 100) * h)); x.closePath(); x.fill()
    const d = x.getImageData(0, 0, w, h).data, ids: number[] = []
    for (let i = 0; i < w * h; i++) if (d[i * 4 + 3] > 127) ids.push(i)
    m = Int32Array.from(ids); mascaras.set(k, m)
  }
  return m
}

/** Média de um índice dentro do talhão numa data. */
export async function mediaIndice(pct: Pct[], d: string, idx: Indice) {
  const g = await grade(d, idx), ids = celulas(pct, g.w, g.h)
  let s = 0; for (const i of ids) s += g.v[i]
  return ids.length ? s / ids.length : NaN
}

export interface Camada { url: string; classes?: { nome: string; cor: number[]; frac: number; de?: number; ate?: number }[]; media: number; hist: number[] }
/** Pinta o índice dentro do talhão com a rampa dele (imagem do tamanho da cena, transparente fora). */
export async function pintaIndice(pct: Pct[], d: string, idx: Indice): Promise<Camada> {
  const g = await grade(d, idx), ids = celulas(pct, g.w, g.h), cfg = INDICES[idx]
  const c = document.createElement('canvas'); c.width = g.w; c.height = g.h
  const x = c.getContext('2d')!, im = x.createImageData(g.w, g.h)
  const hist = new Array(5).fill(0); let s = 0
  for (const i of ids) {
    const t = (g.v[i] - cfg.min) / (cfg.max - cfg.min)
    im.data.set([...corDaRampa(cfg.rampa, t), 235], i * 4)
    hist[Math.max(0, Math.min(4, Math.floor(t * 5)))]++; s += g.v[i]
  }
  x.putImageData(im, 0, 0)
  const n = Math.max(1, ids.length)
  const classes = hist.map((h, k) => ({ nome: '', cor: corDaRampa(cfg.rampa, (k + 0.5) / 5), frac: h / n, de: cfg.min + (k / 5) * (cfg.max - cfg.min), ate: cfg.min + ((k + 1) / 5) * (cfg.max - cfg.min) }))
  return { url: c.toDataURL('image/png'), classes, media: s / n, hist: hist.map(h => h / n) }
}

/* Zonas de manejo em 5 classes pelo NDVI relativo à mediana do talhão. */
export const ZONAS5 = [
  { id: 1, nome: 'Muito baixa', cor: [215, 48, 39], ate: 0.85 },
  { id: 2, nome: 'Baixa', cor: [252, 141, 89], ate: 0.93 },
  { id: 3, nome: 'Média', cor: [254, 224, 139], ate: 0.98 },
  { id: 4, nome: 'Alta', cor: [145, 207, 96], ate: 1.02 },
  { id: 5, nome: 'Muito alta', cor: [26, 152, 80], ate: Infinity },
] as const
export interface Zonas { url: string; classe: Int8Array; ids: Int32Array; w: number; h: number; frac: number[]; mediana: number; limites: number[] }
export async function zonas5(pct: Pct[], d: string): Promise<Zonas> {
  const g = await grade(d, 'ndvi'), ids = celulas(pct, g.w, g.h)
  const vs = Array.from(ids, i => g.v[i]).sort((a, b) => a - b), med = vs[Math.floor(vs.length / 2)] || 0
  const c = document.createElement('canvas'); c.width = g.w; c.height = g.h
  const x = c.getContext('2d')!, im = x.createImageData(g.w, g.h)
  const classe = new Int8Array(g.w * g.h), cont = [0, 0, 0, 0, 0]
  for (const i of ids) {
    const r = g.v[i] / med, k = ZONAS5.findIndex(z => r < z.ate)
    classe[i] = k + 1; cont[k]++
    im.data.set([...ZONAS5[k].cor, 225], i * 4)
  }
  x.putImageData(im, 0, 0)
  return { url: c.toDataURL('image/png'), classe, ids, w: g.w, h: g.h, frac: cont.map(n => n / Math.max(1, ids.length)), mediana: med, limites: ZONAS5.slice(0, 4).map(z => z.ate * med) }
}

/** Média regional: células de lavoura (NDVI > 0,5) da cena inteira que ficam fora dos talhões da fazenda. */
export async function mediaRegiao(talhoes: Pct[][], d: string, idx: Indice = 'ndvi') {
  const g = await grade(d, 'ndvi'), gi = idx === 'ndvi' ? g : await grade(d, idx)
  const fora = new Uint8Array(g.w * g.h).fill(1)
  for (const p of talhoes) for (const i of celulas(p, g.w, g.h)) fora[i] = 0
  let s = 0, n = 0
  for (let i = 0; i < g.v.length; i++) if (fora[i] && g.v[i] > 0.5) { s += gi.v[i]; n++ }
  return n ? s / n : NaN
}

/** Contorno sugerido: cresce a região com NDVI parecido a partir do ponto tocado e devolve o casco convexo (até ~40 cantos). */
export async function contornoAuto(p: [number, number], d: string, limite = 0.07): Promise<[number, number][] | null> {
  const { BBOX } = await import('./geo'), [W, S, E, N] = BBOX
  const g = await grade(d, 'ndvi'), x0 = Math.floor(((p[0] - W) / (E - W)) * g.w), y0 = Math.floor(((N - p[1]) / (N - S)) * g.h)
  if (x0 < 0 || y0 < 0 || x0 >= g.w || y0 >= g.h) return null
  const semente = g.v[y0 * g.w + x0], vis = new Uint8Array(g.w * g.h), fila = [y0 * g.w + x0], cel: number[][] = []
  vis[fila[0]] = 1
  while (fila.length && cel.length < 20000) {
    const i = fila.pop()!, x = i % g.w, y = (i / g.w) | 0; cel.push([x, y])
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const nx = x + dx, ny = y + dy, j = ny * g.w + nx
      if (nx >= 0 && ny >= 0 && nx < g.w && ny < g.h && !vis[j] && Math.abs(g.v[j] - semente) < limite) { vis[j] = 1; fila.push(j) }
    }
  }
  if (cel.length < 12) return null
  const pts = cel.sort((a, b) => a[0] - b[0] || a[1] - b[1])
  const cruz = (o: number[], a: number[], b: number[]) => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0])
  const lo: number[][] = [], hi: number[][] = []
  for (const q of pts) { while (lo.length >= 2 && cruz(lo[lo.length - 2], lo[lo.length - 1], q) <= 0) lo.pop(); lo.push(q) }
  for (const q of [...pts].reverse()) { while (hi.length >= 2 && cruz(hi[hi.length - 2], hi[hi.length - 1], q) <= 0) hi.pop(); hi.push(q) }
  let casco = lo.slice(0, -1).concat(hi.slice(0, -1))
  if (casco.length > 40) casco = casco.filter((_, i) => i % Math.ceil(casco.length / 40) === 0)
  return casco.map(([x, y]) => [W + ((x + 0.5) / g.w) * (E - W), N - ((y + 0.5) / g.h) * (N - S)])
}
