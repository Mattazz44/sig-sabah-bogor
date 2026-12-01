import { memo, useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { Popup } from 'maplibre-gl'
import MapPopup from './MapPopup'
import { CATEGORY_GLYPHS, CATEGORY_RGB } from '../ui/categories'
import { useMapLibre } from './mapContext'

const SOURCE_ID = 'tourist-spots-source'
const CLUSTER_GLOW_LAYER = 'tourist-clusters-glow'
const CLUSTER_CIRCLE_LAYER = 'tourist-clusters-circle'
const CLUSTER_COUNT_LAYER = 'tourist-clusters-count'
const SPOT_HALO_LAYER = 'tourist-spot-halo'
const SPOT_SYMBOL_LAYER = 'tourist-spots-symbol'

// Warna hex solid sesuai token CSS kategori (canvas WebGL sprite tidak membaca CSS var)
const CATEGORY_HEX = {
  'Alam & Curug': '#1f8a5b',
  'Taman & Alam': '#1f8a5b',
  'Wisata Alam': '#1f8a5b',
  Agrowisata: '#1f8a5b',
  'Taman Kota': '#65a30d',
  'Ruang Publik': '#65a30d',
  'Rekreasi & Wahana': '#0ea5e9',
  'Rekreasi Keluarga': '#0ea5e9',
  Kuliner: '#ef8a22',
  Belanja: '#ef8a22',
  'Edukasi & Budaya': '#e2489a',
  'Sejarah & Budaya': '#e2489a',
  Edukasi: '#e2489a',
  Landmark: '#e2489a',
  'Kampung Wisata': '#e2489a',
}

const PIN_SPRITE_DEFINITIONS = [
  { id: 'pin-alam', category: 'Alam & Curug', hex: '#1f8a5b' },
  { id: 'pin-taman', category: 'Taman Kota', hex: '#65a30d' },
  { id: 'pin-rekreasi', category: 'Rekreasi & Wahana', hex: '#0ea5e9' },
  { id: 'pin-kuliner', category: 'Kuliner', hex: '#ef8a22' },
  { id: 'pin-edukasi', category: 'Edukasi & Budaya', hex: '#e2489a' },
  { id: 'pin-default', category: 'Alam & Curug', hex: '#2c3b26' },
]

function resolvePinSpriteId(category) {
  switch (category) {
    case 'Alam & Curug':
    case 'Taman & Alam':
    case 'Wisata Alam':
    case 'Agrowisata':
      return 'pin-alam'
    case 'Taman Kota':
    case 'Ruang Publik':
      return 'pin-taman'
    case 'Rekreasi & Wahana':
    case 'Rekreasi Keluarga':
      return 'pin-rekreasi'
    case 'Kuliner':
    case 'Belanja':
      return 'pin-kuliner'
    case 'Edukasi & Budaya':
    case 'Sejarah & Budaya':
    case 'Edukasi':
    case 'Landmark':
    case 'Kampung Wisata':
      return 'pin-edukasi'
    default:
      return 'pin-default'
  }
}

function buildPinSvgDataUrl(hex, glyph) {
  const svg = `<svg width="64" height="84" viewBox="0 0 32 42" xmlns="http://www.w3.org/2000/svg">
    <path d="M16 41S3 26.5 3 16a13 13 0 1 1 26 0c0 10.5-13 25-13 25Z" fill="${hex}" stroke="#ffffff" stroke-width="2"/>
    <g transform="translate(8 8) scale(0.6667)">${glyph}</g>
  </svg>`
  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`
}

function loadSpriteImageData(hex, glyph) {
  return new Promise((resolve) => {
    const img = new Image(64, 84)
    img.onload = () => {
      try {
        const canvas = document.createElement('canvas')
        canvas.width = 64
        canvas.height = 84
        const ctx = canvas.getContext('2d')
        if (!ctx) {
          resolve(null)
          return
        }
        ctx.clearRect(0, 0, 64, 84)
        ctx.drawImage(img, 0, 0, 64, 84)
        resolve(ctx.getImageData(0, 0, 64, 84))
      } catch {
        resolve(null)
      }
    }
    img.onerror = () => resolve(null)
    img.src = buildPinSvgDataUrl(hex, glyph)
  })
}

function removeMarkerLayersAndSource(map) {
  if (!map) return
  try {
    if (!map.getStyle()) return
    const layers = [
      SPOT_SYMBOL_LAYER,
      SPOT_HALO_LAYER,
      CLUSTER_COUNT_LAYER,
      CLUSTER_CIRCLE_LAYER,
      CLUSTER_GLOW_LAYER,
    ]
    layers.forEach((id) => {
      if (map.getLayer(id)) map.removeLayer(id)
    })
    if (map.getSource(SOURCE_ID)) {
      map.removeSource(SOURCE_ID)
    }
  } catch {
    // Abaikan jika instance peta sudah dilepas
  }
}

/**
 * Layer marker destinasi wisata berbasis WebGL murni (MapLibre GeoJSON Source + Symbol/Circle Layer
 * dengan clustering GPU native) sehingga 70+ titik dirender dalam 1 draw call tanpa overhead DOM.
 * Popup tetap dikelola sebagai 1 instance tunggal via React Portal agar memori tetap minimal.
 */
function TouristMarkersLayer({
  places = [],
  selected = null,
  onSelect,
  onOpenDetail,
  onStartNavigation = null,
  onMarkerHover = null,
  registerMarker,
  onRegisterHoverHandler = null,
  isNavigationMode = false,
  isNavigating = false,
  activeDestination = null,
  clusteringEnabled = true,
  userPosition = null,
  locationStatus = 'idle',
}) {
  const { map, isStyleLoaded } = useMapLibre()
  const [spritesReady, setSpritesReady] = useState(false)
  const [popupPlaceId, setPopupPlaceId] = useState(null)

  const popupContainer = useMemo(() => document.createElement('div'), [])
  const popupRef = useRef(null)
  const hoveredFeatureIdRef = useRef(null)
  const placesByIdRef = useRef(new Map())
  const geoJsonDataRef = useRef({ type: 'FeatureCollection', features: [] })
  const onSelectRef = useRef(onSelect)
  const onOpenDetailRef = useRef(onOpenDetail)
  const onMarkerHoverRef = useRef(onMarkerHover)
  const isNavigatingRef = useRef(isNavigating)

  useEffect(() => {
    onSelectRef.current = onSelect
  }, [onSelect])
  useEffect(() => {
    onOpenDetailRef.current = onOpenDetail
  }, [onOpenDetail])
  useEffect(() => {
    onMarkerHoverRef.current = onMarkerHover
  }, [onMarkerHover])
  useEffect(() => {
    isNavigatingRef.current = isNavigating
  }, [isNavigating])

  const selectedId = selected && !Array.isArray(selected) ? Number(selected.id) : null
  const isCustomMulti = isNavigationMode && Array.isArray(activeDestination) && activeDestination.length > 1
  const shouldCluster = Boolean(clusteringEnabled && !isNavigationMode)

  const placesById = useMemo(() => {
    const mapById = new Map()
    places.forEach((p) => {
      if (p?.id !== undefined && p?.id !== null) {
        mapById.set(Number(p.id), p)
      }
    })
    return mapById
  }, [places])

  useEffect(() => {
    placesByIdRef.current = placesById
  }, [placesById])

  const geoJsonData = useMemo(() => {
    const features = []
    places.forEach((place, idx) => {
      const lat = Number(place?.coordinates?.lat)
      const lng = Number(place?.coordinates?.lng)
      if (!Number.isFinite(lat) || !Number.isFinite(lng)) return
      const numericId = Number(place.id)
      const color = CATEGORY_HEX[place.category] ?? '#2c3b26'
      features.push({
        type: 'Feature',
        id: Number.isFinite(numericId) ? numericId : idx + 1,
        geometry: {
          type: 'Point',
          coordinates: [lng, lat],
        },
        properties: {
          id: Number.isFinite(numericId) ? numericId : idx + 1,
          slug: place.slug || '',
          name: place.name || '',
          category: place.category || '',
          iconId: resolvePinSpriteId(place.category),
          color,
          rgb: CATEGORY_RGB[place.category] ?? '223, 170, 99',
          isSelected: selectedId !== null && numericId === selectedId ? 1 : 0,
          isTransit: isCustomMulti && idx < places.length - 1 ? 1 : 0,
        },
      })
    })
    return {
      type: 'FeatureCollection',
      features,
    }
  }, [places, selectedId, isCustomMulti])

  useEffect(() => {
    geoJsonDataRef.current = geoJsonData
  }, [geoJsonData])

  // 1. Daftarkan sprite pin kategori beresolusi 2x ke atlas WebGL MapLibre sekali per instance peta
  useEffect(() => {
    if (!map || !isStyleLoaded) return undefined
    let active = true

    Promise.all(
      PIN_SPRITE_DEFINITIONS.map(async (def) => {
        if (map.hasImage(def.id)) return
        const glyph = CATEGORY_GLYPHS[def.category] ?? ''
        const imgData = await loadSpriteImageData(def.hex, glyph)
        if (!active || !imgData) return
        try {
          if (!map.hasImage(def.id)) {
            map.addImage(def.id, imgData, { pixelRatio: 2 })
          }
        } catch {
          // Abaikan bila style sedang reload
        }
      }),
    ).then(() => {
      if (active) setSpritesReady(true)
    })

    return () => {
      active = false
    }
  }, [map, isStyleLoaded])

  // 2. Kelola satu MapLibre Popup tunggal untuk pratinjau pin aktif
  const closeActivePopup = useCallback(() => {
    try {
      if (popupRef.current?.isOpen()) {
        popupRef.current.remove()
      }
    } catch {
      // ignore
    }
    setPopupPlaceId(null)
  }, [])

  const openPopupForPlace = useCallback(
    (place) => {
      if (!map || !place?.coordinates || isNavigatingRef.current) return
      const lat = Number(place.coordinates.lat)
      const lng = Number(place.coordinates.lng)
      if (!Number.isFinite(lat) || !Number.isFinite(lng)) return

      if (!popupRef.current) {
        popupRef.current = new Popup({
          className: 'wisata-popup',
          closeButton: false,
          maxWidth: '264px',
          offset: {
            top: [0, 10],
            'top-left': [0, 10],
            'top-right': [0, 10],
            bottom: [0, -44],
            'bottom-left': [0, -44],
            'bottom-right': [0, -44],
            left: [18, -22],
            right: [-18, -22],
          },
        })
      }

      setPopupPlaceId(Number(place.id))
      try {
        popupRef.current.setLngLat([lng, lat]).setDOMContent(popupContainer).addTo(map)
      } catch {
        // ignore if map unmounted
      }
    },
    [map, popupContainer],
  )

  // Tutup popup otomatis saat mode navigasi aktif atau saat tidak ada destinasi dipilih
  useEffect(() => {
    if (isNavigating) {
      try {
        if (popupRef.current?.isOpen()) popupRef.current.remove()
      } catch {
        // ignore
      }
    }
  }, [isNavigating])

  useEffect(() => {
    return () => {
      try {
        popupRef.current?.remove()
      } catch {
        // ignore
      }
      popupRef.current = null
    }
  }, [])

  // Daftarkan handle openPopup/closePopup agar kompatibel penuh dengan useFlyToSelected di MapController
  useEffect(() => {
    if (!registerMarker) return undefined
    places.forEach((place) => {
      if (place?.id === undefined || place?.id === null) return
      registerMarker(place.id, {
        openPopup: () => openPopupForPlace(place),
        closePopup: closeActivePopup,
      })
    })
    return () => {
      places.forEach((place) => {
        if (place?.id !== undefined && place?.id !== null) {
          registerMarker(place.id, null)
        }
      })
    }
  }, [places, registerMarker, openPopupForPlace, closeActivePopup])

  // 3. Sinkronisasi hover dari kartu sidebar -> highlight GPU feature-state (tanpa manipulasi DOM)
  const applyGpuHover = useCallback(
    (nextId) => {
      if (!map || !map.getSource(SOURCE_ID)) return
      const prevId = hoveredFeatureIdRef.current
      const normalizedNext = nextId !== null && nextId !== undefined ? Number(nextId) : null
      if (prevId === normalizedNext) return

      if (prevId !== null && Number.isFinite(prevId)) {
        try {
          map.setFeatureState({ source: SOURCE_ID, id: prevId }, { hover: false })
        } catch {
          // ignore
        }
      }
      if (normalizedNext !== null && Number.isFinite(normalizedNext)) {
        try {
          map.setFeatureState({ source: SOURCE_ID, id: normalizedNext }, { hover: true })
        } catch {
          // ignore
        }
      }
      hoveredFeatureIdRef.current = normalizedNext
    },
    [map],
  )

  useEffect(() => {
    onRegisterHoverHandler?.(applyGpuHover)
    return () => onRegisterHoverHandler?.(null)
  }, [onRegisterHoverHandler, applyGpuHover])

  // 4. Buat / rebuild WebGL GeoJSON Source & Layers ketika mode clustering berubah (atau mount pertama)
  useEffect(() => {
    if (!map || !isStyleLoaded || !spritesReady) return undefined

    removeMarkerLayersAndSource(map)

    map.addSource(SOURCE_ID, {
      type: 'geojson',
      data: geoJsonDataRef.current,
      cluster: shouldCluster,
      clusterMaxZoom: 14,
      clusterRadius: 56,
    })

    if (shouldCluster) {
      map.addLayer({
        id: CLUSTER_GLOW_LAYER,
        type: 'circle',
        source: SOURCE_ID,
        filter: ['has', 'point_count'],
        paint: {
          'circle-color': 'rgba(235, 240, 235, 0.28)',
          'circle-radius': ['step', ['get', 'point_count'], 24, 10, 27, 20, 30],
          'circle-blur': 0.35,
        },
      })

      map.addLayer({
        id: CLUSTER_CIRCLE_LAYER,
        type: 'circle',
        source: SOURCE_ID,
        filter: ['has', 'point_count'],
        paint: {
          'circle-color': '#1e2a1e',
          'circle-radius': ['step', ['get', 'point_count'], 18, 10, 20.5, 20, 23],
          'circle-stroke-width': 2,
          'circle-stroke-color': '#f4efe6',
        },
      })

      map.addLayer({
        id: CLUSTER_COUNT_LAYER,
        type: 'symbol',
        source: SOURCE_ID,
        filter: ['has', 'point_count'],
        layout: {
          'text-field': ['get', 'point_count_abbreviated'],
          'text-font': ['Noto Sans Regular'],
          'text-size': 13,
          'text-allow-overlap': true,
          'text-ignore-placement': true,
        },
        paint: {
          'text-color': '#f5f2eb',
        },
      })
    }

    // Lingkaran sorotan GPU untuk pin terpilih / di-hover
    map.addLayer({
      id: SPOT_HALO_LAYER,
      type: 'circle',
      source: SOURCE_ID,
      filter: ['!', ['has', 'point_count']],
      paint: {
        'circle-color': ['get', 'color'],
        'circle-radius': [
          'case',
          ['boolean', ['feature-state', 'hover'], false],
          20,
          ['==', ['get', 'isSelected'], 1],
          18,
          0,
        ],
        'circle-opacity': [
          'case',
          ['boolean', ['feature-state', 'hover'], false],
          0.34,
          ['==', ['get', 'isSelected'], 1],
          0.28,
          0,
        ],
        'circle-stroke-width': [
          'case',
          ['boolean', ['feature-state', 'hover'], false],
          2,
          ['==', ['get', 'isSelected'], 1],
          2,
          0,
        ],
        'circle-stroke-color': '#f5f2eb',
        'circle-stroke-opacity': 0.8,
        'circle-pitch-alignment': 'map',
      },
    })

    // Pin teardrop kategori GPU (anchor: bottom agar ujung pin selalu presisi saat zoom/tilt)
    map.addLayer({
      id: SPOT_SYMBOL_LAYER,
      type: 'symbol',
      source: SOURCE_ID,
      filter: ['!', ['has', 'point_count']],
      layout: {
        'icon-image': ['get', 'iconId'],
        'icon-anchor': 'bottom',
        'icon-allow-overlap': true,
        'icon-ignore-placement': true,
        'icon-size': [
          'case',
          ['==', ['get', 'isSelected'], 1],
          1.18,
          1.0,
        ],
        'symbol-sort-key': [
          'case',
          ['==', ['get', 'isSelected'], 1],
          100,
          1,
        ],
      },
    })

    const handleClusterClick = (e) => {
      e.originalEvent?.stopPropagation?.()
      const feature = e.features?.[0]
      if (!feature) return
      const clusterId = feature.properties?.cluster_id
      const coords = feature.geometry?.coordinates
      const src = map.getSource(SOURCE_ID)
      if (!src || clusterId === undefined || !Array.isArray(coords)) return

      map.stop()
      src.getClusterExpansionZoom(clusterId).then((zoom) => {
        map.easeTo({
          center: coords,
          zoom: Math.min(18, Math.max(zoom, map.getZoom() + 1.5)),
          duration: 460,
          easing: (t) => 1 - Math.pow(1 - t, 3),
        })
      }).catch(() => {
        map.easeTo({
          center: coords,
          zoom: Math.min(18, map.getZoom() + 2),
          duration: 460,
          easing: (t) => 1 - Math.pow(1 - t, 3),
        })
      })
    }

    const handleSpotClick = (e) => {
      e.originalEvent?.stopPropagation?.()
      const feature = e.features?.[0]
      const rawId = feature?.properties?.id
      const place = rawId !== undefined ? placesByIdRef.current.get(Number(rawId)) : null
      if (!place) return

      // Hentikan inertia pan/zoom yang sedang berjalan agar klik pin terasa instan
      map.stop()

      if (isNavigatingRef.current) {
        closeActivePopup()
        onOpenDetailRef.current?.(place)
        return
      }

      openPopupForPlace(place)
      onSelectRef.current?.(place)
    }

    let lastNotifiedHoverId = null
    let hoverNotifyRafId = 0
    const scheduleHoverNotify = (nextId) => {
      if (nextId === lastNotifiedHoverId) return
      lastNotifiedHoverId = nextId
      if (hoverNotifyRafId) window.cancelAnimationFrame(hoverNotifyRafId)
      hoverNotifyRafId = window.requestAnimationFrame(() => {
        hoverNotifyRafId = 0
        onMarkerHoverRef.current?.(nextId)
      })
    }

    const handleSpotMouseMove = (e) => {
      map.getCanvas().style.cursor = 'pointer'
      const rawId = e.features?.[0]?.properties?.id
      if (rawId === undefined) return
      const numId = Number(rawId)
      // Sorotan halo GPU selalu instan (tanpa biaya re-render React)
      applyGpuHover(numId)
      // Tunda notifikasi state React hanya saat pengguna sedang drag/zoom cepat agar 60fps tetap mulus
      if (!map.isZooming() && !map.isDragging()) {
        scheduleHoverNotify(numId)
      }
    }

    const handleSpotMouseLeave = () => {
      map.getCanvas().style.cursor = ''
      applyGpuHover(null)
      scheduleHoverNotify(null)
    }

    const handleClusterEnter = () => {
      map.getCanvas().style.cursor = 'pointer'
    }

    const handleClusterLeave = () => {
      map.getCanvas().style.cursor = ''
    }

    if (shouldCluster) {
      map.on('click', CLUSTER_CIRCLE_LAYER, handleClusterClick)
      map.on('mouseenter', CLUSTER_CIRCLE_LAYER, handleClusterEnter)
      map.on('mouseleave', CLUSTER_CIRCLE_LAYER, handleClusterLeave)
    }
    map.on('click', SPOT_SYMBOL_LAYER, handleSpotClick)
    map.on('mousemove', SPOT_SYMBOL_LAYER, handleSpotMouseMove)
    map.on('mouseleave', SPOT_SYMBOL_LAYER, handleSpotMouseLeave)

    return () => {
      if (hoverNotifyRafId) window.cancelAnimationFrame(hoverNotifyRafId)
      if (shouldCluster) {
        map.off('click', CLUSTER_CIRCLE_LAYER, handleClusterClick)
        map.off('mouseenter', CLUSTER_CIRCLE_LAYER, handleClusterEnter)
        map.off('mouseleave', CLUSTER_CIRCLE_LAYER, handleClusterLeave)
      }
      map.off('click', SPOT_SYMBOL_LAYER, handleSpotClick)
      map.off('mousemove', SPOT_SYMBOL_LAYER, handleSpotMouseMove)
      map.off('mouseleave', SPOT_SYMBOL_LAYER, handleSpotMouseLeave)
      removeMarkerLayersAndSource(map)
    }
  }, [map, isStyleLoaded, spritesReady, shouldCluster, openPopupForPlace, closeActivePopup, applyGpuHover])

  // 5. Update data GeoJSON secara instan di GPU tanpa recreate layer saat filter/search berubah
  useEffect(() => {
    if (!map || !isStyleLoaded || !spritesReady) return
    const src = map.getSource(SOURCE_ID)
    if (src && typeof src.setData === 'function') {
      src.setData(geoJsonData)
    }
  }, [map, isStyleLoaded, spritesReady, geoJsonData])

  const activePopupPlace = useMemo(() => {
    if (isNavigating || popupPlaceId === null) return null
    return placesById.get(popupPlaceId) ?? (selected && !Array.isArray(selected) && Number(selected.id) === popupPlaceId ? selected : null)
  }, [isNavigating, popupPlaceId, placesById, selected])

  const activePopupIsTransit = useMemo(() => {
    if (!activePopupPlace || !isCustomMulti) return false
    const idx = places.findIndex((p) => Number(p.id) === Number(activePopupPlace.id))
    return idx >= 0 && idx < places.length - 1
  }, [activePopupPlace, isCustomMulti, places])

  if (!activePopupPlace) return null

  return createPortal(
    <MapPopup
      place={activePopupPlace}
      onOpenDetail={onOpenDetail}
      onStartNavigation={onStartNavigation}
      onClosePopup={closeActivePopup}
      onSelect={onSelect}
      isTransit={activePopupIsTransit}
      userPosition={userPosition}
      locationStatus={locationStatus}
    />,
    popupContainer,
  )
}

export default memo(TouristMarkersLayer)
