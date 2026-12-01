import { useEffect, useMemo, useState, useSyncExternalStore } from 'react'
import { ALERTAS, type Categoria, DATA_ATUAL, FAZENDAS, FOTO_EXEMPLO, SEDE, TALHOES_BASE, montaTalhao, ndviSimNa, posAlerta, type Alerta, type Fazenda, type Talhao, type Unidade } from './dados'
import { distM, type LngLat, type Pct } from './geo'
import { medeNdvi, type Medida } from './ndvi'
import type { Amostra } from './mip'
import type { Laudo } from './solo'
import type { Aplicacao, Plantio } from './operacoes'

export interface Inspecao {
  id: string; alerta: string; talhao: string; achado: string; grav: string; obs: string
  confirmada: boolean; foto?: string; quando: string; st: 'pendente' | 'enviada'
}
export interface Proprio { id: string; faz: string; nome: string; cult: 'Soja' | 'Milho'; pct: Pct[] }

export interface Estado {
  entrou: boolean
  usuario: { nome: string; email: string; cargo?: string; tel?: string }
  avisos: { push: boolean; email: boolean; whatsapp: boolean; rota: boolean; resumo: boolean }
  fazenda: string | null
  unidade: Unidade
  fazendasProprias: Fazenda[]
  proprios: Proprio[]
  insp: Inspecao[]
  /** MIP: amostras lançadas no app, níveis de controle editados e pontos de amostragem ajustados por talhão */
  mip: Amostra[]
  niveis: Record<string, number>
  pontosMip: Record<string, LngLat[]>
  /** laudos de solo editados por talhão (sem isso, vale o exemplo) */
  laudos: Record<string, Laudo[]>
  /** caderno de campo: aplicações lançadas, plantio editado e integração simulada */
  aplicacoes: Aplicacao[]
  plantios: Record<string, Plantio>
  johnDeere: boolean
  /** alfinetes de anotação livre no mapa */
  alfinetes: { id: string; pos: LngLat; cat: Categoria | 'outro'; nota: string; foto?: string; data: string }[]
}

const CHAVE = 'agroai-mvp-v6'
export const INICIAL: Estado = {
  entrou: false,
  usuario: { nome: 'Administrador', email: 'admin@agroai.app', cargo: 'Gestor da fazenda', tel: '(64) 99999-0000' },
  avisos: { push: true, email: true, whatsapp: false, rota: true, resumo: true },
  fazenda: null, unidade: 'ha', fazendasProprias: [], proprios: [], mip: [], niveis: {}, pontosMip: {}, laudos: {}, aplicacoes: [], plantios: {}, johnDeere: false, alfinetes: [],
  // inspeção de exemplo já feita no Talhão 6
  insp: [{ id: 'i-ex1', alerta: 'a5', talhao: 'T6', achado: 'Falha de plantio', grav: 'Baixo', obs: 'Falhas curtas na linha, sem doença nas plantas em volta.', confirmada: true, foto: import.meta.env.BASE_URL + FOTO_EXEMPLO, quando: '2025-12-24T09:40:00', st: 'enviada' }],
}

function ler(): Estado {
  try { const s = localStorage.getItem(CHAVE); if (s) return { ...INICIAL, ...JSON.parse(s) } } catch { /* sem armazenamento */ }
  return INICIAL
}

let E = ler()
if (new URLSearchParams(location.search).has('demo')) E = { ...E, entrou: true }
const ouvintes = new Set<() => void>()

export function muda(f: (e: Estado) => Partial<Estado>) {
  E = { ...E, ...f(E) }
  try { localStorage.setItem(CHAVE, JSON.stringify(E)) } catch { /* segue só na memória */ }
  ouvintes.forEach(o => o())
}
export function zera() { try { localStorage.removeItem(CHAVE) } catch { /* nada */ } E = INICIAL; ouvintes.forEach(o => o()) }

export const useEstado = () => useSyncExternalStore(cb => { ouvintes.add(cb); return () => ouvintes.delete(cb) }, () => E)

