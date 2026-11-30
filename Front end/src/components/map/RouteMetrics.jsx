import { memo, useEffect, useRef, useState } from 'react'
import { motion, useReducedMotion } from 'framer-motion'
import { usePreferences } from '../../utils/preferences'

function parseNumericSuffix(text, unitRegex) {
  if (typeof text === 'number' && Number.isFinite(text)) return text
  if (typeof text !== 'string') return null
  const match = text.match(unitRegex)
  if (!match) return null
  const parsed = Number.parseFloat(match[1].replace(',', '.'))
  return Number.isFinite(parsed) ? parsed : null
}

/**
 * Menginterpolasi angka telemetri secara halus pada 60fps tanpa memicu lonjakan layout,
 * dan langsung berhenti di cleanup bila komponen di-unmount atau rute berganti.
 */
function useRollingNumber(targetValue, durationMs = 420) {
  const [displayValue, setDisplayValue] = useState(targetValue)
  const currentRef = useRef(targetValue ?? 0)

  useEffect(() => {
    if (targetValue === null || !Number.isFinite(targetValue)) {
      currentRef.current = 0
      const resetRaf = requestAnimationFrame(() => setDisplayValue(null))
      return () => cancelAnimationFrame(resetRaf)
    }

    const prefersReducedMotion =
      typeof window !== 'undefined' &&
      window.matchMedia?.('(prefers-reduced-motion: reduce)')?.matches

    if (prefersReducedMotion) {
      currentRef.current = targetValue
      const instantRaf = requestAnimationFrame(() => setDisplayValue(targetValue))
      return () => cancelAnimationFrame(instantRaf)
    }

    const startValue = Number.isFinite(currentRef.current) ? currentRef.current : 0
    if (Math.abs(targetValue - startValue) < 0.01) {
      currentRef.current = targetValue
      const syncRaf = requestAnimationFrame(() => setDisplayValue(targetValue))
      return () => cancelAnimationFrame(syncRaf)
    }

    const startTime = performance.now()
    let rafId = 0

    const tick = (now) => {
      const t = Math.min(1, (now - startTime) / durationMs)
      const eased = 1 - Math.pow(1 - t, 3)
      const next = startValue + (targetValue - startValue) * eased
      currentRef.current = next
      setDisplayValue(next)

      if (t < 1) {
        rafId = requestAnimationFrame(tick)
      }
    }

    rafId = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(rafId)
  }, [targetValue, durationMs])

  return displayValue
}

