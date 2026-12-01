import { FASES, type Talhao } from './dados'
import type { LngLat } from './geo'

/* Caderno de campo: plantio, aplicações, custos, estoque e rotação. Exemplo realista marcado como exemplo. */

export interface Aplicacao { id: string; talhao: string; data: string; tipo: 'Dessecação' | 'Adubação' | 'Herbicida' | 'Inseticida' | 'Fungicida' | 'Plantio' | 'Colheita'; produto: string; dose: number; unidade: string; custoHa: number; exemplo?: boolean }
export interface Plantio { cultivar: string; data: string; populacao: number; espacamento: number; exemplo?: boolean }
export const PRECO = { Soja: 125, Milho: 62 } // R$ por saca (referência)
export const OPERACAO_HA = 520 // máquinas, mão de obra e frete (R$/ha), referência

const iso = (base: string, dias: number) => { const d = new Date(`${base.slice(0, 4)}-${base.slice(4, 6)}-${base.slice(6)}T12:00:00`); d.setDate(d.getDate() + dias); return d.toISOString().slice(0, 10) }

export function plantioExemplo(t: Talhao): Plantio {
  const ini = Object.keys(FASES)[0] ?? '20251006'
  return t.cult === 'Milho'
    ? { cultivar: 'AG 8701 PRO4', data: iso(ini, (t.num % 3) * 3), populacao: 65, espacamento: 0.5, exemplo: true }
    : { cultivar: t.num % 2 ? 'BRS 1003IPRO' : 'TMG 7063 IPRO', data: iso(ini, (t.num % 4) * 2), populacao: 320, espacamento: 0.5, exemplo: true }
}

export function aplicacoesExemplo(t: Talhao): Aplicacao[] {
  const p = plantioExemplo(t), b = p.data.replaceAll('-', ''), m = t.cult === 'Milho'
  const l: Omit<Aplicacao, 'id' | 'talhao' | 'exemplo'>[] = [
    { data: iso(b, -12), tipo: 'Dessecação', produto: 'Glifosato 480', dose: 2.5, unidade: 'L/ha', custoHa: 95 },
    { data: iso(b, 0), tipo: 'Plantio', produto: m ? 'Semente AG 8701 PRO4' : 'Semente ' + p.cultivar, dose: p.populacao, unidade: 'mil sem./ha', custoHa: m ? 1450 : 620 },
    { data: iso(b, 0), tipo: 'Adubação', produto: 'MAP 11-52-00', dose: 300, unidade: 'kg/ha', custoHa: 1020 },
    { data: iso(b, 25), tipo: 'Adubação', produto: 'Cloreto de potássio', dose: 150, unidade: 'kg/ha', custoHa: 390 },
    { data: iso(b, 30), tipo: 'Herbicida', produto: m ? 'Atrazina + Tembotriona' : 'Glifosato + Cletodim', dose: m ? 3 : 2.5, unidade: 'L/ha', custoHa: 160 },
    { data: iso(b, 55), tipo: 'Inseticida', produto: m ? 'Clorantraniliprole' : 'Acefato + Bifentrina', dose: m ? 0.1 : 1, unidade: m ? 'L/ha' : 'kg/ha', custoHa: 140 },
    { data: iso(b, 60), tipo: 'Fungicida', produto: m ? 'Azoxistrobina + Ciproconazol' : 'Fluxapiroxade + Piraclostrobina', dose: 0.35, unidade: 'L/ha', custoHa: 230 },
    ...(m ? [] : [{ data: iso(b, 80), tipo: 'Fungicida' as const, produto: 'Protioconazol + Trifloxistrobina', dose: 0.4, unidade: 'L/ha', custoHa: 250 }]),
  ]
  return l.map((x, i) => ({ ...x, id: `ex-${t.id}-${i}`, talhao: t.id, exemplo: true }))
}

export const ESTOQUE_EXEMPLO = [
  { produto: 'Glifosato 480', saldo: 1800, unidade: 'L', minimo: 600 },
  { produto: 'MAP 11-52-00', saldo: 42, unidade: 't', minimo: 60 },
  { produto: 'Cloreto de potássio', saldo: 35, unidade: 't', minimo: 20 },
  { produto: 'Fluxapiroxade + Piraclostrobina', saldo: 210, unidade: 'L', minimo: 150 },
  { produto: 'Acefato + Bifentrina', saldo: 380, unidade: 'kg', minimo: 300 },
  { produto: 'Semente de soja', saldo: 0, unidade: 'sc', minimo: 0 },
]

