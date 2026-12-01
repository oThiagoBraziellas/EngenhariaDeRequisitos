import { useEffect, useState } from 'react'
import type { Clima, Talhao } from './dados'
import type { LngLat, Pct } from './geo'
import { carrega } from './ndvi'

/* Diagnóstico do talhão. Real: grades NDVI do Sentinel-2, relevo dos Terrain Tiles, clima do Open-Meteo.
   Estimado (regras simples, marcado na tela): risco de pragas, balanço hídrico, produtividade. */

// cores das camadas (as mesmas das legendas)
export const COR_ZONA = { alta: [26, 152, 80], media: [254, 224, 139], baixa: [215, 48, 39] } as const
export const RAMPA_ESTRESSE: [number, number[]][] = [[0, [69, 117, 180]], [0.25, [145, 191, 219]], [0.5, [254, 224, 144]], [0.75, [252, 141, 89]], [1, [215, 48, 39]]]
export const rgb = (c: readonly number[]) => `rgb(${c.join(',')})`
function rampa(st: [number, number[]][], v: number) {
  for (let i = 1; i < st.length; i++) if (v <= st[i][0]) {
    const [a, ca] = st[i - 1], [b, cb] = st[i], f = (v - a) / (b - a)
    return ca.map((c, k) => Math.round(c + (cb[k] - c) * f))
  }
  return st[st.length - 1][1]
}
export const corEstresse = (v: number) => rgb(rampa(RAMPA_ESTRESSE, Math.max(0, Math.min(1, v))))

export interface Grade {
  hist: number[]                 // 20 faixas de NDVI entre 0,3 e 1 (a primeira junta tudo abaixo de 0,3), fração da área
  p10: number; p50: number; p90: number
  zonas: { alta: number; media: number; baixa: number } // fração da área
  corte: [number, number]        // NDVI que separa baixa|média|alta
  estresse: number               // índice médio 0–1
  estresseArea: number           // fração com índice ≥ 0,5
  urlZonas: string; urlEstresse: string
}

/** Zonas de manejo (relativas à mediana do NDVI dentro do talhão) e estresse (queda em relação ao p90 do próprio talhão). */
export async function analisaGrade(pct: Pct[], data: string): Promise<Grade | null> {
  if (pct.length < 3) return null
  const g = await carrega(data)
  const c = document.createElement('canvas'); c.width = g.w; c.height = g.h
  const x = c.getContext('2d', { willReadFrequently: true })!
  x.beginPath(); pct.forEach((q, i) => x[i ? 'lineTo' : 'moveTo']((q[0] / 100) * g.w, (q[1] / 100) * g.h)); x.closePath(); x.fill()
  const m = x.getImageData(0, 0, g.w, g.h).data
  const idx: number[] = []
  for (let i = 0; i < g.w * g.h; i++) if (m[i * 4 + 3] > 127) idx.push(i)
  if (idx.length < 3) return null
  const vs = idx.map(i => g.v[i] / 250).sort((a, b) => a - b)
  const q = (p: number) => vs[Math.min(vs.length - 1, Math.floor(p * vs.length))]
  // zonas pela mediana: baixa = 7% ou mais abaixo dela, alta = até 2% abaixo ou acima (talhão uniforme não vira 1/3 vermelho)
  const p10 = q(0.1), p50 = q(0.5), p90 = q(0.9), c1 = p50 * 0.93, c2 = p50 * 0.98
  const hist = new Array(20).fill(0)
  vs.forEach(v => { hist[Math.max(0, Math.min(19, Math.floor((v - 0.3) / 0.035)))]++ })
  const zi = x.createImageData(g.w, g.h), ei = x.createImageData(g.w, g.h)
  const z = { alta: 0, media: 0, baixa: 0 }
  let soma = 0, alto = 0
  for (const i of idx) {
    const v = g.v[i] / 250
    const k = v < c1 ? 'baixa' : v < c2 ? 'media' : 'alta'
    z[k]++; zi.data.set([...COR_ZONA[k], 210], i * 4)
    // estresse: quanto a célula ficou abaixo do melhor do talhão (p90), escalado em 0,25 de NDVI
    const s = Math.max(0, Math.min(1, (p90 - v) / 0.25))
    soma += s; if (s >= 0.5) alto++
    ei.data.set([...rampa(RAMPA_ESTRESSE, s), 215], i * 4)
  }
  const img = (d: ImageData) => { x.clearRect(0, 0, g.w, g.h); x.putImageData(d, 0, 0); return c.toDataURL('image/png') }
  const n = idx.length
  return {
    hist: hist.map(h => h / n), p10, p50, p90, corte: [c1, c2],
    zonas: { alta: z.alta / n, media: z.media / n, baixa: z.baixa / n },
    estresse: soma / n, estresseArea: alto / n, urlZonas: img(zi), urlEstresse: img(ei),
  }
}

