import { useEffect, useMemo, useRef, useState } from 'react'
import { AnimatePresence, motion } from 'motion/react'
import { Mapa } from '../comp/Mapa'
import { EASE, Pri, aviso } from '../comp/Pecas'
import { Icone } from '../comp/Icone'
import { ALERTAS, DATA_ATUAL, FOTO_EXEMPLO, km } from '../lib/dados'
import { achaFazenda, inspDoAlerta, minutos, muda, novoId, retornoCampo, sedeDa, totalM, useEstado, useOnline, useRotaOrdenada, useTalhoes, type Estado } from '../lib/estado'
import { aoLongo, distM, rumo, type LngLat } from '../lib/geo'
import { vai } from '../lib/rotas'

const semFazenda = <div className="pagina"><p className="sub">Escolha uma fazenda. <a href="#/fazendas">Fazendas</a></p></div>

/* ---------------- Rota com todos os alertas (UC01, RF10) ---------------- */
export function RotaTela() {
  const e = useEstado()
  const f = achaFazenda(e, e.fazenda)
  const ts = useTalhoes(e, e.fazenda)
  const r = useRotaOrdenada(e, e.fazenda)
  const sede = sedeDa(e, e.fazenda)
  const rotaMapa = useMemo(() => ({ sede, paradas: r.map(p => ({ pos: p.pos, pri: p.a.pri, feita: !!inspDoAlerta(e, p.a.id) })) }), [r, e, sede])
  if (!f) return semFazenda
  const nomeT = (id: string) => ts.find(t => t.id === id)?.nome
  const aberto = r.findIndex(p => !inspDoAlerta(e, p.a.id))
  const feitas = r.length - r.filter(p => !inspDoAlerta(e, p.a.id)).length

  return (
    <div className="tela-rota">
      <div className="rota-mapa"><Mapa data={DATA_ATUAL} camada="rgb" livre talhoes={ts} rota={rotaMapa} enquadrar={[sede, ...ts.flatMap(t => t.contorno)]} inicio={ts.flatMap(t => t.contorno)} margem={50} rotulo="Mapa com a rota" /></div>
      <section className="rota-lado">
        <h1>Campo</h1>
        <p className="sub">{f.nome} · rota com todos os alertas</p>
        <dl className="numeros">
          <div><dt>Pontos</dt><dd>{feitas}/{r.length}</dd></div>
          <div><dt>Distância</dt><dd>{km(totalM(r))}</dd></div>
          <div><dt>Tempo</dt><dd>~{minutos(r)} min</dd></div>
        </dl>
        {!r.length && <div className="vazio"><Icone n="check" /><b>Nada para visitar</b></div>}
        <ol className="paradas">
          {r.map((p, i) => {
            const q = inspDoAlerta(e, p.a.id)
            return (
              <motion.li key={p.a.id} className={q ? 'feita' : ''} initial={{ opacity: 0, x: -10 }} animate={{ opacity: 1, x: 0 }} transition={{ delay: i * 0.06, duration: 0.3, ease: EASE }}>
                <b className={'num ' + p.a.pri}>{q ? <Icone n="check" c="p" /> : i + 1}</b>
                <div><b>{nomeT(p.a.t)} · {p.a.tipo}</b><span>+{km(p.m)} · <Pri p={p.a.pri} />{q ? ' · ' + (q.confirmada ? 'confirmado' : 'descartado') : ''}</span></div>
                {!q && <button className="bt-ic" onClick={() => vai('navegar/' + i)} aria-label={'Ir para o ponto ' + (i + 1)}><Icone n="seta" /></button>}
              </motion.li>
            )
          })}
        </ol>
        {aberto >= 0 && <button className="bt bt-p largo" onClick={() => vai('navegar/' + aberto)}>{aberto === 0 && !feitas ? 'Iniciar rota' : `Continuar do ponto ${aberto + 1}`}</button>}
        {e.insp.length > 0 && <a className="bt bt-c largo" href="#/fila">Inspeções de hoje ({e.insp.length})</a>}
      </section>
    </div>
  )
}