/** Sinal real do aparelho. */
export function useOnline() {
  const [rede, setRede] = useState(navigator.onLine)
  useEffect(() => {
    const on = () => setRede(true), off = () => setRede(false)
    addEventListener('online', on); addEventListener('offline', off)
    return () => { removeEventListener('online', on); removeEventListener('offline', off) }
  }, [])
  return rede
}

/** Uma fazenda por conta: a cadastrada pela pessoa ou, na conta de demonstração, a Boa Vista. */
export const fazendas = (e: Estado) => e.fazendasProprias.length ? e.fazendasProprias.slice(0, 1) : FAZENDAS
export const fazendaAtual = (e: Estado) => fazendas(e)[0]
export const achaFazenda = (e: Estado, id?: string | null) => fazendas(e).find(f => f.id === id)

export function talhoes(e: Estado): Talhao[] {
  return TALHOES_BASE.concat(e.proprios.map(p => {
    const n = TALHOES_BASE.filter(t => t.faz === p.faz).length + e.proprios.filter(q => q.faz === p.faz).indexOf(p) + 1
    const cena = achaFazenda(e, p.faz)?.cena
    return montaTalhao(p.id, p.faz, n, p.nome, p.cult, p.pct, { proprio: true, ndviSim: cena ? undefined : 0.74 })
  }))
}
export const talhoesDa = (e: Estado, faz?: string | null) => talhoes(e).filter(t => t.faz === faz)
export const achaTalhao = (e: Estado, id: string) => talhoes(e).find(t => t.id === id)
export const achaAlerta = (id: string) => ALERTAS.find(a => a.id === id)
export const inspDoAlerta = (e: Estado, id: string) => e.insp.find(i => i.alerta === id)
const PESO = { alta: 0, 'média': 1, baixa: 2 }
export const porGravidade = (a: Alerta, b: Alerta) => PESO[a.pri] - PESO[b.pri] || b.conf - a.conf
/** Alertas ativos da fazenda (detectados e riscos de clima), do mais grave ao mais leve. */
export function alertasDa(e: Estado, faz?: string | null) {
  const ids = new Set(talhoesDa(e, faz).map(t => t.id))
  return ALERTAS.filter(a => ids.has(a.t)).sort(porGravidade)
}
export const sedeDa = (e: Estado, faz?: string | null): LngLat => {
  if (faz === 'F1') return SEDE
  const ts = talhoesDa(e, faz)
  return ts.length ? [Math.min(...ts.flatMap(t => t.contorno.map(p => p[0]))) - 0.002, ts[0].centro[1]] : achaFazenda(e, faz)?.centro || SEDE
}

export interface Parada { a: Alerta; pos: LngLat; m: number }
/** Rota com todos os alertas da fazenda: testa as ordens e fica com a menor distância; prioridade alta cedo pesa a favor. */
export function rotaOrdenada(e: Estado, faz?: string | null): Parada[] {
  const tal = (id: string) => achaTalhao(e, id)
  const ids = alertasDa(e, faz).map(a => a.id).slice(0, 8)
  const peso: Record<string, number> = { alta: 500, 'média': 150, baixa: 0 }
  const sede = sedeDa(e, faz)
  let melhor: string[] = [], mc = Infinity
  const perm = (arr: string[], k: number) => {
    if (k === arr.length) {
      let c = 0, at = sede
      arr.forEach((id, i) => { const a = achaAlerta(id)!, p = posAlerta(a, tal); c += distM(at, p) * 1.25 + peso[a.pri] * i; at = p })
      if (c < mc) { mc = c; melhor = arr.slice() }
      return
    }
    for (let j = k; j < arr.length; j++) { [arr[k], arr[j]] = [arr[j], arr[k]]; perm(arr, k + 1); [arr[k], arr[j]] = [arr[j], arr[k]] }
  }
  perm(ids, 0)
  let at = sede
  return melhor.map(id => { const a = achaAlerta(id)!, pos = posAlerta(a, tal), m = distM(at, pos) * 1.25; at = pos; return { a, pos, m } })
}
export const totalM = (r: Parada[]) => r.reduce((s, p) => s + p.m, 0)
export const minutos = (r: Parada[]) => Math.round((totalM(r) / 1000 / 25) * 60 + r.length * 12)

