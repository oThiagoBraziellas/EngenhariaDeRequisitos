import { useEffect, useId, useState, type FormEvent } from 'react'
import { AnimatePresence, motion } from 'motion/react'
import { Bell, Check, Database, Download, LogOut, MapPinned, Ruler, Sprout, Trash2, UserRound, type LucideIcon } from 'lucide-react'
import { aviso } from '../comp/Pecas'
import { ALERTAS, area, nTalhoes, type Unidade } from '../lib/dados'
import { fazendaAtual, inspDoAlerta, muda, talhoesDa, useEstado, zera, type Estado } from '../lib/estado'
import { vai } from '../lib/rotas'

type Aba = 'perfil' | 'fazenda' | 'avisos' | 'prefs' | 'dados'
const ABAS: { id: Aba; nome: string; ic: LucideIcon }[] = [
  { id: 'perfil', nome: 'Perfil', ic: UserRound }, { id: 'fazenda', nome: 'Fazenda', ic: Sprout },
  { id: 'avisos', nome: 'Notificações', ic: Bell }, { id: 'prefs', nome: 'Preferências', ic: Ruler }, { id: 'dados', nome: 'Dados', ic: Database },
]
const E_OUT = [0.22, 1, 0.36, 1] as const
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/
const campo = 'h-12 w-full rounded-xl border-[1.5px] border-border bg-muted px-3.5 text-[15px] text-foreground outline-none transition-[border-color,box-shadow] focus-visible:border-[var(--fy-600)] focus-visible:shadow-[0_0_0_3px_color-mix(in_srgb,var(--fy-600)_20%,transparent)] aria-[invalid=true]:border-[var(--fy-rose)]'
const rot = 'grid min-w-0 gap-1.5 text-[13.5px] font-medium text-muted-foreground'

function Chave({ on, nome, desc, muda: alterna }: { on: boolean; nome: string; desc: string; muda: () => void }) {
  const id = useId()
  return (
    <li className="flex items-center justify-between gap-4 py-4 first:pt-1 last:pb-1">
      <div className="min-w-0"><p id={id + 't'} className="text-[15px] font-semibold">{nome}</p><p id={id + 'd'} className="mt-0.5 text-[13.5px] text-muted-foreground">{desc}</p></div>
      <button type="button" role="switch" aria-checked={on} aria-labelledby={id + 't'} aria-describedby={id + 'd'} onClick={alterna}
        className={`fy-focus relative h-8 w-[52px] flex-none rounded-full transition-[background-color,box-shadow] duration-300 ${on ? 'bg-[var(--fy-700)]' : 'bg-[var(--border)] shadow-[inset_0_0_0_1.5px_var(--fy-hatch)]'}`}>
        <motion.span aria-hidden="true" className="absolute left-1 top-1 h-6 w-6 rounded-full bg-white shadow-[0_1px_3px_rgb(0_0_0/0.25)]" initial={false} animate={{ x: on ? 20 : 0 }} transition={{ duration: 0.35, ease: E_OUT }} />
      </button>
    </li>
  )
}

