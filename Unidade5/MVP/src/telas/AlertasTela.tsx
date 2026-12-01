import { useMemo } from 'react'
import { Mapa } from '../comp/Mapa'
import { AlertaItem } from '../comp/Pecas'
import { Icone } from '../comp/Icone'
import { CLIMA, DATA_ATUAL, diasUmidos, num, pinoDoAlerta, posAlerta } from '../lib/dados'
import { achaFazenda, achaTalhao, inspDoAlerta, useAlertas, useEstado, useRotaOrdenada, useTalhoes } from '../lib/estado'
import { vai } from '../lib/rotas'

export function AlertasTela({ sel }: { sel?: string }) {
  const e = useEstado()
  const f = achaFazenda(e, e.fazenda)
  const ts = useTalhoes(e, e.fazenda)
  const todos = useAlertas(e, e.fazenda)
  const r = useRotaOrdenada(e, e.fazenda)
  const detect = todos.filter(a => !a.clima), riscos = todos.filter(a => a.clima)
  const tal = (id: string) => achaTalhao(e, id)
  const grupos = useMemo(() => {
    const g = new Map<string, typeof detect>()
    detect.forEach(a => g.set(a.t, [...(g.get(a.t) || []), a]))
    return [...g.entries()]
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [todos])
  const atual = todos.find(a => a.id === sel)
  const pos = useMemo(() => detect.map(a => pinoDoAlerta(a, tal)), [todos]) // eslint-disable-line react-hooks/exhaustive-deps
  const enquadrar = useMemo(() => atual ? [posAlerta(atual, tal)] : ts.flatMap(t => t.contorno), [atual, ts]) // eslint-disable-line react-hooks/exhaustive-deps
  if (!f) return <div className="pagina"><p className="sub">Escolha uma fazenda. <a href="#/fazendas">Fazendas</a></p></div>
  const inspecionar = (aid: string) => { const i = r.findIndex(p => p.a.id === aid); vai(i >= 0 ? 'navegar/' + i : 'campo') }
  const item = (a: (typeof todos)[number]) => {
    const q = inspDoAlerta(e, a.id)
    return <AlertaItem key={a.id} a={a} t={tal(a.t)} u={e.unidade} ativo={a.id === sel}
      onVer={() => vai(a.id === sel ? 'alertas' : 'alertas/' + a.id)} onInspecionar={() => inspecionar(a.id)}
      feito={q ? (q.confirmada ? 'Confirmado' : 'Descartado') : undefined} />
  }

  return (
    <div className="tela-alertas">
      <div className="alertas-mapa">
        <Mapa data={DATA_ATUAL} camada="rgb" livre talhoes={ts} manchas={pos} sel={atual?.t} onTalhao={id => vai('talhao/' + id + '/pragas')}
          enquadrar={enquadrar} inicio={ts.flatMap(t => t.contorno)} margem={40} rotulo="Mapa dos alertas" />
      </div>
      <section className="alertas-lado">
        <h1>Alertas</h1>
        <p className="sub">{f.nome} · {todos.length} abertos</p>
        {!todos.length && <div className="vazio"><Icone n="check" /><b>Nenhum alerta</b></div>}
        {grupos.map(([tid, as]) => (
          <div key={tid} className="grupo-alertas">
            <h2><a href={'#/talhao/' + tid}>{tal(tid)?.nome}</a></h2>
            <ul className="lista-alertas">{as.map(item)}</ul>
          </div>
        ))}
        {riscos.length > 0 && (
          <div className="grupo-alertas risco">
            <h2>Risco pelo clima</h2>
            {f.cena && (
              <div className="barras" role="img" aria-label={`Umidade diária: ${diasUmidos} de 14 dias com 88% ou mais`}>
                {CLIMA.map(c => <div key={c.d}><i style={{ height: `${(c.ur - 60) * 1.8}px` }} className={c.ur >= 88 ? 'u' : ''} /><span>{c.d.slice(8)}</span></div>)}
              </div>
            )}
            {f.cena && <p className="sub">{diasUmidos} de 14 dias úmidos · {num(CLIMA.reduce((s, c) => s + c.chuva, 0), 0)} mm</p>}
            <ul className="lista-alertas">{riscos.map(item)}</ul>
          </div>
        )}
      </section>
    </div>
  )
}
