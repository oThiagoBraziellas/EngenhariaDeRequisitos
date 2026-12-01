import { useEffect, useRef, useState } from 'react'
import * as maplibregl from 'maplibre-gl'
import type { GeoJSONSource, ImageSource, MapLayerMouseEvent } from 'maplibre-gl'
import 'maplibre-gl/dist/maplibre-gl.css'
import workerUrl from 'maplibre-gl/dist/maplibre-gl-worker.mjs?worker&url'

// o Vite empacota o worker do MapLibre (com as dependências) num arquivo próprio
maplibregl.setWorkerUrl(workerUrl)
import { IMAGENS, corNdvi, type Prioridade, type Talhao } from '../lib/dados'
import { BBOX, CANTOS_CENA, aoLongo, type LngLat } from '../lib/geo'

export interface Pino { id: string; pos: LngLat; nome: string; sub: string; alertas: number; cor: string }
export interface ParadaMapa { pos: LngLat; pri: Prioridade; feita?: boolean; ativa?: boolean }
interface Props {
  data: string
  camada: 'ndvi' | 'rgb'
  talhoes?: Talhao[]
  priPorTalhao?: Record<string, Prioridade | undefined>
  sel?: string
  onTalhao?: (id: string) => void
  manchas?: { pos: LngLat; cor: string; rot?: string }[]
  soloOpacidade?: number
  /** linhas GeoJSON (curvas de nível); propriedade mestra = linha mais grossa */
  linhas?: { type: 'FeatureCollection'; features: unknown[] }
  /** terreno em 3D (inclina o mapa) */
  tresD?: boolean
  /** fundo: satélite (padrão) ou mapa claro com estradas */
  base?: 'sat' | 'claro'
  rota?: { sede: LngLat; paradas: ParadaMapa[] }
  eu?: LngLat | null
  desenho?: { pts: LngLat[]; onAdd: (p: LngLat) => void; onMove: (i: number, p: LngLat) => void }
  enquadrar?: LngLat[]
  interativo?: boolean
  rotulo?: string
  folga?: number
  margem?: number | { top: number; bottom: number; left: number; right: number }
  extra?: 'solo' | 'relevo' | null
  soloUrl?: string
  /** cantos da imagem extra quando ela não cobre a cena inteira (relevo do talhão) */
  soloCantos?: [LngLat, LngLat, LngLat, LngLat]
  /** sem limite de área e sem escurecer fora da cena (mapa das fazendas) */
  livre?: boolean
  inicio?: LngLat[]
  pinos?: Pino[]
  onPino?: (id: string) => void
  ndviPorTalhao?: Record<string, number>
  destaque?: string
  onDestaque?: (id: string | null) => void
  pontos?: { pos: LngLat; ok: boolean }[]
  onClique?: (p: LngLat) => void
}

const BASE = import.meta.env.BASE_URL
const url = (d: string, c: 'ndvi' | 'rgb') => BASE + IMAGENS[d][c]
const vazio = { type: 'FeatureCollection' as const, features: [] }

function caixaDe(q?: LngLat[]): [LngLat, LngLat] | undefined {
  if (!q?.length) return undefined
  const xs = q.map(a => a[0]), ys = q.map(a => a[1])
  return [[Math.min(...xs) - 0.004, Math.min(...ys) - 0.003], [Math.max(...xs) + 0.004, Math.max(...ys) + 0.003]]
}
function el(cls: string, txt = '') { const d = document.createElement('div'); d.className = cls; d.textContent = txt; return d }
const CHECK = '<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg>'
// alfinete das manchas detectadas (ponta embaixo, no ponto exato)
const PINO = (cor: string) => `<svg viewBox="0 0 24 32" width="26" height="34" aria-hidden="true"><path d="M12 31s10-10.6 10-18.5A10 10 0 0 0 2 12.5C2 20.4 12 31 12 31Z" fill="${cor}" stroke="#fff" stroke-width="2"/><circle cx="12" cy="12.5" r="3.8" fill="#fff"/></svg>`
function parada(cls: string, n: number, feita?: boolean) { const d = el(cls, feita ? '' : String(n)); if (feita) d.innerHTML = CHECK; return d }

