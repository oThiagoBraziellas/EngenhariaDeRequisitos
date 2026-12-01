import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { AnimatePresence, motion, useAnimate, useReducedMotion } from 'motion/react'
import { Bell, LayoutDashboard, LogOut, Map as MapIcon, Menu, Route, Search, Sprout, TriangleAlert, UserRound, X, WifiOff, type LucideIcon } from 'lucide-react'
import { EASE, Toast, useToast } from './comp/Pecas'
import { achaFazenda, achaTalhao, alertasDa, fazendaAtual, fazendas, inspDoAlerta, muda, talhoesDa, useEstado, useOnline } from './lib/estado'
import { Talhoes } from './telas/Talhoes'
import { useRota, vai } from './lib/rotas'
import { Entrar } from './telas/Entrar'
import { Painel, painelV } from './telas/Painel'
import { Inicio } from './telas/Inicio'
import { NovaFazenda } from './telas/NovaFazenda'
import { Desenhar } from './telas/Desenhar'
import { TalhaoTela } from './telas/TalhaoTela'
import { Comparar } from './telas/Comparar'
import { AlertasTela } from './telas/AlertasTela'
import { RotaTela, Navegar, Inspecao, Fila } from './telas/Campo'
import { Perfil } from './telas/Perfil'

const CHEIO = new Set(['fazendas', 'fazenda', 'fazenda-nova', 'desenhar', 'navegar', 'campo', 'alertas'])
const SECAO: Record<string, string> = { talhoes: 'talhao', painel: 'painel', fazendas: 'mapa', fazenda: 'mapa', 'fazenda-nova': 'mapa', desenhar: 'mapa', talhao: 'talhao', comparar: 'talhao', alertas: 'alertas', campo: 'campo', navegar: 'campo', inspecao: 'campo', fila: 'campo', perfil: 'perfil' }
const B = import.meta.env.BASE_URL

interface Item { id: string; nome: string; ic: LucideIcon; href: string; conta?: number }

