import { useMemo, useState } from 'react'
import { AnimatePresence, motion } from 'motion/react'
import { Mapa } from '../comp/Mapa'
import { Abas, aviso, Curva, Datas, EASE, NdviChip, Seletor } from '../comp/Pecas'
import { Icone } from '../comp/Icone'
import { ALERTAS, DATAS, DATA_ATUAL, FASES, SERIE, area, num, pinoDoAlerta, posAlerta, ATUAL_ISO } from '../lib/dados'
import { achaFazenda, achaTalhao, useEstado, useNdvi, useRotaOrdenada, useSerie, useTalhoes } from '../lib/estado'
import { perimetroKm } from '../lib/geo'
import { vai } from '../lib/rotas'
import { COR_ZONA, RAMPA_ESTRESSE, RAMPA_RELEVO, rgb, useGrade, useRelevo, type Relevo as RelevoDados } from '../lib/analise'
import { Diagnostico } from './Diagnostico'
import { Mapas } from './talhao/Mapas'
import { Pragas } from './talhao/Pragas'
import { Agua } from './talhao/Agua'
import { Relevo } from './talhao/Relevo'
import { Afazeres } from './talhao/Afazeres'
import { pdfTalhao } from '../lib/relatorio'
import { FileText } from 'lucide-react'
import { Solo } from './talhao/Solo'
import { Operacoes } from './talhao/Operacoes'

type Aba = 'visao' | 'mapas' | 'pragas' | 'agua' | 'solo' | 'relevo' | 'operacoes'
type Vista = 'ndvi' | 'rgb' | 'zonas' | 'estresse' | 'relevo'
const VISTAS: [Vista, string][] = [['ndvi', 'Vigor'], ['rgb', 'Cor real'], ['zonas', 'Zonas'], ['estresse', 'Estresse hídrico'], ['relevo', 'Relevo']]
const ABAS: [Aba, string][] = [['visao', 'Visão geral'], ['mapas', 'Mapas'], ['pragas', 'Pragas'], ['agua', 'Água'], ['solo', 'Solo'], ['relevo', 'Relevo'], ['operacoes', 'Operações']]
const B = import.meta.env.BASE_URL

/** Recorte ampliado da cena em volta de um ponto (em % da cena). */
export function recorte(x: number, y: number, k: number, img: string) {
  return { backgroundImage: `url(${B}${img})`, backgroundSize: `${k * 100}% auto`, backgroundPosition: `${(x * k - 50) / (k - 1)}% ${(y * k - 50) / (k - 1)}%` }
}

