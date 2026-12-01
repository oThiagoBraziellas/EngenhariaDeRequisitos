import { BBOX, type LngLat } from './geo'
import { ZONAS5, type Zonas } from './indices'

/* Exporta a prescrição por zona para a máquina: GeoJSON, KML, Shapefile (.zip) e ISOXML.
   As zonas viram retângulos (corridas de células de ~20 m da mesma classe em cada linha). */

export interface Dose { semente: number; adubo: number; calcario: number } // mil plantas/ha, kg/ha, t/ha
const [W, S, E, N] = BBOX

/** Anéis por zona: cada corrida horizontal de células iguais vira um retângulo [oeste, sul, leste, norte]. */
export function aneis(z: Zonas): Map<number, [number, number, number, number][]> {
  const m = new Map<number, [number, number, number, number][]>()
  const cw = (E - W) / z.w, ch = (N - S) / z.h
  for (let y = 0; y < z.h; y++) {
    let x = 0
    while (x < z.w) {
      const k = z.classe[y * z.w + x]
      if (!k) { x++; continue }
      let x2 = x; while (x2 + 1 < z.w && z.classe[y * z.w + x2 + 1] === k) x2++
      const r: [number, number, number, number] = [W + x * cw, N - (y + 1) * ch, W + (x2 + 1) * cw, N - y * ch]
      ;(m.get(k) || m.set(k, []).get(k)!).push(r)
      x = x2 + 1
    }
  }
  return m
}
const anel = ([o, s, l, n]: number[]): LngLat[] => [[o, n], [l, n], [l, s], [o, s], [o, n]]

export function geojson(z: Zonas, doses: Record<number, Dose>, nome: string, haCel: number) {
  const features = [...aneis(z)].map(([k, rs]) => ({
    type: 'Feature', properties: { talhao: nome, zona: k, nome: ZONAS5[k - 1].nome, area_ha: +(rs.length && z.frac[k - 1] * z.ids.length * haCel).toFixed(2), ...doses[k] },
    geometry: { type: 'MultiPolygon', coordinates: rs.map(r => [anel(r)]) },
  }))
  return JSON.stringify({ type: 'FeatureCollection', features })
}

export function kml(z: Zonas, doses: Record<number, Dose>, nome: string) {
  const cor = (c: readonly number[]) => 'b4' + [c[2], c[1], c[0]].map(v => v.toString(16).padStart(2, '0')).join('')
  const pm = [...aneis(z)].map(([k, rs]) => `<Placemark><name>${ZONAS5[k - 1].nome}</name><description>Semente ${doses[k].semente} mil/ha · Adubo ${doses[k].adubo} kg/ha · Calcário ${doses[k].calcario} t/ha</description><Style><PolyStyle><color>${cor(ZONAS5[k - 1].cor)}</color><outline>0</outline></PolyStyle></Style><MultiGeometry>${rs.map(r => `<Polygon><outerBoundaryIs><LinearRing><coordinates>${anel(r).map(p => p.join(',')).join(' ')}</coordinates></LinearRing></outerBoundaryIs></Polygon>`).join('')}</MultiGeometry></Placemark>`).join('')
  return `<?xml version="1.0" encoding="UTF-8"?><kml xmlns="http://www.opengis.net/kml/2.2"><Document><name>Prescrição ${nome}</name>${pm}</Document></kml>`
}