export default function App() {
  const e = useEstado()
  const msg = useToast()
  const online = useOnline()
  const [tela = 'painel', arg, arg2] = useRota()
  const [menu, setMenu] = useState(false)
  const [busca, setBusca] = useState('')
  const [sino, setSino] = useState(false)
  useEffect(() => { setMenu(false); setSino(false) }, [tela, arg])
  // uma fazenda por conta: ela fica sempre selecionada
  const fid = fazendaAtual(e)?.id ?? null
  useEffect(() => { if (e.entrou && e.fazenda !== fid) muda(() => ({ fazenda: fid })) }, [e.entrou, e.fazenda, fid])
  if (!e.entrou) return <><Entrar /><Toast msg={msg} /></>

  const faz = fazendaAtual(e)
  const sec = SECAO[tela] || 'painel'
  const abertos = alertasDa(e, faz?.id).filter(a => !inspDoAlerta(e, a.id))
  const pend = e.insp.filter(q => q.st === 'pendente').length
  const ITENS: { grupo: string; itens: Item[] }[] = [
    { grupo: 'Menu', itens: [
      { id: 'painel', nome: 'Painel', ic: LayoutDashboard, href: '#/painel' },
      { id: 'mapa', nome: 'Mapa', ic: MapIcon, href: faz ? '#/fazenda/' + faz.id : '#/fazendas' },
      { id: 'talhao', nome: 'Talhões', ic: Sprout, href: '#/talhoes' },
      { id: 'alertas', nome: 'Alertas', ic: TriangleAlert, href: faz ? '#/alertas' : '#/fazendas', conta: abertos.length },
      { id: 'campo', nome: 'Campo', ic: Route, href: faz ? '#/campo' : '#/fazendas' },
    ] },
    { grupo: 'Geral', itens: [{ id: 'perfil', nome: 'Perfil', ic: UserRound, href: '#/perfil' }] },
  ]
  const chave = tela === 'fazendas' || tela === 'fazenda' ? 'mapa' : tela === 'talhao' ? 'talhao' + arg : tela === 'alertas' ? tela : tela + (arg || '')
  const conteudo = (() => {
    switch (tela) {
      case 'fazendas': return <Inicio />
      case 'talhoes': return <Talhoes />
      case 'fazenda': return <Inicio faz={arg} />
      case 'fazenda-nova': return <NovaFazenda />
      case 'desenhar': return <Desenhar faz={arg || e.fazenda || 'F1'} />
      case 'talhao': return achaTalhao(e, arg || '') ? <TalhaoTela id={arg!} aba={arg2} /> : <Inicio />
      case 'comparar': return <Comparar ids={(arg || '').split(',')} />
      case 'alertas': return <AlertasTela sel={arg} />
      case 'campo': return <RotaTela />
      case 'navegar': return <Navegar i={+(arg || 0)} />
      case 'inspecao': return <Inspecao i={+(arg || 0)} />
      case 'fila': return <Fila />
      case 'perfil': return <Perfil />
      default: return <Painel busca={busca} />
    }
  })()
  const sair = () => { muda(() => ({ entrou: false, fazenda: null })); vai('painel') }
  const cheio = CHEIO.has(tela)

  return (
    <div className="fy-root flex h-dvh w-full gap-[14px] p-2.5 sm:p-[14px]">
      <Lateral itens={ITENS} sec={sec} abertos={abertos.length} feitas={e.insp.length} onSair={sair} />

      <div className="flex min-h-0 min-w-0 flex-1 flex-col gap-2.5 sm:gap-[14px]">
        <motion.header initial={{ opacity: 0, y: -14 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.6, ease: EASE, delay: 0.08 }}
          className="relative z-30 flex items-center gap-2 rounded-[22px] bg-muted p-2.5 sm:gap-3 sm:rounded-[26px] sm:px-4 sm:py-3">
          <button type="button" aria-label="Abrir menu" aria-expanded={menu} onClick={() => setMenu(true)} className="fy-focus grid h-11 w-11 flex-none place-items-center rounded-full bg-card lg:hidden"><Menu className="h-5 w-5" /></button>
          <Busca valor={busca} muda={setBusca} painel={tela === 'painel'} />
          {faz && (
            <a href={'#/fazenda/' + faz.id} className="fy-focus hidden h-11 min-w-0 items-center gap-2 rounded-full bg-card px-4 text-[14px] sm:h-12 md:inline-flex" title="Abrir no mapa">
              <b className="truncate font-semibold">{faz.nome}</b>
              <span className="truncate text-muted-foreground">{faz.mun}</span>
            </a>
          )}
          <div className="ml-auto flex items-center gap-1.5 sm:gap-3">
            <div className="sm:relative">
              <motion.button type="button" whileHover={{ y: -2 }} onClick={() => setSino(o => !o)} aria-expanded={sino}
                aria-label={abertos.some(a => a.pri === 'alta') ? 'Notificações, alertas novos' : 'Notificações'}
                className="fy-focus relative grid h-11 w-11 place-items-center rounded-full bg-card sm:h-12 sm:w-12">
                <Bell className="h-5 w-5" strokeWidth={1.8} />
                {abertos.some(a => a.pri === 'alta') && <span aria-hidden="true" className="absolute right-[11px] top-[10px] h-2 w-2 rounded-full bg-[var(--fy-rose)] shadow-[0_0_0_2px_var(--card)] sm:right-[13px] sm:top-3" />}
              </motion.button>
              <AnimatePresence>{sino && <Notificacoes onFecha={() => setSino(false)} />}</AnimatePresence>
            </div>
            <a href="#/perfil" aria-label={'Perfil de ' + e.usuario.nome} className="fy-focus hidden items-center gap-3 rounded-full py-0.5 pl-0.5 pr-1.5 sm:flex">
              <span aria-hidden="true" className="grid h-11 w-11 place-items-center rounded-full bg-[var(--fy-700)] text-[15px] font-semibold text-white">{e.usuario.nome.slice(0, 1)}</span>
              <span className="hidden xl:grid">
                <span className="max-w-[180px] truncate text-[15px] font-medium leading-tight">{e.usuario.nome}</span>
                <span className="max-w-[180px] truncate text-[13px] text-muted-foreground">{e.usuario.email}</span>
              </span>
            </a>
          </div>
        </motion.header>

        <main id="conteudo" className={'palco fy-scroll relative min-h-0 min-w-0 flex-1 rounded-[22px] bg-muted sm:rounded-[26px] ' + (cheio ? 'cheio overflow-hidden' : sec === 'painel' ? 'overflow-y-auto px-2.5 pb-10 pt-6 sm:px-[22px]' : 'overflow-y-auto')}>
          <AnimatePresence>
            {!online && (
              <motion.div className="sem-sinal" role="status" initial={{ y: -30, opacity: 0 }} animate={{ y: 0, opacity: 1 }} exit={{ y: -30, opacity: 0 }}>
                <WifiOff className="h-4 w-4" />Sem sinal{pend ? ` · ${pend} na fila` : ''}
              </motion.div>
            )}
          </AnimatePresence>
          <AnimatePresence mode="wait" initial={false}>
            {sec === 'painel'
              ? <motion.div key="painel" className="tela" variants={painelV} initial="hidden" animate="show" exit={{ opacity: 0, y: 14, transition: { duration: 0.22 } }}>{conteudo}</motion.div>
              : <motion.div key={chave} className="tela" initial={{ opacity: 0, x: 18 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: -18 }} transition={{ duration: 0.26, ease: EASE }}>{conteudo}</motion.div>}
          </AnimatePresence>
        </main>
      </div>

      <AnimatePresence>
        {menu && <>
          <motion.div className="fixed inset-0 z-40 bg-[rgb(13_24_17/0.32)] backdrop-blur-[2px]" onClick={() => setMenu(false)} initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} />
          <motion.nav aria-label="Seções" className="fixed inset-y-2.5 left-2.5 z-50 flex w-[min(300px,84vw)] flex-col rounded-[26px] bg-muted p-3 shadow-[var(--fy-pop)]"
            initial={{ x: '-110%' }} animate={{ x: 0 }} exit={{ x: '-110%' }} transition={{ duration: 0.32, ease: EASE }}>
            <div className="flex items-center justify-between px-3 pb-4 pt-2">
              <img src={B + 'logo_cor.png'} alt="AGROAI" className="h-8 w-auto" />
              <button type="button" aria-label="Fechar menu" onClick={() => setMenu(false)} className="fy-focus grid h-10 w-10 place-items-center rounded-full hover:bg-card"><X className="h-5 w-5" /></button>
            </div>
            {ITENS.map(g => (
              <div key={g.grupo} className="mt-2">
                <p className="px-4 pb-2 text-xs font-medium uppercase tracking-[0.06em] text-[var(--fy-faint)]">{g.grupo}</p>
                {g.itens.map(i => (
                  <a key={i.id} href={i.href} aria-current={sec === i.id ? 'page' : undefined}
                    className={`fy-focus-in flex h-12 items-center gap-3 rounded-[14px] px-4 text-[15px] ${sec === i.id ? 'bg-[var(--fy-soft)] font-semibold' : 'text-muted-foreground'}`}>
                    <i.ic className={`h-5 w-5 ${sec === i.id ? 'text-[var(--fy-mark)]' : ''}`} strokeWidth={1.8} />{i.nome}
                    {!!i.conta && <span className="ml-auto rounded-md bg-[var(--fy-950)] px-[7px] py-0.5 text-[10.5px] font-semibold text-[#f0f7f2]">{i.conta}</span>}
                  </a>
                ))}
              </div>
            ))}
            <button type="button" onClick={sair} className="fy-focus-in mt-auto flex h-12 items-center gap-3 rounded-[14px] px-4 text-[15px] text-muted-foreground"><LogOut className="h-5 w-5" strokeWidth={1.8} />Sair</button>
          </motion.nav>
        </>}
      </AnimatePresence>
      <Toast msg={msg} />
    </div>
  )
}

