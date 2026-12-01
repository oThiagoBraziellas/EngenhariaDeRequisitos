import { useEffect, useMemo, useState, type PointerEvent as ReactPointerEvent } from 'react'
import { AnimatePresence, motion } from 'motion/react'
import { Download, FileText, Layers, SlidersHorizontal } from 'lucide-react'
import { Mapa } from '../../comp/Mapa'
import { aviso } from '../../comp/Pecas'
import { area, num, pinoDoAlerta, type Alerta, type Talhao, type Unidade, DATA_ATUAL } from '../../lib/dados'
import { INDICES, ZONAS5, pintaIndice, usePassagens, zonas5, type Camada, type Indice, type Zonas } from '../../lib/indices'
import { baixar, geojson, isoxml, kml, shapefileZip, type Dose } from '../../lib/exporta'

type Vista = Indice | 'zonas' | 'rgb'
const rgb = (c: readonly number[]) => `rgb(${c.join(',')})`
const dataBr = (d: string) => `${d.slice(6)}/${d.slice(4, 6)}/${d.slice(2, 4)}`
const DOSE_PADRAO: Record<number, Dose> = {
  1: { semente: 280, adubo: 250, calcario: 2.5 }, 2: { semente: 300, adubo: 280, calcario: 2.0 }, 3: { semente: 320, adubo: 300, calcario: 1.5 },
  4: { semente: 330, adubo: 320, calcario: 1.2 }, 5: { semente: 340, adubo: 340, calcario: 1.0 },
}

/** Recorte do talhão numa imagem do tamanho da cena (para miniaturas e PDF). */
function recorteCss(t: Talhao, url: string) {
  const xs = t.pct.map(p => p[0]), ys = t.pct.map(p => p[1])
  const cx = (Math.min(...xs) + Math.max(...xs)) / 2, cy = (Math.min(...ys) + Math.max(...ys)) / 2
  const k = Math.min(9, 90 / Math.max(Math.max(...xs) - Math.min(...xs), Math.max(...ys) - Math.min(...ys)))
  return { backgroundImage: `url(${url})`, backgroundSize: `${k * 100}% auto`, backgroundPosition: `${(cx * k - 50) / (k - 1)}% ${(cy * k - 50) / (k - 1)}%`, imageRendering: 'pixelated' as const }
}

