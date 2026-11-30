import { Suspense, lazy, memo, useCallback, useEffect, useMemo, useRef, useState } from 'react'
import GlassModal from '../ui/GlassModal'
import SafeImage from '../ui/SafeImage'
import SabahMascot from '../ui/SabahMascot'
import ScrollToTopButton from '../ui/ScrollToTopButton'
import BackButton from '../ui/BackButton'

const CustomRoutePage = lazy(() => import('./CustomRoutePage'))
const NotificationDrawer = lazy(() => import('../ui/NotificationDrawer'))
const InteractivePhotoStack = lazy(() => import('../ui/InteractivePhotoStack'))
import { apiFetch, getAuthToken } from '../../utils/api'
import { pushAppNotification } from '../../utils/notifications'
import { DEFAULT_AVATAR_PLACEHOLDER, getBogorFallbackPhoto } from '../../utils/imageHelper'
import { usePreferences } from '../../utils/preferences'
import {
  BellIcon,
  CheckIcon,
  ChevronRightIcon,
  CompassIcon,
  EditIcon,
  HeartIcon,
  MapIcon,
  MapPinIcon,
  RefreshIcon,
  StarIcon,
  UserIcon,
} from '../ui/VectorIcons'

const SAVED_SORT_OPTIONS = [
  { key: 'Terbaru', labelKey: 'saved.sortLatest' },
  { key: 'Terlama', labelKey: 'saved.sortOldest' },
  { key: 'Nama A-Z', labelKey: 'saved.sortNameAZ' },
]

function SavedPlaceRow({ place, secondaryMeta, onSelect }) {
  const { tCategory } = usePreferences()
  const photoFallback = getBogorFallbackPhoto(place)

  return (
    <button
      type="button"
      onClick={() => onSelect?.(place)}
      className="group flex min-h-[72px] w-full items-center gap-3.5 px-4 py-3 text-left transition-colors duration-150 hover:bg-[#1C2520] active:bg-[#222D27]"
    >
      <div className="h-13 w-13 shrink-0 overflow-hidden rounded-xl bg-[#1C2520]">
        <SafeImage
          src={place.image || photoFallback}
          fallback={photoFallback}
          alt={place.name}
          loading="lazy"
          decoding="async"
          className="h-full w-full object-cover object-center transition-transform duration-300 group-hover:scale-105"
        />
      </div>
      <div className="min-w-0 flex-1">
        {place.category && (
          <span className="block truncate text-[11.5px] font-medium text-[#C5A868]">
            {tCategory(place.category)}
          </span>
        )}
        <h2 className="mt-0.5 truncate text-[15px] font-semibold tracking-[-0.015em] text-[#F5F2EB] transition-colors group-hover:text-white">
          {place.name}
        </h2>
        <div className="mt-0.5 flex items-center gap-1.5 text-[12.5px] text-[#A7B2AA]">
          <span className="inline-flex items-center gap-1 font-semibold tabular-nums text-[#F5F2EB]">
            <StarIcon filled className="h-3.5 w-3.5 shrink-0 text-[#C5A868]" />
            {Number(place.rating || 0).toFixed(1)}
          </span>
          {secondaryMeta && (
            <>
              <span aria-hidden="true" className="text-[#94A198]/60">•</span>
              <span className="truncate tabular-nums">{secondaryMeta}</span>
            </>
          )}
        </div>
      </div>
      <ChevronRightIcon className="h-4 w-4 shrink-0 text-[#94A198] transition-transform duration-150 group-hover:translate-x-0.5 group-hover:text-[#F5F2EB]" />
    </button>
  )
}

function MicroThumbStack({ places }) {
  if (!Array.isArray(places) || places.length === 0) return null
  const thumbs = places.slice(0, 2)

  return (
    <div className="flex shrink-0 items-center -space-x-2" aria-hidden="true">
      {thumbs.map((place, index) => {
        const fallback = getBogorFallbackPhoto(place)
        return (
          <div
            key={place.id || place.slug || index}
            className="h-8 w-8 overflow-hidden rounded-lg bg-[#1C2520] ring-2 ring-[#151C18]"
          >
            <SafeImage
              src={place.image || fallback}
              fallback={fallback}
              alt=""
              loading="lazy"
              decoding="async"
              className="h-full w-full object-cover object-center"
            />
          </div>
        )
      })}
    </div>
  )
}

