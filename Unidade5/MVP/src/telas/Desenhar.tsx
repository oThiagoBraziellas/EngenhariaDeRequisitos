import { useMemo, useRef, useState } from 'react'
import { AnimatePresence, motion } from 'motion/react'
import { Mapa } from '../comp/Mapa'
import { aviso } from '../comp/Pecas'
import { Icone } from '../comp/Icone'
import { DATA_ATUAL, area, num } from '../lib/dados'
import { achaFazenda, muda, novoId, useEstado, useNdvi, useTalhoes } from '../lib/estado'
import { contornoAuto } from '../lib/indices'
import { areaHa, dentroDaArea, lngLatParaPct, perimetroKm, type LngLat } from '../lib/geo'
import { vai } from '../lib/rotas'

/** Lê o primeiro polígono de um GeoJSON ou KML (formatos em que o CAR é baixado). */
export function lePoligono(txt: string): LngLat[] | null {
  try {
    const j = JSON.parse(txt)
    const geoms: { type: string; coordinates: unknown }[] = []
    const junta = (o: { type?: string; features?: unknown[]; geometry?: unknown; geometries?: unknown[] }) => {
      if (!o) return
      if (o.type === 'FeatureCollection') o.features?.forEach(f => junta(f as never))
      else if (o.type === 'Feature') junta(o.geometry as never)
      else if (o.type === 'GeometryCollection') o.geometries?.forEach(g => junta(g as never))
      else if (o.type === 'Polygon' || o.type === 'MultiPolygon') geoms.push(o as never)
    }
    junta(j)
    const g = geoms[0]; if (!g) return null
    const anel = (g.type === 'Polygon' ? (g.coordinates as number[][][])[0] : (g.coordinates as number[][][][])[0][0])
    return anel.slice(0, -1).map(c => [c[0], c[1]] as LngLat)
  } catch {
    const m = txt.match(/<coordinates>([\s\S]*?)<\/coordinates>/i)
    if (!m) return null
    const pts = m[1].trim().split(/\s+/).map(s => s.split(',').map(Number)).filter(c => c.length >= 2 && c.every(isFinite)).map(c => [c[0], c[1]] as LngLat)
    if (pts.length > 3 && pts[0][0] === pts[pts.length - 1][0]) pts.pop()
    return pts.length >= 3 ? pts : null
  }
}

