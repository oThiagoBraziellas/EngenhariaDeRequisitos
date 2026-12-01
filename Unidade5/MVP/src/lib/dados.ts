import bruto from '../data/dados.json'
import contornos from '../data/talhoes.json'
import { areaHa, centroide, pctParaLngLat, type LngLat, type Pct } from './geo'

export type Prioridade = 'alta' | 'média' | 'baixa'
export interface Clima { d: string; tmax: number; tmin: number; chuva: number; ur: number }
export interface Zona { t?: string; cx: number; cy: number; ha: number; ndvi: number; ref: number; w: number; h: number }

export const DATAS: string[] = bruto.datas
export const NUVEM: Record<string, number> = bruto.nuvem
export const IMAGENS = bruto.imgs as Record<string, { rgb: string; ndvi: string }>
export const SERIE = bruto.serie as { d: string; A: number; B: number }[]
export const ZONAS = bruto.zonas as Zona[]
export const CLIMA = bruto.clima as Clima[]
export const AGORA = bruto.agora as { t: number; ur: number }
export const FOTO_EXEMPLO = bruto.foto
const B = bruto as typeof bruto & { atual?: string; fases?: Record<string, string>; sede?: Pct; meta?: Record<string, { nome: string; cult: 'Soja' | 'Milho' }>; local?: { mun: string; centro: LngLat } }
/** Data da imagem "atual" da safra (pleno vigor) e o "hoje" da demonstração (o dia seguinte). */
export const DATA_ATUAL: string = B.atual ?? '20251225'
const _h = new Date(`${DATA_ATUAL.slice(0, 4)}-${DATA_ATUAL.slice(4, 6)}-${DATA_ATUAL.slice(6)}T12:00:00`); _h.setDate(_h.getDate() + 1)
export const HOJE_ISO = _h.toISOString().slice(0, 10)
export const ATUAL_ISO = `${DATA_ATUAL.slice(0, 4)}-${DATA_ATUAL.slice(4, 6)}-${DATA_ATUAL.slice(6)}`
export const HOJE_TXT = _h.toLocaleDateString('pt-BR', { weekday: 'long', day: 'numeric', month: 'long' })
export const SEDE: LngLat = pctParaLngLat(B.sede ?? [76.5, 68.8])

export interface Fazenda { id: string; nome: string; mun: string; centro: LngLat; cena?: boolean; propria?: boolean }

/** Fazenda da conta de demonstração (cenas Sentinel-2 reais). Uma conta tem uma fazenda só. */
export const FAZENDAS: Fazenda[] = [
  { id: 'F1', nome: 'Fazenda Boa Vista', mun: B.local?.mun ?? 'Rio Verde (GO)', centro: B.local?.centro ?? [-50.87, -17.905], cena: true },
]

export interface Talhao {
  id: string; faz: string; num: number; nome: string; cult: 'Soja' | 'Milho'
  pct: Pct[]; contorno: LngLat[]; centro: LngLat; ha: number
  serie?: 'A' | 'B'; zona?: number; proprio?: boolean; ndviSim?: number
}

const META: Record<string, { nome: string; cult: 'Soja' | 'Milho' }> = B.meta ?? {
  T1: { nome: 'Talhão 1', cult: 'Soja' }, T2: { nome: 'Talhão 2', cult: 'Soja' }, T3: { nome: 'Talhão 3', cult: 'Soja' },
  T4: { nome: 'Talhão 4', cult: 'Milho' }, T5: { nome: 'Talhão 5', cult: 'Soja' }, T6: { nome: 'Talhão 6', cult: 'Soja' },
}

export function montaTalhao(id: string, faz: string, num: number, nome: string, cult: 'Soja' | 'Milho', pct: Pct[], extra: Partial<Talhao> = {}): Talhao {
  const contorno = pct.map(pctParaLngLat)
  return { id, faz, num, nome, cult, pct, contorno, centro: centroide(contorno), ha: areaHa(contorno), ...extra }
}

