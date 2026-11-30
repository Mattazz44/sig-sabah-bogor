import { memo, useEffect } from 'react'
import { API_BASE_URL } from '../../utils/api'
import { useMapLibre } from './mapContext'

const SOURCE_ID = 'traffic-tiles'
const LAYER_ID = 'traffic-tiles-layer'

// Bounding box administratif penuh 6 kecamatan Kota Bogor [minLng, minLat, maxLng, maxLat]
const BOGOR_TRAFFIC_BOUNDS = [106.7250, -6.6850, 106.8650, -6.5050]

function resolveTrafficTileUrl() {
  if (API_BASE_URL) {
    return `${API_BASE_URL}/api/traffic-tiles/{z}/{x}/{y}`
  }
  if (typeof window !== 'undefined' && window.location?.origin) {
    return `${window.location.origin}/api/traffic-tiles/{z}/{x}/{y}`
  }
  return '/api/traffic-tiles/{z}/{x}/{y}'
}

/**
 * Layer raster Live Traffic MapLibre GL yang mengambil ubin lalu lintas melalui proxy Laravel
 * (/api/traffic-tiles/{z}/{x}/{y}) khusus pada wilayah 6 kecamatan Kota Bogor (zoom 12-17)
 * sehingga hemat kuota API TomTom dan API key tetap aman di sisi server.
 */
function TrafficLayer({ visible = false }) {
  const { map, isStyleLoaded } = useMapLibre()

  useEffect(() => {
    if (!map || !isStyleLoaded) return undefined

    const existingLayer = map.getLayer(LAYER_ID)
    if (!visible) {
      if (existingLayer) {
        map.setLayoutProperty(LAYER_ID, 'visibility', 'none')
      }
      return undefined
    }

    if (!map.getSource(SOURCE_ID)) {
      map.addSource(SOURCE_ID, {
        type: 'raster',
        tiles: [resolveTrafficTileUrl()],
        tileSize: 256,
        bounds: BOGOR_TRAFFIC_BOUNDS,
        minzoom: 12,
        maxzoom: 17,
        attribution: 'Live Traffic © TomTom',
      })
    }

    if (!existingLayer) {
      // Letakkan layer traffic tepat di bawah layer label teks / bangunan 3D agar nama jalan tetap terbaca jelas
      const styleLayers = map.getStyle()?.layers || []
      const firstLabelLayer = styleLayers.find(
        (l) => l.type === 'symbol' && l.layout?.['text-field'],
      )?.id
      const beforeId = map.getLayer('building-3d')
        ? 'building-3d'
        : map.getLayer('water-label')
          ? 'water-label'
          : map.getLayer('road-label')
            ? 'road-label'
            : firstLabelLayer || undefined

      map.addLayer(
        {
          id: LAYER_ID,
          type: 'raster',
          source: SOURCE_ID,
          minzoom: 12,
          layout: {
            visibility: 'visible',
          },
          paint: {
            'raster-opacity': 0.84,
            'raster-fade-duration': 200,
          },
        },
        beforeId,
      )
    } else {
      map.setLayoutProperty(LAYER_ID, 'visibility', 'visible')
    }

    return undefined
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
