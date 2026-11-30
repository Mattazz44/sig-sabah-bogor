import { Suspense, lazy, memo, useCallback, useEffect, useMemo, useRef, useState } from 'react'
import GlassModal from '../ui/GlassModal'
import SafeImage from '../ui/SafeImage'
import SabahMascot from '../ui/SabahMascot'
import ScrollToTopButton from '../ui/ScrollToTopButton'

const CustomRoutePage = lazy(() => import('./CustomRoutePage'))
const NotificationDrawer = lazy(() => import('../ui/NotificationDrawer'))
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
  FlagIcon,
  HeartIcon,
  MapIcon,
  MapPinIcon,
  PlusIcon,
  RefreshIcon,
  RouteIcon,
  StarIcon,
  UserIcon,
  XIcon,
} from '../ui/VectorIcons'

const SAVED_SORT_OPTIONS = [
  { key: 'Terbaru', labelKey: 'saved.sortLatest' },
  { key: 'Terlama', labelKey: 'saved.sortOldest' },
  { key: 'Nama A-Z', labelKey: 'saved.sortNameAZ' },
]

const QUICK_CATEGORY_TABS = [
  { key: 'all', labelKey: 'saved.filterAll' },
  { key: 'nature', labelKey: 'saved.filterNature' },
  { key: 'culinary', labelKey: 'saved.filterCulinary' },
  { key: 'routes', labelKey: 'saved.filterRoutes' },
]

const NATURE_CATEGORIES = new Set(['Alam & Curug', 'Taman Kota', 'Rekreasi & Wahana'])

function matchesCategoryBucket(categoryText, fallbackText, bucket) {
  if (bucket === 'all') return true
  const cat = (categoryText || '').trim()
  const text = `${cat} ${fallbackText || ''}`.toLowerCase()
  if (bucket === 'nature') {
    if (NATURE_CATEGORIES.has(cat)) return true
    return /alam|curug|taman|kebun|hutan|gunung|danau|situ|rekreasi|wahana/i.test(text)
  }
  if (bucket === 'culinary') {
    if (cat === 'Kuliner') return true
    return /kuliner|kopi|cafe|kafe|resto|warung|soto|bakso|makan|culinary/i.test(text)
  }
  return true
}

function hydrateCustomRoute(cr, touristById, touristBySlug, fallbackTourists) {
  const stops = Array.isArray(cr.stops) ? cr.stops : []
  const places = stops
    .map((s) => {
      const raw = s?.place
      if (!raw) return null
      const matched =
        (raw.id && touristById.get(Number(raw.id))) ||
        (raw.slug && touristBySlug.get(raw.slug)) ||
        null
      return matched ? { ...matched, ...raw, image: raw.image || matched.image } : raw
    })
    .filter(Boolean)

  return {
    id: cr.slug || `cr-${cr.id}`,
    dbId: cr.id,
    slug: cr.slug,
    title: cr.title,
    desc: cr.desc || '',
    stops,
    totalDistance: cr.total_distance || '3.0 KM',
    totalDuration: cr.total_duration || '10 Menit',
    places: places.length > 0 ? places : fallbackTourists.slice(0, 1),
  }
}

