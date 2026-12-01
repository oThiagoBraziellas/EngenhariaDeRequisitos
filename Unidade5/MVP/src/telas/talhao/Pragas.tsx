import { useEffect, useMemo, useState } from 'react'
import { motion } from 'motion/react'
import { Bug, Minus, MousePointerClick, Plus, RotateCcw, Save } from 'lucide-react'
import { Mapa } from '../../comp/Mapa'
import { AlertaItem, aviso } from '../../comp/Pecas'
import { CLIMA, pinoDoAlerta, type Alerta, type Talhao, type Unidade, DATA_ATUAL, HOJE_ISO } from '../../lib/dados'
import { inspDoAlerta, muda, novoId, useEstado } from '../../lib/estado'
import { type LngLat } from '../../lib/geo'
import { ESTADIOS, PRAGAS_MIP, amostrasExemplo, mapaCalor, pontosAmostragem, type Amostra } from '../../lib/mip'
import { nivelRisco, riscoPragas } from '../../lib/analise'
import { vai } from '../../lib/rotas'

const E_OUT = [0.22, 1, 0.36, 1] as const
const HOJE = HOJE_ISO
const dBr = (d: string) => d.slice(8) + '/' + d.slice(5, 7)
const sem = (r: number) => r >= 1 ? { t: 'Acima do nível', c: 'bg-[var(--fy-rose-bg)] text-[var(--fy-rose)]', cor: 'var(--fy-rose)' } : r >= 0.7 ? { t: 'Perto do nível', c: 'bg-[var(--fy-amber-bg)] text-[var(--fy-amber)]', cor: 'var(--fy-amber)' } : { t: 'Abaixo do nível', c: 'bg-[var(--fy-soft)] text-[var(--fy-text)]', cor: 'var(--fy-600)' }

