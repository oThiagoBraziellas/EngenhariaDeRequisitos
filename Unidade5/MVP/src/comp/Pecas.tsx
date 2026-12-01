import { Leaf } from 'lucide-react'
import { useEffect, useRef, useState, type CSSProperties } from 'react'
import { motion } from 'motion/react'
import { DATAS, FASES, NUVEM, corNdvi, dataCurta, haAlerta, num, area, type Alerta, type Prioridade, type Talhao, type Unidade } from '../lib/dados'
import { Icone } from './Icone'

export const EASE = [0.16, 1, 0.3, 1] as const

export function Pri({ p }: { p: Prioridade }) { return <span className={'pri ' + p}>{p === 'média' ? 'Média' : p === 'alta' ? 'Alta' : 'Baixa'}</span> }

export function NdviChip({ v }: { v: number | null | undefined }) {
  return <span className="ndvi-chip">{v == null ? <i className="carrega" /> : <><Leaf aria-hidden="true" className="h-3.5 w-3.5" style={{ color: corNdvi(v) }} />{num(v)}</>}</span>
}

/** Desenho do contorno do talhão, na proporção real. */
export function Miniatura({ t, cor }: { t: Talhao; cor?: string }) {
  const lat0 = Math.cos((t.centro[1] * Math.PI) / 180)
  const xy = t.contorno.map(([x, y]) => [x * lat0, -y])
  const xs = xy.map(p => p[0]), ys = xy.map(p => p[1])
  const x0 = Math.min(...xs), y0 = Math.min(...ys), k = 40 / Math.max(Math.max(...xs) - x0, Math.max(...ys) - y0)
  const ox = (48 - (Math.max(...xs) - x0) * k) / 2, oy = (48 - (Math.max(...ys) - y0) * k) / 2
  const d = xy.map((p, i) => (i ? 'L' : 'M') + (ox + (p[0] - x0) * k).toFixed(1) + ' ' + (oy + (p[1] - y0) * k).toFixed(1)).join(' ') + 'Z'
  return <svg className="mini-tal" viewBox="0 0 48 48" aria-hidden="true"><path d={d} style={{ fill: cor || 'var(--verde-claro)' }} /></svg>
}

/** Barra deslizante das datas das cenas. */
export function Datas({ data, onData }: { data: string; onData: (d: string) => void }) {
  const i = DATAS.indexOf(data)
  return (
    <div className="datas">
      <div className="datas-cab"><b>{FASES[data]}</b><span>{dataCurta(data)}/{data.slice(2, 4)}{NUVEM[data] > 10 ? ` · ${NUVEM[data]}% nuvem` : ''}</span></div>
      <input type="range" min={0} max={DATAS.length - 1} step={1} value={i} onChange={ev => onData(DATAS[+ev.target.value])}
        aria-label="Data da imagem" aria-valuetext={`${FASES[data]}, ${dataCurta(data)}`} style={{ '--p': `${(i / (DATAS.length - 1)) * 100}%` } as CSSProperties} />
      <div className="datas-marcas" aria-hidden="true">{DATAS.map(d => <span key={d} className={d === data ? 'sel' : ''}>{dataCurta(d)}</span>)}</div>
    </div>
  )
}

/** Abas com sublinhado que desliza. */
export function Abas<T extends string>({ abas, sel, onSel, id }: { abas: [T, string][]; sel: T; onSel: (a: T) => void; id: string }) {
  return (
    <div className="abas" role="tablist">
      {abas.map(([k, nome]) => (
        <button key={k} role="tab" aria-selected={sel === k} onClick={() => onSel(k)}>
          {nome}{sel === k && <motion.i layoutId={'aba-' + id} transition={{ type: 'spring', stiffness: 500, damping: 40 }} />}
        </button>
      ))}
    </div>
  )
}

export function AlertaItem({ a, t, u, onVer, onInspecionar, ativo, feito }: {
  a: Alerta; t?: Talhao; u: Unidade; onVer?: () => void; onInspecionar?: () => void; ativo?: boolean; feito?: string
}) {
  const ha = haAlerta(a)
  return (
    <motion.li layout className={'alerta ' + a.pri + (ativo ? ' ativo' : '')} initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.3, ease: EASE }}>
      <button className="alerta-corpo" onClick={onVer}>
        <span className="alerta-topo"><b>{a.tipo}</b><Pri p={a.pri} /></span>
        <span className="alerta-meta">{t ? t.nome + ' · ' : ''}{a.conf}% de confiança{ha != null ? ' · ' + area(ha, u) : ''}</span>
        <span className="alerta-acao">{a.acao}</span>
      </button>
      {feito ? <span className="feito"><Icone n="check" c="p" />{feito}</span>
        : onInspecionar && <button className="bt bt-s" onClick={onInspecionar}>Inspecionar</button>}
    </motion.li>
  )
}

