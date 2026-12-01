import { useEffect, useState } from 'react'
import { motion } from 'motion/react'
import { CloudRain, Droplets, Wind } from 'lucide-react'
import { Mapa } from '../../comp/Mapa'
import { CLIMA, num, type Talhao, type Unidade, DATA_ATUAL, ddmm } from '../../lib/dados'
import { balancoHidrico, corEstresse, kcDaFase } from '../../lib/analise'
import { mediaIndice, pintaIndice, usePassagens } from '../../lib/indices'
import { usePrevisao } from '../../lib/previsao'
import { area } from '../../lib/dados'

const E_OUT = [0.22, 1, 0.36, 1] as const
const SEM = ['dom', 'seg', 'ter', 'qua', 'qui', 'sex', 'sáb']

export function Agua({ t, u }: { t: Talhao; u: Unidade }) {
  const ps = usePassagens().filter(p => p.safra === '2526')
  const [serie, setSerie] = useState<{ d: string; v: number }[]>([])
  const [mapa, setMapa] = useState<{ url: string; frac: number[] } | null>(null)
  const prev = usePrevisao(t.centro[1], t.centro[0])
  const bal = balancoHidrico(CLIMA, t.centro[1], kcDaFase(t.cult, 'Pleno vigor'))
  const [dia, setDia] = useState(0)

  useEffect(() => {
    if (!ps.length) return
    let v = true
    Promise.all(ps.map(p => mediaIndice(t.pct, p.d, 'ndwi').then(x => ({ d: p.d, v: x })))).then(r => { if (v) setSerie(r.filter(x => !Number.isNaN(x.v))) })
    const alvo = ps.reduce((a, b) => Math.abs(+b.d - +DATA_ATUAL) < Math.abs(+a.d - +DATA_ATUAL) ? b : a).d
    pintaIndice(t.pct, alvo, 'ndwi').then(c => { if (v) setMapa({ url: c.url, frac: c.hist }) })
    return () => { v = false }
  }, [t, ps.length]) // eslint-disable-line react-hooks/exhaustive-deps

  const maxB = Math.max(...bal.dias.map(d => Math.max(d.chuva, d.etc)), 1)
  const W = 640, H = 170, x0 = serie.length ? +serie[0].d : 0, x1 = serie.length ? +serie[serie.length - 1].d : 1
  const X = (d: string) => 30 + ((dias(d) - dias(String(x0))) / Math.max(1, dias(String(x1)) - dias(String(x0)))) * (W - 44)
  const Y = (v: number) => 10 + (1 - (v + 0.3) / 0.8) * (H - 34)
  const linha = serie.map((p, i) => `${i ? 'L' : 'M'}${X(p.d).toFixed(1)} ${Y(p.v).toFixed(1)}`).join(' ')
  const pd = prev && prev !== 'erro' ? prev[dia] : null
  const secaArea = mapa ? mapa.frac[0] + mapa.frac[1] : 0

  return (
    <div className="grid gap-4">
      <div className="grid gap-4 xl:grid-cols-[minmax(0,1fr)_380px]">
        <section className="rounded-[20px] bg-card p-4 shadow-[var(--fy-shadow)]">
          <div className="flex items-baseline justify-between gap-3"><h2 className="mb-0 flex items-center gap-2 text-[16px] font-semibold text-inherit"><Droplets className="h-[18px] w-[18px] text-[#2563eb]" />Água na planta (NDWI) na safra</h2><span className="text-[12px] text-muted-foreground">{serie.length} imagens reais · Sentinel-2 B8A × B11</span></div>
          <svg viewBox={`0 0 ${W} ${H}`} className="mt-3 h-auto w-full" role="img" aria-label="Curva de NDWI do talhão na safra">
            <rect x={30} y={Y(0)} width={W - 44} height={Y(-0.3) - Y(0)} fill="rgb(194 59 59 / .08)" />
            {[-0.2, 0, 0.2, 0.4].map(v => <g key={v}><line x1={30} x2={W - 14} y1={Y(v)} y2={Y(v)} stroke="var(--border)" strokeDasharray="2 3" /><text x={24} y={Y(v) + 4} fontSize="10.5" textAnchor="end" fill="var(--fy-faint)">{num(v, 1)}</text></g>)}
            <motion.path d={linha} fill="none" stroke="#2563eb" strokeWidth={2.5} strokeLinejoin="round" initial={{ pathLength: 0 }} animate={{ pathLength: 1 }} transition={{ duration: 1.2, ease: E_OUT }} />
            {serie.map(p => <circle key={p.d} cx={X(p.d)} cy={Y(p.v)} r={3.2} fill="var(--card)" stroke="#2563eb" strokeWidth={2}><title>{p.d.slice(6)}/{p.d.slice(4, 6)}: {num(p.v)}</title></circle>)}
            {serie.length > 0 && ['20251101', '20251201', '20260101', '20260201', '20260301', '20260401', '20260501'].filter(d => +d >= x0 && +d <= x1).map(d => <text key={d} x={X(d)} y={H - 6} fontSize="10.5" fill="var(--fy-faint)">{['', 'jan', 'fev', 'mar', 'abr', 'mai', '', '', '', '', 'nov', 'dez'][+d.slice(4, 6) - 1]}</text>)}
          </svg>
          <p className="mt-1 text-[12px] text-muted-foreground">Abaixo de 0 (faixa avermelhada) a folhagem tem pouca água ou o solo está exposto. Na soja em vigor o normal é acima de 0,2.</p>
        </section>

        <section className="rounded-[20px] bg-card p-4 shadow-[var(--fy-shadow)]">
          <h2 className="mb-3 text-[16px] font-semibold text-inherit">Balanço dos últimos 14 dias <span className="ml-1 rounded-md bg-muted px-2 py-0.5 text-[11px] font-medium text-muted-foreground">estimado</span></h2>
          <div className="flex items-center gap-4">
            <div className="grid h-20 w-20 flex-none place-items-center rounded-full" style={{ background: `conic-gradient(${corEstresse(bal.indice)} ${bal.indice * 360}deg, var(--muted) 0)` }}><span className="grid h-14 w-14 place-items-center rounded-full bg-card text-[17px] font-semibold">{Math.round(bal.indice * 100)}</span></div>
            <div className="text-[13px]"><p className="text-[16px] font-semibold" style={{ color: corEstresse(bal.indice) }}>{bal.status}</p><p className="text-muted-foreground">Chuva {num(bal.chuva, 0)} mm · consumo {num(bal.etc, 0)} mm</p><p>Saldo <b className={bal.saldo < 0 ? 'text-[var(--fy-rose)]' : 'text-[var(--fy-text)]'}>{bal.saldo > 0 ? '+' : ''}{num(bal.saldo, 0)} mm</b></p></div>
          </div>
          <div className="mt-4 flex h-[64px] items-end gap-[3px]">
            {bal.dias.map((d, i) => (
              <div key={d.d} className="relative flex h-full flex-1 items-end" title={`${d.d.slice(8)}/${d.d.slice(5, 7)}: chuva ${num(d.chuva, 1)} mm, consumo ${num(d.etc, 1)} mm`}>
                <motion.span initial={{ scaleY: 0 }} animate={{ scaleY: 1 }} transition={{ delay: 0.2 + i * 0.03 }} className="w-full origin-bottom rounded-t-[3px] bg-[#4575b4]" style={{ height: `${(d.chuva / maxB) * 100}%` }} />
                <span className="absolute inset-x-0 h-[2px] bg-[#d73027]" style={{ bottom: `${(d.etc / maxB) * 100}%` }} />
              </div>
            ))}
          </div>
          <p className="mt-2 text-[12px] text-muted-foreground">Barras: chuva. Linha vermelha: água que a {t.cult.toLowerCase()} consome por dia (Hargreaves × Kc).</p>
        </section>
      </div>

      <div className="grid gap-4 xl:grid-cols-[380px_minmax(0,1fr)]">
        <section className="relative h-[360px] overflow-hidden rounded-[20px] shadow-[var(--fy-shadow)]">
          <Mapa data={DATA_ATUAL} camada="rgb" talhoes={[t]} sel={t.id} extra={mapa ? 'solo' : null} soloUrl={mapa?.url} soloOpacidade={0.85} enquadrar={t.contorno} inicio={t.contorno} margem={30} interativo={false} rotulo={'NDWI do ' + t.nome} />
          <div className="absolute bottom-3 left-3 z-[5] rounded-xl bg-[rgb(255_255_255/0.95)] px-3 py-2 text-[12px] shadow-[var(--fy-shadow)]">
            <b className="block">NDWI em {ddmm(DATA_ATUAL)}</b>
            <i className="mt-1 block h-2 w-36 rounded-sm bg-[linear-gradient(90deg,rgb(140,81,10),rgb(216,179,101),rgb(246,232,195),rgb(128,205,193),rgb(1,102,94))]" />
            <span className="flex justify-between text-muted-foreground"><span>seco</span><span>úmido</span></span>
            {mapa && <span className="mt-1 block">{area(secaArea * t.ha, u)} com pouca água ({Math.round(secaArea * 100)}%)</span>}
          </div>
        </section>

        <section className="rounded-[20px] bg-card p-4 shadow-[var(--fy-shadow)]">
          <div className="flex flex-wrap items-baseline justify-between gap-2"><h2 className="mb-0 flex items-center gap-2 text-[16px] font-semibold text-inherit"><CloudRain className="h-[18px] w-[18px]" />Previsão e janela de pulverização</h2><span className="rounded-md bg-[var(--fy-soft)] px-2 py-0.5 text-[11.5px] font-semibold text-[var(--fy-text)]">previsão atual · Open-Meteo</span></div>
          {prev === null ? <div className="esqueleto mt-3 h-[200px]" /> : prev === 'erro' ? <p className="mt-3 text-[13.5px] text-muted-foreground">Previsão indisponível (sem internet).</p> : <>
            <div className="mt-3 grid grid-cols-7 gap-1.5">
              {prev.map((p, i) => (
                <button key={p.d} type="button" aria-pressed={dia === i} onClick={() => setDia(i)}
                  className={`rounded-xl px-1 py-2 text-center text-[12px] transition-colors ${dia === i ? 'bg-[var(--fy-950)] text-white' : 'bg-muted hover:bg-[var(--fy-soft)]'}`}>
                  <b className="block">{i === 0 ? 'hoje' : SEM[new Date(p.d + 'T12:00').getDay()]}</b>
                  <span className="block tabular-nums">{Math.round(p.tmax)}° {Math.round(p.tmin)}°</span>
                  <span className={`block tabular-nums ${dia === i ? 'text-[#9fd0ff]' : 'text-[#2563eb]'}`}>{num(p.chuva, 0)} mm</span>
                  <span className={`mx-auto mt-1 block h-1.5 w-8 rounded-full ${p.horasBoas >= 4 ? 'bg-[#1a9850]' : p.horasBoas >= 1 ? 'bg-[#fdae61]' : 'bg-[#d73027]'}`} title={`${p.horasBoas} horas boas para aplicar`} />
                </button>
              ))}
            </div>
            {pd && <>
              <p className="mt-3 text-[13.5px]">{pd.horasBoas ? <><b>{pd.horasBoas} horas boas</b> para aplicar, a partir das {pd.melhor}.</> : <b className="text-[var(--fy-rose)]">Dia ruim para aplicar.</b>}</p>
              <div className="fy-scroll mt-2 flex gap-1 overflow-x-auto pb-1">
                {pd.horas.map(h => (
                  <div key={h.h} title={`${h.h.slice(11, 16)}: ${h.motivo}`} className={`flex w-[52px] flex-none flex-col items-center rounded-lg px-1 py-1.5 text-[11px] ${h.boa ? 'bg-[rgb(26_152_80/0.12)] text-[#146c3a]' : 'bg-muted text-muted-foreground'}`}>
                    <b>{h.h.slice(11, 13)}h</b>
                    <span className="flex items-center gap-0.5"><Wind className="h-3 w-3" />{Math.round(h.vento)}</span>
                    <span>{h.ur}%</span>
                    <span>ΔT {num(h.dt, 1)}</span>
                  </div>
                ))}
              </div>
              <p className="mt-1 text-[11.5px] text-muted-foreground">Boa: vento 3 a 10 km/h, sem chuva, umidade ≥ 50%, abaixo de 30 °C e Delta T entre 2 e 8.</p>
            </>}
          </>}
        </section>
      </div>
    </div>
  )
}
const dias = (d: string) => +new Date(`${d.slice(0, 4)}-${d.slice(4, 6)}-${d.slice(6)}T12:00:00`) / 864e5
