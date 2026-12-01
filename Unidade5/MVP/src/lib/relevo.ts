import type { LngLat } from './geo'

/* Relevo detalhado a partir do modelo de terreno aberto (Terrain Tiles, zoom 14, ~9 m por pixel):
   curvas de nível (marching squares), caminhos da água (escoamento D8), exposição e erosão. */

export interface Dem { z: Float32Array; w: number; h: number; x0: number; y0: number; m: number; dentro: Uint8Array; ll: (x: number, y: number) => LngLat }
const tiles = new Map<string, Promise<Uint8ClampedArray>>()
function tile(k: string) {
  let p = tiles.get(k)
  if (!p) {
    p = new Promise((ok, erro) => {
      const im = new Image(); im.crossOrigin = 'anonymous'
      im.onload = () => { const c = document.createElement('canvas'); c.width = c.height = 256; const x = c.getContext('2d', { willReadFrequently: true })!; x.drawImage(im, 0, 0); ok(x.getImageData(0, 0, 256, 256).data) }
      im.onerror = () => { tiles.delete(k); erro(new Error('relevo ' + k)) }
      im.src = `https://s3.amazonaws.com/elevation-tiles-prod/terrarium/${k}.png`
    })
    tiles.set(k, p)
  }
  return p
}

/** Grade de altitude cobrindo o talhão com uma margem de 6 px (para o escoamento ver a vizinhança). */
export async function demDoTalhao(contorno: LngLat[]): Promise<Dem | null> {
  const Z = 14, n = 2 ** Z * 256
  const px = ([lng, lat]: LngLat): [number, number] => { const r = (lat * Math.PI) / 180; return [((lng + 180) / 360) * n, ((1 - Math.log(Math.tan(r) + 1 / Math.cos(r)) / Math.PI) / 2) * n] }
  const ps = contorno.map(px)
  const x0 = Math.floor(Math.min(...ps.map(p => p[0]))) - 6, x1 = Math.ceil(Math.max(...ps.map(p => p[0]))) + 6
  const y0 = Math.floor(Math.min(...ps.map(p => p[1]))) - 6, y1 = Math.ceil(Math.max(...ps.map(p => p[1]))) + 6
  const w = x1 - x0, h = y1 - y0
  if (w * h > 500 * 500) return null
  const d = new Map<string, Uint8ClampedArray>()
  for (let tx = Math.floor(x0 / 256); tx <= Math.floor(x1 / 256); tx++) for (let ty = Math.floor(y0 / 256); ty <= Math.floor(y1 / 256); ty++) d.set(tx + '/' + ty, await tile(`${Z}/${tx}/${ty}`))
  const z = new Float32Array(w * h), dentro = new Uint8Array(w * h)
  const inPoly = (x: number, y: number) => { let r = false; for (let i = 0, j = ps.length - 1; i < ps.length; j = i++) if ((ps[i][1] > y) !== (ps[j][1] > y) && x < ((ps[j][0] - ps[i][0]) * (y - ps[i][1])) / (ps[j][1] - ps[i][1]) + ps[i][0]) r = !r; return r }
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const X = x0 + x, Y = y0 + y, t = d.get(Math.floor(X / 256) + '/' + Math.floor(Y / 256))!, i = ((Y % 256) * 256 + (X % 256)) * 4
    z[y * w + x] = t[i] * 256 + t[i + 1] + t[i + 2] / 256 - 32768
    dentro[y * w + x] = inPoly(X + 0.5, Y + 0.5) ? 1 : 0
  }
  const lat = contorno[0][1], m = (156543.03392 * Math.cos((lat * Math.PI) / 180)) / 2 ** Z
  const ll = (x: number, y: number): LngLat => [((x0 + x) / n) * 360 - 180, (Math.atan(Math.sinh(Math.PI * (1 - (2 * (y0 + y)) / n))) * 180) / Math.PI]
  return { z, w, h, x0, y0, m, dentro, ll }
}

/** Curvas de nível dentro do talhão como segmentos GeoJSON (cotas múltiplas do intervalo). */
export function curvas(dem: Dem, intervalo: number) {
  const { z, w, h, dentro, ll } = dem
  let mn = Infinity, mx = -Infinity
  for (let i = 0; i < z.length; i++) if (dentro[i]) { mn = Math.min(mn, z[i]); mx = Math.max(mx, z[i]) }
  const feats: { type: 'Feature'; properties: { cota: number; mestra: boolean }; geometry: { type: 'LineString'; coordinates: LngLat[] } }[] = []
  for (let c = Math.ceil(mn / intervalo) * intervalo; c <= mx; c += intervalo) {
    for (let y = 0; y < h - 1; y++) for (let x = 0; x < w - 1; x++) {
      const i = y * w + x
      if (!dentro[i] && !dentro[i + 1] && !dentro[i + w] && !dentro[i + w + 1]) continue
      const a = z[i], b = z[i + 1], cc = z[i + w + 1], dd = z[i + w]
      const p: [number, number][] = []
      const corta = (v1: number, v2: number, x1: number, y1: number, x2: number, y2: number) => { if ((v1 < c) !== (v2 < c)) { const f = (c - v1) / (v2 - v1); p.push([x1 + (x2 - x1) * f, y1 + (y2 - y1) * f]) } }
      corta(a, b, x, y, x + 1, y); corta(b, cc, x + 1, y, x + 1, y + 1); corta(dd, cc, x, y + 1, x + 1, y + 1); corta(a, dd, x, y, x, y + 1)
      for (let k = 0; k + 1 < p.length; k += 2) feats.push({ type: 'Feature', properties: { cota: c, mestra: c % (intervalo * 5) === 0 }, geometry: { type: 'LineString', coordinates: [ll(p[k][0] + 0.5, p[k][1] + 0.5), ll(p[k + 1][0] + 0.5, p[k + 1][1] + 0.5)] } })
    }
  }
  return { type: 'FeatureCollection' as const, features: feats, min: mn, max: mx }
}