function Lateral({ itens, sec, abertos, feitas, onSair }: { itens: { grupo: string; itens: Item[] }[]; sec: string; abertos: number; feitas: number; onSair: () => void }) {
  const reduce = useReducedMotion()
  const [trilho, roda] = useAnimate<HTMLSpanElement>()
  const refs = useRef<Record<string, HTMLAnchorElement | null>>({})
  const antes = useRef<number | null>(null)
  useLayoutEffect(() => {
    const el = refs.current[sec], t = trilho.current
    if (!t) return
    if (!el) { roda(t, { opacity: 0 }, { duration: 0.2 }); return }
    const y = el.offsetTop + (el.offsetHeight - 40) / 2
    if (antes.current === null || reduce) roda(t, { y, opacity: 1 }, { duration: 0 })
    else roda(t, { y, opacity: 1 }, { duration: 0.5, ease: [0.65, 0, 0.35, 1] })
    antes.current = y
  }, [sec, reduce, roda, trilho])
  const pct = Math.round((feitas / Math.max(1, feitas + abertos)) * 100)
  return (
    <motion.aside aria-label="Principal" initial={{ opacity: 0, x: -24 }} animate={{ opacity: 1, x: 0 }} transition={{ duration: 0.7, ease: EASE }}
      className="fy-scroll hidden h-full w-[224px] flex-none flex-col overflow-y-auto rounded-[26px] bg-muted pb-[18px] pt-[22px] lg:flex xl:w-[252px]">
      <a href="#/painel" className="px-[26px]"><img src={B + 'logo_cor.png'} alt="AGROAI, painel" className="h-10 w-auto" /></a>
      <div className="relative mt-8">
        <span ref={trilho} aria-hidden="true" className="pointer-events-none absolute left-0 top-0 z-[1] h-10 w-[5px] rounded-r-md bg-[var(--fy-700)] opacity-0" />
        {itens.map((g, gi) => (
          <nav key={g.grupo} aria-label={g.grupo} className={gi ? 'mt-5' : ''}>
            <p className="px-7 pb-3 text-xs font-medium uppercase tracking-[0.06em] text-[var(--fy-faint)]">{g.grupo}</p>
            <ul>
              {g.itens.map(i => {
                const on = i.id === sec
                return (
                  <li key={i.id}>
                    <a ref={el => { refs.current[i.id] = el }} href={i.href} aria-current={on ? 'page' : undefined}
                      className={`fy-focus-in relative flex w-full items-center gap-3.5 px-7 py-2.5 text-base transition-colors duration-200 ${on ? 'font-semibold text-foreground' : 'text-muted-foreground hover:text-foreground'}`}>
                      <i.ic className={`h-[22px] w-[22px] flex-none transition-colors ${on ? 'text-[var(--fy-mark)]' : ''}`} strokeWidth={1.7} />
                      {i.nome}
                      {!!i.conta && <motion.span key={i.conta} initial={{ scale: 0.6 }} animate={{ scale: 1 }} className="ml-auto rounded-md bg-[var(--fy-950)] px-[7px] py-0.5 text-[10.5px] font-semibold text-[#f0f7f2]">{i.conta}</motion.span>}
                    </a>
                  </li>
                )
              })}
              {gi === itens.length - 1 && (
                <li><button type="button" onClick={onSair} className="fy-focus-in flex w-full items-center gap-3.5 px-7 py-2.5 text-left text-base text-muted-foreground hover:text-foreground">
                  <LogOut className="h-[22px] w-[22px]" strokeWidth={1.7} />Sair</button></li>
              )}
            </ul>
          </nav>
        ))}
      </div>
      <div className="fy-swirl mx-[18px] mt-auto rounded-[20px] px-4 pb-4 pt-[18px]">
        <span className="grid h-[26px] w-[26px] place-items-center rounded-full bg-[#eef6f1] text-[#071a10]"><Sprout className="h-[14px] w-[14px]" strokeWidth={2} /></span>
        <p className="mt-3 max-w-[9em] text-[19px] leading-[1.15] tracking-[-0.02em]">Safra 2025/26 em pleno vigor</p>
        <p className="mt-1.5 text-xs text-[#b9d4c3]">{abertos} alertas abertos · {pct}% inspecionado</p>
        <div className="mt-3 h-1.5 overflow-hidden rounded-full bg-[rgb(238_246_241/0.18)]">
          <motion.div className="h-full origin-left rounded-full bg-[#eef6f1]" initial={{ scaleX: 0 }} animate={{ scaleX: pct / 100 }} transition={{ duration: 1, ease: EASE, delay: 0.6 }} />
        </div>
        <a href="#/campo" className="mt-5 block w-full rounded-full bg-[var(--fy-800)] p-2.5 text-center text-[13.5px] font-semibold transition-colors hover:bg-[var(--fy-700)]">Ir a campo</a>
      </div>
    </motion.aside>
  )
}