export interface Relevo { min: number; max: number; media: number; dec: number; decMax: number; amostras: number; url: string; cantos: [LngLat, LngLat, LngLat, LngLat] }
export const RAMPA_RELEVO: [number, number[]][] = [[0, [27, 120, 55]], [0.25, [166, 219, 160]], [0.5, [254, 224, 139]], [0.75, [216, 179, 101]], [1, [140, 81, 10]]]
const tiles = new Map<string, Promise<Uint8ClampedArray>>()
function tile(z: number, tx: number, ty: number) {
  const k = `${z}/${tx}/${ty}`
  let p = tiles.get(k)
  if (!p) {
    p = new Promise((ok, erro) => {
      const im = new Image(); im.crossOrigin = 'anonymous'
      im.onload = () => {
        const c = document.createElement('canvas'); c.width = 256; c.height = 256
        const x = c.getContext('2d', { willReadFrequently: true })!; x.drawImage(im, 0, 0)
        ok(x.getImageData(0, 0, 256, 256).data)
      }
      im.onerror = () => { tiles.delete(k); erro(new Error('relevo ' + k)) }
      im.src = `https://s3.amazonaws.com/elevation-tiles-prod/terrarium/${k}.png`
    })
    tiles.set(k, p)
  }
  return p
}
function dentro([x, y]: LngLat, p: LngLat[]) {
  let d = false
  for (let i = 0, j = p.length - 1; i < p.length; j = i++)
    if ((p[i][1] > y) !== (p[j][1] > y) && x < ((p[j][0] - p[i][0]) * (y - p[i][1])) / (p[j][1] - p[i][1]) + p[i][0]) d = !d
  return d
}
/** Altitude e declividade dentro do contorno (modelo de terreno aberto, ~9 m por pixel no zoom 14). */
export async function analisaRelevo(contorno: LngLat[]): Promise<Relevo | null> {
  const Z = 14, n = 2 ** Z
  const px = ([lng, lat]: LngLat): LngLat => {
    const r = (lat * Math.PI) / 180
    return [((lng + 180) / 360) * n * 256, ((1 - Math.log(Math.tan(r) + 1 / Math.cos(r)) / Math.PI) / 2) * n * 256]
  }
  const ps = contorno.map(px)
  const x0 = Math.floor(Math.min(...ps.map(p => p[0]))), x1 = Math.ceil(Math.max(...ps.map(p => p[0])))
  const y0 = Math.floor(Math.min(...ps.map(p => p[1]))), y1 = Math.ceil(Math.max(...ps.map(p => p[1])))
  if ((x1 - x0) * (y1 - y0) > 400 * 400) return null
  const cache = new Map<string, Uint8ClampedArray>()
  for (let tx = Math.floor(x0 / 256); tx <= Math.floor(x1 / 256); tx++)
    for (let ty = Math.floor(y0 / 256); ty <= Math.floor(y1 / 256); ty++) cache.set(tx + '/' + ty, await tile(Z, tx, ty))
  const elev = (X: number, Y: number) => {
    const d = cache.get(Math.floor(X / 256) + '/' + Math.floor(Y / 256)); if (!d) return NaN
    const i = ((Y % 256) * 256 + (X % 256)) * 4
    return d[i] * 256 + d[i + 1] + d[i + 2] / 256 - 32768
  }
  const poly = ps
  const lat = contorno[0][1], m = (156543.03392 * Math.cos((lat * Math.PI) / 180)) / n // metros por pixel
  let mn = Infinity, mx = -Infinity, s = 0, ds = 0, dmax = 0, k = 0
  const pts: [number, number, number, number, number][] = [] // X, Y, elevação, gx, gy
  for (let Y = y0 + 1; Y < y1 - 1; Y++) for (let X = x0 + 1; X < x1 - 1; X++) {
    if (!dentro([X + 0.5, Y + 0.5], poly)) continue
    const e = elev(X, Y); if (Number.isNaN(e)) continue
    const gx = (elev(X + 1, Y) - elev(X - 1, Y)) / (2 * m), gy = (elev(X, Y + 1) - elev(X, Y - 1)) / (2 * m)
    const dec = Math.hypot(gx, gy) * 100 // declividade em %
    mn = Math.min(mn, e); mx = Math.max(mx, e); s += e; ds += dec; dmax = Math.max(dmax, dec); k++
    pts.push([X, Y, e, gx, gy])
  }
  if (!k) return null
  // mapa de altitude colorido (rampa verde-marrom no intervalo do talhão) com sombreamento vindo do noroeste
  const W = x1 - x0, H = y1 - y0, c = document.createElement('canvas'); c.width = W; c.height = H
  const ctx = c.getContext('2d')!, im = ctx.createImageData(W, H)
  for (const [X, Y, e, gx, gy] of pts) {
    const cor = rampa(RAMPA_RELEVO, mx > mn ? (e - mn) / (mx - mn) : 0.5)
    const nx = -gx * 4, ny = -gy * 4, sombra = Math.max(0.8, Math.min(1.08, 0.95 + (nx * -0.7 + ny * -0.7) / Math.hypot(nx, ny, 1) * 0.2))
    im.data.set([...cor.map(v => Math.min(255, Math.round(v * sombra))), 225], ((Y - y0) * W + (X - x0)) * 4)
  }
  ctx.putImageData(im, 0, 0)
  const ll = (X: number, Y: number): LngLat => [(X / (n * 256)) * 360 - 180, (Math.atan(Math.sinh(Math.PI * (1 - (2 * Y) / (n * 256)))) * 180) / Math.PI]
  return { min: mn, max: mx, media: s / k, dec: ds / k, decMax: dmax, amostras: k, url: c.toDataURL('image/png'), cantos: [ll(x0, y0), ll(x1, y0), ll(x1, y1), ll(x0, y1)] }
}
export const classeDecliv = (d: number) => d < 3 ? 'Plano' : d < 8 ? 'Suave ondulado' : d < 20 ? 'Ondulado' : 'Forte ondulado'

