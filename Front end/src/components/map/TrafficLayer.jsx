import { memo, useEffect } from 'react'
import { useMapLibre } from './mapContext'

const SOURCE_ID = 'traffic-tiles'
const LAYER_ID = 'traffic-layer'

// Bounding box ketat wilayah 6 kecamatan administratif Kota Bogor [minLng, minLat, maxLng, maxLat]
const BOGOR_TRAFFIC_BOUNDS = [106.7300, -6.6800, 106.8600, -6.5100]

// Seluruh layer yang HARUS selalu berada di ATAS traffic-layer (termasuk inverted mask luar kota,
// batas wilayah, garis rute navigasi biru, bangunan 3D, label teks jalan/tempat, dan pin wisata).
const OVERLAY_LAYER_PREFIXES = [
  'bogor-outside-mask',
  'bogor-boundary',
  'navigation-route',
  'tourist-',
]

function resolveDirectTomTomTileUrl() {
  const apiKey = (import.meta.env.VITE_TOMTOM_API_KEY || '').trim()
  if (!apiKey) return null
  // Orbis Traffic Flow Raster Tiles v1 (tileSize=256 agar potongan tile presisi mengikuti Kota Bogor;
  // style=light adalah gaya resmi untuk peta terang karena style=relative ditolak Orbis v1 HTTP 400).
  return `https://api.tomtom.com/maps/orbis/traffic/tile/flow/{z}/{x}/{y}.png?apiVersion=1&key=${encodeURIComponent(apiKey)}&style=light&tileSize=256`
}

function resolveTrafficBeforeId(map) {
  const styleLayers = map.getStyle()?.layers || []
  for (const layer of styleLayers) {
    if (!layer?.id || layer.id === LAYER_ID) continue
    const isProtectedOverlay = OVERLAY_LAYER_PREFIXES.some((prefix) =>
      layer.id.startsWith(prefix),
    )
    const isTextSymbol = layer.type === 'symbol' && Boolean(layer.layout?.['text-field'])
    if (isProtectedOverlay || isTextSymbol || layer.id === 'building-3d') {
      return layer.id
    }
  }
  return undefined
}

function ensureTrafficLayerOrder(map) {
  if (!map || !map.getStyle() || !map.getLayer(LAYER_ID)) return
  const beforeId = resolveTrafficBeforeId(map)
  if (!beforeId) return
  const styleLayers = map.getStyle()?.layers || []
  const trafficIdx = styleLayers.findIndex((l) => l.id === LAYER_ID)
  const beforeIdx = styleLayers.findIndex((l) => l.id === beforeId)
  if (trafficIdx !== -1 && beforeIdx !== -1 && trafficIdx > beforeIdx) {
    try {
      map.moveLayer(LAYER_ID, beforeId)
    } catch {
      // Abaikan jika style sedang reload
    }
  }
}

/**
 * Layer raster Live Traffic MapLibre GL Direct Frontend ke CDN TomTom Orbis (tileSize=256)
 * khusus wilayah 6 kecamatan Kota Bogor (zoom 13-17), dipotong rapi di bawah Inverted Polygon Mask.
 */
function TrafficLayer({ visible = false }) {
  const { map, isStyleLoaded } = useMapLibre()

  useEffect(() => {
    if (!map || !isStyleLoaded) return undefined

    const existingLayer = map.getLayer(LAYER_ID)
    if (!visible) {
      if (existingLayer) {
        map.removeLayer(LAYER_ID)
      }
      if (map.getSource(SOURCE_ID)) {
        map.removeSource(SOURCE_ID)
      }
      return undefined
    }

    const tileUrl = resolveDirectTomTomTileUrl()
    if (!tileUrl) {
      return undefined
    }

    if (!map.getSource(SOURCE_ID)) {
      map.addSource(SOURCE_ID, {
        type: 'raster',
        tiles: [tileUrl],
        tileSize: 256,
        bounds: BOGOR_TRAFFIC_BOUNDS,
        minzoom: 13,
        maxzoom: 17,
        attribution: 'Live Traffic © TomTom',
      })
    }

    if (!existingLayer) {
      const beforeId = resolveTrafficBeforeId(map)
      map.addLayer(
        {
          id: LAYER_ID,
          type: 'raster',
          source: SOURCE_ID,
          minzoom: 13,
          layout: {
            visibility: 'visible',
          },
          paint: {
            'raster-opacity': 0.88,
            'raster-fade-duration': 180,
          },
        },
        beforeId,
      )
    } else {
      map.setLayoutProperty(LAYER_ID, 'visibility', 'visible')
      ensureTrafficLayerOrder(map)
    }

    const handleStyleData = () => {
      ensureTrafficLayerOrder(map)
    }
    map.on('styledata', handleStyleData)

    return () => {
      map.off('styledata', handleStyleData)
    }
  }, [map, isStyleLoaded, visible])

  useEffect(() => {
    return () => {
      if (!map) return
      try {
        if (!map.getStyle()) return
        if (map.getLayer(LAYER_ID)) map.removeLayer(LAYER_ID)
        if (map.getSource(SOURCE_ID)) map.removeSource(SOURCE_ID)
      } catch {
        // Abaikan jika instance peta sudah dilepas
      }
    }
  }, [map])

  return null
}

export default memo(TrafficLayer)