/** Busca geral: fazendas, talhões e alertas. No painel ela também filtra as listas. */
function Busca({ valor, muda: setV, painel }: { valor: string; muda: (s: string) => void; painel: boolean }) {
  const e = useEstado()
  const [aberta, setAberta] = useState(false)
  const q = valor.trim().toLowerCase()
  const res = useMemo(() => {
    if (q.length < 2) return []
    const fs = fazendas(e).filter(f => `${f.nome} ${f.mun}`.toLowerCase().includes(q)).map(f => ({ k: 'f' + f.id, t: f.nome, s: f.mun, ir: () => { muda(() => ({ fazenda: f.id })); vai('fazenda/' + f.id) } }))
    const ts = talhoesDa(e, e.fazenda).filter(t => `${t.nome} ${t.cult} ${achaFazenda(e, t.faz)?.nome}`.toLowerCase().includes(q)).map(t => ({ k: 't' + t.id, t: t.nome, s: `${t.cult} · ${achaFazenda(e, t.faz)?.nome}`, ir: () => { muda(() => ({ fazenda: t.faz })); vai('talhao/' + t.id) } }))
    const as = alertasDa(e, e.fazenda).filter(a => a.tipo.toLowerCase().includes(q)).map(a => { const t = achaTalhao(e, a.t)!; return { k: 'a' + a.id, t: a.tipo, s: `${t.nome} · ${achaFazenda(e, t.faz)?.nome}`, ir: () => { muda(() => ({ fazenda: t.faz })); vai('alertas/' + a.id) } } })
    return [...fs, ...ts, ...as].slice(0, 8)
  }, [q, e])
  return (
    <form role="search" className="relative min-w-0 flex-1 sm:max-w-[380px]" onSubmit={ev => { ev.preventDefault(); res[0]?.ir(); setAberta(false) }}>
      <label htmlFor="busca" className="sr-only">Buscar fazendas, talhões e alertas</label>
      <Search className="pointer-events-none absolute left-4 top-1/2 h-5 w-5 -translate-y-1/2" aria-hidden="true" />
      <input id="busca" type="search" autoComplete="off" value={valor} placeholder={painel ? 'Buscar fazenda, talhão ou alerta' : 'Buscar'}
        onChange={ev => { setV(ev.target.value); setAberta(true) }} onFocus={() => setAberta(true)} onBlur={() => setTimeout(() => setAberta(false), 150)}
        onKeyDown={ev => { if (ev.key === 'Escape') { setV(''); setAberta(false) } }}
        className="h-11 w-full rounded-full border-0 bg-card pl-11 pr-4 text-[15px] outline-none placeholder:text-[var(--fy-faint)] focus-visible:shadow-[0_0_0_3px_var(--muted),0_0_0_5px_var(--fy-600)] sm:h-12 sm:pl-12 [&::-webkit-search-cancel-button]:hidden" />
      <AnimatePresence>
        {aberta && res.length > 0 && (
          <motion.ul initial={{ opacity: 0, y: -6 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -4 }} transition={{ duration: 0.2 }}
            className="absolute left-0 right-0 top-[calc(100%+8px)] z-50 rounded-[18px] bg-card p-1.5 shadow-[var(--fy-pop)]">
            {res.map(r => (
              <li key={r.k}><button type="button" onMouseDown={ev => ev.preventDefault()} onClick={() => { r.ir(); setAberta(false) }}
                className="flex w-full flex-col rounded-[12px] px-3 py-2 text-left hover:bg-[var(--fy-soft)]">
                <span className="text-[14.5px] font-medium">{r.t}</span><span className="text-[12.5px] text-muted-foreground">{r.s}</span>
              </button></li>
            ))}
          </motion.ul>
        )}
      </AnimatePresence>
    </form>
  )
}

