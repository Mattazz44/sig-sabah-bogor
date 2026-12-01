import { memo, useCallback, useRef, useState } from 'react'
import { useMapLibre } from './mapContext'
import { usePreferences } from '../../utils/preferences'

function LocateControl({
  userPosition,
  status,
  onRequestLocation,
  is3D = true,
  onToggle3D,
  showTraffic = false,
  onToggleTraffic,
  showBoundary = true,
  onToggleBoundary,
  clusteringEnabled = true,
  onToggleClustering,
}) {
  const { t } = usePreferences()
  const { map } = useMapLibre()
  const [isLocating, setIsLocating] = useState(false)
  const pendingZoomRef = useRef(null)
  const pendingZoomUntilRef = useRef(0)

  const handleLocateClick = useCallback((e) => {
    e.stopPropagation()
    e.preventDefault()

    if (userPosition && Array.isArray(userPosition) && userPosition.length >= 2) {
      if (map) {
        map.flyTo({
          center: [Number(userPosition[1]), Number(userPosition[0])],
          zoom: 16,
          pitch: map.getPitch(),
          duration: 1100,
        })
      }
      return
    }

    setIsLocating(true)
    if (onRequestLocation) {
      onRequestLocation()
    }
    setTimeout(() => {
      setIsLocating(false)
    }, 2500)
  }, [map, onRequestLocation, userPosition])

  const handleZoomStep = useCallback((delta, e) => {
    e.stopPropagation()
    e.preventDefault()
    if (!map) return
    const minZoom = typeof map.getMinZoom === 'function' ? map.getMinZoom() : 11
    const maxZoom = typeof map.getMaxZoom === 'function' ? map.getMaxZoom() : 19
    const now = performance.now()
    const baseZoom =
      pendingZoomRef.current !== null && now < pendingZoomUntilRef.current
        ? pendingZoomRef.current
        : map.getZoom()
    const targetZoom = Math.min(maxZoom, Math.max(minZoom, baseZoom + delta))
    pendingZoomRef.current = targetZoom
    pendingZoomUntilRef.current = now + 400
    map.zoomTo(targetZoom, {
      duration: 380,
      easing: (step) => 1 - Math.pow(1 - step, 3),
    })
  }, [map])

  const isGranted = Boolean(userPosition)
  const isDenied = status === 'denied'
  const isRequesting = status === 'requesting' || isLocating

  let tooltipText = t('map.locateShow')
  if (isDenied) tooltipText = t('map.locateDenied')
  else if (isGranted) tooltipText = t('map.locateCenter')

  return (
    <div
      id="map-controls-stack"
      className="fixed right-4 bottom-[calc(env(safe-area-inset-bottom,0px)+180px)] md:bottom-[calc(env(safe-area-inset-bottom,0px)+96px)] !pointer-events-auto z-[850] flex flex-col items-end gap-2.5"
    >
      {/* Legenda Ringkas Live Traffic saat layer aktif */}
      {showTraffic && (
        <div
          id="live-traffic-legend"
          role="status"
          aria-live="polite"
          className="apple-glass-pill relative z-[850] mb-0.5 flex items-center gap-2.5 rounded-full px-3 py-1.5 text-[11px] font-medium text-[#F5F2EB] shadow-lg"
        >
          <span className="inline-flex items-center gap-1">
            <span className="h-2 w-2 rounded-full bg-emerald-400" aria-hidden="true" />
            <span>{t('map.trafficLegendSmooth')}</span>
          </span>
          <span className="inline-flex items-center gap-1">
            <span className="h-2 w-2 rounded-full bg-amber-400" aria-hidden="true" />
            <span>{t('map.trafficLegendSlow')}</span>
          </span>
          <span className="inline-flex items-center gap-1">
            <span className="h-2 w-2 rounded-full bg-rose-500" aria-hidden="true" />
            <span>{t('map.trafficLegendJam')}</span>
          </span>
        </div>
      )}

      {/* Toggle Live Traffic (Direct TomTom Orbis CDN 512px) */}
      {onToggleTraffic && (
        <button
          type="button"
          id="btn-toggle-traffic"
          aria-pressed={showTraffic}
          aria-label={showTraffic ? t('map.hideTrafficAria') : t('map.showTrafficAria')}
          title={showTraffic ? t('map.trafficOnTitle') : t('map.trafficOffTitle')}
          onClick={(e) => {
            e.stopPropagation()
            e.preventDefault()
            onToggleTraffic()
          }}
          className={`apple-glass-pill group relative flex h-11 w-11 items-center justify-center rounded-2xl transition-all duration-150 ease-out hover:bg-[#1C241C]/90 active:scale-[0.97] cursor-pointer ${
            showTraffic
              ? 'text-emerald-300 border-emerald-400/45 bg-[#16281C]/85'
              : 'text-[#F5F2EB]/75 hover:text-[#F5F2EB]'
          }`}
        >
          <svg
            width="20"
            height="20"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
            strokeLinecap="round"
            strokeLinejoin="round"
            aria-hidden="true"
            className="transition-transform duration-200 group-hover:scale-110"
          >
            <rect x="7" y="2" width="10" height="20" rx="4" />
            <circle cx="12" cy="7.5" r="1.4" fill="currentColor" />
            <circle cx="12" cy="12" r="1.4" fill="currentColor" />
            <circle cx="12" cy="16.5" r="1.4" fill="currentColor" />
          </svg>
          {showTraffic && (
            <span
              className="absolute -top-1 -right-1 flex h-3 w-3 items-center justify-center rounded-full border border-[#141A14] bg-emerald-400"
              aria-hidden="true"
            />
          )}
        </button>
      )}

      {/* Toggle Tampilan Peta 2D (pitch: 0) / 3D (pitch: 55) */}
      {onToggle3D && (
        <button
          type="button"
          id="btn-toggle-3d"
          aria-pressed={is3D}
          aria-label={is3D ? t('map.switch2DAria') : t('map.switch3DAria')}
          title={is3D ? t('map.mode3DTitle') : t('map.mode2DTitle')}
          onClick={(e) => {
            e.stopPropagation()
            e.preventDefault()
            onToggle3D()
          }}
          className={`apple-glass-pill group relative flex h-11 w-11 flex-col items-center justify-center rounded-2xl transition-all duration-150 ease-out hover:bg-[#1C241C]/90 active:scale-[0.97] cursor-pointer ${
            is3D
              ? 'text-[#DFAA63] border-[rgba(244,239,230,0.28)]'
              : 'text-[#F5F2EB]/75 hover:text-[#F5F2EB]'
          }`}
        >
          <span className="font-mono text-[12px] font-bold tracking-wide leading-none transition-transform duration-200 group-hover:scale-105">
            {is3D ? '3D' : '2D'}
          </span>
        </button>
      )}

      {/* Toggle Batas Wilayah Kota Bogor */}
      {onToggleBoundary && (
        <button
          type="button"
          id="btn-toggle-boundary"
          aria-pressed={showBoundary}
          aria-label={showBoundary ? t('map.hideBoundaryAria') : t('map.showBoundaryAria')}
          title={showBoundary ? t('map.boundaryOnTitle') : t('map.boundaryOffTitle')}
          onClick={(e) => {
            e.stopPropagation()
            e.preventDefault()
            onToggleBoundary()
          }}
          className={`apple-glass-pill group relative flex h-11 w-11 items-center justify-center rounded-2xl transition-all duration-150 ease-out hover:bg-[#1C241C]/90 active:scale-[0.97] cursor-pointer ${
            showBoundary
              ? 'text-[#DFAA63] border-[rgba(244,239,230,0.28)]'
              : 'text-[#F5F2EB]/75 hover:text-[#F5F2EB]'
          }`}
        >
          <svg
            width="20"
            height="20"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
            strokeLinecap="round"
            strokeLinejoin="round"
            className="transition-transform duration-200 group-hover:scale-110"
          >
            <polygon points="3 6 9 3 15 6 21 3 21 18 15 21 9 18 3 21" />
            <line x1="9" y1="3" x2="9" y2="18" />
            <line x1="15" y1="6" x2="15" y2="21" />
          </svg>
        </button>
      )}

      {/* Toggle Marker Clustering */}
      {onToggleClustering && (
        <button
          type="button"
          id="btn-toggle-clustering"
          aria-pressed={clusteringEnabled}
          aria-label={clusteringEnabled ? t('map.disableClusterAria') : t('map.enableClusterAria')}
          title={clusteringEnabled ? t('map.clusterOnTitle') : t('map.clusterOffTitle')}
          onClick={(e) => {
            e.stopPropagation()
            e.preventDefault()
            onToggleClustering()
          }}
          className={`apple-glass-pill group relative flex h-11 w-11 items-center justify-center rounded-2xl transition-all duration-150 ease-out hover:bg-[#1C241C]/90 active:scale-[0.97] cursor-pointer ${
            clusteringEnabled
              ? 'text-[#DFAA63] border-[rgba(244,239,230,0.28)]'
              : 'text-[#F5F2EB]/75 hover:text-[#F5F2EB]'
          }`}
        >
          <svg
            width="20"
            height="20"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
            strokeLinecap="round"
            strokeLinejoin="round"
            className="transition-transform duration-200 group-hover:scale-110"
          >
            <circle cx="9" cy="9" r="5" />
            <circle cx="16" cy="15" r="5" />
            <path d="M8 9h2" />
            <path d="M9 8v2" />
          </svg>
        </button>
      )}

      {/* Kontrol Smooth Zoom In / Zoom Out */}
      <div
        role="group"
        aria-label="Zoom controls"
        className="apple-glass-pill flex flex-col overflow-hidden rounded-2xl border border-white/[0.14]"
      >
        <button
          type="button"
          id="btn-zoom-in"
          aria-label={t('map.zoomInAria')}
          title={t('map.zoomInTitle')}
          onClick={(e) => handleZoomStep(1.15, e)}
          className="group flex h-11 w-11 items-center justify-center text-[#F5F2EB]/85 transition-colors duration-150 hover:bg-[#1C241C]/90 hover:text-[#F5F2EB] active:scale-[0.95] cursor-pointer"
        >
          <svg
            width="18"
            height="18"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2.4"
            strokeLinecap="round"
            strokeLinejoin="round"
            aria-hidden="true"
            className="transition-transform duration-150 group-hover:scale-110"
          >
            <line x1="12" y1="5" x2="12" y2="19" />
            <line x1="5" y1="12" x2="19" y2="12" />
          </svg>
        </button>
        <div className="mx-2 h-px bg-white/[0.12]" aria-hidden="true" />
        <button
          type="button"
          id="btn-zoom-out"
          aria-label={t('map.zoomOutAria')}
          title={t('map.zoomOutTitle')}
          onClick={(e) => handleZoomStep(-1.15, e)}
          className="group flex h-11 w-11 items-center justify-center text-[#F5F2EB]/85 transition-colors duration-150 hover:bg-[#1C241C]/90 hover:text-[#F5F2EB] active:scale-[0.95] cursor-pointer"
        >
          <svg
            width="18"
            height="18"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2.4"
            strokeLinecap="round"
            strokeLinejoin="round"
            aria-hidden="true"
            className="transition-transform duration-150 group-hover:scale-110"
          >
            <line x1="5" y1="12" x2="19" y2="12" />
          </svg>
        </button>
      </div>

      <button
        type="button"
        id="btn-show-my-location"
        aria-label={tooltipText}
        title={tooltipText}
        onClick={handleLocateClick}
        className={`apple-glass-pill group relative flex h-12 w-12 items-center justify-center rounded-2xl transition-all duration-150 ease-out hover:bg-[#1C241C]/90 active:scale-[0.97] cursor-pointer ${
          isGranted
            ? 'text-[#F5F2EB] border-[rgba(244,239,230,0.28)]'
            : isDenied
            ? 'text-rose-300'
            : 'text-[#F5F2EB]'
        }`}
      >
        {isRequesting ? (
          <svg
            className="h-5 w-5 animate-spin"
            xmlns="http://www.w3.org/2000/svg"
            fill="none"
            viewBox="0 0 24 24"
          >
            <circle
              className="opacity-25"
              cx="12"
              cy="12"
              r="10"
              stroke="currentColor"
              strokeWidth="3"
            />
            <path
              className="opacity-75"
              fill="currentColor"
              d="M4 12a8 8 0 018-8v4a4 4 0 00-4 4H4z"
            />
          </svg>
        ) : (
          <svg
            width="22"
            height="22"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2.2"
            strokeLinecap="round"
            strokeLinejoin="round"
            className={`transition-transform duration-200 group-hover:scale-110 ${
              isGranted ? 'text-[#EBF0EB]' : isDenied ? 'text-rose-400' : 'text-[#EBF0EB]'
            }`}
          >
            <circle cx="12" cy="12" r="7" />
            <line x1="12" y1="2" x2="12" y2="5" />
            <line x1="12" y1="19" x2="12" y2="22" />
            <line x1="2" y1="12" x2="5" y2="12" />
            <line x1="19" y1="12" x2="22" y2="12" />
            {isGranted && <circle cx="12" cy="12" r="2.5" fill="currentColor" />}
          </svg>
        )}

        {isGranted && (
          <span
            className="absolute -top-1 -right-1 flex h-3 w-3 items-center justify-center rounded-full border border-[#141A14] bg-[#DFAA63]"
            aria-hidden="true"
          />
        )}
      </button>
    </div>
  )
}

export default memo(LocateControl)
