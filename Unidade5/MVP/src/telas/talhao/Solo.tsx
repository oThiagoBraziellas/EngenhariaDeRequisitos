import { useEffect, useMemo, useState } from 'react'
import { motion } from 'motion/react'
import { FlaskConical, RotateCcw } from 'lucide-react'
import { Mapa } from '../../comp/Mapa'
import { DATA_ATUAL, area, num, type Talhao, type Unidade } from '../../lib/dados'
import { muda, useEstado } from '../../lib/estado'
import { ATRIBUTOS, RAMPA_SOLO, calagem, classe, gradeAmostragem, laudosExemplo, mapaSolo, type Atributo, type Laudo } from '../../lib/solo'

const rgb = (c: number[]) => `rgb(${c.join(',')})`
const CORES_FAIXA = ['rgb(215,48,39)', 'rgb(252,141,89)', 'rgb(145,207,96)', 'rgb(26,152,80)']

export function Solo({ t, u }: { t: Talhao; u: Unidade }) {
  const e = useEstado()
  const pontos = useMemo(() => gradeAmostragem(t, 4), [t])
  const [exemplo, setExemplo] = useState<Laudo[]>([])
  const laudos = e.laudos[t.id] || exemplo
  const [attr, setAttr] = useState<Atributo>('v')
  const [mapa, setMapa] = useState<{ url: string; frac: number[] } | null>(null)
  const [v2, setV2] = useState(60)
  const [prnt, setPrnt] = useState(85)
  useEffect(() => { let v = true; laudosExemplo(t, pontos, DATA_ATUAL).then(l => { if (v) setExemplo(l) }); return () => { v = false } }, [t, pontos])
  useEffect(() => { let v = true; if (laudos.length) mapaSolo(t, laudos, attr, DATA_ATUAL).then(m => { if (v) setMapa(m) }); return () => { v = false } }, [t, laudos, attr])

  const cfg = ATRIBUTOS[attr]
  const media = (a: Atributo) => laudos.length ? laudos.reduce((s, l) => s + l[a], 0) / laudos.length : 0
  const ncs = laudos.map(l => calagem(l, v2, prnt))
  const ncMed = ncs.length ? ncs.reduce((s, x) => s + x, 0) / ncs.length : 0
  const edita = (i: number, k: keyof Laudo, v: number) => muda(x => ({ laudos: { ...x.laudos, [t.id]: laudos.map((l, j) => j === i ? { ...l, [k]: v, exemplo: false } : l) } }))

  return (
    <div className="grid gap-4">
      <div className="flex flex-wrap gap-2">
        {(Object.keys(ATRIBUTOS) as Atributo[]).map(a => {
          const m = media(a), c = classe(a, m), k = ATRIBUTOS[a].faixas.findIndex(f => f[1] === c)
          return (
            <button key={a} type="button" aria-pressed={attr === a} onClick={() => setAttr(a)}
              className={`rounded-2xl px-4 py-2.5 text-left shadow-[var(--fy-shadow)] transition-colors ${attr === a ? 'bg-[var(--fy-950)] text-white' : 'bg-card'}`}>
              <span className="block text-[12px] opacity-75">{ATRIBUTOS[a].nome}</span>
              <span className="flex items-center gap-1.5 text-[17px] font-semibold tabular-nums"><FlaskConical aria-hidden="true" className="h-3.5 w-3.5 flex-none" style={{ color: CORES_FAIXA[Math.max(0, k)] }} />{num(m, ATRIBUTOS[a].casas)}{ATRIBUTOS[a].unidade && <small className="text-[12px] font-normal opacity-75">{ATRIBUTOS[a].unidade}</small>}</span>
            </button>
          )
        })}
      </div>

      <div className="grid gap-4 xl:grid-cols-[minmax(0,1fr)_360px]">
        <div className="relative h-[min(60vh,560px)] overflow-hidden rounded-[20px] shadow-[var(--fy-shadow)]">
          <Mapa data={DATA_ATUAL} camada="rgb" talhoes={[t]} sel={t.id} extra={mapa ? 'solo' : null} soloUrl={mapa?.url} soloOpacidade={0.85}
            pontos={laudos.map(l => ({ pos: l.ponto, ok: true }))} enquadrar={t.contorno} inicio={t.contorno} margem={50} rotulo={'Mapa de ' + cfg.nome} />
          {mapa && (
            <div className="absolute bottom-3 left-3 z-[5] min-w-[220px] rounded-2xl bg-[rgb(255_255_255/0.96)] p-3 text-[12.5px] shadow-[var(--fy-shadow)]">
              <b className="mb-1 block text-[13px]">{cfg.nome}</b>
              <i className="mb-1.5 block h-2 w-full rounded-sm" style={{ background: `linear-gradient(90deg,${RAMPA_SOLO.map(([p, c]) => `${rgb(c)} ${p * 100}%`).join(',')})` }} />
              {cfg.faixas.map(([lim, n], i) => (
                <div key={n} className="flex items-center gap-2 py-0.5">
                  <i className="h-3 w-3 rounded-sm" style={{ background: CORES_FAIXA[i] }} />
                  <span className="flex-1">{n} <span className="text-muted-foreground">{i === 0 ? `< ${num(lim, cfg.casas)}` : i === cfg.faixas.length - 1 ? `≥ ${num(cfg.faixas[i - 1][0], cfg.casas)}` : `${num(cfg.faixas[i - 1][0], cfg.casas)} a ${num(lim, cfg.casas)}`}</span></span>
                  <span className="tabular-nums">{area(mapa.frac[i] * t.ha, u)}</span>
                </div>
              ))}
              <span className="mt-1 block text-muted-foreground">{laudos.length} pontos · 1 a cada ~4 ha{laudos.some(l => l.exemplo) ? ' · laudo de exemplo' : ''}</span>
            </div>
          )}
        </div>

        <section className="rounded-[20px] bg-card p-4 shadow-[var(--fy-shadow)]">
          <h2 className="mb-1 flex items-center gap-2 text-[16px] font-semibold text-inherit"><FlaskConical className="h-[18px] w-[18px]" />Calagem</h2>
          <p className="mb-3 text-[12.5px] text-muted-foreground">Saturação por bases: NC = (V2 − V1) × CTC ÷ PRNT</p>
          <div className="grid grid-cols-2 gap-2 text-[12.5px]">
            <label className="grid gap-1 rounded-xl bg-muted p-2.5">V% desejada<input type="number" min={30} max={80} value={v2} onChange={ev => setV2(Math.max(30, Math.min(80, +ev.target.value || 60)))} className="h-9 rounded-lg bg-card px-2 text-center tabular-nums" /></label>
            <label className="grid gap-1 rounded-xl bg-muted p-2.5">PRNT do calcário (%)<input type="number" min={50} max={120} value={prnt} onChange={ev => setPrnt(Math.max(50, Math.min(120, +ev.target.value || 85)))} className="h-9 rounded-lg bg-card px-2 text-center tabular-nums" /></label>
          </div>
          <p className="mt-4 text-[34px] font-semibold leading-none tracking-[-0.03em] tabular-nums">{num(ncMed, 1)}<span className="ml-1.5 text-[14px] font-medium text-muted-foreground">t/ha em média</span></p>
          <p className="mt-1 text-[13px] text-muted-foreground">{num(ncMed * t.ha, 0)} t no talhão · de {num(Math.min(...ncs, 0), 1)} a {num(Math.max(...ncs, 0), 1)} t/ha por ponto</p>
          <div className="mt-3 flex h-[60px] items-end gap-[2px]" role="img" aria-label="Calcário por ponto">
            {ncs.map((n, i) => <motion.span key={i} initial={{ scaleY: 0 }} animate={{ scaleY: 1 }} transition={{ delay: i * 0.01 }} className="flex-1 origin-bottom rounded-t-[3px] bg-[var(--fy-600)]" style={{ height: `${(n / Math.max(...ncs, 0.1)) * 100}%` }} title={`Ponto ${i + 1}: ${num(n, 1)} t/ha`} />)}
          </div>
          <p className="mt-3 text-[12.5px] text-muted-foreground">Em taxa variável a economia vem dos pontos que precisam de menos; veja a aba Mapas para exportar a prescrição.</p>
        </section>
      </div>

      <section className="rounded-[20px] bg-card p-4 shadow-[var(--fy-shadow)]">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <h2 className="mb-0 text-[16px] font-semibold text-inherit">Laudo por ponto</h2>
          <div className="flex items-center gap-2">
            {laudos.some(l => l.exemplo) && <span className="rounded-md bg-[var(--fy-amber-bg)] px-2 py-0.5 text-[11.5px] font-semibold text-[var(--fy-amber)]">exemplo: edite com o laudo do laboratório</span>}
            {e.laudos[t.id] && <button type="button" onClick={() => muda(x => { const l = { ...x.laudos }; delete l[t.id]; return { laudos: l } })} className="fy-chip inline-flex h-8 items-center gap-1.5 rounded-full px-3 text-[12.5px] font-medium"><RotateCcw className="h-3.5 w-3.5" />Voltar ao exemplo</button>}
          </div>
        </div>
        <div className="fy-scroll max-h-[360px] overflow-auto">
          <table className="w-full text-[13px]">
            <thead className="sticky top-0 bg-card text-left text-[12px] text-muted-foreground"><tr><th className="py-2 pr-2">Ponto</th><th>pH</th><th>V%</th><th>CTC</th><th>P</th><th>K</th><th>MO</th><th className="text-right">Calcário t/ha</th></tr></thead>
            <tbody>
              {laudos.map((l, i) => (
                <tr key={i} className="border-t border-[var(--border)]">
                  <td className="py-1.5 pr-2 font-semibold">{i + 1}</td>
                  {(['ph', 'v', 'ctc', 'p', 'k', 'mo'] as const).map(k => (
                    <td key={k} className="pr-1.5"><input type="number" step={k === 'ph' || k === 'ctc' || k === 'p' ? 0.1 : 1} value={l[k]} aria-label={`${k} do ponto ${i + 1}`} onChange={ev => edita(i, k, +ev.target.value || 0)}
                      className={`h-8 w-16 rounded-lg px-1.5 text-center tabular-nums outline-none focus-visible:shadow-[0_0_0_2px_var(--fy-600)] ${k !== 'ctc' && classe(k, l[k]).startsWith('Muito') || (k !== 'ctc' && classe(k, l[k]) === 'Baixo') ? 'bg-[var(--fy-rose-bg)]' : 'bg-muted'}`} /></td>
                  ))}
                  <td className="text-right font-semibold tabular-nums">{num(calagem(l, v2, prnt), 1)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  )
}