export function Mapas({ t, alertas, u }: { t: Talhao; alertas: Alerta[]; u: Unidade }) {
  const ps = usePassagens()
  const [safra, setSafra] = useState<'2526' | '2425'>('2526')
  const datas = ps.filter(p => p.safra === safra).map(p => p.d)
  const [d, setD] = useState<string | null>(null)
  const data = d && datas.includes(d) ? d : datas.reduce((a, b) => Math.abs(+b - (safra === '2526' ? +DATA_ATUAL : +DATA_ATUAL - 10000)) < Math.abs(+a - (safra === '2526' ? +DATA_ATUAL : +DATA_ATUAL - 10000)) ? b : a, datas[0] || '')
  const [vista, setVista] = useState<Vista>('ndvi')
  const [op, setOp] = useState(0.85)
  // cortina: compara a camada atual com outra data
  const [dataB, setDataB] = useState<string | null>(null)
  const [corte, setCorte] = useState(50)
  const [camB, setCamB] = useState<string | undefined>()
  const [cams, setCams] = useState<Partial<Record<Indice, Camada>>>({})
  const [z, setZ] = useState<Zonas | null>(null)
  const [doses, setDoses] = useState<Record<number, Dose>>(DOSE_PADRAO)

  useEffect(() => {
    if (!data) return
    let vivo = true
    ;(Object.keys(INDICES) as Indice[]).forEach(i => pintaIndice(t.pct, data, i).then(c => { if (vivo) setCams(x => ({ ...x, [i]: c })) }).catch(() => {}))
    zonas5(t.pct, data).then(r => { if (vivo) setZ(r) }).catch(() => {})
    return () => { vivo = false }
  }, [t, data])

  const url = vista === 'zonas' ? z?.url : vista === 'rgb' ? undefined : cams[vista]?.url
  useEffect(() => {
    if (!dataB || vista === 'rgb') { setCamB(undefined); return }
    let v = true
    ;(vista === 'zonas' ? zonas5(t.pct, dataB).then(r => r.url) : pintaIndice(t.pct, dataB, vista).then(c => c.url)).then(u2 => { if (v) setCamB(u2) }).catch(() => {})
    return () => { v = false }
  }, [dataB, vista, t])
  const arrasta = (ev: ReactPointerEvent<HTMLDivElement>) => {
    const r = ev.currentTarget.parentElement!.getBoundingClientRect()
    const move = (e2: PointerEvent) => setCorte(Math.max(5, Math.min(95, ((e2.clientX - r.left) / r.width) * 100)))
    const solta = () => { removeEventListener('pointermove', move); removeEventListener('pointerup', solta) }
    addEventListener('pointermove', move); addEventListener('pointerup', solta)
  }
  const manchas = useMemo(() => alertas.filter(a => a.z != null).map(a => pinoDoAlerta(a, () => t)), [alertas, t])
  const haCel = z ? t.ha / Math.max(1, z.ids.length) : 0
  const tot = (k: keyof Dose) => z ? ZONAS5.reduce((s, zz, i) => s + doses[zz.id][k] * z.frac[i] * t.ha, 0) : 0
  const fixo = (k: keyof Dose) => doses[3][k] * t.ha
  const base = 'prescricao-' + t.nome.toLowerCase().replace(/\s+/g, '-')

  const pdf = () => {
    if (!z) return
    const w = window.open('', '_blank'); if (!w) return aviso('Libere pop-ups para gerar o PDF')
    const st = recorteCss(t, z.url)
    w.document.write(`<!doctype html><meta charset="utf-8"><title>${base}</title><style>body{font:14px system-ui;margin:32px;color:#131a15}h1{margin:0 0 4px}table{border-collapse:collapse;width:100%;margin-top:16px}td,th{border-bottom:1px solid #ddd;padding:8px;text-align:left}.m{width:100%;height:340px;border-radius:12px;background-repeat:no-repeat;image-rendering:pixelated;background-size:${st.backgroundSize};background-position:${st.backgroundPosition};background-image:${st.backgroundImage};background-color:#eee}i{display:inline-block;width:12px;height:12px;border-radius:3px;margin-right:6px}</style>
      <h1>Prescrição em taxa variável · ${t.nome}</h1><p>${t.cult} · ${area(t.ha, u)} · imagem de ${dataBr(data)} · AGROAI</p><div class="m"></div>
      <table><tr><th>Zona</th><th>Área</th><th>Semente (mil/ha)</th><th>Adubo (kg/ha)</th><th>Calcário (t/ha)</th></tr>
      ${ZONAS5.map((zz, i) => `<tr><td><i style="background:${rgb(zz.cor)}"></i>${zz.nome}</td><td>${area(z.frac[i] * t.ha, u)}</td><td>${doses[zz.id].semente}</td><td>${doses[zz.id].adubo}</td><td>${doses[zz.id].calcario}</td></tr>`).join('')}
      <tr><th>Total</th><th>${area(t.ha, u)}</th><th>${num(tot('semente') / 1000, 1)} mi sementes</th><th>${num(tot('adubo') / 1000, 1)} t</th><th>${num(tot('calcario'), 1)} t</th></tr></table>
      <script>setTimeout(()=>print(),300)</script>`)
    w.document.close()
  }

  const opcoes: [Vista, string, string][] = [['ndvi', 'Vigor', 'NDVI'], ['ndwi', 'Água', 'NDWI'], ['ndre', 'Nitrogênio', 'NDRE'], ['msavi', 'Cobertura', 'MSAVI'], ['zonas', 'Zonas', '5 classes'], ['rgb', 'Cor real', 'satélite']]
  const legenda = vista === 'zonas' && z
    ? ZONAS5.map((zz, i) => ({ cor: zz.cor, nome: zz.nome, faixa: i === 0 ? `< ${num(z.limites[0])}` : i === 4 ? `≥ ${num(z.limites[3])}` : `${num(z.limites[i - 1])} a ${num(z.limites[i])}`, frac: z.frac[i] }))
    : vista !== 'zonas' && vista !== 'rgb' && cams[vista]?.classes ? cams[vista]!.classes!.map(c => ({ cor: c.cor, nome: '', faixa: `${num(c.de!)} a ${num(c.ate!)}`, frac: c.frac })).reverse() : []

  return (
    <div className="grid gap-4 xl:grid-cols-[minmax(0,1fr)_340px]">
      <div className="min-w-0">
        <div className="relative h-[min(64vh,600px)] overflow-hidden rounded-[20px] shadow-[var(--fy-shadow)]">
          <Mapa data={DATA_ATUAL} camada="rgb" livre={false} talhoes={[t]} sel={t.id} manchas={dataB ? [] : manchas} extra={url ? 'solo' : null} soloUrl={url} soloOpacidade={op}
            enquadrar={t.contorno} inicio={t.contorno} margem={50} interativo={!dataB} rotulo={'Camadas do ' + t.nome} />
          {dataB && camB && <>
            <div className="absolute inset-0 z-[3]" style={{ clipPath: `inset(0 0 0 ${corte}%)` }}>
              <Mapa data={DATA_ATUAL} camada="rgb" livre={false} talhoes={[t]} sel={t.id} extra="solo" soloUrl={camB} soloOpacidade={op}
                enquadrar={t.contorno} inicio={t.contorno} margem={50} interativo={false} rotulo={'Camada em ' + dataBr(dataB)} />
            </div>
            <div className="absolute inset-y-0 z-[4] w-1 -translate-x-1/2 cursor-ew-resize bg-white shadow-[0_0_8px_rgb(0_0_0/0.5)]" style={{ left: `${corte}%` }} onPointerDown={arrasta} role="separator" aria-label="Arraste para comparar as datas">
              <span className="absolute left-1/2 top-1/2 grid h-9 w-9 -translate-x-1/2 -translate-y-1/2 place-items-center rounded-full bg-white text-[13px] font-bold text-[var(--fy-950)] shadow-[var(--fy-shadow)]">⇆</span>
            </div>
            <span className="absolute bottom-3 right-3 z-[5] rounded-full bg-[rgb(0_0_0/0.65)] px-3 py-1 text-[12px] text-white">{dataBr(data)} ⟷ {dataBr(dataB)}</span>
          </>}
          <div className="absolute left-3 top-3 z-[5] flex items-center gap-2 rounded-full bg-[rgb(255_255_255/0.95)] py-1.5 pl-3 pr-4 text-[13px] shadow-[var(--fy-shadow)]">
            <SlidersHorizontal className="h-4 w-4 text-muted-foreground" />
            <label className="flex items-center gap-2">Transparência
              <input type="range" min={0.2} max={1} step={0.05} value={op} onChange={e => setOp(+e.target.value)} className="w-24 accent-[var(--fy-700)]" disabled={!url} />
            </label>
          </div>
          <AnimatePresence>
            {legenda.length > 0 && (
              <motion.div key={vista} initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} className="absolute bottom-3 left-3 z-[5] min-w-[220px] rounded-2xl bg-[rgb(255_255_255/0.96)] p-3 text-[12.5px] shadow-[var(--fy-shadow)]">
                <b className="mb-1.5 block text-[13px]">{vista === 'zonas' ? 'Zonas de manejo' : INDICES[vista as Indice].nome}</b>
                {legenda.map((l, i) => (
                  <div key={i} className="flex items-center gap-2 py-0.5">
                    <i className="h-3 w-3 flex-none rounded-sm" style={{ background: rgb(l.cor) }} />
                    <span className="flex-1">{l.nome && <b className="font-medium">{l.nome} </b>}<span className="text-muted-foreground">{l.faixa}</span></span>
                    <span className="tabular-nums">{area(l.frac * t.ha, u)}</span>
                    <span className="w-9 text-right tabular-nums text-muted-foreground">{Math.round(l.frac * 100)}%</span>
                  </div>
                ))}
              </motion.div>
            )}
          </AnimatePresence>
        </div>

        <div className="mt-3 rounded-[20px] bg-card p-4 shadow-[var(--fy-shadow)]">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="inline-flex rounded-full bg-muted p-1">
              {([['2526', 'Safra 25/26'], ['2425', 'Safra 24/25']] as const).map(([k, n]) => (
                <button key={k} type="button" aria-pressed={safra === k} onClick={() => { setSafra(k); setD(null) }}
                  className={`relative h-8 rounded-full px-3.5 text-[13px] font-medium ${safra === k ? 'text-[#f2f8f4]' : 'text-muted-foreground'}`}>
                  {safra === k && <motion.span layoutId="safra-pil" className="fy-primary absolute inset-0 rounded-full" />}<span className="relative">{n}</span>
                </button>
              ))}
            </div>
            <span className="flex items-center gap-2 text-[13px] text-muted-foreground">{datas.length} imagens sem nuvem · Sentinel-2
              <button type="button" aria-pressed={!!dataB} onClick={() => setDataB(b => b ? null : (datas.find(x => x < data) || datas[0]))} disabled={vista === 'rgb'}
                className={`h-8 rounded-full px-3 text-[12.5px] font-medium disabled:opacity-40 ${dataB ? 'bg-[var(--fy-950)] text-white' : 'fy-chip text-foreground'}`}>{dataB ? 'Sair da cortina' : 'Comparar datas'}</button></span>
          </div>
          <div className="fy-scroll mt-3 flex gap-1.5 overflow-x-auto pb-1">
            {ps.filter(p => p.safra === safra).map(p => (
              <button key={p.d} type="button" aria-pressed={p.d === data} onClick={() => dataB ? setDataB(p.d) : setD(p.d)} title={dataB ? 'Escolher a data da direita' : undefined}
                className={`flex flex-none flex-col items-center rounded-xl px-2.5 py-1.5 text-[12px] transition-colors ${p.d === data ? 'bg-[var(--fy-700)] text-white' : p.d === dataB ? 'bg-[#2563eb] text-white' : 'bg-muted hover:bg-[var(--fy-soft)]'}`}>
                <b className="tabular-nums">{p.d.slice(6)}/{p.d.slice(4, 6)}</b>
                <span className="h-1.5 w-8 rounded-full" style={{ background: `linear-gradient(90deg, rgb(26 152 80) ${Math.max(0, p.ndvi) * 100}%, rgb(0 0 0 / .12) 0)` }} />
              </button>
            ))}
            {!ps.length && <p className="text-[13px] text-muted-foreground">Carregando imagens…</p>}
          </div>
        </div>
      </div>

      <div className="grid content-start gap-4">
        <section className="rounded-[20px] bg-card p-4 shadow-[var(--fy-shadow)]">
          <h2 className="mb-3 flex items-center gap-2 text-[16px] font-semibold text-inherit"><Layers className="h-[18px] w-[18px]" />Camadas · {data ? dataBr(data) : '-'}</h2>
          <div className="grid grid-cols-3 gap-2">
            {opcoes.map(([k, n, s]) => {
              const u2 = k === 'zonas' ? z?.url : k === 'rgb' ? undefined : cams[k as Indice]?.url
              return (
                <button key={k} type="button" aria-pressed={vista === k} onClick={() => setVista(k)}
                  className={`overflow-hidden rounded-xl text-left transition-shadow ${vista === k ? 'shadow-[0_0_0_2.5px_var(--fy-700)]' : 'shadow-[0_0_0_1px_var(--border)] hover:shadow-[0_0_0_1.5px_var(--fy-400)]'}`}>
                  <span className="block aspect-[4/3] bg-muted bg-no-repeat" style={u2 ? recorteCss(t, u2) : { background: 'linear-gradient(135deg,#3d5a3a,#7a8f5c)' }} />
                  <span className="block px-2 py-1.5"><b className="block text-[12.5px] leading-tight">{n}</b><span className="text-[11px] text-muted-foreground">{s}</span></span>
                </button>
              )
            })}
          </div>
          {vista !== 'zonas' && vista !== 'rgb' && cams[vista] && (
            <p className="mt-3 text-[12.5px] text-muted-foreground"><b className="text-foreground">{INDICES[vista].desc}.</b> Média no talhão: <b className="tabular-nums text-foreground">{num(cams[vista]!.media)}</b></p>
          )}
        </section>

        <section className="rounded-[20px] bg-card p-4 shadow-[var(--fy-shadow)]">
          <h2 className="mb-1 text-[16px] font-semibold text-inherit">Prescrição em taxa variável</h2>
          <p className="mb-3 text-[12.5px] text-muted-foreground">Doses por zona de manejo; ajuste e exporte para o monitor da máquina.</p>
          {z ? <>
            <div className="grid grid-cols-[1fr_repeat(3,62px)] items-center gap-1.5 text-[12px]">
              <span className="text-muted-foreground">Zona</span><span className="text-center text-muted-foreground">Sem. mil/ha</span><span className="text-center text-muted-foreground">Adubo kg/ha</span><span className="text-center text-muted-foreground">Calc. t/ha</span>
              {ZONAS5.map((zz, i) => (
                <div key={zz.id} className="contents">
                  <span className="flex items-center gap-1.5"><i className="h-3 w-3 flex-none rounded-sm" style={{ background: rgb(zz.cor) }} /><span className="truncate">{zz.nome}</span><span className="ml-auto text-muted-foreground tabular-nums">{area(z.frac[i] * t.ha, u)}</span></span>
                  {(['semente', 'adubo', 'calcario'] as const).map(k => (
                    <input key={k} type="number" inputMode="decimal" step={k === 'calcario' ? 0.1 : 5} min={0} value={doses[zz.id][k]} aria-label={`${k} na zona ${zz.nome}`}
                      onChange={e => setDoses(x => ({ ...x, [zz.id]: { ...x[zz.id], [k]: Math.max(0, +e.target.value || 0) } }))}
                      className="h-8 w-full rounded-lg bg-muted px-1.5 text-center tabular-nums outline-none focus-visible:shadow-[0_0_0_2px_var(--fy-600)]" />
                  ))}
                </div>
              ))}
            </div>
            <dl className="mt-3 grid grid-cols-3 gap-1.5 text-[12px]">
              {([['semente', 'Sementes', (v: number) => num(v / 1000, 1) + ' mi'], ['adubo', 'Adubo', (v: number) => num(v / 1000, 1) + ' t'], ['calcario', 'Calcário', (v: number) => num(v, 1) + ' t']] as const).map(([k, n, f]) => {
                const dif = tot(k) - fixo(k)
                return <div key={k} className="rounded-xl bg-muted px-2.5 py-2"><dt className="text-muted-foreground">{n}</dt><dd className="font-semibold tabular-nums">{f(tot(k))}</dd><dd className={`tabular-nums ${dif < 0 ? 'text-[var(--fy-text)]' : 'text-muted-foreground'}`}>{dif < 0 ? '−' : '+'}{f(Math.abs(dif))} vs fixa</dd></div>
              })}
            </dl>
            <div className="mt-3 grid grid-cols-2 gap-1.5">
              <button type="button" onClick={() => { baixar(shapefileZip(z, doses, base, haCel), base + '.zip'); aviso('Shapefile baixado') }} className="fy-primary fy-focus inline-flex h-10 items-center justify-center gap-1.5 rounded-full text-[13px] font-medium"><Download className="h-4 w-4" />Shapefile</button>
              <button type="button" onClick={() => { baixar(isoxml(z, doses, t.nome, t.contorno), 'TASKDATA.XML', 'application/xml'); aviso('ISOXML baixado') }} className="fy-chip fy-focus inline-flex h-10 items-center justify-center gap-1.5 rounded-full text-[13px] font-medium"><Download className="h-4 w-4" />ISOXML</button>
              <button type="button" onClick={() => baixar(geojson(z, doses, t.nome, haCel), base + '.geojson', 'application/geo+json')} className="fy-chip fy-focus inline-flex h-10 items-center justify-center gap-1.5 rounded-full text-[13px] font-medium"><Download className="h-4 w-4" />GeoJSON</button>
              <button type="button" onClick={() => baixar(kml(z, doses, t.nome), base + '.kml', 'application/vnd.google-earth.kml+xml')} className="fy-chip fy-focus inline-flex h-10 items-center justify-center gap-1.5 rounded-full text-[13px] font-medium"><Download className="h-4 w-4" />KML</button>
              <button type="button" onClick={pdf} className="fy-chip fy-focus col-span-2 inline-flex h-10 items-center justify-center gap-1.5 rounded-full text-[13px] font-medium"><FileText className="h-4 w-4" />PDF para imprimir</button>
            </div>
          </> : <div className="esqueleto h-[200px]" />}
        </section>
      </div>
    </div>
  )
}
