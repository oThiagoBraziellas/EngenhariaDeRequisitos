import { useEffect, useState } from 'react'

/* Previsão real (Open-Meteo, sem chave) para os próximos 7 dias e janela de pulverização por hora.
   Critérios usuais de boa aplicação: vento 3 a 10 km/h, sem chuva, umidade ≥ 50%, temperatura < 30 °C e Delta T entre 2 e 8. */

export interface Hora { h: string; t: number; ur: number; vento: number; chuva: number; dt: number; boa: boolean; motivo: string }
export interface Dia { d: string; tmax: number; tmin: number; chuva: number; horasBoas: number; melhor?: string; horas: Hora[] }

/** Temperatura de bulbo úmido (Stull 2011), para o Delta T. */
const bulboUmido = (t: number, ur: number) =>
  t * Math.atan(0.151977 * Math.sqrt(ur + 8.313659)) + Math.atan(t + ur) - Math.atan(ur - 1.676331) + 0.00391838 * ur ** 1.5 * Math.atan(0.023101 * ur) - 4.686035

function avalia(t: number, ur: number, vento: number, chuva: number) {
  const dt = t - bulboUmido(t, ur)
  const ruim = chuva > 0.1 ? 'chuva' : vento > 10 ? 'vento forte' : vento < 3 ? 'vento fraco (inversão)' : t >= 30 ? 'calor' : ur < 50 ? 'ar seco' : dt > 8 ? 'Delta T alto' : dt < 2 ? 'Delta T baixo' : ''
  return { dt, boa: !ruim, motivo: ruim || 'boa' }
}

let cache: Promise<Dia[]> | null = null
export function previsao(lat: number, lng: number): Promise<Dia[]> {
  if (cache) return cache
  const u = `https://api.open-meteo.com/v1/forecast?latitude=${lat.toFixed(3)}&longitude=${lng.toFixed(3)}&hourly=temperature_2m,relative_humidity_2m,wind_speed_10m,precipitation&daily=temperature_2m_max,temperature_2m_min,precipitation_sum&forecast_days=7&timezone=America%2FSao_Paulo`
  cache = fetch(u).then(r => { if (!r.ok) throw new Error('previsão ' + r.status); return r.json() }).then(j => {
    const H = j.hourly
    const horas: Hora[] = H.time.map((h: string, i: number) => ({ h, t: H.temperature_2m[i], ur: H.relative_humidity_2m[i], vento: H.wind_speed_10m[i], chuva: H.precipitation[i], ...avalia(H.temperature_2m[i], H.relative_humidity_2m[i], H.wind_speed_10m[i], H.precipitation[i]) }))
    return j.daily.time.map((d: string, i: number) => {
      // só horário de trabalho: 6 h às 19 h
      const hs = horas.filter(x => x.h.startsWith(d) && +x.h.slice(11, 13) >= 6 && +x.h.slice(11, 13) <= 19)
      const boas = hs.filter(x => x.boa)
      return { d, tmax: j.daily.temperature_2m_max[i], tmin: j.daily.temperature_2m_min[i], chuva: j.daily.precipitation_sum[i], horasBoas: boas.length, melhor: boas[0]?.h.slice(11, 16), horas: hs }
    })
  })
  cache.catch(() => { cache = null })
  return cache
}

export function usePrevisao(lat: number, lng: number) {
  const [p, setP] = useState<Dia[] | null | 'erro'>(null)
  useEffect(() => { let v = true; previsao(lat, lng).then(r => { if (v) setP(r) }).catch(() => { if (v) setP('erro') }); return () => { v = false } }, [lat, lng])
  return p
}
