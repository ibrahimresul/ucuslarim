import { readFileSync } from 'node:fs'
import { geoContains, geoOrthographic } from 'd3-geo'
import { merge } from 'topojson-client'
import type { MultiPolygon, Polygon } from 'topojson-specification'
import { describe, expect, it } from 'vitest'
import { addRings, type View } from './fastglobe'
import { buildWorld, type WorldTopology } from './world'

const topology = JSON.parse(readFileSync('node_modules/world-atlas/countries-50m.json', 'utf8')) as WorldTopology
const land = merge(topology, topology.objects.countries.geometries as (Polygon | MultiPolygon)[])
const world = buildWorld(topology)

/** Yalnızca nokta toplayan sahte path; evenodd testini burada kendimiz yaparız. */
function rings(v: View) {
  const out: [number, number][][] = []
  addRings({
    moveTo: (x, y) => void out.push([[x, y]]),
    lineTo: (x, y) => void out.at(-1)!.push([x, y]),
    arc: (cx, cy, r) => { for (let i = 1; i < 90; i++) out.at(-1)!.push([cx + r * Math.cos(i * 4 * Math.PI / 180), cy + r * Math.sin(i * 4 * Math.PI / 180)]) },
    closePath: () => {},
  }, world[2].land, v)
  return out
}
function evenodd(rs: [number, number][][], x: number, y: number) {
  let inside = false
  for (const r of rs) for (let i = 0, j = r.length - 1; i < r.length; j = i++) {
    const [ax, ay] = r[j]!, [bx, by] = r[i]!
    if (ay > y !== by > y && x < ((bx - ax) * (y - ay)) / (by - ay) + ax) inside = !inside
  }
  return inside
}

describe('hızlı küre çizimi', () => {
  // Güney Pasifik özellikle var: arka kutup Avrasya'nın içine düşer, dolgunun ters dönme riski oradadır.
  const views: [string, number, number, number][] = [
    ['Türkiye', 32, 39, 500], ['Güney Pasifik', -110, -45, 500], ['Atlantik', -40, 30, 500],
    ['Antarktika', 0, -60, 500], ['tarih çizgisi', 179, 5, 500], ['yakın plan', 29, 41, 5000],
  ]
  it.each(views)('%s: kara ve deniz d3 ile aynı yerde', (_, lon, lat, radius) => {
    const v: View = { lon, lat, radius, cx: 540, cy: 540, width: 1080, height: 1080 }
    const rs = rings(v)
    const projection = geoOrthographic().scale(radius).translate([540, 540]).rotate([-lon, -lat])
    let wrong = 0, total = 0
    for (let x = 65; x < 1080; x += 95) for (let y = 65; y < 1080; y += 95) {
      if (Math.hypot(x - 540, y - 540) > radius * 0.97) continue
      total++
      if (evenodd(rs, x, y) !== geoContains(land, projection.invert!([x, y])!)) wrong++
    }
    expect(total).toBeGreaterThan(50)
    // Kıyıya bir pikselden yakın tek tük noktalarda yuvarlama farkı olabilir.
    expect(wrong).toBeLessThanOrEqual(1)
  })
})
