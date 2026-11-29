import { memo, useCallback, useEffect, useMemo, useRef, useState } from 'react'
import {
  AnimatePresence,
  motion,
  useMotionValue,
  useReducedMotion,
  useTransform,
} from 'framer-motion'
import SafeImage from './SafeImage'
import { ChevronLeftIcon, ChevronRightIcon, MapPinIcon, RouteWaypointsIcon, StarIcon } from './VectorIcons'
import { getBogorFallbackPhoto } from '../../utils/imageHelper'
import { formatShortDistance } from '../../utils/distance'
import { usePreferences } from '../../utils/preferences'

const SWIPE_OFFSET_THRESHOLD = 78
const SWIPE_VELOCITY_THRESHOLD = 360

function formatStackDistance(place, { distanceUnit, tDuration }) {
  if (typeof place?.distanceKm === 'number' && Number.isFinite(place.distanceKm)) {
    return formatShortDistance(place.distanceKm, { unit: distanceUnit })
  }
  if (place?.travelTime && place.travelTime !== 'Aktifkan GPS' && place.travelTime !== 'Enable GPS') {
    return tDuration ? tDuration(place.travelTime) : place.travelTime
  }
  return null
}

/**
 * Setiap kartu depan memiliki MotionValue `x` terisolasi sendiri agar animasi exit
 * kartu lama (x -> ±360) tidak pernah memengaruhi posisi kartu baru yang masuk.
 */