export function Desenhar({ faz }: { faz: string }) {
  const e = useEstado()
  const f = achaFazenda(e, faz)
  const ts = useTalhoes(e, faz)
  const [pts, setPts] = useState<LngLat[]>([])
  const [nome, setNome] = useState('')
  const [cult, setCult] = useState<'Soja' | 'Milho'>('Soja')
  const [camada, setCamada] = useState<'ndvi' | 'rgb'>('rgb')
  const [erro, setErro] = useState('')
  const [auto, setAuto] = useState(false)
  const arq = useRef<HTMLInputElement>(null)
  const pct = useMemo(() => pts.map(lngLatParaPct), [pts])
  const m = useNdvi(pts.length >= 3 && f?.cena ? { pct } : undefined, DATA_ATUAL)
  const ha = areaHa(pts)
  const cena = !!f?.cena
  const desenho = useMemo(() => ({
    pts,
    onAdd: (p: LngLat) => {
      if (cena && !dentroDaArea(p)) { setErro('Fora da imagem de satélite da fazenda.'); return }
      setErro('')
      if (auto) { setAuto(false); contornoAuto(p, DATA_ATUAL).then(c => { if (c) { setPts(c); aviso('Contorno sugerido: confira e ajuste os cantos') } else setErro('Não consegui achar a borda da lavoura nesse ponto.') }); return }
      setPts(q => [...q, p])
    },
    onMove: (i: number, p: LngLat) => setPts(q => q.map((x, k) => k === i ? p : x)),
  }), [pts, cena, auto])
  const enquadrar = useMemo(() => ts.length ? ts.flatMap(t => t.contorno) : f ? [[f.centro[0] - 0.008, f.centro[1] - 0.006], [f.centro[0] + 0.008, f.centro[1] + 0.006]] as LngLat[] : undefined, [ts, f])
  if (!f) return <div className="pagina"><p className="sub">Fazenda não encontrada. <a href="#/fazendas">Voltar</a></p></div>
  const padrao = 'Talhão ' + (ts.length + 1)

  const importar = async (arquivo: File) => {
    const p = lePoligono(await arquivo.text())
    if (!p) { setErro('Nenhum polígono no arquivo (use GeoJSON ou KML).'); return }
    if (cena && !p.some(dentroDaArea)) { setErro('O contorno fica fora da imagem da fazenda.'); return }
    setPts(p.length > 40 ? p.filter((_, i) => i % Math.ceil(p.length / 40) === 0) : p); setErro('')
  }
  const salvar = () => {
    const n = nome.trim() || padrao
    muda(x => ({ proprios: [...x.proprios, { id: novoId('P'), faz, nome: n, cult, pct }] }))
    aviso(n + ' salvo · ' + area(ha, e.unidade))
    vai('fazenda/' + faz)
  }

  return (
    <div className="tela-desenho">
      <div className="des-mapa">
        <Mapa data={DATA_ATUAL} camada={camada} livre={!cena} talhoes={ts} desenho={desenho} enquadrar={enquadrar} inicio={enquadrar}
          margem={innerWidth > 860 ? { top: 60, bottom: 60, left: 60, right: 60 } : 30} rotulo="Mapa para desenhar o talhão" />
        {cena && <div className="mapa-sobre mapa-ctl"><div className="seg" role="group" aria-label="Camada">
          <button aria-pressed={camada === 'rgb'} onClick={() => setCamada('rgb')}>Cor real</button>
          <button aria-pressed={camada === 'ndvi'} onClick={() => setCamada('ndvi')}>NDVI</button>
        </div></div>}
        <AnimatePresence>{!pts.length && <motion.div className="dica-mapa" initial={{ opacity: 0, y: -8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }}>Toque nos cantos do talhão</motion.div>}</AnimatePresence>
      </div>
      <section className="des-lado">
        <a className="voltar" href={ts.length ? '#/fazenda/' + faz : '#/fazendas'}><Icone n="voltar" c="p" />{ts.length ? f.nome : 'Fazendas'}</a>
        <h1>{ts.length ? 'Novo talhão' : 'Primeiro talhão'}</h1>
        <p className="sub">{f.nome}</p>
        <dl className="numeros">
          <div><dt>Área</dt><dd>{ha ? area(ha, e.unidade) : '-'}</dd></div>
          <div><dt>Perímetro</dt><dd>{pts.length > 2 ? num(perimetroKm(pts), 2) + ' km' : '-'}</dd></div>
          {cena && <div><dt>NDVI</dt><dd>{m ? num(m.media) : '-'}</dd></div>}
        </dl>
        {erro && <p className="erro" role="alert">{erro}</p>}
        <label className="rot" htmlFor="nome-t">Nome</label>
        <input id="nome-t" className="campo" value={nome} onChange={ev => setNome(ev.target.value)} placeholder={padrao} maxLength={30} />
        <label className="rot" id="cult-rot">Cultura</label>
        <div className="seg claro" role="group" aria-labelledby="cult-rot">
          {(['Soja', 'Milho'] as const).map(c => <button key={c} aria-pressed={cult === c} onClick={() => setCult(c)}>{c}</button>)}
        </div>
        <div className="bts">
          <button className="bt bt-c" disabled={!pts.length} onClick={() => setPts(q => q.slice(0, -1))}>Desfazer</button>
          <button className="bt bt-p" disabled={pts.length < 3} onClick={salvar}>Salvar</button>
        </div>
        <input ref={arq} type="file" accept=".geojson,.json,.kml" hidden onChange={ev => { const a = ev.target.files?.[0]; if (a) importar(a); ev.target.value = '' }} />
        {cena && <button className={'bt largo ' + (auto ? 'bt-p' : 'bt-c')} onClick={() => { setPts([]); setAuto(a => !a) }}>{auto ? 'Toque dentro da lavoura no mapa' : 'Sugerir contorno pelo satélite'}</button>}
        <button className="bt-txt" onClick={() => arq.current?.click()}><Icone n="upload" c="p" />Importar KML ou GeoJSON (CAR)</button>
      </section>
    </div>
  )
}
