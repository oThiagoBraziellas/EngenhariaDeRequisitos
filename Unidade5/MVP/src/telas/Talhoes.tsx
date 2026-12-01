import { useEffect, useMemo, useState } from 'react'
import { AnimatePresence, motion } from 'motion/react'
import { ArrowUpRight, Bug, Check, Droplets, Plus, Search, TriangleAlert } from 'lucide-react'
import { Miniatura } from '../comp/Pecas'
import { ALERTAS, CLIMA, DATAS, DATA_ATUAL, SERIE, area, corNdvi, num, nTalhoes, type Talhao, ddmm } from '../lib/dados'
import { fazendaAtual, inspDoAlerta, useEstado, useNdviTodos, useSerie, useTalhoes, type Estado } from '../lib/estado'
import { vai } from '../lib/rotas'
import { mediaIndice, mediaRegiao } from '../lib/indices'
import { COR_ZONA, balancoHidrico, corEstresse, kcDaFase, nivelRisco, rgb, riscoPragas, useGrade } from '../lib/analise'

type Filtro = 'todos' | 'Soja' | 'Milho' | 'alerta' | 'baixo'
type Ordem = 'ndvi' | 'area' | 'nome'
const E_OUT = [0.22, 1, 0.36, 1] as const

/** Situação do talhão: o NDVI médio, piorado por alerta de prioridade alta ainda aberto. */
export const situacao = (v?: number, alta = false) => v == null ? null : v >= 0.7 && !alta ? { t: 'Saudável', c: 'text-[var(--fy-text)] bg-[var(--fy-soft)]' } : v >= 0.6 ? { t: 'Atenção', c: 'text-[var(--fy-amber)] bg-[var(--fy-amber-bg)]' } : { t: 'Crítico', c: 'text-[var(--fy-rose)] bg-[var(--fy-rose-bg)]' }

function Pilulas<T extends string>({ op, v, muda, rot }: { op: [T, string][]; v: T; muda: (x: T) => void; rot: string }) {
  return (
    <div role="group" aria-label={rot} className="fy-noscroll inline-flex max-w-full gap-0.5 overflow-x-auto rounded-full bg-card p-[5px] shadow-[var(--fy-shadow)]">
      {op.map(([id, nome]) => (
        <button key={id} type="button" aria-pressed={v === id} onClick={() => muda(id)}
          className={`fy-focus-in relative h-10 flex-none whitespace-nowrap rounded-full px-4 text-sm font-medium ${v === id ? 'text-[#f2f8f4]' : 'text-muted-foreground hover:text-foreground'}`}>
          {v === id && <motion.span layoutId={'pil-' + rot} className="fy-primary absolute inset-0 rounded-full" transition={{ type: 'spring', bounce: 0, duration: 0.45 }} />}
          <span className="relative">{nome}</span>
        </button>
      ))}
    </div>
  )
}

/** Linha da safra em miniatura. */
function Mini({ t }: { t: Talhao }) {
  const s = useSerie(t, DATAS, SERIE)
  if (!s?.length) return <span className="block h-9" />
  const W = 120, H = 36, x0 = +new Date(s[0].d), x1 = +new Date(s[s.length - 1].d)
  const d = s.map((p, i) => `${i ? 'L' : 'M'}${(((+new Date(p.d) - x0) / (x1 - x0)) * W).toFixed(1)} ${(H - 3 - p.v * (H - 6)).toFixed(1)}`).join(' ')
  return (
    <svg viewBox={`0 0 ${W} ${H}`} className="h-9 w-[120px]" aria-hidden="true">
      <motion.path d={d} fill="none" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" style={{ stroke: 'var(--fy-600)' }}
        initial={{ pathLength: 0 }} animate={{ pathLength: 1 }} transition={{ duration: 1.1, ease: E_OUT }} />
    </svg>
  )
}