/* ---------------- A caminho do ponto (RF14) ---------------- */
export function Navegar({ i }: { i: number }) {
  const e = useEstado()
  const f = achaFazenda(e, e.fazenda)
  const ts = useTalhoes(e, e.fazenda)
  const r = useRotaOrdenada(e, e.fazenda)
  const sede = sedeDa(e, e.fazenda)
  const x = r[Math.min(i, r.length - 1)]
  const de = i === 0 ? sede : r[i - 1]?.pos || sede
  const [eu, setEu] = useState<LngLat>(de)
  const [modo, setModo] = useState<'procurando' | 'gps' | 'simulado'>('procurando')
  const [t, setT] = useState(0)

  useEffect(() => {
    if (!('geolocation' in navigator) || !x) { setModo('simulado'); return }
    const w = navigator.geolocation.watchPosition(
      p => { const ll: LngLat = [p.coords.longitude, p.coords.latitude]; if (distM(ll, x.pos) < 5000) { setModo('gps'); setEu(ll) } else setModo(m => m === 'gps' ? m : 'simulado') },
      () => setModo('simulado'), { enableHighAccuracy: true, maximumAge: 5000, timeout: 8000 })
    const tm = setTimeout(() => setModo(m => m === 'procurando' ? 'simulado' : m), 3000)
    return () => { navigator.geolocation.clearWatch(w); clearTimeout(tm) }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [i])
  // longe da fazenda, o trajeto é simulado ao longo do caminho
  useEffect(() => {
    if (modo !== 'simulado' || !x) return
    let raf = 0; const t0 = performance.now(), dur = 12000
    const tick = (n: number) => { const fr = Math.min(1, (n - t0) / dur); setT(fr); setEu(aoLongo([de, x.pos], fr * 0.97)); if (fr < 1) raf = requestAnimationFrame(tick) }
    raf = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(raf)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [modo, i])
  const rotaMapa = useMemo(() => x ? ({ sede, paradas: r.map((p, k) => ({ pos: p.pos, pri: p.a.pri, feita: k < i, ativa: k === i })) }) : undefined, [r, i, x, sede])
  if (!f) return semFazenda
  if (!x) return <div className="pagina"><p className="sub">Sem pontos na rota. <a href="#/campo">Voltar</a></p></div>
  const resta = distM(eu, x.pos) * 1.25
  const ang = rumo(eu, x.pos)
  const t1 = ts.find(tt => tt.id === x.a.t)!
  const perto = resta < 120

  return (
    <div className="tela-nav">
      <div className="nav-mapa"><Mapa data={DATA_ATUAL} camada="rgb" livre talhoes={ts} rota={rotaMapa} eu={eu} enquadrar={[de, x.pos]} inicio={[de, x.pos]} margem={60} rotulo="Mapa a caminho do ponto" /></div>
      <section className="nav-painel">
        <a className="voltar" href="#/campo"><Icone n="voltar" c="p" />Rota</a>
        <div className="nav-topo">
          <b className={'num grande ' + x.a.pri}>{i + 1}</b>
          <div><h1>{t1.nome}</h1><p className="sub">{x.a.tipo} · ponto {i + 1} de {r.length}</p></div>
        </div>
        <div className="bussola">
          <motion.div className="seta" animate={{ rotate: ang }} transition={{ type: 'spring', stiffness: 120, damping: 18 }}><Icone n="seta-cheia" /></motion.div>
          <div><strong>{resta >= 1000 ? km(resta) : Math.round(resta) + ' m'}</strong><span>{perto ? 'Você chegou' : 'rumo ' + Math.round(ang) + '°'}</span></div>
        </div>
        {modo === 'simulado' && <div className="prog"><i style={{ width: t * 100 + '%' }} /></div>}
        <button className={'bt largo ' + (perto ? 'bt-p' : 'bt-c')} onClick={() => vai('inspecao/' + i)}>Cheguei</button>
      </section>
    </div>
  )
}

/* ---------------- Inspeção (RF11) ---------------- */
const ACHADOS = ['Praga', 'Doença', 'Falta de água', 'Falha de plantio', 'Erosão']
const NIVEIS = ['Baixo', 'Médio', 'Alto']
// sugestão inicial por tipo de alerta (a pessoa troca se o campo mostrar outra coisa)
const ACHADO_DO: Record<string, string> = { 'Mancha de vigor baixo': 'Falha de plantio', 'Ferrugem-asiática': 'Doença', 'Lagarta-do-cartucho': 'Praga' }
const NOTA_DO: Record<string, string> = {
  'Mancha de vigor baixo': 'Falhas na linha de plantio no centro da mancha, cerca de 30% de plantas a menos.',
  'Ferrugem-asiática': 'Pústulas na face de baixo das folhas do baixeiro.',
  'Lagarta-do-cartucho': 'Lagartas no cartucho em 4 de 10 plantas.',
}

async function comprime(f: File): Promise<string> {
  const url = URL.createObjectURL(f)
  try {
    const im = await new Promise<HTMLImageElement>((ok, erro) => { const i = new Image(); i.onload = () => ok(i); i.onerror = erro; i.src = url })
    const k = Math.min(1, 960 / Math.max(im.width, im.height))
    const c = document.createElement('canvas'); c.width = Math.round(im.width * k); c.height = Math.round(im.height * k)
    c.getContext('2d')!.drawImage(im, 0, 0, c.width, c.height)
    return c.toDataURL('image/jpeg', 0.72)
  } finally { URL.revokeObjectURL(url) }
}

export function Inspecao({ i }: { i: number }) {
  const e = useEstado()
  const ts = useTalhoes(e, e.fazenda)
  const online = useOnline()
  const r = useRotaOrdenada(e, e.fazenda)
  const x = r[Math.min(i, r.length - 1)]
  const [conf, setConf] = useState<boolean | null>(null)
  const [foto, setFoto] = useState<string | undefined>()
  const [achado, setAchado] = useState<string | null>(null)
  const [nivel, setNivel] = useState<string | null>(null)
  const [obs, setObs] = useState('')
  const [erro, setErro] = useState('')
  if (!x) return <div className="pagina"><p className="sub">Sem pontos na rota. <a href="#/campo">Voltar</a></p></div>
  const t = ts.find(tt => tt.id === x.a.t)!
  const ok = conf === false || (conf && achado && nivel)
  const ultimo = i >= r.length - 1

  const salvar = () => {
    if (!ok) return
    muda(s => ({
      insp: [...s.insp.filter(q => q.alerta !== x.a.id), {
        id: novoId('i'), alerta: x.a.id, talhao: t.id, achado: conf ? achado! : 'Descartado', grav: conf ? nivel! : '-', obs, confirmada: !!conf,
        foto, quando: new Date().toISOString(), st: online ? 'enviada' : 'pendente',
      }],
    }))
    aviso(online ? 'Inspeção salva' : 'Sem sinal: inspeção na fila')
    vai(ultimo ? 'fila' : 'navegar/' + (i + 1))
  }

  return (
    <div className="pagina estreita inspecao">
      <a className="voltar" href={'#/navegar/' + i}><Icone n="voltar" c="p" />Navegação</a>
      <h1>{t.nome}</h1>
      <p className="sub">Ponto {i + 1} de {r.length} · {x.a.tipo} · <Pri p={x.a.pri} /></p>
      <div className="escolha" role="group" aria-label="O alerta procede?">
        <button aria-pressed={conf === true} onClick={() => { setConf(true); setAchado(a => a || ACHADO_DO[x.a.tipo] || 'Praga'); setNivel(n => n || 'Médio'); setFoto(f => f || import.meta.env.BASE_URL + FOTO_EXEMPLO); setObs(o => o || NOTA_DO[x.a.tipo] || '') }}><Icone n="check" />Confirmar</button>
        <button aria-pressed={conf === false} onClick={() => { setConf(false); setAchado(null); setNivel(null) }}><Icone n="x" />Descartar</button>
      </div>
      <AnimatePresence initial={false}>
        {conf && (
          <motion.div className="confirma" initial={{ opacity: 0, height: 0 }} animate={{ opacity: 1, height: 'auto' }} exit={{ opacity: 0, height: 0 }} transition={{ duration: 0.3, ease: EASE }}>
            <label className="rot" id="achado-rot">O que é</label>
            <div className="chips" role="group" aria-labelledby="achado-rot">
              {ACHADOS.map(a => <button key={a} className="chip" aria-pressed={achado === a} onClick={() => setAchado(a)}>{a}</button>)}
            </div>
            <label className="rot" id="nivel-rot">Nível de infestação</label>
            <div className="seg claro" role="group" aria-labelledby="nivel-rot">
              {NIVEIS.map(g => <button key={g} aria-pressed={nivel === g} onClick={() => setNivel(g)}>{g}</button>)}
            </div>
          </motion.div>
        )}
      </AnimatePresence>
      <label className={'foto' + (foto ? ' tem' : '')} style={foto ? { backgroundImage: `url(${foto})` } : undefined}>
        <input type="file" accept="image/*" capture="environment" onChange={async ev => {
          const fl = ev.target.files?.[0]; if (!fl) return
          try { setFoto(await comprime(fl)); setErro('') } catch { setErro('Não consegui ler essa imagem.') }
        }} />
        {foto ? <span className="trocar">Trocar foto</span> : <><Icone n="camera" /><b>Foto</b></>}
      </label>
      {!foto && <button className="bt-txt" onClick={() => setFoto(import.meta.env.BASE_URL + FOTO_EXEMPLO)}>Usar foto de exemplo</button>}
      {erro && <p className="erro" role="alert">{erro}</p>}
      <label className="rot" htmlFor="obs">Nota</label>
      <textarea id="obs" className="campo" rows={2} value={obs} onChange={ev => setObs(ev.target.value)} maxLength={400} />
      <button className="bt bt-p largo" disabled={!ok} onClick={salvar}>{ultimo ? 'Salvar e terminar' : 'Salvar e seguir'}</button>
    </div>
  )
}

/* ---------------- Fila e resumo do dia (RNF01, RF17) ---------------- */
export function resumoTexto(e: Estado) {
  const linhas = e.insp.map(q => {
    const a = ALERTAS.find(x => x.id === q.alerta)
    return `- ${q.talhao}: ${a?.tipo.toLowerCase()} -> ${q.achado}${q.grav !== '-' ? ' (nível ' + q.grav.toLowerCase() + ')' : ''}${q.obs ? '. ' + q.obs : ''}`
  })
  return `Resumo do dia · ${achaFazenda(e, e.fazenda)?.nome}\n${e.insp.length} ponto(s):\n${linhas.join('\n') || '- nenhum'}\nAGROAI`
}

export function Fila() {
  const e = useEstado()
  const online = useOnline()
  const [prog, setProg] = useState(0)
  const enviando = useRef(false)
  const pend = e.insp.filter(q => q.st === 'pendente')
  const rc = retornoCampo(e)

  const enviar = () => {
    if (enviando.current || !pend.length) return
    enviando.current = true; setProg(4)
    const tm = setInterval(() => setProg(p => {
      if (p >= 100) { clearInterval(tm); enviando.current = false; muda(s => ({ insp: s.insp.map(q => ({ ...q, st: 'enviada' })) })); aviso('Inspeções enviadas'); return 0 }
      return Math.min(100, p + 16)
    }), 220)
  }
  // RNF01: quando o sinal volta, a fila sobe sozinha
  useEffect(() => { if (online && pend.length) { const t = setTimeout(enviar, 900); return () => clearTimeout(t) } })

  const compartilhar = async () => {
    const txt = resumoTexto(e)
    if (navigator.share) { try { await navigator.share({ title: 'Resumo do dia', text: txt }); return } catch { /* cancelado */ } }
    try { await navigator.clipboard.writeText(txt); aviso('Resumo copiado') } catch { aviso('Não consegui copiar') }
  }

  return (
    <div className="pagina estreita fila">
      <a className="voltar" href="#/campo"><Icone n="voltar" c="p" />Rota</a>
      <h1>Inspeções de hoje</h1>
      <p className="sub">{e.insp.length} registradas{pend.length ? ` · ${pend.length} na fila` : ''}</p>
      {prog > 0 && <div className="prog" role="progressbar" aria-valuenow={prog} aria-valuemin={0} aria-valuemax={100}><i style={{ width: prog + '%' }} /></div>}
      <ul className="lista-insp">
        {e.insp.map((q, k) => {
          const a = ALERTAS.find(x => x.id === q.alerta)
          return (
            <motion.li key={q.id} initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: k * 0.05 }}>
              {q.foto ? <img src={q.foto} alt="" /> : <i className="sem-foto"><Icone n="camera" /></i>}
              <div><b>{q.achado}</b><span>{new Date(q.quando).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })} · {a?.tipo}{q.grav !== '-' ? ' · nível ' + q.grav.toLowerCase() : ''}</span></div>
              <em className={q.st}>{q.st === 'pendente' ? 'Na fila' : 'Enviada'}</em>
            </motion.li>
          )
        })}
        {!e.insp.length && <li className="vazio"><Icone n="camera" /><b>Nenhuma inspeção</b></li>}
      </ul>
      {pend.length > 0 && online && <button className="bt bt-p largo" onClick={enviar}><Icone n="enviar" c="p" />Enviar {pend.length}</button>}
      {e.insp.length > 0 && (
        <section className="cartao">
          <h2>Resumo</h2>
          <dl className="numeros"><div><dt>Confirmados</dt><dd>{rc.conf}</dd></div><div><dt>Descartados</dt><dd>{rc.falsos}</dd></div><div><dt>Acerto da IA</dt><dd>{rc.precisaoCampo != null ? Math.round(rc.precisaoCampo * 100) + '%' : '-'}</dd></div></dl>
          <div className="bts"><button className="bt bt-c" onClick={compartilhar}><Icone n="enviar" c="p" />Compartilhar</button>
            <a className="bt bt-c" target="_blank" rel="noreferrer" href={'https://wa.me/?text=' + encodeURIComponent(resumoTexto(e))}><Icone n="whats" c="p" />WhatsApp</a></div>
        </section>
      )}
    </div>
  )
}
