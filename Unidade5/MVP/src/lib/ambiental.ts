import { grade, passagens } from './indices'
import type { LngLat } from './geo'

/* Uso do solo e alerta de desmatamento pelas próprias cenas Sentinel-2 (NDVI na seca e com a lavoura de pé).
   Regras simples: mata = verde já na seca; lavoura = solo na seca e verde na safra; solo = sem verde nas duas. */

export const CLASSES_USO = [
  { id: 'lavoura', nome: 'Lavoura', cor: [232, 177, 13] },
  { id: 'mata', nome: 'Mata nativa', cor: [27, 94, 48] },
  { id: 'pasto', nome: 'Pasto e campo', cor: [166, 205, 120] },
  { id: 'solo', nome: 'Solo exposto e estradas', cor: [156, 98, 60] },
] as const

const haCel = (w: number, h: number) => (6404 / w) * (5549 / h) / 10000

/** Datas de referência: a primeira passagem seca de cada safra (out) e a data atual. */
async function datas(atual: string) {
  const ps = await passagens()
  const seca26 = ps.filter(p => p.safra === '2526').map(p => p.d)[0], seca25 = ps.filter(p => p.safra === '2425').map(p => p.d)[0]
  return { seca26, seca25, atual }
}

export async function usoDoSolo(atual: string) {
  const { seca26 } = await datas(atual)
  const [a, b] = await Promise.all([grade(seca26, 'ndvi'), grade(atual, 'ndvi')])
  const c = document.createElement('canvas'); c.width = a.w; c.height = a.h
  const x = c.getContext('2d')!, im = x.createImageData(a.w, a.h), cont = [0, 0, 0, 0]
  for (let i = 0; i < a.v.length; i++) {
    const s = a.v[i], v = b.v[i]
    const k = v < 0.3 && s < 0.3 ? 3 : s >= 0.55 && v >= 0.55 ? 1 : (s < 0.4 && v >= 0.55) || (v - s > 0.3) ? 0 : 2
    cont[k]++; im.data.set([...CLASSES_USO[k].cor, 200], i * 4)
  }
  x.putImageData(im, 0, 0)
  const hc = haCel(a.w, a.h)
  return { url: c.toDataURL('image/png'), ha: cont.map(n => n * hc), seca: seca26 }
}

/** Mata na seca de 2024 (NDVI ≥ 0,55) que virou solo ou lavoura na seca de 2025 (NDVI < 0,35). */
export async function desmatamento(atual: string) {
  const { seca25, seca26 } = await datas(atual)
  if (!seca25 || !seca26) return null
  const [a, b] = await Promise.all([grade(seca25, 'ndvi'), grade(seca26, 'ndvi')])
  const c = document.createElement('canvas'); c.width = a.w; c.height = a.h
  const x = c.getContext('2d')!, im = x.createImageData(a.w, a.h)
  let n = 0
  for (let i = 0; i < a.v.length; i++) if (a.v[i] >= 0.55 && b.v[i] < 0.35) { n++; im.data.set([220, 38, 38, 235], i * 4) }
  x.putImageData(im, 0, 0)
  return { url: c.toDataURL('image/png'), ha: n * haCel(a.w, a.h), de: seca25, ate: seca26 }
}

/** Lê o primeiro polígono de um GeoJSON exportado do SICAR (reserva legal, APP). */
export function leCar(txt: string): { nome: string; contorno: LngLat[] }[] {
  const j = JSON.parse(txt), out: { nome: string; contorno: LngLat[] }[] = []
  for (const f of j.features || [j]) {
    const g = f.geometry || f, nome = String(f.properties?.tema || f.properties?.nome || f.properties?.NOM_TEMA || 'Área do CAR')
    const anel = g.type === 'Polygon' ? g.coordinates[0] : g.type === 'MultiPolygon' ? g.coordinates[0][0] : null
    if (anel) out.push({ nome, contorno: anel.map((c: number[]) => [c[0], c[1]] as LngLat) })
  }
  return out
}

/** Exemplo de reserva legal para a demonstração: contorno da maior mancha contínua de mata da cena (marcado como exemplo). */
export async function reservaExemplo(atual: string): Promise<LngLat[] | null> {
  const { seca26 } = await datas(atual)
  const [a, b] = await Promise.all([grade(seca26, 'ndvi'), grade(atual, 'ndvi')])
  const { w, h } = a, mata = new Uint8Array(w * h)
  for (let i = 0; i < mata.length; i++) mata[i] = a.v[i] >= 0.55 && b.v[i] >= 0.55 ? 1 : 0
  const vis = new Uint8Array(w * h); let maior: number[] = []
  for (let s = 0; s < mata.length; s++) {
    if (!mata[s] || vis[s]) continue
    const fila = [s], cel: number[] = []; vis[s] = 1
    while (fila.length) { const i = fila.pop()!; cel.push(i); const x = i % w, y = (i / w) | 0
      for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const nx = x + dx, ny = y + dy, j = ny * w + nx; if (nx >= 0 && ny >= 0 && nx < w && ny < h && mata[j] && !vis[j]) { vis[j] = 1; fila.push(j) } } }
    if (cel.length > maior.length) maior = cel
  }
  if (maior.length < 30) return null
  // casco convexo (monotone chain) das células da mancha
  const pts = maior.map(i => [i % w, (i / w) | 0]).sort((p, q) => p[0] - q[0] || p[1] - q[1])
  const cruz = (o: number[], p: number[], q: number[]) => (p[0] - o[0]) * (q[1] - o[1]) - (p[1] - o[1]) * (q[0] - o[0])
  const lo: number[][] = [], hi: number[][] = []
  for (const p of pts) { while (lo.length >= 2 && cruz(lo[lo.length - 2], lo[lo.length - 1], p) <= 0) lo.pop(); lo.push(p) }
  for (const p of [...pts].reverse()) { while (hi.length >= 2 && cruz(hi[hi.length - 2], hi[hi.length - 1], p) <= 0) hi.pop(); hi.push(p) }
  const casco = lo.slice(0, -1).concat(hi.slice(0, -1))
  const { BBOX } = await import('./geo'), [W, S, E, N] = BBOX
  return casco.map(([x, y]) => [W + ((x + 0.5) / w) * (E - W), N - ((y + 0.5) / h) * (N - S)] as LngLat)
}
