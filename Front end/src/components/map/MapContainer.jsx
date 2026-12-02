import { memo, useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { AttributionControl, Map as MapLibreMap, setWorkerUrl } from 'maplibre-gl'
import maplibreWorkerUrl from 'maplibre-gl/dist/maplibre-gl-worker.mjs?url'
import 'maplibre-gl/dist/maplibre-gl.css'
import { MapLibreContext } from './mapContext'

setWorkerUrl(maplibreWorkerUrl)
import MapController from './MapController'
import UserLocationMarker from './UserLocationMarker'
import LocateControl from './LocateControl'
import RoutingMachine from './RoutingMachine'
import RouteMetrics from './RouteMetrics'
import NavigationOriginBar from './NavigationOriginBar'
import BogorBoundaryLayer from './BogorBoundaryLayer'
import TrafficLayer from './TrafficLayer'
import TouristMarkersLayer from './TouristMarkersLayer'
import { getMapFocusOffset } from '../ui/sheetMetrics'
import { usePreferences } from '../../utils/preferences'

const BOGOR_CENTER = [106.805, -6.598] // [lng, lat]
const BOGOR_FALLBACK_POS = [-6.598, 106.805] // [lat, lng] Pusat Kota Bogor jika GPS ditolak/timeout
// Ruang gerak longgar di sekitar Bogor Raya agar zoom ke arah kursor/jari & drag inertia tidak tertarik ke tengah layar pada laptop / tablet landscape
const BOGOR_MAX_BOUNDS = [
  [106.45, -6.88],
  [107.15, -6.32],
]
const DEFAULT_ZOOM = 15.5
const DEFAULT_PITCH = 55
const PLACE_ZOOM = 15.5
const VIEWPORT_DEBOUNCE_MS = 250
const EASE_OUT_CUBIC = (t) => 1 - Math.pow(1 - t, 3)

function MapView({
  isVisible = true,
  places,
  allPlaces = [],
  selected,
  onSelect,
  onOpenDetail,
  onStartNavigation = null,
  onMarkerHover = null,
  onMapInteract = null,
  userPosition,
  locationStatus,
  onRequestLocation,
  navigationTarget,
  onStopNavigation,
  isNavigationMode = false,
  onRegisterHoverHandler = null,
  onViewportBoundsChange = null,
}) {
  const { t } = usePreferences()
  const mapContainerRef = useRef(null)
  const onMapInteractRef = useRef(onMapInteract)
  const onViewportBoundsChangeRef = useRef(onViewportBoundsChange)
  const isVisibleRef = useRef(isVisible)
  const prevNavModeRef = useRef(isNavigationMode)
  const preferredIs3DRef = useRef(true)

  useEffect(() => {
    onMapInteractRef.current = onMapInteract
  }, [onMapInteract])

  useEffect(() => {
    onViewportBoundsChangeRef.current = onViewportBoundsChange
  }, [onViewportBoundsChange])

  useEffect(() => {
    isVisibleRef.current = isVisible
  }, [isVisible])

  const [mapInstance, setMapInstance] = useState(null)
  const [isStyleLoaded, setIsStyleLoaded] = useState(false)
  const markerRefs = useRef(new Map())

  const registerMarker = useCallback((id, instance) => {
    if (instance) markerRefs.current.set(id, instance)
    else markerRefs.current.delete(id)
  }, [])

  const [routeInfo, setRouteInfo] = useState(null)
  const [gpsWaitExpiredKey, setGpsWaitExpiredKey] = useState(null)
  const [customOrigin, setCustomOrigin] = useState(null)
  const [isPickingOrigin, setIsPickingOrigin] = useState(false)
  const isPickingOriginRef = useRef(false)
  const [showBoundary, setShowBoundary] = useState(true)
  // Live Traffic default OFF di Explore maupun Navigasi untuk menghemat kuota API; aktif hanya saat toggle diklik manual
  const [exploreTrafficEnabled, setExploreTrafficEnabled] = useState(false)
  const [navTrafficOverride, setNavTrafficOverride] = useState({ key: null, enabled: false })
  const [clusteringEnabled, setClusteringEnabled] = useState(true)
  const [is3D, setIs3D] = useState(true)

  useEffect(() => {
    isPickingOriginRef.current = isPickingOrigin
  }, [isPickingOrigin])

  const handleSelectCustomOrigin = useCallback((origin) => {
    setCustomOrigin(origin)
    setIsPickingOrigin(false)
  }, [])

  const handleClearCustomOrigin = useCallback(() => {
    setCustomOrigin(null)
    setIsPickingOrigin(false)
  }, [])

  const handleTogglePickingOrigin = useCallback((next) => {
    setIsPickingOrigin((prev) => (typeof next === 'boolean' ? next : !prev))
  }, [])

  const handleToggleBoundary = useCallback(() => {
    setShowBoundary((prev) => !prev)
  }, [])

  const handleToggleClustering = useCallback(() => {
    setClusteringEnabled((prev) => !prev)
  }, [])

  const handleToggle3D = useCallback(() => {
    if (!mapInstance) return
    const nextIs3D = mapInstance.getPitch() < 20
    preferredIs3DRef.current = nextIs3D
    mapInstance.easeTo({
      pitch: nextIs3D ? DEFAULT_PITCH : 0,
      duration: 500,
    })
    setIs3D(nextIs3D)
  }, [mapInstance])

  // Target destinasi: objek tempat wisata tunggal ATAU array rute custom (multi-titik)
  const activeDestination = navigationTarget || (isNavigationMode ? selected : null)
  const isMultiDestination = Array.isArray(activeDestination)
  const hasDestination = isMultiDestination
    ? activeDestination.length > 0
    : Boolean(activeDestination?.coordinates)

  const activeDestinationKey = isMultiDestination
    ? 'multi-' + activeDestination.map((p) => p.id || p.slug).join('-')
    : activeDestination?.id || 'none'

  const navTrafficSessionKey = isNavigationMode ? `nav:${activeDestinationKey}` : null
  const showTraffic = isNavigationMode
    ? navTrafficOverride.key === navTrafficSessionKey
      ? navTrafficOverride.enabled
      : false
    : exploreTrafficEnabled

  const handleToggleTraffic = useCallback(() => {
    if (isNavigationMode) {
      setNavTrafficOverride((prev) => ({
        key: navTrafficSessionKey,
        enabled: prev.key === navTrafficSessionKey ? !prev.enabled : true,
      }))
    } else {
      setExploreTrafficEnabled((prev) => !prev)
    }
  }, [isNavigationMode, navTrafficSessionKey])

  useEffect(() => {
    if (!isNavigationMode || !hasDestination || userPosition) {
      return undefined
    }
    const timer = window.setTimeout(() => setGpsWaitExpiredKey(activeDestinationKey), 1800)
    return () => window.clearTimeout(timer)
  }, [isNavigationMode, hasDestination, userPosition, activeDestinationKey])

  const gpsWaitExpired = gpsWaitExpiredKey === activeDestinationKey
  const isGpsBlocked = locationStatus === 'denied' || locationStatus === 'unavailable'
  const effectiveRouteOrigin = useMemo(() => {
    if (customOrigin && Number.isFinite(customOrigin.lat) && Number.isFinite(customOrigin.lng)) {
      return [customOrigin.lat, customOrigin.lng]
    }
    if (userPosition) return userPosition
    if (isNavigationMode && hasDestination && (isGpsBlocked || gpsWaitExpired)) {
      return BOGOR_FALLBACK_POS
    }
    return null
  }, [customOrigin, userPosition, isNavigationMode, hasDestination, isGpsBlocked, gpsWaitExpired])
  const isFallbackOrigin = !customOrigin && !userPosition && Boolean(effectiveRouteOrigin)

  const handleRouteUpdate = useCallback(
    (info) => {
      setRouteInfo({ ...info, targetKey: activeDestinationKey })
    },
    [activeDestinationKey],
  )

  const activeRouteInfo =
    routeInfo && routeInfo.targetKey === activeDestinationKey ? routeInfo : null

  const [initialView] = useState(() => {
    if (selected && !Array.isArray(selected) && selected.coordinates) {
      return {
        center: [Number(selected.coordinates.lng), Number(selected.coordinates.lat)],
        zoom: PLACE_ZOOM,
        pitch: DEFAULT_PITCH,
      }
    }
    return { center: BOGOR_CENTER, zoom: DEFAULT_ZOOM, pitch: DEFAULT_PITCH }
  })

  useEffect(() => {
    const container = mapContainerRef.current
    if (!container) return undefined

    const cappedPixelRatio =
      typeof window !== 'undefined' ? Math.min(window.devicePixelRatio || 1, 1.5) : 1

    const map = new MapLibreMap({
      container,
      style: '/style.json',
      center: initialView.center,
      zoom: initialView.zoom,
      pitch: initialView.pitch,
      bearing: 0,
      minZoom: 11,
      maxZoom: 19,
      maxBounds: BOGOR_MAX_BOUNDS,
      maxPitch: 60,
      pixelRatio: cappedPixelRatio,
      fadeDuration: 150,
      clickTolerance: 5,
      // Aktifkan interaksi natural seperti Google Maps: zoom mengarah presisi ke kursor/jari & inertia halus saat dilepas
      scrollZoom: true,
      touchZoomRotate: true,
      touchPitch: true,
      dragRotate: true,
      doubleClickZoom: true,
      dragPan: {
        linearity: 0.25,
        easing: EASE_OUT_CUBIC,
        deceleration: 1750,
        maxSpeed: 1900,
      },
      attributionControl: false,
      canvasContextAttributes: {
        antialias: false,
        powerPreference: 'high-performance',
      },
    })

    // Kalibrasi sensitivitas scroll wheel (mouse), pinch trackpad (laptop), dan pinch layar sentuh (tablet)
    map.scrollZoom?.setWheelZoomRate(1 / 520)
    map.scrollZoom?.setZoomRate(1 / 120)
    map.touchZoomRotate?.setZoomRate(1)
    map.touchZoomRotate?.setZoomThreshold(0.06)

    // Dukungan two-finger pan halus di trackpad laptop tanpa mengganggu mouse scroll-wheel zoom maupun trackpad pinch-to-zoom (ctrlKey)
    const canvasContainer = map.getCanvasContainer()
    let lastWheelAt = 0
    let lastTrackpadPanAt = 0
    let pendingPanX = 0
    let pendingPanY = 0
    let trackpadPanRafId = 0

    const flushTrackpadPan = () => {
      trackpadPanRafId = 0
      const dx = pendingPanX
      const dy = pendingPanY
      pendingPanX = 0
      pendingPanY = 0
      if (dx === 0 && dy === 0) return
      try {
        map.panBy([dx, dy], { duration: 0 })
      } catch {
        // Abaikan jika instance peta sedang di-unmount
      }
    }

    const handleTrackpadWheelCapture = (e) => {
      // Pinch-to-zoom trackpad (ctrlKey) atau mouse scroll-wheel berbasis baris/halaman diteruskan ke ScrollZoomHandler (zoom ke titik kursor)
      if (e.ctrlKey || e.deltaMode !== 0) return

      const now = performance.now()
      const dt = now - lastWheelAt
      lastWheelAt = now

      const absX = Math.abs(e.deltaX)
      const absY = Math.abs(e.deltaY)
      const isDiscreteMouseNotch =
        absX === 0 &&
        absY >= 50 &&
        Number.isInteger(e.deltaY) &&
        (absY % 100 === 0 || absY % 120 === 0 || dt > 70)

      const isActiveTrackpadBurst = now - lastTrackpadPanAt < 160 && !isDiscreteMouseNotch
      const hasHorizontalSwipe = absX > 0 && !e.shiftKey
      const isSmoothVerticalTrackpad =
        absY > 0 && (!Number.isInteger(e.deltaY) || (absY < 40 && dt < 45))

      if (!hasHorizontalSwipe && !isActiveTrackpadBurst && !isSmoothVerticalTrackpad) {
        return
      }

      e.preventDefault()
      e.stopImmediatePropagation()

      if (now - lastTrackpadPanAt > 250) {
        onMapInteractRef.current?.()
      }
      lastTrackpadPanAt = now
      pendingPanX += e.deltaX
      pendingPanY += e.deltaY

      if (!trackpadPanRafId) {
        trackpadPanRafId = window.requestAnimationFrame(flushTrackpadPan)
      }
    }

    canvasContainer?.addEventListener('wheel', handleTrackpadWheelCapture, {
      passive: false,
      capture: true,
    })

    map.addControl(new AttributionControl({ compact: true }), 'top-right')

    const handleStyleLoad = () => {
      setIsStyleLoaded(true)
    }

    const handlePitchEnd = () => {
      setIs3D(map.getPitch() >= 20)
    }

    const handleUserMapClick = (e) => {
      // Abaikan multi-touch (mis. pinch-to-zoom 2 jari) agar tidak memicu re-render sheet saat zoom
      if (e?.originalEvent?.touches && e.originalEvent.touches.length > 1) {
        return
      }
      if (isPickingOriginRef.current && e?.lngLat) {
        const lat = Number(e.lngLat.lat)
        const lng = Number(e.lngLat.lng)
        if (Number.isFinite(lat) && Number.isFinite(lng)) {
          setCustomOrigin({
            lat,
            lng,
            label: `${lat.toFixed(4)}, ${lng.toFixed(4)}`,
          })
          setIsPickingOrigin(false)
          return
        }
      }
      onMapInteractRef.current?.()
    }

    const handleUserMapGesture = (e) => {
      if (e?.originalEvent) {
        onMapInteractRef.current?.()
      }
    }

    let viewportDebounceTimer = 0
    const cancelViewportDebounce = () => {
      window.clearTimeout(viewportDebounceTimer)
    }
    const handleViewportSettled = () => {
      if (!isVisibleRef.current || !onViewportBoundsChangeRef.current) return
      window.clearTimeout(viewportDebounceTimer)
      viewportDebounceTimer = window.setTimeout(() => {
        try {
          const bounds = map.getBounds()
          if (!bounds) return
          onViewportBoundsChangeRef.current?.({
            west: Number(bounds.getWest().toFixed(5)),
            south: Number(bounds.getSouth().toFixed(5)),
            east: Number(bounds.getEast().toFixed(5)),
            north: Number(bounds.getNorth().toFixed(5)),
            zoom: Number(map.getZoom().toFixed(2)),
          })
        } catch {
          // Abaikan jika instance peta sedang di-unmount
        }
      }, VIEWPORT_DEBOUNCE_MS)
    }

    map.on('style.load', handleStyleLoad)
    map.on('pitchend', handlePitchEnd)
    map.on('click', handleUserMapClick)
    map.on('dragstart', handleUserMapGesture)
    map.on('touchstart', handleUserMapClick)
    map.on('movestart', cancelViewportDebounce)
    map.on('zoomstart', cancelViewportDebounce)
    map.on('moveend', handleViewportSettled)
    map.on('zoomend', handleViewportSettled)

    // Throttle resize kanvas WebGL dengan rAF agar pinch-zoom / perubahan address bar mobile tetap mulus
    let resizeRafId = 0
    const handleViewportResize = () => {
      if (resizeRafId) return
      resizeRafId = window.requestAnimationFrame(() => {
        resizeRafId = 0
        try {
          map.resize()
        } catch {
          // Abaikan jika instance peta sudah dilepas
        }
      })
    }
    let resizeObserver = null
    if (typeof ResizeObserver !== 'undefined') {
      resizeObserver = new ResizeObserver(handleViewportResize)
      resizeObserver.observe(container)
    }
    window.addEventListener('resize', handleViewportResize)
    window.visualViewport?.addEventListener('resize', handleViewportResize)

    setMapInstance(map)
    if (map.isStyleLoaded()) {
      setIsStyleLoaded(true)
    }

    const markersMap = markerRefs.current

    return () => {
      window.clearTimeout(viewportDebounceTimer)
      if (resizeRafId) window.cancelAnimationFrame(resizeRafId)
      if (trackpadPanRafId) window.cancelAnimationFrame(trackpadPanRafId)
      canvasContainer?.removeEventListener('wheel', handleTrackpadWheelCapture, {
        capture: true,
      })
      resizeObserver?.disconnect()
      window.removeEventListener('resize', handleViewportResize)
      window.visualViewport?.removeEventListener('resize', handleViewportResize)
      map.off('style.load', handleStyleLoad)
      map.off('pitchend', handlePitchEnd)
      map.off('click', handleUserMapClick)
      map.off('dragstart', handleUserMapGesture)
      map.off('touchstart', handleUserMapClick)
      map.off('movestart', cancelViewportDebounce)
      map.off('zoomstart', cancelViewportDebounce)
      map.off('moveend', handleViewportSettled)
      map.off('zoomend', handleViewportSettled)
      markersMap.clear()
      setIsStyleLoaded(false)
      setMapInstance(null)
      map.remove()
    }
  }, [initialView])

  const isNavigating = Boolean(isNavigationMode && hasDestination)

  // Saat instance peta persisten kembali terlihat, sesuaikan dimensi kanvas WebGL secara halus
  useEffect(() => {
    if (!mapInstance || !isVisible) return undefined
    const rafId = window.requestAnimationFrame(() => {
      try {
        mapInstance.resize()
      } catch {
        // ignore
      }
    })
    return () => window.cancelAnimationFrame(rafId)
  }, [mapInstance, isVisible])

  // Nonaktifkan sementara layer 3D Extrusion & ratakan pitch saat mode Navigasi agar geser peta mulus di laptop
  useEffect(() => {
    if (!mapInstance || !isStyleLoaded) return
    const show3DLayer = !isNavigationMode && is3D
    try {
      if (mapInstance.getLayer('building-3d')) {
        mapInstance.setLayoutProperty('building-3d', 'visibility', show3DLayer ? 'visible' : 'none')
      }
    } catch {
      // ignore if style reloading
    }

    const prevNav = prevNavModeRef.current
    if (prevNav !== isNavigationMode) {
      prevNavModeRef.current = isNavigationMode
      try {
        if (isNavigationMode) {
          preferredIs3DRef.current = is3D
          if (mapInstance.getPitch() > 5) {
            mapInstance.easeTo({ pitch: 0, duration: 420 })
          }
        } else {
          const restorePitch = preferredIs3DRef.current ? DEFAULT_PITCH : 0
          mapInstance.easeTo({ pitch: restorePitch, duration: 420 })
        }
      } catch {
        // ignore
      }
    }
  }, [mapInstance, isStyleLoaded, isNavigationMode, is3D])

  // Ubah kursor kanvas menjadi crosshair saat pengguna memilih titik awal rute pada peta
  useEffect(() => {
    if (!mapInstance) return undefined
    const canvas = mapInstance.getCanvas()
    if (!canvas) return undefined
    canvas.style.cursor = isPickingOrigin && isNavigationMode ? 'crosshair' : ''
    return () => {
      canvas.style.cursor = ''
    }
  }, [mapInstance, isPickingOrigin, isNavigationMode])

  // Pastikan seluruh kartu preview/popup pin tertutup otomatis saat navigasi aktif
  useEffect(() => {
    if (!isNavigating) return
    markerRefs.current.forEach((handle) => handle?.closePopup?.())
  }, [isNavigating, activeDestinationKey])

  const handleStartNavigationFromPopup = useCallback(
    (place) => {
      markerRefs.current.forEach((handle) => handle?.closePopup?.())
      onMapInteractRef.current?.()
      onStartNavigation?.(place)
    },
    [onStartNavigation],
  )

  const handleSelectMarker = useCallback(
    (place) => {
      onMapInteractRef.current?.()
      onSelect?.(place)
    },
    [onSelect],
  )

  const contextValue = useMemo(
    () => ({ map: mapInstance, isStyleLoaded }),
    [mapInstance, isStyleLoaded],
  )

  return (
    <section
      id="map-section"
      aria-label={t('map.sectionAria')}
      className="relative z-0 m-0 h-[100dvh] w-full overflow-hidden overscroll-none touch-none bg-[#F5F5F7] p-0"
    >
      {/* 3. PANEL HUD NAVIGASI TERPADU: RouteMetrics + NavigationOriginBar (tanpa tumpang tindih) */}
      {isVisible && isNavigationMode && (
        <div className="pointer-events-none fixed top-4 inset-x-4 z-[900] mx-auto flex max-w-sm flex-col gap-2">
          {isNavigating ? (
            <RouteMetrics
              embedded
              activeDestination={activeDestination}
              routeInfo={activeRouteInfo}
              isNavigationMode={isNavigationMode}
              onOpenDetail={onOpenDetail}
            />
          ) : (
            <aside
              aria-label={t('map.navGuideAria')}
              className="pointer-events-none w-full animate-tab-enter"
            >
              <div className="apple-glass-card pointer-events-auto flex items-center gap-3 rounded-2xl px-4 py-3">
                <svg
                  width="20"
                  height="20"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  className="shrink-0 text-[#DFAA63]"
                  aria-hidden="true"
                >
                  <circle cx="12" cy="12" r="10" />
                  <line x1="12" y1="8" x2="12" y2="12" />
                  <line x1="12" y1="16" x2="12.01" y2="16" />
                </svg>
                <p className="text-[12px] font-medium leading-snug text-[#F5F2EB]">
                  {t('map.navGuideText')}
                </p>
              </div>
            </aside>
          )}

          <NavigationOriginBar
            userPosition={userPosition}
            locationStatus={locationStatus}
            onRequestLocation={onRequestLocation}
            customOrigin={customOrigin}
            onSelectCustomOrigin={handleSelectCustomOrigin}
            onClearCustomOrigin={handleClearCustomOrigin}
            isPickingOrigin={isPickingOrigin}
            onTogglePickingOrigin={handleTogglePickingOrigin}
            allPlaces={allPlaces.length > 0 ? allPlaces : places}
          />
        </div>
      )}

      {/* Tombol Melayang "Akhiri Perjalanan" / "End Trip" dengan jarak lega ~18-20px di atas BottomNav pada semua ukuran layar */}
      {isVisible && isNavigationMode && hasDestination && (
        <div
          className="pointer-events-none fixed inset-x-0 bottom-[calc(env(safe-area-inset-bottom,0px)+92px)] z-[620] flex justify-center px-4 md:bottom-[calc(env(safe-area-inset-bottom,0px)+108px)] lg:bottom-[calc(env(safe-area-inset-bottom,0px)+114px)]"
        >
          <button
            type="button"
            id="btn-akhiri-perjalanan"
            onClick={onStopNavigation}
            className="apple-glass-pill pointer-events-auto flex min-h-[44px] items-center gap-2 rounded-full px-6 py-2.5 text-[13px] font-semibold text-[#F5F2EB] transition-all duration-150 hover:bg-[#1C241C]/90 active:scale-[0.97]"
          >
            <svg
              width="14"
              height="14"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2.5"
              strokeLinecap="round"
              strokeLinejoin="round"
              aria-hidden="true"
            >
              <line x1="18" y1="6" x2="6" y2="18" />
              <line x1="6" y1="6" x2="18" y2="18" />
            </svg>
            <span>{t('map.endJourney')}</span>
          </button>
        </div>
      )}

      {/* Kontainer kanvas peta terisolasi di z-0 dengan touch-action: none agar gesture jari tablet tidak bentrok dengan scroll/pull-to-refresh browser */}
      <div
        ref={mapContainerRef}
        className="relative isolate z-0 m-0 h-full w-full overscroll-none touch-none p-0"
        style={{ touchAction: 'none' }}
      />

      <MapLibreContext.Provider value={contextValue}>
        {mapInstance && (
          <>
            <TrafficLayer visible={showTraffic} />
            <BogorBoundaryLayer visible={showBoundary} trafficActive={showTraffic} />

            {(effectiveRouteOrigin || userPosition) && (
              <UserLocationMarker position={effectiveRouteOrigin || userPosition} />
            )}

            <TouristMarkersLayer
              places={places}
              selected={selected}
              onSelect={handleSelectMarker}
              onOpenDetail={onOpenDetail}
              onStartNavigation={handleStartNavigationFromPopup}
              onMarkerHover={onMarkerHover}
              registerMarker={registerMarker}
              onRegisterHoverHandler={onRegisterHoverHandler}
              isNavigationMode={isNavigationMode}
              isNavigating={isNavigating}
              activeDestination={activeDestination}
              clusteringEnabled={clusteringEnabled}
              userPosition={userPosition}
              locationStatus={locationStatus}
            />

            {hasDestination && effectiveRouteOrigin && (
              <RoutingMachine
                key={`${activeDestinationKey}-${isFallbackOrigin ? 'fallback' : 'gps'}`}
                userPosition={effectiveRouteOrigin}
                destination={activeDestination}
                isFallbackOrigin={isFallbackOrigin}
                onRouteFound={handleRouteUpdate}
              />
            )}

            {!isMultiDestination && (
              <MapController
                selected={selected}
                markerRefs={markerRefs}
                getFocusOffset={getMapFocusOffset}
                suppressAutoPopup={isNavigating}
              />
            )}

            {isVisible && (
              <LocateControl
                userPosition={userPosition}
                status={locationStatus}
                onRequestLocation={onRequestLocation}
                is3D={is3D}
                onToggle3D={handleToggle3D}
                showTraffic={showTraffic}
                onToggleTraffic={handleToggleTraffic}
                showBoundary={showBoundary}
                onToggleBoundary={handleToggleBoundary}
                clusteringEnabled={clusteringEnabled}
                onToggleClustering={handleToggleClustering}
              />
            )}
          </>
        )}
      </MapLibreContext.Provider>
    </section>
  )
}

export default memo(MapView)
