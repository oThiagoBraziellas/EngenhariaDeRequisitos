import { CATEGORIAS, CLIMA, DATA_ATUAL, FAZENDAS, area, ddmm, num, type Alerta, type Talhao, type Unidade } from './dados'
import { analisaRelevo, balancoHidrico, classeDecliv, kcDaFase, nivelRisco, produtividade, riscoPragas } from './analise'
import { ZONAS5, pintaIndice, zonas5 } from './indices'

/* PDF de uma página do talhão (janela de impressão do navegador, "Salvar como PDF"). */

function recorte(t: Talhao, url: string) {
  const xs = t.pct.map(p => p[0]), ys = t.pct.map(p => p[1])
  const cx = (Math.min(...xs) + Math.max(...xs)) / 2, cy = (Math.min(...ys) + Math.max(...ys)) / 2
  const k = Math.min(9, 90 / Math.max(Math.max(...xs) - Math.min(...xs), Math.max(...ys) - Math.min(...ys)))
  return `background-image:url(${url});background-size:${k * 100}% auto;background-position:${(cx * k - 50) / (k - 1)}% ${(cy * k - 50) / (k - 1)}%`
}
const esc = (s: string) => s.replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]!))

export async function pdfTalhao(t: Talhao, alertas: Alerta[], u: Unidade) {
  const w = window.open('', '_blank'); if (!w) return false
  w.document.write('<p style="font:14px system-ui;margin:40px">Montando o relatório…</p>')
  const [nd, z, rel] = await Promise.all([pintaIndice(t.pct, DATA_ATUAL, 'ndvi'), zonas5(t.pct, DATA_ATUAL), analisaRelevo(t.contorno).catch(() => null)])
  const bal = balancoHidrico(CLIMA, t.centro[1], kcDaFase(t.cult, 'Pleno vigor'))
  const pr = riscoPragas(t.cult, CLIMA, 'Pleno vigor').slice(0, 4)
  const prod = produtividade(t.cult, nd.media)
  const cor = (c: readonly number[]) => `rgb(${c.join(',')})`
  w.document.open()
  w.document.write(`<!doctype html><html lang="pt-BR"><meta charset="utf-8"><title>${esc(t.nome)} · relatório AGROAI</title>
<style>@page{size:A4;margin:12mm}*{box-sizing:border-box}body{font:12px/1.4 system-ui,sans-serif;color:#131a15;margin:0}h1{font-size:22px;margin:0}h2{font-size:12.5px;margin:12px 0 6px;color:#1f5a3a;text-transform:uppercase;letter-spacing:.04em}
.top{display:flex;justify-content:space-between;align-items:flex-end;border-bottom:2px solid #1f5a3a;padding-bottom:6px}.g{display:grid;gap:10px}.g2{grid-template-columns:1fr 1fr}.g4{grid-template-columns:repeat(4,1fr)}
.n{background:#f2f4f2;border-radius:8px;padding:6px 8px}.n b{display:block;font-size:16px}.m{height:200px;border-radius:8px;background-color:#e6e8e6;background-repeat:no-repeat;image-rendering:pixelated}
.bar{display:flex;height:10px;border-radius:5px;overflow:hidden}li{margin:2px 0}ul{padding-left:16px;margin:4px 0}i.q{display:inline-block;width:10px;height:10px;border-radius:2px;margin-right:4px;vertical-align:-1px}small{color:#646d67}</style>
<div class="top"><div><h1>${esc(t.nome)}</h1><small>${esc(FAZENDAS[0].nome)} · ${esc(FAZENDAS[0].mun)} · ${t.cult} · ${area(t.ha, u)}</small></div><small>Imagem Sentinel-2 de ${ddmm(DATA_ATUAL)} · AGROAI</small></div>
<div class="g g4" style="margin-top:10px"><div class="n">NDVI médio<b>${num(nd.media)}</b></div><div class="n">Água<b>${bal.status}</b></div><div class="n">Produtividade est.<b>${num(prod, 0)} sc/ha</b></div><div class="n">Alertas<b>${alertas.length}</b></div></div>
<div class="g g2"><div><h2>Vigor (NDVI)</h2><div class="m" style="${recorte(t, nd.url)}"></div></div><div><h2>Zonas de manejo</h2><div class="m" style="${recorte(t, z.url)}"></div>
<div class="bar" style="margin-top:6px">${ZONAS5.map((zz, i) => `<span style="width:${z.frac[i] * 100}%;background:${cor(zz.cor)}"></span>`).join('')}</div>
<small>${ZONAS5.map((zz, i) => `<i class="q" style="background:${cor(zz.cor)}"></i>${zz.nome} ${area(z.frac[i] * t.ha, u)}`).join(' · ')}</small></div></div>
<div class="g g2"><div><h2>Alertas da IA</h2><ul>${alertas.map(a => `<li><i class="q" style="background:${CATEGORIAS[a.cat].cor}"></i><b>${esc(a.tipo)}</b> (${a.pri}, ${a.conf}%): ${esc(a.acao)}</li>`).join('') || '<li>Nenhum</li>'}</ul>
<h2>Risco de pragas pelo clima</h2><ul>${pr.map(r => `<li><b>${esc(r.nome)}</b>: ${nivelRisco(r.risco).toLowerCase()} · ${esc(r.olhar)}</li>`).join('')}</ul></div>
<div><h2>Água (14 dias)</h2><p>Chuva ${num(bal.chuva, 0)} mm · consumo da cultura ${num(bal.etc, 0)} mm · saldo ${num(bal.saldo, 0)} mm.</p>
<h2>Relevo</h2><p>${rel ? `Altitude de ${num(rel.min, 0)} a ${num(rel.max, 0)} m · declividade média ${num(rel.dec, 1)}% (${classeDecliv(rel.dec)})` : 'Sem dados de relevo (sem internet).'}</p>
<h2>Recomendações</h2><ul>${alertas.slice(0, 3).map(a => `<li>${esc(a.acao)}</li>`).join('')}${pr.filter(r => r.risco >= 0.5).map(r => `<li>Monitorar ${esc(r.nome.toLowerCase())}: ${esc(r.olhar)}</li>`).join('')}${bal.indice >= 0.15 ? '<li>Acompanhar a falta de água nas partes altas</li>' : ''}</ul></div></div>
<p style="margin-top:10px"><small>Tipos de alerta, risco de pragas, água e produtividade são estimativas para orientar a inspeção no campo.</small></p>
<script>setTimeout(()=>print(),400)</script></html>`)
  w.document.close()
  return true
}