export function TalhaoTela({ id, aba: abaRota }: { id: string; aba?: string }) {
  const e = useEstado()
  const t = achaTalhao(e, id)!
  const f = achaFazenda(e, t.faz)
  const irmaos = useTalhoes(e, t.faz)
  const r = useRotaOrdenada(e, t.faz)
  const aba: Aba = (ABAS.find(a => a[0] === abaRota)?.[0]) || 'visao'
  const [data, setData] = useState(DATA_ATUAL)
  const [vista, setVista] = useState<Vista>('ndvi')
  const camada: 'ndvi' | 'rgb' = vista === 'ndvi' ? 'ndvi' : 'rgb'
  const [zonas, setZonas] = useState(true)
  const [pontosOn, setPontosOn] = useState(true)
  const m = useNdvi(t, data)
  const serie = useSerie(t, DATAS, SERIE)
  const g = useGrade(t, data)
  const rel = useRelevo(t)
  const pico = serie?.length ? Math.max(...serie.filter(p => p.d < '2026-02-01').map(p => p.v)) : undefined
  const comp = useMemo(() => t.serie ? [{ nome: t.serie === 'A' ? 'Talhão 2' : 'Talhão 1', pts: SERIE.map(s => ({ d: s.d, v: s[t.serie === 'A' ? 'B' : 'A'] })) }] : [], [t])
  const [sel, setSel] = useState(-1)
  const alertas = ALERTAS.filter(a => a.t === t.id)
  const insp = e.insp.filter(q => q.talhao === t.id)
  const cena = !!f?.cena
  const manchas = useMemo(() => zonas && cena && data >= DATA_ATUAL
    ? alertas.filter(a => a.z != null).map(a => pinoDoAlerta(a, () => t)) : [], [zonas, cena, data, alertas])
  const pontos = useMemo(() => pontosOn ? insp.map(q => ({ pos: posAlerta(ALERTAS.find(a => a.id === q.alerta)!, x => achaTalhao(e, x)), ok: q.confirmada })) : [], [pontosOn, insp, e])
  const iSel = sel >= 0 ? sel : Math.max(0, (serie || []).findIndex(p => p.d >= ATUAL_ISO))
  const inspecionar = (aid: string) => { const i = r.findIndex(p => p.a.id === aid); vai(i >= 0 ? 'navegar/' + i : 'campo') }
  const ir = (a: Aba) => vai('talhao/' + t.id + (a === 'visao' ? '' : '/' + a))

  return (
    <div className="pagina talhao">
      <div className="talhao-topo">
        <a className="voltar" href={'#/fazenda/' + t.faz}><Icone n="voltar" c="p" />{f?.nome}</a>
        <Seletor rotulo="Talhão" valor={t.id} opcoes={irmaos.map(x => ({ id: x.id, nome: x.nome, sub: x.cult + ' · ' + area(x.ha, e.unidade) }))}
          onTroca={id2 => vai('talhao/' + id2 + (aba === 'visao' ? '' : '/' + aba))} />
        <p className="sub">{t.cult} · {area(t.ha, e.unidade)}</p>
        <button type="button" onClick={() => pdfTalhao(t, alertas, e.unidade).then(ok => { if (!ok) aviso('Libere pop-ups para gerar o PDF') })}
          className="fy-chip fy-focus ml-auto inline-flex h-9 items-center gap-1.5 rounded-full px-3.5 text-[13px] font-medium"><FileText className="h-4 w-4" />PDF do talhão</button>
      </div>
      <Abas id="talhao" abas={ABAS} sel={aba} onSel={ir} />
      <AnimatePresence mode="wait" initial={false}>
        <motion.div key={aba} initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -6 }} transition={{ duration: 0.22, ease: EASE }}>
          {aba === 'visao' && (
            <div className="visao">
              <div className="visao-mapa">
                <div className="talhao-mapa">
                  <Mapa data={data} camada={camada} livre={!cena} talhoes={[t]} sel={t.id} manchas={manchas} pontos={pontos}
                    ndviPorTalhao={!cena && camada === 'ndvi' && m ? { [t.id]: m.media } : undefined}
                    extra={vista === 'relevo' ? (rel && rel !== 'erro' ? 'solo' : 'relevo') : (vista === 'zonas' || vista === 'estresse') && g ? 'solo' : null}
                    soloUrl={vista === 'zonas' ? g?.urlZonas : vista === 'estresse' ? g?.urlEstresse : vista === 'relevo' && rel && rel !== 'erro' ? rel.url : undefined}
                    soloCantos={vista === 'relevo' && rel && rel !== 'erro' ? rel.cantos : undefined}
                    enquadrar={t.contorno} inicio={t.contorno} margem={50} rotulo={'Mapa do ' + t.nome} />
                  <Legenda vista={vista} rel={rel} />
                  <div className="mapa-sobre mapa-ctl">
                    <div className="seg" role="group" aria-label="Camada">
                      {VISTAS.filter(([k]) => cena || k === 'ndvi' || k === 'rgb' || k === 'relevo').map(([k, n]) => <button key={k} aria-pressed={vista === k} onClick={() => setVista(k)}>{n}</button>)}
                    </div>
                    <div className="seg" role="group" aria-label="Mostrar no mapa">
                      {cena && <button aria-pressed={zonas} onClick={() => setZonas(!zonas)}>Manchas</button>}
                      <button aria-pressed={pontosOn} onClick={() => setPontosOn(!pontosOn)}>Pontos</button>
                    </div>
                  </div>
                </div>
                <Datas data={data} onData={setData} />
              </div>
              <div className="visao-lado">
                <dl className="numeros grande">
                  <div><dt>NDVI médio</dt><dd><NdviChip v={m?.media} /></dd></div>
                  <div><dt>Abaixo de 0,6</dt><dd>{m ? Math.round(m.baixo * 100) + '%' : '-'}</dd></div>
                  <div><dt>Perímetro</dt><dd>{num(perimetroKm(t.contorno), 2)} km</dd></div>
                  <div><dt>Alertas</dt><dd>{alertas.length}</dd></div>
                </dl>
                <Afazeres t={t} alertas={alertas} />
                <section className="cartao">
                  <h2>Vigor na safra</h2>
                  {serie ? <Curva series={[{ nome: t.nome, pts: serie }, ...comp]} sel={iSel} onSel={setSel} /> : <div className="esqueleto" style={{ height: 220 }} />}
                </section>
              </div>
            </div>
          )}
          {aba === 'visao' && <Diagnostico t={t} g={g} rel={rel} fase={FASES[data] || 'Pleno vigor'} u={e.unidade} ndviPico={pico} />}
          {aba === 'mapas' && <Mapas t={t} alertas={alertas} u={e.unidade} />}
          {aba === 'pragas' && <Pragas t={t} alertas={alertas} u={e.unidade} onInspecionar={inspecionar} />}
          {aba === 'agua' && <Agua t={t} u={e.unidade} />}
          {aba === 'solo' && <Solo t={t} u={e.unidade} />}
          {aba === 'relevo' && <Relevo t={t} u={e.unidade} />}
          {aba === 'operacoes' && <Operacoes t={t} u={e.unidade} />}
        </motion.div>
      </AnimatePresence>
    </div>
  )
}

