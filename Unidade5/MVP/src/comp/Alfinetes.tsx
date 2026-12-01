import { useState } from 'react'
import { AnimatePresence, motion } from 'motion/react'
import { Camera, MapPin, X } from 'lucide-react'
import { aviso } from './Pecas'
import { CATEGORIAS, HOJE_ISO, type Categoria } from '../lib/dados'
import { muda, novoId } from '../lib/estado'
import type { LngLat } from '../lib/geo'

export const COR_OUTRO = '#475569'
type Cat = Categoria | 'outro'

async function comprime(f: File): Promise<string> {
  const url = URL.createObjectURL(f)
  try {
    const im = await new Promise<HTMLImageElement>((ok, erro) => { const i = new Image(); i.onload = () => ok(i); i.onerror = erro; i.src = url })
    const k = Math.min(1, 800 / Math.max(im.width, im.height)), c = document.createElement('canvas'); c.width = Math.round(im.width * k); c.height = Math.round(im.height * k)
    c.getContext('2d')!.drawImage(im, 0, 0, c.width, c.height); return c.toDataURL('image/jpeg', 0.7)
  } finally { URL.revokeObjectURL(url) }
}

/** Botão "Alfinete" e o formulário que aparece depois de tocar no mapa. */
export function NovoAlfinete({ ativo, setAtivo, pos, limpa }: { ativo: boolean; setAtivo: (b: boolean) => void; pos: LngLat | null; limpa: () => void }) {
  const [cat, setCat] = useState<Cat>('praga')
  const [nota, setNota] = useState('')
  const [foto, setFoto] = useState<string | undefined>()
  const salvar = () => {
    if (!pos) return
    muda(x => ({ alfinetes: [...x.alfinetes, { id: novoId('pin'), pos, cat, nota: nota.trim(), foto, data: HOJE_ISO }] }))
    aviso('Alfinete salvo'); setNota(''); setFoto(undefined); limpa(); setAtivo(false)
  }
  return (
    <>
      <button type="button" aria-pressed={ativo} onClick={() => { limpa(); setAtivo(!ativo) }} title="Novo alfinete"
        className={`absolute right-3 top-[268px] z-[6] grid h-11 w-11 place-items-center rounded-2xl shadow-[var(--fy-shadow)] ${ativo ? 'bg-[var(--fy-950)] text-white' : 'bg-[rgb(255_255_255/0.96)]'}`}><MapPin className="h-5 w-5" /></button>
      <AnimatePresence>
        {ativo && (
          <motion.div initial={{ opacity: 0, y: -8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} className="absolute right-16 top-[268px] z-[6] w-[320px] rounded-2xl bg-[rgb(255_255_255/0.97)] p-3 text-[13px] shadow-[var(--fy-pop)]">
            <div className="flex items-center justify-between"><b>Novo alfinete</b><button type="button" aria-label="Fechar" onClick={() => { limpa(); setAtivo(false) }} className="grid h-7 w-7 place-items-center rounded-full hover:bg-muted"><X className="h-4 w-4" /></button></div>
            {!pos ? <p className="mt-1 text-muted-foreground">Toque no mapa onde está o problema.</p> : <>
              <div className="mt-2 flex flex-wrap gap-1.5">
                {([...Object.keys(CATEGORIAS), 'outro'] as Cat[]).map(k => {
                  const c = k === 'outro' ? COR_OUTRO : CATEGORIAS[k].cor
                  return <button key={k} type="button" aria-pressed={cat === k} onClick={() => setCat(k)} className="inline-flex h-8 items-center gap-1.5 rounded-full px-2.5 text-[12.5px] font-medium" style={cat === k ? { background: c, color: '#fff' } : { background: 'var(--muted)' }}><MapPin aria-hidden="true" className="h-3.5 w-3.5" style={{ color: cat === k ? '#fff' : c }} />{k === 'outro' ? 'Outro' : CATEGORIAS[k].nome}</button>
                })}
              </div>
              <textarea value={nota} onChange={ev => setNota(ev.target.value)} rows={2} maxLength={300} placeholder="O que você viu" className="mt-2 w-full rounded-xl bg-muted px-3 py-2 outline-none focus-visible:shadow-[0_0_0_2px_var(--fy-600)]" />
              <label className="mt-2 flex h-20 cursor-pointer items-center justify-center gap-2 rounded-xl border-2 border-dashed border-[var(--border)] bg-cover bg-center text-muted-foreground" style={foto ? { backgroundImage: `url(${foto})` } : undefined}>
                <input type="file" accept="image/*" capture="environment" hidden onChange={async ev => { const f = ev.target.files?.[0]; if (f) setFoto(await comprime(f).catch(() => undefined)) }} />
                {!foto && <><Camera className="h-5 w-5" />Foto (opcional)</>}
              </label>
              <button type="button" onClick={salvar} className="fy-primary fy-focus mt-2 h-10 w-full rounded-full font-medium">Salvar alfinete</button>
            </>}
          </motion.div>
        )}
      </AnimatePresence>
    </>
  )
}
