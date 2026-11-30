import { Suspense, lazy, useCallback, useDeferredValue, useEffect, useMemo, useRef, useState } from 'react'
import { useLocation, useMatch, useNavigate } from 'react-router-dom'
import { useFilteredTourists } from './hooks/useMapControls'
import { useFavorites } from './hooks/useFavorites'
import { useRecentlyViewed } from './hooks/useRecentlyViewed'
import { useUserLocation } from './hooks/useUserLocation'
import { usePwaInstall } from './hooks/usePwaInstall'
import { useSafeBack } from './hooks/useSafeBack'
import { ALL_CATEGORY } from './components/ui/categories'
import SidebarContainer from './components/sidebar/SidebarContainer'
import BottomNav from './components/ui/BottomNav'
import { enrichTouristWithUserLocation } from './utils/distance'
import {
  AUTH_EXPIRED_EVENT,
  apiFetch,
  buildApiUrl,
  clearAuthStorage,
  getAuthToken,
  getStoredUser,
  setAuthToken,
  setStoredUser,
} from './utils/api'
import { getBogorFallbackPhoto, getImageUrl } from './utils/imageHelper'
import { pushAppNotification, removeFavoriteNotification } from './utils/notifications'
import { usePreferences } from './utils/preferences'
import { AlertTriangleIcon, RefreshIcon, XIcon } from './components/ui/VectorIcons'

// Code Splitting: peta 3D MapLibre, halaman sekunder, detail wisata, modal login, & banner install dimuat on-demand
const MapView = lazy(() => import('./components/map/MapContainer'))
const ForYouPage = lazy(() => import('./components/pages/ForYouPage'))
const SavedActivitiesPage = lazy(() => import('./components/pages/SavedActivitiesPage'))
const ActivitiesPage = lazy(() => import('./components/pages/ActivitiesPage'))
const TouristDetailPage = lazy(() => import('./components/pages/TouristDetailPage'))
const ProfilePage = lazy(() => import('./components/pages/ProfilePage'))
const LoginModal = lazy(() => import('./components/ui/LoginModal'))
const MascotInstallBanner = lazy(() => import('./components/ui/MascotInstallBanner'))

function MapSuspenseFallback() {
  return (
    <div
      aria-busy="true"
      className="h-full w-full bg-[#111711]"
    />
  )
}

function PageSuspenseFallback() {
  return (
    <div
      aria-busy="true"
      className="apple-canopy-bg flex h-[100dvh] w-full flex-col gap-4 px-5 pt-10 pb-28"
    >
      <div className="shimmer-skeleton h-8 w-44 rounded-xl bg-white/[0.05]" />
      <div className="shimmer-skeleton h-48 w-full max-w-2xl rounded-2xl bg-white/[0.04]" />
      <div className="shimmer-skeleton h-32 w-full max-w-2xl rounded-2xl bg-white/[0.04]" />
    </div>
  )
}

let handledOAuthCode = null
let inFlightOAuthExchange = null

const TAB_TO_PATH = {
  Explore: '/',
  'Untuk Anda': '/for-you',
  Navigasi: '/navigate',
  Tersimpan: '/saved',
  'Aktivitas Tersimpan': '/saved',
  Aktivitas: '/activities',
}

function resolveTabFromPathname(pathname) {
  const normalized = (pathname || '/').replace(/\/+$/, '').toLowerCase() || '/'
  if (normalized === '/for-you' || normalized === '/untuk-anda') return 'Untuk Anda'
  if (normalized === '/navigate' || normalized === '/navigasi') return 'Navigasi'
  if (normalized === '/saved' || normalized === '/tersimpan') return 'Tersimpan'
  if (normalized === '/activities' || normalized === '/aktivitas') return 'Aktivitas'
  if (normalized === '/' || normalized === '/explore') return 'Explore'
  return null
}