export function retornoCampo(e: Estado) {
  const conf = e.insp.filter(i => i.confirmada).length, falsos = e.insp.filter(i => !i.confirmada).length
  return { conf, falsos, total: conf + falsos, precisaoCampo: conf + falsos ? conf / (conf + falsos) : null }
}

/** NDVI do talhão numa data: medido na grade real (Boa Vista) ou simulado (outras fazendas). null enquanto carrega. */
export function useNdvi(t: Pick<Talhao, 'pct' | 'ndviSim'> | undefined, data: string) {
  const [m, setM] = useState<Medida | null>(null)
  const chave = JSON.stringify(t?.pct) + data + t?.ndviSim
  useEffect(() => {
    let vivo = true
    if (t?.ndviSim != null) { const v = ndviSimNa(t.ndviSim, data); setM({ media: v, min: Math.max(0, v - 0.22), baixo: v < 0.6 ? 0.55 : Math.max(0, (0.75 - v) * 0.8), celulas: 0 }) }
    else if (t && t.pct.length >= 3) medeNdvi(t.pct, data).then(r => { if (vivo) setM(r) }).catch(() => { if (vivo) setM(null) })
    else setM(null)
    return () => { vivo = false }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [chave])
  return m
}

/** Série de NDVI do talhão nas datas das cenas (ou a série medida de 25 cenas nos talhões 1 e 2). */
export function useSerie(t: Talhao | undefined, datas: string[], serieReal: { d: string; A: number; B: number }[]) {
  const [s, setS] = useState<{ d: string; v: number }[] | null>(null)
  useEffect(() => {
    if (!t) return
    let vivo = true
    const iso = (d: string) => `${d.slice(0, 4)}-${d.slice(4, 6)}-${d.slice(6)}`
    if (t.serie) setS(serieReal.map(x => ({ d: x.d, v: x[t.serie!] })))
    else if (t.ndviSim != null) setS(datas.map(d => ({ d: iso(d), v: ndviSimNa(t.ndviSim!, d) })))
    else Promise.all(datas.map(d => medeNdvi(t.pct, d))).then(v => { if (vivo) setS(datas.map((d, i) => ({ d: iso(d), v: v[i]?.media ?? 0 }))) })
    return () => { vivo = false }
  }, [t, datas, serieReal])
  return s
}

export function useTalhoes(e: Estado, faz?: string | null) {
  // eslint-disable-next-line react-hooks/exhaustive-deps
  return useMemo(() => faz === undefined ? talhoes(e) : talhoesDa(e, faz), [e.proprios, e.fazendasProprias, faz])
}
export function useAlertas(e: Estado, faz?: string | null) {
  // eslint-disable-next-line react-hooks/exhaustive-deps
  return useMemo(() => alertasDa(e, faz), [e.proprios, faz])
}
export function useRotaOrdenada(e: Estado, faz?: string | null) {
  // eslint-disable-next-line react-hooks/exhaustive-deps
  return useMemo(() => rotaOrdenada(e, faz), [e.proprios, faz])
}

export const novoId = (p: string) => p + Math.random().toString(36).slice(2, 8)

/** NDVI de 25/12 de cada talhão (medido na grade real ou simulado). */
export function useNdviTodos(ts: Talhao[]) {
  const [v, setV] = useState<Record<string, number>>({})
  useEffect(() => {
    let vivo = true
    Promise.all(ts.map(async t => [t.id, t.ndviSim != null ? ndviSimNa(t.ndviSim, DATA_ATUAL) : (await medeNdvi(t.pct, DATA_ATUAL).catch(() => null))?.media] as const))
      .then(r => { if (vivo) setV(Object.fromEntries(r.filter(x => x[1] != null)) as Record<string, number>) })
    return () => { vivo = false }
  }, [ts])
  return v
}