/* Curva de NDVI: até 3 séries; a linha se desenha. */
export function Curva({ series, sel, onSel }: {
  series: { nome: string; pts: { d: string; v: number }[] }[]; sel?: number; onSel?: (i: number) => void
}) {
  const ref = useRef<HTMLElement>(null)
  const [W, setW] = useState(640)
  useEffect(() => {
    const el = ref.current; if (!el) return
    const ro = new ResizeObserver(() => setW(Math.max(280, Math.round(el.clientWidth))))
    ro.observe(el); return () => ro.disconnect()
  }, [])
  const H = W < 460 ? 190 : 220, x0 = +new Date('2025-10-01'), x1 = +new Date('2026-05-10')
  const X = (d: string) => 34 + ((+new Date(d) - x0) / (x1 - x0)) * (W - 48)
  const Y = (v: number) => 12 + (1 - v) * (H - 40)
  const linha = (s: { d: string; v: number }[]) => s.map((p, i) => (i ? 'L' : 'M') + X(p.d).toFixed(1) + ' ' + Y(p.v).toFixed(1)).join(' ')
  const meses: [string, string][] = [['2025-10-01', 'out'], ['2025-11-01', 'nov'], ['2025-12-01', 'dez'], ['2026-01-01', 'jan'], ['2026-02-01', 'fev'], ['2026-03-01', 'mar'], ['2026-04-01', 'abr'], ['2026-05-01', 'mai']]
  const p0 = series[0]?.pts[sel ?? -1]
  return (
    <figure className="curva" ref={ref}>
      <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label={'Curva de NDVI: ' + series.map(s => s.nome).join(', ')}>
        <rect x={34} y={Y(0.6)} width={W - 48} height={Y(0) - Y(0.6)} className="faixa-baixa" />
        {[0.25, 0.5, 0.75].map(v => <g key={v}><line x1={34} x2={W - 14} y1={Y(v)} y2={Y(v)} className="gl" /><text x={28} y={Y(v) + 4} textAnchor="end" className="gt">{num(v)}</text></g>)}
        {meses.map(([d, m]) => <text key={d} x={X(d)} y={H - 8} className="gt">{m}</text>)}
        {series.map((s, k) => (
          <motion.path key={s.nome + k} d={linha(s.pts)} className={'lp s' + k} initial={{ pathLength: 0 }} animate={{ pathLength: 1 }} transition={{ duration: 1.2, ease: EASE, delay: k * 0.15 }} />
        ))}
        {onSel && series[0]?.pts.map((q, i) => (
          <circle key={i} cx={X(q.d)} cy={Y(q.v)} r={i === sel ? 6 : 3.5} className={'gp' + (i === sel ? ' sel' : '')}
            tabIndex={0} role="button" aria-label={`${q.d}: NDVI ${num(q.v)}`} onClick={() => onSel(i)} onKeyDown={e => e.key === 'Enter' && onSel(i)} />
        ))}
      </svg>
      <figcaption>
        {series.map((s, k) => <span key={k} className="lg"><i className={'s' + k} />{s.nome}</span>)}
        {p0 && <strong className="valor">{p0.d.split('-').reverse().slice(0, 2).join('/')} · {num(p0.v)}</strong>}
      </figcaption>
    </figure>
  )
}

export function Toast({ msg }: { msg: string | null }) {
  if (!msg) return null
  return <motion.div className="toast" role="status" initial={{ opacity: 0, y: 16, x: '-50%' }} animate={{ opacity: 1, y: 0, x: '-50%' }} transition={{ duration: 0.3, ease: EASE }}>{msg}</motion.div>
}

let avisar: (m: string) => void = () => {}
export const aviso = (m: string) => avisar(m)
export function useToast() {
  const [msg, setMsg] = useState<string | null>(null)
  useEffect(() => {
    let t = 0
    avisar = m => { setMsg(m); clearTimeout(t); t = window.setTimeout(() => setMsg(null), 2600) }
    return () => clearTimeout(t)
  }, [])
  return msg
}


/** Seletor em lista (troca de talhão no topo). */
export function Seletor({ valor, opcoes, onTroca, rotulo }: { valor: string; opcoes: { id: string; nome: string; sub?: string }[]; onTroca: (id: string) => void; rotulo: string }) {
  const [aberto, setAberto] = useState(false)
  const ref = useRef<HTMLDivElement>(null)
  useEffect(() => {
    if (!aberto) return
    const fora = (ev: PointerEvent) => { if (!ref.current?.contains(ev.target as Node)) setAberto(false) }
    const esc = (ev: KeyboardEvent) => { if (ev.key === 'Escape') setAberto(false) }
    addEventListener('pointerdown', fora); addEventListener('keydown', esc)
    return () => { removeEventListener('pointerdown', fora); removeEventListener('keydown', esc) }
  }, [aberto])
  const atual = opcoes.find(o => o.id === valor)
  return (
    <div className="seletor" ref={ref}>
      <button className="seletor-bt" aria-haspopup="listbox" aria-expanded={aberto} aria-label={rotulo + ': ' + atual?.nome} onClick={() => setAberto(!aberto)}>
        {atual?.nome}<motion.span animate={{ rotate: aberto ? 180 : 0 }} transition={{ duration: 0.2 }}><Icone n="seta" c="p" /></motion.span>
      </button>
      {aberto && (
        <motion.ul className="seletor-lista" role="listbox" aria-label={rotulo} initial={{ opacity: 0, y: -6 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.18, ease: EASE }}>
          {opcoes.map(o => (
            <li key={o.id} role="option" aria-selected={o.id === valor}>
              <button onClick={() => { setAberto(false); if (o.id !== valor) onTroca(o.id) }}><b>{o.nome}</b>{o.sub && <span>{o.sub}</span>}</button>
            </li>
          ))}
        </motion.ul>
      )}
    </div>
  )
}