function FormPerfil({ e }: { e: Estado }) {
  const [d, setD] = useState({ nome: e.usuario.nome, email: e.usuario.email, cargo: e.usuario.cargo || '', tel: e.usuario.tel || '' })
  const [erro, setErro] = useState<{ nome?: string; email?: string }>({})
  const [salvo, setSalvo] = useState(false)
  useEffect(() => { if (!salvo) return; const t = setTimeout(() => setSalvo(false), 1600); return () => clearTimeout(t) }, [salvo])
  const salvar = (ev: FormEvent) => {
    ev.preventDefault()
    const n = { nome: d.nome.trim() ? undefined : 'Informe seu nome.', email: EMAIL.test(d.email.trim()) ? undefined : 'Informe um e-mail válido.' }
    setErro(n)
    if (n.nome || n.email) return
    muda(x => ({ usuario: { ...x.usuario, nome: d.nome.trim(), email: d.email.trim(), cargo: d.cargo.trim(), tel: d.tel.trim() } }))
    setSalvo(true); aviso('Perfil salvo')
  }
  return (
    <form noValidate onSubmit={salvar}>
      <div className="flex items-center gap-4">
        <span aria-hidden="true" className="grid h-16 w-16 place-items-center rounded-full bg-[var(--fy-700)] text-[24px] font-semibold text-white">{(d.nome.trim() || e.usuario.nome).slice(0, 1)}</span>
        <div><h2 className="mb-0 text-[20px] font-semibold tracking-[-0.02em] text-inherit">Perfil</h2><p className="mt-0.5 text-[14px] text-muted-foreground">Como você aparece nos relatórios e nas inspeções.</p></div>
      </div>
      <div className="mt-6 grid gap-4 sm:grid-cols-2">
        <label className={rot}>Nome<input value={d.nome} maxLength={40} autoComplete="name" aria-invalid={!!erro.nome} onChange={ev => setD({ ...d, nome: ev.target.value })} className={campo} />{erro.nome && <em className="text-[13px] not-italic text-[var(--fy-rose)]">{erro.nome}</em>}</label>
        <label className={rot}>E-mail<input type="email" value={d.email} autoComplete="email" aria-invalid={!!erro.email} onChange={ev => setD({ ...d, email: ev.target.value })} className={campo} />{erro.email && <em className="text-[13px] not-italic text-[var(--fy-rose)]">{erro.email}</em>}</label>
        <label className={rot}>Cargo<input value={d.cargo} maxLength={40} onChange={ev => setD({ ...d, cargo: ev.target.value })} className={campo} /></label>
        <label className={rot}>Celular<input type="tel" inputMode="tel" value={d.tel} maxLength={20} autoComplete="tel" onChange={ev => setD({ ...d, tel: ev.target.value })} className={campo} /></label>
      </div>
      <div className="mt-6 flex justify-end gap-2.5">
        <button type="button" onClick={() => { setD({ nome: e.usuario.nome, email: e.usuario.email, cargo: e.usuario.cargo || '', tel: e.usuario.tel || '' }); setErro({}) }} className="fy-ghost fy-focus h-11 rounded-full px-5 text-[15px] font-medium">Descartar</button>
        <button type="submit" className="fy-primary fy-focus relative h-11 min-w-[150px] overflow-hidden rounded-full px-5 text-[15px] font-medium">
          <AnimatePresence mode="wait" initial={false}>
            <motion.span key={salvo ? 's' : 'l'} initial={{ y: 14, opacity: 0 }} animate={{ y: 0, opacity: 1 }} exit={{ y: -14, opacity: 0 }} transition={{ duration: 0.3, ease: E_OUT }} className="inline-flex items-center gap-1.5">
              {salvo ? <><Check className="h-4 w-4" />Salvo</> : 'Salvar'}
            </motion.span>
          </AnimatePresence>
        </button>
      </div>
    </form>
  )
}