/* ---------- Shapefile (polígonos), escrito à mão ---------- */
function shp(z: Zonas, doses: Record<number, Dose>, haCel: number) {
  const recs = [...aneis(z)].map(([k, rs]) => ({ k, rs }))
  const conteudo = recs.map(r => 4 + 32 + 4 + 4 + 4 * r.rs.length + 16 * 5 * r.rs.length)
  const tam = 100 + conteudo.reduce((s, c) => s + 8 + c, 0)
  const b = new DataView(new ArrayBuffer(tam)), x = new DataView(new ArrayBuffer(100 + 8 * recs.length))
  const cab = (v: DataView, bytes: number) => {
    v.setInt32(0, 9994); v.setInt32(24, bytes / 2); v.setInt32(28, 1000, true); v.setInt32(32, 5, true)
    ;[W, S, E, N].forEach((c, i) => v.setFloat64(36 + i * 8, c, true))
  }
  cab(b, tam); cab(x, 100 + 8 * recs.length)
  let o = 100
  recs.forEach((r, i) => {
    x.setInt32(100 + i * 8, o / 2); x.setInt32(104 + i * 8, conteudo[i] / 2)
    b.setInt32(o, i + 1); b.setInt32(o + 4, conteudo[i] / 2); o += 8
    b.setInt32(o, 5, true)
    const bb = [Math.min(...r.rs.map(q => q[0])), Math.min(...r.rs.map(q => q[1])), Math.max(...r.rs.map(q => q[2])), Math.max(...r.rs.map(q => q[3]))]
    bb.forEach((c, j) => b.setFloat64(o + 4 + j * 8, c, true))
    b.setInt32(o + 36, r.rs.length, true); b.setInt32(o + 40, r.rs.length * 5, true)
    let p = o + 44
    r.rs.forEach((_, j) => { b.setInt32(p, j * 5, true); p += 4 })
    r.rs.forEach(q => anel(q).forEach(([lng, lat]) => { b.setFloat64(p, lng, true); b.setFloat64(p + 8, lat, true); p += 16 }))
    o = p
  })
  // dbf
  const campos: [string, 'N' | 'C', number, number][] = [['ZONA', 'N', 2, 0], ['NOME', 'C', 12, 0], ['AREA_HA', 'N', 10, 2], ['SEMENTE', 'N', 8, 1], ['ADUBO', 'N', 8, 1], ['CALCARIO', 'N', 8, 2]]
  const lr = 1 + campos.reduce((s, c) => s + c[2], 0), hl = 32 + 32 * campos.length + 1
  const d = new Uint8Array(hl + lr * recs.length + 1), dv = new DataView(d.buffer)
  d[0] = 3; d[1] = 125; d[2] = 12; d[3] = 1; dv.setInt32(4, recs.length, true); dv.setInt16(8, hl, true); dv.setInt16(10, lr, true)
  campos.forEach(([n, t, l, dec], i) => { const p = 32 + i * 32; for (let j = 0; j < n.length; j++) d[p + j] = n.charCodeAt(j); d[p + 11] = t.charCodeAt(0); d[p + 16] = l; d[p + 17] = dec })
  d[hl - 1] = 0x0d
  recs.forEach((r, i) => {
    let p = hl + i * lr; d[p++] = 0x20
    const dz = doses[r.k], vals = [r.k, ZONAS5[r.k - 1].nome.normalize('NFD').replace(/[^\x20-\x7e]/g, ''), z.frac[r.k - 1] * z.ids.length * haCel, dz.semente, dz.adubo, dz.calcario]
    campos.forEach(([, t, l, dec], j) => {
      const v = vals[j], s = t === 'N' ? (+v).toFixed(dec).padStart(l).slice(-l) : String(v).padEnd(l).slice(0, l)
      for (let q = 0; q < l; q++) d[p + q] = s.charCodeAt(q)
      p += l
    })
  })
  d[d.length - 1] = 0x1a
  const prj = 'GEOGCS["GCS_WGS_1984",DATUM["D_WGS_1984",SPHEROID["WGS_1984",6378137.0,298.257223563]],PRIMEM["Greenwich",0.0],UNIT["Degree",0.0174532925199433]]'
  return { shp: new Uint8Array(b.buffer), shx: new Uint8Array(x.buffer), dbf: d, prj: new TextEncoder().encode(prj) }
}

