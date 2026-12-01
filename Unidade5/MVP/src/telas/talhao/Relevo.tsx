import { useEffect, useMemo, useState } from 'react'
import { motion } from 'motion/react'
import { Box, Mountain, Waves } from 'lucide-react'
import { Mapa } from '../../comp/Mapa'
import { area, num, type Talhao, type Unidade, DATA_ATUAL } from '../../lib/dados'
import { RAMPA_RELEVO, classeDecliv, rgb, useRelevo } from '../../lib/analise'
import { curvas, demDoTalhao, escoamento, exposicao, perfil, type Dem } from '../../lib/relevo'

const E_OUT = [0.22, 1, 0.36, 1] as const
const DIRS = ['N', 'NE', 'L', 'SE', 'S', 'SO', 'O', 'NO']

export function Relevo({ t, u }: { t: Talhao; u: Unidade }) {
  const rel = useRelevo(t)
  const [dem, setDem] = useState<Dem | null | 'erro'>(null)
  const [vista, setVista] = useState<'alt' | 'agua' | 'sat'>('alt')
  const [mostraCurvas, setMostraCurvas] = useState(true)
  const [tresD, setTresD] = useState(false)
  useEffect(() => { let v = true; setDem(null); demDoTalhao(t.contorno).then(d => { if (v) setDem(d ?? 'erro') }).catch(() => { if (v) setDem('erro') }); return () => { v = false } }, [t])

  const ok = dem && dem !== 'erro' ? dem : null
  const r = rel && rel !== 'erro' ? rel : null
  const intervalo = r && r.max - r.min > 25 ? 5 : 2
  const cv = useMemo(() => ok ? curvas(ok, intervalo) : null, [ok, intervalo])
  const esc = useMemo(() => ok ? escoamento(ok) : null, [ok])
  const exp = useMemo(() => ok ? exposicao(ok) : null, [ok])
  const pf = useMemo(() => ok ? perfil(ok) : [], [ok])
  const cantosEsc = ok ? [ok.ll(0, 0), ok.ll(ok.w, 0), ok.ll(ok.w, ok.h), ok.ll(0, ok.h)] as [never, never, never, never] : undefined
  const overlay = vista === 'alt' && r ? { url: r.url, cantos: r.cantos } : vista === 'agua' && esc && cantosEsc ? { url: esc.url, cantos: cantosEsc } : null
  const erosao = exp ? exp.decl.ondulado + exp.decl.forte : 0
  const W = 560, H = 140, emin = Math.min(...pf.map(p => p.e)), emax = Math.max(...pf.map(p => p.e)), dmax = pf.length ? pf[pf.length - 1].d : 1
  const linha = pf.map((p, i) => `${i ? 'L' : 'M'}${(28 + (p.d / dmax) * (W - 40)).toFixed(1)} ${(10 + (1 - (p.e - emin) / Math.max(1, emax - emin)) * (H - 34)).toFixed(1)}`).join(' ')

  return (
    <div className="grid gap-4">
      <div className="grid gap-4 xl:grid-cols-[minmax(0,1fr)_340px]">
        <div className="relative h-[min(64vh,600px)] overflow-hidden rounded-[20px] shadow-[var(--fy-shadow)]">
          <Mapa data={DATA_ATUAL} camada="rgb" talhoes={[t]} sel={t.id} extra={overlay ? 'solo' : null} soloUrl={overlay?.url} soloCantos={overlay?.cantos} soloOpacidade={vista === 'agua' ? 1 : 0.8}
            linhas={mostraCurvas && cv ? cv : undefined} tresD={tresD} enquadrar={t.contorno} inicio={t.contorno} margem={50} rotulo={'Relevo do ' + t.nome} />
          <div className="absolute left-3 top-3 z-[5] flex flex-wrap gap-2">
            <div className="inline-flex rounded-full bg-[rgb(255_255_255/0.95)] p-1 shadow-[var(--fy-shadow)]">
              {([['alt', 'Altitude'], ['agua', 'Caminhos da água'], ['sat', 'Satélite']] as const).map(([k, n]) => (
                <button key={k} type="button" aria-pressed={vista === k} onClick={() => setVista(k)} className={`relative h-8 rounded-full px-3 text-[13px] font-medium ${vista === k ? 'text-white' : 'text-muted-foreground'}`}>
                  {vista === k && <motion.span layoutId="relevo-v" className="fy-primary absolute inset-0 rounded-full" />}<span className="relative">{n}</span>
                </button>
              ))}
            </div>
            <button type="button" aria-pressed={mostraCurvas} onClick={() => setMostraCurvas(c => !c)} className={`h-10 rounded-full px-3.5 text-[13px] font-medium shadow-[var(--fy-shadow)] ${mostraCurvas ? 'bg-[var(--fy-950)] text-white' : 'bg-[rgb(255_255_255/0.95)]'}`}>Curvas de {intervalo} m</button>
            <button type="button" aria-pressed={tresD} onClick={() => setTresD(d => !d)} className={`inline-flex h-10 items-center gap-1.5 rounded-full px-3.5 text-[13px] font-medium shadow-[var(--fy-shadow)] ${tresD ? 'bg-[var(--fy-950)] text-white' : 'bg-[rgb(255_255_255/0.95)]'}`}><Box className="h-4 w-4" />3D</button>
          </div>
          <div className="absolute bottom-3 left-3 z-[5] rounded-xl bg-[rgb(255_255_255/0.95)] px-3 py-2 text-[12px] shadow-[var(--fy-shadow)]">
            {vista === 'agua' ? <><b className="block">Caminhos da água</b><i className="mt-1 block h-2 w-36 rounded-sm bg-[linear-gradient(90deg,rgb(37,99,235,.4),rgb(17,119,235))]" /><span className="text-muted-foreground">mais escuro = mais enxurrada passa ali</span></>
              : r ? <><b className="block">Altitude</b><i className="mt-1 block h-2 w-36 rounded-sm" style={{ background: `linear-gradient(90deg,${RAMPA_RELEVO.map(([p, c]) => `${rgb(c)} ${p * 100}%`).join(',')})` }} /><span className="flex justify-between text-muted-foreground"><span>{num(r.min, 0)} m</span><span>{num(r.max, 0)} m</span></span></> : <b>Relevo</b>}
            {mostraCurvas && <span className="mt-1 block text-muted-foreground">linhas claras: curvas de nível a cada {intervalo} m</span>}
          </div>
          {tresD && <p className="absolute right-3 top-16 z-[5] rounded-lg bg-[rgb(0_0_0/0.6)] px-2.5 py-1 text-[12px] text-white">Arraste com o botão direito para girar</p>}
        </div>

        <div className="grid content-start gap-4">
          <section className="rounded-[20px] bg-card p-4 shadow-[var(--fy-shadow)]">
            <h2 className="mb-3 flex items-center gap-2 text-[16px] font-semibold text-inherit"><Mountain className="h-[18px] w-[18px]" />Terreno <span className="ml-auto rounded-md bg-muted px-2 py-0.5 text-[11px] font-medium text-muted-foreground">Terrain Tiles</span></h2>
            {r ? <div className="grid grid-cols-2 gap-2 text-[12.5px]">
              {[['Altitude', `${num(r.min, 0)} a ${num(r.max, 0)} m`], ['Desnível', `${num(r.max - r.min, 0)} m`], ['Declividade média', `${num(r.dec, 1)}% · ${classeDecliv(r.dec)}`], ['Declividade máxima', `${num(r.decMax, 1)}%`]].map(([k, v]) => <div key={k} className="rounded-xl bg-muted px-3 py-2"><p className="text-muted-foreground">{k}</p><p className="text-[15px] font-semibold">{v}</p></div>)}
            </div> : rel === 'erro' ? <p className="text-[13px] text-muted-foreground">Sem internet para ler o relevo.</p> : <div className="esqueleto h-[120px]" />}
          </section>
          {exp && <section className="rounded-[20px] bg-card p-4 shadow-[var(--fy-shadow)]">
            <h2 className="mb-2 text-[16px] font-semibold text-inherit">Declividade e risco de erosão</h2>
            {([['plano', 'Plano (< 3%)', '#1a9850'], ['suave', 'Suave ondulado (3 a 8%)', '#a6d96a'], ['ondulado', 'Ondulado (8 a 20%)', '#fdae61'], ['forte', 'Forte ondulado (> 20%)', '#d73027']] as const).map(([k, n, c], i) => (
              <div key={k} className="mb-1.5 text-[12.5px]">
                <div className="flex justify-between"><span>{n}</span><span className="tabular-nums">{area(exp.decl[k] * t.ha, u)}</span></div>
                <div className="mt-0.5 h-2 overflow-hidden rounded-full bg-muted"><motion.div className="h-full origin-left rounded-full" style={{ background: c }} initial={{ scaleX: 0 }} animate={{ scaleX: exp.decl[k] }} transition={{ duration: 0.8, ease: E_OUT, delay: i * 0.08 }} /></div>
              </div>
            ))}
            <p className={`mt-2 rounded-xl px-3 py-2 text-[12.5px] ${erosao > 0.15 ? 'bg-[var(--fy-rose-bg)] text-[var(--fy-rose)]' : erosao > 0.03 ? 'bg-[var(--fy-amber-bg)] text-[var(--fy-amber)]' : 'bg-[var(--fy-soft)] text-[var(--fy-text)]'}`}>
              Risco de erosão <b>{erosao > 0.15 ? 'alto' : erosao > 0.03 ? 'moderado' : 'baixo'}</b>: {erosao > 0.03 ? 'manter palhada e plantar em nível nas partes onduladas.' : 'terreno plano; o cuidado é com água parada nas partes baixas.'}
            </p>
          </section>}
        </div>
      </div>

      <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
        <section className="rounded-[20px] bg-card p-4 shadow-[var(--fy-shadow)] xl:col-span-2">
          <h2 className="mb-2 text-[16px] font-semibold text-inherit">Perfil de elevação (oeste → leste, pelo meio do talhão)</h2>
          {pf.length > 1 ? <svg viewBox={`0 0 ${W} ${H}`} className="h-auto w-full" role="img" aria-label="Perfil de elevação">
            <motion.path d={`${linha} L${W - 12} ${H - 24} L28 ${H - 24} Z`} fill="rgb(216 179 101 / .25)" initial={{ opacity: 0 }} animate={{ opacity: 1 }} />
            <motion.path d={linha} fill="none" stroke="#8c510a" strokeWidth={2.2} initial={{ pathLength: 0 }} animate={{ pathLength: 1 }} transition={{ duration: 1.1, ease: E_OUT }} />
            <text x={4} y={14} fontSize="11" fill="var(--fy-faint)">{num(emax, 0)} m</text><text x={4} y={H - 26} fontSize="11" fill="var(--fy-faint)">{num(emin, 0)} m</text>
            <text x={28} y={H - 6} fontSize="11" fill="var(--fy-faint)">0</text><text x={W - 12} y={H - 6} fontSize="11" textAnchor="end" fill="var(--fy-faint)">{num(dmax / 1000, 1)} km</text>
          </svg> : <div className="esqueleto h-[140px]" />}
        </section>

        <section className="rounded-[20px] bg-card p-4 shadow-[var(--fy-shadow)]">
          <h2 className="mb-2 text-[16px] font-semibold text-inherit">Exposição do terreno</h2>
          {exp ? <div className="flex items-center gap-4">
            <svg viewBox="-60 -60 120 120" className="h-36 w-36 flex-none" role="img" aria-label="Para onde o terreno está virado">
              <circle r={50} fill="var(--muted)" />
              {exp.dirs.map((v, i) => { const a = (i * 45 - 90) * Math.PI / 180, rr = 8 + (v / Math.max(...exp.dirs)) * 40, a1 = a - 0.33, a2 = a + 0.33
                return <motion.path key={i} d={`M0 0 L${Math.cos(a1) * rr} ${Math.sin(a1) * rr} A${rr} ${rr} 0 0 1 ${Math.cos(a2) * rr} ${Math.sin(a2) * rr} Z`} fill="#d8b365" stroke="var(--card)" initial={{ scale: 0 }} animate={{ scale: 1 }} transition={{ delay: 0.2 + i * 0.05 }} /> })}
              {DIRS.map((d, i) => { const a = (i * 45 - 90) * Math.PI / 180; return <text key={d} x={Math.cos(a) * 56} y={Math.sin(a) * 56 + 3.5} fontSize="9" textAnchor="middle" fill="var(--fy-faint)">{d}</text> })}
            </svg>
            <p className="text-[12.5px] text-muted-foreground">A maior parte do talhão desce para <b className="text-foreground">{DIRS[exp.dirs.indexOf(Math.max(...exp.dirs))]}</b>. Faces norte recebem mais sol no inverno; faces sul secam mais devagar.</p>
          </div> : <div className="esqueleto h-[140px]" />}
        </section>

        <section className="rounded-[20px] bg-card p-4 shadow-[var(--fy-shadow)] md:col-span-2 xl:col-span-3">
          <h2 className="mb-1 flex items-center gap-2 text-[16px] font-semibold text-inherit"><Waves className="h-[18px] w-[18px] text-[#2563eb]" />Água no terreno</h2>
          {esc ? <p className="text-[13px] text-muted-foreground">{Math.round(esc.fracCaminho * 100)}% do talhão é caminho de enxurrada concentrada e há {esc.poços} pontos baixos sem saída, onde a água tende a parar. Veja "Caminhos da água" no mapa: é onde vale terraço, curva de nível ou bacia de contenção.</p> : <div className="esqueleto h-[40px]" />}
        </section>
      </div>
    </div>
  )
}
