import type { Talhao } from './dados'
import type { LngLat, Pct } from './geo'
import { BBOX, pctParaLngLat, distM } from './geo'
import { celulas, grade, corDaRampa } from './indices'
import { ZONAS, ZONA_POS, ATUAL_ISO, DATA_ATUAL } from './dados'

/* MIP (manejo integrado de pragas): pontos de amostragem, contagens e nível de controle.
   Níveis padrão de referência da Embrapa Soja (pano de batida), editáveis no app. */

export interface PragaMip { id: string; nome: string; unidade: string; nivel: number; cultura: 'Soja' | 'Milho' }
export const PRAGAS_MIP: PragaMip[] = [
  { id: 'percevejo', nome: 'Percevejo-marrom', unidade: 'por metro', nivel: 2, cultura: 'Soja' },
  { id: 'falsa', nome: 'Lagarta-falsa-medideira', unidade: 'por metro', nivel: 20, cultura: 'Soja' },
  { id: 'soja', nome: 'Lagarta-da-soja', unidade: 'por metro', nivel: 20, cultura: 'Soja' },
  { id: 'helicoverpa', nome: 'Helicoverpa', unidade: 'por metro', nivel: 4, cultura: 'Soja' },
  { id: 'cigarrinha', nome: 'Cigarrinha-do-milho', unidade: 'por planta', nivel: 2, cultura: 'Milho' },
  { id: 'cartucho', nome: 'Lagarta-do-cartucho', unidade: '% plantas atacadas', nivel: 20, cultura: 'Milho' },
]
export const ESTADIOS = ['V2', 'V4', 'V6', 'R1', 'R2', 'R3', 'R4', 'R5', 'R6', 'R7', 'R8']

export interface Amostra {
  id: string; talhao: string; data: string; ponto: LngLat
  contagem: Record<string, number>; desfolha: number; severidade: number; inimigos: number; estadio: string
  nota?: string; exemplo?: boolean
}

/** Pontos de amostragem: 1 a cada ~6 ha (mín. 6), sorteados com mais peso onde o NDVI é mais baixo. */
export async function pontosAmostragem(t: Talhao, data: string): Promise<LngLat[]> {
  const g = await grade(data, 'ndvi'), ids = Array.from(celulas(t.pct, g.w, g.h))
  if (!ids.length) return []
  const n = Math.max(6, Math.round(t.ha / 6))
  const vs = ids.map(i => g.v[i]).sort((a, b) => a - b), med = vs[Math.floor(vs.length / 2)]
  // amostragem estratificada determinística: metade nos 30% piores, metade espalhada no resto
  const piores = ids.filter(i => g.v[i] < med * 0.95), resto = ids.filter(i => g.v[i] >= med * 0.95)
  const pega = (arr: number[], k: number) => Array.from({ length: Math.min(k, arr.length) }, (_, j) => arr[Math.floor(((j + 0.5) / k) * arr.length)])
  const sel = [...pega(piores, Math.ceil(n / 2)), ...pega(resto, Math.floor(n / 2))]
  return sel.map(i => pctParaLngLat([((i % g.w) + 0.5) / g.w * 100, (Math.floor(i / g.w) + 0.5) / g.h * 100] as Pct))
}

/** Amostras de exemplo (3 semanas) perto das manchas detectadas: a praga cresce semana a semana perto delas. */
export function amostrasExemplo(t: Talhao, pontos: LngLat[]): Amostra[] {
  const focos = ZONAS.map(z => pctParaLngLat(ZONA_POS(z)))
  const iso = (k: number) => { const d = new Date(ATUAL_ISO + 'T12:00:00'); d.setDate(d.getDate() - k); return d.toISOString().slice(0, 10) }
  const datas = [iso(14), iso(7), iso(0)], est = ['R1', 'R2', 'R3']
  const pr = PRAGAS_MIP.filter(p => p.cultura === t.cult)
  return datas.flatMap((d, s) => pontos.map((p, i) => {
    const perto = Math.max(0, 1 - Math.min(...focos.map(f => distM(p, f))) / 900)
    const h = ((i * 7919 + s * 104729 + t.num * 31) % 97) / 97 // ruído determinístico
    const c: Record<string, number> = {}
    pr.forEach((q, k) => { c[q.id] = Math.round(q.nivel * (0.15 + perto * 1.2 + h * 0.5) * (0.5 + s * 0.35) * (k ? 0.6 : 1)) })
    return { id: `ex-${t.id}-${s}-${i}`, talhao: t.id, data: d, ponto: p, contagem: c, desfolha: Math.round((4 + perto * 18 + h * 6) * (0.6 + s * 0.3)), severidade: Math.round((perto * 2 + h) * (s + 1)), inimigos: Math.round((1 - perto) * 3 + h * 2), estadio: est[s], exemplo: true }
  }))
}

/** Mapa de calor da praga (interpolação IDW das amostras da data, relativo ao nível de controle). */
export async function mapaCalor(t: Talhao, amostras: Amostra[], praga: PragaMip) {
  const g = await grade(DATA_ATUAL, 'ndvi'), ids = celulas(t.pct, g.w, g.h)
  const c = document.createElement('canvas'); c.width = g.w; c.height = g.h
  const x = c.getContext('2d')!, im = x.createImageData(g.w, g.h)
  const [W, S, E, N] = BBOX
  const pts = amostras.map(a => ({ x: ((a.ponto[0] - W) / (E - W)) * g.w, y: ((N - a.ponto[1]) / (N - S)) * g.h, v: (a.contagem[praga.id] ?? 0) / praga.nivel }))
  const rampa: [number, number[]][] = [[0, [26, 152, 80]], [0.5, [254, 224, 139]], [0.8, [252, 141, 89]], [1, [215, 48, 39]]]
  for (const i of ids) {
    const cx = i % g.w, cy = Math.floor(i / g.w)
    let sw = 0, sv = 0
    for (const p of pts) { const d2 = (p.x - cx) ** 2 + (p.y - cy) ** 2 + 1, w = 1 / (d2 * d2); sw += w; sv += w * p.v }
    im.data.set([...corDaRampa(rampa, Math.min(1, (sw ? sv / sw : 0) / 1.2)), 210], i * 4)
  }
  x.putImageData(im, 0, 0)
  return c.toDataURL('image/png')
}
