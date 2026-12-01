import { useEffect, useRef, useState } from 'react'
import { motion } from 'motion/react'
import { Bug, CalendarDays, Droplet, FlaskConical, Link2, Package, Plus, Repeat, SprayCan, Sprout, Tractor, Upload, Wallet, Wheat } from 'lucide-react'
import { Mapa } from '../../comp/Mapa'
import { aviso } from '../../comp/Pecas'
import { DATAS, DATA_ATUAL, HOJE_ISO, SERIE, area, num, type Talhao, type Unidade } from '../../lib/dados'
import { muda, novoId, useEstado, useSerie } from '../../lib/estado'
import { produtividade } from '../../lib/analise'
import { mapaValores } from '../../lib/solo'
import { ESTOQUE_EXEMPLO, OPERACAO_HA, PRECO, aplicacoesExemplo, leColheita, plantioExemplo, rotacao, type Aplicacao, type PontoColheita } from '../../lib/operacoes'

const E_OUT = [0.22, 1, 0.36, 1] as const
const COR_TIPO: Record<Aplicacao['tipo'], string> = { Dessecação: '#8c510a', Plantio: '#1a9850', Adubação: '#2563eb', Herbicida: '#d4a106', Inseticida: '#c23b3b', Fungicida: '#7b3fbf', Colheita: '#e8770b' }
const ICONE_TIPO: Record<Aplicacao['tipo'], typeof Sprout> = { Dessecação: Droplet, Plantio: Sprout, Adubação: FlaskConical, Herbicida: SprayCan, Inseticida: Bug, Fungicida: SprayCan, Colheita: Wheat }
const TIPOS = Object.keys(COR_TIPO) as Aplicacao['tipo'][]
const real = (v: number) => v.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL', maximumFractionDigits: 0 })
const dBr = (d: string) => d.split('-').reverse().slice(0, 2).join('/')
/** Estádio estimado da soja (ou do milho) pelos dias após o plantio. */
function estadio(cult: string, dap: number) {
  const t: [number, string][] = cult === 'Milho' ? [[7, 'VE'], [20, 'V4'], [35, 'V8'], [55, 'VT'], [65, 'R1'], [85, 'R3'], [105, 'R5'], [130, 'R6']] : [[7, 'VE'], [15, 'V2'], [25, 'V4'], [45, 'R1'], [55, 'R2'], [65, 'R3'], [75, 'R5'], [95, 'R6'], [110, 'R7'], [125, 'R8']]
  return [...t].reverse().find(([d]) => dap >= d)?.[1] ?? 'Semeado'
}

