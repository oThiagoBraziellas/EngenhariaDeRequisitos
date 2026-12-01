import { useEffect, useState } from 'react'
import { motion } from 'motion/react'
import { ArrowUpRight, CalendarCheck } from 'lucide-react'
import { CATEGORIAS, CLIMA, type Alerta, type Talhao } from '../../lib/dados'
import { balancoHidrico, kcDaFase, riscoPragas } from '../../lib/analise'
import { usePrevisao } from '../../lib/previsao'
import { vai } from '../../lib/rotas'
import { mediaIndice, passagens } from '../../lib/indices'
import { DATA_ATUAL, ddmm } from '../../lib/dados'

interface Tarefa { t: string; por: string; cor: string; ir: string; peso: number }
const SEM = ['domingo', 'segunda', 'terça', 'quarta', 'quinta', 'sexta', 'sábado']

/** Lista priorizada da semana: junta alertas, risco de pragas, água e janela de aplicação. */
export function Afazeres({ t, alertas }: { t: Talhao; alertas: Alerta[] }) {
  const prev = usePrevisao(t.centro[1], t.centro[0])
  const bal = balancoHidrico(CLIMA, t.centro[1], kcDaFase(t.cult, 'Pleno vigor'))
  const riscos = riscoPragas(t.cult, CLIMA, 'Pleno vigor').filter(r => r.risco >= 0.5)
  const base = 'talhao/' + t.id
  // alertas automáticos pelas imagens reais: queda de NDVI entre as duas últimas passagens e água baixa na planta (NDWI)
  const [auto, setAuto] = useState<Tarefa[]>([])
  useEffect(() => {
    let v = true
    passagens().then(async ps => {
      const ds = ps.filter(p => p.safra === '2526' && p.d <= DATA_ATUAL).map(p => p.d).slice(-2)
      if (ds.length < 2) return
      const [a, b] = await Promise.all(ds.map(d => mediaIndice(t.pct, d, 'ndvi'))), w = await mediaIndice(t.pct, ds[1], 'ndwi')
      const out: Tarefa[] = []
      if (b - a < -0.08) out.push({ t: 'Queda brusca de vigor', por: `NDVI caiu de ${a.toFixed(2).replace('.', ',')} para ${b.toFixed(2).replace('.', ',')} entre ${ddmm(ds[0])} e ${ddmm(ds[1])}`, cor: '#c23b3b', ir: base + '/mapas', peso: 90 })
      if (w < 0.05 && b > 0.4) out.push({ t: 'Pouca água na planta', por: `NDWI de ${w.toFixed(2).replace('.', ',')} em ${ddmm(ds[1])} com a lavoura de pé`, cor: CATEGORIAS.agua.cor, ir: base + '/agua', peso: 70 })
      if (v) setAuto(out)
    }).catch(() => {})
    return () => { v = false }
  }, [t, base])
  const tarefas: Tarefa[] = [
    ...alertas.map(a => ({ t: `Inspecionar ${a.tipo.toLowerCase()}`, por: `${CATEGORIAS[a.cat].nome}, ${a.conf}% de confiança: ${a.acao.toLowerCase()}`, cor: CATEGORIAS[a.cat].cor, ir: base + '/pragas', peso: a.pri === 'alta' ? 100 : a.pri === 'média' ? 60 : 20 })),
    ...riscos.map(r => ({ t: `Monitorar ${r.nome.toLowerCase()}`, por: `${r.motivo}; ${r.olhar}`, cor: r.tipo === 'Praga' ? CATEGORIAS.praga.cor : CATEGORIAS.doenca.cor, ir: base + '/pragas', peso: 50 + r.risco * 40 })),
    ...(bal.indice >= 0.15 ? [{ t: 'Acompanhar falta de água', por: `${bal.status.toLowerCase()}: saldo de ${Math.round(bal.saldo)} mm em 14 dias`, cor: CATEGORIAS.agua.cor, ir: base + '/agua', peso: 40 + bal.indice * 50 }] : []),
  ]
  if (prev && prev !== 'erro') {
    const bom = prev.slice(1).find(d => d.horasBoas >= 4)
    if (bom) tarefas.push({ t: `Melhor dia para aplicar: ${SEM[new Date(bom.d + 'T12:00').getDay()]}`, por: `${bom.horasBoas} horas boas a partir das ${bom.melhor} (previsão atual)`, cor: '#1a9850', ir: base + '/agua', peso: 45 })
  }
  tarefas.push(...auto)
  tarefas.sort((a, b) => b.peso - a.peso)

  return (
    <section className="rounded-[20px] bg-card p-4 shadow-[var(--fy-shadow)]">
      <h2 className="mb-3 flex items-center gap-2 text-[16px] font-semibold text-inherit"><CalendarCheck className="h-[18px] w-[18px]" />O que fazer esta semana</h2>
      {tarefas.length ? <ol className="grid gap-2">
        {tarefas.slice(0, 6).map((x, i) => (
          <motion.li key={x.t} initial={{ opacity: 0, x: 10 }} animate={{ opacity: 1, x: 0 }} transition={{ delay: 0.1 + i * 0.05 }}>
            <button type="button" onClick={() => vai(x.ir)} className="flex w-full items-start gap-3 rounded-2xl bg-muted p-3 text-left transition-colors hover:bg-[var(--fy-soft)]">
              <span className="mt-0.5 grid h-6 w-6 flex-none place-items-center rounded-full text-[12px] font-bold text-white" style={{ background: x.cor }}>{i + 1}</span>
              <span className="min-w-0 flex-1"><b className="block text-[14px] font-semibold">{x.t}</b><span className="text-[12.5px] text-muted-foreground">{x.por}</span></span>
              <ArrowUpRight className="h-4 w-4 flex-none text-muted-foreground" />
            </button>
          </motion.li>
        ))}
      </ol> : <p className="text-[13.5px] text-muted-foreground">Nada urgente neste talhão.</p>}
    </section>
  )
}