function SavedActivitiesPage({
  tourists = [],
  favorites = [],
  recentSlugs = [],
  onSelectPlace,
  onStartCustomRoute,
  isLoggedIn = false,
  currentUser = null,
  onRequireLogin,
  onOpenProfile,
}) {
  const { t, tDynamic } = usePreferences()
  const [activeFolderView, setActiveFolderView] = useState(null)
  const [showNotificationDrawer, setShowNotificationDrawer] = useState(false)
  const mainScrollRef = useRef(null)
  const recentScrollRef = useRef(null)
  const favoritesScrollRef = useRef(null)

  const [showActivityModal, setShowActivityModal] = useState(false)
  const [editingActivity, setEditingActivity] = useState(null)
  const [newActivityName, setNewActivityName] = useState('')
  const [newActivityLocation, setNewActivityLocation] = useState('')
  const [activitySpotId, setActivitySpotId] = useState('')
  const [activityError, setActivityError] = useState('')
  const [isSubmittingActivity, setIsSubmittingActivity] = useState(false)

  const [activityToDelete, setActivityToDelete] = useState(null)
  const [isDeletingActivity, setIsDeletingActivity] = useState(false)

  const [userActivities, setUserActivities] = useState([])
  const [customRoutesCount, setCustomRoutesCount] = useState(0)
  const [savedRetryNonce, setSavedRetryNonce] = useState(0)
  const [savedLoadState, setSavedLoadState] = useState({ key: null, error: false })

  const [showSortMenu, setShowSortMenu] = useState(false)
  const [sortOption, setSortOption] = useState('Terbaru')

  const expectedSavedKey =
    isLoggedIn && getAuthToken() && activeFolderView === null
      ? `${currentUser?.id || 'auth'}:${savedRetryNonce}`
      : null
  const isLoadingSaved = Boolean(expectedSavedKey && savedLoadState.key !== expectedSavedKey)
  const savedFetchError = Boolean(
    expectedSavedKey && savedLoadState.key === expectedSavedKey && savedLoadState.error,
  )

  useEffect(() => {
    if (!expectedSavedKey) {
      return undefined
    }

    let isMounted = true

    apiFetch('/api/saved-activities')
      .then((res) => {
        if (!res.ok) throw new Error(`HTTP ${res.status}`)
        return res.json()
      })
      .then((json) => {
        if (isMounted && json?.data) {
          if (Array.isArray(json.data.activities)) {
            setUserActivities(
              json.data.activities.map((a) => ({
                id: a.id,
                tourist_spot_id: a.tourist_spot_id,
                spot_slug: a.spot_slug,
                name: a.name,
                location: a.location,
                date: a.date_label || 'Baru saja',
              })),
            )
          } else {
            setUserActivities([])
          }
          if (Array.isArray(json.data.custom_routes)) {
            setCustomRoutesCount(json.data.custom_routes.length)
          } else {
            setCustomRoutesCount(0)
          }
          setSavedLoadState({ key: expectedSavedKey, error: false })
        }
      })
      .catch((err) => {
        console.warn('Gagal memuat aktivitas tersimpan dari API:', err)
        if (isMounted) {
          setSavedLoadState({ key: expectedSavedKey, error: true })
        }
      })

    return () => {
      isMounted = false
    }
  }, [expectedSavedKey])

  const sortedSpotOptions = useMemo(
    () => [...tourists].sort((a, b) => (a.name || '').localeCompare(b.name || '')),
    [tourists],
  )

  const resolveLinkedSpot = useCallback(
    (act) => {
      if (!act || !Array.isArray(tourists) || tourists.length === 0) return null
      if (act.tourist_spot_id) {
        const byId = tourists.find((s) => Number(s.id) === Number(act.tourist_spot_id))
        if (byId) return byId
      }
      if (act.spot_slug) {
        const bySlug = tourists.find((s) => s.slug === act.spot_slug)
        if (bySlug) return bySlug
      }
      return null
    },
    [tourists],
  )

  const effectiveUserActivities = useMemo(() => {
    if (!isLoggedIn) return []
    if (sortOption === 'Nama A-Z') {
      return [...userActivities].sort((a, b) => (a.name || '').localeCompare(b.name || ''))
    }
    if (sortOption === 'Terlama') {
      return [...userActivities].reverse()
    }
    return userActivities
  }, [isLoggedIn, userActivities, sortOption])

  const effectiveCustomRoutesCount = isLoggedIn ? customRoutesCount : 0

  const handleConfirmDeleteActivity = async () => {
    if (!activityToDelete || isDeletingActivity) return
    const target = activityToDelete
    setIsDeletingActivity(true)
    const prevActivities = userActivities
    setUserActivities((prev) => prev.filter((a) => a.id !== target.id))
    try {
      const res = await apiFetch(`/api/saved-activities/${target.id}`, {
        method: 'DELETE',
      })
      if (!res.ok) throw new Error(`HTTP ${res.status}`)
      setActivityToDelete(null)
      pushAppNotification({
        type: 'info',
        title: t('saved.notifDeletedTitle'),
        desc: t('saved.notifDeletedDesc', { name: target.name }),
      })
    } catch (err) {
      console.warn('Gagal menghapus aktivitas tersimpan:', err)
      setUserActivities(prevActivities)
    } finally {
      setIsDeletingActivity(false)
    }
  }

  const handleAddPlusClick = () => {
    if (!isLoggedIn) {
      if (onRequireLogin) onRequireLogin()
    } else {
      setEditingActivity(null)
      setNewActivityName('')
      setNewActivityLocation('')
      setActivitySpotId('')
      setActivityError('')
      setShowActivityModal(true)
    }
  }

  const handleOpenEditActivity = (act) => {
    const linked = resolveLinkedSpot(act)
    setEditingActivity(act)
    setNewActivityName(act.name || '')
    setNewActivityLocation(act.location || '')
    setActivitySpotId(linked ? String(linked.id) : '')
    setActivityError('')
    setShowActivityModal(true)
  }

  const handleCloseActivityModal = () => {
    if (isSubmittingActivity) return
    setShowActivityModal(false)
    setEditingActivity(null)
    setActivityError('')
  }

  const handleSpotSelectChange = (spotIdValue) => {
    setActivitySpotId(spotIdValue)
    if (!spotIdValue) return
    const chosen = tourists.find((s) => String(s.id) === String(spotIdValue))
    if (chosen) {
      setNewActivityLocation(chosen.name)
    }
  }

  const handleActivitySubmit = async (e) => {
    e.preventDefault()
    if (!newActivityName.trim() || !newActivityLocation.trim() || isSubmittingActivity) return

    const nameText = newActivityName.trim()
    const locText = newActivityLocation.trim()
    const linkedSpot = activitySpotId
      ? tourists.find((s) => String(s.id) === String(activitySpotId)) ?? null
      : null

    const payload = {
      name: nameText,
      location: locText,
      tourist_spot_id: linkedSpot ? linkedSpot.id : null,
      spot_slug: linkedSpot ? linkedSpot.slug : null,
    }

    setIsSubmittingActivity(true)
    setActivityError('')

    try {
      if (editingActivity) {
        const res = await apiFetch(`/api/saved-activities/${editingActivity.id}`, {
          method: 'PUT',
          headers: {
            'Content-Type': 'application/json',
            Accept: 'application/json',
          },
          body: JSON.stringify(payload),
        })
        if (!res.ok) {
          throw new Error(`HTTP ${res.status}`)
        }
        const json = await res.json().catch(() => null)
        const updated = json?.data
        setUserActivities((prev) =>
          prev.map((item) =>
            item.id === editingActivity.id
              ? {
                id: updated?.id ?? editingActivity.id,
                tourist_spot_id: updated?.tourist_spot_id ?? payload.tourist_spot_id,
                spot_slug: updated?.spot_slug ?? payload.spot_slug,
                name: updated?.name ?? nameText,
                location: updated?.location ?? locText,
                date: updated?.date_label || item.date || 'Baru saja',
              }
              : item,
          ),
        )
        setShowActivityModal(false)
        setEditingActivity(null)
        setNewActivityName('')
        setNewActivityLocation('')
        setActivitySpotId('')
        pushAppNotification({
          type: 'success',
          title: t('saved.notifUpdatedTitle'),
          desc: t('saved.notifUpdatedDesc', { name: nameText, location: locText }),
        })
      } else {
        const res = await apiFetch('/api/saved-activities', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Accept: 'application/json',
          },
          body: JSON.stringify(payload),
        })
        if (!res.ok) {
          throw new Error(`HTTP ${res.status}`)
        }
        const json = await res.json().catch(() => null)
        if (json?.data?.id) {
          const created = {
            id: json.data.id,
            tourist_spot_id: json.data.tourist_spot_id,
            spot_slug: json.data.spot_slug,
            name: json.data.name,
            location: json.data.location,
            date: json.data.date_label || 'Baru saja',
          }
          setUserActivities((prev) => [created, ...prev])
        }
        setShowActivityModal(false)
        setNewActivityName('')
        setNewActivityLocation('')
        setActivitySpotId('')
        pushAppNotification({
          type: 'success',
          title: t('saved.notifSavedTitle'),
          desc: t('saved.notifSavedDesc', { name: nameText, location: locText }),
        })
      }
    } catch (err) {
      console.warn('Gagal menyimpan aktivitas ke server:', err)
      setActivityError(t('saved.saveError'))
    } finally {
      setIsSubmittingActivity(false)
    }
  }

  const favoritePlaces = useMemo(() => {
    const list = tourists.filter((t) => favorites.includes(t.slug))
    if (sortOption === 'Nama A-Z') {
      return [...list].sort((a, b) => a.name.localeCompare(b.name))
    }
    if (sortOption === 'Terlama') {
      return [...list].reverse()
    }
    return list
  }, [tourists, favorites, sortOption])

  const recentPlaces = useMemo(() => {
    if (!Array.isArray(tourists) || tourists.length === 0) return []
    if (Array.isArray(recentSlugs) && recentSlugs.length > 0) {
      return recentSlugs
        .map((slug) => tourists.find((t) => t.slug === slug))
        .filter(Boolean)
    }
    return tourists.slice(0, 2)
  }, [tourists, recentSlugs])

  const formatPlacesCount = (count) =>
    t(count === 1 ? 'saved.spotsCountSingle' : 'saved.spotsCount', { count })

  const formatRoutesCount = (count) =>
    t(count === 1 ? 'saved.routesCountSingle' : 'saved.routesCount', { count })

  if (activeFolderView === 'custom-route') {
    return (
      <Suspense fallback={<div className="h-full w-full bg-[#0E1310]" />}>
        <CustomRoutePage
          tourists={tourists}
          favorites={favorites}
          userActivities={effectiveUserActivities}
          currentUser={currentUser}
          onBack={() => setActiveFolderView(null)}
          onStartCustomRoute={onStartCustomRoute}
        />
      </Suspense>
    )
  }

  if (activeFolderView === 'recent') {
    return (
      <div className="relative h-full min-h-0 w-full">
        <div
          ref={recentScrollRef}
          style={{ paddingBottom: 'calc(env(safe-area-inset-bottom, 0px) + 136px)' }}
          className="animate-tab-enter h-full min-h-0 w-full overflow-x-hidden overflow-y-auto overscroll-contain bg-[#0E1310] text-[#F5F2EB] will-change-transform transform-gpu"
        >
          <div className="mx-auto w-full max-w-4xl px-5 pt-6 sm:px-6 lg:px-8">
            <header className="flex items-center gap-3 pb-4">
              <BackButton
                id="btn-back-recent-list"
                onClick={() => setActiveFolderView(null)}
                ariaLabel={t('saved.backToFoldersAria')}
              />
              <div className="min-w-0">
                <h1 className="truncate text-[24px] font-bold tracking-[-0.025em] text-[#F5F2EB] sm:text-[28px]">
                  {t('saved.recentHeader')}
                </h1>
                <p className="mt-0.5 text-[13px] text-[#A7B2AA]">
                  {t('saved.recentSubtitle')}
                </p>
              </div>
            </header>

            {recentPlaces.length === 0 ? (
              <div className="mt-6 rounded-2xl bg-[#151C18] px-6 py-10 text-center">
                <div className="mx-auto mb-3.5 flex h-12 w-12 items-center justify-center rounded-xl bg-[#1C2520] text-[#C5A868]">
                  <CompassIcon className="h-6 w-6" duotone />
                </div>
                <p className="text-[15px] font-semibold text-[#F5F2EB]">{t('saved.recentEmptyTitle')}</p>
                <p className="mx-auto mt-1 max-w-xs text-[13px] leading-relaxed text-[#A7B2AA]">
                  {t('saved.recentEmptyDesc')}
                </p>
              </div>
            ) : (
              <div className="mt-2 space-y-7">
                {recentPlaces.length >= 2 && (
                  <Suspense fallback={<div className="shimmer-skeleton h-72 w-full rounded-2xl bg-white/[0.04]" />}>
                    <InteractivePhotoStack
                      idPrefix="recent-stack"
                      places={recentPlaces}
                      heading={t('motion.stackRecentHeading')}
                      subtitle={t('motion.stackRecentHint')}
                      onOpenDetail={onSelectPlace}
                    />
                  </Suspense>
                )}
                <ul className="divide-y divide-[#F2ECE1]/[0.07] overflow-hidden rounded-2xl bg-[#151C18]">
                  {recentPlaces.map((place) => (
                    <li key={place.id || place.slug}>
                      <SavedPlaceRow
                        place={place}
                        secondaryMeta={place.travelTime || place.distance || 'Bogor'}
                        onSelect={onSelectPlace}
                      />
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </div>
        </div>

        <ScrollToTopButton
          scrollContainerRef={recentScrollRef}
          className="absolute right-4 bottom-24 z-40 sm:right-6"
        />
      </div>
    )
  }

  if (activeFolderView === 'favorites') {
    return (
      <div className="relative h-full min-h-0 w-full">
        <div
          ref={favoritesScrollRef}
          style={{ paddingBottom: 'calc(env(safe-area-inset-bottom, 0px) + 136px)' }}
          className="animate-tab-enter h-full min-h-0 w-full overflow-x-hidden overflow-y-auto overscroll-contain bg-[#0E1310] text-[#F5F2EB] will-change-transform transform-gpu"
        >
          <div className="mx-auto w-full max-w-4xl px-5 pt-6 sm:px-6 lg:px-8">
            <header className="flex items-center gap-3 pb-4">
              <BackButton
                id="btn-back-favorites-list"
                onClick={() => setActiveFolderView(null)}
                ariaLabel={t('saved.backToFoldersAria')}
              />
              <div className="min-w-0">
                <h1 className="truncate text-[24px] font-bold tracking-[-0.025em] text-[#F5F2EB] sm:text-[28px]">
                  {t('saved.favoritesHeader')}
                </h1>
                <p className="mt-0.5 text-[13px] text-[#A7B2AA]">
                  {t('saved.favoritesSubtitle', { count: favoritePlaces.length })}
                </p>
              </div>
            </header>

            {favoritePlaces.length === 0 ? (
              <div className="mt-6 rounded-2xl bg-[#151C18] px-6 py-10 text-center">
                <div className="mx-auto mb-3.5 flex h-12 w-12 items-center justify-center rounded-xl bg-[#1C2520] text-[#C5A868]">
                  <HeartIcon className="h-6 w-6" />
                </div>
                <p className="text-[15px] font-semibold text-[#F5F2EB]">{t('saved.favoritesEmptyTitle')}</p>
                <p className="mx-auto mt-1 max-w-xs text-[13px] leading-relaxed text-[#A7B2AA]">
                  {t('saved.favoritesEmptyDesc')}
                </p>
              </div>
            ) : (
              <ul className="mt-2 divide-y divide-[#F2ECE1]/[0.07] overflow-hidden rounded-2xl bg-[#151C18]">
                {favoritePlaces.map((place) => (
                  <li key={place.id || place.slug}>
                    <SavedPlaceRow
                      place={place}
                      secondaryMeta={place.distance || place.travelTime || 'Bogor'}
                      onSelect={onSelectPlace}
                    />
                  </li>
                ))}
              </ul>
            )}
          </div>
        </div>

        <ScrollToTopButton
          scrollContainerRef={favoritesScrollRef}
          className="absolute right-4 bottom-24 z-40 sm:right-6"
        />
      </div>
    )
  }

  const currentSortLabel = t(
    SAVED_SORT_OPTIONS.find((opt) => opt.key === sortOption)?.labelKey || 'saved.sortLatest',
  )

  return (
    <div className="relative h-full min-h-0 w-full">
      <div
        ref={mainScrollRef}
        id="saved-scroll-container"
        style={{ paddingBottom: 'calc(env(safe-area-inset-bottom, 0px) + 136px)' }}
        className="animate-tab-enter relative h-full min-h-0 w-full overflow-x-hidden overflow-y-auto overscroll-contain bg-[#0E1310] text-[#F5F2EB] will-change-transform transform-gpu"
      >
        <div className="mx-auto w-full max-w-5xl px-5 pt-6 sm:px-6 lg:px-8">
          {/* Top Header */}
          <header className="flex items-start justify-between gap-3 sm:items-center">
            <div className="min-w-0">
              <h1 className="text-[28px] font-bold tracking-[-0.03em] text-[#F5F2EB] sm:text-[32px]">
                {t('saved.title')}
              </h1>
              <p className="mt-1 text-[13.5px] leading-relaxed text-[#A7B2AA]">
                {t('saved.subtitle')}
              </p>
            </div>

            <div className="flex shrink-0 items-center gap-2">
              <button
                type="button"
                id="btn-add-activity"
                onClick={handleAddPlusClick}
                title={t('saved.addActivityTitle')}
                aria-label={t('saved.addActivityAria')}
                className="flex h-11 w-11 items-center justify-center rounded-full bg-[#17201B] text-[#F5F2EB] transition-colors duration-150 hover:bg-[#222E27] active:scale-[0.96]"
              >
                <svg
                  width="19"
                  height="19"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2.2"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  aria-hidden="true"
                >
                  <line x1="12" y1="5" x2="12" y2="19" />
                  <line x1="5" y1="12" x2="19" y2="12" />
                </svg>
              </button>

              <button
                type="button"
                id="btn-notifikasi-saved"
                onClick={() => setShowNotificationDrawer(true)}
                title={t('saved.notifTitle')}
                aria-label={t('saved.notifAria')}
                className="flex h-11 w-11 items-center justify-center rounded-full bg-[#17201B] text-[#F5F2EB] transition-colors duration-150 hover:bg-[#222E27] active:scale-[0.96]"
              >
                <BellIcon className="h-5 w-5" />
              </button>

              <button
                type="button"
                id="btn-user-profile"
                onClick={() => {
                  if (!isLoggedIn) {
                    if (onRequireLogin) onRequireLogin()
                  } else if (onOpenProfile) {
                    onOpenProfile('self')
                  }
                }}
                aria-label={isLoggedIn ? t('saved.profileAria') : t('foryou.signInAria')}
                className="flex h-11 w-11 items-center justify-center overflow-hidden rounded-full bg-[#17201B] text-[#F5F2EB] transition-colors duration-150 hover:bg-[#222E27] active:scale-[0.96]"
              >
                {isLoggedIn ? (
                  <SafeImage
                    src={currentUser?.avatar}
                    fallback={DEFAULT_AVATAR_PLACEHOLDER}
                    alt={currentUser?.name || 'Avatar'}
                    className="h-full w-full object-cover object-top"
                  />
                ) : (
                  <UserIcon className="h-5 w-5" />
                )}
              </button>
            </div>
          </header>

          {!isLoggedIn ? (
            <section className="mt-8 rounded-2xl bg-[#151C18] px-6 py-9 text-center sm:p-10">
              <div className="mx-auto mb-4 flex h-12 w-12 items-center justify-center rounded-xl bg-[#1C2520] text-[#C5A868]">
                <svg
                  width="22"
                  height="22"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  aria-hidden="true"
                >
                  <path d="M19 21l-7-5-7 5V5a2 2 0 0 1 2-2h10a2 2 0 0 1 2 2z" />
                </svg>
              </div>
              <h2 className="text-[18px] font-bold tracking-[-0.02em] text-[#F5F2EB]">
                {t('saved.guestTitle')}
              </h2>
              <p className="mx-auto mt-1.5 max-w-md text-[13.5px] leading-relaxed text-[#A7B2AA]">
                {t('saved.guestDesc')}
              </p>
              <button
                type="button"
                onClick={onRequireLogin}
                className="mt-6 inline-flex min-h-[44px] items-center justify-center rounded-xl bg-[#F2ECE1] px-6 py-2.5 text-[13.5px] font-semibold text-[#141A14] transition-colors duration-150 hover:bg-[#E7DFD1] active:scale-[0.98]"
              >
                {t('saved.guestCta')}
              </button>
            </section>
          ) : (
            <div className="mt-7 grid grid-cols-1 gap-8 lg:grid-cols-12 lg:items-start lg:gap-8">
              {/* Koleksi Utama: Clean iOS Grouped List Rows (Borderless Surface Hierarchy) */}
              <section
                aria-labelledby="saved-collections-heading"
                className="lg:col-span-5"
              >
                <h2
                  id="saved-collections-heading"
                  className="mb-2.5 px-1 text-[13px] font-semibold tracking-tight text-[#A7B2AA]"
                >
                  {t('saved.collectionsHeading')}
                </h2>

                <div className="divide-y divide-[#F2ECE1]/[0.07] overflow-hidden rounded-2xl bg-[#151C18]">
                  {/* Row 1: Terakhir dilihat */}
                  <button
                    type="button"
                    id="folder-terakhir-dilihat"
                    onClick={() => setActiveFolderView('recent')}
                    className="group flex min-h-[64px] w-full items-center gap-3.5 px-4 py-3.5 text-left transition-colors duration-150 hover:bg-[#1C2520] active:bg-[#222D27]"
                  >
                    <span
                      aria-hidden="true"
                      className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#1D2721] text-[#8FB596]"
                    >
                      <CompassIcon className="h-5 w-5" duotone />
                    </span>
                    <div className="min-w-0 flex-1">
                      {recentPlaces.length > 0 ? (
                        <>
                          <span className="block truncate text-[15px] font-semibold tracking-[-0.015em] text-[#F5F2EB]">
                            {t('saved.folderRecentTitle')}
                          </span>
                          <span className="mt-0.5 block truncate text-[12.5px] tabular-nums text-[#A7B2AA]">
                            {formatPlacesCount(recentPlaces.length)}
                          </span>
                        </>
                      ) : (
                        <span className="flex items-center gap-1.5 truncate text-[15px] font-semibold tracking-[-0.015em] text-[#F5F2EB]">
                          <span className="truncate">{t('saved.folderRecentTitle')}</span>
                          <span aria-hidden="true" className="text-[#94A198]/70">•</span>
                          <span className="shrink-0 text-[13px] font-normal tabular-nums text-[#A7B2AA]">
                            {formatPlacesCount(0)}
                          </span>
                        </span>
                      )}
                    </div>
                    <MicroThumbStack places={recentPlaces} />
                    <ChevronRightIcon className="h-4 w-4 shrink-0 text-[#94A198] transition-transform duration-150 group-hover:translate-x-0.5 group-hover:text-[#F5F2EB]" />
                  </button>

                  {/* Row 2: Rute custom */}
                  <button
                    type="button"
                    id="folder-rute-custom"
                    onClick={() => setActiveFolderView('custom-route')}
                    className="group flex min-h-[64px] w-full items-center gap-3.5 px-4 py-3.5 text-left transition-colors duration-150 hover:bg-[#1C2520] active:bg-[#222D27]"
                  >
                    <span
                      aria-hidden="true"
                      className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#1D2721] text-[#C5A868]"
                    >
                      <MapIcon className="h-5 w-5" />
                    </span>
                    <div className="min-w-0 flex-1">
                      <span className="block truncate text-[15px] font-semibold tracking-[-0.015em] text-[#F5F2EB]">
                        {t('saved.folderRoutesTitle')}
                      </span>
                      <span className="mt-0.5 block truncate text-[12.5px] tabular-nums text-[#A7B2AA]">
                        {formatRoutesCount(effectiveCustomRoutesCount)}
                      </span>
                    </div>
                    <ChevronRightIcon className="h-4 w-4 shrink-0 text-[#94A198] transition-transform duration-150 group-hover:translate-x-0.5 group-hover:text-[#F5F2EB]" />
                  </button>

                  {/* Row 3: Favorit (Ringkas tanpa kotak kosong jika 0 places) */}
                  <button
                    type="button"
                    id="folder-favorit"
                    onClick={() => setActiveFolderView('favorites')}
                    className="group flex min-h-[60px] w-full items-center gap-3.5 px-4 py-3.5 text-left transition-colors duration-150 hover:bg-[#1C2520] active:bg-[#222D27]"
                  >
                    <span
                      aria-hidden="true"
                      className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#1D2721] text-[#E39B8F]"
                    >
                      <HeartIcon className="h-5 w-5" filled={favoritePlaces.length > 0} />
                    </span>
                    <div className="min-w-0 flex-1">
                      {favoritePlaces.length > 0 ? (
                        <>
                          <span className="block truncate text-[15px] font-semibold tracking-[-0.015em] text-[#F5F2EB]">
                            {t('saved.folderFavoritesTitle')}
                          </span>
                          <span className="mt-0.5 block truncate text-[12.5px] tabular-nums text-[#A7B2AA]">
                            {formatPlacesCount(favoritePlaces.length)}
                          </span>
                        </>
                      ) : (
                        <span className="flex items-center gap-1.5 truncate text-[15px] font-semibold tracking-[-0.015em] text-[#F5F2EB]">
                          <span className="truncate">{t('saved.folderFavoritesTitle')}</span>
                          <span aria-hidden="true" className="text-[#94A198]/70">•</span>
                          <span className="shrink-0 text-[13px] font-normal tabular-nums text-[#A7B2AA]">
                            {formatPlacesCount(0)}
                          </span>
                        </span>
                      )}
                    </div>
                    <MicroThumbStack places={favoritePlaces} />
                    <ChevronRightIcon className="h-4 w-4 shrink-0 text-[#94A198] transition-transform duration-150 group-hover:translate-x-0.5 group-hover:text-[#F5F2EB]" />
                  </button>
                </div>
              </section>

              {/* Section: Aktivitas Perjalanan Saya (Borderless Clean List) */}
              <section
                className="lg:col-span-7"
                aria-labelledby="user-activities-heading"
              >
                <div className="mb-2.5 flex items-center justify-between gap-3 px-1">
                  <div className="flex min-w-0 items-baseline gap-2">
                    <h2
                      id="user-activities-heading"
                      className="truncate text-[18px] font-bold tracking-[-0.02em] text-[#F5F2EB]"
                    >
                      {t('saved.myActivitiesHeading')}
                    </h2>
                    {effectiveUserActivities.length > 0 && (
                      <span className="shrink-0 text-[12.5px] tabular-nums text-[#94A198]">
                        {t('saved.recordedCount', { count: effectiveUserActivities.length })}
                      </span>
                    )}
                  </div>

                  {/* Subtle Borderless Sort Control */}
                  <div className="relative shrink-0">
                    <button
                      type="button"
                      id="btn-sort-saved"
                      onClick={() => setShowSortMenu((prev) => !prev)}
                      aria-expanded={showSortMenu}
                      aria-haspopup="menu"
                      className="relative inline-flex min-h-[36px] items-center gap-1.5 rounded-xl bg-[#151C18] px-3 py-1.5 text-[12.5px] font-medium text-[#A7B2AA] transition-colors duration-150 hover:bg-[#1C2520] hover:text-[#F5F2EB] active:scale-[0.98] before:absolute before:-inset-y-1 before:inset-x-0"
                    >
                      <span>{t('saved.sortPrefix', { option: currentSortLabel })}</span>
                      <svg
                        width="12"
                        height="12"
                        viewBox="0 0 24 24"
                        fill="none"
                        stroke="currentColor"
                        strokeWidth="2.4"
                        strokeLinecap="round"
                        strokeLinejoin="round"
                        aria-hidden="true"
                        className={`transition-transform duration-200 ${showSortMenu ? 'rotate-180' : ''}`}
                      >
                        <polyline points="6 9 12 15 18 9" />
                      </svg>
                    </button>

                    {showSortMenu && (
                      <>
                        <div
                          className="fixed inset-0 z-20"
                          onClick={() => setShowSortMenu(false)}
                        />
                        <div
                          id="popover-sort-menu"
                          role="menu"
                          className="absolute right-0 top-11 z-30 w-44 rounded-2xl bg-[#1A231E] p-1.5 text-[12.5px] shadow-[0_18px_40px_-8px_rgba(0,0,0,0.65)] ring-1 ring-[#F2ECE1]/[0.08]"
                        >
                          {SAVED_SORT_OPTIONS.map((opt) => (
                            <button
                              key={opt.key}
                              type="button"
                              role="menuitemradio"
                              aria-checked={sortOption === opt.key}
                              id={`sort-option-${opt.key.replace(/\s+/g, '-').toLowerCase()}`}
                              onClick={() => {
                                setSortOption(opt.key)
                                setShowSortMenu(false)
                              }}
                              className={`flex min-h-[40px] w-full items-center justify-between rounded-xl px-3 py-1.5 text-left transition-colors ${sortOption === opt.key
                                ? 'bg-[#243029] font-semibold text-[#C5A868]'
                                : 'text-[#F5F2EB]/80 hover:bg-[#222D26] hover:text-[#F5F2EB]'
                                }`}
                            >
                              <span>{t(opt.labelKey)}</span>
                              {sortOption === opt.key && (
                                <CheckIcon className="h-3.5 w-3.5 shrink-0 text-[#C5A868]" />
                              )}
                            </button>
                          ))}
                        </div>
                      </>
                    )}
                  </div>
                </div>

                {isLoadingSaved && effectiveUserActivities.length === 0 ? (
                  <div
                    aria-busy="true"
                    className="divide-y divide-[#F2ECE1]/[0.07] overflow-hidden rounded-2xl bg-[#151C18]"
                  >
                    {[1, 2, 3].map((row) => (
                      <div key={row} className="flex items-center justify-between gap-3 px-4 py-4">
                        <div className="flex-1 space-y-2">
                          <div className="shimmer-skeleton h-4 w-48 rounded-md bg-white/[0.06]" />
                          <div className="shimmer-skeleton h-3 w-32 rounded-md bg-white/[0.04]" />
                        </div>
                        <div className="shimmer-skeleton h-8 w-16 rounded-lg bg-white/[0.04]" />
                      </div>
                    ))}
                  </div>
                ) : savedFetchError ? (
                  <div
                    role="alert"
                    className="rounded-2xl border border-rose-400/25 bg-[#2a1216] px-5 py-6 text-center"
                  >
                    <p className="text-[14px] font-semibold text-[#F5F2EB]">
                      {t('saved.loadErrorTitle')}
                    </p>
                    <p className="mt-1 text-[12.5px] text-rose-100/80">
                      {t('saved.loadErrorDesc')}
                    </p>
                    <button
                      type="button"
                      id="btn-retry-saved-activities"
                      onClick={() => setSavedRetryNonce((n) => n + 1)}
                      className="mt-4 inline-flex min-h-[44px] items-center gap-2 rounded-xl border border-[#F5F2EB]/20 bg-[#F5F2EB]/12 px-4 text-[12.5px] font-semibold text-[#F5F2EB] transition-colors hover:bg-[#F5F2EB]/20 active:scale-[0.97]"
                    >
                      <RefreshIcon className="h-3.5 w-3.5" />
                      <span>{t('common.reload')}</span>
                    </button>
                  </div>
                ) : effectiveUserActivities.length > 0 ? (
                  <ul className="divide-y divide-[#F2ECE1]/[0.07] overflow-hidden rounded-2xl bg-[#151C18]">
                    {effectiveUserActivities.map((act) => {
                      const linkedSpot = resolveLinkedSpot(act)
                      return (
                        <li
                          key={act.id}
                          className="flex items-center justify-between gap-3 px-4 py-3.5 transition-colors duration-150 hover:bg-[#19221D]"
                        >
                          <div className="min-w-0 flex-1">
                            <h3 className="truncate text-[14.5px] font-semibold tracking-[-0.012em] text-[#F5F2EB]">
                              {act.name}
                            </h3>
                            <div className="mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[12.5px] text-[#A7B2AA]">
                              {linkedSpot ? (
                                <button
                                  type="button"
                                  id={`btn-open-linked-spot-${act.id}`}
                                  onClick={() => onSelectPlace?.(linkedSpot)}
                                  aria-label={t('saved.openLinkedSpotAria', { name: linkedSpot.name })}
                                  className="group/spot inline-flex min-w-0 max-w-full items-center gap-1 text-left font-medium text-[#C5A868] transition-colors hover:text-[#DFAA63]"
                                >
                                  <MapPinIcon className="h-3.5 w-3.5 shrink-0 text-[#8FB596]" />
                                  <span className="truncate underline-offset-2 group-hover/spot:underline">
                                    {act.location}
                                  </span>
                                  <ChevronRightIcon className="h-3 w-3 shrink-0 opacity-75 transition-transform group-hover/spot:translate-x-0.5" />
                                </button>
                              ) : (
                                <p className="flex min-w-0 items-center gap-1.5">
                                  <MapPinIcon className="h-3.5 w-3.5 shrink-0 text-[#8FB596]" />
                                  <span className="truncate">{act.location}</span>
                                </p>
                              )}
                              <span aria-hidden="true" className="text-[#94A198]/50 sm:hidden">·</span>
                              <span className="text-[11.5px] tabular-nums text-[#94A198] sm:hidden">
                                {tDynamic(act.date)}
                              </span>
                            </div>
                          </div>

                          <div className="flex shrink-0 items-center gap-1.5">
                            <span className="hidden text-[12px] tabular-nums text-[#94A198] sm:inline">
                              {tDynamic(act.date)}
                            </span>
                            {typeof act.id === 'number' && (
                              <>
                                <button
                                  type="button"
                                  id={`btn-edit-activity-${act.id}`}
                                  onClick={() => handleOpenEditActivity(act)}
                                  aria-label={t('saved.editActivityAria', { name: act.name })}
                                  title={t('saved.editActivityTitle')}
                                  className="relative flex h-9 w-9 items-center justify-center rounded-lg text-[#A7B2AA] transition-colors duration-150 hover:bg-[#222E27] hover:text-[#DFAA63] active:scale-[0.94] before:absolute before:-inset-1"
                                >
                                  <EditIcon className="h-3.5 w-3.5" />
                                </button>
                                <button
                                  type="button"
                                  id={`btn-delete-activity-${act.id}`}
                                  onClick={() => setActivityToDelete(act)}
                                  aria-label={t('saved.deleteActivityAria', { name: act.name })}
                                  title={t('saved.deleteActivityTitle')}
                                  className="relative flex h-9 w-9 items-center justify-center rounded-lg text-[#94A198] transition-colors duration-150 hover:bg-[#2D181C] hover:text-[#FCA5A5] active:scale-[0.94] before:absolute before:-inset-1"
                                >
                                  <svg
                                    width="14"
                                    height="14"
                                    viewBox="0 0 24 24"
                                    fill="none"
                                    stroke="currentColor"
                                    strokeWidth="1.9"
                                    strokeLinecap="round"
                                    strokeLinejoin="round"
                                    aria-hidden="true"
                                  >
                                    <polyline points="3 6 5 6 21 6" />
                                    <path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2" />
                                  </svg>
                                </button>
                              </>
                            )}
                          </div>
                        </li>
                      )
                    })}
                  </ul>
                ) : (
                  <div className="rounded-2xl bg-[#151C18] px-5 py-7 text-center">
                    <p className="text-[13.5px] leading-relaxed text-[#A7B2AA]">
                      {t('saved.myActivitiesEmpty')}
                    </p>
                  </div>
                )}
              </section>
            </div>
          )}
        </div>

        {/* Modal Form: Tambah / Edit Aktivitas Perjalanan */}
        <GlassModal
          isOpen={showActivityModal}
          onClose={handleCloseActivityModal}
          overlayId="modal-tambah-aktivitas-overlay"
          modalId="modal-tambah-aktivitas"
          closeButtonId="btn-close-activity-modal"
          titleId="modal-activity-title"
          closeAriaLabel={t('saved.modalCloseAria')}
          maxWidthClass="max-w-sm"
        >
          <div className="-mt-3 mb-3 flex justify-center">
            <SabahMascot variant="happy" size="modal" interactive />
          </div>

          <h3 id="modal-activity-title" className="text-center text-[19px] font-bold tracking-[-0.02em] text-[#F5F2EB]">
            {editingActivity ? t('saved.editModalTitle') : t('saved.modalTitle')}
          </h3>
          <p className="mt-1 text-center text-[13px] text-[#A7B2AA]">
            {editingActivity ? t('saved.editModalDesc') : t('saved.modalDesc')}
          </p>

          <form onSubmit={handleActivitySubmit} className="mt-5 flex flex-col gap-3.5">
            {activityError && (
              <div
                role="alert"
                className="rounded-xl border border-rose-400/30 bg-rose-500/15 px-3.5 py-2.5 text-[12.5px] text-rose-100"
              >
                {activityError}
              </div>
            )}

            <div>
              <label htmlFor="input-activity-name" className="mb-1.5 block text-[12.5px] font-medium text-[#F5F2EB]">
                {t('saved.activityNameLabel')}
              </label>
              <input
                type="text"
                id="input-activity-name"
                value={newActivityName}
                onChange={(e) => setNewActivityName(e.target.value)}
                placeholder={t('saved.activityNamePlaceholder')}
                className="min-h-[44px] w-full rounded-xl bg-[#1B241F] px-3.5 py-2.5 text-[13.5px] text-[#F5F2EB] placeholder:text-[#94A198] transition-colors duration-150 focus:bg-[#212C26] focus:outline-2 focus:outline-[#C5A868]"
                required
              />
            </div>

            {sortedSpotOptions.length > 0 && (
              <div>
                <label htmlFor="select-activity-spot" className="mb-1.5 block text-[12.5px] font-medium text-[#F5F2EB]">
                  {t('saved.linkSpotLabel')}
                </label>
                <select
                  id="select-activity-spot"
                  value={activitySpotId}
                  onChange={(e) => handleSpotSelectChange(e.target.value)}
                  className="min-h-[44px] w-full rounded-xl bg-[#1B241F] px-3.5 py-2.5 text-[13.5px] text-[#F5F2EB] transition-colors duration-150 focus:bg-[#212C26] focus:outline-2 focus:outline-[#C5A868]"
                >
                  <option value="">{t('saved.linkSpotNone')}</option>
                  {sortedSpotOptions.map((spot) => (
                    <option key={spot.id} value={String(spot.id)}>
                      {spot.name}
                    </option>
                  ))}
                </select>
              </div>
            )}

            <div>
              <label htmlFor="input-activity-location" className="mb-1.5 block text-[12.5px] font-medium text-[#F5F2EB]">
                {t('saved.activityLocationLabel')}
              </label>
              <input
                type="text"
                id="input-activity-location"
                value={newActivityLocation}
                onChange={(e) => setNewActivityLocation(e.target.value)}
                placeholder={t('saved.activityLocationPlaceholder')}
                className="min-h-[44px] w-full rounded-xl bg-[#1B241F] px-3.5 py-2.5 text-[13.5px] text-[#F5F2EB] placeholder:text-[#94A198] transition-colors duration-150 focus:bg-[#212C26] focus:outline-2 focus:outline-[#C5A868]"
                required
              />
            </div>

            <div className="mt-2 flex items-center gap-2.5">
              <button
                type="button"
                onClick={handleCloseActivityModal}
                disabled={isSubmittingActivity}
                className="min-h-[44px] flex-1 rounded-xl bg-[#1D2721] py-2.5 text-[13.5px] font-semibold text-[#F5F2EB] transition-colors duration-150 hover:bg-[#26332C] active:scale-[0.98] disabled:opacity-50"
              >
                {t('common.cancel')}
              </button>
              <button
                type="submit"
                id="btn-save-activity"
                disabled={isSubmittingActivity}
                className="min-h-[44px] flex-1 rounded-xl bg-[#F2ECE1] py-2.5 text-[13.5px] font-semibold text-[#141A14] transition-colors duration-150 hover:bg-[#E7DFD1] active:scale-[0.98] disabled:opacity-50"
              >
                {isSubmittingActivity
                  ? t('common.saving')
                  : editingActivity
                    ? t('common.saveChanges')
                    : t('common.save')}
              </button>
            </div>
          </form>
        </GlassModal>

        {/* Modal Konfirmasi Hapus Catatan Aktivitas */}
        <GlassModal
          isOpen={Boolean(activityToDelete)}
          onClose={() => {
            if (!isDeletingActivity) setActivityToDelete(null)
          }}
          overlayId="modal-hapus-aktivitas-overlay"
          modalId="modal-hapus-aktivitas"
          closeButtonId="btn-close-delete-activity-modal"
          titleId="modal-delete-activity-title"
          closeAriaLabel={t('saved.deleteModalCloseAria')}
          maxWidthClass="max-w-sm"
        >
          <div className="-mt-3 mb-3 flex justify-center">
            <SabahMascot variant="confused" size="modal" interactive />
          </div>

          <h3 id="modal-delete-activity-title" className="text-center text-[18px] font-bold tracking-[-0.02em] text-[#F5F2EB]">
            {t('saved.deleteModalTitle')}
          </h3>
          <p className="mt-1.5 text-center text-[13px] leading-relaxed text-[#A7B2AA]">
            {t('saved.deleteModalDesc', { name: activityToDelete?.name || '' })}
          </p>

          <div className="mt-5 flex items-center gap-2.5">
            <button
              type="button"
              id="btn-cancel-delete-activity"
              onClick={() => setActivityToDelete(null)}
              disabled={isDeletingActivity}
              className="min-h-[44px] flex-1 rounded-xl bg-[#1D2721] py-2.5 text-[13.5px] font-semibold text-[#F5F2EB] transition-colors duration-150 hover:bg-[#26332C] active:scale-[0.98] disabled:opacity-50"
            >
              {t('common.cancel')}
            </button>
            <button
              type="button"
              id="btn-confirm-delete-activity"
              onClick={handleConfirmDeleteActivity}
              disabled={isDeletingActivity}
              className="min-h-[44px] flex-1 rounded-xl bg-rose-500/85 py-2.5 text-[13.5px] font-semibold text-white transition-colors duration-150 hover:bg-rose-500 active:scale-[0.98] disabled:opacity-50"
            >
              {isDeletingActivity ? t('common.deleting') : t('common.deleteConfirm')}
            </button>
          </div>
        </GlassModal>

        {showNotificationDrawer && (
          <Suspense fallback={null}>
            <NotificationDrawer
              isOpen={showNotificationDrawer}
              onClose={() => setShowNotificationDrawer(false)}
              tourists={tourists}
              favorites={favorites}
              onSelectPlace={onSelectPlace}
            />
          </Suspense>
        )}
      </div>

      <ScrollToTopButton
        scrollContainerRef={mainScrollRef}
        className="absolute right-4 bottom-24 z-40 sm:right-6"
      />
    </div>
  )
}

export default memo(SavedActivitiesPage)