/** Escoamento D8: quantas células drenam por cada célula. Retorna imagem (azul = caminho da água) e áreas de acúmulo. */
export function escoamento(dem: Dem) {
  const { z, w, h, dentro } = dem
  const ordem = Array.from(z.keys()).sort((a, b) => z[b] - z[a])
  const acc = new Float32Array(w * h).fill(1)
  const dx = [-1, 0, 1, -1, 1, -1, 0, 1], dy = [-1, -1, -1, 0, 0, 1, 1, 1], dist = [1.414, 1, 1.414, 1, 1, 1.414, 1, 1.414]
  let poços = 0
  for (const i of ordem) {
    const x = i % w, y = (i / w) | 0
    let melhor = -1, dec = 0
    for (let k = 0; k < 8; k++) {
      const nx = x + dx[k], ny = y + dy[k]
      if (nx < 0 || ny < 0 || nx >= w || ny >= h) continue
      const s = (z[i] - z[ny * w + nx]) / dist[k]
      if (s > dec) { dec = s; melhor = ny * w + nx }
    }
    if (melhor >= 0) acc[melhor] += acc[i]
    else if (dentro[i]) poços++
  }
  const c = document.createElement('canvas'); c.width = w; c.height = h
  const ctx = c.getContext('2d')!, im = ctx.createImageData(w, h)
  let alta = 0, n = 0
  for (let i = 0; i < w * h; i++) {
    if (!dentro[i]) continue
    n++
    const a = Math.log10(acc[i])
    if (a > 1.3) { alta++; const f = Math.min(1, (a - 1.3) / 1.4); im.data.set([37 - f * 20, 99 + f * 20, 235, 120 + f * 135], i * 4) }
  }
  ctx.putImageData(im, 0, 0)
  return { url: c.toDataURL('image/png'), fracCaminho: alta / Math.max(1, n), poços }
}

/** Exposição (para onde o terreno olha) em 8 direções e declividade por célula. */
export function exposicao(dem: Dem) {
  const { z, w, h, dentro, m } = dem
  const dirs = [0, 0, 0, 0, 0, 0, 0, 0], decl = { plano: 0, suave: 0, ondulado: 0, forte: 0 }
  let n = 0
  for (let y = 1; y < h - 1; y++) for (let x = 1; x < w - 1; x++) {
    const i = y * w + x; if (!dentro[i]) continue
    const gx = (z[i + 1] - z[i - 1]) / (2 * m), gy = (z[i + w] - z[i - w]) / (2 * m)
    const d = Math.hypot(gx, gy) * 100
    decl[d < 3 ? 'plano' : d < 8 ? 'suave' : d < 20 ? 'ondulado' : 'forte']++; n++
    // face: direção para onde a encosta desce (gy positivo = desce para o norte na grade de tiles)
    const ang = (Math.atan2(-gx, gy) * 180) / Math.PI
    dirs[Math.round(((ang + 360) % 360) / 45) % 8]++
  }
  return { dirs: dirs.map(v => v / Math.max(1, n)), decl: Object.fromEntries(Object.entries(decl).map(([k, v]) => [k, v / Math.max(1, n)])) as typeof decl }
}

/** Perfil de elevação ao longo da linha leste-oeste que passa pelo meio do talhão. */
export function perfil(dem: Dem) {
  const { z, w, h, dentro, m } = dem
  const y = Math.floor(h / 2), pts: { d: number; e: number }[] = []
  let ini = -1
  for (let x = 0; x < w; x++) { const i = y * w + x; if (!dentro[i]) continue; if (ini < 0) ini = x; pts.push({ d: (x - ini) * m, e: z[i] }) }
  return pts
}

/** Altitude de pontos soltos (para o perfil de uma linha medida no mapa). */
export async function altitudes(pts: LngLat[]): Promise<number[]> {
  const Z = 14, n = 2 ** Z * 256
  return Promise.all(pts.map(async ([lng, lat]) => {
    const r = (lat * Math.PI) / 180, X = Math.floor(((lng + 180) / 360) * n), Y = Math.floor(((1 - Math.log(Math.tan(r) + 1 / Math.cos(r)) / Math.PI) / 2) * n)
    const d = await tile(`${Z}/${Math.floor(X / 256)}/${Math.floor(Y / 256)}`), i = ((Y % 256) * 256 + (X % 256)) * 4
    return d[i] * 256 + d[i + 1] + d[i + 2] / 256 - 32768
  }))
}