export interface Risco { nome: string; tipo: 'Praga' | 'Doença'; risco: number; motivo: string; olhar: string }
const nivel = (r: number) => r >= 0.66 ? 'Alto' : r >= 0.33 ? 'Médio' : 'Baixo'
export const nivelRisco = nivel
/** Risco por clima e fase da cultura (regras agronômicas simples). */
export function riscoPragas(cult: string, clima: Clima[], fase: string): Risco[] {
  const umid = clima.filter(c => c.ur >= 88).length, n = clima.length
  const tmed = clima.reduce((s, c) => s + (c.tmax + c.tmin) / 2, 0) / n
  const tmin = clima.reduce((s, c) => s + c.tmin, 0) / n
  const chuva = clima.reduce((s, c) => s + c.chuva, 0)
  const secos = clima.filter(c => c.chuva < 1).length
  const lim = (v: number) => Math.max(0.05, Math.min(0.95, v))
  if (cult === 'Milho') return ([
    { nome: 'Cigarrinha-do-milho', tipo: 'Praga', risco: lim((tmed - 20) / 8), motivo: `temperatura média de ${tmed.toFixed(0)} °C`, olhar: 'insetos no cartucho e folhas com estrias' },
    { nome: 'Lagarta-do-cartucho', tipo: 'Praga', risco: lim((tmed - 18) / 9 + secos / n / 2), motivo: `${secos} dias sem chuva e calor`, olhar: 'raspagem nas folhas e fezes no cartucho' },
    { nome: 'Ferrugem-polissora', tipo: 'Doença', risco: lim(umid / n * 1.3), motivo: `${umid} de ${n} dias úmidos`, olhar: 'pústulas alaranjadas nas folhas' },
    { nome: 'Mancha-branca', tipo: 'Doença', risco: lim(umid / n), motivo: 'umidade alta e noites amenas', olhar: 'manchas aquosas que secam e ficam claras' },
  ] as Risco[]).sort((a, b) => b.risco - a.risco)
  const vigor = fase === 'Pleno vigor' || fase === 'Enchimento'
  return ([
    { nome: 'Ferrugem-asiática', tipo: 'Doença', risco: lim((umid / n * 1.5 + (vigor ? 0.15 : 0)) * (tmin >= 15 && tmin <= 24 ? 1 : 0.6)), motivo: `${umid} de ${n} dias com umidade ≥ 88% e noites de ${tmin.toFixed(0)} °C`, olhar: 'pústulas na face de baixo das folhas do baixeiro' },
    { nome: 'Percevejo-marrom', tipo: 'Praga', risco: lim((vigor ? 0.35 : 0.1) + (tmed - 22) / 12), motivo: `fase de ${fase.toLowerCase()} e ${tmed.toFixed(0)} °C de média`, olhar: 'pano de batida: 2 percevejos por metro é o nível de controle' },
    { nome: 'Lagarta-falsa-medideira', tipo: 'Praga', risco: lim((tmed - 20) / 10 + 0.1), motivo: 'calor e lavoura fechada', olhar: 'desfolha acima de 30% no pano de batida' },
    { nome: 'Mofo-branco', tipo: 'Doença', risco: lim(umid / n * (tmin < 20 ? 1.1 : 0.5)), motivo: tmin < 20 ? 'umidade alta e noites frescas' : 'noites quentes reduzem o risco', olhar: 'micélio branco na haste perto do solo' },
    { nome: 'Mosca-branca', tipo: 'Praga', risco: lim(secos / n - chuva / 200), motivo: `${secos} dias secos, ${chuva.toFixed(0)} mm de chuva`, olhar: 'adultos no verso das folhas do terço superior' },
  ] as Risco[]).sort((a, b) => b.risco - a.risco)
}

