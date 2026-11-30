import { memo, useMemo, useState } from 'react'
import { usePreferences } from '../../utils/preferences'
import { MapPinIcon, XIcon } from '../ui/VectorIcons'

// Titik hub transportasi & landmark utama Kota Bogor untuk pemilihan cepat di PC/Laptop
const BOGOR_ORIGIN_PRESETS = [
  { id: 'hub-stasiun', name: 'Stasiun Bogor', lat: -6.5955, lng: 106.7905 },
  { id: 'hub-baranangsiang', name: 'Terminal Baranangsiang', lat: -6.6052, lng: 106.8075 },
  { id: 'hub-alun', name: 'Alun-Alun Kota Bogor', lat: -6.5948, lng: 106.7918 },
  { id: 'hub-krb', name: 'Gerbang Utama Kebun Raya Bogor', lat: -6.6025, lng: 106.7995 },
  { id: 'hub-botani', name: 'Botani Square Bogor', lat: -6.6012, lng: 106.8071 },
  { id: 'hub-kujang', name: 'Tugu Kujang Bogor', lat: -6.6015, lng: 106.8051 },
]

/**
 * Kontrol titik awal rute pada halaman /navigate:
 * - Memprioritaskan GPS nyata via watchPosition bila diizinkan
 * - Saat GPS ditolak/tidak tersedia (terutama di PC/laptop), menyediakan tombol
 *   "Aktifkan GPS", "Pilih Titik Awal di Peta", dan pencarian lokasi awal Bogor.
 */