export function Pragas({ t, alertas, u, onInspecionar }: { t: Talhao; alertas: Alerta[]; u: Unidade; onInspecionar: (id: string) => void }) {
  const e = useEstado()
  const pragas = PRAGAS_MIP.filter(p => p.cultura === t.cult).map(p => ({ ...p, nivel: e.niveis[p.id] ?? p.nivel }))
  const [praga, setPraga] = useState(pragas[0]?.id)
  const pr = pragas.find(p => p.id === praga) || pragas[0]
  const [gerados, setGerados] = useState<LngLat[]>([])
  const pontos = e.pontosMip[t.id] || gerados
  const [adicionando, setAdicionando] = useState(false)
  const [calor, setCalor] = useState<string | undefined>()
  const [ponto, setPonto] = useState(0)
  const [reg, setReg] = useState<{ contagem: Record<string, number>; desfolha: number; severidade: number; inimigos: number; estadio: string; nota: string }>({ contagem: {}, desfolha: 10, severidade: 0, inimigos: 0, estadio: 'R3', nota: '' })

  useEffect(() => { let v = true; pontosAmostragem(t, DATA_ATUAL).then(p => { if (v) setGerados(p) }); return () => { v = false } }, [t])
  const exemplo = useMemo(() => amostrasExemplo(t, gerados), [t, gerados])
  const todas: Amostra[] = useMemo(() => [...exemplo, ...e.mip.filter(a => a.talhao === t.id)], [exemplo, e.mip, t.id])
  const datas = [...new Set(todas.map(a => a.data))].sort()
  const ultima = datas[datas.length - 1]
  const daUltima = todas.filter(a => a.data === ultima)
  useEffect(() => { let v = true; if (pr && daUltima.length) mapaCalor(t, daUltima, pr).then(url => { if (v) setCalor(url) }); return () => { v = false } }, [t, pr, ultima, todas.length]) // eslint-disable-line react-hooks/exhaustive-deps

  if (!pr) return null
  const media = (d: string, id: string) => { const l = todas.filter(a => a.data === d); return l.length ? l.reduce((s, a) => s + (a.contagem[id] ?? 0), 0) / l.length : 0 }
  const acima = daUltima.filter(a => (a.contagem[pr.id] ?? 0) >= pr.nivel).length
  const mPontos = daUltima.map(a => ({ pos: a.ponto, ok: (a.contagem[pr.id] ?? 0) < pr.nivel }))
  const riscos = riscoPragas(t.cult, CLIMA, 'Pleno vigor')
  const maxT = Math.max(pr.nivel * 1.4, ...datas.map(d => media(d, pr.id)))

  const salvar = () => {
    const p = pontos[ponto]; if (!p) return
    muda(x => ({ mip: [...x.mip, { id: novoId('m'), talhao: t.id, data: HOJE, ponto: p, contagem: Object.fromEntries(pragas.map(q => [q.id, reg.contagem[q.id] ?? 0])), desfolha: reg.desfolha, severidade: reg.severidade, inimigos: reg.inimigos, estadio: reg.estadio, nota: reg.nota.trim() || undefined }] }))
    aviso(`Ponto ${ponto + 1} registrado`)
    setReg(r => ({ ...r, contagem: {}, nota: '' })); setPonto(i => (i + 1) % Math.max(1, pontos.length))
  }
  const addPonto = (p: LngLat) => { if (!adicionando) return; muda(x => ({ pontosMip: { ...x.pontosMip, [t.id]: [...(x.pontosMip[t.id] || gerados), p] } })); aviso('Ponto de amostragem adicionado') }

  return (
    <div className="grid gap-4">
      <div className="flex flex-wrap items-center gap-2">
        {pragas.map(p => {
          const r = media(ultima, p.id) / p.nivel, s = sem(r)
          return (
            <button key={p.id} type="button" aria-pressed={praga === p.id} onClick={() => setPraga(p.id)}
              className={`flex items-center gap-2 rounded-full py-2 pl-3 pr-4 text-[13.5px] font-medium shadow-[var(--fy-shadow)] transition-colors ${praga === p.id ? 'bg-[var(--fy-950)] text-white' : 'bg-card'}`}>
              <Bug aria-hidden="true" className="h-3.5 w-3.5 flex-none" style={{ color: s.cor }} />{p.nome}
            </button>
          )
        })}
      </div>

      <div className="grid gap-4 xl:grid-cols-[minmax(0,1fr)_360px]">
        <div className="relative h-[min(60vh,560px)] overflow-hidden rounded-[20px] shadow-[var(--fy-shadow)]">
          <Mapa data={DATA_ATUAL} camada="rgb" talhoes={[t]} sel={t.id} extra={calor ? 'solo' : null} soloUrl={calor} soloOpacidade={0.75}
            manchas={alertas.filter(a => a.z != null).map(a => pinoDoAlerta(a, () => t))} pontos={mPontos} onClique={addPonto}
            enquadrar={t.contorno} inicio={t.contorno} margem={50} rotulo={'Mapa de calor de ' + pr.nome} />
          <div className="absolute left-3 top-3 z-[5] flex gap-2">
            <button type="button" aria-pressed={adicionando} onClick={() => setAdicionando(a => !a)}
              className={`inline-flex h-9 items-center gap-1.5 rounded-full px-3.5 text-[13px] font-medium shadow-[var(--fy-shadow)] ${adicionando ? 'bg-[var(--fy-950)] text-white' : 'bg-[rgb(255_255_255/0.95)]'}`}>
              <MousePointerClick className="h-4 w-4" />{adicionando ? 'Toque no mapa para adicionar' : 'Ajustar pontos'}
            </button>
            {e.pontosMip[t.id] && <button type="button" onClick={() => muda(x => { const p = { ...x.pontosMip }; delete p[t.id]; return { pontosMip: p } })} className="inline-flex h-9 items-center gap-1.5 rounded-full bg-[rgb(255_255_255/0.95)] px-3.5 text-[13px] font-medium shadow-[var(--fy-shadow)]"><RotateCcw className="h-4 w-4" />Pontos do app</button>}
          </div>
          <div className="absolute bottom-3 left-3 z-[5] rounded-2xl bg-[rgb(255_255_255/0.96)] p-3 text-[12.5px] shadow-[var(--fy-shadow)]">
            <b className="block text-[13px]">{pr.nome} · {dBr(ultima || HOJE)}</b>
            <i className="mt-1 block h-2 w-44 rounded-sm bg-[linear-gradient(90deg,rgb(26,152,80),rgb(254,224,139),rgb(252,141,89),rgb(215,48,39))]" />
            <span className="flex justify-between text-muted-foreground"><span>0</span><span>nível ({pr.nivel} {pr.unidade})</span></span>
            <span className="mt-1 flex gap-3"><span className="inline-flex items-center gap-1"><Bug aria-hidden="true" className="h-3.5 w-3.5 flex-none text-[var(--fy-600)]" />abaixo</span><span className="inline-flex items-center gap-1"><Bug aria-hidden="true" className="h-3.5 w-3.5 flex-none text-[var(--fy-rose)]" />acima do nível</span></span>
          </div>
        </div>

        <div className="grid content-start gap-4">
          <section className="rounded-[20px] bg-card p-4 shadow-[var(--fy-shadow)]">
            <div className="flex items-center justify-between gap-2">
              <h2 className="mb-0 text-[16px] font-semibold text-inherit">Situação</h2>
              <span className={`rounded-md px-2 py-0.5 text-[12px] font-semibold ${sem(media(ultima, pr.id) / pr.nivel).c}`}>{sem(media(ultima, pr.id) / pr.nivel).t}</span>
            </div>
            <p className="mt-2 text-[28px] font-semibold leading-none tracking-[-0.03em] tabular-nums">{media(ultima, pr.id).toFixed(1).replace('.', ',')}<span className="ml-1.5 text-[14px] font-medium text-muted-foreground">{pr.unidade} (média)</span></p>
            <p className="mt-1 text-[13px] text-muted-foreground">{acima} de {daUltima.length} pontos acima do nível de {pr.nivel}</p>
            <div className="mt-4 flex h-[110px] items-end gap-3" role="img" aria-label="Linha do tempo da praga">
              {datas.map((d, i) => {
                const v = media(d, pr.id)
                return (
                  <div key={d} className="relative flex h-full flex-1 flex-col justify-end">
                    <span className="mb-1 text-center text-[11.5px] font-semibold tabular-nums">{v.toFixed(1).replace('.', ',')}</span>
                    <motion.span initial={{ scaleY: 0 }} animate={{ scaleY: 1 }} transition={{ duration: 0.7, ease: E_OUT, delay: i * 0.08 }} className="origin-bottom rounded-t-lg" style={{ height: `${(v / maxT) * 100}%`, background: sem(v / pr.nivel).cor }} />
                    <span className="mt-1 text-center text-[11px] text-muted-foreground">{dBr(d)}</span>
                  </div>
                )
              })}
            </div>
            <p className="mt-1 text-[11.5px] text-muted-foreground">Média por amostragem · nível de controle {pr.nivel} {pr.unidade}{todas.some(a => a.exemplo) ? ' · contém amostras de exemplo' : ''}</p>
          </section>

          <section className="rounded-[20px] bg-card p-4 shadow-[var(--fy-shadow)]">
            <h2 className="mb-2 text-[16px] font-semibold text-inherit">Nível de controle</h2>
            <ul className="grid gap-1.5 text-[13px]">
              {pragas.map(p => (
                <li key={p.id} className="flex items-center gap-2">
                  <span className="flex-1">{p.nome}</span>
                  <input type="number" min={0} step={1} value={p.nivel} aria-label={'Nível de controle de ' + p.nome}
                    onChange={ev => muda(x => ({ niveis: { ...x.niveis, [p.id]: Math.max(0, +ev.target.value || 0) } }))}
                    className="h-8 w-16 rounded-lg bg-muted px-2 text-center tabular-nums outline-none focus-visible:shadow-[0_0_0_2px_var(--fy-600)]" />
                  <span className="w-28 text-[11.5px] text-muted-foreground">{p.unidade}</span>
                </li>
              ))}
            </ul>
            <p className="mt-2 text-[11.5px] text-muted-foreground">Padrão: recomendações da Embrapa Soja (pano de batida).</p>
          </section>
        </div>
      </div>

      <div className="grid gap-4 xl:grid-cols-2">
        <section className="rounded-[20px] bg-card p-4 shadow-[var(--fy-shadow)]">
          <h2 className="mb-1 flex items-center gap-2 text-[16px] font-semibold text-inherit"><Bug className="h-[18px] w-[18px]" />Registrar amostragem</h2>
          <p className="mb-3 text-[12.5px] text-muted-foreground">Pano de batida no ponto; os botões são grandes para usar no campo.</p>
          <div className="fy-scroll mb-3 flex gap-1.5 overflow-x-auto pb-1">
            {pontos.map((_, i) => {
              const feito = todas.some(a => a.data === HOJE && a.ponto === pontos[i])
              return <button key={i} type="button" aria-pressed={ponto === i} onClick={() => setPonto(i)} className={`h-10 min-w-10 flex-none rounded-xl px-3 text-[13px] font-semibold ${ponto === i ? 'bg-[var(--fy-950)] text-white' : feito ? 'bg-[var(--fy-soft)] text-[var(--fy-text)]' : 'bg-muted'}`}>{i + 1}</button>
            })}
          </div>
          <div className="grid gap-2">
            {pragas.map(p => (
              <div key={p.id} className="flex items-center gap-3 rounded-2xl bg-muted p-2 pl-4">
                <span className="flex-1 text-[14px] font-medium">{p.nome}<small className="block text-[11.5px] font-normal text-muted-foreground">{p.unidade}</small></span>
                <button type="button" aria-label={'Menos ' + p.nome} onClick={() => setReg(r => ({ ...r, contagem: { ...r.contagem, [p.id]: Math.max(0, (r.contagem[p.id] ?? 0) - 1) } }))} className="grid h-12 w-12 place-items-center rounded-xl bg-card text-[20px] shadow-[var(--fy-shadow)]"><Minus className="h-5 w-5" /></button>
                <span className="w-10 text-center text-[22px] font-semibold tabular-nums">{reg.contagem[p.id] ?? 0}</span>
                <button type="button" aria-label={'Mais ' + p.nome} onClick={() => setReg(r => ({ ...r, contagem: { ...r.contagem, [p.id]: (r.contagem[p.id] ?? 0) + 1 } }))} className="fy-primary grid h-12 w-12 place-items-center rounded-xl"><Plus className="h-5 w-5" /></button>
              </div>
            ))}
            <label className="grid gap-1 rounded-2xl bg-muted p-3 text-[13px]">Desfolha: <b>{reg.desfolha}%</b>
              <input type="range" min={0} max={60} step={5} value={reg.desfolha} onChange={ev => setReg(r => ({ ...r, desfolha: +ev.target.value }))} className="accent-[var(--fy-700)]" /></label>
            <div className="grid grid-cols-3 gap-2 text-[13px]">
              <label className="grid gap-1 rounded-2xl bg-muted p-3">Doença (0 a 5)
                <input type="number" min={0} max={5} value={reg.severidade} onChange={ev => setReg(r => ({ ...r, severidade: Math.min(5, Math.max(0, +ev.target.value || 0)) }))} className="h-9 rounded-lg bg-card px-2 text-center" /></label>
              <label className="grid gap-1 rounded-2xl bg-muted p-3">Inimigos naturais
                <input type="number" min={0} value={reg.inimigos} onChange={ev => setReg(r => ({ ...r, inimigos: Math.max(0, +ev.target.value || 0) }))} className="h-9 rounded-lg bg-card px-2 text-center" /></label>
              <div className="grid gap-1 rounded-2xl bg-muted p-3"><span>Estádio</span>
                <div className="flex h-9 items-center justify-between rounded-lg bg-card">
                  <button type="button" aria-label="Estádio anterior" onClick={() => setReg(r => ({ ...r, estadio: ESTADIOS[Math.max(0, ESTADIOS.indexOf(r.estadio) - 1)] }))} className="grid h-9 w-8 place-items-center"><Minus className="h-4 w-4" /></button>
                  <b aria-live="polite">{reg.estadio}</b>
                  <button type="button" aria-label="Próximo estádio" onClick={() => setReg(r => ({ ...r, estadio: ESTADIOS[Math.min(ESTADIOS.length - 1, ESTADIOS.indexOf(r.estadio) + 1)] }))} className="grid h-9 w-8 place-items-center"><Plus className="h-4 w-4" /></button>
                </div></div>
            </div>
            <input value={reg.nota} onChange={ev => setReg(r => ({ ...r, nota: ev.target.value }))} placeholder="Nota (opcional)" maxLength={200} className="h-11 rounded-xl bg-muted px-3 text-[14px] outline-none focus-visible:shadow-[0_0_0_2px_var(--fy-600)]" />
            <button type="button" onClick={salvar} disabled={!pontos.length} className="fy-primary fy-focus inline-flex h-12 items-center justify-center gap-2 rounded-full text-[15px] font-medium disabled:opacity-50"><Save className="h-5 w-5" />Salvar ponto {ponto + 1}</button>
          </div>
        </section>

        <div className="grid content-start gap-4">
          <section className="rounded-[20px] bg-card p-4 shadow-[var(--fy-shadow)]">
            <h2 className="mb-3 text-[16px] font-semibold text-inherit">Alertas da IA</h2>
            {alertas.length ? <ul className="lista-alertas">
              {alertas.map(a => { const q = inspDoAlerta(e, a.id); return <AlertaItem key={a.id} a={a} u={u} onVer={() => vai('alertas/' + a.id)} onInspecionar={() => onInspecionar(a.id)} feito={q ? (q.confirmada ? 'Confirmado' : 'Descartado') : undefined} /> })}
            </ul> : <p className="text-[13.5px] text-muted-foreground">Nenhum alerta neste talhão.</p>}
          </section>
          <section className="rounded-[20px] bg-card p-4 shadow-[var(--fy-shadow)]">
            <h2 className="mb-3 text-[16px] font-semibold text-inherit">Risco pelo clima <span className="ml-1 rounded-md bg-muted px-2 py-0.5 text-[11px] font-medium text-muted-foreground">estimado</span></h2>
            <ul className="grid gap-2">
              {riscos.map(r => (
                <li key={r.nome} className="rounded-xl bg-muted px-3 py-2 text-[13px]">
                  <div className="flex items-center gap-2"><b className="flex-1 font-semibold">{r.nome}</b><span className={`rounded-md px-2 py-0.5 text-[11.5px] font-semibold ${r.risco >= 0.66 ? 'bg-[var(--fy-rose-bg)] text-[var(--fy-rose)]' : r.risco >= 0.33 ? 'bg-[var(--fy-amber-bg)] text-[var(--fy-amber)]' : 'bg-[var(--fy-soft)] text-[var(--fy-text)]'}`}>{nivelRisco(r.risco)}</span></div>
                  <p className="text-muted-foreground">{r.motivo} · no campo: {r.olhar}</p>
                </li>
              ))}
            </ul>
          </section>
        </div>
      </div>
    </div>
  )
}
