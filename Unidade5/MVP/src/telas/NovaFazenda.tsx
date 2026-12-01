import { useState, type FormEvent } from 'react'
import { motion } from 'motion/react'
import { Mapa } from '../comp/Mapa'
import { EASE, aviso } from '../comp/Pecas'
import { Icone } from '../comp/Icone'
import { DATA_ATUAL } from '../lib/dados'
import { fazendas, muda, novoId, useEstado } from '../lib/estado'
import { type LngLat } from '../lib/geo'
import { vai } from '../lib/rotas'

interface Lugar { nome: string; mun: string; caixa: LngLat[] }

export function NovaFazenda() {
  const e = useEstado()
  const [q, setQ] = useState('Cristalina, Goiás')
  const [lugares, setLugares] = useState<Lugar[] | null>(null)
  const [foco, setFoco] = useState<LngLat[]>(fazendas(e).map(f => f.centro))
  const [mun, setMun] = useState('')
  const [pino, setPino] = useState<LngLat | null>(null)
  const [nome, setNome] = useState('Fazenda São João')
  const [erro, setErro] = useState('')
  const passo = !pino ? (lugares === null && !mun ? 1 : 2) : 3

  const buscar = async (ev: FormEvent) => {
    ev.preventDefault()
    if (q.trim().length < 3) return
    try {
      const r = await fetch('https://nominatim.openstreetmap.org/search?format=json&countrycodes=br&limit=5&accept-language=pt-BR&addressdetails=1&q=' + encodeURIComponent(q.trim()))
      if (!r.ok) throw new Error(String(r.status))
      const j = await r.json() as { display_name: string; boundingbox: string[]; address?: { city?: string; town?: string; village?: string; municipality?: string; state?: string } }[]
      setLugares(j.map(x => ({
        nome: x.display_name.split(',').slice(0, 3).join(','),
        mun: [x.address?.city || x.address?.town || x.address?.village || x.address?.municipality, x.address?.state].filter(Boolean).join(', '),
        caixa: [[+x.boundingbox[2], +x.boundingbox[0]], [+x.boundingbox[3], +x.boundingbox[1]]],
      })))
    } catch { setLugares([]); aviso('Busca indisponível agora') }
  }
  const gps = () => navigator.geolocation?.getCurrentPosition(p => { const ll: LngLat = [p.coords.longitude, p.coords.latitude]; setFoco([[ll[0] - 0.02, ll[1] - 0.02], [ll[0] + 0.02, ll[1] + 0.02]]); setPino(ll); setLugares(null) },
    () => aviso('Sem permissão para usar a localização'), { enableHighAccuracy: true, timeout: 8000 })
  const salvar = (ev: FormEvent) => {
    ev.preventDefault()
    if (!pino) return setErro('Toque no mapa onde fica a fazenda.')
    if (!nome.trim()) return setErro('Dê um nome para a fazenda.')
    const id = novoId('F')
    muda(x => ({ fazendasProprias: [...x.fazendasProprias, { id, nome: nome.trim(), mun: mun || 'Sem município', centro: pino, propria: true }], fazenda: id }))
    aviso(nome.trim() + ' criada')
    vai('desenhar/' + id)
  }

  return (
    <div className="tela-mapa">
      <Mapa data={DATA_ATUAL} camada="rgb" livre enquadrar={foco} inicio={foco} onClique={p => { setPino(p); setErro(''); setFoco([[p[0] - 0.012, p[1] - 0.009], [p[0] + 0.012, p[1] + 0.009]]) }}
        pinos={pino ? [{ id: 'novo', pos: pino, nome: nome || 'Nova fazenda', sub: mun || 'Sede', alertas: 0, cor: 'var(--verde)' }] : []}
        margem={innerWidth > 860 ? { top: 60, bottom: 60, left: 470, right: 60 } : { top: 60, bottom: Math.round(innerHeight * 0.5), left: 30, right: 30 }} rotulo="Mapa para marcar a fazenda" />
      <motion.aside className="painel-mapa" initial={{ opacity: 0, x: -24 }} animate={{ opacity: 1, x: 0 }} transition={{ duration: 0.4, ease: EASE }}>
        <div className="painel-corpo">
          <a className="voltar" href="#/fazendas"><Icone n="voltar" c="p" />Fazendas</a>
          <h1>Nova fazenda</h1>
          <ol className="passos-mini">
            {['Buscar o local', 'Marcar no mapa', 'Dar um nome'].map((s, i) => <li key={s} className={passo > i + 1 ? 'ok' : passo === i + 1 ? 'agora' : ''}><b>{passo > i + 1 ? <Icone n="check" c="p" /> : i + 1}</b>{s}</li>)}
          </ol>
          <form className="busca" onSubmit={buscar} role="search">
            <Icone n="alvo" c="p" />
            <input value={q} onChange={ev => setQ(ev.target.value)} placeholder="Município ou endereço" aria-label="Buscar município ou endereço" autoFocus />
            <button type="button" className="bt-ic" onClick={gps} aria-label="Usar minha localização"><Icone n="bussola" /></button>
          </form>
          {lugares && (
            <ul className="lugares">
              {lugares.map((l, i) => <li key={i}><button onClick={() => { setFoco(l.caixa); setMun(l.mun); setLugares(null) }}><Icone n="mapa" c="p" />{l.nome}</button></li>)}
              {!lugares.length && <li className="sub">Nada encontrado</li>}
            </ul>
          )}
          <form onSubmit={salvar} className="form-faz">
            <label className="rot" htmlFor="nome-f">Nome</label>
            <input id="nome-f" className="campo" value={nome} onChange={ev => setNome(ev.target.value)} placeholder="Fazenda São João" maxLength={40} />
            {erro && <p className="erro" role="alert">{erro}</p>}
            <button className="bt bt-p largo" disabled={!pino || !nome.trim()}>Criar fazenda</button>
          </form>
        </div>
      </motion.aside>
    </div>
  )
}