function Legenda({ vista, rel }: { vista: Vista; rel: RelevoDados | null | 'erro' }) {
  const caixa = 'pointer-events-none absolute bottom-3 left-3 z-[5] rounded-xl bg-[rgb(255_255_255/0.94)] px-3 py-2 text-[12px] shadow-[var(--fy-shadow)]'
  if (vista === 'zonas') return (
    <div className={caixa}><b className="mb-1 block">Zonas de manejo</b>
      {(['alta', 'media', 'baixa'] as const).map(k => <span key={k} className="mr-3 inline-flex items-center gap-1.5"><i className="h-3 w-3 rounded-sm" style={{ background: rgb(COR_ZONA[k]) }} />{k === 'media' ? 'média' : k}</span>)}
    </div>
  )
  if (vista === 'estresse') return (
    <div className={caixa}><b className="mb-1 block">Estresse hídrico</b>
      <i className="block h-2 w-40 rounded-sm" style={{ background: `linear-gradient(90deg,${RAMPA_ESTRESSE.map(([p, c]) => `${rgb(c)} ${p * 100}%`).join(',')})` }} />
      <span className="flex justify-between text-muted-foreground"><span>sem</span><span>severo</span></span>
    </div>
  )
  if (vista === 'relevo') return rel && rel !== 'erro' ? (
    <div className={caixa}><b className="mb-1 block">Altitude</b>
      <i className="block h-2 w-40 rounded-sm" style={{ background: `linear-gradient(90deg,${RAMPA_RELEVO.map(([p, c]) => `${rgb(c)} ${p * 100}%`).join(',')})` }} />
      <span className="flex justify-between text-muted-foreground"><span>{num(rel.min, 0)} m</span><span>{num(rel.max, 0)} m</span></span>
    </div>
  ) : <div className={caixa}><b>Relevo</b> <span className="text-muted-foreground">· sombreamento do terreno</span></div>
  if (vista === 'ndvi') return (
    <div className={caixa}><b className="mb-1 block">Vigor (NDVI)</b>
      <i className="block h-2 w-40 rounded-sm bg-[linear-gradient(90deg,#a50026,#f46d43,#fee08b,#a6d96a,#1a9850)]" />
      <span className="flex justify-between text-muted-foreground"><span>0</span><span>0,9</span></span>
    </div>
  )
  return null
}
