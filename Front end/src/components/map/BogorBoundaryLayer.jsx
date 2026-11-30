import { memo, useEffect, useMemo, useState } from 'react'
import { apiFetch } from '../../utils/api'
import { useMapLibre } from './mapContext'

const SOURCE_ID = 'bogor-boundary'
const MASK_SOURCE_ID = 'bogor-outside-mask-source'
const MASK_LAYER_ID = 'bogor-outside-mask'
const FILL_LAYER_ID = 'bogor-boundary-fill'
const LINE_LAYER_ID = 'bogor-boundary-line'

// Cincin luar dunia (CCW) untuk membuat Inverted Polygon Mask di luar poligon administratif Kota Bogor
const WORLD_OUTER_RING = [
  [-180, -85],
  [180, -85],
  [180, 85],
  [-180, 85],
  [-180, -85],
]

function normalizeClosedRing(rawRing) {
  if (!Array.isArray(rawRing) || rawRing.length < 3) return null
  const pts = rawRing
    .map((coord) =>
      Array.isArray(coord) && coord.length >= 2
        ? [Number(coord[0]), Number(coord[1])]
        : null,
    )
    .filter((pt) => pt && Number.isFinite(pt[0]) && Number.isFinite(pt[1]))

  if (pts.length < 3) return null
  const first = pts[0]
  const last = pts[pts.length - 1]
  if (first[0] !== last[0] || first[1] !== last[1]) {
    pts.push([first[0], first[1]])
  }
  return pts
}

function ringSignedArea(ring) {
  let area = 0
  for (let i = 0; i < ring.length - 1; i += 1) {
    const [x1, y1] = ring[i]
    const [x2, y2] = ring[i + 1]
    area += x1 * y2 - x2 * y1
  }
  return area / 2
}

/**
 * Membangun GeoJSON Inverted Polygon (seluruh dunia dikurangi poligon 6 kecamatan Kota Bogor)
 * dengan arah putaran (winding order) berlawanan (CW untuk lubang) agar Earcut MapLibre GL
 * selalu memotong area Kota Bogor secara presisi tanpa artefak.
 */
function buildInvertedBogorMask(featureCollection) {
  const features = featureCollection?.features
  if (!Array.isArray(features) || features.length === 0) return null

  const holeRings = []
  for (const feat of features) {
    const geom = feat?.geometry
    if (!geom) continue
    if (geom.type === 'Polygon' && Array.isArray(geom.coordinates?.[0])) {
      const ring = normalizeClosedRing(geom.coordinates[0])
      if (ring) {
        holeRings.push(ringSignedArea(ring) > 0 ? [...ring].reverse() : ring)
      }
    } else if (geom.type === 'MultiPolygon' && Array.isArray(geom.coordinates)) {
      for (const poly of geom.coordinates) {
        const ring = normalizeClosedRing(poly?.[0])
        if (ring) {
          holeRings.push(ringSignedArea(ring) > 0 ? [...ring].reverse() : ring)
        }
      }
    }
  }

  if (holeRings.length === 0) return null

  return {
    type: 'FeatureCollection',
    features: [
      {
        type: 'Feature',
        properties: { name: 'Outside Kota Bogor Mask' },
        geometry: {
          type: 'Polygon',
          coordinates: [WORLD_OUTER_RING, ...holeRings],
        },
      },
    ],
  }
}

function resolveBoundaryBeforeId(map) {
  const styleLayers = map.getStyle()?.layers || []
  for (const layer of styleLayers) {
    if (!layer?.id) continue
    if (
      layer.id.startsWith('navigation-route') ||
      layer.id === 'building-3d' ||
      (layer.type === 'symbol' && Boolean(layer.layout?.['text-field'])) ||
      layer.id.startsWith('tourist-')
    ) {
      return layer.id
    }
  }
  return undefined
}

