import { Suspense, lazy, memo, useCallback, useEffect, useMemo, useRef, useState } from 'react'
import GlassModal from '../ui/GlassModal'
import SafeImage from '../ui/SafeImage'
import SabahMascot from '../ui/SabahMascot'
import MascotWritingAnimation from '../ui/MascotWritingAnimation'
import ScrollToTopButton from '../ui/ScrollToTopButton'

const NotificationDrawer = lazy(() => import('../ui/NotificationDrawer'))
import {
  AlertTriangleIcon,
  BellIcon,
  CameraIcon,
  CompassIcon,
  MapPinIcon,
  PlusIcon,
  RefreshIcon,
  UserIcon,
} from '../ui/VectorIcons'
import { apiFetch } from '../../utils/api'
import { compressImage } from '../../utils/imageCompressor'
import { pushAppNotification } from '../../utils/notifications'
import {
  DEFAULT_AVATAR_PLACEHOLDER,
  DEFAULT_IMAGE_PLACEHOLDER,
} from '../../utils/imageHelper'
import { usePreferences } from '../../utils/preferences'

function ActivitiesPage({
  tourists = [],
  favorites = [],
  onSelectPlace,
  onExploreDestinations,
  isLoggedIn = false,
  currentUser = null,
  onRequireLogin,
  onOpenProfile,
}) {
  const { language, t, tDynamic } = usePreferences()
  const [subTab, setSubTab] = useState('Kamu')
  const [showNotificationDrawer, setShowNotificationDrawer] = useState(false)
  const [reloadTick, setReloadTick] = useState(0)

  const [myActivities, setMyActivities] = useState([])
  const [communityActivities, setCommunityActivities] = useState([])
  const [loadedKey, setLoadedKey] = useState('')
  const [hasError, setHasError] = useState(false)

  // Editorial posts managed by Admin (strictly status = 'published')
  const [editorialState, setEditorialState] = useState({
    loadedTick: -1,
    items: [],
    hasError: false,
  })
  const [editorialCategory, setEditorialCategory] = useState('all')
  const [selectedEditorialPost, setSelectedEditorialPost] = useState(null)

  const [showPostModal, setShowPostModal] = useState(false)
  const [postCaption, setPostCaption] = useState('')
  const [postLocation, setPostLocation] = useState('')
  const [uploadedImagePreview, setUploadedImagePreview] = useState(null)
  const [selectedImageFile, setSelectedImageFile] = useState(null)
  const [isPosting, setIsPosting] = useState(false)
  const [postToDelete, setPostToDelete] = useState(null)
  const [isDeleting, setIsDeleting] = useState(false)

  const fileInputRef = useRef(null)
  const scrollContainerRef = useRef(null)
  const requestKey = `${isLoggedIn}|${currentUser?.id || ''}|${currentUser?.name || ''}|${reloadTick}`
  const isLoading = loadedKey !== requestKey

  // Fetch daftar postingan aktivitas dari API database
  useEffect(() => {
    let isMounted = true

    apiFetch('/api/activities')
      .then((res) => {
        if (!res.ok) throw new Error('Network error')
        return res.json()
      })
      .then((json) => {
        if (!isMounted) return
        if (Array.isArray(json?.data) && json.data.length > 0) {
          const mapPost = (item) => {
            const isMine = Boolean(
              currentUser &&
                (item.user_id && currentUser.id
                  ? Number(item.user_id) === Number(currentUser.id)
                  : item.user_name && currentUser.name && item.user_name === currentUser.name),
            )
            return {
              id: item.id,
              userId: item.user_id,
              userName: item.user_name,
              userAvatar: item.user_avatar,
              date: item.date,
              image: item.image,
              title: item.title,
              location: item.location,
              isOtherUser: !isMine,
            }
          }

          const allMapped = json.data.map(mapPost)

          if (isLoggedIn) {
            setMyActivities(allMapped.filter((p) => !p.isOtherUser))
          } else {
            setMyActivities([])
          }

          setCommunityActivities(allMapped)
        } else {
          setMyActivities([])
          setCommunityActivities([])
        }
        setHasError(false)
      })
      .catch((err) => {
        console.warn('Gagal memuat aktivitas dari database:', err)
        if (isMounted) {
          setHasError(true)
          setMyActivities([])
          setCommunityActivities([])
        }
      })
      .finally(() => {
        if (isMounted) {
          setLoadedKey(requestKey)
        }
      })

    return () => {
      isMounted = false
    }
  }, [requestKey, isLoggedIn, currentUser])

  // Fetch daftar postingan editorial berstatus published dari Admin
  useEffect(() => {
    let isMounted = true

    apiFetch('/api/posts?per_page=30')
      .then((res) => {
        if (!res.ok) throw new Error(`HTTP ${res.status}`)
        return res.json()
      })
      .then((json) => {
        if (!isMounted) return
        const items = Array.isArray(json?.data) ? json.data : []
        setEditorialState({
          loadedTick: reloadTick,
          items,
          hasError: false,
        })
      })
      .catch((err) => {
        console.warn('Gagal memuat postingan artikel:', err)
        if (!isMounted) return
        setEditorialState({
          loadedTick: reloadTick,
          items: [],
          hasError: true,
        })
      })

    return () => {
      isMounted = false
    }
  }, [reloadTick])

  const isEditorialLoading = editorialState.loadedTick !== reloadTick
  const filteredEditorialPosts = useMemo(() => {
    if (editorialCategory === 'all') return editorialState.items
    return editorialState.items.filter((item) => item.category === editorialCategory)
  }, [editorialState.items, editorialCategory])

  const editorialCategories = useMemo(
    () => [
      { key: 'all', label: t('posts.catAll') },
      { key: 'berita', label: t('posts.catBerita') },
      { key: 'event', label: t('posts.catEvent') },
      { key: 'ulasan', label: t('posts.catUlasan') },
      { key: 'tips', label: t('posts.catTips') },
    ],
    [t],
  )

  const getPostCategoryLabel = (cat) => {
    if (cat === 'berita') return t('posts.catBerita')
    if (cat === 'event') return t('posts.catEvent')
    if (cat === 'ulasan') return t('posts.catUlasan')
    if (cat === 'tips') return t('posts.catTips')
    return cat || ''
  }

  const handleOpenLinkedSpot = (spotRef) => {
    if (!spotRef || !onSelectPlace) return
    const matched = tourists.find(
      (item) =>
        (spotRef.id && Number(item.id) === Number(spotRef.id)) ||
        (spotRef.slug && item.slug === spotRef.slug),
    )
    setSelectedEditorialPost(null)
    onSelectPlace(matched || spotRef)
  }

  const handleClosePostModal = useCallback(() => {
    setUploadedImagePreview(null)
    setSelectedImageFile(null)
    setPostCaption('')
    setPostLocation('')
    setShowPostModal(false)
  }, [])

  const currentFeed = subTab === 'Kamu' ? myActivities : communityActivities

  const confirmDeletePost = async () => {
    if (!postToDelete) return
    const id = postToDelete
    const prevMy = myActivities
    const prevCommunity = communityActivities
    setIsDeleting(true)

    setMyActivities((prev) => prev.filter((p) => p.id !== id))
    setCommunityActivities((prev) => prev.filter((p) => p.id !== id))
    setPostToDelete(null)

    try {
      const res = await apiFetch(`/api/activities/${id}`, {
        method: 'DELETE',
      })
      if (!res.ok) {
        throw new Error(`HTTP ${res.status}`)
      }
      pushAppNotification({
        type: 'success',
        title: t('activities.notifDeletedTitle'),
        desc: t('activities.notifDeletedDesc'),
      })
    } catch (err) {
      console.warn('Gagal menghapus postingan:', err)
      setMyActivities(prevMy)
      setCommunityActivities(prevCommunity)
    } finally {
      setIsDeleting(false)
    }
  }

  const handleCreatePostClick = () => {
    if (!isLoggedIn) {
      if (onRequireLogin) onRequireLogin()
    } else {
      setShowPostModal(true)
    }
  }

  const handlePhotoFileChange = (e) => {
    const file = e.target.files?.[0]
    if (!file) return
    setSelectedImageFile(file)
    const previewUrl = URL.createObjectURL(file)
    setUploadedImagePreview(previewUrl)
  }

  const handlePostSubmit = async (e) => {
    e.preventDefault()
    e.stopPropagation()

    const titleText = postCaption.trim()
    const locText = postLocation.trim()
    const tempLocalPreview = uploadedImagePreview || null

    if (!titleText || !locText) return

    setIsPosting(true)

    const tempId = `post-${Date.now()}`
    const todayFormatted = new Intl.DateTimeFormat(language === 'en' ? 'en-US' : 'id-ID', {
      day: 'numeric',
      month: 'long',
      year: 'numeric',
    }).format(new Date())

    const optimisticPost = {
      id: tempId,
      userId: currentUser?.id,
      userName: currentUser?.name || t('common.defaultUser'),
      userAvatar: currentUser?.avatar || '',
      date: todayFormatted,
      image: tempLocalPreview,
      title: titleText,
      location: locText,
      isOtherUser: false,
    }

    const prevMy = myActivities
    const prevCommunity = communityActivities
    setMyActivities((prev) => [optimisticPost, ...prev])
    setCommunityActivities((prev) => [optimisticPost, ...prev])
    setShowPostModal(false)

    try {
      const formData = new FormData()
      formData.append('title', titleText)
      formData.append('location', locText)
      formData.append('date', todayFormatted)

      if (selectedImageFile) {
        const compressed = await compressImage(selectedImageFile, {
          maxWidth: 1280,
          maxHeight: 1280,
          quality: 0.82,
        })
        formData.append('image', compressed)
      }

      const res = await apiFetch('/api/activities', {
        method: 'POST',
        body: formData,
      })

      if (!res.ok) {
        throw new Error(`HTTP ${res.status}`)
      }

      const json = await res.json()
      if (json?.data) {
        const savedPost = {
          id: json.data.id || tempId,
          userId: json.data.user_id || currentUser?.id,
          userName: json.data.user_name || json.data.userName,
          userAvatar: json.data.user_avatar || json.data.userAvatar,
          date: json.data.date || todayFormatted,
          image: json.data.image,
          title: json.data.title,
          location: json.data.location,
          isOtherUser: false,
        }
        setMyActivities((prev) => prev.map((p) => (p.id === tempId ? savedPost : p)))
        setCommunityActivities((prev) => prev.map((p) => (p.id === tempId ? savedPost : p)))
      }
      pushAppNotification({
        type: 'social',
        title: t('activities.notifPostedTitle'),
        desc: t('activities.notifPostedDesc', { title: titleText, location: locText }),
      })
    } catch (err) {
      console.warn('Gagal menyimpan postingan aktivitas ke server:', err)
      setMyActivities(prevMy)
      setCommunityActivities(prevCommunity)
    } finally {
      setIsPosting(false)
      setPostCaption('')
      setPostLocation('')
      setUploadedImagePreview(null)
      setSelectedImageFile(null)
    }
  }

  const handleOpenAuthorProfile = (post) => {
    if (!onOpenProfile) return
    const isOwnPost = Boolean(
      currentUser &&
        (post.userId && currentUser.id
          ? Number(post.userId) === Number(currentUser.id)
          : post.userName === currentUser.name),
    )
    if (isOwnPost) {
      onOpenProfile('self')
    } else {
      onOpenProfile({
        isSelf: false,
        id: post.userId,
        name: post.userName,
        avatar: post.userAvatar,
      })
    }
  }

  const handleTabKeyDown = (e) => {
    const order = ['Kamu', 'Komunitas', 'Artikel']
    const idx = order.indexOf(subTab)
    if (e.key === 'ArrowRight') {
      e.preventDefault()
      setSubTab(order[(idx + 1) % order.length])
    } else if (e.key === 'ArrowLeft') {
      e.preventDefault()
      setSubTab(order[(idx - 1 + order.length) % order.length])
    } else if (e.key === 'Home') {
      e.preventDefault()
      setSubTab('Kamu')
    } else if (e.key === 'End') {
      e.preventDefault()
      setSubTab('Artikel')
    }
  }

  return (
    <div className="relative h-full min-h-0 w-full">
      <div
        ref={scrollContainerRef}
        id="activities-scroll-container"
        style={{ paddingBottom: 'calc(env(safe-area-inset-bottom, 0px) + 116px)' }}
        className="apple-canopy-bg animate-tab-enter relative h-full min-h-0 w-full overflow-x-hidden overflow-y-auto overscroll-contain will-change-transform transform-gpu text-[#EBF0EB]"
      >
      <div className="mx-auto w-full max-w-6xl px-4 pt-6 sm:px-6 lg:px-8">
        {/* Header: Judul & Aksi Notifikasi/Profil + Subjudul Penuh */}
        <header className="flex flex-col gap-1.5">
          <div className="flex items-center justify-between gap-3">
            <h1 className="text-[26px] font-semibold tracking-tight text-[#F5F2EB] sm:text-[30px]">
              {t('activities.title')}
            </h1>

            <div className="flex shrink-0 items-center gap-2">
              <button
                type="button"
                id="btn-notifikasi-aktivitas"
                onClick={() => setShowNotificationDrawer(true)}
                title={t('activities.notifTitle')}
                aria-label={t('activities.notifAria')}
                className="apple-glass-pill relative flex h-11 w-11 items-center justify-center rounded-full text-[#EBF0EB] transition-all duration-150 hover:bg-white/[0.14] active:scale-[0.97]"
              >
                <BellIcon className="h-[18px] w-[18px]" />
              </button>

              <button
                type="button"
                id="btn-profile-aktivitas"
                onClick={() => {
                  if (!isLoggedIn) {
                    if (onRequireLogin) onRequireLogin()
                  } else if (onOpenProfile) {
                    onOpenProfile('self')
                  }
                }}
                aria-label={isLoggedIn ? t('foryou.openProfileAria') : t('foryou.signInAria')}
                className="apple-glass-pill relative flex h-11 w-11 items-center justify-center rounded-full text-[#EBF0EB] shadow-sm transition-all duration-150 hover:bg-white/[0.14] active:scale-[0.97]"
              >
                <span className="flex h-full w-full items-center justify-center overflow-hidden rounded-full">
                  {isLoggedIn ? (
                    <SafeImage
                      src={currentUser?.avatar}
                      fallback={DEFAULT_AVATAR_PLACEHOLDER}
                      alt={currentUser?.name || t('saved.profileAria')}
                      className="h-full w-full object-cover"
                    />
                  ) : (
                    <UserIcon className="h-[18px] w-[18px]" />
                  )}
                </span>
              </button>
            </div>
          </div>

          <p className="text-[13px] leading-relaxed text-white/60">
            {t('activities.subtitle')}
          </p>
        </header>

        {/* Baris Kontrol: Compact Tab Switcher sejajar dengan Tombol Post */}
        <div className="mt-4 flex flex-wrap items-center justify-between gap-2.5 sm:gap-3">
          <div
            role="tablist"
            aria-label={t('activities.filterAria')}
            onKeyDown={handleTabKeyDown}
            className="apple-glass-pill relative inline-grid h-10 w-full max-w-[356px] grid-cols-3 items-center rounded-full p-1 sm:w-fit"
          >
            <span
              aria-hidden="true"
              className="pointer-events-none absolute inset-y-1 left-1 w-[calc(33.333%-0.17rem)] rounded-full bg-white/[0.16] shadow-[inset_0_1px_0_rgba(255,255,255,0.2)] transition-transform duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] motion-reduce:transition-none"
              style={{
                transform:
                  subTab === 'Komunitas'
                    ? 'translate3d(100%, 0, 0)'
                    : subTab === 'Artikel'
                      ? 'translate3d(200%, 0, 0)'
                      : 'translate3d(0, 0, 0)',
              }}
            />

            <button
              type="button"
              role="tab"
              id="subtab-kamu"
              onClick={() => setSubTab('Kamu')}
              aria-selected={subTab === 'Kamu'}
              aria-controls="feed-list-container"
              className={`relative z-10 flex h-8 items-center justify-center whitespace-nowrap rounded-full px-3 text-xs font-medium transition-colors duration-150 before:absolute before:-inset-y-1.5 before:inset-x-0 ${
                subTab === 'Kamu'
                  ? 'text-[#EBF0EB]'
                  : 'text-white/65 hover:text-[#EBF0EB]'
              }`}
            >
              {t('activities.tabYou')}
            </button>

            <button
              type="button"
              role="tab"
              id="subtab-komunitas"
              onClick={() => setSubTab('Komunitas')}
              aria-selected={subTab === 'Komunitas'}
              aria-controls="feed-list-container"
              className={`relative z-10 flex h-8 items-center justify-center whitespace-nowrap rounded-full px-3 text-xs font-medium transition-colors duration-150 before:absolute before:-inset-y-1.5 before:inset-x-0 ${
                subTab === 'Komunitas'
                  ? 'text-[#EBF0EB]'
                  : 'text-[#C8D3C8] hover:text-[#EBF0EB]'
              }`}
            >
              {t('activities.tabCommunity')}
            </button>

            <button
              type="button"
              role="tab"
              id="subtab-artikel"
              onClick={() => setSubTab('Artikel')}
              aria-selected={subTab === 'Artikel'}
              aria-controls="feed-list-container"
              className={`relative z-10 flex h-8 items-center justify-center whitespace-nowrap rounded-full px-3 text-xs font-medium transition-colors duration-150 before:absolute before:-inset-y-1.5 before:inset-x-0 ${
                subTab === 'Artikel'
                  ? 'text-[#EBF0EB]'
                  : 'text-[#C8D3C8] hover:text-[#EBF0EB]'
              }`}
            >
              {t('activities.tabPosts')}
            </button>
          </div>

          <button
            type="button"
            id="btn-tambah-foto-aktivitas"
            onClick={handleCreatePostClick}
            title={t('activities.postBtnTitle')}
            aria-label={t('activities.postBtnAria')}
            className="apple-glass-pill relative inline-flex h-10 min-w-[44px] shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full px-4 text-xs font-semibold text-[#EBF0EB] transition-all duration-150 hover:bg-white/[0.14] active:scale-[0.98]"
          >
            <PlusIcon className="h-3.5 w-3.5 text-[#E2D7B5]" aria-hidden="true" />
            <span>{t('activities.postBtn')}</span>
          </button>
        </div>

        {/* Feed Section */}
        <section
          id="feed-list-container"
          aria-label={t('activities.title')}
          className="mt-5"
        >
          {subTab === 'Artikel' ? (
            <div key="tab-artikel" className="animate-tab-enter space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2.5">
                <h2 className="text-[14px] font-semibold tracking-tight text-[#F5F2EB]/65">
                  <span className="font-mono tabular-nums tracking-wide text-[#F5F2EB]">
                    {filteredEditorialPosts.length}
                  </span>{' '}
                  {t('posts.countSuffix')}
                </h2>

                <div
                  role="group"
                  aria-label={t('posts.sectionTitle')}
                  className="no-scrollbar flex max-w-full items-center gap-1.5 overflow-x-auto pb-0.5"
                >
                  {editorialCategories.map((cat) => {
                    const active = editorialCategory === cat.key
                    return (
                      <button
                        key={cat.key}
                        type="button"
                        onClick={() => setEditorialCategory(cat.key)}
                        aria-pressed={active}
                        className={`min-h-[38px] shrink-0 rounded-full border px-3.5 py-1.5 text-[12px] font-semibold transition-colors ${
                          active
                            ? 'border-[#8FB596]/50 bg-[#8FB596]/20 text-[#F5F2EB]'
                            : 'border-white/[0.1] bg-white/[0.04] text-[#C8D3C8] hover:bg-white/[0.09] hover:text-[#F5F2EB]'
                        }`}
                      >
                        {cat.label}
                      </button>
                    )
                  })}
                </div>
              </div>

              {isEditorialLoading && editorialState.items.length === 0 ? (
                <div className="grid grid-cols-1 gap-5 md:grid-cols-2 lg:grid-cols-3" aria-live="polite">
                  {[1, 2, 3].map((sk) => (
                    <div key={sk} className="apple-glass-card overflow-hidden rounded-2xl p-4">
                      <div className="aspect-[16/9] w-full rounded-xl bg-white/[0.06]" />
                      <div className="mt-3 h-4 w-3/4 rounded bg-white/[0.08]" />
                      <div className="mt-2 h-3 w-full rounded bg-white/[0.05]" />
                    </div>
                  ))}
                </div>
              ) : editorialState.hasError && editorialState.items.length === 0 ? (
                <div className="rounded-2xl border border-rose-400/25 bg-[#2a1216]/90 p-6 text-center">
                  <p className="text-[15px] font-semibold text-[#EBF0EB]">
                    {t('posts.loadErrorTitle')}
                  </p>
                  <p className="mt-1 text-[12.5px] text-rose-100/85">
                    {t('posts.loadErrorDesc')}
                  </p>
                  <button
                    type="button"
                    onClick={() => setReloadTick((prev) => prev + 1)}
                    className="mt-4 inline-flex min-h-[44px] items-center gap-2 rounded-xl border border-white/[0.2] bg-white/[0.1] px-4 text-[12.5px] font-semibold text-[#EBF0EB] transition-colors hover:bg-white/[0.18]"
                  >
                    <RefreshIcon className="h-3.5 w-3.5" />
                    <span>{t('common.reload')}</span>
                  </button>
                </div>
              ) : filteredEditorialPosts.length === 0 ? (
                <div
                  id="editorial-posts-empty"
                  className="apple-glass-card flex flex-col items-center rounded-3xl px-6 py-10 text-center sm:px-8 sm:py-12"
                >
                  <MascotWritingAnimation size={164} className="mb-3" />
                  <h3 className="text-[17px] font-bold tracking-tight text-[#F5F2EB] sm:text-[18px]">
                    {t('posts.emptyTitle')}
                  </h3>
                  <p className="mx-auto mt-1.5 max-w-md text-[13px] leading-relaxed text-[#C8D3C8]">
                    {t('posts.emptyDesc')}
                  </p>
                  <div className="mt-6 flex w-full max-w-md flex-wrap items-center justify-center gap-2.5">
                    <button
                      type="button"
                      id="btn-empty-posts-write"
                      onClick={handleCreatePostClick}
                      className="apple-retro-cta inline-flex min-h-[44px] items-center justify-center gap-2 rounded-xl px-5 py-2.5 text-[13px] font-semibold active:scale-[0.98]"
                    >
                      <PlusIcon className="h-4 w-4 shrink-0" aria-hidden="true" />
                      <span>{t('posts.emptyWriteCta')}</span>
                    </button>

                    {onExploreDestinations && (
                      <button
                        type="button"
                        id="btn-empty-posts-explore"
                        onClick={onExploreDestinations}
                        className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-xl border border-[#86efac]/25 bg-[#1B271D]/85 px-5 py-2.5 text-[13px] font-semibold text-[#EBF0EB] transition-colors hover:border-[#86efac]/45 hover:bg-[#233326] active:scale-[0.98]"
                      >
                        <CompassIcon className="h-4 w-4 shrink-0 text-[#86efac]" aria-hidden="true" />
                        <span>{t('posts.emptyExploreCta')}</span>
                      </button>
                    )}
                  </div>
                </div>
              ) : (
                <div
                  id="editorial-posts-grid"
                  className="grid grid-cols-1 gap-5 md:grid-cols-2 lg:grid-cols-3"
                >
                  {filteredEditorialPosts.map((article) => (
                    <article
                      key={article.id}
                      data-editorial-post-id={article.id}
                      className="apple-glass-card apple-glass-card-hover group flex h-full min-w-0 flex-col overflow-hidden rounded-2xl text-left"
                    >
                      {article.image_path && (
                        <div className="relative aspect-[16/9] w-full overflow-hidden border-b border-white/[0.08] bg-[#1B261B]">
                          <SafeImage
                            src={article.image_path}
                            fallback={DEFAULT_IMAGE_PLACEHOLDER}
                            alt={article.title}
                            className="h-full w-full object-cover object-center transition-transform duration-300 group-hover:scale-[1.03]"
                            loading="lazy"
                            decoding="async"
                          />
                        </div>
                      )}

                      <div className="flex flex-1 flex-col p-4">
                        <div className="flex flex-wrap items-center gap-2 text-[11px]">
                          <span className="rounded-full border border-[#8FB596]/35 bg-[#8FB596]/15 px-2.5 py-0.5 font-semibold text-[#A3C4A8]">
                            {getPostCategoryLabel(article.category)}
                          </span>
                          {article.date_label && (
                            <span className="font-mono tabular-nums text-[#F5F2EB]/55">
                              {article.date_label}
                            </span>
                          )}
                        </div>

                        <h3 className="mt-2.5 line-clamp-2 text-[15px] font-bold leading-snug text-[#F5F2EB] transition-colors group-hover:text-[#E2D7B5]">
                          {article.title}
                        </h3>

                        <p className="mt-1.5 line-clamp-3 text-[12.5px] leading-relaxed text-[#C8D3C8]">
                          {article.excerpt || article.content}
                        </p>

                        <div className="mt-auto flex flex-wrap items-center justify-between gap-2 pt-4">
                          {article.tourist_spot ? (
                            <button
                              type="button"
                              onClick={() => handleOpenLinkedSpot(article.tourist_spot)}
                              className="inline-flex max-w-[68%] items-center gap-1.5 rounded-lg border border-[#E2D7B5]/20 bg-white/[0.05] px-2.5 py-1.5 text-[11.5px] font-medium text-[#E2D7B5] transition-colors hover:bg-white/[0.12]"
                            >
                              <MapPinIcon className="h-3.5 w-3.5 shrink-0" />
                              <span className="truncate">{article.tourist_spot.name}</span>
                            </button>
                          ) : (
                            <span className="text-[11.5px] text-[#F5F2EB]/50">
                              {article.author?.name || 'Sabah Bogor'}
                            </span>
                          )}

                          <button
                            type="button"
                            onClick={() => setSelectedEditorialPost(article)}
                            className="inline-flex min-h-[36px] items-center rounded-lg px-2.5 py-1 text-[12px] font-semibold text-[#8FB596] transition-colors hover:bg-[#8FB596]/12 hover:text-[#F5F2EB]"
                          >
                            {t('posts.readMore')} →
                          </button>
                        </div>
                      </div>
                    </article>
                  ))}
                </div>
              )}
            </div>
          ) : subTab === 'Kamu' && !isLoggedIn ? (
            <div
              key="empty-kamu"
              className="apple-glass-card animate-tab-enter rounded-3xl px-6 py-12 text-center"
            >
              <SabahMascot
                size="md"
                animate
                className="mx-auto mb-4 drop-shadow-[0_12px_24px_rgba(0,0,0,0.38)]"
              />
              <h2 className="text-[18px] font-semibold tracking-tight text-[#EBF0EB]">
                {t('activities.guestTitle')}
              </h2>
              <p className="mx-auto mt-1.5 max-w-md text-[13px] leading-relaxed text-white/65">
                {t('activities.guestDesc')}
              </p>
              <button
                type="button"
                onClick={onRequireLogin}
                className="apple-retro-cta mt-6 inline-flex min-h-[44px] items-center justify-center rounded-xl px-6 py-2.5 text-[13px] font-semibold active:scale-[0.98]"
              >
                {t('foryou.guestCta')}
              </button>
            </div>
          ) : isLoading && currentFeed.length === 0 ? (
            <div
              className="grid grid-cols-1 gap-5 md:grid-cols-2 lg:grid-cols-3"
              aria-live="polite"
            >
              {[1, 2, 3].map((skeleton) => (
                <div
                  key={skeleton}
                  className="apple-glass-card overflow-hidden rounded-2xl p-4"
                >
                  <div className="mb-3 flex items-center gap-3">
                    <div className="h-9 w-9 rounded-full bg-white/[0.08]" />
                    <div className="h-3.5 w-32 rounded bg-white/[0.08]" />
                  </div>
                  <div className="aspect-[16/10] w-full rounded-xl bg-white/[0.04]" />
                  <div className="mt-3 h-4 w-3/4 rounded bg-white/[0.08]" />
                </div>
              ))}
            </div>
          ) : hasError && currentFeed.length === 0 ? (
            <div className="rounded-2xl border border-rose-400/25 bg-[#2a1216]/90 p-6 text-center">
              <p className="text-[15px] font-semibold text-[#EBF0EB]">
                {t('activities.loadErrorTitle')}
              </p>
              <p className="mt-1 text-[12.5px] text-rose-100/85">
                {t('activities.loadErrorDesc')}
              </p>
              <button
                type="button"
                onClick={() => setReloadTick((prev) => prev + 1)}
                className="mt-4 inline-flex min-h-[44px] items-center gap-2 rounded-xl border border-white/[0.2] bg-white/[0.1] px-4 text-[12.5px] font-semibold text-[#EBF0EB] transition-colors hover:bg-white/[0.18]"
              >
                <RefreshIcon className="h-3.5 w-3.5" />
                <span>{t('common.reload')}</span>
              </button>
            </div>
          ) : (
            <div key={subTab} className="animate-tab-enter">
              <h2 className="mb-4 text-[14px] font-semibold tracking-tight text-[#F5F2EB]/65">
                {subTab === 'Kamu' ? (
                  <>
                    <span className="font-mono tabular-nums tracking-wide text-[#F5F2EB]">{myActivities.length}</span>{' '}
                    {t('activities.myCountSuffix')}
                  </>
                ) : (
                  <>
                    <span className="font-mono tabular-nums tracking-wide text-[#F5F2EB]">{communityActivities.length}</span>{' '}
                    {t('activities.communityCountSuffix')}
                  </>
                )}
              </h2>

              {currentFeed.length === 0 ? (
                <div
                  id="activities-feed-empty"
                  className="apple-glass-card flex flex-col items-center justify-center rounded-3xl px-6 py-12 text-center sm:px-8"
                >
                  <div className="mb-4 flex justify-center">
                    <SabahMascot
                      variant={subTab === 'Kamu' ? 'confused' : 'taking-photo'}
                      size="lg"
                      animate
                      className="sabah-mascot-float drop-shadow-[0_14px_28px_rgba(0,0,0,0.42)]"
                    />
                  </div>
                  <h3 className="text-[17px] font-bold tracking-tight text-[#F5F2EB] sm:text-[18px]">
                    {subTab === 'Kamu'
                      ? t('activities.emptyYouTitle')
                      : t('activities.emptyCommunityTitle')}
                  </h3>
                  <p className="mx-auto mt-1.5 max-w-md text-[13px] leading-relaxed text-[#C8D3C8]">
                    {subTab === 'Kamu'
                      ? t('activities.emptyYouDesc')
                      : t('activities.emptyCommunityDesc')}
                  </p>
                  <button
                    type="button"
                    id="btn-empty-activities-post"
                    onClick={handleCreatePostClick}
                    className="apple-retro-cta mt-6 inline-flex min-h-[44px] items-center justify-center gap-2 rounded-xl px-5 py-2.5 text-[13px] font-semibold active:scale-[0.98]"
                  >
                    <CameraIcon className="h-4 w-4 shrink-0" aria-hidden="true" />
                    <span>{t('activities.shareFirstPhoto')}</span>
                  </button>
                </div>
              ) : (
                <div className="grid grid-cols-1 gap-5 md:grid-cols-2 lg:grid-cols-3">
                  {currentFeed.map((post) => {
                    const canDelete =
                      !post.isOtherUser ||
                      (currentUser &&
                        ((post.userId && Number(post.userId) === Number(currentUser.id)) ||
                          post.userName === currentUser.name))

                    return (
                      <article
                        key={post.id}
                        className="apple-glass-card apple-glass-card-hover group flex h-full min-w-0 flex-col rounded-2xl p-3.5 text-left sm:p-4"
                      >
                        {/* Header Post: Author, Date, and Delete Button */}
                        <div className="mb-3 flex items-center justify-between gap-2">
                          <button
                            type="button"
                            onClick={() => handleOpenAuthorProfile(post)}
                            title={t('activities.viewProfileTitle', { name: post.userName })}
                            className="flex min-w-0 items-center gap-2.5 rounded-xl py-0.5 pr-1 text-left transition-opacity duration-150 hover:opacity-90 active:scale-[0.98]"
                          >
                            <SafeImage
                              src={post.userAvatar}
                              fallback={DEFAULT_AVATAR_PLACEHOLDER}
                              alt={post.userName}
                              className="h-9 w-9 shrink-0 rounded-full border border-white/[0.2] object-cover shadow-sm"
                              loading="lazy"
                              decoding="async"
                            />
                            <span className="min-w-0 flex-1">
                              <span className="flex items-center gap-1.5 text-[13px] font-semibold leading-tight text-[#EBF0EB]">
                                <span className="truncate group-hover:underline">{post.userName}</span>
                                {post.isOtherUser && (
                                  <span className="shrink-0 text-[11px] font-medium text-[#E2D7B5]">
                                    {t('activities.viewProfileTag')}
                                  </span>
                                )}
                              </span>
                              <span className="mt-0.5 block truncate font-mono text-[11px] leading-tight tabular-nums tracking-wide text-[#F5F2EB]/55">
                                {tDynamic(post.date)}
                              </span>
                            </span>
                          </button>

                          {canDelete && (
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation()
                                setPostToDelete(post.id)
                              }}
                              title={t('activities.deleteMyTitle')}
                              aria-label={t('activities.deleteMyAria')}
                              className="relative flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-[#C8D3C8] transition-colors hover:bg-white/[0.08] hover:text-rose-300 active:scale-95 before:absolute before:-inset-1"
                            >
                              <svg
                                width="15"
                                height="15"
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
                                <line x1="10" y1="11" x2="10" y2="17" />
                                <line x1="14" y1="11" x2="14" y2="17" />
                              </svg>
                            </button>
                          )}
                        </div>

                        {/* Gambar Postingan */}
                        <div className="relative aspect-[16/10] w-full overflow-hidden rounded-xl border border-white/[0.1] bg-[#1B261B]">
                          <SafeImage
                            src={post.image}
                            fallback={DEFAULT_IMAGE_PLACEHOLDER}
                            alt={post.title}
                            className="h-full w-full object-cover object-center transition-transform duration-300 group-hover:scale-[1.02]"
                            loading="lazy"
                            decoding="async"
                          />
                        </div>

                        {/* Konten Keterangan */}
                        <div className="mt-3 flex flex-1 flex-col">
                          <h3 className="line-clamp-2 text-[14px] font-bold leading-snug text-[#EBF0EB] transition-colors group-hover:text-[#E2D7B5]">
                            {post.title}
                          </h3>
                          <p className="mt-auto flex items-center gap-1.5 pt-2 text-[12px] text-[#C8D3C8]">
                            <MapPinIcon className="h-3.5 w-3.5 shrink-0 text-[#E2D7B5]" />
                            <span className="truncate">{post.location}</span>
                          </p>
                        </div>
                      </article>
                    )
                  })}
                </div>
              )}
            </div>
          )}
        </section>
      </div>

      {/* Modal Form: "+ Post" / "Posting Foto Perjalanan" (Liquid Glass) */}
      <GlassModal
        isOpen={showPostModal}
        onClose={handleClosePostModal}
        overlayId="modal-post-foto-overlay"
        modalId="modal-post-foto"
        closeButtonId="btn-close-post-foto"
        titleId="modal-post-foto-title"
        closeAriaLabel={t('activities.postModalCloseAria')}
        maxWidthClass="max-w-md"
      >
        <div className="-mt-2 mb-3 flex justify-center">
          <SabahMascot
            variant="taking-photo"
            size="modal"
            className="drop-shadow-[0_10px_22px_rgba(0,0,0,0.38)]"
          />
        </div>

        <h3
          id="modal-post-foto-title"
          className="text-center text-[19px] font-bold tracking-tight text-white"
        >
          {t('activities.postModalTitle')}
        </h3>
        <p className="mt-1.5 text-center text-[12.5px] leading-relaxed text-[#E2EAE2]">
          {t('activities.postModalDesc')}
        </p>

        <form onSubmit={handlePostSubmit} className="mt-5 space-y-4">
          <div>
            <label
              htmlFor="input-file-activity-photo"
              className="mb-1.5 block text-[12px] font-medium text-[#EBF0EB]"
            >
              {t('activities.photoLabel')}
            </label>
            <input
              ref={fileInputRef}
              type="file"
              id="input-file-activity-photo"
              accept="image/*"
              onClick={(e) => e.stopPropagation()}
              onChange={handlePhotoFileChange}
              className="hidden"
            />
            <button
              type="button"
              id="dropzone-activity-photo"
              onClick={(e) => {
                e.stopPropagation()
                fileInputRef.current?.click()
              }}
              className="flex w-full flex-col items-center justify-center rounded-2xl border-2 border-dashed border-white/[0.16] bg-white/[0.06] p-3 text-center transition-colors duration-150 hover:border-[#E2D7B5]/70 hover:bg-white/[0.1]"
            >
              {uploadedImagePreview ? (
                <div className="relative aspect-[16/10] w-full overflow-hidden rounded-xl">
                  <img
                    src={uploadedImagePreview}
                    alt={t('activities.photoPreviewAlt')}
                    className="h-full w-full object-cover"
                  />
                  <span className="absolute top-2 right-2 rounded-lg border border-white/[0.2] bg-[#161E16]/85 px-2.5 py-1 text-[11px] font-semibold text-[#EBF0EB]">
                    {t('activities.changePhoto')}
                  </span>
                </div>
              ) : (
                <div className="flex flex-col items-center gap-1.5 py-3">
                  <CameraIcon className="h-7 w-7 text-[#E2D7B5]" />
                  <span className="text-[13px] font-bold text-[#EBF0EB]">
                    {t('activities.pickPhoto')}
                  </span>
                  <span className="text-[11.5px] text-[#C8D3C8]">
                    {t('activities.pickPhotoHint')}
                  </span>
                </div>
              )}
            </button>
          </div>

          <div>
            <label
              htmlFor="input-post-location"
              className="mb-1.5 block text-[12px] font-medium text-[#EBF0EB]"
            >
              {t('activities.locationLabel')}
            </label>
            <input
              type="text"
              id="input-post-location"
              value={postLocation}
              onChange={(e) => setPostLocation(e.target.value)}
              placeholder={t('activities.locationPlaceholder')}
              className="liquid-glass-input min-h-[44px] w-full rounded-xl px-3.5 py-2.5 text-[13px] text-[#EBF0EB] placeholder:text-[#C8D3C8] transition-colors duration-150"
              required
            />
          </div>

          <div>
            <label
              htmlFor="input-post-caption"
              className="mb-1.5 block text-[12px] font-medium text-[#EBF0EB]"
            >
              {t('activities.captionLabel')}
            </label>
            <textarea
              id="input-post-caption"
              value={postCaption}
              onChange={(e) => setPostCaption(e.target.value)}
              placeholder={t('activities.captionPlaceholder')}
              rows={3}
              className="liquid-glass-input w-full resize-none rounded-xl px-3.5 py-2.5 text-[13px] text-[#EBF0EB] placeholder:text-[#C8D3C8] transition-colors duration-150"
              required
            />
          </div>

          <button
            type="submit"
            id="btn-submit-post-foto"
            disabled={isPosting}
            className="apple-retro-cta mt-2 flex min-h-[44px] w-full items-center justify-center gap-2 rounded-xl py-2.5 text-[13px] font-semibold active:scale-[0.98] disabled:opacity-60"
          >
            {isPosting ? (
              <>
                <span className="h-3.5 w-3.5 animate-spin rounded-full border-2 border-[#161E16] border-t-transparent" />
                <span>{t('activities.uploading')}</span>
              </>
            ) : (
              t('activities.shareToCommunity')
            )}
          </button>
        </form>
      </GlassModal>

      {/* Modal Konfirmasi Hapus Aktivitas (Liquid Glass) */}
      <GlassModal
        isOpen={Boolean(postToDelete)}
        onClose={() => setPostToDelete(null)}
        overlayId="modal-delete-post-overlay"
        modalId="modal-delete-post"
        closeButtonId="btn-close-delete-post"
        titleId="modal-delete-title"
        closeAriaLabel={t('activities.deleteModalCloseAria')}
        maxWidthClass="max-w-xs"
      >
        <div className="text-center">
          <div className="-mt-3 mx-auto mb-3.5 flex h-12 w-12 items-center justify-center rounded-2xl border border-rose-300/25 bg-[#3B1D24]/70 text-rose-200">
            <AlertTriangleIcon className="h-6 w-6" />
          </div>
          <h3 id="modal-delete-title" className="text-[17px] font-bold text-[#EBF0EB]">
            {t('activities.deleteModalTitle')}
          </h3>
          <p className="mt-1.5 text-[12.5px] text-[#C8D3C8]">
            {t('activities.deleteModalDesc')}
          </p>
          <div className="mt-5 flex gap-2.5">
            <button
              type="button"
              onClick={() => setPostToDelete(null)}
              className="min-h-[44px] flex-1 rounded-xl border border-white/[0.14] bg-white/[0.06] py-2.5 text-[12.5px] font-semibold text-[#EBF0EB] transition-colors hover:bg-white/[0.12]"
            >
              {t('common.cancel')}
            </button>
            <button
              type="button"
              onClick={confirmDeletePost}
              disabled={isDeleting}
              className="flex min-h-[44px] flex-1 items-center justify-center gap-1.5 rounded-xl border border-rose-300/25 bg-[#3B1D24] py-2.5 text-[12.5px] font-bold text-rose-100 transition-colors hover:bg-[#4D242E] disabled:opacity-50"
            >
              {isDeleting ? t('common.deleting') : t('common.deleteConfirm')}
            </button>
          </div>
        </div>
      </GlassModal>

      {/* Modal Pembaca Artikel Editorial */}
      <GlassModal
        isOpen={Boolean(selectedEditorialPost)}
        onClose={() => setSelectedEditorialPost(null)}
        overlayId="modal-editorial-post-overlay"
        modalId="modal-editorial-post-reader"
        closeButtonId="btn-close-editorial-reader"
        titleId="modal-editorial-reader-title"
        closeAriaLabel={t('posts.closeReaderAria')}
        maxWidthClass="max-w-xl"
      >
        {selectedEditorialPost && (
          <div className="space-y-4">
            <div className="flex flex-wrap items-center gap-2 text-[11.5px]">
              <span className="rounded-full border border-[#8FB596]/40 bg-[#8FB596]/15 px-2.5 py-0.5 font-semibold text-[#A3C4A8]">
                {getPostCategoryLabel(selectedEditorialPost.category)}
              </span>
              {selectedEditorialPost.date_label && (
                <span className="font-mono tabular-nums text-[#F5F2EB]/60">
                  {selectedEditorialPost.date_label}
                </span>
              )}
              {selectedEditorialPost.author?.name && (
                <span className="text-[#F5F2EB]/65">
                  · {t('posts.byAuthor', { name: selectedEditorialPost.author.name })}
                </span>
              )}
            </div>

            <h3
              id="modal-editorial-reader-title"
              className="text-[19px] font-bold leading-snug text-[#F5F2EB]"
            >
              {selectedEditorialPost.title}
            </h3>

            {selectedEditorialPost.image_path && (
              <div className="overflow-hidden rounded-2xl border border-white/[0.1] bg-[#161D19]">
                <SafeImage
                  src={selectedEditorialPost.image_path}
                  fallback={DEFAULT_IMAGE_PLACEHOLDER}
                  alt={selectedEditorialPost.title}
                  className="max-h-72 w-full object-cover object-center"
                />
              </div>
            )}

            <div className="whitespace-pre-line text-[13.5px] leading-relaxed text-[#EBF0EB]/88">
              {selectedEditorialPost.content}
            </div>

            {selectedEditorialPost.tourist_spot && (
              <div className="flex items-center justify-between gap-3 rounded-2xl border border-white/[0.12] bg-white/[0.05] p-3">
                <div className="flex min-w-0 items-center gap-2 text-[12.5px] font-semibold text-[#E2D7B5]">
                  <MapPinIcon className="h-4 w-4 shrink-0" />
                  <span className="truncate">{selectedEditorialPost.tourist_spot.name}</span>
                </div>
                <button
                  type="button"
                  onClick={() => handleOpenLinkedSpot(selectedEditorialPost.tourist_spot)}
                  className="apple-retro-cta inline-flex min-h-[40px] shrink-0 items-center rounded-xl px-3.5 py-1.5 text-[12px] font-bold"
                >
                  {t('posts.openSpotBtn')}
                </button>
              </div>
            )}
          </div>
        )}
      </GlassModal>

      {/* Drawer Notifikasi */}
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
        scrollContainerRef={scrollContainerRef}
        className="absolute right-4 bottom-24 z-40 sm:right-6"
      />
    </div>
  )
}

export default memo(ActivitiesPage)
