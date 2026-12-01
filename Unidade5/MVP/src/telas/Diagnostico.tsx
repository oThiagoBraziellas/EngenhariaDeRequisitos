import { motion } from 'motion/react'
import { Bug, CloudRain, Droplets, Layers, Mountain, Sprout, Thermometer, Wheat } from 'lucide-react'
import type { ReactNode } from 'react'
import { CLIMA, area, corNdvi, num, type Talhao, type Unidade, PERIODO_CLIMA, FAZENDAS } from '../lib/dados'
import { COR_ZONA, balancoHidrico, classeDecliv, corEstresse, grausDia, kcDaFase, nivelRisco, produtividade, rgb, riscoPragas, type Grade, type Relevo } from '../lib/analise'

const E_OUT = [0.22, 1, 0.36, 1] as const
const corNivel = (r: number) => r >= 0.66 ? 'var(--fy-rose)' : r >= 0.33 ? 'var(--fy-amber)' : 'var(--fy-600)'
const fundoNivel = (r: number) => r >= 0.66 ? 'bg-[var(--fy-rose-bg)] text-[var(--fy-rose)]' : r >= 0.33 ? 'bg-[var(--fy-amber-bg)] text-[var(--fy-amber)]' : 'bg-[var(--fy-soft)] text-[var(--fy-text)]'

function Cartao({ titulo, ic: Ic, nota, children, className = '', i = 0 }: { titulo: string; ic: typeof Bug; nota?: string; children: ReactNode; className?: string; i?: number }) {
  return (
    <motion.section initial={{ opacity: 0, y: 24 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.6, ease: E_OUT, delay: 0.1 + i * 0.06 }}
      aria-label={titulo} className={`min-w-0 rounded-[20px] bg-card p-5 shadow-[var(--fy-shadow)] ${className}`}>
      <div className="flex items-center gap-2.5">
        <span className="grid h-9 w-9 flex-none place-items-center rounded-xl bg-[var(--fy-soft)] text-[var(--fy-text)]"><Ic className="h-[18px] w-[18px]" /></span>
        <h2 className="mb-0 flex-1 text-[17px] font-semibold tracking-[-0.02em] text-inherit">{titulo}</h2>
        {nota && <span className="rounded-md bg-muted px-2 py-0.5 text-[11px] font-medium text-muted-foreground">{nota}</span>}
      </div>
      {children}
    </motion.section>
  )
}

const Num = ({ k, v, sub }: { k: string; v: string; sub?: string }) => (
  <div className="rounded-xl bg-muted px-3 py-2.5"><p className="text-[12px] text-muted-foreground">{k}</p><p className="text-[18px] font-semibold tracking-[-0.02em] tabular-nums">{v}</p>{sub && <p className="text-[11.5px] text-muted-foreground">{sub}</p>}</div>
)