export default function App() {
  const { language, distanceUnit, t, tCategory } = usePreferences()
  const locationFormatOpts = useMemo(
    () => ({ unit: distanceUnit, language }),
    [distanceUnit, language],
  )
  // Data destinasi wisata: murni di-fetch dari API backend Laravel (PostgreSQL / PostGIS)
  const [tourists, setTourists] = useState([])
  const [isLoadingTourists, setIsLoadingTourists] = useState(true)
  const [isBackendError, setIsBackendError] = useState(false)
  const [isErrorBannerDismissed, setIsErrorBannerDismissed] = useState(false)
  const [isRetryingBackend, setIsRetryingBackend] = useState(false)
  const isMountedRef = useRef(true)
  const mapHoverHandlerRef = useRef(null)
  const [mapHoveredPlaceId, setMapHoveredPlaceId] = useState(null)

  const handleRegisterMapHover = useCallback((fn) => {
    mapHoverHandlerRef.current = fn
  }, [])

  const handleHoverPlace = useCallback((placeId) => {
    mapHoverHandlerRef.current?.(placeId)
  }, [])

  useEffect(() => {
    isMountedRef.current = true
    return () => {
      isMountedRef.current = false
    }
  }, [])

  const fetchTouristsData = useCallback(async () => {
    const res = await apiFetch('/api/tourists')
    if (!res.ok) throw new Error(`HTTP error! status: ${res.status}`)
    const json = await res.json()

    if (json?.data && Array.isArray(json.data)) {
      // Normalisasi path image & gallery agar selalu memiliki foto fallback Bogor yang valid
      return json.data.map((item) => {
        const fallbackPhoto = getBogorFallbackPhoto(item)
        const normalizedGallery = Array.isArray(item.gallery)
          ? item.gallery.map((g) => getImageUrl(g, fallbackPhoto)).filter(Boolean)
          : []
        return {
          ...item,
          image: getImageUrl(item.image, fallbackPhoto),
          gallery: normalizedGallery.length > 0 ? normalizedGallery : [fallbackPhoto],
        }
      })
    }
    return null
  }, [])

  useEffect(() => {
    let isMounted = true

    fetchTouristsData()
      .then((normalized) => {
        if (isMounted && normalized) {
          setTourists(normalized)
          setIsBackendError(false)
          setIsErrorBannerDismissed(false)
        }
      })
      .catch((err) => {
        console.error('Gagal memuat data objek wisata dari backend Laravel:', err)
        if (isMounted) {
          setTourists([])
          setIsBackendError(true)
          setIsErrorBannerDismissed(false)
        }
      })
      .finally(() => {
        if (isMounted) {
          setIsLoadingTourists(false)
        }
      })

    return () => {
      isMounted = false
    }
  }, [fetchTouristsData])

  const handleRetryBackend = useCallback(() => {
    setIsRetryingBackend(true)
    fetchTouristsData()
      .then((normalized) => {
        if (isMountedRef.current && normalized) {
          setTourists(normalized)
          setIsBackendError(false)
          setIsErrorBannerDismissed(false)
        }
      })
      .catch((err) => {
        console.error('Gagal memuat data objek wisata dari backend Laravel:', err)
        if (isMountedRef.current) {
          setTourists([])
          setIsBackendError(true)
          setIsErrorBannerDismissed(false)
        }
      })
      .finally(() => {
        if (isMountedRef.current) {
          setIsRetryingBackend(false)
          setIsLoadingTourists(false)
        }
      })
  }, [fetchTouristsData])

  const location = useLocation()
  const navigate = useNavigate()

  // 1. State aktif tab navigasi yang tersinkron dua arah dengan URL deep-link (/, /for-you, /navigate, /saved, /activities)
  const [fallbackTab, setFallbackTab] = useState('Explore')
  const routeTab = resolveTabFromPathname(location.pathname)
  const activeTab = routeTab ?? fallbackTab

  // HTML5 User GPS Location
  const {
    position: userPosition,
    status: locationStatus,
    requestLocation: handleRequestLocation,
  } = useUserLocation()

  // Perkaya data tempat wisata dengan jarak dan waktu tempuh dinamis dari lokasi user
  const enrichedTourists = useMemo(
    () => tourists.map((place) => enrichTouristWithUserLocation(place, userPosition, locationFormatOpts)),
    [tourists, userPosition, locationFormatOpts],
  )

  // State mode navigasi internal peta (destination object atau array rute custom)
  const [navigationTarget, setNavigationTarget] = useState(null)

  // 1 & 4. GLOBAL AUTH & PROFILE STATE (wajib memiliki Sanctum Bearer token valid)
  const [currentUser, setCurrentUser] = useState(() => {
    const token = getAuthToken()
    if (!token) {
      clearAuthStorage()
      return null
    }
    return getStoredUser()
  })
  const [isLoggedIn, setIsLoggedIn] = useState(() => Boolean(currentUser && getAuthToken()))
  const [showLoginModal, setShowLoginModal] = useState(false)

  const [category, setCategory] = useState(ALL_CATEGORY)
  const [query, setQuery] = useState('')
  const [radiusKm, setRadiusKm] = useState(0)
  const [exploreFilters, setExploreFilters] = useState({
    sortOption: 'Paling relevan',
    minRating: 0,
    onlyPopular: false,
    onlyFavorites: false,
  })
  const [sheetExpanded, setSheetExpanded] = useState(false)

  const handleExploreFiltersChange = useCallback((patch) => {
    setExploreFilters((prev) => ({ ...prev, ...patch }))
  }, [])

  // Turunkan bottom sheet ke mode minimized saat pengguna berinteraksi dengan peta/marker di mobile
  const minimizeSheet = useCallback(() => {
    setSheetExpanded(false)
  }, [])

  const userFavoriteKey = currentUser?.id ? `user_${currentUser.id}` : (currentUser?.email ? `email_${currentUser.email}` : 'guest')
  const { favorites, toggleFavorite: toggleFavoriteState, isFavorite } = useFavorites(userFavoriteKey)
  const { recentSlugs, addRecentlyViewed, removeRecentlyViewed } = useRecentlyViewed()

  const toggleFavorite = useCallback(
    (slug) => {
      if (!slug) return
      const alreadySaved = favorites.includes(slug)
      toggleFavoriteState(slug)
      if (alreadySaved) {
        removeFavoriteNotification(slug)
        return
      }
      const matchedPlace = enrichedTourists.find((t) => t.slug === slug)
      pushAppNotification({
        id: `fav-${slug}`,
        type: 'favorite',
        slug,
        title: matchedPlace
          ? t('notif.favTitle', { name: matchedPlace.name })
          : t('notif.favFallbackTitle'),
        desc: matchedPlace
          ? t('notif.favDesc', {
              category: tCategory(matchedPlace.category) || t('common.destinationFallback'),
            })
          : t('notif.favFallbackDesc'),
      })
    },
    [favorites, toggleFavoriteState, enrichedTourists, t, tCategory],
  )

  const adminExactMatch = useMatch('/admin')
  const adminSubMatch = useMatch('/admin/*')
  const isAdminRoute = Boolean(adminExactMatch || adminSubMatch)
  const profileExactMatch = useMatch('/profile')
  const profileSubMatch = useMatch('/profile/*')
  const isProfileRoute = Boolean(profileExactMatch || profileSubMatch)
  const profileUser = isProfileRoute ? (location.state?.profileUser ?? 'self') : null
  const match = useMatch('/place/:slug')
  const selectedSlug = match?.params.slug ?? null

  const routePlace = useMemo(
    () => (selectedSlug ? enrichedTourists.find((t) => t.slug === selectedSlug) ?? null : null),
    [selectedSlug, enrichedTourists],
  )

  // State untuk menyimpan objek tempat wisata terpilih sekaligus selalu tersinkron ke URL slug
  const [clickedPlace, setClickedPlace] = useState(null)
  // State untuk destinasi yang sedang di-preview di peta (hasil search / klik marker / klik list di Explore)
  const [previewPlace, setPreviewPlace] = useState(null)

  const selectedPlace = useMemo(() => {
    if (!selectedSlug) return null
    const matchedClicked =
      clickedPlace && clickedPlace.slug === selectedSlug ? clickedPlace : null
    const targetPlace = routePlace ?? matchedClicked
    return targetPlace
      ? enrichTouristWithUserLocation(targetPlace, userPosition, locationFormatOpts)
      : null
  }, [selectedSlug, routePlace, clickedPlace, userPosition, locationFormatOpts])

  const selectedForMap = useMemo(() => {
    const target = previewPlace ?? selectedPlace
    return target ? enrichTouristWithUserLocation(target, userPosition, locationFormatOpts) : null
  }, [previewPlace, selectedPlace, userPosition, locationFormatOpts])

  const selected = selectedForMap
  const deferredQuery = useDeferredValue(query)

  const filtered = useFilteredTourists(enrichedTourists, category, deferredQuery, radiusKm)

  const isActiveNavigating = activeTab === 'Navigasi' && Boolean(navigationTarget)
  const pwaInstall = usePwaInstall({
    delayMs: 3500,
    disabled: isAdminRoute || isActiveNavigating || showLoginModal,
  })

  const mapPlaces = useMemo(() => {
    if (selectedForMap && !filtered.some((p) => p.id === selectedForMap.id)) {
      return [...filtered, selectedForMap]
    }
    return filtered
  }, [filtered, selectedForMap])

  // Pertahankan 1 instance peta MapLibre GL persisten lintas tab (Explore / Navigasi / Untuk Anda / dst.)
  const isMapTab = !profileUser && !selectedPlace && (activeTab === 'Explore' || activeTab === 'Navigasi')
  const isNavTab = !profileUser && !selectedPlace && activeTab === 'Navigasi'
  const [hasMountedMap, setHasMountedMap] = useState(isMapTab)
  if (isMapTab && !hasMountedMap) {
    setHasMountedMap(true)
  }

  const viewportBoundsRef = useRef(null)
  const handleViewportBoundsChange = useCallback((bounds) => {
    viewportBoundsRef.current = bounds
  }, [])

  const persistentMapPlaces = useMemo(() => {
    if (isNavTab && navigationTarget) {
      return Array.isArray(navigationTarget) ? navigationTarget : [navigationTarget]
    }
    return mapPlaces
  }, [isNavTab, navigationTarget, mapPlaces])

  const persistentMapSelected = useMemo(() => {
    if (isNavTab) {
      return Array.isArray(navigationTarget) ? null : navigationTarget
    }
    return selected
  }, [isNavTab, navigationTarget, selected])

  // Membuka halaman detail penuh (/place/:slug) dari popup marker atau menu lainnya
  const handleOpenDetail = useCallback(
    (slugOrPlace) => {
      const incomingSlug =
        typeof slugOrPlace === 'object' && slugOrPlace !== null
          ? slugOrPlace.slug
          : slugOrPlace
      const canonicalPlace = incomingSlug
        ? enrichedTourists.find((t) => t.slug === incomingSlug) ?? null
        : null
      const place =
        canonicalPlace ??
        (typeof slugOrPlace === 'object' && slugOrPlace !== null ? slugOrPlace : null)

      setFallbackTab(activeTab)
      setClickedPlace(place)
      setPreviewPlace(place)
      setSheetExpanded(false)
      const targetSlug = place?.slug ?? incomingSlug
      if (targetSlug) {
        addRecentlyViewed(targetSlug)
        navigate(`/place/${targetSlug}`)
      }
    },
    [activeTab, navigate, enrichedTourists, addRecentlyViewed],
  )

  // Klik hasil pencarian, list destinasi, atau marker di peta:
  // Zoom in ke titik lokasi & tampilkan pop up (JANGAN langsung pindah ke halaman detail wisata)
  const handleSelectOnMap = useCallback(
    (slugOrPlace) => {
      const incomingSlug =
        typeof slugOrPlace === 'object' && slugOrPlace !== null
          ? slugOrPlace.slug
          : slugOrPlace
      const canonicalPlace = incomingSlug
        ? enrichedTourists.find((t) => t.slug === incomingSlug) ?? null
        : null
      const place =
        canonicalPlace ??
        (typeof slugOrPlace === 'object' && slugOrPlace !== null ? slugOrPlace : null)

      if (!place) return

      // Buat referensi objek baru dengan timestamp agar trigger flyTo peta selalu aktif
      setPreviewPlace({ ...place, _selectedAt: Date.now() })
      setClickedPlace(place)
      setSheetExpanded(false)
      setFallbackTab('Explore')

      if (place.slug) {
        addRecentlyViewed(place.slug)
      }

      if (location.pathname !== '/') {
        navigate('/', { replace: true })
      }
    },
    [enrichedTourists, addRecentlyViewed, location.pathname, navigate],
  )

  // Alias handleSelect ke handleSelectOnMap untuk fleksibilitas
  const handleSelect = handleSelectOnMap

  // Buka halaman profil melalui router (/profile) agar riwayat & tombol kembali sinkron di semua perangkat
  const handleOpenProfile = useCallback(
    (target) => {
      if (!target) return
      setFallbackTab(activeTab)
      navigate('/profile', { state: { profileUser: target } })
    },
    [activeTab, navigate],
  )

  // Navigasi kembali aman: pakai history router (-1) bila tersedia, atau fallback ke Explore (/)
  const handleFallbackToExplore = useCallback(() => {
    setFallbackTab('Explore')
  }, [])
  const handleSafeBack = useSafeBack('/', handleFallbackToExplore)

  const handleDetailBack = useCallback(() => {
    if (selectedPlace) {
      setPreviewPlace((prev) => prev ?? selectedPlace)
    }
    handleSafeBack()
  }, [selectedPlace, handleSafeBack])

  // 1. WORKFLOW INTERAKSI NAVIGASI INTERNAL:
  const handleStartNavigation = useCallback(
    (place) => {
      setClickedPlace(null)
      setFallbackTab('Navigasi') // AUTO SWITCH TO NAVIGASI TAB
      setNavigationTarget(place)
      setSheetExpanded(false)
      navigate('/navigate')
    },
    [navigate],
  )

  // 5. WORKFLOW RUTE CUSTOM MULTI-TITIK:
  // Mulai navigasi langsung dengan array titik rute custom (Museum of Zoology -> Museum PETA)
  const handleStartCustomRoute = useCallback(
    (places) => {
      setClickedPlace(null)
      setFallbackTab('Navigasi') // AUTO SWITCH TO NAVIGASI TAB
      setNavigationTarget(places) // Array [museumZoologi, museumPeta]
      setSheetExpanded(false)
      navigate('/navigate')
    },
    [navigate],
  )

  // Listener global auto-logout ketika server merespons 401/403
  useEffect(() => {
    const handleAuthExpired = () => {
      clearAuthStorage()
      setIsLoggedIn(false)
      setCurrentUser(null)
      setNavigationTarget(null)
      setFallbackTab('Explore')
      setShowLoginModal(true)
      navigate('/')
    }

    window.addEventListener(AUTH_EXPIRED_EVENT, handleAuthExpired)
    return () => window.removeEventListener(AUTH_EXPIRED_EVENT, handleAuthExpired)
  }, [navigate])

  // Tangani pertukaran oauth_code Google OAuth & sinkronkan sesi user terautentikasi
  useEffect(() => {
    let isMounted = true
    const params = new URLSearchParams(window.location.search)
    const oauthCode = params.get('oauth_code')
    const authError = params.get('auth_error')

    if (oauthCode || authError || params.has('auth_provider')) {
      params.delete('oauth_code')
      params.delete('auth_error')
      params.delete('auth_provider')
      const newSearch = params.toString()
      const newUrl = window.location.pathname + (newSearch ? `?${newSearch}` : '')
      window.history.replaceState({}, document.title, newUrl)
    }

    if (authError) {
      console.error('Autentikasi Google gagal:', decodeURIComponent(authError))
      Promise.resolve().then(() => {
        if (isMounted) setShowLoginModal(true)
      })
    }

    if (oauthCode) {
      if (handledOAuthCode !== oauthCode) {
        handledOAuthCode = oauthCode
        inFlightOAuthExchange = apiFetch('/api/auth/google/exchange', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
          body: JSON.stringify({ code: oauthCode }),
        }).then(async (res) => {
          if (!res.ok) {
            throw new Error(`OAuth exchange failed (HTTP ${res.status})`)
          }
          return res.json()
        })
      }

      inFlightOAuthExchange
        .then((json) => {
          const token = json?.token || json?.data?.token
          if (json?.data && token) {
            const cleanUser = { ...json.data }
            delete cleanUser.token
            setAuthToken(token)
            setStoredUser(cleanUser)
            if (isMounted) {
              setCurrentUser(cleanUser)
              setIsLoggedIn(true)
              setShowLoginModal(false)
            }
          }
        })
        .catch((err) => {
          console.error('Gagal menukarkan oauth_code Google:', err)
          clearAuthStorage()
          if (isMounted) {
            setCurrentUser(null)
            setIsLoggedIn(false)
            setShowLoginModal(true)
          }
        })

      return () => {
        isMounted = false
      }
    }

    const existingToken = getAuthToken()
    if (existingToken) {
      apiFetch('/api/auth/current-user')
        .then((res) => (res.ok ? res.json() : null))
        .then((json) => {
          if (isMounted && json?.data) {
            setStoredUser(json.data)
            setCurrentUser(json.data)
            setIsLoggedIn(true)
          }
        })
        .catch(() => {})
    }

    return () => {
      isMounted = false
    }
  }, [])

  const handleLoginSuccess = useCallback((userData, authToken) => {
    const resolvedToken = authToken || userData?.token || getAuthToken()
    if (!userData || !resolvedToken) {
      clearAuthStorage()
      setIsLoggedIn(false)
      setCurrentUser(null)
      return
    }

    const cleanUser = { ...userData }
    delete cleanUser.token

    setAuthToken(resolvedToken)
    setStoredUser(cleanUser)
    setCurrentUser(cleanUser)
    setIsLoggedIn(true)
    setShowLoginModal(false)
  }, [])

  // 4. FUNGSI LOGOUT GLOBAL:
  // Cabut token Sanctum, bersihkan localStorage, reset state aktif, dan kembali ke Explore
  const handleLogout = useCallback(() => {
    if (getAuthToken()) {
      apiFetch('/api/auth/logout', { method: 'POST' }).catch(() => {})
    }
    clearAuthStorage()
    setIsLoggedIn(false)
    setCurrentUser(null)
    setNavigationTarget(null)
    setFallbackTab('Explore')
    navigate('/')
  }, [navigate])

  // Akhiri Perjalanan: hapus garis rute dari peta dan kembalikan activeTab ke 'Explore'
  const handleStopNavigation = useCallback(() => {
    setNavigationTarget(null)
    setFallbackTab('Explore')
    if (location.pathname !== '/') {
      navigate('/')
    }
  }, [location.pathname, navigate])

  const handleTabChange = useCallback(
    (tabName) => {
      setClickedPlace(null)
      setPreviewPlace(null)
      setMapHoveredPlaceId(null)
      setFallbackTab(tabName)
      const targetPath = TAB_TO_PATH[tabName] || '/'
      if (location.pathname !== targetPath) {
        navigate(targetPath)
      }
    },
    [location.pathname, navigate],
  )

  const handleExplorePopular = useCallback(() => {
    setCategory(ALL_CATEGORY)
    setQuery('')
    setRadiusKm(0)
    setExploreFilters((prev) => ({
      ...prev,
      minRating: 0,
      onlyFavorites: false,
      onlyPopular: true,
      sortOption: 'Terpopuler',
    }))
    setClickedPlace(null)
    setPreviewPlace(null)
    setFallbackTab('Explore')
    if (location.pathname !== '/') {
      navigate('/')
    }
  }, [location.pathname, navigate])

  const adminUrl = buildApiUrl('/admin')

  useEffect(() => {
    if (isAdminRoute) {
      window.location.replace(adminUrl)
    }
  }, [isAdminRoute, adminUrl])

  if (isAdminRoute) {
    return (
      <div className="apple-canopy-bg fixed inset-0 m-0 flex h-[100dvh] w-full flex-col items-center justify-center overflow-hidden px-6 text-center text-[#F5F2EB]">
        <div className="apple-glass-card mx-auto flex h-14 w-14 items-center justify-center rounded-2xl text-[#DFAA63]">
          <RefreshIcon className="h-6 w-6 animate-spin" />
        </div>
        <h1 className="mt-4 text-[19px] font-semibold tracking-tight text-[#F5F2EB]">
          {t('app.adminRedirectTitle')}
        </h1>
        <p className="mt-1.5 max-w-sm text-[13px] leading-relaxed text-[#F5F2EB]/70">
          {t('app.adminRedirectDesc')}{' '}
          <code className="rounded bg-black/40 px-1.5 py-0.5 font-mono text-[12px] tracking-wide text-[#DFAA63]">
            {adminUrl}
          </code>
        </p>
        <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
          <a
            href={adminUrl}
            className="apple-retro-cta inline-flex min-h-[44px] items-center justify-center rounded-xl px-6 text-[13px] font-semibold active:scale-[0.98]"
          >
            {t('app.openAdminPanel')}
          </a>
          <button
            type="button"
            onClick={() => navigate('/')}
            className="apple-glass-pill inline-flex min-h-[44px] items-center justify-center rounded-xl px-5 text-[13px] font-medium text-[#F5F2EB]/80 transition-colors hover:text-[#F5F2EB]"
          >
            {t('app.backToMap')}
          </button>
        </div>
      </div>
    )
  }

  const showBackendBanner = isBackendError && !isErrorBannerDismissed

  return (
    <main className="apple-canopy-bg fixed inset-0 m-0 flex h-[100dvh] w-full flex-col overflow-hidden p-0">
      <h1 className="sr-only">{t('app.srTitle')}</h1>

      {/* Banner Peringatan Melayang jika Backend Laravel Belum Dijalankan agar tinggi peta tetap 100dvh penuh */}
      {showBackendBanner && (
        <div
          className="fixed inset-x-0 top-0 z-[1100] animate-tab-enter"
          style={{ paddingTop: 'env(safe-area-inset-top, 0px)' }}
        >
          <aside
            role="alert"
            aria-live="polite"
            className="w-full border-b border-rose-400/35 bg-[#2a1216]/95 px-4 py-2.5 text-rose-100 shadow-lg backdrop-blur-md"
          >
            <div className="mx-auto flex max-w-md items-center justify-between gap-2.5">
              <div className="flex min-w-0 items-start gap-2.5">
                <span className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-rose-400/25 bg-rose-500/20 text-rose-200">
                  <AlertTriangleIcon className="h-4 w-4" />
                </span>
                <div className="min-w-0 text-left text-[12px] leading-snug">
                  <p className="font-semibold text-[#EBF0EB]">{t('app.serverDisconnected')}</p>
                  <p className="mt-0.5 text-rose-100/85">
                    {t('app.serverHintBefore')}<code className="rounded bg-black/35 px-1 font-mono text-[11px]">php artisan serve --port=8001</code>{t('app.serverHintAfter')}
                  </p>
                </div>
              </div>

              <div className="flex shrink-0 items-center gap-1.5">
                <button
                  type="button"
                  onClick={handleRetryBackend}
                  disabled={isRetryingBackend}
                  aria-label={t('app.retryConnectAria')}
                  className="relative inline-flex min-h-[38px] items-center gap-1.5 rounded-xl border border-[#EBF0EB]/20 bg-[#EBF0EB]/10 px-3 text-[12px] font-semibold text-[#EBF0EB] transition-colors duration-150 hover:bg-[#EBF0EB]/18 active:scale-[0.97] disabled:opacity-50 before:absolute before:-inset-1"
                >
                  <RefreshIcon className={`h-3.5 w-3.5 ${isRetryingBackend ? 'animate-spin' : ''}`} />
                  <span>{isRetryingBackend ? t('app.loadingShort') : t('app.retry')}</span>
                </button>
                <button
                  type="button"
                  onClick={() => setIsErrorBannerDismissed(true)}
                  aria-label={t('app.closeBannerAria')}
                  className="relative flex h-9 w-9 items-center justify-center rounded-xl border border-[#EBF0EB]/20 bg-[#EBF0EB]/10 text-[#EBF0EB] transition-colors duration-150 hover:bg-[#EBF0EB]/18 active:scale-[0.97] before:absolute before:-inset-1"
                >
                  <XIcon className="h-4 w-4" />
                </button>
              </div>
            </div>
          </aside>
        </div>
      )}

      {/* Kontainer Utama Full-Screen Edge-to-Edge */}
      <div className="relative m-0 h-[100dvh] min-h-0 w-full flex-1 overflow-hidden p-0">
        {/* Instance Peta MapLibre GL Persisten Tunggal: tetap hidup lintas tab tanpa reload WebGL */}
        {hasMountedMap && (
          <div
            id="persistent-map-shell"
            data-map-visible={isMapTab ? 'true' : 'false'}
            aria-hidden={!isMapTab}
            className={`absolute inset-0 m-0 h-[100dvh] w-full overflow-hidden p-0 transition-opacity duration-150 ${
              isMapTab
                ? 'z-0 opacity-100 pointer-events-auto'
                : 'invisible pointer-events-none z-0 opacity-0'
            }`}
          >
            <Suspense fallback={<MapSuspenseFallback />}>
              <MapView
                isVisible={isMapTab}
                places={persistentMapPlaces}
                allPlaces={enrichedTourists}
                selected={persistentMapSelected}
                onSelect={handleSelectOnMap}
                onOpenDetail={handleOpenDetail}
                onStartNavigation={handleStartNavigation}
                onMarkerHover={setMapHoveredPlaceId}
                onMapInteract={minimizeSheet}
                userPosition={userPosition}
                locationStatus={locationStatus}
                onRequestLocation={handleRequestLocation}
                navigationTarget={isNavTab ? navigationTarget : null}
                onStopNavigation={handleStopNavigation}
                isNavigationMode={isNavTab}
                onRegisterHoverHandler={handleRegisterMapHover}
                onViewportBoundsChange={handleViewportBoundsChange}
              />
            </Suspense>

            {activeTab === 'Explore' && !profileUser && !selectedPlace && (
              <SidebarContainer
                places={filtered}
                selected={selected}
                hoveredPlaceId={mapHoveredPlaceId}
                category={category}
                onCategoryChange={setCategory}
                query={query}
                onQueryChange={setQuery}
                radiusKm={radiusKm}
                onRadiusChange={setRadiusKm}
                exploreFilters={exploreFilters}
                onExploreFiltersChange={handleExploreFiltersChange}
                hasUserLocation={Boolean(userPosition)}
                onRequestLocation={handleRequestLocation}
                onSelect={handleSelectOnMap}
                onHoverPlace={handleHoverPlace}
                expanded={sheetExpanded}
                onExpandedChange={setSheetExpanded}
                isLoading={isLoadingTourists}
                isBackendError={isBackendError}
                isRetryingBackend={isRetryingBackend}
                onRetryBackend={handleRetryBackend}
                isFavorite={isFavorite}
                toggleFavorite={toggleFavorite}
              />
            )}
          </div>
        )}

        {/* Halaman Non-Peta (dimuat lazy via React.lazy & Suspense di atas instance peta persisten) */}
        {!isMapTab && (
          <div className="relative z-10 h-full min-h-0 w-full">
            {/* 3. TAMPILAN HALAMAN PROFIL (Akun Sendiri vs Orang Lain) */}
            {profileUser ? (
              <Suspense fallback={<PageSuspenseFallback />}>
                <ProfilePage
                  user={profileUser === 'self' && currentUser ? { isSelf: true, ...currentUser } : profileUser}
                  tourists={enrichedTourists}
                  favorites={favorites}
                  recentSlugs={recentSlugs}
                  onSelectPlace={handleSelect}
                  onBack={handleSafeBack}
                  onLogout={handleLogout}
                  onStartCustomRoute={handleStartCustomRoute}
                  onUpdateUser={(updatedUser) => {
                    setStoredUser(updatedUser)
                    setCurrentUser(updatedUser)
                  }}
                  currentUser={currentUser}
                  isLoggedIn={isLoggedIn}
                  onRequireLogin={() => setShowLoginModal(true)}
                />
              </Suspense>
            ) : selectedPlace ? (
              /* 1 & 2. Tampilkan Detail Wisata penuh jika selectedPlace tidak null */
              <Suspense fallback={<PageSuspenseFallback />}>
                <TouristDetailPage
                  key={selectedPlace.slug}
                  place={selectedPlace}
                  allPlaces={enrichedTourists}
                  onSelectPlace={handleOpenDetail}
                  onBack={handleDetailBack}
                  onStartNavigation={handleStartNavigation}
                  isFavorite={isFavorite}
                  toggleFavorite={toggleFavorite}
                />
              </Suspense>
            ) : (
              <>
                {/* Menu Untuk Anda: Halaman Rekomendasi "Untuk Anda" */}
                {activeTab === 'Untuk Anda' && (
                  <Suspense fallback={<PageSuspenseFallback />}>
                    <ForYouPage
                      tourists={enrichedTourists}
                      isLoading={isLoadingTourists}
                      isBackendError={isBackendError}
                      onRetryBackend={handleRetryBackend}
                      favorites={favorites}
                      toggleFavorite={toggleFavorite}
                      isFavorite={isFavorite}
                      recentSlugs={recentSlugs}
                      onSelectPlace={handleOpenDetail}
                      onStartNavigation={handleStartNavigation}
                      isLoggedIn={isLoggedIn}
                      currentUser={currentUser}
                      onRequireLogin={() => setShowLoginModal(true)}
                      onOpenProfile={handleOpenProfile}
                    />
                  </Suspense>
                )}

                {/* Menu Tersimpan: Halaman "Aktivitas Tersimpan" */}
                {(activeTab === 'Tersimpan' || activeTab === 'Aktivitas Tersimpan') && (
                  <Suspense fallback={<PageSuspenseFallback />}>
                    <SavedActivitiesPage
                      tourists={enrichedTourists}
                      isLoadingTourists={isLoadingTourists}
                      favorites={favorites}
                      recentSlugs={recentSlugs}
                      onSelectPlace={handleOpenDetail}
                      onShowOnMap={handleSelectOnMap}
                      onToggleFavorite={toggleFavorite}
                      onRemoveRecent={removeRecentlyViewed}
                      onExplorePopular={handleExplorePopular}
                      onStartCustomRoute={handleStartCustomRoute}
                      isLoggedIn={isLoggedIn}
                      currentUser={currentUser}
                      onRequireLogin={() => setShowLoginModal(true)}
                      onOpenProfile={handleOpenProfile}
                    />
                  </Suspense>
                )}

                {/* Menu Aktivitas: Halaman Utama Aktivitas & Komunitas */}
                {activeTab === 'Aktivitas' && (
                  <Suspense fallback={<PageSuspenseFallback />}>
                    <ActivitiesPage
                      tourists={enrichedTourists}
                      favorites={favorites}
                      onSelectPlace={handleOpenDetail}
                      onExploreDestinations={handleExplorePopular}
                      isLoggedIn={isLoggedIn}
                      currentUser={currentUser}
                      onRequireLogin={() => setShowLoginModal(true)}
                      onOpenProfile={handleOpenProfile}
                    />
                  </Suspense>
                )}
              </>
            )}
          </div>
        )}
      </div>

      {/* Banner Interaktif Ajakan Install Aplikasi bermaskot (dimuat lazy setelah jeda 3.5 detik) */}
      {pwaInstall.isVisible && (
        <Suspense fallback={null}>
          <MascotInstallBanner
            isVisible={pwaInstall.isVisible}
            isIosSafari={pwaInstall.isIosSafari}
            canNativePrompt={pwaInstall.canNativePrompt}
            liftAbovePeek={
              activeTab === 'Explore' && !sheetExpanded && !selectedPlace && !profileUser
            }
            onInstall={pwaInstall.triggerInstall}
            onDismiss={pwaInstall.dismiss}
          />
        </Suspense>
      )}

      {/* 4. Fixed Bottom Navigation Bar tetap kokoh di paling bawah */}
      <BottomNav
        activeTab={activeTab}
        setActiveTab={handleTabChange}
        onTabChange={handleTabChange}
      />

      {/* MODAL GLOBAL LOG IN PAGE OVERLAY */}
      {showLoginModal && (
        <Suspense fallback={null}>
          <LoginModal
            isOpen={showLoginModal}
            onClose={() => setShowLoginModal(false)}
            onLoginSuccess={handleLoginSuccess}
          />
        </Suspense>
      )}
    </main>
  )
}
