import { useEffect, useMemo, useRef, useState } from 'react'
import { AnimatePresence, motion } from 'motion/react'
import { ArrowUpRight, Layers, Plus, Search, TriangleAlert, X } from 'lucide-react'
import { Mapa } from '../comp/Mapa'
import { EASE, Miniatura, NdviChip } from '../comp/Pecas'
import { ALERTAS, CATEGORIAS, DATA_ATUAL, area, corNdvi, num, nTalhoes, pinoDoAlerta } from '../lib/dados'
import { achaFazenda, alertasDa, fazendaAtual, inspDoAlerta, useEstado, useNdviTodos, useTalhoes } from '../lib/estado'
import { vai } from '../lib/rotas'
import { situacao } from './Talhoes'
import { Medir, type Ferramenta } from '../comp/Medir'
import { COR_OUTRO, NovoAlfinete } from '../comp/Alfinetes'
import { CLASSES_USO, desmatamento, leCar, reservaExemplo, usoDoSolo } from '../lib/ambiental'
import { aviso } from '../comp/Pecas'
import type { LngLat } from '../lib/geo'

type Camada = 'ndvi' | 'sat' | 'alertas' | 'uso' | 'desmat'
type Filtro = 'todos' | 'alerta' | 'baixo'

export function Inicio({ faz }: { faz?: string }) {
  const e = useEstado()
  const f = achaFazenda(e, faz) || fazendaAtual(e)
  const ts = useTalhoes(e, f?.id)
  const ndvi = useNdviTodos(ts)
  const [camada, setCamada] = useState<Camada>('ndvi')
  const [base, setBase] = useState<'sat' | 'claro'>('sat')
  const [uso, setUso] = useState<Awaited<ReturnType<typeof usoDoSolo>> | null>(null)
  const [desm, setDesm] = useState<Awaited<ReturnType<typeof desmatamento>> | null>(null)
  const [car, setCar] = useState<{ nome: string; contorno: LngLat[]; exemplo?: boolean }[]>([])
  useEffect(() => { if (camada === 'uso' && !uso) usoDoSolo(DATA_ATUAL).then(setUso).catch(() => {}); if (camada === 'desmat' && !desm) desmatamento(DATA_ATUAL).then(setDesm).catch(() => {}) }, [camada, uso, desm])
  useEffect(() => { reservaExemplo(DATA_ATUAL).then(c => { if (c) setCar(x => x.length ? x : [{ nome: 'Reserva legal (exemplo)', contorno: c, exemplo: true }]) }).catch(() => {}) }, [])
  const linhasCar = useMemo(() => car.length && (camada === 'uso' || camada === 'desmat') ? { type: 'FeatureCollection' as const, features: car.map(c => ({ type: 'Feature', properties: { mestra: true }, geometry: { type: 'LineString', coordinates: [...c.contorno, c.contorno[0]] } })) } : undefined, [car, camada])
  const arqCar = useRef<HTMLInputElement>(null)
  const [filtro, setFiltro] = useState<Filtro>('todos')
  const [q, setQ] = useState('')
  const [destaque, setDestaque] = useState<string | null>(null)
  const [sel, setSel] = useState<string | null>(null)
  const [comp, setComp] = useState<string[]>([])
  const [medir, setMedir] = useState<Ferramenta | null>(null)
  const [mpts, setMpts] = useState<LngLat[]>([])
  const [fixando, setFixando] = useState(false)
  const [pinPos, setPinPos] = useState<LngLat | null>(null)
  const desenho = useMemo(() => medir === 'area' ? { pts: mpts, onAdd: (p: LngLat) => setMpts(q => [...q, p]), onMove: (i: number, p: LngLat) => setMpts(q => q.map((x, k) => k === i ? p : x)) } : undefined, [medir, mpts])
  const linhaMedida = useMemo(() => (medir === 'regua' || medir === 'perfil') && mpts.length > 1 ? { type: 'FeatureCollection' as const, features: [{ type: 'Feature', properties: { mestra: true }, geometry: { type: 'LineString', coordinates: mpts } }] } : undefined, [medir, mpts])
  // fazenda sem talhão: vai direto desenhar o primeiro
  useEffect(() => { if (f && !ts.length) location.replace('#/desenhar/' + f.id) }, [f, ts.length])

  // eslint-disable-next-line react-hooks/exhaustive-deps
  const alertas = useMemo(() => alertasDa(e, f?.id).filter(a => !inspDoAlerta(e, a.id)), [e.insp, e.proprios, f?.id])
  const lista = ts.filter(t => filtro === 'todos' || (filtro === 'alerta' ? alertas.some(a => a.t === t.id) : (ndvi[t.id] ?? 1) < 0.7))
    .filter(t => !q || t.nome.toLowerCase().includes(q.toLowerCase()))
  const comV = ts.filter(t => ndvi[t.id] != null)
  const media = comV.length ? comV.reduce((s, t) => s + ndvi[t.id] * t.ha, 0) / comV.reduce((s, t) => s + t.ha, 0) : null
  const manchas = useMemo(() => [
    ...(camada !== 'sat' ? alertas.filter(a => a.z != null).map(a => pinoDoAlerta(a, id => ts.find(t => t.id === id))) : []),
    ...e.alfinetes.map(p => ({ pos: p.pos, cor: p.cat === 'outro' ? COR_OUTRO : CATEGORIAS[p.cat].cor, rot: (p.cat === 'outro' ? 'Anotação' : CATEGORIAS[p.cat].nome) + (p.nota ? ': ' + p.nota : '') })),
    ...(pinPos ? [{ pos: pinPos, cor: '#111', rot: 'Novo alfinete' }] : []),
  ], [camada, alertas, ts, e.alfinetes, pinPos])
  const enquadrar = useMemo(() => {
    const t = ts.find(x => x.id === sel)
    return t ? t.contorno : ts.length ? ts.flatMap(x => x.contorno) : f ? [f.centro] : undefined
  }, [ts, sel, f])
  const largo = innerWidth > 860
  const margem = largo ? { top: sel ? 140 : 70, bottom: sel ? 300 : 70, left: sel ? 560 : 470, right: sel ? 160 : 70 } : { top: 70, bottom: Math.round(innerHeight * 0.5), left: 30, right: 30 }
  const marca = (id: string) => setComp(c => c.includes(id) ? c.filter(x => x !== id) : c.length < 3 ? [...c, id] : c)
  const tSel = ts.find(t => t.id === sel)
  if (!f) return null

  return (
    <div className="tela-mapa">
      <Mapa data={DATA_ATUAL} camada="rgb" livre={!f.cena} talhoes={ts} ndviPorTalhao={camada === 'ndvi' ? ndvi : undefined} sel={sel || undefined} destaque={destaque || undefined}
        base={base} extra={camada === 'uso' && uso ? 'solo' : camada === 'desmat' && desm ? 'solo' : null} soloUrl={camada === 'uso' ? uso?.url : camada === 'desmat' ? desm?.url : undefined} soloOpacidade={0.8} onDestaque={setDestaque} onTalhao={id => { if (!medir && !fixando) setSel(id) }} desenho={desenho} linhas={linhaMedida || linhasCar} eu={medir === 'coord' ? mpts[0] ?? null : null}
        onClique={p => { if (fixando) { setPinPos(p); return } if (medir === 'regua' || medir === 'perfil') setMpts(q => [...q, p]); else if (medir === 'coord') setMpts([p]) }} manchas={manchas} enquadrar={enquadrar} inicio={ts.flatMap(t => t.contorno)} margem={margem} rotulo={'Mapa da ' + f.nome} />

      <Medir modo={medir} setModo={m => { setFixando(false); setPinPos(null); setMedir(m) }} pts={mpts} limpa={() => setMpts([])} u={e.unidade} />
      <NovoAlfinete ativo={fixando} setAtivo={b => { setMedir(null); setFixando(b) }} pos={pinPos} limpa={() => setPinPos(null)} />
      <motion.aside className="painel-mapa" initial={{ opacity: 0, x: -24 }} animate={{ opacity: 1, x: 0 }} transition={{ duration: 0.5, ease: EASE }}>
        <div className="painel-corpo fy-scroll">
          <h1 className="text-[26px] font-semibold tracking-[-0.03em]">{f.nome}</h1>
          <p className="text-[14px] text-muted-foreground">{f.mun} · safra 2025/26</p>
          <dl className="mt-4 grid grid-cols-2 gap-2">
            {[['Área', area(ts.reduce((s, t) => s + t.ha, 0), e.unidade)], ['Talhões', String(ts.length)], ['NDVI médio', media != null ? num(media) : '-'], ['Alertas abertos', String(alertas.length)]].map(([k, v], i) => (
              <motion.div key={k} initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.1 + i * 0.05 }}
                className={`relative rounded-2xl px-3.5 py-2.5 ${i === 0 ? 'fy-hero' : 'bg-muted'}`}>
                <dt className={`relative z-[1] text-[12px] ${i === 0 ? 'text-[#b9e6cb]' : 'text-muted-foreground'}`}>{k}</dt>
                <dd className="relative z-[1] text-[20px] font-semibold tracking-[-0.02em] tabular-nums">{v}</dd>
              </motion.div>
            ))}
          </dl>

          <p className="mt-5 flex items-center gap-1.5 text-[12px] font-medium uppercase tracking-[0.06em] text-[var(--fy-faint)]"><Layers className="h-3.5 w-3.5" />Camada</p>
          <div className="mt-2 grid grid-cols-3 gap-1 rounded-[18px] bg-muted p-1">
            {([['ndvi', 'Vigor'], ['sat', 'Satélite'], ['alertas', 'Alertas'], ['uso', 'Uso do solo'], ['desmat', 'Desmatamento']] as [Camada, string][]).map(([k, n]) => (
              <button key={k} type="button" aria-pressed={camada === k} onClick={() => setCamada(k)}
                className={`fy-focus-in relative h-9 rounded-full text-[13.5px] font-medium ${camada === k ? 'text-[#f2f8f4]' : 'text-muted-foreground'}`}>
                {camada === k && <motion.span layoutId="mapa-camada" className="fy-primary absolute inset-0 rounded-full" transition={{ type: 'spring', bounce: 0, duration: 0.4 }} />}
                <span className="relative">{n}</span>
              </button>
            ))}
          </div>

          {camada === 'uso' && (uso ? <ul className="mt-2 grid gap-1 rounded-2xl bg-muted p-2.5 text-[12.5px]">
            {CLASSES_USO.map((c, i) => <li key={c.id} className="flex items-center gap-2"><i className="h-3 w-3 rounded-sm" style={{ background: `rgb(${c.cor.join(',')})` }} /><span className="flex-1">{c.nome}</span><b className="tabular-nums">{area(uso.ha[i], e.unidade)}</b></li>)}
            <li className="text-[11.5px] text-muted-foreground">Cena inteira · seca de {uso.seca.slice(6)}/{uso.seca.slice(4, 6)} × safra · contorno claro: {car.map(c => c.nome).join(', ')}</li>
          </ul> : <div className="esqueleto mt-2 h-24" />)}
          {camada === 'desmat' && (desm ? <p className={`mt-2 rounded-2xl p-2.5 text-[12.5px] ${desm.ha > 1 ? 'bg-[var(--fy-rose-bg)] text-[var(--fy-rose)]' : 'bg-[var(--fy-soft)] text-[var(--fy-text)]'}`}><b>{desm.ha > 1 ? `${area(desm.ha, e.unidade)} de mata perdida` : 'Nenhuma perda de mata detectada'}</b> entre {desm.de.slice(4, 6)}/{desm.de.slice(2, 4)} e {desm.ate.slice(4, 6)}/{desm.ate.slice(2, 4)} na cena (em vermelho).</p> : <div className="esqueleto mt-2 h-16" />)}
          {(camada === 'uso' || camada === 'desmat') && <>
            <input ref={arqCar} type="file" accept=".geojson,.json" hidden onChange={async ev => { const f = ev.target.files?.[0]; ev.target.value = ''; if (!f) return; try { const r = leCar(await f.text()); if (!r.length) throw new Error(); setCar(r); aviso(`${r.length} área(s) do CAR importada(s)`) } catch { aviso('Não achei polígonos no arquivo do CAR') } }} />
            <button type="button" onClick={() => arqCar.current?.click()} className="fy-chip mt-2 h-9 w-full rounded-full text-[12.5px] font-medium">Importar reserva legal / APP do CAR (GeoJSON)</button>
          </>}
          <div className="mt-2 grid grid-cols-2 gap-1 rounded-full bg-muted p-1">
            {([['sat', 'Satélite'], ['claro', 'Mapa com estradas']] as const).map(([k, n]) => (
              <button key={k} type="button" aria-pressed={base === k} onClick={() => setBase(k)} className={`h-8 rounded-full text-[12.5px] font-medium ${base === k ? 'bg-card shadow-[var(--fy-shadow)]' : 'text-muted-foreground'}`}>{n}</button>
            ))}
          </div>
          <div className="mt-5 flex items-center gap-2">
            <label className="relative flex-1">
              <span className="sr-only">Buscar talhão</span>
              <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
              <input value={q} onChange={ev => setQ(ev.target.value)} placeholder="Buscar talhão" className="h-10 w-full rounded-full bg-muted pl-9 pr-3 text-[14.5px] outline-none focus-visible:shadow-[0_0_0_2px_var(--fy-600)]" />
            </label>
            <a href={'#/desenhar/' + f.id} className="fy-chip fy-focus inline-flex h-10 items-center gap-1.5 rounded-full px-3.5 text-sm font-medium"><Plus className="h-4 w-4" />Talhão</a>
          </div>
          <div className="mt-2.5 flex gap-1.5">
            {([['todos', 'Todos'], ['alerta', 'Com alerta'], ['baixo', 'Vigor < 0,7']] as [Filtro, string][]).map(([k, n]) => (
              <button key={k} type="button" aria-pressed={filtro === k} onClick={() => setFiltro(k)}
                className={`h-8 rounded-full px-3 text-[13px] font-medium ${filtro === k ? 'bg-[var(--fy-soft)] text-[var(--fy-text)]' : 'text-muted-foreground hover:bg-muted'}`}>{n}</button>
            ))}
          </div>

          <ul className="mt-3 grid gap-2">
            {lista.map((t, i) => {
              const nA = alertas.filter(a => a.t === t.id).length, marcado = comp.includes(t.id), sit = situacao(ndvi[t.id], alertas.some(a => a.t === t.id && a.pri === 'alta'))
              return (
                <motion.li key={t.id} initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.15 + 0.04 * i, duration: 0.35, ease: EASE }}
                  onMouseEnter={() => setDestaque(t.id)} onMouseLeave={() => setDestaque(null)}
                  className={`flex items-center gap-2 rounded-2xl p-2 pr-3 transition-colors ${sel === t.id || destaque === t.id ? 'bg-[var(--fy-soft)]' : 'bg-muted'} ${marcado ? 'ring-2 ring-[var(--fy-600)]' : ''}`}>
                  <label className="grid h-9 w-8 flex-none cursor-pointer place-items-center" aria-label={'Comparar ' + t.nome}>
                    <input type="checkbox" className="h-4 w-4 accent-[var(--fy-700)]" checked={marcado} disabled={!marcado && comp.length >= 3} onChange={() => marca(t.id)} />
                  </label>
                  <button type="button" onClick={() => setSel(t.id)} className="flex min-w-0 flex-1 items-center gap-3 text-left">
                    <Miniatura t={t} cor={ndvi[t.id] != null ? corNdvi(ndvi[t.id]) : undefined} />
                    <span className="min-w-0 flex-1">
                      <b className="block truncate font-semibold">{t.nome}</b>
                      <span className="block text-[12.5px] text-muted-foreground">{t.cult} · {area(t.ha, e.unidade)}{sit ? ' · ' + sit.t : ''}</span>
                    </span>
                    <span className="flex flex-col items-end gap-1"><NdviChip v={ndvi[t.id]} />{nA > 0 && <em className="conta">{nA}</em>}</span>
                  </button>
                </motion.li>
              )
            })}
          </ul>
          {!lista.length && <p className="mt-3 text-[13.5px] text-muted-foreground">Nenhum talhão com esse filtro.</p>}
          <p className="mt-4 text-[12.5px] text-muted-foreground">{nTalhoes(ts.length)} · toque num talhão para ver o resumo</p>
        </div>
      </motion.aside>

      <AnimatePresence>
        {tSel && (
          <motion.div key={tSel.id} initial={{ opacity: 0, y: 24 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: 16 }} transition={{ duration: 0.35, ease: EASE }}
            className="absolute bottom-5 right-5 z-20 w-[min(420px,calc(100%-32px))] rounded-[22px] bg-card p-4 shadow-[var(--fy-pop)] max-[860px]:bottom-auto max-[860px]:right-4 max-[860px]:top-4">
            <div className="flex items-start gap-3">
              <span className="grid h-14 w-14 flex-none place-items-center rounded-2xl bg-muted"><Miniatura t={tSel} cor={ndvi[tSel.id] != null ? corNdvi(ndvi[tSel.id]) : undefined} /></span>
              <div className="min-w-0 flex-1">
                <p className="text-[18px] font-semibold tracking-[-0.02em]">{tSel.nome}</p>
                <p className="text-[13px] text-muted-foreground">{tSel.cult} · {area(tSel.ha, e.unidade)}</p>
              </div>
              <button type="button" aria-label="Fechar" onClick={() => setSel(null)} className="fy-focus grid h-9 w-9 place-items-center rounded-full hover:bg-muted"><X className="h-4 w-4" /></button>
            </div>
            <div className="mt-3 grid grid-cols-3 gap-2 text-[13px]">
              <div className="rounded-xl bg-muted px-3 py-2"><p className="text-muted-foreground">NDVI</p><NdviChip v={ndvi[tSel.id]} /></div>
              <div className="rounded-xl bg-muted px-3 py-2"><p className="text-muted-foreground">Situação</p><b>{situacao(ndvi[tSel.id], alertas.some(a => a.t === tSel.id && a.pri === 'alta'))?.t ?? '-'}</b></div>
              <div className="rounded-xl bg-muted px-3 py-2"><p className="text-muted-foreground">Alertas</p><b>{alertas.filter(a => a.t === tSel.id).length}</b></div>
            </div>
            {ALERTAS.filter(a => a.t === tSel.id && !inspDoAlerta(e, a.id)).slice(0, 1).map(a => (
              <p key={a.id} className="mt-3 flex items-start gap-2 text-[13px]"><TriangleAlert className="mt-0.5 h-4 w-4 flex-none text-[var(--fy-amber)]" />{a.tipo} · {a.acao}</p>
            ))}
            <div className="mt-3 flex gap-2">
              <button type="button" onClick={() => vai('talhao/' + tSel.id)} className="fy-primary fy-focus inline-flex h-10 flex-1 items-center justify-center gap-1.5 rounded-full text-sm font-medium">Abrir talhão<ArrowUpRight className="h-4 w-4" /></button>
              <button type="button" onClick={() => vai('talhao/' + tSel.id + '/pragas')} className="fy-chip fy-focus h-10 rounded-full px-4 text-sm font-medium">Pragas</button>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      <AnimatePresence>
        {comp.length > 0 && (
          <motion.div className="barra-comp" initial={{ y: 80, x: '-50%', opacity: 0 }} animate={{ y: 0, x: '-50%', opacity: 1 }} exit={{ y: 80, x: '-50%', opacity: 0 }} transition={{ duration: 0.3, ease: EASE }}>
            <span>{comp.length} de 3</span>
            <button className="bt-txt" onClick={() => setComp([])}>Limpar</button>
            <button className="bt bt-p" disabled={comp.length < 2} onClick={() => vai('comparar/' + comp.join(','))}>Comparar</button>
          </motion.div>
        )}
      </AnimatePresence>
      {camada === 'ndvi' && !tSel && <div className="legenda-ndvi" aria-hidden="true"><span>NDVI</span><i /></div>}
    </div>
  )
}