export function Perfil() {
  const e = useEstado()
  const [aba, setAba] = useState<Aba>('perfil')
  const [apagar, setApagar] = useState(false)
  const f = fazendaAtual(e)
  const ts = talhoesDa(e, f?.id)
  const ha = ts.reduce((s, t) => s + t.ha, 0)
  const porCult = ['Soja', 'Milho'].map(c => ({ c, ha: ts.filter(t => t.cult === c).reduce((s, t) => s + t.ha, 0) })).filter(x => x.ha)
  const abertos = ALERTAS.filter(a => ts.some(t => t.id === a.t) && !inspDoAlerta(e, a.id)).length
  const av = e.avisos
  const setAv = (k: keyof Estado['avisos'], nome: string) => { muda(x => ({ avisos: { ...x.avisos, [k]: !x.avisos[k] } })); aviso(nome + (av[k] ? ' desligado' : ' ligado')) }
  const sair = () => { muda(() => ({ entrou: false, fazenda: null })); vai('painel') }
  const baixar = () => {
    const blob = new Blob([JSON.stringify({ usuario: e.usuario, fazenda: f, talhoes: ts.map(t => ({ nome: t.nome, cultura: t.cult, ha: +t.ha.toFixed(2), contorno: t.contorno })), inspecoes: e.insp }, null, 2)], { type: 'application/json' })
    const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = 'agroai-dados.json'; a.click()
    setTimeout(() => URL.revokeObjectURL(a.href), 2000); aviso('Arquivo baixado')
  }

  return (
    <div className="px-2.5 pb-16 pt-6 sm:px-[22px]">
      <h1 className="text-[30px] font-semibold leading-[1.1] tracking-[-0.035em] sm:text-[34px]">Perfil</h1>
      <p className="mb-6 mt-1.5 text-muted-foreground">Sua conta, sua fazenda e como o AGROAI avisa você.</p>
      <div className="grid items-start gap-4 md:grid-cols-[220px_minmax(0,1fr)] xl:max-w-[1080px] xl:grid-cols-[260px_minmax(0,1fr)]">
        <div className="rounded-[20px] bg-card p-2 shadow-[var(--fy-shadow)]">
          <div role="tablist" aria-label="Seções do perfil" className="grid grid-cols-5 gap-1 md:flex md:flex-col">
            {ABAS.map(t => {
              const on = t.id === aba
              return (
                <button key={t.id} type="button" role="tab" aria-selected={on} onClick={() => setAba(t.id)}
                  className={`fy-focus-in relative flex h-11 min-w-0 items-center justify-center gap-2.5 rounded-full px-2 text-[13px] font-medium sm:px-4 sm:text-[14.5px] md:justify-start ${on ? 'text-[#f2f8f4]' : 'text-muted-foreground hover:text-foreground'}`}>
                  {on && <motion.span layoutId="perfil-aba" className="fy-primary absolute inset-0 rounded-full" transition={{ type: 'spring', bounce: 0, duration: 0.45 }} />}
                  <t.ic className="relative hidden h-[18px] w-[18px] flex-none sm:block" strokeWidth={1.9} />
                  <span className="relative truncate">{t.nome}</span>
                </button>
              )
            })}
          </div>
          <button type="button" onClick={sair} className="fy-focus-in mt-1 hidden h-11 w-full items-center gap-2.5 rounded-full px-4 text-[14.5px] font-medium text-muted-foreground hover:text-foreground md:flex"><LogOut className="h-[18px] w-[18px]" />Sair</button>
        </div>

        <div className="min-h-[420px] overflow-hidden rounded-[20px] bg-card p-5 shadow-[var(--fy-shadow)] sm:p-6">
          <AnimatePresence mode="wait" initial={false}>
            <motion.div key={aba} role="tabpanel" initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0, transition: { duration: 0.4, ease: E_OUT } }} exit={{ opacity: 0, y: -6, transition: { duration: 0.18 } }}>
              {aba === 'perfil' && <FormPerfil e={e} />}

              {aba === 'fazenda' && f && <div>
                <h2 className="mb-0 text-[20px] font-semibold tracking-[-0.02em] text-inherit">{f.nome}</h2>
                <p className="mt-0.5 text-[14px] text-muted-foreground">{f.mun} · safra 2025/26 · uma fazenda por conta</p>
                <dl className="mt-5 grid grid-cols-2 gap-2.5 sm:grid-cols-4">
                  {[['Área total', area(ha, e.unidade)], ['Talhões', String(ts.length)], ['Alertas abertos', String(abertos)], ['Inspeções', String(e.insp.length)]].map(([k, v], i) => (
                    <div key={k} className={`relative rounded-2xl px-4 py-3 ${i === 0 ? 'fy-hero' : 'bg-muted'}`}><dt className={`relative z-[1] text-[12.5px] ${i === 0 ? 'text-[#b9e6cb]' : 'text-muted-foreground'}`}>{k}</dt><dd className="relative z-[1] text-[22px] font-semibold tracking-[-0.02em]">{v}</dd></div>
                  ))}
                </dl>
                <p className="mt-6 text-[13.5px] font-semibold text-muted-foreground">Culturas nesta safra</p>
                <div className="mt-2 flex h-3 overflow-hidden rounded-full bg-muted">
                  {porCult.map((x, i) => <motion.span key={x.c} initial={{ width: 0 }} animate={{ width: `${(x.ha / ha) * 100}%` }} transition={{ duration: 0.9, ease: E_OUT, delay: 0.1 + i * 0.1 }} className={i ? 'bg-[var(--fy-400)]' : 'bg-[var(--fy-700)]'} />)}
                </div>
                <ul className="mt-2 flex flex-wrap gap-x-5 gap-y-1 text-[13.5px]">
                  {porCult.map((x, i) => <li key={x.c} className="inline-flex items-center gap-2"><Sprout aria-hidden="true" className={`h-4 w-4 ${i ? 'text-[var(--fy-400)]' : 'text-[var(--fy-700)]'}`} />{x.c}: {area(x.ha, e.unidade)} ({nTalhoes(ts.filter(t => t.cult === x.c).length)})</li>)}
                </ul>
                <div className="mt-6 flex flex-wrap gap-2.5">
                  <a href={'#/fazenda/' + f.id} className="fy-primary fy-focus inline-flex h-11 items-center gap-2 rounded-full px-5 text-[15px] font-medium"><MapPinned className="h-[18px] w-[18px]" />Abrir no mapa</a>
                  <a href="#/talhoes" className="fy-ghost fy-focus inline-flex h-11 items-center gap-2 rounded-full px-5 text-[15px] font-medium"><Sprout className="h-[18px] w-[18px]" />Ver talhões</a>
                </div>
              </div>}

              {aba === 'avisos' && <div>
                <h2 className="mb-0 text-[20px] font-semibold tracking-[-0.02em] text-inherit">Notificações</h2>
                <p className="mt-0.5 text-[14px] text-muted-foreground">Escolha o que chega até você, e por onde.</p>
                <ul className="mt-4 divide-y divide-[var(--border)]">
                  <Chave on={av.push} nome="Alerta grave no celular" desc="Quando a IA encontra praga, doença ou mancha de prioridade alta." muda={() => setAv('push', 'Alerta no celular')} />
                  <Chave on={av.rota} nome="Rota do dia às 06:00" desc="A rota de inspeção pronta antes de sair para o campo." muda={() => setAv('rota', 'Rota do dia')} />
                  <Chave on={av.resumo} nome="Resumo do fim do dia" desc="O que foi inspecionado, confirmado e descartado." muda={() => setAv('resumo', 'Resumo do dia')} />
                  <Chave on={av.email} nome="E-mail" desc={'Cópia dos avisos para ' + e.usuario.email + '.'} muda={() => setAv('email', 'E-mail')} />
                  <Chave on={av.whatsapp} nome="WhatsApp" desc={'Avisos para ' + (e.usuario.tel || 'o seu celular') + '.'} muda={() => setAv('whatsapp', 'WhatsApp')} />
                </ul>
              </div>}

              {aba === 'prefs' && <div>
                <h2 className="mb-0 text-[20px] font-semibold tracking-[-0.02em] text-inherit">Preferências</h2>
                <p className="mt-0.5 text-[14px] text-muted-foreground">Unidade usada em todas as telas e relatórios.</p>
                <div role="radiogroup" aria-label="Unidade de área" className="mt-4 grid gap-2.5 sm:grid-cols-3">
                  {([['ha', 'Hectare', '1 ha'], ['alqp', 'Alqueire paulista', '2,42 ha'], ['alqg', 'Alqueire goiano', '4,84 ha']] as [Unidade, string, string][]).map(([u, n, d]) => {
                    const on = e.unidade === u
                    return (
                      <button key={u} type="button" role="radio" aria-checked={on} onClick={() => muda(() => ({ unidade: u }))}
                        className={`fy-focus flex flex-col items-start rounded-2xl p-4 text-left transition-[background-color,box-shadow] ${on ? 'bg-[var(--fy-soft)] shadow-[inset_0_0_0_2px_var(--fy-600)]' : 'bg-muted shadow-[inset_0_0_0_1.5px_var(--border)]'}`}>
                        <span className="text-[15px] font-semibold">{n}</span><span className="text-[13px] text-muted-foreground">{d}</span>
                        <span className="mt-2 text-[13.5px]">Fazenda: <b>{area(ha, u)}</b></span>
                      </button>
                    )
                  })}
                </div>
              </div>}

              {aba === 'dados' && <div>
                <h2 className="mb-0 text-[20px] font-semibold tracking-[-0.02em] text-inherit">Seus dados</h2>
                <p className="mt-0.5 text-[14px] text-muted-foreground">Os talhões, as inspeções e as fotos são seus (LGPD).</p>
                <div className="mt-5 grid gap-3">
                  <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl bg-muted p-4">
                    <div><p className="font-semibold">Baixar meus dados</p><p className="text-[13.5px] text-muted-foreground">Fazenda, contornos e inspeções em JSON.</p></div>
                    <button type="button" onClick={baixar} className="fy-ghost fy-focus inline-flex h-11 items-center gap-2 rounded-full px-5 font-medium"><Download className="h-[18px] w-[18px]" />Baixar</button>
                  </div>
                  <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl bg-muted p-4">
                    <div><p className="font-semibold">Apagar dados deste aparelho</p><p className="text-[13.5px] text-muted-foreground">Volta a demonstração ao estado inicial e sai da conta.</p></div>
                    <button type="button" onClick={() => { if (apagar) { zera(); vai('painel') } else setApagar(true) }}
                      className={`fy-focus inline-flex h-11 items-center gap-2 rounded-full px-5 font-medium ${apagar ? 'bg-[var(--fy-rose)] text-white' : 'text-[var(--fy-rose)] shadow-[inset_0_0_0_1.5px_currentColor]'}`}>
                      <Trash2 className="h-[18px] w-[18px]" />{apagar ? 'Confirmar' : 'Apagar'}
                    </button>
                  </div>
                </div>
              </div>}
            </motion.div>
          </AnimatePresence>
        </div>
      </div>
      <button type="button" onClick={sair} className="fy-ghost fy-focus mt-4 inline-flex h-11 w-full items-center justify-center gap-2 rounded-full font-medium md:hidden"><LogOut className="h-[18px] w-[18px]" />Sair</button>
    </div>
  )
}