export function Diagnostico({ t, g, rel, fase, u, ndviPico }: { t: Talhao; g: Grade | null; rel: Relevo | null | 'erro'; fase: string; u: Unidade; ndviPico?: number }) {
  const pragas = riscoPragas(t.cult, CLIMA, fase)
  const bal = balancoHidrico(CLIMA, t.centro[1], kcDaFase(t.cult, fase))
  const gd = grausDia(CLIMA, 10)
  const maxD = Math.max(...bal.dias.map(d => Math.max(d.chuva, d.etc)), 1)
  const prod = ndviPico != null ? produtividade(t.cult, ndviPico) : null
  const estresseIdx = g ? Math.min(1, g.estresse * 0.6 + bal.indice * 0.4) : bal.indice
  const z = g?.zonas

  return (
    <div className="mt-4 grid gap-4 md:grid-cols-2 xl:grid-cols-3">
      <Cartao titulo="Zonas de manejo" ic={Layers} nota="Sentinel-2" i={0}>
        {g && z ? <>
          <div className="mt-4 flex h-4 overflow-hidden rounded-full">
            {(['alta', 'media', 'baixa'] as const).map((k, i) => <motion.span key={k} initial={{ width: 0 }} animate={{ width: `${z[k] * 100}%` }} transition={{ duration: 0.9, ease: E_OUT, delay: 0.3 + i * 0.1 }} style={{ background: rgb(COR_ZONA[k]) }} />)}
          </div>
          <ul className="mt-4 grid gap-2.5 text-[13.5px]">
            {([['alta', 'Vigor alto', `NDVI acima de ${num(g.corte[1])}`], ['media', 'Vigor médio', `${num(g.corte[0])} a ${num(g.corte[1])}`], ['baixa', 'Vigor baixo', `abaixo de ${num(g.corte[0])}`]] as const).map(([k, n, d]) => (
              <li key={k} className="flex items-center gap-3">
                <span className="h-3.5 w-3.5 flex-none rounded" style={{ background: rgb(COR_ZONA[k]) }} />
                <span className="flex-1"><b className="font-semibold">{n}</b> <span className="text-muted-foreground">· {d}</span></span>
                <span className="tabular-nums font-semibold">{area(z[k] * t.ha, u)}</span>
              </li>
            ))}
          </ul>
          <p className="mt-3 text-[12.5px] text-muted-foreground">Use as zonas para adubar e semear em taxa variável e para começar a inspeção pela zona baixa.</p>
        </> : <p className="mt-4 text-[13.5px] text-muted-foreground">Precisa das cenas de satélite deste talhão.</p>}
      </Cartao>

      <Cartao titulo="Estresse hídrico" ic={Droplets} nota="estimado" i={1}>
        <div className="mt-4 flex items-center gap-4">
          <div className="relative grid h-20 w-20 flex-none place-items-center rounded-full" style={{ background: `conic-gradient(${corEstresse(estresseIdx)} ${estresseIdx * 360}deg, var(--muted) 0)` }}>
            <span className="grid h-14 w-14 place-items-center rounded-full bg-card text-[17px] font-semibold tabular-nums">{Math.round(estresseIdx * 100)}</span>
          </div>
          <div>
            <p className="text-[17px] font-semibold" style={{ color: corEstresse(estresseIdx) }}>{bal.status}</p>
            <p className="text-[13px] text-muted-foreground">Chuva {num(bal.chuva, 0)} mm · consumo da {t.cult.toLowerCase()} {num(bal.etc, 0)} mm</p>
            <p className="text-[13px] text-muted-foreground">Saldo de <b className={bal.saldo < 0 ? 'text-[var(--fy-rose)]' : 'text-[var(--fy-text)]'}>{bal.saldo > 0 ? '+' : ''}{num(bal.saldo, 0)} mm</b> em 14 dias</p>
          </div>
        </div>
        <div className="mt-4 flex h-[70px] items-end gap-[3px]" role="img" aria-label="Chuva diária contra o consumo de água da cultura">
          {bal.dias.map((d, i) => (
            <div key={d.d} className="relative flex h-full flex-1 items-end" title={`${d.d.slice(8)}/${d.d.slice(5, 7)}: chuva ${num(d.chuva, 1)} mm, consumo ${num(d.etc, 1)} mm`}>
              <motion.span initial={{ scaleY: 0 }} animate={{ scaleY: 1 }} transition={{ duration: 0.6, ease: E_OUT, delay: 0.4 + i * 0.03 }} className="w-full origin-bottom rounded-t-[3px] bg-[#4575b4]" style={{ height: `${(d.chuva / maxD) * 100}%` }} />
              <span className="absolute inset-x-0 h-[2px] bg-[#d73027]" style={{ bottom: `${(d.etc / maxD) * 100}%` }} />
            </div>
          ))}
        </div>
        <p className="mt-2 flex flex-wrap gap-x-4 text-[12px] text-muted-foreground"><span className="inline-flex items-center gap-1.5"><i className="h-2.5 w-2.5 rounded-sm bg-[#4575b4]" />chuva</span><span className="inline-flex items-center gap-1.5"><i className="h-[2px] w-3 bg-[#d73027]" />consumo da cultura</span>{g && <span>{Math.round(g.estresseArea * 100)}% da área com sinal de estresse no mapa</span>}</p>
      </Cartao>

      <Cartao titulo="Relevo" ic={Mountain} nota="Terrain Tiles" i={2}>
        {rel && rel !== 'erro' ? <>
          <div className="mt-4 grid grid-cols-2 gap-2">
            <Num k="Altitude" v={`${num(rel.min, 0)} a ${num(rel.max, 0)} m`} sub={`média ${num(rel.media, 0)} m`} />
            <Num k="Desnível" v={`${num(rel.max - rel.min, 0)} m`} />
            <Num k="Declividade média" v={`${num(rel.dec, 1)}%`} sub={classeDecliv(rel.dec)} />
            <Num k="Declividade máxima" v={`${num(rel.decMax, 1)}%`} sub={classeDecliv(rel.decMax)} />
          </div>
          <p className="mt-3 text-[12.5px] text-muted-foreground">{rel.decMax >= 8 ? 'Há trechos ondulados: cuidado com erosão e plantio em nível.' : 'Terreno favorável à mecanização; a água tende a acumular nas partes baixas.'} Veja a camada Relevo no mapa.</p>
        </> : rel === 'erro' ? <p className="mt-4 text-[13.5px] text-muted-foreground">Relevo indisponível (sem internet).</p> : <div className="esqueleto mt-4 h-[140px]" />}
      </Cartao>

      <Cartao titulo="Pragas e doenças" ic={Bug} nota="risco pelo clima" className="md:col-span-2" i={3}>
        <ul className="mt-4 grid gap-3 sm:grid-cols-2">
          {pragas.map((p, i) => (
            <motion.li key={p.nome} initial={{ opacity: 0, x: 12 }} animate={{ opacity: 1, x: 0 }} transition={{ delay: 0.4 + i * 0.06 }} className="rounded-2xl bg-muted p-3.5">
              <div className="flex items-center gap-2">
                <b className="flex-1 font-semibold">{p.nome}</b>
                <span className="text-[11px] text-muted-foreground">{p.tipo}</span>
                <span className={`rounded-md px-2 py-0.5 text-[11.5px] font-semibold ${fundoNivel(p.risco)}`}>{nivelRisco(p.risco)}</span>
              </div>
              <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-card"><motion.div className="h-full origin-left rounded-full" style={{ background: corNivel(p.risco) }} initial={{ scaleX: 0 }} animate={{ scaleX: p.risco }} transition={{ duration: 0.8, ease: E_OUT, delay: 0.5 + i * 0.06 }} /></div>
              <p className="mt-2 text-[12.5px] text-muted-foreground">Por quê: {p.motivo}.</p>
              <p className="text-[12.5px]">No campo: {p.olhar}.</p>
            </motion.li>
          ))}
        </ul>
      </Cartao>

      <Cartao titulo="Distribuição do vigor" ic={Sprout} nota="células de 20 m" i={4}>
        {g ? <>
          <div className="mt-4 flex h-[110px] items-end gap-1" role="img" aria-label="Histograma de NDVI do talhão">
            {g.hist.map((h, i) => (
              <div key={i} className="flex h-full flex-1 flex-col justify-end" title={`NDVI ${num(0.3 + i * 0.035)} a ${num(0.3 + (i + 1) * 0.035)}: ${Math.round(h * 100)}%`}>
                <motion.span initial={{ scaleY: 0 }} animate={{ scaleY: 1 }} transition={{ duration: 0.7, ease: E_OUT, delay: 0.3 + i * 0.04 }} className="origin-bottom rounded-t-[4px]" style={{ height: `${Math.max(h > 0 ? 3 : 0, (h / Math.max(...g.hist)) * 100)}%`, background: corNdvi(0.3 + i * 0.035 + 0.017) }} />
              </div>
            ))}
          </div>
          <div className="mt-1 flex justify-between text-[11px] text-muted-foreground"><span>0,3</span><span>0,65</span><span>1</span></div>
          <div className="mt-3 grid grid-cols-3 gap-2"><Num k="10% piores" v={num(g.p10)} /><Num k="Mediana" v={num(g.p50)} /><Num k="10% melhores" v={num(g.p90)} /></div>
        </> : <p className="mt-4 text-[13.5px] text-muted-foreground">Precisa das cenas de satélite deste talhão.</p>}
      </Cartao>

      <Cartao titulo="Clima e safra" ic={Thermometer} i={5}>
        <div className="mt-4 grid grid-cols-2 gap-2">
          <Num k="Fase" v={fase} />
          <Num k="Graus-dia (14 dias)" v={`${num(gd, 0)} °C·d`} sub="base 10 °C" />
          <Num k="Chuva" v={`${num(bal.chuva, 0)} mm`} sub={`${CLIMA.filter(c => c.chuva >= 1).length} dias com chuva`} />
          <Num k="Umidade média" v={`${num(CLIMA.reduce((s, c) => s + c.ur, 0) / CLIMA.length, 0)}%`} />
        </div>
        <p className="mt-3 flex items-center gap-1.5 text-[12.5px] text-muted-foreground"><CloudRain className="h-4 w-4" />{FAZENDAS[0].mun}, {PERIODO_CLIMA} · Open-Meteo</p>
      </Cartao>

      <Cartao titulo="Produtividade estimada" ic={Wheat} nota="estimativa" i={6}>
        {prod != null ? <>
          <p className="mt-4 text-[40px] font-semibold leading-none tracking-[-0.04em] tabular-nums">{num(prod, 0)}<span className="ml-1.5 text-[16px] font-medium text-muted-foreground">sc/ha</span></p>
          <p className="mt-1 text-[13.5px] text-muted-foreground">≈ {num((prod * t.ha) / 1000, 1)} mil sacas em {area(t.ha, u)}</p>
          <p className="mt-3 text-[12.5px] text-muted-foreground">Pela relação entre o NDVI de pico ({num(ndviPico!)}) e a produtividade média da {t.cult.toLowerCase()} na região. Serve para comparar talhões, não para fechar venda.</p>
        </> : <div className="esqueleto mt-4 h-[90px]" />}
      </Cartao>
    </div>
  )
}