function ActionIconWithTooltip({ id, label, tooltip, onClick, children }) {
  return (
    <div className="group relative">
      <button
        type="button"
        id={id}
        onClick={onClick}
        title={tooltip}
        aria-label={label}
        className="flex h-11 w-11 items-center justify-center overflow-hidden rounded-full bg-[#17201B] text-[#F5F2EB] transition-colors duration-150 hover:bg-[#222E27] active:scale-[0.96]"
      >
        {children}
      </button>
      <span
        role="tooltip"
        className="pointer-events-none absolute top-full right-0 z-40 mt-2 hidden whitespace-nowrap rounded-lg border border-[#F2ECE1]/12 bg-[#1A241E] px-2.5 py-1 text-[11.5px] font-medium text-[#F5F2EB] opacity-0 shadow-xl transition-opacity duration-150 group-hover:opacity-100 group-focus-within:opacity-100 md:block"
      >
        {tooltip}
      </span>
    </div>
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

function SavedDestinationCard({
  place,
  onSelectPlace,
  onShowOnMap,
  onRemove,
  removeAriaLabel,
  t,
  tCategory,
}) {
  const photoFallback = getBogorFallbackPhoto(place)
  const metaText = place.distance || place.travelTime || t('common.bogorWestJava')

  return (
    <article className="group flex flex-col justify-between overflow-hidden rounded-2xl bg-[#151C18] ring-1 ring-[#F2ECE1]/[0.06] transition-all duration-200 hover:-translate-y-0.5 hover:bg-[#19221D] hover:ring-[#8FB596]/28">
      <div>
        <button
          type="button"
          onClick={() => onSelectPlace?.(place)}
          className="block w-full text-left"
        >
          <div className="relative aspect-[16/10] w-full overflow-hidden bg-[#1B241F]">
            <SafeImage
              src={place.image || photoFallback}
              fallback={photoFallback}
              alt={place.name}
              loading="lazy"
              decoding="async"
              className="h-full w-full object-cover object-center transition-transform duration-300 group-hover:scale-105"
            />
            <div className="pointer-events-none absolute inset-x-0 bottom-0 h-14 bg-gradient-to-t from-[#151C18]/80 to-transparent" />
            {place.category && (
              <span className="absolute top-2.5 left-2.5 rounded-lg bg-[#0E1310]/80 px-2.5 py-1 text-[11px] font-medium text-[#F5F2EB] backdrop-blur-sm">
                {tCategory(place.category)}
              </span>
            )}
            <span className="absolute top-2.5 right-2.5 inline-flex items-center gap-1 rounded-lg bg-[#0E1310]/80 px-2 py-1 text-[11.5px] font-semibold tabular-nums text-[#F5F2EB] backdrop-blur-sm">
              <StarIcon filled className="h-3 w-3 text-[#C5A868]" />
              {Number(place.rating || 0).toFixed(1)}
            </span>
          </div>

          <div className="p-4">
            <h3 className="truncate text-[15px] font-semibold tracking-[-0.015em] text-[#F5F2EB] group-hover:text-white">
              {place.name}
            </h3>
            <p className="mt-1 flex items-center gap-1.5 text-[12.5px] text-[#A7B2AA]">
              <MapPinIcon className="h-3.5 w-3.5 shrink-0 text-[#8FB596]" />
              <span className="truncate tabular-nums">{metaText}</span>
            </p>
            {place.address && (
              <p className="mt-1 line-clamp-1 text-[12px] text-[#94A198]">{place.address}</p>
            )}
          </div>
        </button>
      </div>

      <div className="flex items-center gap-2 border-t border-[#F2ECE1]/[0.06] px-3.5 py-2.5">
        <button
          type="button"
          onClick={() => (onShowOnMap ? onShowOnMap(place) : onSelectPlace?.(place))}
          className="inline-flex min-h-[38px] flex-1 items-center justify-center gap-1.5 rounded-xl bg-[#1D2721] px-3 text-[12px] font-semibold text-[#F5F2EB] transition-colors hover:bg-[#26342C] active:scale-[0.98]"
        >
          <MapIcon className="h-3.5 w-3.5 text-[#8FB596]" />
          <span>{t('saved.viewOnMap')}</span>
        </button>
        <button
          type="button"
          onClick={() => onSelectPlace?.(place)}
          className="inline-flex min-h-[38px] items-center justify-center rounded-xl bg-[#19221D] px-3 text-[12px] font-medium text-[#C5A868] transition-colors hover:bg-[#222E27] hover:text-[#DFAA63] active:scale-[0.98]"
        >
          {t('saved.viewDetail')}
        </button>
        {onRemove && (
          <button
            type="button"
            onClick={() => onRemove(place)}
            aria-label={removeAriaLabel}
            title={t('saved.removeFavoriteBtn')}
            className="flex h-[38px] w-[38px] shrink-0 items-center justify-center rounded-xl bg-rose-500/10 text-rose-200/85 transition-colors hover:bg-rose-500/20 hover:text-rose-100 active:scale-[0.96]"
          >
            <svg
              width="14"
              height="14"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
              strokeLinecap="round"
              strokeLinejoin="round"
              aria-hidden="true"
            >
              <polyline points="3 6 5 6 21 6" />
              <path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2" />
            </svg>
          </button>
        )}
      </div>
    </article>
  )
}

function SavedActivitiesPage({
  tourists = [],
  favorites = [],
  recentSlugs = [],
  onSelectPlace,
  onShowOnMap,
  onToggleFavorite,
  onRemoveRecent,
  onExplorePopular,
  onStartCustomRoute,
  isLoggedIn = false,
  currentUser = null,
  onRequireLogin,
  onOpenProfile,
}) {
  const { t, tCategory, tDynamic } = usePreferences()
  const [activeCollection, setActiveCollection] = useState('activities')
  const [showRouteBuilder, setShowRouteBuilder] = useState(false)
  const [showNotificationDrawer, setShowNotificationDrawer] = useState(false)
  const mainScrollRef = useRef(null)
  const rightPanelRef = useRef(null)

  const [categoryFilter, setCategoryFilter] = useState('all')
  const [localSearch, setLocalSearch] = useState('')
  const [showSortMenu, setShowSortMenu] = useState(false)
  const [sortOption, setSortOption] = useState('Terbaru')

  const [showActivityModal, setShowActivityModal] = useState(false)
  const [editingActivity, setEditingActivity] = useState(null)
  const [newActivityName, setNewActivityName] = useState('')
  const [newActivityLocation, setNewActivityLocation] = useState('')
  const [activitySpotId, setActivitySpotId] = useState('')
  const [activityError, setActivityError] = useState('')
  const [isSubmittingActivity, setIsSubmittingActivity] = useState(false)

  const [activityToDelete, setActivityToDelete] = useState(null)
  const [isDeletingActivity, setIsDeletingActivity] = useState(false)

  const [routeToDelete, setRouteToDelete] = useState(null)
  const [isDeletingRoute, setIsDeletingRoute] = useState(false)

  const [userActivities, setUserActivities] = useState([])
  const [rawCustomRoutes, setRawCustomRoutes] = useState([])
  const [savedRetryNonce, setSavedRetryNonce] = useState(0)
  const [savedLoadState, setSavedLoadState] = useState({ key: null, error: false })

  const expectedSavedKey =
    isLoggedIn && getAuthToken() && !showRouteBuilder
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
        if (!isMounted) return
        if (json?.data) {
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
            setRawCustomRoutes(json.data.custom_routes)
          } else {
            setRawCustomRoutes([])
          }
        }
        setSavedLoadState({ key: expectedSavedKey, error: false })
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

  const { touristById, touristBySlug } = useMemo(() => {
    const byId = new Map()
    const bySlug = new Map()
    tourists.forEach((spot) => {
      if (spot?.id) byId.set(Number(spot.id), spot)
      if (spot?.slug) bySlug.set(spot.slug, spot)
    })
    return { touristById: byId, touristBySlug: bySlug }
  }, [tourists])

  const sortedSpotOptions = useMemo(
    () => [...tourists].sort((a, b) => (a.name || '').localeCompare(b.name || '')),
    [tourists],
  )

  const resolveLinkedSpot = useCallback(
    (act) => {
      if (!act) return null
      if (act.tourist_spot_id) {
        const byId = touristById.get(Number(act.tourist_spot_id))
        if (byId) return byId
      }
      if (act.spot_slug) {
        const bySlug = touristBySlug.get(act.spot_slug)
        if (bySlug) return bySlug
      }
      return null
    },
    [touristById, touristBySlug],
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

  const effectiveCustomRoutes = useMemo(() => {
    if (!isLoggedIn) return []
    const hydrated = rawCustomRoutes.map((cr) =>
      hydrateCustomRoute(cr, touristById, touristBySlug, tourists),
    )
    if (sortOption === 'Nama A-Z') {
      return [...hydrated].sort((a, b) => (a.title || '').localeCompare(b.title || ''))
    }
    if (sortOption === 'Terlama') {
      return [...hydrated].reverse()
    }
    return hydrated
  }, [isLoggedIn, rawCustomRoutes, touristById, touristBySlug, tourists, sortOption])

  const favoritePlaces = useMemo(() => {
    const list = tourists.filter((spot) => favorites.includes(spot.slug))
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
      return recentSlugs.map((slug) => touristBySlug.get(slug)).filter(Boolean)
    }
    return []
  }, [tourists, recentSlugs, touristBySlug])

  const totalSavedPlacesCount = useMemo(() => {
    const uniqueKeys = new Set(favorites || [])
    effectiveUserActivities.forEach((act) => {
      if (act.spot_slug) uniqueKeys.add(act.spot_slug)
      else if (act.tourist_spot_id) uniqueKeys.add(`id-${act.tourist_spot_id}`)
    })
    return uniqueKeys.size
  }, [favorites, effectiveUserActivities])

  const normalizedQuery = localSearch.trim().toLowerCase()
  const activePanelMode = categoryFilter === 'routes' ? 'routes' : activeCollection

  const filteredActivities = useMemo(() => {
    return effectiveUserActivities.filter((act) => {
      const linked = resolveLinkedSpot(act)
      if (!matchesCategoryBucket(linked?.category, `${act.name} ${act.location}`, categoryFilter)) {
        return false
      }
      if (!normalizedQuery) return true
      return (
        (act.name || '').toLowerCase().includes(normalizedQuery) ||
        (act.location || '').toLowerCase().includes(normalizedQuery) ||
        (linked?.category || '').toLowerCase().includes(normalizedQuery)
      )
    })
  }, [effectiveUserActivities, resolveLinkedSpot, categoryFilter, normalizedQuery])

  const filteredRecentPlaces = useMemo(() => {
    return recentPlaces.filter((place) => {
      if (!matchesCategoryBucket(place.category, place.name, categoryFilter)) return false
      if (!normalizedQuery) return true
      return (
        (place.name || '').toLowerCase().includes(normalizedQuery) ||
        (place.address || '').toLowerCase().includes(normalizedQuery) ||
        (place.category || '').toLowerCase().includes(normalizedQuery)
      )
    })
  }, [recentPlaces, categoryFilter, normalizedQuery])

  const filteredFavoritePlaces = useMemo(() => {
    return favoritePlaces.filter((place) => {
      if (!matchesCategoryBucket(place.category, place.name, categoryFilter)) return false
      if (!normalizedQuery) return true
      return (
        (place.name || '').toLowerCase().includes(normalizedQuery) ||
        (place.address || '').toLowerCase().includes(normalizedQuery) ||
        (place.category || '').toLowerCase().includes(normalizedQuery)
      )
    })
  }, [favoritePlaces, categoryFilter, normalizedQuery])

  const filteredCustomRoutes = useMemo(() => {
    if (!normalizedQuery) return effectiveCustomRoutes
    return effectiveCustomRoutes.filter((route) => {
      const stopText = route.places.map((p) => p?.name || '').join(' ').toLowerCase()
      return (
        (route.title || '').toLowerCase().includes(normalizedQuery) ||
        (route.desc || '').toLowerCase().includes(normalizedQuery) ||
        stopText.includes(normalizedQuery)
      )
    })
  }, [effectiveCustomRoutes, normalizedQuery])

  const handleSelectCollection = (collectionKey) => {
    setActiveCollection(collectionKey)
    if (collectionKey === 'routes') {
      setCategoryFilter('routes')
    } else if (categoryFilter === 'routes') {
      setCategoryFilter('all')
    }
    if (typeof window !== 'undefined' && window.innerWidth < 768) {
      requestAnimationFrame(() => {
        rightPanelRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' })
      })
    }
  }

  const handleCategoryTabClick = (tabKey) => {
    setCategoryFilter(tabKey)
    if (tabKey === 'routes') {
      setActiveCollection('routes')
    } else if (activeCollection === 'routes') {
      setActiveCollection('activities')
    }
  }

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

  const handleConfirmDeleteRoute = async () => {
    if (!routeToDelete || isDeletingRoute) return
    const target = routeToDelete
    setIsDeletingRoute(true)
    const prevRoutes = rawCustomRoutes
    setRawCustomRoutes((prev) => prev.filter((r) => r.id !== target.dbId && r.slug !== target.id))
    try {
      const res = await apiFetch(`/api/custom-routes/${encodeURIComponent(target.slug || target.dbId)}`, {
        method: 'DELETE',
      })
      if (!res.ok) throw new Error(`HTTP ${res.status}`)
      setRouteToDelete(null)
      pushAppNotification({
        type: 'info',
        title: t('routes.notifDeletedTitle'),
        desc: t('routes.notifDeletedDesc', { title: target.title }),
      })
    } catch (err) {
      console.warn('Gagal menghapus rute custom:', err)
      setRawCustomRoutes(prevRoutes)
    } finally {
      setIsDeletingRoute(false)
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
        if (!res.ok) throw new Error(`HTTP ${res.status}`)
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
        if (!res.ok) throw new Error(`HTTP ${res.status}`)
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
        setActiveCollection('activities')
        if (categoryFilter === 'routes') setCategoryFilter('all')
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

  const formatPlacesCount = (count) =>
    t(count === 1 ? 'saved.spotsCountSingle' : 'saved.spotsCount', { count })

  const formatRoutesCount = (count) =>
    t(count === 1 ? 'saved.routesCountSingle' : 'saved.routesCount', { count })

  if (showRouteBuilder) {
    return (
      <Suspense fallback={<div className="h-full w-full bg-[#0E1310]" />}>
        <CustomRoutePage
          tourists={tourists}
          favorites={favorites}
          userActivities={effectiveUserActivities}
          currentUser={currentUser}
          onBack={() => {
            setShowRouteBuilder(false)
            setSavedRetryNonce((n) => n + 1)
          }}
          onStartCustomRoute={onStartCustomRoute}
        />
      </Suspense>
    )
  }

  const currentSortLabel = t(
    SAVED_SORT_OPTIONS.find((opt) => opt.key === sortOption)?.labelKey || 'saved.sortLatest',
  )

  const rightPanelTitle =
    activePanelMode === 'recent'
      ? t('saved.recentHeader')
      : activePanelMode === 'favorites'
        ? t('saved.favoritesHeader')
        : activePanelMode === 'routes'
          ? t('routes.title')
          : t('saved.myActivitiesHeading')

  const rightPanelCount =
    activePanelMode === 'recent'
      ? filteredRecentPlaces.length
      : activePanelMode === 'favorites'
        ? filteredFavoritePlaces.length
        : activePanelMode === 'routes'
          ? filteredCustomRoutes.length
          : filteredActivities.length

  const hasLocalFilter = normalizedQuery !== '' || (categoryFilter !== 'all' && categoryFilter !== 'routes')

  return (
    <div className="relative h-full min-h-0 w-full">
      <div
        ref={mainScrollRef}
        id="saved-scroll-container"
        style={{ paddingBottom: 'calc(env(safe-area-inset-bottom, 0px) + 128px)' }}
        className="animate-tab-enter relative h-full min-h-0 w-full overflow-x-hidden overflow-y-auto overscroll-contain bg-[#0E1310] text-[#F5F2EB] will-change-transform transform-gpu"
      >
        <div className="mx-auto w-full max-w-7xl px-4 pt-6 sm:px-6 lg:px-8 xl:px-10">
          {/* Top Header */}
          <header className="flex items-start justify-between gap-4 sm:items-center">
            <div className="min-w-0">
              <h1 className="text-[28px] font-bold tracking-[-0.03em] text-[#F5F2EB] sm:text-[32px]">
                {t('saved.title')}
              </h1>
              <p className="mt-1 text-[13.5px] leading-relaxed text-[#A7B2AA]">
                {t('saved.subtitle')}
              </p>
            </div>

            <div className="flex shrink-0 items-center gap-2">
              <ActionIconWithTooltip
                id="btn-add-activity"
                label={t('saved.addActivityAria')}
                tooltip={t('saved.tooltipAdd')}
                onClick={handleAddPlusClick}
              >
                <PlusIcon className="h-[19px] w-[19px]" />
              </ActionIconWithTooltip>

              <ActionIconWithTooltip
                id="btn-notifikasi-saved"
                label={t('saved.notifAria')}
                tooltip={t('saved.tooltipNotif')}
                onClick={() => setShowNotificationDrawer(true)}
              >
                <BellIcon className="h-5 w-5" />
              </ActionIconWithTooltip>

              <ActionIconWithTooltip
                id="btn-user-profile"
                label={isLoggedIn ? t('saved.profileAria') : t('foryou.signInAria')}
                tooltip={isLoggedIn ? t('saved.tooltipProfile') : t('saved.tooltipSignIn')}
                onClick={() => {
                  if (!isLoggedIn) {
                    if (onRequireLogin) onRequireLogin()
                  } else if (onOpenProfile) {
                    onOpenProfile('self')
                  }
                }}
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
              </ActionIconWithTooltip>
            </div>
          </header>

          {!isLoggedIn ? (
            <section className="mx-auto mt-8 max-w-2xl rounded-3xl bg-[#151C18] px-6 py-10 text-center ring-1 ring-[#F2ECE1]/[0.06] sm:p-12">
              <div className="mx-auto mb-3 flex justify-center">
                <SabahMascot variant="happy" size="md" interactive />
              </div>
              <h2 className="text-[20px] font-bold tracking-[-0.02em] text-[#F5F2EB]">
                {t('saved.guestTitle')}
              </h2>
              <p className="mx-auto mt-2 max-w-md text-[13.5px] leading-relaxed text-[#A7B2AA]">
                {t('saved.guestDesc')}
              </p>
              <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
                <button
                  type="button"
                  onClick={onRequireLogin}
                  className="inline-flex min-h-[44px] items-center justify-center rounded-xl bg-[#F2ECE1] px-6 py-2.5 text-[13.5px] font-semibold text-[#141A14] transition-colors duration-150 hover:bg-[#E7DFD1] active:scale-[0.98]"
                >
                  {t('saved.guestCta')}
                </button>
                {onExplorePopular && (
                  <button
                    type="button"
                    onClick={onExplorePopular}
                    className="inline-flex min-h-[44px] items-center justify-center rounded-xl bg-[#1D2721] px-5 py-2.5 text-[13.5px] font-semibold text-[#F5F2EB] transition-colors duration-150 hover:bg-[#26342C] active:scale-[0.98]"
                  >
                    {t('saved.emptyExploreCta')}
                  </button>
                )}
              </div>
            </section>
          ) : (
            <div
              id="saved-responsive-grid"
              className="mt-6 grid grid-cols-1 gap-6 md:grid-cols-12 md:items-start lg:gap-8"
            >
              {/* KOLOM KIRI (4 Kolom pada Tablet Landscape & Laptop): Sidebar Koleksi */}
              <aside
                aria-labelledby="saved-collections-heading"
                className="space-y-4 md:col-span-4 md:sticky md:top-6"
              >
                <div>
                  <h2
                    id="saved-collections-heading"
                    className="mb-2.5 px-1 text-[13px] font-semibold tracking-tight text-[#A7B2AA]"
                  >
                    {t('saved.collectionsHeading')}
                  </h2>

                  <nav
                    aria-label={t('saved.collectionsHeading')}
                    className="divide-y divide-[#F2ECE1]/[0.07] overflow-hidden rounded-2xl bg-[#151C18] ring-1 ring-[#F2ECE1]/[0.06]"
                  >
                    {/* Koleksi 0: Rencana Perjalanan / Aktivitas Saya */}
                    <button
                      type="button"
                      id="folder-aktivitas-saya"
                      onClick={() => handleSelectCollection('activities')}
                      aria-current={activePanelMode === 'activities' ? 'page' : undefined}
                      className={`group relative flex min-h-[64px] w-full items-center gap-3.5 px-4 py-3.5 text-left transition-colors duration-150 ${
                        activePanelMode === 'activities'
                          ? 'bg-[#1D2822]'
                          : 'hover:bg-[#1C2520] active:bg-[#222D27]'
                      }`}
                    >
                      {activePanelMode === 'activities' && (
                        <span
                          aria-hidden="true"
                          className="absolute inset-y-2.5 left-0 w-1 rounded-r-full bg-[#8FB596]"
                        />
                      )}
                      <span
                        aria-hidden="true"
                        className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#222F28] text-[#8FB596]"
                      >
                        <FlagIcon className="h-5 w-5" />
                      </span>
                      <div className="min-w-0 flex-1">
                        <span className="block truncate text-[14.5px] font-semibold tracking-[-0.015em] text-[#F5F2EB]">
                          {t('saved.folderActivitiesTitle')}
                        </span>
                        <span className="mt-0.5 block truncate text-[12.5px] tabular-nums text-[#A7B2AA]">
                          {t('saved.recordedCount', { count: effectiveUserActivities.length })}
                        </span>
                      </div>
                      <ChevronRightIcon
                        className={`h-4 w-4 shrink-0 transition-transform duration-150 ${
                          activePanelMode === 'activities'
                            ? 'translate-x-0.5 text-[#8FB596]'
                            : 'text-[#94A198] group-hover:translate-x-0.5 group-hover:text-[#F5F2EB]'
                        }`}
                      />
                    </button>

                    {/* Koleksi 1: Terakhir dilihat */}
                    <button
                      type="button"
                      id="folder-terakhir-dilihat"
                      onClick={() => handleSelectCollection('recent')}
                      aria-current={activePanelMode === 'recent' ? 'page' : undefined}
                      className={`group relative flex min-h-[64px] w-full items-center gap-3.5 px-4 py-3.5 text-left transition-colors duration-150 ${
                        activePanelMode === 'recent'
                          ? 'bg-[#1D2822]'
                          : 'hover:bg-[#1C2520] active:bg-[#222D27]'
                      }`}
                    >
                      {activePanelMode === 'recent' && (
                        <span
                          aria-hidden="true"
                          className="absolute inset-y-2.5 left-0 w-1 rounded-r-full bg-[#8FB596]"
                        />
                      )}
                      <span
                        aria-hidden="true"
                        className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#1D2721] text-[#8FB596]"
                      >
                        <CompassIcon className="h-5 w-5" duotone />
                      </span>
                      <div className="min-w-0 flex-1">
                        <span className="block truncate text-[14.5px] font-semibold tracking-[-0.015em] text-[#F5F2EB]">
                          {t('saved.folderRecentTitle')}
                        </span>
                        <span className="mt-0.5 block truncate text-[12.5px] tabular-nums text-[#A7B2AA]">
                          {formatPlacesCount(recentPlaces.length)}
                        </span>
                      </div>
                      <MicroThumbStack places={recentPlaces} />
                      <ChevronRightIcon
                        className={`h-4 w-4 shrink-0 transition-transform duration-150 ${
                          activePanelMode === 'recent'
                            ? 'translate-x-0.5 text-[#8FB596]'
                            : 'text-[#94A198] group-hover:translate-x-0.5 group-hover:text-[#F5F2EB]'
                        }`}
                      />
                    </button>

                    {/* Koleksi 2: Rute custom */}
                    <button
                      type="button"
                      id="folder-rute-custom"
                      onClick={() => handleSelectCollection('routes')}
                      aria-current={activePanelMode === 'routes' ? 'page' : undefined}
                      className={`group relative flex min-h-[64px] w-full items-center gap-3.5 px-4 py-3.5 text-left transition-colors duration-150 ${
                        activePanelMode === 'routes'
                          ? 'bg-[#1D2822]'
                          : 'hover:bg-[#1C2520] active:bg-[#222D27]'
                      }`}
                    >
                      {activePanelMode === 'routes' && (
                        <span
                          aria-hidden="true"
                          className="absolute inset-y-2.5 left-0 w-1 rounded-r-full bg-[#C5A868]"
                        />
                      )}
                      <span
                        aria-hidden="true"
                        className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#1D2721] text-[#C5A868]"
                      >
                        <MapIcon className="h-5 w-5" />
                      </span>
                      <div className="min-w-0 flex-1">
                        <span className="block truncate text-[14.5px] font-semibold tracking-[-0.015em] text-[#F5F2EB]">
                          {t('saved.folderRoutesTitle')}
                        </span>
                        <span className="mt-0.5 block truncate text-[12.5px] tabular-nums text-[#A7B2AA]">
                          {formatRoutesCount(effectiveCustomRoutes.length)}
                        </span>
                      </div>
                      <ChevronRightIcon
                        className={`h-4 w-4 shrink-0 transition-transform duration-150 ${
                          activePanelMode === 'routes'
                            ? 'translate-x-0.5 text-[#C5A868]'
                            : 'text-[#94A198] group-hover:translate-x-0.5 group-hover:text-[#F5F2EB]'
                        }`}
                      />
                    </button>

                    {/* Koleksi 3: Favorit */}
                    <button
                      type="button"
                      id="folder-favorit"
                      onClick={() => handleSelectCollection('favorites')}
                      aria-current={activePanelMode === 'favorites' ? 'page' : undefined}
                      className={`group relative flex min-h-[64px] w-full items-center gap-3.5 px-4 py-3.5 text-left transition-colors duration-150 ${
                        activePanelMode === 'favorites'
                          ? 'bg-[#1D2822]'
                          : 'hover:bg-[#1C2520] active:bg-[#222D27]'
                      }`}
                    >
                      {activePanelMode === 'favorites' && (
                        <span
                          aria-hidden="true"
                          className="absolute inset-y-2.5 left-0 w-1 rounded-r-full bg-[#E39B8F]"
                        />
                      )}
                      <span
                        aria-hidden="true"
                        className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#1D2721] text-[#E39B8F]"
                      >
                        <HeartIcon className="h-5 w-5" filled={favoritePlaces.length > 0} />
                      </span>
                      <div className="min-w-0 flex-1">
                        <span className="block truncate text-[14.5px] font-semibold tracking-[-0.015em] text-[#F5F2EB]">
                          {t('saved.folderFavoritesTitle')}
                        </span>
                        <span className="mt-0.5 block truncate text-[12.5px] tabular-nums text-[#A7B2AA]">
                          {formatPlacesCount(favoritePlaces.length)}
                        </span>
                      </div>
                      <MicroThumbStack places={favoritePlaces} />
                      <ChevronRightIcon
                        className={`h-4 w-4 shrink-0 transition-transform duration-150 ${
                          activePanelMode === 'favorites'
                            ? 'translate-x-0.5 text-[#E39B8F]'
                            : 'text-[#94A198] group-hover:translate-x-0.5 group-hover:text-[#F5F2EB]'
                        }`}
                      />
                    </button>
                  </nav>
                </div>

                {/* Aksi Cepat Sidebar (khusus memperkaya ruang layar lebar) */}
                <div className="hidden gap-2.5 md:grid md:grid-cols-1">
                  <button
                    type="button"
                    onClick={handleAddPlusClick}
                    className="inline-flex min-h-[44px] w-full items-center justify-center gap-2 rounded-xl bg-[#F2ECE1] px-4 text-[13px] font-semibold text-[#141A14] transition-colors hover:bg-[#E7DFD1] active:scale-[0.98]"
                  >
                    <PlusIcon className="h-4 w-4" />
                    <span>{t('saved.emptyCreateCta')}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setShowRouteBuilder(true)}
                    className="inline-flex min-h-[44px] w-full items-center justify-center gap-2 rounded-xl bg-[#151C18] px-4 text-[13px] font-semibold text-[#F5F2EB] ring-1 ring-[#F2ECE1]/[0.08] transition-colors hover:bg-[#1C2520] active:scale-[0.98]"
                  >
                    <RouteIcon className="h-4 w-4 text-[#C5A868]" />
                    <span>{t('saved.manageRoutesBtn')}</span>
                  </button>
                </div>
              </aside>

              {/* KOLOM KANAN (8 Kolom pada Tablet Landscape & Laptop): Konten Utama */}
              <section
                ref={rightPanelRef}
                aria-labelledby="user-activities-heading"
                className="space-y-5 md:col-span-8"
              >
                {/* 1. Strip Statistik Ringkas (3 Metrik Seimbang) */}
                <div
                  id="saved-summary-strip"
                  className="grid grid-cols-3 overflow-hidden rounded-2xl bg-[#151C18] ring-1 ring-[#F2ECE1]/[0.06]"
                >
                  <div className="border-r border-[#F2ECE1]/[0.07] px-3.5 py-3.5 sm:px-5 sm:py-4">
                    <span className="block truncate text-[11px] font-medium text-[#94A198] sm:text-[12px]">
                      {t('saved.statSavedPlaces')}
                    </span>
                    <p className="mt-1 flex items-baseline gap-1.5">
                      <span className="text-[20px] font-bold leading-none tabular-nums text-[#F5F2EB] sm:text-[24px]">
                        {totalSavedPlacesCount}
                      </span>
                      <span className="hidden text-[12px] text-[#8FB596] sm:inline">
                        {t('saved.statPlacesUnit')}
                      </span>
                    </p>
                  </div>

                  <div className="border-r border-[#F2ECE1]/[0.07] px-3.5 py-3.5 sm:px-5 sm:py-4">
                    <span className="block truncate text-[11px] font-medium text-[#94A198] sm:text-[12px]">
                      {t('saved.statTotalRoutes')}
                    </span>
                    <p className="mt-1 flex items-baseline gap-1.5">
                      <span className="text-[20px] font-bold leading-none tabular-nums text-[#F5F2EB] sm:text-[24px]">
                        {effectiveCustomRoutes.length}
                      </span>
                      <span className="hidden text-[12px] text-[#C5A868] sm:inline">
                        {t('saved.statRoutesUnit')}
                      </span>
                    </p>
                  </div>

                  <div className="px-3.5 py-3.5 sm:px-5 sm:py-4">
                    <span className="block truncate text-[11px] font-medium text-[#94A198] sm:text-[12px]">
                      {t('saved.statActivePlans')}
                    </span>
                    <p className="mt-1 flex items-baseline gap-1.5">
                      <span className="text-[20px] font-bold leading-none tabular-nums text-[#F5F2EB] sm:text-[24px]">
                        {effectiveUserActivities.length}
                      </span>
                      <span className="hidden text-[12px] text-[#A7B2AA] sm:inline">
                        {t('saved.statPlansUnit')}
                      </span>
                    </p>
                  </div>
                </div>

                {/* 2. Toolbar Filter Kategori Cepat + Pencarian Lokal + Pengurutan */}
                <div id="saved-filter-toolbar" className="space-y-3">
                  <div className="flex flex-col gap-2.5 sm:flex-row sm:items-center sm:justify-between">
                    {/* Kotak Pencarian Lokal */}
                    <div className="relative flex-1">
                      <label htmlFor="input-saved-search" className="sr-only">
                        {t('saved.searchPlaceholder')}
                      </label>
                      <input
                        id="input-saved-search"
                        type="search"
                        value={localSearch}
                        onChange={(e) => setLocalSearch(e.target.value)}
                        placeholder={t('saved.searchPlaceholder')}
                        className="min-h-[42px] w-full rounded-xl bg-[#151C18] pl-10 pr-10 text-[13px] text-[#F5F2EB] ring-1 ring-[#F2ECE1]/[0.08] placeholder:text-[#94A198] transition-colors focus:bg-[#19221D] focus:ring-[#8FB596]/45 focus:outline-none"
                      />
                      <svg
                        width="15"
                        height="15"
                        viewBox="0 0 24 24"
                        fill="none"
                        stroke="currentColor"
                        strokeWidth="2.1"
                        strokeLinecap="round"
                        strokeLinejoin="round"
                        aria-hidden="true"
                        className="pointer-events-none absolute top-1/2 left-3.5 -translate-y-1/2 text-[#94A198]"
                      >
                        <circle cx="11" cy="11" r="7" />
                        <path d="m20 20-3.5-3.5" />
                      </svg>
                      {localSearch && (
                        <button
                          type="button"
                          onClick={() => setLocalSearch('')}
                          aria-label={t('saved.searchClearAria')}
                          className="absolute top-1/2 right-1.5 flex h-8 w-8 -translate-y-1/2 items-center justify-center rounded-lg text-[#94A198] hover:bg-[#222E27] hover:text-[#F5F2EB]"
                        >
                          <XIcon className="h-3.5 w-3.5" />
                        </button>
                      )}
                    </div>

                    {/* Sort Control */}
                    <div className="relative shrink-0 self-end sm:self-auto">
                      <button
                        type="button"
                        id="btn-sort-saved"
                        onClick={() => setShowSortMenu((prev) => !prev)}
                        aria-expanded={showSortMenu}
                        aria-haspopup="menu"
                        className="relative inline-flex min-h-[42px] items-center gap-1.5 rounded-xl bg-[#151C18] px-3.5 py-2 text-[12.5px] font-medium text-[#A7B2AA] ring-1 ring-[#F2ECE1]/[0.08] transition-colors duration-150 hover:bg-[#1C2520] hover:text-[#F5F2EB] active:scale-[0.98]"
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
                            className="absolute right-0 top-12 z-30 w-44 rounded-2xl bg-[#1A231E] p-1.5 text-[12.5px] shadow-[0_18px_40px_-8px_rgba(0,0,0,0.65)] ring-1 ring-[#F2ECE1]/[0.08]"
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
                                className={`flex min-h-[40px] w-full items-center justify-between rounded-xl px-3 py-1.5 text-left transition-colors ${
                                  sortOption === opt.key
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

                  {/* Tab Kategori Cepat */}
                  <div
                    role="tablist"
                    aria-label={t('explore.categoryTabsAria')}
                    className="no-scrollbar flex items-center gap-2 overflow-x-auto pb-0.5"
                  >
                    {QUICK_CATEGORY_TABS.map((tab) => {
                      const isActive = categoryFilter === tab.key
                      return (
                        <button
                          key={tab.key}
                          type="button"
                          role="tab"
                          id={`saved-tab-${tab.key}`}
                          aria-selected={isActive}
                          onClick={() => handleCategoryTabClick(tab.key)}
                          className={`inline-flex min-h-[38px] shrink-0 items-center rounded-full px-3.5 text-[12.5px] font-medium transition-colors duration-150 ${
                            isActive
                              ? 'bg-[#F2ECE1] font-semibold text-[#141A14]'
                              : 'bg-[#151C18] text-[#A7B2AA] ring-1 ring-[#F2ECE1]/[0.07] hover:bg-[#1C2520] hover:text-[#F5F2EB]'
                          }`}
                        >
                          {t(tab.labelKey)}
                        </button>
                      )
                    })}
                  </div>
                </div>

                {/* 3. Header Panel Dinamis */}
                <div className="flex flex-wrap items-center justify-between gap-2 px-0.5">
                  <div className="flex min-w-0 items-baseline gap-2.5">
                    <h2
                      id="user-activities-heading"
                      className="text-[18px] font-bold tracking-[-0.02em] text-[#F5F2EB] sm:text-[20px]"
                    >
                      {rightPanelTitle}
                    </h2>
                    <span className="shrink-0 text-[12.5px] tabular-nums text-[#94A198]">
                      {rightPanelCount}
                    </span>
                  </div>

                  {activePanelMode === 'routes' && (
                    <button
                      type="button"
                      id="btn-open-route-builder"
                      onClick={() => setShowRouteBuilder(true)}
                      className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl bg-[#F2ECE1] px-3.5 text-[12.5px] font-semibold text-[#141A14] transition-colors hover:bg-[#E7DFD1] active:scale-[0.98]"
                    >
                      <PlusIcon className="h-3.5 w-3.5" />
                      <span>{t('saved.manageRoutesBtn')}</span>
                    </button>
                  )}
                </div>

                {/* 4. Konten Dinamis Panel Kanan */}
                {activePanelMode === 'recent' ? (
                  filteredRecentPlaces.length > 0 ? (
                    <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                      {filteredRecentPlaces.map((place) => (
                        <SavedDestinationCard
                          key={place.id || place.slug}
                          place={place}
                          onSelectPlace={onSelectPlace}
                          onShowOnMap={onShowOnMap}
                          onRemove={onRemoveRecent ? (p) => onRemoveRecent(p.slug) : undefined}
                          removeAriaLabel={t('saved.removeRecentAria', { name: place.name })}
                          t={t}
                          tCategory={tCategory}
                        />
                      ))}
                    </div>
                  ) : (
                    <div className="rounded-2xl bg-[#151C18] px-6 py-10 text-center ring-1 ring-[#F2ECE1]/[0.06]">
                      <div className="mx-auto mb-3.5 flex h-12 w-12 items-center justify-center rounded-xl bg-[#1C2520] text-[#8FB596]">
                        <CompassIcon className="h-6 w-6" duotone />
                      </div>
                      <p className="text-[15px] font-semibold text-[#F5F2EB]">
                        {hasLocalFilter ? t('saved.emptyFilterTitle') : t('saved.recentEmptyTitle')}
                      </p>
                      <p className="mx-auto mt-1.5 max-w-md text-[13px] leading-relaxed text-[#A7B2AA]">
                        {hasLocalFilter ? t('saved.emptyFilterDesc') : t('saved.recentEmptyDesc')}
                      </p>
                      <div className="mt-5 flex flex-wrap justify-center gap-2.5">
                        {hasLocalFilter ? (
                          <button
                            type="button"
                            onClick={() => {
                              setLocalSearch('')
                              setCategoryFilter('all')
                            }}
                            className="inline-flex min-h-[42px] items-center rounded-xl bg-[#1D2721] px-4 text-[13px] font-semibold text-[#F5F2EB] hover:bg-[#26342C]"
                          >
                            {t('common.resetFilter')}
                          </button>
                        ) : (
                          onExplorePopular && (
                            <button
                              type="button"
                              onClick={onExplorePopular}
                              className="inline-flex min-h-[44px] items-center rounded-xl bg-[#F2ECE1] px-5 text-[13px] font-semibold text-[#141A14] hover:bg-[#E7DFD1]"
                            >
                              {t('saved.emptyExploreCta')}
                            </button>
                          )
                        )}
                      </div>
                    </div>
                  )
                ) : activePanelMode === 'favorites' ? (
                  filteredFavoritePlaces.length > 0 ? (
                    <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                      {filteredFavoritePlaces.map((place) => (
                        <SavedDestinationCard
                          key={place.id || place.slug}
                          place={place}
                          onSelectPlace={onSelectPlace}
                          onShowOnMap={onShowOnMap}
                          onRemove={onToggleFavorite ? (p) => onToggleFavorite(p.slug) : undefined}
                          removeAriaLabel={t('explore.removeFavAria', { name: place.name })}
                          t={t}
                          tCategory={tCategory}
                        />
                      ))}
                    </div>
                  ) : (
                    <div className="rounded-2xl bg-[#151C18] px-6 py-10 text-center ring-1 ring-[#F2ECE1]/[0.06]">
                      <div className="mx-auto mb-3.5 flex h-12 w-12 items-center justify-center rounded-xl bg-[#1C2520] text-[#E39B8F]">
                        <HeartIcon className="h-6 w-6" />
                      </div>
                      <p className="text-[15px] font-semibold text-[#F5F2EB]">
                        {hasLocalFilter ? t('saved.emptyFilterTitle') : t('saved.favoritesEmptyTitle')}
                      </p>
                      <p className="mx-auto mt-1.5 max-w-md text-[13px] leading-relaxed text-[#A7B2AA]">
                        {hasLocalFilter ? t('saved.emptyFilterDesc') : t('saved.favoritesEmptyDesc')}
                      </p>
                      <div className="mt-5 flex flex-wrap justify-center gap-2.5">
                        {hasLocalFilter ? (
                          <button
                            type="button"
                            onClick={() => {
                              setLocalSearch('')
                              setCategoryFilter('all')
                            }}
                            className="inline-flex min-h-[42px] items-center rounded-xl bg-[#1D2721] px-4 text-[13px] font-semibold text-[#F5F2EB] hover:bg-[#26342C]"
                          >
                            {t('common.resetFilter')}
                          </button>
                        ) : (
                          onExplorePopular && (
                            <button
                              type="button"
                              onClick={onExplorePopular}
                              className="inline-flex min-h-[44px] items-center rounded-xl bg-[#F2ECE1] px-5 text-[13px] font-semibold text-[#141A14] hover:bg-[#E7DFD1]"
                            >
                              {t('saved.emptyExploreCta')}
                            </button>
                          )
                        )}
                      </div>
                    </div>
                  )
                ) : activePanelMode === 'routes' ? (
                  filteredCustomRoutes.length > 0 ? (
                    <div className="grid grid-cols-1 gap-4 xl:grid-cols-2">
                      {filteredCustomRoutes.map((route) => {
                        const coverSpot = route.places[0]
                        const fallbackImg = getBogorFallbackPhoto(coverSpot)
                        return (
                          <article
                            key={route.id}
                            className="flex flex-col justify-between overflow-hidden rounded-2xl bg-[#151C18] ring-1 ring-[#F2ECE1]/[0.06] transition-colors hover:bg-[#19221D]"
                          >
                            <div className="p-4 sm:p-5">
                              <div className="flex items-start gap-3.5">
                                <div className="h-14 w-14 shrink-0 overflow-hidden rounded-xl bg-[#1D2721]">
                                  <SafeImage
                                    src={coverSpot?.image || fallbackImg}
                                    fallback={fallbackImg}
                                    alt={route.title}
                                    loading="lazy"
                                    decoding="async"
                                    className="h-full w-full object-cover"
                                  />
                                </div>
                                <div className="min-w-0 flex-1">
                                  <h3 className="truncate text-[15.5px] font-semibold text-[#F5F2EB]">
                                    {route.title}
                                  </h3>
                                  <div className="mt-1 flex flex-wrap items-center gap-2 text-[12px] text-[#A7B2AA]">
                                    <span className="rounded-md bg-[#1D2721] px-2 py-0.5 font-medium text-[#C5A868]">
                                      {t(route.places.length === 1 ? 'routes.stopsBadgeSingle' : 'routes.stopsBadge', {
                                        count: route.places.length,
                                      })}
                                    </span>
                                    <span className="tabular-nums">{route.totalDistance}</span>
                                    <span aria-hidden="true">·</span>
                                    <span className="tabular-nums">{tDynamic(route.totalDuration)}</span>
                                  </div>
                                </div>
                              </div>

                              {route.places.length > 0 && (
                                <ol className="mt-3.5 space-y-1.5 border-t border-[#F2ECE1]/[0.06] pt-3 text-[12.5px] text-[#A7B2AA]">
                                  {route.places.slice(0, 3).map((stop, idx) => (
                                    <li key={`${route.id}-stop-${stop.id || idx}`} className="flex items-center gap-2">
                                      <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-[#1D2721] font-mono text-[10.5px] font-bold text-[#8FB596]">
                                        {idx + 1}
                                      </span>
                                      <span className="truncate text-[#F5F2EB]/90">{stop.name}</span>
                                    </li>
                                  ))}
                                </ol>
                              )}
                            </div>

                            <div className="flex items-center gap-2 border-t border-[#F2ECE1]/[0.06] px-4 py-3">
                              <button
                                type="button"
                                onClick={() => onStartCustomRoute?.(route.places)}
                                className="inline-flex min-h-[40px] flex-1 items-center justify-center gap-1.5 rounded-xl bg-[#F2ECE1] px-3.5 text-[12.5px] font-semibold text-[#141A14] transition-colors hover:bg-[#E7DFD1] active:scale-[0.98]"
                              >
                                <RouteIcon className="h-3.5 w-3.5" />
                                <span>{t('routes.startJourney')}</span>
                              </button>
                              <button
                                type="button"
                                onClick={() => setRouteToDelete(route)}
                                aria-label={t('routes.deleteRouteAria', { title: route.title })}
                                title={t('routes.deleteRouteTitle')}
                                className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-rose-500/10 text-rose-200/85 transition-colors hover:bg-rose-500/20 hover:text-rose-100 active:scale-[0.96]"
                              >
                                <svg
                                  width="14"
                                  height="14"
                                  viewBox="0 0 24 24"
                                  fill="none"
                                  stroke="currentColor"
                                  strokeWidth="2"
                                  strokeLinecap="round"
                                  strokeLinejoin="round"
                                  aria-hidden="true"
                                >
                                  <polyline points="3 6 5 6 21 6" />
                                  <path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2" />
                                </svg>
                              </button>
                            </div>
                          </article>
                        )
                      })}
                    </div>
                  ) : (
                    <div className="rounded-2xl bg-[#151C18] px-6 py-10 text-center ring-1 ring-[#F2ECE1]/[0.06]">
                      <div className="mx-auto mb-3.5 flex h-12 w-12 items-center justify-center rounded-xl bg-[#1C2520] text-[#C5A868]">
                        <MapIcon className="h-6 w-6" />
                      </div>
                      <p className="text-[15.5px] font-semibold text-[#F5F2EB]">
                        {normalizedQuery ? t('saved.emptyFilterTitle') : t('routes.emptyTitle')}
                      </p>
                      <p className="mx-auto mt-1.5 max-w-md text-[13px] leading-relaxed text-[#A7B2AA]">
                        {normalizedQuery ? t('saved.emptyFilterDesc') : t('routes.emptyDesc')}
                      </p>
                      <div className="mt-5 flex flex-wrap justify-center gap-2.5">
                        <button
                          type="button"
                          onClick={() => setShowRouteBuilder(true)}
                          className="inline-flex min-h-[44px] items-center gap-2 rounded-xl bg-[#F2ECE1] px-5 text-[13px] font-semibold text-[#141A14] hover:bg-[#E7DFD1]"
                        >
                          <PlusIcon className="h-4 w-4" />
                          <span>{t('saved.manageRoutesBtn')}</span>
                        </button>
                      </div>
                    </div>
                  )
                ) : isLoadingSaved && effectiveUserActivities.length === 0 ? (
                  <div
                    aria-busy="true"
                    className="divide-y divide-[#F2ECE1]/[0.07] overflow-hidden rounded-2xl bg-[#151C18] ring-1 ring-[#F2ECE1]/[0.06]"
                  >
                    {[1, 2, 3].map((row) => (
                      <div key={row} className="flex items-center justify-between gap-3 px-4 py-4">
                        <div className="flex-1 space-y-2">
                          <div className="shimmer-skeleton h-4 w-48 rounded-md bg-white/[0.06]" />
                          <div className="shimmer-skeleton h-3 w-32 rounded-md bg-white/[0.04]" />
                        </div>
                        <div className="shimmer-skeleton h-8 w-20 rounded-lg bg-white/[0.04]" />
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
                ) : filteredActivities.length > 0 ? (
                  <ul className="divide-y divide-[#F2ECE1]/[0.07] overflow-hidden rounded-2xl bg-[#151C18] ring-1 ring-[#F2ECE1]/[0.06]">
                    {filteredActivities.map((act) => {
                      const linkedSpot = resolveLinkedSpot(act)
                      const thumbFallback = linkedSpot ? getBogorFallbackPhoto(linkedSpot) : null
                      return (
                        <li
                          key={act.id}
                          className="flex items-center justify-between gap-3.5 px-4 py-3.5 transition-colors duration-150 hover:bg-[#19221D] sm:px-5"
                        >
                          <div className="flex min-w-0 flex-1 items-center gap-3.5">
                            {linkedSpot ? (
                              <button
                                type="button"
                                onClick={() => onSelectPlace?.(linkedSpot)}
                                className="h-12 w-12 shrink-0 overflow-hidden rounded-xl bg-[#1D2721]"
                                aria-label={t('saved.openLinkedSpotAria', { name: linkedSpot.name })}
                              >
                                <SafeImage
                                  src={linkedSpot.image || thumbFallback}
                                  fallback={thumbFallback}
                                  alt={linkedSpot.name}
                                  loading="lazy"
                                  decoding="async"
                                  className="h-full w-full object-cover"
                                />
                              </button>
                            ) : (
                              <span
                                aria-hidden="true"
                                className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-[#1D2721] text-[#8FB596]"
                              >
                                <MapPinIcon className="h-5 w-5" />
                              </span>
                            )}

                            <div className="min-w-0 flex-1">
                              <h3 className="truncate text-[14.5px] font-semibold tracking-[-0.012em] text-[#F5F2EB]">
                                {act.name}
                              </h3>
                              <div className="mt-0.5 text-[12.5px] text-[#A7B2AA]">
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
                                <div className="mt-0.5 flex flex-wrap items-center gap-2 text-[11.5px] text-[#94A198]">
                                  <span className="tabular-nums">{tDynamic(act.date)}</span>
                                  {linkedSpot?.rating && (
                                    <>
                                      <span aria-hidden="true">·</span>
                                      <span className="inline-flex items-center gap-0.5 tabular-nums text-[#C5A868]">
                                        <StarIcon filled className="h-3 w-3" />
                                        {Number(linkedSpot.rating).toFixed(1)}
                                      </span>
                                    </>
                                  )}
                                  {linkedSpot?.distance && (
                                    <>
                                      <span aria-hidden="true">·</span>
                                      <span className="tabular-nums">{linkedSpot.distance}</span>
                                    </>
                                  )}
                                </div>
                              </div>
                            </div>
                          </div>

                          <div className="flex shrink-0 items-center gap-1.5">
                            {linkedSpot && onShowOnMap && (
                              <button
                                type="button"
                                onClick={() => onShowOnMap(linkedSpot)}
                                title={t('saved.viewOnMap')}
                                aria-label={`${t('saved.viewOnMap')}: ${linkedSpot.name}`}
                                className="hidden min-h-[36px] items-center gap-1.5 rounded-lg bg-[#1D2721] px-2.5 text-[12px] font-medium text-[#F5F2EB] transition-colors hover:bg-[#26342C] sm:inline-flex"
                              >
                                <MapIcon className="h-3.5 w-3.5 text-[#8FB596]" />
                                <span className="hidden lg:inline">{t('saved.viewOnMap')}</span>
                              </button>
                            )}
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
                ) : effectiveUserActivities.length > 0 && hasLocalFilter ? (
                  <div className="rounded-2xl bg-[#151C18] px-6 py-10 text-center ring-1 ring-[#F2ECE1]/[0.06]">
                    <p className="text-[15px] font-semibold text-[#F5F2EB]">
                      {t('saved.emptyFilterTitle')}
                    </p>
                    <p className="mx-auto mt-1.5 max-w-md text-[13px] text-[#A7B2AA]">
                      {t('saved.emptyFilterDesc')}
                    </p>
                    <button
                      type="button"
                      onClick={() => {
                        setLocalSearch('')
                        setCategoryFilter('all')
                      }}
                      className="mt-5 inline-flex min-h-[42px] items-center rounded-xl bg-[#1D2721] px-4 text-[13px] font-semibold text-[#F5F2EB] transition-colors hover:bg-[#26342C]"
                    >
                      {t('common.resetFilter')}
                    </button>
                  </div>
                ) : (
                  /* Interactive Empty State untuk Rencana Perjalanan Saya */
                  <div
                    id="saved-empty-state"
                    className="rounded-3xl bg-[#151C18] px-6 py-10 text-center ring-1 ring-[#F2ECE1]/[0.06] sm:px-10 sm:py-12"
                  >
                    <div className="mx-auto mb-3 flex justify-center">
                      <SabahMascot variant="happy" size="md" interactive />
                    </div>
                    <h3 className="text-[18px] font-bold tracking-[-0.02em] text-[#F5F2EB]">
                      {t('saved.emptyTitle')}
                    </h3>
                    <p className="mx-auto mt-1.5 max-w-md text-[13.5px] leading-relaxed text-[#A7B2AA]">
                      {t('saved.emptyDesc')}
                    </p>
                    <div className="mt-6 flex flex-col items-center justify-center gap-3 sm:flex-row">
                      <button
                        type="button"
                        id="btn-empty-create-plan"
                        onClick={handleAddPlusClick}
                        className="inline-flex min-h-[44px] w-full items-center justify-center gap-2 rounded-xl bg-[#F2ECE1] px-5 text-[13.5px] font-semibold text-[#141A14] transition-colors duration-150 hover:bg-[#E7DFD1] active:scale-[0.98] sm:w-auto"
                      >
                        <PlusIcon className="h-4 w-4" />
                        <span>{t('saved.emptyCreateCta')}</span>
                      </button>
                      {onExplorePopular && (
                        <button
                          type="button"
                          id="btn-empty-explore-popular"
                          onClick={onExplorePopular}
                          className="inline-flex min-h-[44px] w-full items-center justify-center gap-2 rounded-xl bg-[#1D2721] px-5 text-[13.5px] font-semibold text-[#F5F2EB] ring-1 ring-[#F2ECE1]/[0.08] transition-colors duration-150 hover:bg-[#26342C] active:scale-[0.98] sm:w-auto"
                        >
                          <CompassIcon className="h-4 w-4 text-[#8FB596]" />
                          <span>{t('saved.emptyExploreCta')}</span>
                        </button>
                      )}
                    </div>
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

        {/* Modal Konfirmasi Hapus Rute Custom */}
        <GlassModal
          isOpen={Boolean(routeToDelete)}
          onClose={() => {
            if (!isDeletingRoute) setRouteToDelete(null)
          }}
          overlayId="modal-hapus-rute-overlay"
          modalId="modal-hapus-rute"
          closeButtonId="btn-close-delete-route-modal"
          titleId="modal-delete-route-title"
          closeAriaLabel={t('routes.deleteModalCloseAria')}
          maxWidthClass="max-w-sm"
        >
          <div className="-mt-3 mb-3 flex justify-center">
            <SabahMascot variant="confused" size="modal" interactive />
          </div>

          <h3 id="modal-delete-route-title" className="text-center text-[18px] font-bold tracking-[-0.02em] text-[#F5F2EB]">
            {t('routes.deleteModalTitle')}
          </h3>
          <p className="mt-1.5 text-center text-[13px] leading-relaxed text-[#A7B2AA]">
            {t('routes.deleteModalDesc', { title: routeToDelete?.title || '' })}
          </p>

          <div className="mt-5 flex items-center gap-2.5">
            <button
              type="button"
              onClick={() => setRouteToDelete(null)}
              disabled={isDeletingRoute}
              className="min-h-[44px] flex-1 rounded-xl bg-[#1D2721] py-2.5 text-[13.5px] font-semibold text-[#F5F2EB] transition-colors duration-150 hover:bg-[#26332C] active:scale-[0.98] disabled:opacity-50"
            >
              {t('common.cancel')}
            </button>
            <button
              type="button"
              id="btn-confirm-delete-route"
              onClick={handleConfirmDeleteRoute}
              disabled={isDeletingRoute}
              className="min-h-[44px] flex-1 rounded-xl bg-rose-500/85 py-2.5 text-[13.5px] font-semibold text-white transition-colors duration-150 hover:bg-rose-500 active:scale-[0.98] disabled:opacity-50"
            >
              {isDeletingRoute ? t('common.deleting') : t('common.deleteConfirm')}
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