function Notificacoes({ onFecha }: { onFecha: () => void }) {
  const e = useEstado()
  const ref = useRef<HTMLDivElement>(null)
  useEffect(() => {
    const fora = (ev: PointerEvent) => { if (!ref.current?.contains(ev.target as Node) && !(ev.target as HTMLElement).closest('[aria-label^="Notificações"]')) onFecha() }
    const esc = (ev: KeyboardEvent) => { if (ev.key === 'Escape') onFecha() }
    document.addEventListener('pointerdown', fora); document.addEventListener('keydown', esc)
    return () => { document.removeEventListener('pointerdown', fora); document.removeEventListener('keydown', esc) }
  }, [onFecha])
  const lista = alertasDa(e, e.fazenda).filter(a => !inspDoAlerta(e, a.id) && a.pri !== 'baixa').slice(0, 5)
  return (
    <motion.div ref={ref} role="dialog" aria-label="Notificações" initial={{ opacity: 0, scale: 0.92, y: -8 }} animate={{ opacity: 1, scale: 1, y: 0 }} exit={{ opacity: 0, scale: 0.96, y: -4, transition: { duration: 0.15 } }}
      transition={{ type: 'spring', bounce: 0, duration: 0.45 }}
      className="fixed inset-x-3 top-[76px] z-50 origin-top-right rounded-[20px] bg-card p-4 shadow-[var(--fy-pop)] sm:absolute sm:inset-x-auto sm:right-[-8px] sm:top-[calc(100%+12px)] sm:w-[360px]">
      <p className="mb-2.5 font-semibold">Notificações</p>
      <ul className="grid gap-1">
        {lista.map((a, i) => {
          const t = achaTalhao(e, a.t)!
          return (
            <motion.li key={a.id} initial={{ opacity: 0, x: 10 }} animate={{ opacity: 1, x: 0 }} transition={{ delay: 0.04 + i * 0.04, duration: 0.3 }}>
              <button type="button" onClick={() => { muda(() => ({ fazenda: t.faz })); vai('alertas/' + a.id); onFecha() }}
                className={`fy-focus flex w-full items-start gap-3 rounded-[14px] p-2.5 text-left text-[13.5px] leading-[1.4] text-muted-foreground hover:bg-muted ${a.pri === 'alta' ? 'bg-[var(--fy-soft)]' : ''}`}>
                <TriangleAlert aria-hidden="true" className={`mt-0.5 h-4 w-4 flex-none ${a.pri === 'alta' ? 'text-[var(--fy-rose)]' : 'text-[var(--fy-amber)]'}`} />
                <span><b className="font-semibold text-foreground">{a.tipo}</b> no <b className="font-semibold text-foreground">{t.nome}</b> · {achaFazenda(e, t.faz)?.nome}
                  <span className="mt-0.5 block text-xs text-[var(--fy-faint)]">IA · {a.conf}% de confiança</span></span>
              </button>
            </motion.li>
          )
        })}
      </ul>
    </motion.div>
  )
}