export const TALHOES_BASE: Talhao[] = [
  ...Object.entries(contornos as unknown as Record<string, Pct[]>).map(([id, pct]) =>
    montaTalhao(id, 'F1', +id.slice(1), META[id]?.nome ?? 'Talhão ' + id.slice(1), META[id]?.cult ?? 'Soja', pct, { serie: id === 'T1' ? 'A' : id === 'T2' ? 'B' : undefined })),
]

export interface Alerta {
  id: string; t: string; tipo: string; pri: Prioridade; conf: number; hip: string; acao: string
  z?: number; clima?: boolean; ha?: number
  /** tipo de problema: define a cor do alfinete */
  cat: Categoria
}
export type Categoria = 'praga' | 'doenca' | 'agua' | 'falha' | 'daninha'
export const CATEGORIAS: Record<Categoria, { nome: string; cor: string }> = {
  praga: { nome: 'Praga', cor: '#c23b3b' }, doenca: { nome: 'Doença', cor: '#7b3fbf' }, agua: { nome: 'Água', cor: '#2563eb' },
  falha: { nome: 'Falha de plantio', cor: '#e8770b' }, daninha: { nome: 'Planta daninha', cor: '#d4a106' },
}

/* Alertas da IA: as manchas são detectadas de verdade na imagem (vigor abaixo de 86% da mediana do talhão);
   o tipo, a confiança e o texto são simulados por modelo de regra, variando entre pivô e sequeiro. */
const MODELOS: Record<'pivo' | 'sequeiro', Pick<Alerta, 'cat' | 'tipo' | 'hip' | 'acao'>[]> = {
  pivo: [
    { cat: 'agua', tipo: 'Faixa seca no pivô', hip: 'Aspersor entupido ou lâmina irregular nessa linha do pivô', acao: 'Conferir os aspersores e a lâmina aplicada nessa faixa' },
    { cat: 'praga', tipo: 'Reboleira de lagarta', hip: 'Queda de vigor em reboleira, típica de lagarta', acao: 'Pano de batida no centro e na borda da mancha' },
    { cat: 'doenca', tipo: 'Mancha de doença foliar', hip: 'Umidade alta sob irrigação favorece fungos', acao: 'Olhar folhas do baixeiro e coletar amostra' },
  ],
  sequeiro: [
    { cat: 'praga', tipo: 'Reboleira de nematoide', hip: 'Mancha arredondada com plantas baixas e amareladas', acao: 'Coletar solo e raízes para análise de nematoides' },
    { cat: 'falha', tipo: 'Falha de plantio', hip: 'Linhas sem plantas ou estande baixo', acao: 'Contar plantas por metro e avaliar replantio' },
    { cat: 'daninha', tipo: 'Plantas daninhas', hip: 'Reflexo diferente da cultura, em reboleira', acao: 'Identificar a espécie e planejar o controle' },
    { cat: 'agua', tipo: 'Baixada encharcada', hip: 'Parte baixa do talhão com água parada', acao: 'Ver drenagem e sinais de raiz podre' },
  ],
}
const nomeDe = (t: string) => META[t]?.nome ?? ''
export const ALERTAS: Alerta[] = [
  ...ZONAS.map((z, i): Alerta => {
    const tipo = nomeDe(z.t ?? '').startsWith('Pivô') ? 'pivo' : 'sequeiro', m = MODELOS[tipo][i % MODELOS[tipo].length]
    return { id: 'a' + (i + 1), t: z.t ?? 'T1', z: i, pri: i < 2 ? 'alta' : i < 4 ? 'média' : 'baixa', conf: 82 - i * 6, ...m }
  }),
  { id: 'a' + (ZONAS.length + 1), t: Object.keys(META).find(k => META[k].cult === 'Soja' && !ZONAS.some(z => z.t === k)) ?? 'T1', tipo: 'Ferrugem-asiática', pri: 'alta', clima: true, conf: 68, hip: 'Clima favorável ao fungo nos últimos dias', acao: 'Olhar o baixeiro das folhas; avaliar fungicida', cat: 'doenca' },
]