function BogorBoundaryLayer({ visible = true, trafficActive = false }) {
  const { map, isStyleLoaded } = useMapLibre()
  const [boundaryData, setBoundaryData] = useState(null)

  useEffect(() => {
    let active = true
    apiFetch('/api/boundary')
      .then((res) => {
        if (!res.ok) throw new Error('Boundary API error')
        return res.json()
      })
      .then((data) => {
        if (active && data && data.type === 'FeatureCollection') {
          setBoundaryData(data)
        }
      })
      .catch(() => {
        // Muat fallback GeoJSON secara dinamis hanya bila endpoint /api/boundary gagal
        import('../../data/bogor_boundary.json')
          .then((mod) => {
            if (active && mod?.default?.type === 'FeatureCollection') {
              setBoundaryData(mod.default)
            }
          })
          .catch(() => {
            // Abaikan bila fallback gagal dimuat
          })
      })

    return () => {
      active = false
    }
  }, [])

  const invertedMaskData = useMemo(
    () => buildInvertedBogorMask(boundaryData),
    [boundaryData],
  )

  useEffect(() => {
    if (!map || !isStyleLoaded || !boundaryData) return undefined

    const boundaryVisibility = visible ? 'visible' : 'none'
    // Inverted mask aktif saat batas wilayah aktif ATAU saat Live Traffic aktif
    // agar garis lalu lintas di luar 6 kecamatan Kota Bogor selalu terpotong bersih.
    const maskVisibility = visible || trafficActive ? 'visible' : 'none'
    const maskOpacity = trafficActive ? 0.94 : 0.48
    const beforeId = resolveBoundaryBeforeId(map)

    // 1. Inverted Polygon Mask (diposisikan tepat di atas traffic-layer & di bawah border/rute/label/pin)
    if (invertedMaskData) {
      const existingMaskSource = map.getSource(MASK_SOURCE_ID)
      if (existingMaskSource) {
        existingMaskSource.setData(invertedMaskData)
      } else {
        map.addSource(MASK_SOURCE_ID, {
          type: 'geojson',
          data: invertedMaskData,
        })
      }

      if (!map.getLayer(MASK_LAYER_ID)) {
        map.addLayer(
          {
            id: MASK_LAYER_ID,
            type: 'fill',
            source: MASK_SOURCE_ID,
            layout: {
              visibility: maskVisibility,
            },
            paint: {
              'fill-antialias': true,
              'fill-color': '#F2F3F5',
              'fill-opacity': maskOpacity,
            },
          },
          beforeId,
        )
      } else {
        map.setLayoutProperty(MASK_LAYER_ID, 'visibility', maskVisibility)
        map.setPaintProperty(MASK_LAYER_ID, 'fill-opacity', maskOpacity)
      }
    }

    // 2. Garis & arsiran halus batas administratif Kota Bogor
    const existingSource = map.getSource(SOURCE_ID)
    if (existingSource) {
      existingSource.setData(boundaryData)
    } else {
      map.addSource(SOURCE_ID, {
        type: 'geojson',
        data: boundaryData,
      })
    }

    if (!map.getLayer(FILL_LAYER_ID)) {
      map.addLayer(
        {
          id: FILL_LAYER_ID,
          type: 'fill',
          source: SOURCE_ID,
          layout: {
            visibility: boundaryVisibility,
          },
          paint: {
            'fill-antialias': false,
            'fill-color': '#1f8a5b',
            'fill-opacity': trafficActive ? 0.025 : 0.055,
          },
        },
        beforeId,
      )
    } else {
      map.setLayoutProperty(FILL_LAYER_ID, 'visibility', boundaryVisibility)
      map.setPaintProperty(FILL_LAYER_ID, 'fill-opacity', trafficActive ? 0.025 : 0.055)
    }

    if (!map.getLayer(LINE_LAYER_ID)) {
      map.addLayer(
        {
          id: LINE_LAYER_ID,
          type: 'line',
          source: SOURCE_ID,
          layout: {
            visibility: boundaryVisibility,
            'line-cap': 'round',
            'line-join': 'round',
          },
          paint: {
            'line-color': '#1f8a5b',
            'line-width': 2.2,
            'line-opacity': 0.85,
            'line-dasharray': [2, 2],
          },
        },
        beforeId,
      )
    } else {
      map.setLayoutProperty(LINE_LAYER_ID, 'visibility', boundaryVisibility)
    }

    return undefined
  }, [map, isStyleLoaded, boundaryData, invertedMaskData, visible, trafficActive])

  useEffect(() => {
    return () => {
      if (!map) return
      try {
        if (!map.getStyle()) return
        if (map.getLayer(LINE_LAYER_ID)) map.removeLayer(LINE_LAYER_ID)
        if (map.getLayer(FILL_LAYER_ID)) map.removeLayer(FILL_LAYER_ID)
        if (map.getLayer(MASK_LAYER_ID)) map.removeLayer(MASK_LAYER_ID)
        if (map.getSource(SOURCE_ID)) map.removeSource(SOURCE_ID)
        if (map.getSource(MASK_SOURCE_ID)) map.removeSource(MASK_SOURCE_ID)
      } catch {
        // Abaikan bila map sudah di-unmount
      }
    }
  }, [map])

  return null
}

export default memo(BogorBoundaryLayer)
