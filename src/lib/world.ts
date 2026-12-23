import { geoCentroid, geoDistance } from 'd3-geo'
import { merge, mesh } from 'topojson-client'
import { presimplify, quantile, simplify } from 'topojson-simplify'
import type { GeometryCollection, MultiPolygon, Polygon, Topology } from 'topojson-specification'
import worldUrl from 'world-atlas/countries-50m.json?url'
import { toShape, type Shape } from './fastglobe'

/** Görünür alanın dışındaysa hiç çizmemek için her parçanın merkezi ve açısal yarıçapı tutulur. */
export interface Piece extends Shape { center: [number, number]; radius: number }
export interface Detail { land: Piece[]; borders: Piece[] }
/** Kabadan inceye üç ayrıntı seviyesi. */
export type World = [Detail, Detail, Detail]
export type WorldTopology = Topology<{ countries: GeometryCollection<object> }>

function piece(coordinates: GeoJSON.Position[]): Piece {
  const center = geoCentroid({ type: 'MultiPoint', coordinates })
  const radius = Math.max(...coordinates.map((c) => geoDistance(center, c as [number, number])))
  return { ...toShape(coordinates), center, radius }
}

export function buildWorld(source: WorldTopology): World {
  const weighted = presimplify(source)
  const detail = (keep: number): Detail => {
    const topo = keep < 1 ? simplify(weighted, quantile(weighted, keep)) : weighted
    const { countries } = topo.objects
    return {
      // Delikler (Hazar vb.) de ayrı halka olarak eklenir; evenodd dolgu onları oyar.
      land: merge(topo, countries.geometries as (Polygon | MultiPolygon)[])
        .coordinates.flat().filter((ring) => ring.length > 3).map(piece),
      borders: mesh(topo, countries, (a, b) => a !== b).coordinates.map(piece),
    }
  }
  return [detail(0.15), detail(0.3), detail(1)]
}

export async function loadWorld(): Promise<World> {
  const res = await fetch(worldUrl)
  if (!res.ok) throw new Error(`Harita yüklenemedi (HTTP ${res.status})`)
  return buildWorld((await res.json()) as WorldTopology)
}