function RouteMetrics({
  activeDestination,
  routeInfo,
  isNavigationMode = false,
  onOpenDetail = null,
  embedded = false,
}) {
  const { language, distanceUnit, t, tDuration, formatDistanceUnit } = usePreferences()
  const prefersReduced = useReducedMotion()
  const isActive = isNavigationMode && Boolean(activeDestination)

  const targetMinutes = isActive
    ? routeInfo?.totalMinutes ??
      parseNumericSuffix(activeDestination?.travelTime, /([\d.,]+)\s*(?:menit|min)/i)
    : null

  const targetKm = isActive
    ? parseNumericSuffix(routeInfo?.totalKm ?? routeInfo?.distanceText, /([\d.,]+)/) ??
      (typeof activeDestination?.distanceKm === 'number'
        ? activeDestination.distanceKm
        : parseNumericSuffix(activeDestination?.distance, /([\d.,]+)\s*km/i))
    : null

  const animatedMinutes = useRollingNumber(targetMinutes, 380)
  const animatedKm = useRollingNumber(targetKm, 420)

  if (!isActive) return null

  const isCustomRoute =
    Array.isArray(activeDestination) || Boolean(routeInfo?.isCustomRoute)

  let title = t('common.destinationFallback')
  let badgeLabel = t('map.activeNavBadge')

  if (isCustomRoute) {
    badgeLabel = t('map.customRouteBadge')
    if (Array.isArray(activeDestination)) {
      title = activeDestination
        .map((p) => p.name?.split('-')[0].trim() || t('map.pointFallback'))
        .join(t('map.routeJoinWord'))
    } else {
      title = activeDestination?.name || t('map.customRouteFallback')
    }
  } else {
    title = activeDestination?.name || t('common.destinationFallback')
  }

  const fallbackTimeText =
    tDuration(routeInfo?.timeText || activeDestination?.travelTime) || t('map.calculating')
  const fallbackDistanceText =
    routeInfo?.distanceText || activeDestination?.distance
      ? formatDistanceUnit(routeInfo?.distanceText || activeDestination?.distance)
      : t('map.calculating')
  const isFallbackOrigin = Boolean(routeInfo?.isFallbackOrigin)

  const minUnit = language === 'en' ? 'min' : 'Menit'
  const formattedTime =
    animatedMinutes !== null
      ? `${Math.max(1, Math.round(animatedMinutes))} ${minUnit}`
      : fallbackTimeText
  const formattedDistance =
    animatedKm !== null
      ? distanceUnit === 'mi'
        ? `${(animatedKm * 0.621371).toFixed(1)} MI`
        : `${animatedKm.toFixed(1)} KM`
      : fallbackDistanceText

  const primaryInspectPlace = Array.isArray(activeDestination)
    ? activeDestination[activeDestination.length - 1] || activeDestination[0] || null
    : activeDestination || null
  const canInspectPlace = Boolean(onOpenDetail && primaryInspectPlace?.slug)

  return (
    <aside
      id="route-metrics-panel"
      aria-label={t('map.metricsAria')}
      className={
        embedded
          ? 'pointer-events-none w-full animate-tab-enter'
          : 'pointer-events-none fixed top-4 inset-x-4 z-[900] mx-auto max-w-sm animate-tab-enter'
      }
    >
      <div className="pointer-events-auto apple-glass-card flex flex-col gap-1.5 rounded-2xl px-4 py-3">
        {canInspectPlace ? (
          <button
            type="button"
            id="btn-hud-open-detail"
            onClick={() => onOpenDetail(primaryInspectPlace)}
            aria-label={t('map.openHudDetailAria', { name: title })}
            className="group -mx-1.5 -mt-1 flex items-center justify-between gap-2 rounded-xl px-1.5 py-1 text-left transition-colors duration-150 hover:bg-white/[0.08] active:scale-[0.99]"
          >
            <div className="flex min-w-0 items-center gap-2">
              <span className="h-2 w-2 shrink-0 rounded-full bg-[#DFAA63]" aria-hidden="true" />
              <h2
                className="truncate text-[13.5px] font-semibold tracking-tight text-[#F5F2EB] transition-colors group-hover:text-[#DFAA63]"
                title={title}
              >
                {title}
              </h2>
            </div>
            <div className="flex shrink-0 items-center gap-1.5">
              <span className="rounded-full border border-[#DFAA63]/35 bg-[#DFAA63]/12 px-2.5 py-0.5 font-mono text-[10.5px] font-semibold tracking-wide text-[#DFAA63]">
                {badgeLabel}
              </span>
              <svg
                width="14"
                height="14"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2.2"
                strokeLinecap="round"
                strokeLinejoin="round"
                aria-hidden="true"
                className="text-[#F5F2EB]/60 transition-transform duration-150 group-hover:translate-x-0.5 group-hover:text-[#F5F2EB]"
              >
                <polyline points="9 18 15 12 9 6" />
              </svg>
            </div>
          </button>
        ) : (
          <div className="flex items-center justify-between gap-2">
            <div className="flex min-w-0 items-center gap-2">
              <span className="h-2 w-2 shrink-0 rounded-full bg-[#DFAA63]" aria-hidden="true" />
              <h2 className="truncate text-[13.5px] font-semibold tracking-tight text-[#F5F2EB]" title={title}>
                {title}
              </h2>
            </div>
            <span className="shrink-0 rounded-full border border-[#DFAA63]/35 bg-[#DFAA63]/12 px-2.5 py-0.5 font-mono text-[10.5px] font-semibold tracking-wide text-[#DFAA63]">
              {badgeLabel}
            </span>
          </div>
        )}

        {/* Animated Route Progress Track & Moving Navigation Icon */}
        <div
          id="nav-route-progress-track"
          aria-hidden="true"
          className="relative mt-0.5 flex items-center gap-2 py-0.5"
        >
          <span className="h-2 w-2 shrink-0 rounded-full bg-[#F2ECE1]" />
          <div className="relative h-[3px] flex-1 overflow-visible rounded-full bg-[#F2ECE1]/14">
            <motion.div
              initial={prefersReduced ? { scaleX: 1 } : { scaleX: 0 }}
              animate={{ scaleX: 1 }}
              transition={{ duration: 0.75, ease: [0.22, 1, 0.36, 1] }}
              style={{ transformOrigin: 'left center' }}
              className="absolute inset-0 rounded-full bg-gradient-to-r from-[#F2ECE1]/70 via-[#DFAA63] to-[#C5A868]"
            />
            <motion.span
              id="nav-progress-mover"
              initial={prefersReduced ? { left: '50%' } : { left: '0%' }}
              animate={prefersReduced ? { left: '50%' } : { left: ['0%', '96%'] }}
              transition={
                prefersReduced
                  ? undefined
                  : { duration: 3.8, repeat: Infinity, ease: 'easeInOut' }
              }
              className="absolute top-1/2 -translate-x-1/2 -translate-y-1/2 flex h-5 w-5 items-center justify-center rounded-full bg-[#141A14] text-[#DFAA63] ring-1.5 ring-[#F2ECE1] shadow-md"
            >
              <svg width="10" height="10" viewBox="0 0 24 24" fill="currentColor">
                <polygon points="5 3 19 12 5 21 5 3" />
              </svg>
            </motion.span>
          </div>
          <span className="h-2.5 w-2.5 shrink-0 rounded-full bg-[#DFAA63] ring-2 ring-[#DFAA63]/30" />
        </div>

        <div className="mt-0.5 flex items-center justify-between border-t border-[rgba(244,239,230,0.14)] pt-2 text-[12px]">
          <div className="flex items-center gap-1.5 text-[#F5F2EB]">
            <span className="text-[#F5F2EB]/60">
              {isCustomRoute ? t('map.totalEstimate') : t('map.estimate')}
            </span>
            <span
              id="nav-eta-value"
              className="font-mono font-semibold tabular-nums tracking-wide text-[#F5F2EB]"
            >
              {formattedTime}
            </span>
          </div>
          <span className="text-[#F5F2EB]/25" aria-hidden="true">|</span>
          <div className="flex items-center gap-1.5 text-[#F5F2EB]">
            <span className="text-[#F5F2EB]/60">
              {isCustomRoute ? t('map.totalDistance') : t('map.distance')}
            </span>
            <span
              id="nav-distance-value"
              className="font-mono font-semibold tabular-nums tracking-wide text-[#DFAA63]"
            >
              {formattedDistance}
            </span>
          </div>
        </div>

        {isFallbackOrigin && (
          <p className="mt-0.5 text-center text-[10.5px] font-medium text-[#F5F2EB]/65">
            {isCustomRoute ? t('map.gpsFallbackMulti') : t('map.gpsFallbackSingle')}
          </p>
        )}
      </div>
    </aside>
  )
}

export default memo(RouteMetrics)
