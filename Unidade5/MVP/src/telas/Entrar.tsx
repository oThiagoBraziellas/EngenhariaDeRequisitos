import { useEffect, useRef, useState, type FormEvent, type ReactNode } from 'react'
import { AnimatePresence, motion } from 'motion/react'
import { EASE } from '../comp/Pecas'
import { Icone } from '../comp/Icone'
import { INICIAL, muda } from '../lib/estado'
import { vai } from '../lib/rotas'

const B = import.meta.env.BASE_URL
const ANEIS = [300, 372, 452, 542, 644, 758, 884, 1000]
/** Demonstração: qualquer e-mail e senha entram e qualquer código de 6 números confirma.
 * shortcut: sem servidor de autenticação; na versão com servidor vão para a API (hash Argon2, código por e-mail, limite por IP). */
const CONTA = { email: 'admin@agroai.app', senha: 'agroai2025', nome: 'Administrador' }
const CODIGO = '482913'

type Modo = 'entrar' | 'codigo' | 'esqueci' | 'enviado' | 'criar'
const ehEmail = (s: string) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(s.trim())

const TITULO: Record<Modo, [string, string]> = {
  entrar: ['Bem-vindo de volta.', 'Veja quais talhões precisam de você hoje.'],
  codigo: ['Confirme que é você.', 'Digite o código de 6 números enviado ao seu e-mail.'],
  esqueci: ['Esqueceu a senha?', 'Mandamos um link para criar outra.'],
  enviado: ['Confira seu e-mail.', 'Se a conta existir, o link chega em instantes e vale por 30 minutos.'],
  criar: ['Crie sua conta.', 'Depois você marca a fazenda no mapa.'],
}
const BOTAO: Record<Modo, string> = { entrar: 'Entrar', codigo: 'Confirmar', esqueci: 'Enviar link', enviado: 'Voltar para entrar', criar: 'Criar conta' }