export function Mapa(p: Props) {
  const caixa = useRef<HTMLDivElement>(null)
  const mapa = useRef<maplibregl.Map | null>(null)
  const marc = useRef<Record<string, maplibregl.Marker[]>>({})
  const lado = useRef<'a' | 'b'>('a')
  const [pronto, setPronto] = useState(false)
  const cb = useRef(p); cb.current = p

  // cria o mapa uma vez
  useEffect(() => {
    const m = new maplibregl.Map({
      container: caixa.current!,
      style: {
        version: 8,
        sources: {
          fundo: {
            type: 'raster', tileSize: 256, maxzoom: 18,
            tiles: ['https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}'],
            attribution: 'Fundo: Esri World Imagery · Cenas: Copernicus Sentinel-2',
          },
          claro: { type: 'raster', tileSize: 256, maxzoom: 19, tiles: ['https://a.basemaps.cartocdn.com/light_all/{z}/{x}/{y}@2x.png', 'https://b.basemaps.cartocdn.com/light_all/{z}/{x}/{y}@2x.png'], attribution: '© OpenStreetMap · © CARTO' },
          'cena-a': { type: 'image', url: url(p.data, p.camada), coordinates: CANTOS_CENA },
          'cena-b': { type: 'image', url: url(p.data, p.camada), coordinates: CANTOS_CENA },
          talhoes: { type: 'geojson', data: vazio },
          rota: { type: 'geojson', data: vazio },
          desenho: { type: 'geojson', data: vazio },
          linhas: { type: 'geojson', data: vazio },
          fora: { type: 'geojson', data: { type: 'Feature', properties: {}, geometry: { type: 'Polygon', coordinates: [[[-180, -85], [180, -85], [180, 85], [-180, 85], [-180, -85]], [...CANTOS_CENA, CANTOS_CENA[0]]] } } },
          relevo: { type: 'raster-dem', tiles: ['https://s3.amazonaws.com/elevation-tiles-prod/terrarium/{z}/{x}/{y}.png'], encoding: 'terrarium', tileSize: 256, maxzoom: 14, attribution: 'Relevo: Mapzen Terrain Tiles (AWS)' },
          solo: { type: 'image', url: url(p.data, 'ndvi'), coordinates: CANTOS_CENA },
        },
        layers: [
          { id: 'chao', type: 'background', paint: { 'background-color': '#DDE3DC' } },
          { id: 'fundo', type: 'raster', source: 'fundo', paint: { 'raster-saturation': -0.25 } },
          { id: 'claro', type: 'raster', source: 'claro', layout: { visibility: 'none' } },
          { id: 'cena-a', type: 'raster', source: 'cena-a', layout: { visibility: p.livre ? 'none' : 'visible' }, paint: { 'raster-opacity': 1, 'raster-opacity-transition': { duration: 650, delay: 0 }, 'raster-fade-duration': 0 } },
          { id: 'cena-b', type: 'raster', source: 'cena-b', layout: { visibility: p.livre ? 'none' : 'visible' }, paint: { 'raster-opacity': 0, 'raster-opacity-transition': { duration: 650, delay: 0 }, 'raster-fade-duration': 0 } },
          { id: 'fora', type: 'fill', source: 'fora', layout: { visibility: p.livre ? 'none' : 'visible' }, paint: { 'fill-color': '#0F1A14', 'fill-opacity': 0.55 } },
          { id: 'relevo', type: 'hillshade', source: 'relevo', layout: { visibility: 'none' }, paint: { 'hillshade-exaggeration': 1, 'hillshade-shadow-color': '#1B2A20', 'hillshade-highlight-color': '#F3E9C6', 'hillshade-accent-color': '#5A6453' } },
          { id: 'solo', type: 'raster', source: 'solo', layout: { visibility: 'none' }, paint: { 'raster-opacity': 0.85, 'raster-resampling': 'nearest' } },
          { id: 'tal-fill', type: 'fill', source: 'talhoes', paint: { 'fill-color': ['coalesce', ['get', 'cor'], '#FFFFFF'], 'fill-opacity': ['case', ['has', 'cor'], ['case', ['get', 'sel'], 0.45, 0.4], ['get', 'sel'], 0.1, 0.04], 'fill-opacity-transition': { duration: 250, delay: 0 } } },
          { id: 'tal-linha', type: 'line', source: 'talhoes', paint: { 'line-color': '#FFFFFF', 'line-width': ['case', ['get', 'sel'], 4, 1.6], 'line-width-transition': { duration: 250, delay: 0 } } },
          { id: 'curvas', type: 'line', source: 'linhas', paint: { 'line-color': '#fff7e0', 'line-opacity': 0.85, 'line-width': ['case', ['get', 'mestra'], 1.8, 0.8] } },
          { id: 'rota-sombra', type: 'line', source: 'rota', layout: { 'line-cap': 'round', 'line-join': 'round' }, paint: { 'line-color': '#0F1A14', 'line-width': 7, 'line-opacity': 0.45 } },
          { id: 'rota', type: 'line', source: 'rota', layout: { 'line-cap': 'round', 'line-join': 'round' }, paint: { 'line-color': '#FFFFFF', 'line-width': 3.5, 'line-dasharray': [2, 1.4] } },
          { id: 'des-fill', type: 'fill', source: 'desenho', paint: { 'fill-color': '#FFFFFF', 'fill-opacity': 0.25 } },
          { id: 'des-linha', type: 'line', source: 'desenho', paint: { 'line-color': '#FFFFFF', 'line-width': 3 } },
        ],
      },
      bounds: caixaDe(p.inicio || p.enquadrar) || [[BBOX[0], BBOX[1]], [BBOX[2], BBOX[3]]],
      fitBoundsOptions: { padding: 40 },
      maxBounds: p.livre ? undefined : [[BBOX[0] - 0.08, BBOX[1] - 0.06], [BBOX[2] + 0.08, BBOX[3] + 0.06]],
      attributionControl: { compact: true },
      dragRotate: false, pitchWithRotate: false, touchPitch: false,
      cooperativeGestures: false,
    })
    m.touchZoomRotate.disableRotation()
    m.addControl(new maplibregl.NavigationControl({ showCompass: false }), 'top-right')
    // não espera os ladrilhos do fundo: basta o estilo estar carregado
    const marca = () => { if (m.isStyleLoaded()) setPronto(true) }
    m.on('load', () => setPronto(true)); m.on('styledata', marca); m.on('idle', marca)
    m.on('click', 'tal-fill', (e: MapLayerMouseEvent) => { const id = e.features?.[0]?.properties?.id; if (id && cb.current.onTalhao) cb.current.onTalhao(id) })
    m.on('mouseenter', 'tal-fill', () => { if (cb.current.onTalhao) m.getCanvas().style.cursor = 'pointer' })
    m.on('mouseleave', 'tal-fill', () => { m.getCanvas().style.cursor = ''; cb.current.onDestaque?.(null) })
    m.on('mousemove', 'tal-fill', (e: MapLayerMouseEvent) => { const id = e.features?.[0]?.properties?.id; if (id && id !== cb.current.destaque) cb.current.onDestaque?.(id) })
    m.on('click', (e: maplibregl.MapMouseEvent) => { const d = cb.current.desenho; if (d) d.onAdd([e.lngLat.lng, e.lngLat.lat]); cb.current.onClique?.([e.lngLat.lng, e.lngLat.lat]) })
    const longe = () => caixa.current?.classList.toggle('longe', m.getZoom() < 11.5)
    m.on('zoom', longe); longe()
    mapa.current = m
    const ro = new ResizeObserver(() => m.resize()); ro.observe(caixa.current!)
    return () => { ro.disconnect(); m.remove(); mapa.current = null }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  const troca = (grupo: string, novos: maplibregl.Marker[]) => {
    marc.current[grupo]?.forEach(x => x.remove())
    marc.current[grupo] = novos
  }

  // cena: cruza a imagem nova por cima da anterior
  useEffect(() => {
    const m = mapa.current; if (!m || !pronto) return
    const prox = lado.current === 'a' ? 'b' : 'a'
    const src = m.getSource('cena-' + prox) as ImageSource
    const u = url(p.data, p.camada)
    const im = new Image()
    im.onload = () => {
      src.updateImage({ url: u, coordinates: CANTOS_CENA })
      m.setPaintProperty('cena-' + prox, 'raster-opacity', 1)
      m.setPaintProperty('cena-' + lado.current, 'raster-opacity', 0)
      lado.current = prox
    }
    im.src = u
  }, [p.data, p.camada, pronto])

  // talhões e rótulos-placa
  useEffect(() => {
    const m = mapa.current; if (!m || !pronto) return
    const ts = p.talhoes || []
    ;(m.getSource('talhoes') as GeoJSONSource).setData({
      type: 'FeatureCollection',
      features: ts.map(t => ({ type: 'Feature', properties: { id: t.id, pri: p.priPorTalhao?.[t.id] || 'ok', sel: t.id === p.sel || t.id === p.destaque, ...(p.ndviPorTalhao?.[t.id] != null ? { cor: corNdvi(p.ndviPorTalhao[t.id]) } : {}) }, geometry: { type: 'Polygon', coordinates: [[...t.contorno, t.contorno[0]]] } })),
    })
    troca('tal', ts.map(t => {
      const d = el('rot-tal ' + (p.priPorTalhao?.[t.id] === 'alta' ? 'alta ' : '') + (t.id === p.sel || t.id === p.destaque ? 'sel' : ''), t.nome)
      d.setAttribute('role', 'button'); d.setAttribute('aria-label', t.nome); d.tabIndex = cb.current.onTalhao ? 0 : -1
      d.onclick = ev => { ev.stopPropagation(); cb.current.onTalhao?.(t.id) }
      d.onkeydown = ev => { if (ev.key === 'Enter') cb.current.onTalhao?.(t.id) }
      if (!cb.current.onTalhao) d.style.pointerEvents = 'none'
      if (!p.rota) return new maplibregl.Marker({ element: d }).setLngLat(t.centro).addTo(m)
      const topo = t.contorno.reduce((a, q) => q[1] > a[1] ? q : a, t.contorno[0])
      return new maplibregl.Marker({ element: d, anchor: 'bottom', offset: [0, -4] }).setLngLat([t.centro[0] * 0.5 + topo[0] * 0.5, topo[1]]).addTo(m)
    }))
  }, [p.talhoes, p.priPorTalhao, p.sel, p.destaque, p.ndviPorTalhao, !!p.rota, pronto])

  // manchas detectadas
  useEffect(() => {
    const m = mapa.current; if (!m || !pronto) return
    troca('mancha', (p.manchas || []).map(c => { const d = el('mancha'); d.innerHTML = PINO(c.cor); if (c.rot) d.title = c.rot; return new maplibregl.Marker({ element: d, anchor: 'bottom' }).setLngLat(c.pos).addTo(m) }))
  }, [p.manchas, pronto])

  // rota: a linha se desenha da sede até o último ponto
  const chaveRota = JSON.stringify(p.rota?.paradas.map(x => x.pos))
  useEffect(() => {
    const m = mapa.current; if (!m || !pronto) return
    const src = m.getSource('rota') as GeoJSONSource
    if (!p.rota) { src.setData(vazio); troca('rota', []); return }
    const cam = [p.rota.sede, ...p.rota.paradas.map(x => x.pos)]
    let raf = 0; const t0 = performance.now(), dur = 1100
    const passo = (t: number) => {
      const f = Math.min(1, (t - t0) / dur), e = 1 - Math.pow(1 - f, 3)
      const parcial: LngLat[] = []
      if (cam.length > 1) { for (let i = 0; i <= 40; i++) parcial.push(aoLongo(cam, (i / 40) * e)) }
      src.setData({ type: 'Feature', properties: {}, geometry: { type: 'LineString', coordinates: parcial } })
      if (f < 1) raf = requestAnimationFrame(passo)
    }
    raf = requestAnimationFrame(passo)
    return () => cancelAnimationFrame(raf)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [chaveRota, pronto])
  useEffect(() => {
    const m = mapa.current; if (!m || !pronto || !p.rota) return
    troca('rota', [
      new maplibregl.Marker({ element: el('sede') }).setLngLat(p.rota.sede).addTo(m),
      ...p.rota.paradas.map((x, i) => new maplibregl.Marker({ element: parada('parada ' + x.pri + (x.feita ? ' feita' : '') + (x.ativa ? ' ativa' : ''), i + 1, x.feita) }).setLngLat(x.pos).addTo(m)),
    ])
  }, [p.rota, pronto])

  // camadas extras: relevo (RF23) e uso do solo (RF22)
  useEffect(() => {
    const m = mapa.current; if (!m || !pronto) return
    m.setLayoutProperty('relevo', 'visibility', p.extra === 'relevo' ? 'visible' : 'none')
    if (p.soloUrl) (m.getSource('solo') as ImageSource).updateImage({ url: p.soloUrl, coordinates: p.soloCantos || CANTOS_CENA })
    m.setLayoutProperty('solo', 'visibility', p.extra === 'solo' && p.soloUrl ? 'visible' : 'none')
    m.setPaintProperty('solo', 'raster-opacity', p.soloOpacidade ?? 0.85)
    m.setPaintProperty('cena-a', 'raster-opacity', p.extra === 'relevo' ? 0 : lado.current === 'a' ? 1 : 0)
    m.setPaintProperty('cena-b', 'raster-opacity', p.extra === 'relevo' ? 0 : lado.current === 'b' ? 1 : 0)
  }, [p.extra, p.soloUrl, p.soloOpacidade, pronto])

  // pinos das fazendas
  useEffect(() => {
    const m = mapa.current; if (!m || !pronto) return
    troca('pino', (p.pinos || []).map(f => {
      const d = document.createElement('button'); d.className = 'pino' + (f.id === 'novo' ? ' fixo' : ''); d.type = 'button'
      d.setAttribute('aria-label', f.nome + ', ' + f.sub)
      d.innerHTML = `<i style="background:${f.cor}"></i><span><b></b><small></small></span>${f.alertas ? `<em>${f.alertas}</em>` : ''}`
      d.querySelector('b')!.textContent = f.nome; d.querySelector('small')!.textContent = f.sub
      d.onclick = ev => { ev.stopPropagation(); cb.current.onPino?.(f.id) }
      return new maplibregl.Marker({ element: d, anchor: 'bottom' }).setLngLat(f.pos).addTo(m)
    }))
  }, [p.pinos, pronto])

  // pontos de inspeção
  useEffect(() => {
    const m = mapa.current; if (!m || !pronto) return
    troca('ponto', (p.pontos || []).map(x => new maplibregl.Marker({ element: el('ponto-insp ' + (x.ok ? 'ok' : 'nao')) }).setLngLat(x.pos).addTo(m)))
  }, [p.pontos, pronto])

  // curvas de nível
  useEffect(() => {
    const m = mapa.current; if (!m || !pronto) return
    ;(m.getSource('linhas') as GeoJSONSource).setData((p.linhas || vazio) as never)
  }, [p.linhas, pronto])

  // fundo claro com estradas: esconde o satélite e as cenas
  useEffect(() => {
    const m = mapa.current; if (!m || !pronto) return
    const claro = p.base === 'claro'
    m.setLayoutProperty('claro', 'visibility', claro ? 'visible' : 'none')
    m.setLayoutProperty('fundo', 'visibility', claro ? 'none' : 'visible')
    for (const c of ['cena-a', 'cena-b']) m.setLayoutProperty(c, 'visibility', claro || p.livre ? 'none' : 'visible')
  }, [p.base, p.livre, pronto])

  // terreno 3D
  useEffect(() => {
    const m = mapa.current; if (!m || !pronto) return
    if (p.tresD) { m.setTerrain({ source: 'relevo', exaggeration: 3 }); m.dragRotate.enable(); m.easeTo({ pitch: 62, bearing: -20, duration: 1200 }) }
    else { m.setTerrain(null); m.easeTo({ pitch: 0, bearing: 0, duration: 800 }) }
  }, [p.tresD, pronto])

  // posição atual
  useEffect(() => {
    const m = mapa.current; if (!m || !pronto) return
    troca('eu', p.eu ? [new maplibregl.Marker({ element: el('eu') }).setLngLat(p.eu).addTo(m)] : [])
  }, [p.eu, pronto])

  // desenho de talhão: cantos arrastáveis
  const nDes = p.desenho?.pts.length ?? -1
  useEffect(() => {
    const m = mapa.current; if (!m || !pronto) return
    const pts = p.desenho?.pts || []
    ;(m.getSource('desenho') as GeoJSONSource).setData(pts.length >= 2
      ? { type: 'Feature', properties: {}, geometry: { type: 'Polygon', coordinates: [[...pts, pts[0]]] } } : vazio)
    m.getCanvas().style.cursor = p.desenho ? 'crosshair' : ''
  }, [p.desenho, pronto])
  useEffect(() => {
    const m = mapa.current; if (!m || !pronto) return
    const pts = cb.current.desenho?.pts || []
    troca('vert', pts.map((q, i) => {
      const k = new maplibregl.Marker({ element: el('vert'), draggable: true }).setLngLat(q).addTo(m)
      k.getElement().setAttribute('aria-label', 'Canto ' + (i + 1))
      k.on('drag', () => { const l = k.getLngLat(); cb.current.desenho?.onMove(i, [l.lng, l.lat]) })
      k.getElement().addEventListener('click', (ev: MouseEvent) => ev.stopPropagation())
      return k
    }))
  }, [nDes, pronto])

  // enquadramento
  const chaveEnq = JSON.stringify(p.enquadrar)
  useEffect(() => {
    const m = mapa.current; if (!m || !pronto || !p.enquadrar?.length) return
    const b = new maplibregl.LngLatBounds(p.enquadrar[0], p.enquadrar[0])
    p.enquadrar.forEach(q => b.extend(q))
    const w = caixa.current?.clientWidth || 0
    const pad = p.margem != null ? p.margem : w > 760 ? { top: 110, bottom: 190, left: 60, right: 60 + (p.folga || 0) } : { top: 70, bottom: 150, left: 30, right: 30 }
    m.fitBounds(b, { padding: pad, maxZoom: p.enquadrar.length === 1 ? 15.5 : 14.6, duration: 1400, essential: true })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [chaveEnq, pronto])

  useEffect(() => {
    const m = mapa.current; if (!m) return
    const on = p.interativo !== false
    for (const h of [m.dragPan, m.scrollZoom, m.doubleClickZoom, m.touchZoomRotate, m.boxZoom, m.keyboard]) { if (on) h.enable(); else h.disable() }
  }, [p.interativo])

  return <div ref={caixa} className="mapa" role="region" aria-label={p.rotulo || 'Mapa da fazenda'} />
}