function DraggableFrontCard({
  place,
  idPrefix,
  total,
  prefersReduced,
  exitDirection,
  dragProgress,
  onAdvance,
  onOpenDetail,
  onStartNavigation,
}) {
  const { t, tCategory, tDuration, distanceUnit } = usePreferences()
  const cardX = useMotionValue(0)
  const frontRotate = useTransform(cardX, [-220, 0, 220], [-14, 0, 14])
  const didDragRef = useRef(false)

  useEffect(() => {
    const unsubscribe = cardX.on('change', (latest) => {
      dragProgress.set(Math.min(1, Math.abs(latest) / 160))
    })
    return () => {
      unsubscribe()
      dragProgress.set(0)
    }
  }, [cardX, dragProgress])

  const fallbackPhoto = getBogorFallbackPhoto(place)
  const distLabel = formatStackDistance(place, { distanceUnit, tDuration })
  const displayRating = Number(place.rating || 0).toFixed(1)

  const handleDragStart = () => {
    didDragRef.current = true
  }

  const handleDragEnd = (_event, info) => {
    const swipedFar = Math.abs(info.offset.x) > SWIPE_OFFSET_THRESHOLD
    const swipedFast = Math.abs(info.velocity.x) > SWIPE_VELOCITY_THRESHOLD

    if (total > 1 && (swipedFar || swipedFast)) {
      const dir = info.offset.x !== 0 ? Math.sign(info.offset.x) : Math.sign(info.velocity.x) || 1
      onAdvance(dir)
    }

    window.setTimeout(() => {
      didDragRef.current = false
    }, 80)
  }

  const handleFrontTap = () => {
    if (didDragRef.current) return
    if (total > 1) {
      onAdvance(1)
    } else {
      onOpenDetail?.(place)
    }
  }

  return (
    <motion.article
      id={`${idPrefix}-front-card`}
      data-place-slug={place.slug}
      custom={exitDirection}
      drag={!prefersReduced && total > 1 ? 'x' : false}
      dragConstraints={{ left: 0, right: 0 }}
      dragElastic={0.9}
      onDragStart={handleDragStart}
      onDragEnd={handleDragEnd}
      initial={
        prefersReduced
          ? { opacity: 0 }
          : { scale: 0.945, y: 11, rotate: 3.2, opacity: 0.88 }
      }
      animate={{ scale: 1, y: 0, rotate: 0, opacity: 1 }}
      exit={(dir) =>
        prefersReduced
          ? { opacity: 0, transition: { duration: 0.14 } }
          : {
              x: dir * 360,
              y: -14,
              rotate: dir * 18,
              opacity: 0,
              scale: 0.92,
              zIndex: 30,
              pointerEvents: 'none',
              transition: { duration: 0.26, ease: [0.22, 1, 0.36, 1] },
            }
      }
      transition={{ type: 'spring', stiffness: 340, damping: 28, mass: 0.8 }}
      style={
        prefersReduced
          ? undefined
          : {
              x: cardX,
              rotate: frontRotate,
              touchAction: 'pan-y',
            }
      }
      whileTap={!prefersReduced && total > 1 ? { scale: 0.985 } : undefined}
      className="absolute inset-0 z-[20] flex flex-col justify-between overflow-hidden rounded-2xl bg-[#151C18] shadow-[0_22px_44px_-14px_rgba(0,0,0,0.75)] will-change-transform cursor-grab active:cursor-grabbing"
    >
      {/* Photo Layer & Tap-to-Flip Button */}
      <button
        type="button"
        onClick={handleFrontTap}
        aria-label={
          total > 1
            ? t('motion.stackTapFlipAria', { name: place.name })
            : place.name
        }
        className="absolute inset-0 z-[1] h-full w-full text-left focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-[#F2ECE1]"
      >
        <SafeImage
          src={place.image || fallbackPhoto}
          fallback={fallbackPhoto}
          alt={place.name}
          loading="eager"
          decoding="async"
          className="h-full w-full object-cover object-center"
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 bg-gradient-to-t from-[#0D120F]/95 via-[#0D120F]/40 to-black/20 sm:landscape:from-[#0D120F]/30 sm:landscape:via-transparent sm:landscape:to-transparent md:from-[#0D120F]/30 md:via-transparent md:to-transparent"
        />
      </button>

      {/* Top Meta Strip (Mobile Portrait tetap utuh; disembunyikan di Landscape/Desktop karena tampil di panel kanan) */}
      <div className="pointer-events-none relative z-[10] flex items-center justify-between gap-2 p-3.5 sm:landscape:hidden md:hidden">
        {place.category ? (
          <span className="rounded-lg bg-[#121915]/82 px-2.5 py-1 text-[11px] font-semibold text-[#F5F2EB] backdrop-blur-md">
            {tCategory(place.category)}
          </span>
        ) : (
          <span />
        )}

        <span className="inline-flex items-center gap-1 rounded-lg bg-[#121915]/82 px-2.5 py-1 text-[12px] font-semibold tabular-nums text-[#F5F2EB] backdrop-blur-md">
          <StarIcon filled className="h-3.5 w-3.5 text-[#C5A868]" aria-hidden="true" />
          {displayRating}
        </span>
      </div>

      {/* Bottom Editorial Info + Action Buttons (Mobile Portrait tetap utuh; disembunyikan di Landscape/Desktop) */}
      <div className="pointer-events-none relative z-[10] flex items-end justify-between gap-3 p-4 sm:landscape:hidden md:hidden">
        <div className="min-w-0 flex-1">
          <h3 className="line-clamp-1 text-[18px] font-bold tracking-[-0.02em] text-[#F5F2EB] drop-shadow-[0_1px_6px_rgba(0,0,0,0.65)]">
            {place.name}
          </h3>
          <p className="mt-0.5 flex items-center gap-1.5 text-[12.5px] text-[#D7DFD8]">
            <MapPinIcon className="h-3.5 w-3.5 shrink-0 text-[#C5A868]" aria-hidden="true" />
            <span className="truncate">
              {distLabel || place.address || place.location || t('common.bogorWestJava')}
            </span>
          </p>
        </div>

        <div className="pointer-events-auto flex shrink-0 items-center gap-1.5">
          {onStartNavigation && (
            <button
              type="button"
              onPointerDown={(e) => e.stopPropagation()}
              onClick={(e) => {
                e.stopPropagation()
                onStartNavigation(place)
              }}
              aria-label={t('foryou.quickRouteAria', { name: place.name })}
              className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#18211C]/90 text-[#F5F2EB] backdrop-blur-md transition-colors duration-150 hover:bg-[#233029] active:scale-[0.95]"
            >
              <RouteWaypointsIcon className="h-4 w-4 text-[#C5A868]" aria-hidden="true" />
            </button>
          )}
          <button
            type="button"
            id={`${idPrefix}-open-detail`}
            onPointerDown={(e) => e.stopPropagation()}
            onClick={(e) => {
              e.stopPropagation()
              onOpenDetail?.(place)
            }}
            className="inline-flex min-h-[40px] items-center justify-center rounded-xl bg-[#F2ECE1] px-3.5 py-2 text-[12.5px] font-semibold text-[#141A14] transition-colors duration-150 hover:bg-[#E7DFD1] active:scale-[0.96]"
          >
            {t('foryou.viewDetail')}
          </button>
        </div>
      </div>
    </motion.article>
  )
}

function InteractivePhotoStack({
  places = [],
  onOpenDetail,
  onStartNavigation,
  heading,
  subtitle,
  idPrefix = 'photo-stack',
}) {
  const { t, tCategory, tDynamic, tDuration, distanceUnit } = usePreferences()
  const prefersReduced = useReducedMotion()
  const [activeIndex, setActiveIndex] = useState(0)
  const [exitDirection, setExitDirection] = useState(1)

  const dragProgress = useMotionValue(0)
  const secondScale = useTransform(dragProgress, [0, 1], [0.945, 0.995])
  const secondY = useTransform(dragProgress, [0, 1], [11, 2])
  const secondRotate = useTransform(dragProgress, [0, 1], [3.4, 0.4])
  const secondOpacity = useTransform(dragProgress, [0, 1], [0.85, 1])

  const thirdScale = useTransform(dragProgress, [0, 1], [0.89, 0.945])
  const thirdY = useTransform(dragProgress, [0, 1], [20, 11])
  const thirdRotate = useTransform(dragProgress, [0, 1], [-3.8, 1.4])
  const thirdOpacity = useTransform(dragProgress, [0, 1], [0.58, 0.85])

  // Deduplikasi destinasi agar setiap kartu dalam tumpukan selalu unik
  const deck = useMemo(() => {
    if (!Array.isArray(places)) return []
    const seen = new Set()
    const unique = []
    for (const item of places) {
      if (!item) continue
      const key = item.slug || String(item.id || item.name)
      if (!key || seen.has(key)) continue
      seen.add(key)
      unique.push(item)
      if (unique.length >= 8) break
    }
    return unique
  }, [places])

  const total = deck.length
  const safeIndex = total > 0 ? activeIndex % total : 0

  const advanceCard = useCallback(
    (dir = 1) => {
      if (total <= 1) return
      setExitDirection(dir >= 0 ? 1 : -1)
      setActiveIndex((prev) => (prev + 1) % total)
    },
    [total],
  )

  const goPrev = useCallback(() => {
    if (total <= 1) return
    setExitDirection(-1)
    setActiveIndex((prev) => (prev - 1 + total) % total)
  }, [total])

  const goNext = useCallback(() => {
    if (total <= 1) return
    setExitDirection(1)
    setActiveIndex((prev) => (prev + 1) % total)
  }, [total])

  const goToIndex = useCallback(
    (targetIdx) => {
      if (total <= 1 || targetIdx === safeIndex) return
      setExitDirection(targetIdx > safeIndex ? 1 : -1)
      setActiveIndex(targetIdx)
    },
    [total, safeIndex],
  )

  if (total === 0) return null

  const frontPlace = deck[safeIndex]
  const secondPlace = total > 1 ? deck[(safeIndex + 1) % total] : null
  const thirdPlace = total > 2 ? deck[(safeIndex + 2) % total] : null
  const frontDistLabel = formatStackDistance(frontPlace, { distanceUnit, tDuration })
  const frontDisplayRating = Number(frontPlace.rating || 0).toFixed(1)
  const frontLocation = frontPlace.address || frontPlace.location || t('common.bogorWestJava')
  const frontDescription = frontPlace.description
    ? tDynamic(frontPlace.description)
    : t('motion.stackFallbackDesc')

  return (
    <section
      id={`${idPrefix}-section`}
      aria-label={heading || t('motion.stackHeading')}
      className="select-none sm:landscape:mx-auto sm:landscape:max-w-5xl md:mx-auto md:max-w-5xl"
    >
      {/* Header & Kontrol Navigasi: terkunci rapi dalam kontainer max-w-5xl di Landscape & Desktop */}
      <div className="mb-3 flex items-end justify-between gap-3 px-0.5 sm:landscape:mb-4 md:mb-4">
        <div className="min-w-0">
          <h2 className="text-[17px] font-bold tracking-[-0.02em] text-[#F5F2EB] sm:text-[18px]">
            {heading || t('motion.stackHeading')}
          </h2>
          <p className="mt-0.5 text-[12.5px] text-[#A7B2AA]">
            {subtitle || t('motion.stackHint')}
          </p>
        </div>

        {total > 1 && (
          <div id={`${idPrefix}-controls`} className="flex shrink-0 items-center gap-2">
            <span
              id={`${idPrefix}-counter`}
              className="text-[12px] font-medium tabular-nums text-[#94A198]"
            >
              {safeIndex + 1} / {total}
            </span>
            <button
              type="button"
              id={`${idPrefix}-prev-btn`}
              onClick={goPrev}
              aria-label={t('motion.stackPrevAria')}
              className="hidden h-9 w-9 items-center justify-center rounded-xl border border-white/[0.08] bg-[#18211C] text-[#F5F2EB] transition-colors duration-150 hover:bg-[#222F28] active:scale-[0.94] sm:landscape:flex md:flex md:h-10 md:w-10"
            >
              <ChevronLeftIcon className="h-4 w-4" />
            </button>
            <button
              type="button"
              id={`${idPrefix}-next-btn`}
              onClick={goNext}
              aria-label={t('motion.stackNextAria')}
              className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#18211C] text-[#F5F2EB] transition-colors duration-150 hover:bg-[#222F28] active:scale-[0.94] sm:landscape:border sm:landscape:border-white/[0.08] md:h-10 md:w-10 md:border md:border-white/[0.08]"
            >
              <ChevronRightIcon className="h-4 w-4" />
            </button>
          </div>
        )}
      </div>

      {/* Kontainer Utama: Mobile Portrait tetap 1 kolom polos; Landscape & Desktop menjadi Split Hero Card 2 Kolom */}
      <div
        id={`${idPrefix}-hero-wrapper`}
        className="sm:landscape:grid sm:landscape:grid-cols-12 sm:landscape:items-center sm:landscape:gap-6 sm:landscape:rounded-3xl sm:landscape:border sm:landscape:border-[rgba(244,239,230,0.12)] sm:landscape:bg-[#151D17]/88 sm:landscape:p-5 sm:landscape:shadow-[0_24px_54px_-28px_rgba(0,0,0,0.75)] sm:landscape:backdrop-blur-xl md:grid md:grid-cols-12 md:items-center md:gap-7 md:rounded-3xl md:border md:border-[rgba(244,239,230,0.12)] md:bg-[#151D17]/88 md:p-6 md:shadow-[0_24px_54px_-28px_rgba(0,0,0,0.75)] md:backdrop-blur-xl lg:gap-9 lg:p-7"
      >
        {/* Kolom Kiri: Tumpukan Kartu Foto Interaktif */}
        <div className="sm:landscape:col-span-6 md:col-span-6">
          {/* Stacked Card Stage: Background deck sits at z-[1]/z-[10], active draggable card at z-[20] */}
          <div
            id={`${idPrefix}-stage`}
            className="relative isolate mx-auto h-[272px] w-full max-w-[420px] sm:landscape:max-w-md md:h-[312px] md:max-w-md lg:h-[352px] lg:max-w-lg max-[950px]:landscape:h-[236px]"
          >
            {/* Depth 2 (deepest card) */}
            {thirdPlace && (
              <motion.div
                key={`third-${thirdPlace.slug || thirdPlace.id}`}
                aria-hidden="true"
                style={
                  prefersReduced
                    ? { scale: 0.91, y: 18, opacity: 0.55 }
                    : {
                        scale: thirdScale,
                        y: thirdY,
                        rotate: thirdRotate,
                        opacity: thirdOpacity,
                      }
                }
                className="pointer-events-none absolute inset-0 z-[1] overflow-hidden rounded-2xl bg-[#151C18] shadow-[0_14px_30px_-14px_rgba(0,0,0,0.6)]"
              >
                <SafeImage
                  src={thirdPlace.image || getBogorFallbackPhoto(thirdPlace)}
                  fallback={getBogorFallbackPhoto(thirdPlace)}
                  alt=""
                  loading="lazy"
                  decoding="async"
                  className="h-full w-full object-cover object-center"
                />
                <div className="absolute inset-0 bg-[#0E1310]/45" />
              </motion.div>
            )}

            {/* Depth 1 (next card up, scales & straightens dynamically as front card drags) */}
            {secondPlace && (
              <motion.div
                key={`second-${secondPlace.slug || secondPlace.id}`}
                aria-hidden="true"
                style={
                  prefersReduced
                    ? { scale: 0.955, y: 10, opacity: 0.82 }
                    : {
                        scale: secondScale,
                        y: secondY,
                        rotate: secondRotate,
                        opacity: secondOpacity,
                      }
                }
                className="pointer-events-none absolute inset-0 z-[10] overflow-hidden rounded-2xl bg-[#151C18] shadow-[0_18px_36px_-14px_rgba(0,0,0,0.65)]"
              >
                <SafeImage
                  src={secondPlace.image || getBogorFallbackPhoto(secondPlace)}
                  fallback={getBogorFallbackPhoto(secondPlace)}
                  alt=""
                  loading="lazy"
                  decoding="async"
                  className="h-full w-full object-cover object-center"
                />
                <div className="absolute inset-0 bg-gradient-to-t from-[#0E1310]/80 via-[#0E1310]/25 to-transparent" />
              </motion.div>
            )}

            {/* Depth 0 (interactive front card with isolated drag MotionValue) */}
            <AnimatePresence initial={false} custom={exitDirection}>
              <DraggableFrontCard
                key={`front-${safeIndex}-${frontPlace.slug || frontPlace.id}`}
                place={frontPlace}
                idPrefix={idPrefix}
                total={total}
                prefersReduced={prefersReduced}
                exitDirection={exitDirection}
                dragProgress={dragProgress}
                onAdvance={advanceCard}
                onOpenDetail={onOpenDetail}
                onStartNavigation={onStartNavigation}
              />
            </AnimatePresence>
          </div>

          {/* Subtle Progress Dots */}
          {total > 1 && (
            <div
              className="mt-7 flex items-center justify-center gap-1.5 sm:landscape:mt-5 md:mt-6"
              aria-hidden="true"
            >
              {deck.map((item, i) => (
                <button
                  key={item.slug || item.id || i}
                  type="button"
                  tabIndex={-1}
                  onClick={() => goToIndex(i)}
                  className={`h-1.5 rounded-full transition-all duration-200 ${
                    i === safeIndex
                      ? 'w-5 bg-[#C5A868]'
                      : 'w-1.5 bg-[#F2ECE1]/20 hover:bg-[#F2ECE1]/40'
                  }`}
                />
              ))}
            </div>
          )}
        </div>

        {/* Kolom Kanan (Khusus Landscape & Desktop): Panel Ringkasan Destinasi Aktif tersinkronisasi */}
        <div
          id={`${idPrefix}-summary-panel`}
          className="hidden min-w-0 flex-col justify-center sm:landscape:col-span-6 sm:landscape:flex md:col-span-6 md:flex"
        >
          <AnimatePresence mode="wait" initial={false}>
            <motion.div
              key={`summary-${frontPlace.slug || frontPlace.id}`}
              initial={prefersReduced ? { opacity: 0 } : { opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              exit={prefersReduced ? { opacity: 0 } : { opacity: 0, y: -6 }}
              transition={{ duration: 0.22, ease: [0.22, 1, 0.36, 1] }}
              className="flex min-w-0 flex-col"
            >
              {/* Meta Strip: Kategori, Rating, dan Jarak */}
              <div className="flex flex-wrap items-center gap-2">
                {frontPlace.category && (
                  <span className="apple-glass-pill rounded-full px-3 py-1 text-[11.5px] font-semibold tracking-tight text-[#EBF0EB]">
                    {tCategory(frontPlace.category)}
                  </span>
                )}
                <span className="inline-flex items-center gap-1 rounded-full bg-white/[0.06] px-2.5 py-1 text-[12px] font-semibold tabular-nums text-[#F5F2EB]">
                  <StarIcon filled className="h-3.5 w-3.5 text-[#DFAA63]" aria-hidden="true" />
                  {frontDisplayRating}
                </span>
                {frontDistLabel && (
                  <span className="inline-flex items-center rounded-full bg-[#DFAA63]/12 px-2.5 py-1 text-[11.5px] font-medium tabular-nums text-[#DFAA63]">
                    {t('foryou.distanceFromYou', { distance: frontDistLabel })}
                  </span>
                )}
              </div>

              {/* Nama Destinasi Aktif */}
              <h3
                id={`${idPrefix}-summary-title`}
                className="mt-3 line-clamp-2 text-[20px] font-bold leading-snug tracking-[-0.025em] text-[#F5F2EB] md:text-[24px] lg:text-[26px]"
              >
                {frontPlace.name}
              </h3>

              {/* Alamat Singkat */}
              <p className="mt-1.5 flex items-start gap-1.5 text-[13px] leading-snug text-[#C8D2CB]">
                <MapPinIcon className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#DFAA63]" aria-hidden="true" />
                <span className="line-clamp-1 min-w-0">{frontLocation}</span>
              </p>

              {/* Deskripsi Ringkas */}
              <p className="mt-3 line-clamp-3 text-[13px] leading-relaxed text-[#A7B2AA] md:text-[13.5px] max-[950px]:landscape:mt-2 max-[950px]:landscape:line-clamp-2">
                {frontDescription}
              </p>

              {/* Tombol Aksi Cepat: Mulai Rute & Lihat Detail */}
              <div className="mt-5 flex flex-wrap items-center gap-2.5 max-[950px]:landscape:mt-3.5">
                {onStartNavigation && (
                  <button
                    type="button"
                    id={`${idPrefix}-panel-route-btn`}
                    onClick={() => onStartNavigation(frontPlace)}
                    aria-label={t('foryou.quickRouteAria', { name: frontPlace.name })}
                    className="apple-retro-cta inline-flex min-h-[44px] items-center justify-center gap-2 rounded-xl px-5 py-2.5 text-[13px] font-semibold active:scale-[0.98]"
                  >
                    <RouteWaypointsIcon className="h-4 w-4 shrink-0" aria-hidden="true" />
                    <span>{t('motion.stackStartRoute')}</span>
                  </button>
                )}

                <button
                  type="button"
                  id={`${idPrefix}-panel-detail-btn`}
                  onClick={() => onOpenDetail?.(frontPlace)}
                  className={
                    onStartNavigation
                      ? 'apple-glass-pill inline-flex min-h-[44px] items-center justify-center rounded-xl px-5 py-2.5 text-[13px] font-semibold text-[#F5F2EB] transition-colors duration-150 hover:bg-white/[0.14] active:scale-[0.98]'
                      : 'apple-retro-cta inline-flex min-h-[44px] items-center justify-center rounded-xl px-5 py-2.5 text-[13px] font-semibold active:scale-[0.98]'
                  }
                >
                  {t('motion.stackViewDetail')}
                </button>
              </div>
            </motion.div>
          </AnimatePresence>
        </div>
      </div>
    </section>
  )
}

export default memo(InteractivePhotoStack)