export function Entrar() {
  const [modo, setModo] = useState<Modo>('entrar')
  const [email, setEmail] = useState(CONTA.email)
  const [senha, setSenha] = useState(CONTA.senha)
  const [nome, setNome] = useState('Thiago Braziellas')
  const [ver, setVer] = useState(false)
  const [manter, setManter] = useState(true)
  const [termos, setTermos] = useState(true)
  const [cod, setCod] = useState('')
  const [erro, setErro] = useState('')
  const [ocupado, setOcupado] = useState(false)
  const [lgpd, setLgpd] = useState(false)
  const pendente = useRef<{ nome: string; email: string; novo?: boolean } | null>(null)
  const pivo = useRef<HTMLDivElement>(null)
  const primeiro = useRef<HTMLInputElement>(null)

  // parallax leve dos anéis do radar
  useEffect(() => {
    const el = pivo.current
    if (!el || matchMedia('(prefers-reduced-motion: reduce)').matches) return
    let f = 0, px = 0, py = 0, tx = 0, ty = 0
    const move = (ev: PointerEvent) => { tx = ev.clientX / innerWidth * 2 - 1; ty = ev.clientY / innerHeight * 2 - 1 }
    const anima = () => {
      px += (tx - px) * 0.05; py += (ty - py) * 0.05
      el.style.setProperty('--tx', `${px * -14}px`); el.style.setProperty('--ty', `${py * -10}px`)
      f = requestAnimationFrame(anima)
    }
    addEventListener('pointermove', move); f = requestAnimationFrame(anima)
    return () => { removeEventListener('pointermove', move); cancelAnimationFrame(f) }
  }, [])
  useEffect(() => { setTimeout(() => primeiro.current?.focus(), 80) }, [modo])
  const troca = (m: Modo) => { setErro(''); setModo(m) }

  const espera = () => new Promise(r => setTimeout(r, 600))
  const paraCodigo = (p: { nome: string; email: string; novo?: boolean }) => { pendente.current = p; setCod(CODIGO); troca('codigo') }

  const entrar = async () => {
    if (!email.trim() || !senha) return setErro('Preencha e-mail e senha.')
    setOcupado(true); await espera(); setOcupado(false)
    paraCodigo({ nome: CONTA.nome, email: email.trim().toLowerCase() })
  }
  const google = async () => { if (ocupado) return; setOcupado(true); await espera(); setOcupado(false); paraCodigo({ nome: CONTA.nome, email: CONTA.email }) }
  const conferir = async () => {
    if (cod.length !== 6) return setErro('Digite os 6 números do código.')
    setOcupado(true); await espera(); setOcupado(false)
    const p = pendente.current
    if (!p) return troca('entrar')
    muda(() => ({ entrou: true, usuario: { ...INICIAL.usuario, nome: p.nome, email: p.email }, fazenda: null, ...(p.novo ? { fazendasProprias: [], proprios: [], insp: [] } : {}) }))
    vai(p.novo ? 'fazenda-nova' : 'painel')
  }
  const recuperar = async () => {
    if (!ehEmail(email)) return setErro('Informe o e-mail da conta.')
    setOcupado(true); await espera(); setOcupado(false); troca('enviado')
  }
  const criar = async () => {
    if (!nome.trim()) return setErro('Informe seu nome.')
    if (!ehEmail(email)) return setErro('Informe um e-mail válido.')
    if (senha.length < 8) return setErro('A senha precisa de pelo menos 8 caracteres.')
    if (!termos) return setErro('Aceite os termos de uso e a política de privacidade.')
    setOcupado(true); await espera(); setOcupado(false)
    paraCodigo({ nome: nome.trim(), email: email.trim().toLowerCase(), novo: true })
  }
  const envia = (ev: FormEvent) => {
    ev.preventDefault()
    if (ocupado) return
    ;({ entrar, codigo: conferir, esqueci: recuperar, criar, enviado: () => troca('entrar') } as Record<Modo, () => void>)[modo]()
  }
  const voltar = modo !== 'entrar' && modo !== 'enviado'

  return (
    <div className="ent" ref={pivo}>
      <svg className="ent-aneis" viewBox="0 0 2000 2000" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
        {ANEIS.map((r, i) => {
          const l = 9 + (i % 3) * 5
          return (
            <g key={r}>
              <circle className="ent-base" cx="1000" cy="1000" r={r} />
              <circle className={'ent-arco' + (i % 2 ? ' inv' : '')} cx="1000" cy="1000" r={r} pathLength={100}
                strokeDasharray={`${l} ${100 - l}`} style={{ animationDuration: `${38 + i * 12}s`, animationDelay: `${-i * 7.3}s` }} />
            </g>
          )
        })}
      </svg>

      <header className="ent-topo">
        {modo === 'criar'
          ? <div className="ent-junta"><span>Já tem conta?</span><button type="button" onClick={() => troca('entrar')}>Entrar<Icone n="seta" c="p" /></button></div>
          : <div className="ent-junta"><span>Novo no AGROAI?</span><button type="button" onClick={() => troca('criar')}>Criar conta<Icone n="seta" c="p" /></button></div>}
      </header>

      <main className="ent-col">
        <AnimatePresence mode="wait" initial={true}>
          <motion.div key={modo} className="ent-passo" initial="fora" animate="dentro" exit={{ opacity: 0, y: -6, transition: { duration: 0.12 } }}
            variants={{ dentro: { transition: { staggerChildren: 0.045 } } }}>
            {voltar && <Sobe><button type="button" className="ent-voltar" onClick={() => troca('entrar')}><Icone n="voltar" c="p" />Voltar</button></Sobe>}
            {!voltar && <Sobe><img className="ent-marca" src={B + 'logo_branca.png'} alt="AGROAI" /></Sobe>}
            <Sobe><h1>{TITULO[modo][0]}</h1></Sobe>
            <Sobe><p className="ent-sub">{TITULO[modo][1]}</p></Sobe>

            <form onSubmit={envia} noValidate aria-busy={ocupado}>
              {modo === 'criar' && <Campo id="e-nome" rot="Seu nome" ic="perfil">
                <input ref={primeiro} id="e-nome" autoComplete="name" value={nome} onChange={ev => setNome(ev.target.value)} maxLength={60} />
              </Campo>}
              {(modo === 'entrar' || modo === 'esqueci' || modo === 'criar') && <Campo id="e-email" rot="E-mail" ic="email">
                <input ref={modo === 'criar' ? undefined : primeiro} id="e-email" type="email" inputMode="email" autoComplete="username" autoCapitalize="none" spellCheck={false}
                  value={email} onChange={ev => setEmail(ev.target.value)} placeholder="voce@fazenda.com.br" maxLength={80} aria-invalid={!!erro && !email.trim()} />
              </Campo>}
              {(modo === 'entrar' || modo === 'criar') && <Senha valor={senha} muda={setSenha} ver={ver} setVer={setVer} nova={modo === 'criar'} />}
              {modo === 'entrar' && <Sobe><div className="ent-linha">
                <label className="ent-check"><input type="checkbox" checked={manter} onChange={ev => setManter(ev.target.checked)} /><i />Manter conectado</label>
                <button type="button" className="ent-link" onClick={() => troca('esqueci')}>Esqueci a senha</button>
              </div></Sobe>}
              {modo === 'criar' && <Sobe><label className="ent-check topo"><input type="checkbox" checked={termos} onChange={ev => setTermos(ev.target.checked)} /><i />
                <span>Li e aceito os <button type="button" className="ent-link" onClick={() => setLgpd(true)}>termos de uso e a política de privacidade</button>.</span></label></Sobe>}
              {modo === 'codigo' && <>
                <Campo id="e-cod" rot="Código" ic="cadeado">
                  <input ref={primeiro} id="e-cod" className="ent-otp" inputMode="numeric" autoComplete="one-time-code" pattern="[0-9]*" maxLength={6}
                    value={cod} onChange={ev => setCod(ev.target.value.replace(/\D/g, '').slice(0, 6))} placeholder="000000" />
                </Campo>
                <Sobe><p className="ent-dica">Enviado para {pendente.current?.email} · <Reenviar /></p></Sobe>
              </>}

              <div className="ent-erro" role="alert" aria-live="assertive">{erro && <><Icone n="alertas" c="p" />{erro}</>}</div>
              <Sobe><button className="ent-acao" disabled={ocupado}>
                {ocupado ? <><span className="ent-gira" aria-hidden="true" />Aguarde</> : <>{BOTAO[modo]}<Icone n="seta" c="p" /></>}
              </button></Sobe>
            </form>

            {(modo === 'entrar' || modo === 'criar') && <>
              <Sobe><div className="ent-ou"><i />ou<i /></div></Sobe>
              <Sobe>
                <button type="button" className="ent-soc" onClick={google} disabled={ocupado}>
                  <img src={B + 'google.svg'} alt="" className="ic" />
                  {modo === 'criar' ? 'Criar com Google' : 'Entrar com Google'}
                </button>
              </Sobe>
            </>}
          </motion.div>
        </AnimatePresence>
      </main>

      <footer className="ent-pe">
        <span>Satélite e IA mostram onde a lavoura precisa de você.</span>
        <nav><button type="button" onClick={() => setLgpd(true)}>Termos</button><button type="button" onClick={() => setLgpd(true)}>Privacidade</button></nav>
      </footer>

      {lgpd && <Privacidade fecha={() => setLgpd(false)} />}
    </div>
  )
}

