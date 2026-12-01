import { useState } from 'react'
import { motion } from 'motion/react'
import { Mapa } from '../comp/Mapa'
import { Curva, Datas, EASE, NdviChip } from '../comp/Pecas'
import { Icone } from '../comp/Icone'
import { ALERTAS, DATAS, DATA_ATUAL, SERIE, area, type Talhao } from '../lib/dados'
import { achaFazenda, achaTalhao, useEstado, useNdvi, useSerie, type Estado } from '../lib/estado'

export function Comparar({ ids }: { ids: string[] }) {
  const e = useEstado()
  const ts = ids.map(id => achaTalhao(e, id)).filter((t): t is Talhao => !!t).slice(0, 3)
  const [data, setData] = useState(DATA_ATUAL)
  const s0 = useSerie(ts[0], DATAS, SERIE), s1 = useSerie(ts[1], DATAS, SERIE), s2 = useSerie(ts[2], DATAS, SERIE)
  const series = [s0, s1, s2].map((s, i) => s && ts[i] ? { nome: ts[i].nome, pts: s } : null).filter((x): x is { nome: string; pts: { d: string; v: number }[] } => !!x)
  if (ts.length < 2) return <div className="pagina"><p className="sub">Escolha 2 ou 3 talhões no mapa. <a href="#/fazendas">Voltar</a></p></div>
  const faz = ts[0].faz

  return (
    <div className="pagina comparar">
      <a className="voltar" href={'#/fazenda/' + faz}><Icone n="voltar" c="p" />{achaFazenda(e, faz)?.nome}</a>
      <h1>Comparar talhões</h1>
      <section className="cartao">
        <h2>Vigor na safra</h2>
        {series.length === ts.length ? <Curva series={series} /> : <div className="esqueleto" style={{ height: 220 }} />}
      </section>
      <div className={'mapas-comp n' + ts.length}>
        {ts.map((t, i) => <MapaComp key={t.id} t={t} i={i} data={data} e={e} />)}
      </div>
      <Datas data={data} onData={setData} />
      <section className="cartao">
        <h2>Números</h2>
        <div className="tabela-rolagem">
          <table className="tabela">
            <thead><tr><th>Talhão</th><th>Cultura</th><th>Área</th><th>NDVI</th><th>Abaixo de 0,6</th><th>Alertas</th></tr></thead>
            <tbody>{ts.map((t, i) => <Linha key={t.id} t={t} i={i} data={data} e={e} />)}</tbody>
          </table>
        </div>
      </section>
    </div>
  )
}

function MapaComp({ t, i, data, e }: { t: Talhao; i: number; data: string; e: Estado }) {
  const m = useNdvi(t, data)
  const cena = !!achaFazenda(e, t.faz)?.cena
  return (
    <motion.figure initial={{ opacity: 0, y: 14 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: i * 0.08, duration: 0.35, ease: EASE }}>
      <div className="mapa-mini">
        <Mapa data={data} camada="ndvi" livre={!cena} talhoes={[t]} sel={t.id} ndviPorTalhao={!cena && m ? { [t.id]: m.media } : undefined}
          enquadrar={t.contorno} inicio={t.contorno} margem={24} interativo={false} rotulo={'NDVI do ' + t.nome} />
      </div>
      <figcaption><i className={'s' + i} /><b>{t.nome}</b><NdviChip v={m?.media} /></figcaption>
    </motion.figure>
  )
}

function Linha({ t, i, data, e }: { t: Talhao; i: number; data: string; e: Estado }) {
  const m = useNdvi(t, data)
  return (
    <tr>
      <td><i className={'pt s' + i} />{t.nome}</td><td>{t.cult}</td><td className="n">{area(t.ha, e.unidade)}</td>
      <td><NdviChip v={m?.media} /></td><td className="n">{m ? Math.round(m.baixo * 100) + '%' : '-'}</td>
      <td className="n">{ALERTAS.filter(a => a.t === t.id).length}</td>
    </tr>
  )
}