export interface Balanco { dias: { d: string; chuva: number; etc: number }[]; chuva: number; etc: number; saldo: number; indice: number; status: string }
/** Balanço hídrico simples: ETo de Hargreaves × Kc da fase, contra a chuva do período. */
export function balancoHidrico(clima: Clima[], lat: number, kc: number): Balanco {
  const fi = (lat * Math.PI) / 180
  const dias = clima.map(c => {
    const j = Math.round((+new Date(c.d) - +new Date(c.d.slice(0, 4) + '-01-01')) / 864e5) + 1
    const dr = 1 + 0.033 * Math.cos((2 * Math.PI * j) / 365), del = 0.409 * Math.sin((2 * Math.PI * j) / 365 - 1.39)
    const ws = Math.acos(-Math.tan(fi) * Math.tan(del))
    const ra = ((24 * 60) / Math.PI) * 0.082 * dr * (ws * Math.sin(fi) * Math.sin(del) + Math.cos(fi) * Math.cos(del) * Math.sin(ws)) * 0.408
    const eto = 0.0023 * ((c.tmax + c.tmin) / 2 + 17.8) * Math.sqrt(Math.max(0, c.tmax - c.tmin)) * ra
    return { d: c.d, chuva: c.chuva, etc: eto * kc }
  })
  const chuva = dias.reduce((s, d) => s + d.chuva, 0), etc = dias.reduce((s, d) => s + d.etc, 0), saldo = chuva - etc
  const indice = Math.max(0, Math.min(1, -saldo / etc)) // 0 = sem déficit, 1 = sem chuva nenhuma
  return { dias, chuva, etc, saldo, indice, status: indice < 0.15 ? 'Sem estresse' : indice < 0.4 ? 'Estresse leve' : indice < 0.7 ? 'Estresse moderado' : 'Estresse severo' }
}

export const kcDaFase = (cult: string, fase: string) => cult === 'Milho' ? (fase === 'Pleno vigor' ? 1.15 : 0.8) : ({ Plantio: 0.4, 'Emergência': 0.6, 'Pleno vigor': 1.1, Enchimento: 1.0, Colheita: 0.5 } as Record<string, number>)[fase] ?? 0.8
export const grausDia = (clima: Clima[], base: number) => clima.reduce((s, c) => s + Math.max(0, (c.tmax + c.tmin) / 2 - base), 0)
/** Estimativa grosseira pela relação NDVI de pico x produtividade (sc/ha); serve para comparar talhões, não para vender a safra. */
export const produtividade = (cult: string, ndviPico: number) => cult === 'Milho'
  ? Math.max(60, Math.min(220, 90 + (ndviPico - 0.6) * 380))
  : Math.max(25, Math.min(85, 40 + (ndviPico - 0.6) * 130))

export function useGrade(t: Talhao | undefined, data: string) {
  const [g, setG] = useState<Grade | null>(null)
  useEffect(() => {
    let vivo = true; setG(null)
    if (t && t.ndviSim == null) analisaGrade(t.pct, data).then(r => { if (vivo) setG(r) }).catch(() => { if (vivo) setG(null) })
    return () => { vivo = false }
  }, [t, data])
  return g
}
export function useRelevo(t: Talhao | undefined) {
  const [r, setR] = useState<Relevo | null | 'erro'>(null)
  useEffect(() => {
    let vivo = true; setR(null)
    if (t) analisaRelevo(t.contorno).then(v => { if (vivo) setR(v ?? 'erro') }).catch(() => { if (vivo) setR('erro') })
    return () => { vivo = false }
  }, [t])
  return r
}