const sobe = { fora: { opacity: 0, y: 12 }, dentro: { opacity: 1, y: 0, transition: { duration: 0.42, ease: EASE } } }
function Sobe({ children }: { children: ReactNode }) { return <motion.div variants={sobe}>{children}</motion.div> }

function Campo({ id, rot, ic, children, fim }: { id: string; rot: string; ic: string; children: ReactNode; fim?: ReactNode }) {
  return (
    <Sobe>
      <label className="ent-rot" htmlFor={id}>{rot}</label>
      <div className="ent-campo"><Icone n={ic} c="p" />{children}{fim}</div>
    </Sobe>
  )
}

function Senha({ valor, muda: setV, ver, setVer, nova }: { valor: string; muda: (s: string) => void; ver: boolean; setVer: (b: boolean) => void; nova?: boolean }) {
  const [caps, setCaps] = useState(false)
  return (
    <>
      <Campo id="e-senha" rot="Senha" ic="cadeado" fim={
        <button type="button" className="ent-olho" onClick={() => setVer(!ver)} aria-label={ver ? 'Esconder senha' : 'Mostrar senha'} aria-pressed={ver}><Icone n={ver ? 'olhoX' : 'olho'} c="p" /></button>}>
        <input id="e-senha" type={ver ? 'text' : 'password'} autoComplete={nova ? 'new-password' : 'current-password'} value={valor} onChange={ev => setV(ev.target.value)} maxLength={128}
          onKeyUp={ev => setCaps(ev.getModifierState('CapsLock'))} aria-describedby={nova ? 'e-senha-req' : undefined} />
      </Campo>
      {caps && <p className="ent-dica aviso-caps">Caps Lock ligado.</p>}
      {nova && <p className={'ent-dica' + (valor.length >= 8 ? ' ok' : '')} id="e-senha-req">{valor.length >= 8 && <Icone n="check" c="p" />}Pelo menos 8 caracteres.</p>}
    </>
  )
}

function Reenviar() {
  const [s, setS] = useState(30)
  useEffect(() => { if (!s) return; const t = setTimeout(() => setS(s - 1), 1000); return () => clearTimeout(t) }, [s])
  return s ? <span>reenviar em {s} s</span> : <button type="button" className="ent-link" onClick={() => setS(30)}>Reenviar código</button>
}

function Privacidade({ fecha }: { fecha: () => void }) {
  const ref = useRef<HTMLDialogElement>(null)
  useEffect(() => { ref.current?.showModal() }, [])
  return (
    <dialog ref={ref} className="ent-dialogo" onClose={fecha} aria-labelledby="lgpd-t">
      <h2 id="lgpd-t">Termos e privacidade</h2>
      <ul>
        <li>Seu nome e e-mail servem só para entrar no app e receber os alertas.</li>
        <li>Contornos, inspeções e fotos dos talhões são seus.</li>
        <li>As imagens de satélite vêm do Copernicus Sentinel-2, que é público.</li>
        <li>Na versão com servidor, os dados ficam no Brasil, com acesso registrado.</li>
      </ul>
      <form method="dialog"><button className="bt bt-p largo">Entendi</button></form>
    </dialog>
  )
}