export const rotacao = (t: Talhao) => t.cult === 'Milho'
  ? [{ safra: '2023/24', verao: 'Soja', inverno: 'Milho safrinha' }, { safra: '2024/25', verao: 'Soja', inverno: 'Pousio' }, { safra: '2025/26', verao: 'Milho', inverno: 'Feijão (pivô)' }]
  : [{ safra: '2023/24', verao: 'Soja', inverno: 'Milho safrinha' }, { safra: '2024/25', verao: 'Milho', inverno: 'Braquiária' }, { safra: '2025/26', verao: 'Soja', inverno: 'Milho safrinha' }]

/* ---------- arquivo da colhedora: Shapefile (.zip) de pontos ou GeoJSON, com a produtividade num atributo ---------- */
export interface PontoColheita { pos: LngLat; v: number }

async function unzip(buf: ArrayBuffer): Promise<Record<string, Uint8Array>> {
  const dv = new DataView(buf), u8 = new Uint8Array(buf), out: Record<string, Uint8Array> = {}
  let fim = buf.byteLength - 22; while (fim > 0 && dv.getUint32(fim, true) !== 0x06054b50) fim--
  let o = dv.getUint32(fim + 16, true); const n = dv.getUint16(fim + 10, true)
  for (let k = 0; k < n; k++) {
    const metodo = dv.getUint16(o + 10, true), comp = dv.getUint32(o + 20, true), nl = dv.getUint16(o + 28, true), xl = dv.getUint16(o + 30, true), cl = dv.getUint16(o + 32, true), loc = dv.getUint32(o + 42, true)
    const nome = new TextDecoder().decode(u8.subarray(o + 46, o + 46 + nl))
    const ini = loc + 30 + dv.getUint16(loc + 26, true) + dv.getUint16(loc + 28, true), dados = u8.subarray(ini, ini + comp)
    out[nome.toLowerCase().split('/').pop()!] = metodo === 0 ? dados : new Uint8Array(await new Response(new Blob([dados]).stream().pipeThrough(new DecompressionStream('deflate-raw'))).arrayBuffer())
    o += 46 + nl + xl + cl
  }
  return out
}
const CAMPO_PROD = /prod|yld|yield|sc_?ha|rend|vry|massa/i

export async function leColheita(f: File): Promise<{ pontos: PontoColheita[]; campo: string }> {
  if (/\.(geo)?json$/i.test(f.name)) {
    const j = JSON.parse(await f.text())
    const fs = (j.features || []) as { properties: Record<string, unknown>; geometry: { type: string; coordinates: number[] } }[]
    const campo = Object.keys(fs[0]?.properties || {}).find(k => CAMPO_PROD.test(k) && typeof fs[0].properties[k] === 'number') || ''
    if (!campo) throw new Error('Não achei um campo de produtividade (ex.: prod, yield, sc_ha).')
    return { campo, pontos: fs.filter(x => x.geometry?.type === 'Point').map(x => ({ pos: [x.geometry.coordinates[0], x.geometry.coordinates[1]], v: +(x.properties[campo] as number) })) }
  }
  const z = await unzip(await f.arrayBuffer())
  const shp = Object.entries(z).find(([k]) => k.endsWith('.shp'))?.[1], dbf = Object.entries(z).find(([k]) => k.endsWith('.dbf'))?.[1]
  if (!shp || !dbf) throw new Error('O .zip precisa ter os arquivos .shp e .dbf.')
  const sv = new DataView(shp.buffer, shp.byteOffset, shp.byteLength), pos: LngLat[] = []
  for (let o = 100; o + 8 < shp.byteLength;) {
    const len = sv.getInt32(o + 4) * 2, tipo = sv.getInt32(o + 8, true)
    if (tipo === 1 || tipo === 11 || tipo === 21) pos.push([sv.getFloat64(o + 12, true), sv.getFloat64(o + 20, true)])
    o += 8 + len
  }
  const dv = new DataView(dbf.buffer, dbf.byteOffset, dbf.byteLength), nreg = dv.getInt32(4, true), hl = dv.getInt16(8, true), rl = dv.getInt16(10, true)
  const campos: { nome: string; tam: number; off: number }[] = []
  for (let o = 32, off = 1; dbf[o] !== 0x0d; o += 32) { const nome = new TextDecoder().decode(dbf.subarray(o, o + 11)).replace(/\0.*$/, ''); campos.push({ nome, tam: dbf[o + 16], off }); off += dbf[o + 16] }
  const c = campos.find(x => CAMPO_PROD.test(x.nome))
  if (!c) throw new Error('Não achei um campo de produtividade no .dbf (ex.: PROD, YIELD, SC_HA).')
  const vals = Array.from({ length: nreg }, (_, i) => +new TextDecoder().decode(dbf.subarray(hl + i * rl + c.off, hl + i * rl + c.off + c.tam)).trim())
  return { campo: c.nome, pontos: pos.map((p, i) => ({ pos: p, v: vals[i] })).filter(p => Number.isFinite(p.v)) }
}
