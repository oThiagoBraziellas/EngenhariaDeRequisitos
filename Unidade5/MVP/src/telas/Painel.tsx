import { useEffect, useId, useLayoutEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { animate, motion, useMotionValue, useReducedMotion, useSpring, type Variants } from 'motion/react'
import { ArrowUpRight, CloudRain, Sprout, Droplets, MapPinned, Route, Satellite, Thermometer, TriangleAlert, Wind } from 'lucide-react'
import { usePrevisao } from '../lib/previsao'
import { ESTOQUE_EXEMPLO, OPERACAO_HA, PRECO, aplicacoesExemplo } from '../lib/operacoes'
import { produtividade } from '../lib/analise'
import { AGORA, CLIMA, FASES, NUVEM, area, chuva14, diasUmidos, haAlerta, km, num, nTalhoes, corNdvi, type Alerta, type Talhao, DATA_ATUAL, ATUAL_ISO, HOJE_ISO, PERIODO_CLIMA, ddmm } from '../lib/dados'
import { alertasDa, fazendaAtual, inspDoAlerta, minutos, retornoCampo, totalM, useEstado, useNdviTodos, useRotaOrdenada, useTalhoes } from '../lib/estado'
import { vai } from '../lib/rotas'

/* Painel principal: visão da safra em cartões (base visual: Fernly project dashboard).
 */

const E_OUT = [0.22, 1, 0.36, 1] as const
const E_P4 = [0.16, 1, 0.3, 1] as const
const E_INOUT = [0.65, 0, 0.35, 1] as const

export const painelV: Variants = { hidden: {}, show: { transition: { staggerChildren: 0.07, delayChildren: 0.12 } } }
const cardV: Variants = { hidden: { opacity: 0, y: 36, scale: 0.985 }, show: { opacity: 1, y: 0, scale: 1, transition: { duration: 0.85, ease: E_OUT } } }
const fileV: Variants = { hidden: { opacity: 0, y: 10 }, show: { opacity: 1, y: 0, transition: { duration: 0.55, ease: E_OUT } } }
const rowV: Variants = { hidden: { opacity: 0, x: 18 }, show: (i: number) => ({ opacity: 1, x: 0, transition: { duration: 0.55, ease: E_OUT, delay: 0.55 + i * 0.045 } }) }


/* ------------------------------------------------------------------ peças */

function Magnetic({ children, className = '', onClick }: { children: ReactNode; className?: string; onClick: () => void }) {
  const reduce = useReducedMotion()
  const mx = useMotionValue(0), my = useMotionValue(0)
  const x = useSpring(mx, { stiffness: 260, damping: 26, mass: 0.6 }), y = useSpring(my, { stiffness: 260, damping: 26, mass: 0.6 })
  return (
    <motion.button type="button" onClick={onClick} style={{ x, y }}
      onPointerMove={e => {
        if (reduce || e.pointerType !== 'mouse') return
        const r = e.currentTarget.getBoundingClientRect()
        mx.set((e.clientX - r.left - r.width / 2) * 0.25); my.set((e.clientY - r.top - r.height / 2) * 0.3)
      }}
      onPointerLeave={() => { mx.set(0); my.set(0) }}
      className={`fy-focus inline-flex h-12 items-center justify-center gap-2.5 whitespace-nowrap rounded-full px-6 text-[15px] font-medium transition-[background-color,box-shadow,color] duration-200 ${className}`}>
      {children}
    </motion.button>
  )
}

function RiseTitle({ text }: { text: string }) {
  let n = 0
  return (
    <h1 aria-label={text} className="text-[30px] font-semibold leading-[1.1] tracking-[-0.035em] sm:text-[34px] xl:text-[38px]">
      {text.split(' ').map((w, wi) => (
        <span key={wi}>
          {wi > 0 ? ' ' : null}
          <span aria-hidden="true" className="-mb-[0.08em] inline-block overflow-hidden pb-[0.08em] align-top">
            {[...w].map((c, ci) => {
              const i = n++
              return <motion.span key={ci} className="inline-block" initial={{ y: '115%' }} animate={{ y: '0%' }} transition={{ duration: 0.85, ease: E_P4, delay: 0.05 + i * 0.024 }}>{c}</motion.span>
            })}
          </span>
        </span>
      ))}
    </h1>
  )
}

function useCountUp(to: number, delay = 0.4) {
  const reduce = useReducedMotion()
  const [v, setV] = useState(reduce ? to : 0)
  const cur = useRef(reduce ? to : 0), first = useRef(true)
  useEffect(() => {
    if (reduce) { cur.current = to; setV(to); return }
    const c = animate(cur.current, to, { duration: 1.4, delay: first.current ? delay : 0, ease: E_OUT, onUpdate: x => { cur.current = x; setV(x) } })
    first.current = false
    return () => c.stop()
  }, [to, reduce, delay])
  return v
}

function Card({ children, className = '', area: a, label, lift }: { children: ReactNode; className?: string; area?: string; label?: string; lift?: boolean }) {
  return (
    <motion.section variants={cardV} aria-label={label} whileHover={lift ? { y: -4, transition: { duration: 0.45, ease: E_OUT } } : undefined}
      style={a ? { gridArea: a } : undefined} className={`relative min-w-0 rounded-[20px] bg-card p-[18px] shadow-[var(--fy-shadow)] sm:p-5 ${className}`}>
      {children}
    </motion.section>
  )
}
const Titulo = ({ children }: { children: ReactNode }) => <h2 className="mb-0 text-inherit text-[18px] font-medium tracking-[-0.02em]">{children}</h2>

/* ------------------------------------------------------------- cartões */

function Numero({ titulo, valor, fmt, nota, hero, a, onAbrir }: { titulo: string; valor: number; fmt?: (v: number) => string; nota: string; hero?: boolean; a: string; onAbrir: () => void }) {
  const v = useCountUp(valor)
  return (
    <Card area={a} lift className={`flex min-h-[150px] flex-col xl:min-h-[164px] ${hero ? 'fy-hero' : ''}`}>
      <div className="flex items-start justify-between gap-2.5">
        <h2 className="mb-0 text-inherit text-[14.5px] font-medium tracking-[-0.015em] sm:text-[16.5px]">{titulo}</h2>
        <button type="button" onClick={onAbrir} aria-label={'Abrir ' + titulo.toLowerCase()}
          className={`fy-focus grid h-[30px] w-[30px] flex-none place-items-center rounded-full transition-[transform,background-color,color] duration-300 hover:rotate-45 sm:h-[38px] sm:w-[38px] ${hero ? 'bg-[#f1f8f3] text-[var(--fy-950)] hover:bg-[var(--fy-400)]' : 'shadow-[inset_0_0_0_1.5px_currentColor] hover:bg-foreground hover:text-card'}`}>
          <ArrowUpRight className="h-4 w-4 sm:h-5 sm:w-5" />
        </button>
      </div>
      <p className="mb-2 mt-auto pt-3 tabular-nums text-[40px] font-semibold leading-none tracking-[-0.04em] sm:text-[48px]">{fmt ? fmt(v) : Math.round(v)}</p>
      <p className={`text-[11.5px] sm:text-[13px] ${hero ? 'text-[#b9e6cb]' : 'text-muted-foreground'}`}>{nota}</p>
    </Card>
  )
}

interface Barra { id: string; curto: string; nome: string; v: number; link: string }
/** Barras de vigor: altura = NDVI; listradas quando abaixo de 0,6 (precisa de atenção). */
function Vigor({ barras, titulo }: { barras: Barra[]; titulo: string }) {
  const cardRef = useRef<HTMLElement | null>(null)
  const barRefs = useRef<(HTMLButtonElement | null)[]>([])
  const tipRef = useRef<HTMLDivElement | null>(null)
  const [sel, setSel] = useState(0)
  const [pos, setPos] = useState({ x: 0, y: 0 })
  const [pronto, setPronto] = useState(false)
  const i = Math.min(sel, Math.max(0, barras.length - 1))
  useLayoutEffect(() => {
    const place = () => {
      const c = cardRef.current, b = barRefs.current[i], t = tipRef.current
      if (!c || !b || !t) return
      const cr = c.getBoundingClientRect(), br = b.getBoundingClientRect()
      setPos({ x: Math.min(cr.width - t.offsetWidth - 8, Math.max(8, br.left + br.width / 2 - cr.left - t.offsetWidth / 2)), y: br.top - cr.top - t.offsetHeight - 12 })
    }
    place()
    const c = cardRef.current; if (!c) return
    const ro = new ResizeObserver(place); ro.observe(c)
    return () => ro.disconnect()
  }, [i, pronto, barras])
  useEffect(() => { const t = setTimeout(() => setPronto(true), 950); return () => clearTimeout(t) }, [])
  const b = barras[i]
  // altura relativa à faixa dos talhões, para as diferenças aparecerem (o valor exato fica escrito embaixo)
  const vs = barras.map(x => x.v), lo = Math.min(...vs) - 0.03, hi = Math.max(...vs)
  const alt = (v: number) => hi > lo ? 30 + ((v - lo) / (hi - lo)) * 70 : 80
  const tom = (v: number) => v < 0.6 ? 'fy-hatch' : v < 0.7 ? 'bg-[var(--fy-400)]' : v < 0.85 ? 'bg-[var(--fy-700)]' : 'bg-[var(--fy-strong)]'
  return (
    <motion.section ref={(el: HTMLElement | null) => { cardRef.current = el }} variants={cardV} style={{ gridArea: 'an' }} aria-label={titulo}
      className="relative flex min-w-0 flex-col rounded-[20px] bg-card p-[18px] shadow-[var(--fy-shadow)] sm:p-5">
      <div className="flex items-baseline justify-between gap-3"><Titulo>{titulo}</Titulo><span className="text-[13px] text-muted-foreground">NDVI em {ddmm(DATA_ATUAL)}</span></div>
      <ol className="mt-8 grid min-h-[170px] flex-1 gap-2 sm:gap-3 xl:min-h-[150px]" style={{ gridTemplateColumns: `repeat(${Math.max(barras.length, 1)},minmax(0,1fr))` }}>
        {barras.map((x, k) => (
          <li key={x.id} className="grid min-w-0 grid-rows-[1fr_auto] gap-2.5">
            <button ref={el => { barRefs.current[k] = el }} type="button" aria-label={`${x.nome}, NDVI ${num(x.v)}`} aria-pressed={i === k}
              onPointerEnter={() => setSel(k)} onFocus={() => setSel(k)} onClick={() => i === k ? vai(x.link) : setSel(k)}
              style={{ height: `${alt(x.v)}%` }} className="fy-focus relative mx-auto min-h-10 w-full max-w-[64px] self-end overflow-hidden rounded-full">
              <motion.span initial={{ y: '101%' }} animate={{ y: '0%' }} transition={{ duration: 1, ease: E_P4, delay: 0.55 + k * 0.07 }}
                className={`absolute inset-0 rounded-[inherit] transition-[filter] hover:brightness-110 ${tom(x.v)}`} />
            </button>
            <span aria-hidden="true" className={`truncate text-center text-sm ${i === k ? 'font-semibold text-foreground' : 'text-[var(--fy-faint)]'}`}>{x.curto}<small className="block text-[11.5px] font-medium tabular-nums text-muted-foreground">{num(x.v)}</small></span>
          </li>
        ))}
      </ol>
      {b && (
        <motion.div ref={tipRef} aria-hidden="true" initial={{ opacity: 0, scale: 0.8 }}
          animate={{ x: pos.x, y: pos.y, opacity: pronto ? 1 : 0, scale: pronto ? 1 : 0.8 }}
          transition={{ x: { duration: 0.45, ease: E_OUT }, y: { duration: 0.45, ease: E_OUT }, opacity: { duration: 0.3 }, scale: { type: 'spring', bounce: 0, duration: 0.45 } }}
          className="fy-stem pointer-events-none absolute left-0 top-0 z-[2] whitespace-nowrap rounded-[7px] bg-card px-2 py-[3px] text-[11px] font-semibold shadow-[0_0_0_1px_var(--border),0_6px_16px_-8px_rgb(19_26_21/0.35)]">
          {b.nome} · {num(b.v)}
        </motion.div>
      )}
    </motion.section>
  )
}

/** Meia-lua com a área saudável, em atenção e crítica. */
function Saude({ partes }: { partes: { ok: number; aten: number; crit: number } }) {
  const raw = useId(), pid = 'hatch-' + raw.replace(/[^a-zA-Z0-9_-]/g, '')
  const tot = partes.ok + partes.aten + partes.crit
  const share = (k: 'ok' | 'aten' | 'crit') => tot ? (partes[k] / tot) * 100 : 0
  const pct = useCountUp(Math.round(share('ok')), 0.5)
  let at = 0
  const segs = (['ok', 'aten', 'crit'] as const).map(k => { const len = share(k), s = { k, len, off: -at }; at += len; return s })
  const cor = { ok: 'var(--fy-700)', aten: 'var(--fy-400)', crit: `url(#${pid})` }
  const D = 'M32 120a98 98 0 0 1 196 0'
  return (
    <div className="relative mx-auto mt-3 grid w-full max-w-[290px] flex-1 place-items-end">
      <svg viewBox="0 0 260 142" className="h-auto w-full overflow-visible" aria-hidden="true">
        <defs><pattern id={pid} patternUnits="userSpaceOnUse" width="8" height="8"><rect width="8" height="8" style={{ fill: 'var(--card)' }} /><path d="M-2 2l4-4M0 8l8-8M6 10l4-4" style={{ stroke: 'var(--fy-hatch)', strokeWidth: 2 }} /></pattern></defs>
        <path d={D} pathLength={100} fill="none" strokeWidth={44} strokeLinecap="round" style={{ stroke: 'var(--muted)' }} />
        {[...segs].reverse().map((s, i) => (
          <motion.path key={s.k} d={D} pathLength={100} fill="none" strokeWidth={44} strokeLinecap="round" style={{ stroke: cor[s.k] }}
            initial={{ strokeDasharray: '0 100', strokeDashoffset: 0, opacity: 0 }}
            animate={{ strokeDasharray: `${s.len} 100`, strokeDashoffset: s.off, opacity: s.len < 0.5 ? 0 : 1 }}
            transition={{ duration: 1.3, ease: E_INOUT, delay: 0.45 + (2 - i) * 0.08 }} />
        ))}
      </svg>
      <p className="absolute inset-x-0 bottom-0 grid justify-items-center">
        <span className="text-[44px] font-semibold leading-none tracking-[-0.05em] xl:text-[48px]">{Math.round(pct)}%</span>
        <span className="mt-1 text-[13px] text-muted-foreground">da área saudável</span>
      </p>
    </div>
  )
}

/* ---------------------------------------------------------------- tela */

const HOJE = DATA_ATUAL
const PROXIMA = (() => { const d = new Date(ATUAL_ISO + 'T12:00:00'); d.setDate(d.getDate() + 5); return d.toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit' }) })()
const FASE_LISTA = Object.entries(FASES)
const dia = (d: string) => +new Date(`${d.slice(0, 4)}-${d.slice(4, 6)}-${d.slice(6)}T12:00:00`)
const posFase = (d: string) => (dia(d) - dia(FASE_LISTA[0][0])) / (dia(FASE_LISTA[FASE_LISTA.length - 1][0]) - dia(FASE_LISTA[0][0]))
const progSafra = posFase(HOJE)
const HOJE_D = HOJE_ISO.replaceAll('-', '')
const COLHEITA = FASE_LISTA.find(([, f]) => f === 'Colheita')?.[0] ?? '20260215'
const diasDesde = Math.round((dia(HOJE_D) - dia(FASE_LISTA[0][0])) / 864e5)
const diasAte = Math.round((dia(COLHEITA) - dia(HOJE_D)) / 864e5)

export function Painel({ busca = '' }: { busca?: string }) {
  const e = useEstado()
  const fz = fazendaAtual(e)
  const ts = useTalhoes(e, fz?.id)
  const ndvi = useNdviTodos(ts)
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const al = useMemo(() => alertasDa(e, fz?.id), [e.proprios, fz?.id])
  const abertos = al.filter(a => !inspDoAlerta(e, a.id))
  const ids = new Set(ts.map(t => t.id))
  const insp = e.insp.filter(q => ids.has(q.talhao))
  const ha = ts.reduce((s, t) => s + t.ha, 0)
  const r = useRotaOrdenada(e, fz?.id)
  const prox = r.findIndex(p => !inspDoAlerta(e, p.a.id))
  const tal = (id: string) => ts.find(t => t.id === id)
  const q = busca.trim().toLowerCase()
  const comV = ts.filter(t => ndvi[t.id] != null)
  const media = comV.length ? comV.reduce((s, t) => s + ndvi[t.id] * t.ha, 0) / comV.reduce((s, t) => s + t.ha, 0) : null
  const rc = retornoCampo(e)

  const barras: Barra[] = comV.map(t => ({ id: t.id, curto: t.nome.replace('Talhão ', 'T'), nome: t.nome, v: ndvi[t.id], link: 'talhao/' + t.id }))
  const partes = ts.reduce((p, t) => {
    const v = ndvi[t.id]; if (v == null) return p
    if (v >= 0.7) p.ok += t.ha; else if (v >= 0.6) p.aten += t.ha; else p.crit += t.ha
    return p
  }, { ok: 0, aten: 0, crit: 0 })
  // alertas de mancha descontam a área da mancha da parte saudável
  al.forEach(a => { const h = haAlerta(a); if (h && !a.clima && partes.ok > h) { partes.ok -= h; partes.crit += h } })
  const listaA = abertos.filter(a => !q || `${a.tipo} ${tal(a.t)?.nome}`.toLowerCase().includes(q)).slice(0, 5)
  const porCult = ['Soja', 'Milho'].map(c => ({ c, ha: ts.filter(t => t.cult === c).reduce((s, t) => s + t.ha, 0), n: ts.filter(t => t.cult === c).length })).filter(x => x.n)

  const pri = { alta: 'text-[var(--fy-rose)] bg-[var(--fy-rose-bg)]', 'média': 'text-[var(--fy-amber)] bg-[var(--fy-amber-bg)]', baixa: 'text-[var(--fy-text)] bg-[var(--fy-soft)]' }
  const priTxt = { alta: 'Alta', 'média': 'Média', baixa: 'Baixa' }
  const ativa = prox >= 0 ? r[prox] : undefined

  return (
    <>
      <div className="mb-5 flex flex-wrap items-end justify-between gap-x-6 gap-y-4 px-1 sm:mb-6 sm:px-0">
        <div>
          <RiseTitle text="Painel da safra" />
          <motion.p variants={fileV} className="mt-1.5 text-muted-foreground">{fz?.nome} · {fz?.mun} · safra 2025/26 · imagem de {ddmm(DATA_ATUAL)}</motion.p>
        </div>
        <motion.div variants={fileV} className="flex w-full flex-wrap gap-3 sm:w-auto [&>*]:flex-1 sm:[&>*]:flex-none">
          <Magnetic className="fy-primary" onClick={() => vai('fazenda/' + fz?.id)}><MapPinned className="h-5 w-5" />Abrir no mapa</Magnetic>
          <Magnetic className="fy-ghost" onClick={() => vai('campo')}><Route className="h-5 w-5" />Ir a campo</Magnetic>
        </motion.div>
      </div>

      <div className="fy-grid">
        <Numero a="s1" hero titulo="Área monitorada" valor={ha} fmt={v => area(v, e.unidade).replace(/ (ha|alq\.)$/, '')} nota={`${e.unidade === 'ha' ? 'hectares' : 'alqueires'} · NDVI médio ${media != null ? num(media) : '-'}`} onAbrir={() => vai('fazenda/' + fz?.id)} />
        <Numero a="s2" titulo="Talhões" valor={ts.length} nota={`${ts.filter(t => (ndvi[t.id] ?? 1) < 0.6).length} com vigor abaixo de 0,6`} onAbrir={() => vai('talhoes')} />
        <Numero a="s3" titulo="Alertas abertos" valor={abertos.length} nota={`${abertos.filter(a => a.pri === 'alta').length} com prioridade alta`} onAbrir={() => vai('alertas')} />
        <Numero a="s4" titulo="Inspeções" valor={insp.length} nota={insp.some(i => i.st === 'pendente') ? `${insp.filter(i => i.st === 'pendente').length} na fila sem sinal` : 'todas enviadas'} onAbrir={() => vai('fila')} />

        <Vigor barras={barras} titulo="Vigor por talhão" />

        <Card area="re" className="flex flex-col" label="Rota de hoje">
          <Titulo>Rota de hoje</Titulo>
          {ativa ? <>
            <p className="mt-5 text-[21px] font-semibold leading-[1.15] tracking-[-0.025em] text-[var(--fy-text)] xl:text-[22px]">{tal(ativa.a.t)?.nome} · {ativa.a.tipo}</p>
            <p className="mb-5 mt-2 text-[14px] text-muted-foreground">{r.length} pontos · {km(totalM(r))} · ~{minutos(r)} min</p>
            <button type="button" onClick={() => vai('navegar/' + prox)}
              className="fy-primary fy-focus mt-auto inline-flex h-12 w-full items-center justify-center gap-2.5 rounded-full text-[15px] font-medium">
              <Route className="h-5 w-5" />{prox === 0 ? 'Iniciar rota' : `Continuar do ponto ${prox + 1}`}
            </button>
          </> : <p className="mt-5 text-[15px] text-muted-foreground">Todos os pontos foram inspecionados.</p>}
        </Card>

        <div className="fy-side">
          <Card area="pr" className="fy-grow flex flex-col" label="Clima">
            <div className="flex items-baseline justify-between gap-3"><Titulo>Clima</Titulo><span className="text-[13px] text-muted-foreground">{PERIODO_CLIMA}</span></div>
            <div className="mt-4 grid grid-cols-3 gap-2 text-[12.5px]">
              <div className="rounded-xl bg-muted px-2.5 py-2"><Thermometer className="h-4 w-4 text-[var(--fy-text)]" /><b className="mt-1 block whitespace-nowrap text-[15px] tabular-nums">{num(AGORA.t, 0)}°C</b><span className="text-muted-foreground">agora</span></div>
              <div className="rounded-xl bg-muted px-2.5 py-2"><Droplets className="h-4 w-4 text-[var(--fy-text)]" /><b className="mt-1 block whitespace-nowrap text-[15px] tabular-nums">{AGORA.ur}%</b><span className="text-muted-foreground">umidade</span></div>
              <div className="rounded-xl bg-muted px-2.5 py-2"><CloudRain className="h-4 w-4 text-[var(--fy-text)]" /><b className="mt-1 block whitespace-nowrap text-[15px] tabular-nums">{num(chuva14, 0)} mm</b><span className="text-muted-foreground">chuva</span></div>
            </div>
            <div className="mt-4 flex h-[64px] items-end gap-[3px]" role="img" aria-label={`Chuva diária de ${PERIODO_CLIMA}, total ${num(chuva14, 0)} mm`}>
              {CLIMA.map((c, i) => (
                <motion.span key={c.d} title={`${c.d.slice(8)}/${c.d.slice(5, 7)} · ${num(c.chuva, 1)} mm · ${c.ur}%`} initial={{ scaleY: 0 }} animate={{ scaleY: 1 }} transition={{ duration: 0.7, ease: E_OUT, delay: 0.6 + i * 0.03 }}
                  className={`flex-1 origin-bottom rounded-t-[4px] ${c.ur >= 88 ? 'bg-[var(--fy-700)]' : 'bg-[var(--fy-400)]'}`} style={{ height: `${Math.max(6, (c.chuva / Math.max(...CLIMA.map(x => x.chuva))) * 100)}%` }} />
              ))}
            </div>
            <p className="mt-3 text-[12.5px] text-muted-foreground"><b className="text-foreground">{diasUmidos} de 14 dias</b> com umidade acima de 88%, favorável à ferrugem-asiática.</p>
          </Card>

          <motion.section variants={cardV} style={{ gridArea: 'tr' }} aria-label="Hoje no campo" className="fy-swirl flex min-h-[200px] flex-col rounded-[20px] p-[18px] shadow-[var(--fy-shadow)] sm:p-5">
            <HojeNoCampo lat={fz?.centro[1] ?? -17.9} lng={fz?.centro[0] ?? -50.87} />
          </motion.section>
        </div>

        <Card area="tm" label="Alertas abertos">
          <div className="flex items-center justify-between gap-3">
            <Titulo>Alertas abertos</Titulo>
            <button type="button" onClick={() => vai('alertas')} className="fy-chip fy-focus inline-flex h-9 items-center gap-1.5 rounded-full px-3.5 text-sm font-medium">Ver todos<ArrowUpRight className="h-[15px] w-[15px]" /></button>
          </div>
          <ul className="mt-4 grid gap-3">
            {listaA.map((a: Alerta, i) => {
              const t: Talhao | undefined = tal(a.t), h = haAlerta(a)
              return (
                <motion.li key={a.id} custom={i + 3} variants={rowV}>
                  <button type="button" onClick={() => vai('alertas/' + a.id)} className="fy-focus flex w-full items-center gap-3.5 rounded-xl text-left">
                    <span aria-hidden="true" className="grid h-[42px] w-[42px] flex-none place-items-center rounded-full text-[13px] font-semibold text-[rgb(19_26_21/0.78)]" style={{ background: ndvi[a.t] != null ? corNdvi(ndvi[a.t]) : 'var(--fy-soft)' }}>
                      {t?.nome.replace('Talhão ', 'T')}
                    </span>
                    <span className="grid min-w-0 flex-1">
                      <span className="text-[15px] font-medium">{a.tipo}</span>
                      <span className="truncate text-[12.5px] text-[var(--fy-faint)]">{t?.nome}{h ? ' · ' + area(h, e.unidade) : ''} · {a.conf}%</span>
                    </span>
                    <span className={`flex-none rounded-md px-2 py-0.5 text-[11px] font-medium shadow-[inset_0_0_0_1px_currentColor] ${pri[a.pri]}`}>{priTxt[a.pri]}</span>
                  </button>
                </motion.li>
              )
            })}
          </ul>
          {!listaA.length && <p className="mt-3 flex items-center gap-2 text-[13.5px] text-[var(--fy-faint)]"><TriangleAlert className="h-4 w-4" />Nenhum alerta aberto{q ? ' com essa busca' : ''}.</p>}
        </Card>

        <Card area="pg" className="flex flex-col" label="Saúde da lavoura">
          <Titulo>Saúde da lavoura</Titulo>
          <Saude partes={partes} />
          <ul className="mt-5 flex flex-wrap justify-center gap-x-4 gap-y-2 text-[13px] text-muted-foreground">
            <li className="inline-flex items-center gap-2"><span aria-hidden="true" className="h-4 w-4 rounded-full bg-[var(--fy-700)]" />Saudável {area(partes.ok, e.unidade)}</li>
            <li className="inline-flex items-center gap-2"><span aria-hidden="true" className="h-4 w-4 rounded-full bg-[var(--fy-400)]" />Atenção {area(partes.aten, e.unidade)}</li>
            <li className="inline-flex items-center gap-2"><span aria-hidden="true" className="fy-sw-hatch h-4 w-4 rounded-full" />Crítica {area(partes.crit, e.unidade)}</li>
          </ul>
        </Card>
      </div>

      <div className="mt-4 grid gap-3 sm:gap-4 md:grid-cols-2 xl:grid-cols-12">
        <Card className="md:col-span-2 xl:col-span-6" label="Fases da safra">
          <div className="flex items-baseline justify-between gap-3"><Titulo>Fases da safra</Titulo><span className="text-[13px] text-muted-foreground">{diasDesde} dias após o plantio</span></div>
          <div className="relative mx-6 mt-16">
            <div className="h-1.5 rounded-full bg-muted" />
            <motion.div className="absolute left-0 top-0 h-1.5 w-full origin-left rounded-full bg-[var(--fy-700)]" initial={{ scaleX: 0 }} animate={{ scaleX: progSafra }} transition={{ duration: 1.2, ease: E_OUT, delay: 0.6 }} />
            <ol>
              {FASE_LISTA.map(([d, n], i) => (
                <li key={d} className={`absolute flex -translate-x-1/2 items-center ${i % 2 ? 'bottom-[-7px] flex-col-reverse' : 'top-[-7px] flex-col'}`} style={{ left: `${posFase(d) * 100}%` }}>
                  <motion.span initial={{ scale: 0 }} animate={{ scale: 1 }} transition={{ delay: 0.7 + i * 0.08, type: 'spring', bounce: 0.3 }}
                    className={`h-5 w-5 rounded-full border-[3px] border-[var(--card)] ${d === HOJE ? 'bg-[var(--fy-950)] ring-4 ring-[var(--fy-soft)]' : d < HOJE ? 'bg-[var(--fy-700)]' : 'bg-[var(--border)]'}`} />
                  <span className={`whitespace-nowrap text-center text-[12px] leading-tight sm:text-[12.5px] ${i % 2 ? 'mb-2' : 'mt-2'} ${d === HOJE ? 'font-semibold' : 'text-muted-foreground'}`}>{n}<small className="block text-[11.5px] font-normal text-[var(--fy-faint)]">{d.slice(6)}/{d.slice(4, 6)}</small></span>
                </li>
              ))}
            </ol>
          </div>
          <p className="mt-16 text-[13.5px] text-muted-foreground">Soja em <b className="text-foreground">pleno vigor</b>. Colheita prevista em <b className="text-foreground">{ddmm(COLHEITA)}</b>, daqui a {diasAte} dias; depois, milho safrinha.</p>
        </Card>

        <Card className="xl:col-span-3" label="Culturas">
          <Titulo>Culturas</Titulo>
          <div className="mt-5 flex h-3 overflow-hidden rounded-full bg-muted">
            {porCult.map((x, i) => <motion.span key={x.c} initial={{ width: 0 }} animate={{ width: `${(x.ha / ha) * 100}%` }} transition={{ duration: 1, ease: E_OUT, delay: 0.6 + i * 0.1 }} className={i ? 'bg-[var(--fy-400)]' : 'bg-[var(--fy-700)]'} />)}
          </div>
          <ul className="mt-4 grid gap-3">
            {porCult.map((x, i) => (
              <li key={x.c} className="flex items-center gap-3">
                <Sprout aria-hidden="true" className={`h-4 w-4 flex-none ${i ? 'text-[var(--fy-400)]' : 'text-[var(--fy-700)]'}`} />
                <span className="flex-1"><b className="block text-[15px] font-medium">{x.c}</b><span className="text-[12.5px] text-muted-foreground">{nTalhoes(x.n)}</span></span>
                <span className="text-right"><b className="block tabular-nums">{area(x.ha, e.unidade)}</b><span className="text-[12.5px] text-muted-foreground">{Math.round((x.ha / ha) * 100)}%</span></span>
              </li>
            ))}
          </ul>
        </Card>

        <Card className="xl:col-span-3" label="IA e satélite">
          <div className="flex items-center justify-between gap-3"><Titulo>IA e satélite</Titulo><Satellite className="h-5 w-5 text-[var(--fy-text)]" /></div>
          <dl className="mt-4 grid gap-2.5 text-[13.5px]">
            <div className="flex justify-between gap-3"><dt className="text-muted-foreground">Última imagem</dt><dd className="font-semibold">{ddmm(DATA_ATUAL)} · {NUVEM[DATA_ATUAL] ?? 0}% nuvem</dd></div>
            <div className="flex justify-between gap-3"><dt className="text-muted-foreground">Próxima passagem</dt><dd className="font-semibold">{PROXIMA}</dd></div>
            <div className="flex justify-between gap-3"><dt className="text-muted-foreground">Alertas da IA</dt><dd className="font-semibold">{al.length} nesta imagem</dd></div>
            <div className="flex justify-between gap-3"><dt className="text-muted-foreground">Acerto no campo</dt><dd className="font-semibold">{rc.precisaoCampo != null ? Math.round(rc.precisaoCampo * 100) + '%' : '-'} ({rc.conf} de {rc.total})</dd></div>
          </dl>
          <div className="mt-4 h-1.5 overflow-hidden rounded-full bg-muted"><motion.div className="h-full origin-left rounded-full bg-[var(--fy-600)]" initial={{ scaleX: 0 }} animate={{ scaleX: insp.length / Math.max(1, al.length) }} transition={{ duration: 1, ease: E_OUT, delay: 0.7 }} /></div>
          <p className="mt-2 text-[12.5px] text-muted-foreground">{insp.length} de {al.length} alertas já conferidos no campo</p>
        </Card>
      </div>
      <div className="mt-4 grid gap-3 sm:gap-4 md:grid-cols-2">
        <CustosSafra />
      </div>
    </>
  )
}

const SEM = ['dom', 'seg', 'ter', 'qua', 'qui', 'sex', 'sáb']
/** Tempo de hoje, janela de pulverização hora a hora (6 h às 19 h) e próxima chuva, pela previsão real. */
function HojeNoCampo({ lat, lng }: { lat: number; lng: number }) {
  const p = usePrevisao(lat, lng)
  if (p === null) return <><h2 className="mb-0 text-inherit text-[18px] font-medium tracking-[-0.02em]">Hoje no campo</h2><div className="mt-4 h-24 animate-pulse rounded-2xl bg-white/10" /></>
  if (p === 'erro') return <><h2 className="mb-0 text-inherit text-[18px] font-medium tracking-[-0.02em]">Hoje no campo</h2><p className="mt-auto text-[13.5px] text-[#b9d4c3]">Previsão indisponível sem internet.</p></>
  const h = p[0], agoraH = new Date().getHours(), atual = h.horas.find(x => +x.h.slice(11, 13) === agoraH) || h.horas[0]
  const chuva = p.find(d => d.chuva >= 2)
  return (
    <>
      <div className="flex items-baseline justify-between gap-2">
        <h2 className="mb-0 text-inherit text-[18px] font-medium tracking-[-0.02em]">Hoje no campo</h2>
        <span className="text-[11.5px] text-[#b9d4c3]">previsão atual</span>
      </div>
      <div className="mt-3 flex items-end gap-4">
        <p className="text-[44px] font-semibold leading-none tracking-[-0.04em] tabular-nums">{Math.round(atual?.t ?? h.tmax)}°</p>
        <div className="pb-1 text-[12.5px] text-[#cfe3d6]">
          <p className="flex items-center gap-1"><Wind className="h-3.5 w-3.5" />{Math.round(atual?.vento ?? 0)} km/h · {atual?.ur}%</p>
          <p>{Math.round(h.tmin)}° a {Math.round(h.tmax)}° · {num(h.chuva, 0)} mm</p>
        </div>
      </div>
      <p className="mt-4 text-[12px] text-[#cfe3d6]">Janela de pulverização · {h.horasBoas ? `${h.horasBoas} horas boas` : 'ruim hoje'}</p>
      <div className="mt-1.5 flex gap-[3px]" role="img" aria-label={`Horas boas para aplicar hoje: ${h.horasBoas}`}>
        {h.horas.map((x, i) => (
          <motion.span key={x.h} title={`${x.h.slice(11, 13)}h: ${x.motivo}`} initial={{ scaleY: 0 }} animate={{ scaleY: 1 }} transition={{ delay: 0.5 + i * 0.03 }}
            className={`h-6 flex-1 origin-bottom rounded-[4px] ${x.boa ? 'bg-[#8fd19e]' : 'bg-white/15'} ${+x.h.slice(11, 13) === agoraH ? 'ring-2 ring-white' : ''}`} />
        ))}
      </div>
      <div className="mt-1 flex justify-between text-[10.5px] text-[#b9d4c3]"><span>6h</span><span>12h</span><span>19h</span></div>
      <p className="mt-auto flex items-center gap-1.5 pt-3 text-[13px]"><CloudRain className="h-4 w-4" />{chuva ? <>Chuva {chuva === h ? 'hoje' : SEM[new Date(chuva.d + 'T12:00').getDay()]} · {num(chuva.chuva, 0)} mm</> : 'Sem chuva forte nos próximos 7 dias'}</p>
    </>
  )
}

/** Custos, receita e margem da safra na fazenda (caderno de campo de exemplo + produtividade estimada) e insumos a repor. */
function CustosSafra() {
  const e = useEstado()
  const fz = fazendaAtual(e)
  const ts = useTalhoes(e, fz?.id)
  const ndvi = useNdviTodos(ts)
  const linhas = ts.map(t => {
    const apl = [...aplicacoesExemplo(t), ...e.aplicacoes.filter(a => a.talhao === t.id)]
    const custo = apl.reduce((s, a) => s + a.custoHa, 0) + OPERACAO_HA, prod = produtividade(t.cult, ndvi[t.id] ?? 0.8)
    return { t, custo: custo * t.ha, receita: prod * PRECO[t.cult] * t.ha }
  })
  const custo = linhas.reduce((s, l) => s + l.custo, 0), receita = linhas.reduce((s, l) => s + l.receita, 0)
  const real = (v: number) => v.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL', maximumFractionDigits: 0 })
  const mi = (v: number) => 'R$ ' + num(v / 1e6, 2) + ' mi'
  const repor = ESTOQUE_EXEMPLO.filter(x => x.saldo <= x.minimo && x.minimo > 0)
  const top = [...linhas].sort((a, b) => (b.receita - b.custo) / b.t.ha - (a.receita - a.custo) / a.t.ha)
  return (
    <>
      <Card label="Custos da safra">
        <div className="flex items-center justify-between gap-3"><Titulo>Custos e margem da safra</Titulo><span className="rounded-md bg-[var(--fy-amber-bg)] px-2 py-0.5 text-[11px] font-semibold text-[var(--fy-amber)]">estimativa</span></div>
        <div className="mt-4 grid grid-cols-3 gap-2 text-[12.5px]">
          <div className="rounded-xl bg-muted px-3 py-2.5"><p className="text-muted-foreground">Custo</p><p className="text-[18px] font-semibold tabular-nums">{mi(custo)}</p></div>
          <div className="rounded-xl bg-muted px-3 py-2.5"><p className="text-muted-foreground">Receita</p><p className="text-[18px] font-semibold tabular-nums">{mi(receita)}</p></div>
          <div className="fy-hero relative rounded-xl px-3 py-2.5"><p className="relative z-[1] text-[#b9e6cb]">Margem</p><p className="relative z-[1] text-[18px] font-semibold tabular-nums">{mi(receita - custo)}</p></div>
        </div>
        <p className="mt-4 text-[12.5px] text-muted-foreground">Margem por hectare</p>
        <ul className="mt-1.5 grid gap-1.5">
          {top.slice(0, 5).map((l, i) => {
            const m = (l.receita - l.custo) / l.t.ha, max = (top[0].receita - top[0].custo) / top[0].t.ha
            return <li key={l.t.id} className="flex items-center gap-2 text-[13px]"><span className="w-20 truncate">{l.t.nome}</span><span className="h-2 flex-1 overflow-hidden rounded-full bg-muted"><motion.span className="block h-full rounded-full bg-[var(--fy-600)]" initial={{ width: 0 }} animate={{ width: `${Math.max(4, (m / max) * 100)}%` }} transition={{ delay: 0.5 + i * 0.06, duration: 0.7, ease: E_OUT }} /></span><span className="w-24 text-right tabular-nums">{real(m)}</span></li>
          })}
        </ul>
      </Card>
      <Card label="Insumos">
        <div className="flex items-center justify-between gap-3"><Titulo>Insumos</Titulo><span className="rounded-md bg-[var(--fy-amber-bg)] px-2 py-0.5 text-[11px] font-semibold text-[var(--fy-amber)]">exemplo</span></div>
        {repor.length > 0 && <p className="mt-3 rounded-xl bg-[var(--fy-rose-bg)] px-3 py-2 text-[13px] text-[var(--fy-rose)]"><b>{repor.length} para repor:</b> {repor.map(r => r.produto).join(', ')}</p>}
        <ul className="mt-3 grid gap-2">
          {ESTOQUE_EXEMPLO.filter(x => x.minimo > 0).map((x, i) => (
            <li key={x.produto} className="text-[13px]">
              <div className="flex justify-between"><span className="truncate">{x.produto}</span><b className="tabular-nums">{num(x.saldo, 0)} {x.unidade}</b></div>
              <div className="mt-1 h-1.5 overflow-hidden rounded-full bg-muted"><motion.div className="h-full origin-left rounded-full" style={{ background: x.saldo <= x.minimo ? 'var(--fy-rose)' : 'var(--fy-600)' }} initial={{ scaleX: 0 }} animate={{ scaleX: Math.min(1, x.saldo / (x.minimo * 3)) }} transition={{ delay: 0.4 + i * 0.05 }} /></div>
            </li>
          ))}
        </ul>
        <a href="#/talhoes" className="mt-3 inline-block text-[13px] font-semibold text-[var(--fy-text)]">Caderno de campo em cada talhão → Operações</a>
      </Card>
    </>
  )
}