export function Operacoes({ t, u }: { t: Talhao; u: Unidade }) {
  const e = useEstado()
  const p = e.plantios[t.id] || plantioExemplo(t)
  const apl = [...aplicacoesExemplo(t), ...e.aplicacoes.filter(a => a.talhao === t.id)].sort((a, b) => a.data.localeCompare(b.data))
  const serie = useSerie(t, DATAS, SERIE)
  const pico = serie?.length ? Math.max(...serie.map(s => s.v)) : 0.8
  const prod = produtividade(t.cult, pico), preco = PRECO[t.cult]
  const insumos = apl.reduce((s, a) => s + a.custoHa, 0), custoHa = insumos + OPERACAO_HA, receitaHa = prod * preco, margemHa = receitaHa - custoHa
  const porTipo = TIPOS.map(k => ({ k, v: apl.filter(a => a.tipo === k).reduce((s, a) => s + a.custoHa, 0) })).filter(x => x.v)
  const dap = Math.round((+new Date(HOJE_ISO) - +new Date(p.data)) / 864e5)
  const [nova, setNova] = useState<Omit<Aplicacao, 'id' | 'talhao'>>({ data: HOJE_ISO, tipo: 'Fungicida', produto: '', dose: 0.5, unidade: 'L/ha', custoHa: 200 })
  const [colheita, setColheita] = useState<{ pontos: PontoColheita[]; campo: string; url?: string } | null>(null)
  const [erro, setErro] = useState('')
  const arq = useRef<HTMLInputElement>(null)

  useEffect(() => {
    if (!colheita || colheita.url) return
    const vs = colheita.pontos.map(x => x.v).sort((a, b) => a - b), lo = vs[Math.floor(vs.length * 0.05)], hi = vs[Math.floor(vs.length * 0.95)]
    mapaValores(t, colheita.pontos, lo, hi, DATA_ATUAL).then(url => setColheita(c => c && { ...c, url }))
  }, [colheita, t])

  const salvarApl = () => {
    if (!nova.produto.trim()) return aviso('Informe o produto')
    muda(x => ({ aplicacoes: [...x.aplicacoes, { ...nova, produto: nova.produto.trim(), id: novoId('ap'), talhao: t.id }] }))
    aviso(`${nova.tipo} registrada`); setNova(n => ({ ...n, produto: '' }))
  }
  const editaPlantio = (k: keyof typeof p, v: string | number) => muda(x => ({ plantios: { ...x.plantios, [t.id]: { ...p, [k]: v, exemplo: false } } }))
  const importa = async (f: File) => {
    setErro('')
    try { const r = await leColheita(f); if (!r.pontos.length) throw new Error('Nenhum ponto de colheita no arquivo.'); setColheita({ ...r }); aviso(`${r.pontos.length} pontos importados (${r.campo})`) }
    catch (ex) { setErro((ex as Error).message) }
  }
  const media = colheita ? colheita.pontos.reduce((s, x) => s + x.v, 0) / colheita.pontos.length : 0

  return (
    <div className="grid gap-4">
      <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
        <section className="rounded-[20px] bg-card p-4 shadow-[var(--fy-shadow)]">
          <h2 className="mb-3 flex items-center gap-2 text-[16px] font-semibold text-inherit"><Sprout className="h-[18px] w-[18px]" />Plantio {p.exemplo && <span className="ml-auto rounded-md bg-[var(--fy-amber-bg)] px-2 py-0.5 text-[11px] font-semibold text-[var(--fy-amber)]">exemplo</span>}</h2>
          <div className="grid grid-cols-2 gap-2 text-[12.5px]">
            <label className="col-span-2 grid gap-1 rounded-xl bg-muted p-2.5">Cultivar<input value={p.cultivar} onChange={ev => editaPlantio('cultivar', ev.target.value)} className="h-9 rounded-lg bg-card px-2 text-[14px]" /></label>
            <label className="grid gap-1 rounded-xl bg-muted p-2.5">Data<input type="date" value={p.data} onChange={ev => editaPlantio('data', ev.target.value)} className="h-9 rounded-lg bg-card px-2" /></label>
            <label className="grid gap-1 rounded-xl bg-muted p-2.5">Mil plantas/ha<input type="number" value={p.populacao} onChange={ev => editaPlantio('populacao', +ev.target.value || 0)} className="h-9 rounded-lg bg-card px-2 text-center" /></label>
          </div>
          <div className="mt-3 flex items-center gap-3 rounded-2xl bg-[var(--fy-soft)] p-3">
            <span className="grid h-12 w-12 place-items-center rounded-full bg-[var(--fy-700)] text-[15px] font-bold text-white">{estadio(t.cult, dap)}</span>
            <p className="text-[13px]"><b>Estádio estimado</b><br /><span className="text-muted-foreground">{dap} dias após o plantio · {t.cult}</span></p>
          </div>
        </section>

        <section className="rounded-[20px] bg-card p-4 shadow-[var(--fy-shadow)]">
          <h2 className="mb-3 flex items-center gap-2 text-[16px] font-semibold text-inherit"><Wallet className="h-[18px] w-[18px]" />Custos e margem</h2>
          <div className="grid grid-cols-2 gap-2 text-[12.5px]">
            <div className="fy-hero relative rounded-2xl px-3 py-2.5"><p className="relative z-[1] text-[#b9e6cb]">Custo</p><p className="relative z-[1] text-[18px] font-semibold tabular-nums">{real(custoHa)}/ha</p><p className="relative z-[1] text-[#cfe3d6]">{real(custoHa * t.ha)} no talhão</p></div>
            <div className="rounded-2xl bg-muted px-3 py-2.5"><p className="text-muted-foreground">Margem estimada</p><p className={`text-[18px] font-semibold tabular-nums ${margemHa < 0 ? 'text-[var(--fy-rose)]' : 'text-[var(--fy-text)]'}`}>{real(margemHa)}/ha</p><p className="text-muted-foreground">{num(prod, 0)} sc/ha × {real(preco)}</p></div>
          </div>
          <div className="mt-3 flex h-3 overflow-hidden rounded-full">
            {[...porTipo, { k: 'Operação' as const, v: OPERACAO_HA }].map((x, i) => <motion.span key={x.k} initial={{ width: 0 }} animate={{ width: `${(x.v / custoHa) * 100}%` }} transition={{ duration: 0.8, ease: E_OUT, delay: i * 0.05 }} style={{ background: x.k === 'Operação' ? '#9aa59c' : COR_TIPO[x.k as Aplicacao['tipo']] }} title={`${x.k}: ${real(x.v)}/ha`} />)}
          </div>
          <ul className="mt-2 grid grid-cols-2 gap-x-3 gap-y-0.5 text-[12px]">
            {[...porTipo, { k: 'Operação', v: OPERACAO_HA }].map(x => <li key={x.k} className="flex items-center gap-1.5"><i className="h-2.5 w-2.5 rounded-sm" style={{ background: x.k === 'Operação' ? '#9aa59c' : COR_TIPO[x.k as Aplicacao['tipo']] }} /><span className="flex-1">{x.k}</span><span className="tabular-nums text-muted-foreground">{real(x.v)}</span></li>)}
          </ul>
          <p className="mt-2 text-[11.5px] text-muted-foreground">Produtividade estimada pelo satélite; preços e operação são referências editáveis na próxima versão.</p>
        </section>

        <section className="rounded-[20px] bg-card p-4 shadow-[var(--fy-shadow)]">
          <h2 className="mb-3 flex items-center gap-2 text-[16px] font-semibold text-inherit"><Repeat className="h-[18px] w-[18px]" />Rotação de culturas</h2>
          <ol className="grid gap-2">
            {rotacao(t).map((r, i) => (
              <li key={r.safra} className={`flex items-center gap-3 rounded-2xl p-3 text-[13px] ${i === 2 ? 'bg-[var(--fy-soft)]' : 'bg-muted'}`}>
                <b className="w-16 tabular-nums">{r.safra}</b>
                <span className="flex-1"><b className="font-semibold">{r.verao}</b> <span className="text-muted-foreground">→ {r.inverno}</span></span>
                {i === 2 && <span className="rounded-md bg-[var(--fy-700)] px-2 py-0.5 text-[11px] font-semibold text-white">atual</span>}
              </li>
            ))}
          </ol>
          <p className="mt-2 text-[11.5px] text-muted-foreground">Alternar soja e milho quebra o ciclo de pragas e nematoides.</p>
        </section>
      </div>

      <div className="grid gap-4 xl:grid-cols-[minmax(0,1fr)_380px]">
        <section className="rounded-[20px] bg-card p-4 shadow-[var(--fy-shadow)]">
          <h2 className="mb-3 flex items-center gap-2 text-[16px] font-semibold text-inherit"><CalendarDays className="h-[18px] w-[18px]" />Caderno de campo <span className="ml-auto text-[12px] font-normal text-muted-foreground">{apl.length} registros{apl.some(a => a.exemplo) ? ' · inclui exemplo' : ''}</span></h2>
          <ol className="relative grid gap-2 pl-5 before:absolute before:bottom-2 before:left-[7px] before:top-2 before:w-0.5 before:bg-[var(--border)]">
            {apl.map((a, i) => (
              <motion.li key={a.id} initial={{ opacity: 0, x: 10 }} animate={{ opacity: 1, x: 0 }} transition={{ delay: i * 0.03 }} className="relative flex items-center gap-3 rounded-xl bg-muted px-3 py-2 text-[13px]">
                {(() => { const Ic = ICONE_TIPO[a.tipo]; return <Ic aria-hidden="true" className="absolute -left-[23px] h-[18px] w-[18px] rounded bg-[var(--card)] p-0.5" style={{ color: COR_TIPO[a.tipo] }} /> })()}
                <b className="w-11 tabular-nums">{dBr(a.data)}</b>
                <span className="w-24 font-semibold" style={{ color: COR_TIPO[a.tipo] }}>{a.tipo}</span>
                <span className="min-w-0 flex-1 truncate">{a.produto} · {num(a.dose, a.dose < 10 ? 2 : 0)} {a.unidade}</span>
                <span className="tabular-nums text-muted-foreground">{real(a.custoHa)}/ha</span>
              </motion.li>
            ))}
          </ol>
        </section>

        <div className="grid content-start gap-4">
          <section className="rounded-[20px] bg-card p-4 shadow-[var(--fy-shadow)]">
            <h2 className="mb-3 flex items-center gap-2 text-[16px] font-semibold text-inherit"><Plus className="h-[18px] w-[18px]" />Registrar operação</h2>
            <div className="mb-2 flex flex-wrap gap-1.5">
              {TIPOS.map(k => <button key={k} type="button" aria-pressed={nova.tipo === k} onClick={() => setNova(n => ({ ...n, tipo: k }))} className={`h-8 rounded-full px-3 text-[12.5px] font-medium ${nova.tipo === k ? 'text-white' : 'bg-muted'}`} style={nova.tipo === k ? { background: COR_TIPO[k] } : undefined}>{k}</button>)}
            </div>
            <div className="grid grid-cols-2 gap-2 text-[12.5px]">
              <input value={nova.produto} onChange={ev => setNova(n => ({ ...n, produto: ev.target.value }))} placeholder="Produto" className="col-span-2 h-10 rounded-xl bg-muted px-3 text-[14px] outline-none focus-visible:shadow-[0_0_0_2px_var(--fy-600)]" />
              <label className="grid gap-1">Dose<input type="number" step={0.05} value={nova.dose} onChange={ev => setNova(n => ({ ...n, dose: +ev.target.value || 0 }))} className="h-9 rounded-lg bg-muted px-2 text-center" /></label>
              <label className="grid gap-1">Unidade<input value={nova.unidade} onChange={ev => setNova(n => ({ ...n, unidade: ev.target.value }))} className="h-9 rounded-lg bg-muted px-2 text-center" /></label>
              <label className="grid gap-1">Data<input type="date" value={nova.data} onChange={ev => setNova(n => ({ ...n, data: ev.target.value }))} className="h-9 rounded-lg bg-muted px-2" /></label>
              <label className="grid gap-1">Custo R$/ha<input type="number" value={nova.custoHa} onChange={ev => setNova(n => ({ ...n, custoHa: +ev.target.value || 0 }))} className="h-9 rounded-lg bg-muted px-2 text-center" /></label>
            </div>
            <button type="button" onClick={salvarApl} className="fy-primary fy-focus mt-3 h-11 w-full rounded-full text-[14.5px] font-medium">Salvar no caderno</button>
          </section>

          <section className="rounded-[20px] bg-card p-4 shadow-[var(--fy-shadow)]">
            <h2 className="mb-3 flex items-center gap-2 text-[16px] font-semibold text-inherit"><Package className="h-[18px] w-[18px]" />Estoque da fazenda <span className="ml-auto rounded-md bg-[var(--fy-amber-bg)] px-2 py-0.5 text-[11px] font-semibold text-[var(--fy-amber)]">exemplo</span></h2>
            <ul className="grid gap-1.5 text-[13px]">
              {ESTOQUE_EXEMPLO.map(x => <li key={x.produto} className="flex items-center gap-2"><Package aria-hidden="true" className={`h-3.5 w-3.5 flex-none ${x.saldo <= x.minimo ? 'text-[var(--fy-rose)]' : 'text-[var(--fy-600)]'}`} /><span className="flex-1 truncate">{x.produto}</span><b className="tabular-nums">{num(x.saldo, 0)} {x.unidade}</b>{x.saldo <= x.minimo && <span className="text-[11px] font-semibold text-[var(--fy-rose)]">repor</span>}</li>)}
            </ul>
          </section>
        </div>
      </div>

      <div className="grid gap-4 xl:grid-cols-[minmax(0,1fr)_380px]">
        <section className="rounded-[20px] bg-card p-4 shadow-[var(--fy-shadow)]">
          <h2 className="mb-1 flex items-center gap-2 text-[16px] font-semibold text-inherit"><Upload className="h-[18px] w-[18px]" />Mapa de colheita</h2>
          <p className="mb-3 text-[12.5px] text-muted-foreground">Importe o arquivo da colhedora (Shapefile .zip de pontos ou GeoJSON) com a produtividade num atributo.</p>
          <input ref={arq} type="file" accept=".zip,.geojson,.json" hidden onChange={ev => { const f = ev.target.files?.[0]; if (f) importa(f); ev.target.value = '' }} />
          {colheita?.url ? (
            <div className="relative h-[340px] overflow-hidden rounded-2xl">
              <Mapa data={DATA_ATUAL} camada="rgb" talhoes={[t]} sel={t.id} extra="solo" soloUrl={colheita.url} enquadrar={t.contorno} inicio={t.contorno} margem={30} rotulo="Mapa de colheita" />
              <div className="absolute bottom-3 left-3 z-[5] rounded-xl bg-[rgb(255_255_255/0.95)] px-3 py-2 text-[12px] shadow-[var(--fy-shadow)]"><b className="block">Produtividade · {colheita.campo}</b>média {num(media, 1)} · {colheita.pontos.length} pontos</div>
            </div>
          ) : <button type="button" onClick={() => arq.current?.click()} className="grid h-[180px] w-full place-items-center rounded-2xl border-2 border-dashed border-[var(--border)] text-[14px] text-muted-foreground hover:border-[var(--fy-400)]"><span className="grid justify-items-center gap-2"><Upload className="h-7 w-7" />Escolher arquivo da colhedora</span></button>}
          {erro && <p className="mt-2 text-[13px] font-medium text-[var(--fy-rose)]">{erro}</p>}
        </section>

        <section className="fy-swirl rounded-[20px] p-4 shadow-[var(--fy-shadow)]">
          <h2 className="mb-1 flex items-center gap-2 text-[16px] font-semibold text-inherit"><Tractor className="h-[18px] w-[18px]" />John Deere Operations Center</h2>
          <p className="mb-3 text-[12.5px] text-[#cfe3d6]">Traz plantio, aplicação e colheita direto das máquinas. Nesta versão é uma simulação.</p>
          {e.johnDeere ? <>
            <ul className="grid gap-1.5 text-[13px]">
              {[['Plantadeira 1725C', 'plantio registrado', 'há 3 dias'], ['Pulverizador R4045', 'fungicida aplicado', 'ontem'], ['Colhedora S780', 'aguardando safra', '']].map(([m, o, q]) => <li key={m} className="flex items-center gap-2 rounded-xl bg-white/10 px-3 py-2"><Tractor aria-hidden="true" className="h-3.5 w-3.5 flex-none text-[#8fd19e]" /><b className="flex-1">{m}</b><span className="text-[#cfe3d6]">{o}{q && ' · ' + q}</span></li>)}
            </ul>
            <button type="button" onClick={() => muda(() => ({ johnDeere: false }))} className="mt-3 h-10 w-full rounded-full bg-white/15 text-[13.5px] font-medium">Desconectar (simulação)</button>
          </> : <button type="button" onClick={() => { muda(() => ({ johnDeere: true })); aviso('Conectado ao Operations Center (simulação)') }} className="inline-flex h-11 w-full items-center justify-center gap-2 rounded-full bg-[#f1f8f3] text-[14px] font-semibold text-[var(--fy-950)]"><Link2 className="h-4 w-4" />Conectar (simulação)</button>}
          <p className="mt-3 text-[11.5px] text-[#b9d4c3]">{area(t.ha, u)} · {t.cult}</p>
        </section>
      </div>
    </div>
  )
}