export const ZONA_POS = (z: Zona): Pct => [z.cx, z.cy]
export const posAlerta = (a: Alerta, tal: (id: string) => Talhao | undefined): LngLat =>
  a.z != null ? pctParaLngLat(ZONA_POS(ZONAS[a.z])) : tal(a.t)!.centro

export const diasUmidos = CLIMA.filter(c => c.ur >= 88).length
/** Período do histórico de clima, ex.: "13 a 26/12". */
export const PERIODO_CLIMA = CLIMA.length ? `${CLIMA[0].d.slice(8)} a ${CLIMA[CLIMA.length - 1].d.slice(8)}/${CLIMA[CLIMA.length - 1].d.slice(5, 7)}` : ''
/** Data no formato dd/mm a partir de AAAAMMDD. */
export const ddmm = (d: string) => d.slice(6, 8) + '/' + d.slice(4, 6)
export const chuva14 = CLIMA.reduce((s, c) => s + c.chuva, 0)

const MESES = ['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez']
export const dataCurta = (d: string) => d.slice(6, 8) + '/' + d.slice(4, 6)
export const dataLonga = (d: string) => +d.slice(6, 8) + ' ' + MESES[+d.slice(4, 6) - 1] + ' ' + d.slice(0, 4)
export const isoParaD = (iso: string) => iso.replaceAll('-', '')
export const num = (n: number, c = 2) => n.toFixed(c).replace('.', ',')
export const km = (m: number) => num(m / 1000, 1) + ' km'

export const FASES: Record<string, string> = B.fases ?? {
  '20251006': 'Plantio', '20251130': 'Emergência', '20251225': 'Pleno vigor',
  '20260116': 'Enchimento', '20260215': 'Colheita', '20260419': 'Safrinha',
}

/** NDVI simulado numa data: a curva do Talhão 1 real, escalada para o valor do talhão em 25/12. */
export function ndviSimNa(v: number, data: string) {
  const iso = data.slice(0, 4) + '-' + data.slice(4, 6) + '-' + data.slice(6)
  const perto = (d: string) => SERIE.reduce((a, b) => Math.abs(+new Date(b.d) - +new Date(d)) < Math.abs(+new Date(a.d) - +new Date(d)) ? b : a)
  return Math.max(0.05, Math.min(0.95, perto(iso).A * (v / perto(ATUAL_ISO).A)))
}
export const haAlerta = (a: Alerta) => a.ha ?? (a.z != null ? ZONAS[a.z].ha : undefined)

export type Unidade = 'ha' | 'alqp' | 'alqg'
const FATOR: Record<Unidade, [number, string]> = { ha: [1, 'ha'], alqp: [2.42, 'alq.'], alqg: [4.84, 'alq.'] }
export const area = (ha: number, u: Unidade = 'ha') => num(ha / FATOR[u][0], 1) + ' ' + FATOR[u][1]
/** Cor do NDVI (mesma rampa vermelho-amarelo-verde das cenas). */
export function corNdvi(v: number) {
  const st: [number, number[]][] = [[0.2, [165, 0, 38]], [0.45, [244, 109, 67]], [0.6, [254, 224, 139]], [0.7, [166, 217, 106]], [0.85, [26, 152, 80]]]
  if (v <= st[0][0]) return 'rgb(' + st[0][1].join(',') + ')'
  for (let i = 1; i < st.length; i++) if (v <= st[i][0]) {
    const [a, ca] = st[i - 1], [b, cb] = st[i], f = (v - a) / (b - a)
    return 'rgb(' + ca.map((c, k) => Math.round(c + (cb[k] - c) * f)).join(',') + ')'
  }
  return 'rgb(' + st[st.length - 1][1].join(',') + ')'
}

export const nTalhoes = (n: number) => n + (n === 1 ? ' talhão' : ' talhões')

/** Alfinete do alerta no mapa: posição da mancha (ou centro do talhão) e cor do tipo de problema. */
export const pinoDoAlerta = (a: Alerta, tal: (id: string) => Talhao | undefined) => ({ pos: posAlerta(a, tal), cor: CATEGORIAS[a.cat].cor, rot: CATEGORIAS[a.cat].nome + ': ' + a.tipo })