const CRC = (() => { const t = new Uint32Array(256); for (let n = 0; n < 256; n++) { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; t[n] = c >>> 0 } return t })()
const crc32 = (d: Uint8Array) => { let c = 0xffffffff; for (const b of d) c = CRC[(c ^ b) & 0xff] ^ (c >>> 8); return (c ^ 0xffffffff) >>> 0 }
/** Zip sem compressão (suficiente para os 4 arquivos do shapefile). */
export function zip(arquivos: [string, Uint8Array][]) {
  const partes: Uint8Array[] = [], central: Uint8Array[] = []
  let o = 0
  for (const [nome, dados] of arquivos) {
    const n = new TextEncoder().encode(nome), c = crc32(dados)
    const h = new DataView(new ArrayBuffer(30)); h.setUint32(0, 0x04034b50, true); h.setUint16(4, 20, true); h.setUint32(14, c, true); h.setUint32(18, dados.length, true); h.setUint32(22, dados.length, true); h.setUint16(26, n.length, true)
    const ch = new DataView(new ArrayBuffer(46)); ch.setUint32(0, 0x02014b50, true); ch.setUint16(4, 20, true); ch.setUint16(6, 20, true); ch.setUint32(16, c, true); ch.setUint32(20, dados.length, true); ch.setUint32(24, dados.length, true); ch.setUint16(28, n.length, true); ch.setUint32(42, o, true)
    partes.push(new Uint8Array(h.buffer), n, dados); central.push(new Uint8Array(ch.buffer), n)
    o += 30 + n.length + dados.length
  }
  const tc = central.reduce((s, p) => s + p.length, 0)
  const fim = new DataView(new ArrayBuffer(22)); fim.setUint32(0, 0x06054b50, true); fim.setUint16(8, arquivos.length, true); fim.setUint16(10, arquivos.length, true); fim.setUint32(12, tc, true); fim.setUint32(16, o, true)
  return new Blob([...partes, ...central, new Uint8Array(fim.buffer)] as BlobPart[], { type: 'application/zip' })
}

export function shapefileZip(z: Zonas, doses: Record<number, Dose>, base: string, haCel: number) {
  const f = shp(z, doses, haCel)
  return zip([[base + '.shp', f.shp], [base + '.shx', f.shx], [base + '.dbf', f.dbf], [base + '.prj', f.prj]])
}

/** ISOXML (ISO 11783-10): talhão (PFD) e tarefa com uma zona de tratamento por classe, dose de adubo em kg/ha. */
export function isoxml(z: Zonas, doses: Record<number, Dose>, nome: string, contorno: LngLat[]) {
  const pnt = ([lng, lat]: LngLat, t = 2) => `<PNT A="${t}" C="${lat.toFixed(9)}" D="${lng.toFixed(9)}"/>`
  const pfd = `<PFD A="PFD1" C="${nome}" D="0"><PLN A="1"><LSG A="1">${contorno.concat([contorno[0]]).map(p => pnt(p)).join('')}</LSG></PLN></PFD>`
  const tzn = [...aneis(z)].map(([k, rs]) => `<TZN A="${k}" B="${ZONAS5[k - 1].nome}"><PDV A="0006" B="${Math.round(doses[k].adubo * 100)}" C="PDT1"/>${rs.map(r => `<PLN A="5"><LSG A="1">${anel(r).map(p => pnt(p)).join('')}</LSG></PLN>`).join('')}</TZN>`).join('')
  return `<?xml version="1.0" encoding="UTF-8"?><ISO11783_TaskData VersionMajor="4" VersionMinor="2" ManagementSoftwareManufacturer="AGROAI" ManagementSoftwareVersion="1.0" DataTransferOrigin="1"><PDT A="PDT1" B="Adubo"/>${pfd}<TSK A="TSK1" B="Prescrição ${nome}" E="PFD1" G="1">${tzn}</TSK></ISO11783_TaskData>`
}

export function baixar(conteudo: string | Blob, nome: string, tipo = 'application/octet-stream') {
  const blob = typeof conteudo === 'string' ? new Blob([conteudo], { type: tipo }) : conteudo
  const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = nome; a.click()
  setTimeout(() => URL.revokeObjectURL(a.href), 2000)
}