function Cartao({ t, v, e, i, marcado, cheio, onMarca }: { t: Talhao; v?: number; e: Estado; i: number; marcado: boolean; cheio: boolean; onMarca: () => void }) {
  const al = ALERTAS.filter(a => a.t === t.id && !inspDoAlerta(e, a.id))
  const ult = e.insp.filter(q => q.talhao === t.id).sort((a, b) => b.quando.localeCompare(a.quando))[0]
  const sit = situacao(v, al.some(a => a.pri === 'alta'))
  const g = useGrade(t, DATA_ATUAL)
  const praga = riscoPragas(t.cult, CLIMA, 'Pleno vigor')[0]
  const bal = balancoHidrico(CLIMA, t.centro[1], kcDaFase(t.cult, 'Pleno vigor'))
  const est = g ? Math.min(1, g.estresse * 0.6 + bal.indice * 0.4) : bal.indice
  return (
    <motion.li layout initial={{ opacity: 0, y: 24, scale: 0.985 }} animate={{ opacity: 1, y: 0, scale: 1 }} exit={{ opacity: 0, scale: 0.97 }}
      transition={{ duration: 0.6, ease: E_OUT, delay: i * 0.05 }} whileHover={{ y: -4 }}
      className={`relative flex min-w-0 flex-col rounded-[20px] bg-card p-5 shadow-[var(--fy-shadow)] ${marcado ? 'ring-2 ring-[var(--fy-600)]' : ''}`}>
      <div className="flex items-start gap-3.5">
        <span className="grid h-16 w-16 flex-none place-items-center rounded-2xl bg-muted"><Miniatura t={t} cor={v != null ? corNdvi(v) : undefined} /></span>
        <div className="min-w-0 flex-1">
          <h2 className="mb-0 truncate text-[18px] font-semibold tracking-[-0.02em] text-inherit">{t.nome}</h2>
          <p className="text-[13.5px] text-muted-foreground">{t.cult} · {area(t.ha, e.unidade)}</p>
          {sit && <span className={`mt-1.5 inline-block rounded-md px-2 py-0.5 text-[11.5px] font-semibold ${sit.c}`}>{sit.t}</span>}
        </div>
        <button type="button" onClick={() => vai('talhao/' + t.id)} aria-label={'Abrir ' + t.nome}
          className="fy-focus grid h-[38px] w-[38px] flex-none place-items-center rounded-full shadow-[inset_0_0_0_1.5px_currentColor] transition-[transform,background-color,color] duration-300 hover:rotate-45 hover:bg-foreground hover:text-card">
          <ArrowUpRight className="h-5 w-5" />
        </button>
      </div>
      <div className="mt-5 flex items-end justify-between gap-3">
        <div>
          <p className="text-[12.5px] text-muted-foreground">NDVI em {ddmm(DATA_ATUAL)}</p>
          <p className="text-[34px] font-semibold leading-none tracking-[-0.04em] tabular-nums">{v != null ? num(v) : '-'}</p>
        </div>
        <Mini t={t} />
      </div>
      {g && (
        <div className="mt-4">
          <div className="flex justify-between text-[12px] text-muted-foreground"><span>Zonas de manejo</span><span>{Math.round(g.zonas.baixa * 100)}% vigor baixo</span></div>
          <div className="mt-1 flex h-2.5 overflow-hidden rounded-full">
            {(['alta', 'media', 'baixa'] as const).map(k => <span key={k} style={{ width: `${g.zonas[k] * 100}%`, background: rgb(COR_ZONA[k]) }} />)}
          </div>
        </div>
      )}
      <div className="mt-3 flex flex-wrap gap-1.5 text-[12px] font-medium">
        <span className="inline-flex items-center gap-1.5 rounded-full bg-muted px-2.5 py-1"><Droplets aria-hidden="true" className="h-3.5 w-3.5 flex-none" style={{ color: corEstresse(est) }} />Água: {bal.status.replace('Estresse ', '').replace('Sem estresse', 'ok')}</span>
        <span className="inline-flex items-center gap-1.5 rounded-full bg-muted px-2.5 py-1"><Bug aria-hidden="true" className={`h-3.5 w-3.5 flex-none ${praga.risco >= 0.66 ? 'text-[var(--fy-rose)]' : praga.risco >= 0.33 ? 'text-[var(--fy-amber)]' : 'text-[var(--fy-600)]'}`} />{praga.nome}: {nivelRisco(praga.risco).toLowerCase()}</span>
      </div>
      <dl className="mt-3 grid grid-cols-2 gap-2 text-[13px]">
        <div className="rounded-xl bg-muted px-3 py-2"><dt className="text-muted-foreground">Alertas</dt><dd className={`font-semibold ${al.some(a => a.pri === 'alta') ? 'text-[var(--fy-rose)]' : ''}`}>{al.length ? `${al.length} aberto${al.length > 1 ? 's' : ''}` : 'Nenhum'}</dd></div>
        <div className="rounded-xl bg-muted px-3 py-2"><dt className="text-muted-foreground">Última inspeção</dt><dd className="font-semibold">{ult ? new Date(ult.quando).toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit' }) + ' · ' + (ult.confirmada ? ult.achado.toLowerCase() : 'descartado') : 'Nunca'}</dd></div>
      </dl>
      {al[0] && <p className="mt-3 flex items-start gap-2 text-[13px] text-muted-foreground"><TriangleAlert className="mt-0.5 h-4 w-4 flex-none text-[var(--fy-amber)]" />{al[0].tipo}: {al[0].acao.toLowerCase()}</p>}
      <div className="mt-auto flex items-center gap-2 pt-4">
        <button type="button" onClick={() => vai('talhao/' + t.id)} className="fy-primary fy-focus h-10 flex-1 rounded-full text-sm font-medium">Abrir talhão</button>
        <button type="button" aria-pressed={marcado} disabled={!marcado && cheio} onClick={onMarca}
          className={`fy-focus inline-flex h-10 items-center gap-1.5 rounded-full px-4 text-sm font-medium disabled:opacity-40 ${marcado ? 'bg-[var(--fy-soft)] text-[var(--fy-text)]' : 'fy-chip'}`}>
          {marcado && <Check className="h-4 w-4" />}Comparar
        </button>
      </div>
    </motion.li>
  )
}

function Ranking({ ts, ndvi }: { ts: Talhao[]; ndvi: Record<string, number> }) {
  const e = useEstado()
  const [ndwi, setNdwi] = useState<Record<string, number>>({})
  const [regiao, setRegiao] = useState<{ ndvi: number; ndwi: number } | null>(null)
  useEffect(() => {
    let v = true
    Promise.all(ts.map(t => mediaIndice(t.pct, DATA_ATUAL, 'ndwi').then(x => [t.id, x] as const))).then(r => { if (v) setNdwi(Object.fromEntries(r)) }).catch(() => {})
    Promise.all([mediaRegiao(ts.map(t => t.pct), DATA_ATUAL), mediaRegiao(ts.map(t => t.pct), DATA_ATUAL, 'ndwi')]).then(([a, b]) => { if (v) setRegiao({ ndvi: a, ndwi: b }) }).catch(() => {})
    return () => { v = false }
  }, [ts])
  const lin = ts.map(t => ({ t, v: ndvi[t.id], w: ndwi[t.id], a: ALERTAS.filter(x => x.t === t.id && !inspDoAlerta(e, x.id)).length })).filter(l => l.v != null).sort((a, b) => b.v - a.v)
  if (!lin.length) return null
  const max = Math.max(...lin.map(l => l.v), regiao?.ndvi ?? 0)
  // escala a partir de 0,5: em pleno vigor tudo fica entre 0,8 e 0,9 e barras de 0 a máx. pareceriam iguais
  const esc = (v: number) => Math.max(4, ((v - 0.5) / Math.max(0.01, max - 0.5)) * 100)
  return (
    <section className="mb-5 rounded-[20px] bg-card p-4 shadow-[var(--fy-shadow)]">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h2 className="mb-0 text-[16px] font-semibold text-inherit">Ranking de vigor em {ddmm(DATA_ATUAL)}</h2>
        {regiao && !Number.isNaN(regiao.ndvi) && <span className="text-[12.5px] text-muted-foreground">Lavouras vizinhas na mesma imagem: NDVI <b className="text-foreground">{num(regiao.ndvi)}</b> · NDWI <b className="text-foreground">{num(regiao.ndwi)}</b></span>}
      </div>
      <ol className="mt-3 grid gap-1.5 sm:grid-cols-2">
        {lin.map((l, i) => {
          const dif = regiao ? l.v - regiao.ndvi : 0
          return (
            <li key={l.t.id}>
              <button type="button" onClick={() => vai('talhao/' + l.t.id)} className="flex w-full items-center gap-2 rounded-xl px-2 py-1.5 text-left text-[13px] hover:bg-muted">
                <b className="w-5 text-right tabular-nums text-muted-foreground">{i + 1}</b>
                <span className="w-20 truncate font-medium">{l.t.nome}</span>
                <span className="relative h-2.5 flex-1 overflow-hidden rounded-full bg-muted">
                  <motion.span className="absolute inset-y-0 left-0 rounded-full" style={{ background: corNdvi(l.v) }} initial={{ width: 0 }} animate={{ width: `${esc(l.v)}%` }} transition={{ duration: 0.8, ease: E_OUT, delay: i * 0.03 }} />
                  {regiao && !Number.isNaN(regiao.ndvi) && <span className="absolute inset-y-0 w-0.5 bg-[var(--fy-950)]" style={{ left: `${esc(regiao.ndvi)}%` }} title="média da região" />}
                </span>
                <span className="w-10 text-right tabular-nums font-semibold">{num(l.v)}</span>
                <span className={`w-12 text-right tabular-nums text-[12px] ${dif >= 0 ? 'text-[var(--fy-text)]' : 'text-[var(--fy-rose)]'}`}>{regiao ? (dif >= 0 ? '+' : '') + num(dif) : ''}</span>
                <span className="w-14 text-right text-[12px] text-[#2563eb] tabular-nums" title="água na planta (NDWI)">{l.w != null && !Number.isNaN(l.w) ? num(l.w) : ''}</span>
                {l.a > 0 ? <em className="conta">{l.a}</em> : <span className="w-5" />}
              </button>
            </li>
          )
        })}
      </ol>
      <p className="mt-2 text-[11.5px] text-muted-foreground">Barra: NDVI · traço escuro: média das lavouras vizinhas · azul: NDWI (água na planta) · vermelho: alertas abertos.</p>
    </section>
  )
}

export function Talhoes() {
  const e = useEstado()
  const f = fazendaAtual(e)
  const ts = useTalhoes(e, f?.id)
  const ndvi = useNdviTodos(ts)
  const [filtro, setFiltro] = useState<Filtro>('todos')
  const [ordem, setOrdem] = useState<Ordem>('ndvi')
  const [q, setQ] = useState('')
  const [comp, setComp] = useState<string[]>([])
  // urgência: soma dos alertas abertos pesada pela prioridade
  const urg = (t: Talhao) => ALERTAS.filter(a => a.t === t.id && !inspDoAlerta(e, a.id)).reduce((s, a) => s + (a.pri === 'alta' ? 100 : a.pri === 'média' ? 10 : 1), 0)
  const lista = useMemo(() => ts.filter(t => {
    if (filtro === 'Soja' || filtro === 'Milho') return t.cult === filtro
    if (filtro === 'alerta') return ALERTAS.some(a => a.t === t.id && !inspDoAlerta(e, a.id))
    if (filtro === 'baixo') return (ndvi[t.id] ?? 1) < 0.7
    return true
  }).filter(t => !q || t.nome.toLowerCase().includes(q.toLowerCase()))
    .sort((a, b) => ordem === 'nome' ? a.num - b.num : ordem === 'area' ? b.ha - a.ha : urg(b) - urg(a) || (ndvi[a.id] ?? 1) - (ndvi[b.id] ?? 1)), [ts, filtro, ordem, q, ndvi, e])
  const total = ts.reduce((s, t) => s + t.ha, 0)
  const marca = (id: string) => setComp(c => c.includes(id) ? c.filter(x => x !== id) : c.length < 3 ? [...c, id] : c)

  return (
    <div className="px-2.5 pb-28 pt-6 sm:px-[22px]">
      <div className="mb-5 flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-[30px] font-semibold leading-[1.1] tracking-[-0.035em] sm:text-[34px]">Talhões</h1>
          <p className="mt-1.5 text-muted-foreground">{f?.nome} · {nTalhoes(ts.length)} · {area(total, e.unidade)}</p>
        </div>
        <a href={'#/desenhar/' + f?.id} className="fy-primary fy-focus inline-flex h-12 items-center gap-2.5 rounded-full px-6 text-[15px] font-medium"><Plus className="h-5 w-5" />Novo talhão</a>
      </div>
      <div className="mb-5 flex flex-wrap items-center gap-3">
        <Pilulas rot="Filtrar" v={filtro} muda={setFiltro} op={[['todos', 'Todos'], ['Soja', 'Soja'], ['Milho', 'Milho'], ['alerta', 'Com alerta'], ['baixo', 'Vigor < 0,7']]} />
        <Pilulas rot="Ordenar" v={ordem} muda={setOrdem} op={[['ndvi', 'Mais urgente'], ['area', 'Maior área'], ['nome', 'Nome']]} />
        <label className="relative ml-auto w-full sm:w-[240px]">
          <span className="sr-only">Buscar talhão</span>
          <Search className="pointer-events-none absolute left-4 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
          <input value={q} onChange={ev => setQ(ev.target.value)} placeholder="Buscar talhão" className="h-11 w-full rounded-full bg-card pl-10 pr-4 text-[15px] shadow-[var(--fy-shadow)] outline-none focus-visible:shadow-[0_0_0_2px_var(--fy-600)]" />
        </label>
      </div>
      <Ranking ts={ts} ndvi={ndvi} />
      <motion.ul layout className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
        <AnimatePresence>
          {lista.map((t, i) => <Cartao key={t.id} t={t} v={ndvi[t.id]} e={e} i={i} marcado={comp.includes(t.id)} cheio={comp.length >= 3} onMarca={() => marca(t.id)} />)}
        </AnimatePresence>
      </motion.ul>
      {!lista.length && <p className="mt-6 text-center text-muted-foreground">Nenhum talhão com esse filtro.</p>}
      <AnimatePresence>
        {comp.length > 0 && (
          <motion.div initial={{ y: 80, opacity: 0, x: '-50%' }} animate={{ y: 0, opacity: 1, x: '-50%' }} exit={{ y: 80, opacity: 0, x: '-50%' }} transition={{ duration: 0.3, ease: E_OUT }}
            className="fixed bottom-6 left-1/2 z-40 flex items-center gap-3 rounded-full bg-[var(--fy-950)] py-2 pl-5 pr-2 text-[14px] text-[#f1f8f3] shadow-[var(--fy-pop)]">
            {comp.length} de 3
            <button type="button" onClick={() => setComp([])} className="px-2 opacity-80 hover:opacity-100">Limpar</button>
            <button type="button" disabled={comp.length < 2} onClick={() => vai('comparar/' + comp.join(','))} className="h-10 rounded-full bg-[#f1f8f3] px-5 font-medium text-[var(--fy-950)] disabled:opacity-50">Comparar</button>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  )
}