function NavigationOriginBar({
  userPosition = null,
  locationStatus = 'idle',
  onRequestLocation,
  customOrigin = null,
  onSelectCustomOrigin,
  onClearCustomOrigin,
  isPickingOrigin = false,
  onTogglePickingOrigin,
  allPlaces = [],
}) {
  const { t } = usePreferences()
  const [searchQuery, setSearchQuery] = useState('')
  const [manualExpanded, setManualExpanded] = useState(false)

  const hasLiveGps = Boolean(userPosition && Array.isArray(userPosition) && userPosition.length >= 2)
  const needsOriginFallback = !hasLiveGps && !customOrigin
  const showPickerControls = needsOriginFallback || manualExpanded || isPickingOrigin

  const originCandidates = useMemo(() => {
    const q = searchQuery.trim().toLowerCase()
    const combined = [...BOGOR_ORIGIN_PRESETS]
    const seenNames = new Set(combined.map((item) => item.name.toLowerCase()))

    allPlaces.forEach((place) => {
      const lat = Number(place?.coordinates?.lat)
      const lng = Number(place?.coordinates?.lng)
      if (!place?.name || !Number.isFinite(lat) || !Number.isFinite(lng)) return
      const key = place.name.toLowerCase()
      if (seenNames.has(key)) return
      seenNames.add(key)
      combined.push({ id: `spot-${place.id}`, name: place.name, lat, lng })
    })

    if (!q) return combined.slice(0, 5)
    return combined.filter((item) => item.name.toLowerCase().includes(q)).slice(0, 6)
  }, [allPlaces, searchQuery])

  const statusText = customOrigin
    ? t('map.originCustomPrefix', { label: customOrigin.label })
    : hasLiveGps
      ? t('map.originGpsActive')
      : t('map.originGpsNeeded')

  return (
    <div
      id="nav-origin-bar"
      role="region"
      aria-label={t('map.originAria')}
      className="pointer-events-auto apple-glass-card rounded-2xl px-3.5 py-2.5 text-[#F5F2EB]"
    >
      <div className="flex items-center justify-between gap-2">
        <div className="flex min-w-0 items-center gap-2">
          <span
            aria-hidden="true"
            className={`h-2.5 w-2.5 shrink-0 rounded-full ${
              customOrigin
                ? 'bg-[#DFAA63]'
                : hasLiveGps
                  ? 'bg-emerald-400'
                  : 'bg-amber-400'
            }`}
          />
          <span className="truncate text-[12px] font-medium text-[#F5F2EB]/90">
            {statusText}
          </span>
        </div>

        <div className="flex shrink-0 items-center gap-1.5">
          {customOrigin && (
            <button
              type="button"
              id="btn-clear-custom-origin"
              onClick={() => {
                onClearCustomOrigin?.()
                setManualExpanded(false)
              }}
              className="rounded-lg bg-white/[0.08] px-2 py-1 text-[11px] font-semibold text-[#A3C4A8] transition-colors hover:bg-white/[0.15]"
            >
              {t('map.originUseGpsBtn')}
            </button>
          )}
          {!needsOriginFallback && (
            <button
              type="button"
              id="btn-toggle-origin-panel"
              onClick={() => setManualExpanded((prev) => !prev)}
              className="rounded-lg bg-white/[0.08] px-2 py-1 text-[11px] font-semibold text-[#F5F2EB]/85 transition-colors hover:bg-white/[0.15]"
            >
              {manualExpanded ? t('common.close') : t('map.originChangeBtn')}
            </button>
          )}
        </div>
      </div>

      {isPickingOrigin && (
        <div className="mt-2 flex items-center justify-between gap-2 rounded-xl border border-[#DFAA63]/35 bg-[#DFAA63]/14 px-3 py-2 text-[11.5px] text-[#F5F2EB]">
          <span>{t('map.originPickingHint')}</span>
          <button
            type="button"
            onClick={() => onTogglePickingOrigin?.(false)}
            className="shrink-0 font-semibold text-[#DFAA63] hover:underline"
          >
            {t('map.originCancelPickBtn')}
          </button>
        </div>
      )}

      {showPickerControls && !isPickingOrigin && (
        <div className="mt-2.5 space-y-2 border-t border-white/10 pt-2.5">
          <div className="flex flex-wrap items-center gap-2">
            {!hasLiveGps && (
              <button
                type="button"
                id="btn-nav-enable-gps"
                onClick={() => onRequestLocation?.()}
                className="inline-flex min-h-[36px] items-center gap-1.5 rounded-xl border border-emerald-400/35 bg-emerald-500/15 px-3 text-[11.5px] font-semibold text-emerald-200 transition-colors hover:bg-emerald-500/25 active:scale-[0.98]"
              >
                <span>{locationStatus === 'requesting' ? t('map.gpsSearching') : t('common.enableGps')}</span>
              </button>
            )}

            <button
              type="button"
              id="btn-pick-origin-map"
              aria-pressed={isPickingOrigin}
              onClick={() => onTogglePickingOrigin?.(true)}
              className="inline-flex min-h-[36px] flex-1 items-center justify-center gap-1.5 rounded-xl bg-[#F2ECE1] px-3 text-[11.5px] font-semibold text-[#141A14] transition-colors hover:bg-[#E7DFD1] active:scale-[0.98]"
            >
              <MapPinIcon className="h-3.5 w-3.5" />
              <span>{t('map.originPickOnMapBtn')}</span>
            </button>
          </div>

          <div className="relative">
            <label htmlFor="input-nav-origin-search" className="sr-only">
              {t('map.originSearchPlaceholder')}
            </label>
            <input
              id="input-nav-origin-search"
              type="search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder={t('map.originSearchPlaceholder')}
              className="min-h-[38px] w-full rounded-xl border border-white/12 bg-black/30 px-3 pr-8 text-[12px] text-[#F5F2EB] placeholder:text-[#F5F2EB]/45 focus:border-[#DFAA63]/55 focus:outline-none"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => setSearchQuery('')}
                aria-label={t('explore.clearSearchAria')}
                className="absolute top-1/2 right-1.5 flex h-7 w-7 -translate-y-1/2 items-center justify-center rounded-lg text-[#F5F2EB]/60 hover:text-[#F5F2EB]"
              >
                <XIcon className="h-3.5 w-3.5" />
              </button>
            )}
          </div>

          <div className="flex flex-wrap gap-1.5">
            {originCandidates.map((cand) => (
              <button
                key={cand.id}
                type="button"
                onClick={() => {
                  onSelectCustomOrigin?.({ lat: cand.lat, lng: cand.lng, label: cand.name })
                  setSearchQuery('')
                  setManualExpanded(false)
                }}
                className="inline-flex min-h-[30px] max-w-full items-center gap-1 rounded-lg border border-white/10 bg-white/[0.06] px-2.5 py-1 text-[11px] font-medium text-[#F5F2EB]/85 transition-colors hover:border-[#DFAA63]/45 hover:bg-white/[0.12] hover:text-[#F5F2EB]"
              >
                <MapPinIcon className="h-3 w-3 shrink-0 text-[#8FB596]" />
                <span className="truncate">{cand.name}</span>
              </button>
            ))}
          </div>
        </div>
      )}
    </div>
  )
}

export default memo(NavigationOriginBar)
