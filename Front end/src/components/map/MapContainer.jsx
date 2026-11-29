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
import BogorBoundaryLayer from './BogorBoundaryLayer'
import MarkerClusterGroup from './MarkerClusterGroup'
import { getMapFocusOffset } from '../ui/sheetMetrics'
import { usePreferences } from '../../utils/preferences'

const BOGOR_CENTER = [106.805, -6.598] // [lng, lat]
const BOGOR_FALLBACK_POS = [-6.598, 106.805] // [lat, lng] Pusat Kota Bogor jika GPS ditolak/timeout
const DEFAULT_ZOOM = 15.5
const DEFAULT_PITCH = 55
const PLACE_ZOOM = 15.5

function MapView({
  places,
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
}) {
  const { t } = usePreferences()
  const mapContainerRef = useRef(null)
  const onMapInteractRef = useRef(onMapInteract)
  useEffect(() => {
    onMapInteractRef.current = onMapInteract
  }, [onMapInteract])
  const [mapInstance, setMapInstance] = useState(null)
  const [isStyleLoaded, setIsStyleLoaded] = useState(false)
  const markerRefs = useRef(new Map())

  const registerMarker = useCallback((id, instance) => {
    if (instance) markerRefs.current.set(id, instance)
    else markerRefs.current.delete(id)
  }, [])

  const [routeInfo, setRouteInfo] = useState(null)
  const [gpsWaitExpiredKey, setGpsWaitExpiredKey] = useState(null)
  const [showBoundary, setShowBoundary] = useState(true)
  const [clusteringEnabled, setClusteringEnabled] = useState(true)
  const [is3D, setIs3D] = useState(true)

  const handleToggleBoundary = useCallback(() => {
    setShowBoundary((prev) => !prev)
  }, [])

  const handleToggleClustering = useCallback(() => {
    setClusteringEnabled((prev) => !prev)
  }, [])

  const handleToggle3D = useCallback(() => {
    if (!mapInstance) return
    const nextIs3D = mapInstance.getPitch() < 20
    mapInstance.easeTo({
      pitch: nextIs3D ? DEFAULT_PITCH : 0,
      duration: 600,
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

  useEffect(() => {
    if (!isNavigationMode || !hasDestination || userPosition) {
      return undefined
    }
    const timer = window.setTimeout(() => setGpsWaitExpiredKey(activeDestinationKey), 1800)
    return () => window.clearTimeout(timer)
  }, [isNavigationMode, hasDestination, userPosition, activeDestinationKey])

  const gpsWaitExpired = gpsWaitExpiredKey === activeDestinationKey
  const isGpsBlocked = locationStatus === 'denied' || locationStatus === 'unavailable'
  const effectiveRouteOrigin =
    userPosition || (isNavigationMode && hasDestination && (isGpsBlocked || gpsWaitExpired) ? BOGOR_FALLBACK_POS : null)
  const isFallbackOrigin = !userPosition && Boolean(effectiveRouteOrigin)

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
      minZoom: 5,
      maxZoom: 19,
      maxPitch: 60,
      pixelRatio: cappedPixelRatio,
      fadeDuration: 150,
      attributionControl: false,
      canvasContextAttributes: {
        antialias: false,
        powerPreference: 'high-performance',
      },
    })

    map.addControl(new AttributionControl({ compact: true }), 'top-right')

    const handleStyleLoad = () => {
      setIsStyleLoaded(true)
    }

    const handlePitchEnd = () => {
      setIs3D(map.getPitch() >= 20)
    }

    const handleUserMapClick = () => {
      onMapInteractRef.current?.()
    }

    const handleUserMapGesture = (e) => {
      if (e?.originalEvent) {
        onMapInteractRef.current?.()
      }
    }

    map.on('style.load', handleStyleLoad)
    map.on('pitchend', handlePitchEnd)
    map.on('click', handleUserMapClick)
    map.on('dragstart', handleUserMapGesture)
    map.on('touchstart', handleUserMapClick)

    // Otomatis resize kanvas OpenFreeMap/MapLibre saat address bar mobile berubah atau orientasi berputar
    const handleViewportResize = () => {
      map.resize()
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
      resizeObserver?.disconnect()
      window.removeEventListener('resize', handleViewportResize)
      window.visualViewport?.removeEventListener('resize', handleViewportResize)
      map.off('style.load', handleStyleLoad)
      map.off('pitchend', handlePitchEnd)
      map.off('click', handleUserMapClick)
      map.off('dragstart', handleUserMapGesture)
      map.off('touchstart', handleUserMapClick)
      markersMap.clear()
      setIsStyleLoaded(false)
      setMapInstance(null)
      map.remove()
    }
  }, [initialView])

  const isNavigating = Boolean(isNavigationMode && hasDestination)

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
      className="relative z-0 m-0 h-[100dvh] w-full overflow-hidden bg-[#F5F5F7] p-0"
    >
      {/* 3. PANEL METRICS MELAYANG (RouteMetrics.jsx) */}
      {isNavigating && (
        <RouteMetrics
          activeDestination={activeDestination}
          routeInfo={activeRouteInfo}
          isNavigationMode={isNavigationMode}
          onOpenDetail={onOpenDetail}
        />
      )}

      {/* DEFAULT STATE HANDLER: Tampilan petunjuk jika Navigasi dibuka langsung tanpa destinasi */}
      {isNavigationMode && !hasDestination && (
        <aside
          aria-label={t('map.navGuideAria')}
          className="pointer-events-none absolute top-4 inset-x-4 z-[900] mx-auto max-w-sm animate-tab-enter"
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

      {/* Tombol Melayang "Akhiri Perjalanan" di atas Floating Dock */}
      {isNavigationMode && hasDestination && (
        <div
          style={{ bottom: 'calc(env(safe-area-inset-bottom, 0px) + 94px)' }}
          className="pointer-events-none fixed inset-x-0 z-[1000] flex justify-center"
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

      <div ref={mapContainerRef} className="m-0 h-full w-full p-0" />

      <MapLibreContext.Provider value={contextValue}>
        {mapInstance && (
          <>
            <BogorBoundaryLayer visible={showBoundary} />

            {(userPosition || effectiveRouteOrigin) && (
              <UserLocationMarker position={userPosition || effectiveRouteOrigin} />
            )}

            <MarkerClusterGroup
              places={places}
              selected={selected}
              onSelect={handleSelectMarker}
              onOpenDetail={onOpenDetail}
              onStartNavigation={handleStartNavigationFromPopup}
              onMarkerHover={onMarkerHover}
              registerMarker={registerMarker}
              markerRefs={markerRefs}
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

            <LocateControl
              userPosition={userPosition}
              status={locationStatus}
              onRequestLocation={onRequestLocation}
              is3D={is3D}
              onToggle3D={handleToggle3D}
              showBoundary={showBoundary}
              onToggleBoundary={handleToggleBoundary}
              clusteringEnabled={clusteringEnabled}
              onToggleClustering={handleToggleClustering}
            />
          </>
        )}
      </MapLibreContext.Provider>
    </section>
  )
}

export default memo(MapView)
