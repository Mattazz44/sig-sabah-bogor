import { Suspense, lazy, memo, useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import GlassModal from '../ui/GlassModal'
import SafeImage from '../ui/SafeImage'
import SabahMascot from '../ui/SabahMascot'
import ScrollToTopButton from '../ui/ScrollToTopButton'
import ActivityDetailModal from '../ui/ActivityDetailModal'

const NotificationDrawer = lazy(() => import('../ui/NotificationDrawer'))
import {
  AlertTriangleIcon,
  BellIcon,
  CameraIcon,
  CheckIcon,
  EyeIcon,
  EyeOffIcon,
  HeartIcon,
  MapPinIcon,
  MessageCircleIcon,
  MoreHorizontalIcon,
  PinIcon,
  PlusIcon,
  RefreshIcon,
  ShareIcon,
  TrashIcon,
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
  isLoggedIn = false,
  currentUser = null,
  onRequireLogin,
  onOpenProfile,
}) {
  const { language, t, tDynamic } = usePreferences()
  const isAdmin = currentUser?.role === 'admin'
  const [subTab, setSubTab] = useState(() => {
    try {
      return new URLSearchParams(window.location.search).get('post') ? 'Komunitas' : 'Kamu'
    } catch {
      return 'Kamu'
    }
  })
  const [showNotificationDrawer, setShowNotificationDrawer] = useState(false)
  const [reloadTick, setReloadTick] = useState(0)

  const [myActivities, setMyActivities] = useState([])
  const [communityActivities, setCommunityActivities] = useState([])
  const [loadedKey, setLoadedKey] = useState('')
  const [hasError, setHasError] = useState(false)

  // Interaksi sosial, notifikasi DB, moderasi admin, & toast
  const [activePostId, setActivePostId] = useState(null)
  const [openAdminMenuId, setOpenAdminMenuId] = useState(null)
  const [socialNotifications, setSocialNotifications] = useState([])
  const [unreadSocialCount, setUnreadSocialCount] = useState(0)
  const [toastMessage, setToastMessage] = useState('')
  const toastTimerRef = useRef(0)
  const deepLinkHandledRef = useRef(false)
  const likingIdsRef = useRef(new Set())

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
  const requestKey = `${isLoggedIn}|${currentUser?.id || ''}|${currentUser?.name || ''}|${currentUser?.role || ''}|${reloadTick}`
  const isLoading = loadedKey !== requestKey

  const showToast = useCallback((message) => {
    setToastMessage(message)
    if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current)
    toastTimerRef.current = window.setTimeout(() => {
      setToastMessage('')
    }, 2600)
  }, [])

  useEffect(() => {
    return () => {
      if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current)
    }
  }, [])

  // Tutup dropdown moderasi admin saat klik di luar
  useEffect(() => {
    if (openAdminMenuId === null) return undefined
    const handleOutsideClick = () => setOpenAdminMenuId(null)
    window.addEventListener('click', handleOutsideClick)
    return () => window.removeEventListener('click', handleOutsideClick)
  }, [openAdminMenuId])

  // Fetch daftar notifikasi interaksi sosial (like, komentar, balasan) dari database
  const fetchSocialNotifications = useCallback(async () => {
    if (!isLoggedIn) return
    try {
      const res = await apiFetch('/api/notifications')
      if (!res.ok) return
      const json = await res.json()
      if (Array.isArray(json?.data)) {
        setSocialNotifications(json.data)
      }
      if (typeof json?.unread_count === 'number') {
        setUnreadSocialCount(json.unread_count)
      }
    } catch {
      // Abaikan kegagalan polling notifikasi latar belakang
    }
  }, [isLoggedIn])

  useEffect(() => {
    if (!isLoggedIn) return undefined

    let active = true
    const runFetch = () => {
      if (active) void fetchSocialNotifications()
    }

    const initTimer = window.setTimeout(runFetch, 0)
    const handleVisibility = () => {
      if (!document.hidden) runFetch()
    }
    const intervalId = window.setInterval(() => {
      if (!document.hidden) runFetch()
    }, 25000)

    window.addEventListener('focus', runFetch)
    document.addEventListener('visibilitychange', handleVisibility)

    return () => {
      active = false
      window.clearTimeout(initTimer)
      window.clearInterval(intervalId)
      window.removeEventListener('focus', runFetch)
      document.removeEventListener('visibilitychange', handleVisibility)
    }
  }, [isLoggedIn, fetchSocialNotifications])

  const visibleSocialNotifications = isLoggedIn ? socialNotifications : []
  const visibleUnreadSocialCount = isLoggedIn ? unreadSocialCount : 0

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
              likesCount: Number(item.likes_count ?? 0),
              commentsCount: Number(item.comments_count ?? 0),
              isLiked: Boolean(item.is_liked),
              isPinned: Boolean(item.is_pinned),
              isHidden: Boolean(item.is_hidden),
            }
          }

          const allMapped = json.data.map(mapPost)

          if (isLoggedIn) {
            setMyActivities(allMapped.filter((p) => !p.isOtherUser))
          } else {
            setMyActivities([])
          }

          setCommunityActivities(allMapped)

          // Buka otomatis modal postingan jika pengguna membuka tautan share (?post=ID)
          if (!deepLinkHandledRef.current) {
            try {
              const sharedPostId = new URLSearchParams(window.location.search).get('post')
              if (sharedPostId) {
                const matched = allMapped.find((p) => String(p.id) === String(sharedPostId))
                if (matched) {
                  deepLinkHandledRef.current = true
                  setActivePostId(matched.id)
                }
              }
            } catch {
              // Abaikan jika URL tidak valid
            }
          }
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

  const activePost = useMemo(() => {
    if (activePostId === null) return null
    return (
      communityActivities.find((p) => Number(p.id) === Number(activePostId)) ||
      myActivities.find((p) => Number(p.id) === Number(activePostId)) ||
      null
    )
  }, [activePostId, communityActivities, myActivities])

  const updatePostInLists = useCallback((postId, updater) => {
    const apply = (list) => {
      const updated = list.map((item) => (Number(item.id) === Number(postId) ? updater(item) : item))
      return [...updated].sort((a, b) => Number(Boolean(b.isPinned)) - Number(Boolean(a.isPinned)))
    }
    setMyActivities(apply)
    setCommunityActivities(apply)
  }, [])

  const handleToggleLike = useCallback(async (post) => {
    if (!isLoggedIn) {
      onRequireLogin?.()
      return
    }
    if (!post?.id || String(post.id).startsWith('post-')) return
    if (likingIdsRef.current.has(post.id)) return

    likingIdsRef.current.add(post.id)
    const prevLiked = Boolean(post.isLiked)
    const prevCount = Number(post.likesCount ?? 0)
    const nextLiked = !prevLiked
    const nextCount = Math.max(0, prevCount + (nextLiked ? 1 : -1))

    // Optimistic UI update
    updatePostInLists(post.id, (item) => ({
      ...item,
      isLiked: nextLiked,
      likesCount: nextCount,
    }))

    try {
      const res = await apiFetch(`/api/activities/${post.id}/like`, {
        method: 'POST',
      })
      if (!res.ok) throw new Error(`HTTP ${res.status}`)
      const json = await res.json()
      updatePostInLists(post.id, (item) => ({
        ...item,
        isLiked: Boolean(json.liked),
        likesCount: Number(json.likes_count ?? nextCount),
      }))
    } catch {
      // Rollback bila gagal menyimpan ke database
      updatePostInLists(post.id, (item) => ({
        ...item,
        isLiked: prevLiked,
        likesCount: prevCount,
      }))
    } finally {
      likingIdsRef.current.delete(post.id)
    }
  }, [isLoggedIn, onRequireLogin, updatePostInLists])

  const handleCommentsCountChange = useCallback(
    (postId, nextCount) => {
      updatePostInLists(postId, (item) => ({
        ...item,
        commentsCount: Number(nextCount),
      }))
    },
    [updatePostInLists],
  )

  const handleSharePost = useCallback(
    async (post) => {
      if (!post?.id) return
      const shareUrl = `${window.location.origin}/activities?post=${encodeURIComponent(post.id)}`
      const isTouchMobile =
        typeof window !== 'undefined' &&
        window.matchMedia?.('(pointer: coarse)')?.matches &&
        typeof navigator !== 'undefined' &&
        typeof navigator.share === 'function'

      if (isTouchMobile) {
        try {
          await navigator.share({
            title: post.title,
            text: `${post.title} — ${post.location}`,
            url: shareUrl,
          })
          return
        } catch (err) {
          if (err?.name === 'AbortError') return
        }
      }

      try {
        if (navigator.clipboard?.writeText) {
          await navigator.clipboard.writeText(shareUrl)
        } else {
          const tempInput = document.createElement('textarea')
          tempInput.value = shareUrl
          tempInput.setAttribute('readonly', '')
          tempInput.style.position = 'fixed'
          tempInput.style.opacity = '0'
          document.body.appendChild(tempInput)
          tempInput.select()
          document.execCommand('copy')
          document.body.removeChild(tempInput)
        }
        showToast(t('activities.linkCopiedToast'))
      } catch {
        showToast(t('activities.shareFailedToast'))
      }
    },
    [showToast, t],
  )

  const handleModeratePost = useCallback(
    async (post, changes) => {
      if (!isAdmin || !post?.id) return
      setOpenAdminMenuId(null)
      const prevPinned = Boolean(post.isPinned)
      const prevHidden = Boolean(post.isHidden)

      updatePostInLists(post.id, (item) => ({
        ...item,
        isPinned: changes.is_pinned !== undefined ? Boolean(changes.is_pinned) : item.isPinned,
        isHidden: changes.is_hidden !== undefined ? Boolean(changes.is_hidden) : item.isHidden,
      }))

      try {
        const res = await apiFetch(`/api/activities/${post.id}/moderate`, {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(changes),
        })
        if (!res.ok) throw new Error(`HTTP ${res.status}`)
        const json = await res.json()
        if (json?.data) {
          updatePostInLists(post.id, (item) => ({
            ...item,
            isPinned: Boolean(json.data.is_pinned),
            isHidden: Boolean(json.data.is_hidden),
          }))
        }
      } catch {
        updatePostInLists(post.id, (item) => ({
          ...item,
          isPinned: prevPinned,
          isHidden: prevHidden,
        }))
      }
    },
    [isAdmin, updatePostInLists],
  )

  const handleMarkSocialRead = useCallback(async (notificationId) => {
    setSocialNotifications((prev) =>
      prev.map((n) => (Number(n.id) === Number(notificationId) ? { ...n, is_read: true } : n)),
    )
    setUnreadSocialCount((prev) => Math.max(0, prev - 1))

    try {
      const res = await apiFetch(`/api/notifications/${notificationId}/read`, {
        method: 'PATCH',
      })
      if (res.ok) {
        const json = await res.json()
        if (typeof json?.unread_count === 'number') {
          setUnreadSocialCount(json.unread_count)
        }
      }
    } catch {
      // Abaikan error sinkronisasi status baca
    }
  }, [])

  const handleMarkAllSocialRead = useCallback(async () => {
    setSocialNotifications((prev) => prev.map((n) => ({ ...n, is_read: true })))
    setUnreadSocialCount(0)
    try {
      await apiFetch('/api/notifications/read-all', { method: 'PATCH' })
    } catch {
      // Abaikan error sinkronisasi
    }
  }, [])

  const handleOpenPostFromNotification = useCallback((postId) => {
    setSubTab('Komunitas')
    setActivePostId(postId)
  }, [])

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
      likesCount: 0,
      commentsCount: 0,
      isLiked: false,
      isPinned: false,
      isHidden: false,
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
          likesCount: Number(json.data.likes_count ?? 0),
          commentsCount: Number(json.data.comments_count ?? 0),
          isLiked: Boolean(json.data.is_liked),
          isPinned: Boolean(json.data.is_pinned),
          isHidden: Boolean(json.data.is_hidden),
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
    const order = ['Kamu', 'Komunitas']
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
      setSubTab('Komunitas')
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
                onClick={() => {
                  fetchSocialNotifications()
                  setShowNotificationDrawer(true)
                }}
                title={t('activities.notifTitle')}
                aria-label={t('activities.notifAria')}
                className="apple-glass-pill relative flex h-11 w-11 items-center justify-center rounded-full text-[#EBF0EB] transition-all duration-150 hover:bg-white/[0.14] active:scale-[0.97]"
              >
                <BellIcon className="h-[18px] w-[18px]" />
                {visibleUnreadSocialCount > 0 && (
                  <span
                    id="activities-notif-unread-badge"
                    aria-label={t('notif.newCount', { count: visibleUnreadSocialCount })}
                    className="absolute -top-0.5 -right-0.5 flex h-[18px] min-w-[18px] items-center justify-center rounded-full border border-[#141A14] bg-rose-500 px-1 font-mono text-[10px] font-bold leading-none text-white shadow-sm"
                  >
                    {visibleUnreadSocialCount > 9 ? '9+' : visibleUnreadSocialCount}
                  </span>
                )}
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
            className="apple-glass-pill relative inline-grid h-10 w-full max-w-[260px] grid-cols-2 items-center rounded-full p-1 sm:w-fit"
          >
            <span
              aria-hidden="true"
              className="pointer-events-none absolute inset-y-1 left-1 w-[calc(50%-0.25rem)] rounded-full bg-white/[0.16] shadow-[inset_0_1px_0_rgba(255,255,255,0.2)] transition-transform duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] motion-reduce:transition-none"
              style={{
                transform:
                  subTab === 'Komunitas'
                    ? 'translate3d(100%, 0, 0)'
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
              className={`relative z-10 flex h-8 items-center justify-center whitespace-nowrap rounded-full px-4 text-xs font-medium transition-colors duration-150 before:absolute before:-inset-y-1.5 before:inset-x-0 ${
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
              className={`relative z-10 flex h-8 items-center justify-center whitespace-nowrap rounded-full px-4 text-xs font-medium transition-colors duration-150 before:absolute before:-inset-y-1.5 before:inset-x-0 ${
                subTab === 'Komunitas'
                  ? 'text-[#EBF0EB]'
                  : 'text-[#C8D3C8] hover:text-[#EBF0EB]'
              }`}
            >
              {t('activities.tabCommunity')}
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
          {subTab === 'Kamu' && !isLoggedIn ? (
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
                    const isOwner =
                      !post.isOtherUser ||
                      Boolean(
                        currentUser &&
                          ((post.userId && Number(post.userId) === Number(currentUser.id)) ||
                            post.userName === currentUser.name),
                      )
                    const canDelete = isOwner || isAdmin

                    return (
                      <article
                        key={post.id}
                        data-activity-post-id={post.id}
                        className={`apple-glass-card apple-glass-card-hover group relative flex h-full min-w-0 flex-col rounded-2xl p-3.5 text-left sm:p-4 ${
                          post.isHidden ? 'opacity-70 ring-1 ring-amber-400/35' : ''
                        }`}
                      >
                        {/* Header Post: Author, Date, Badges & Owner/Admin Controls */}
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
                              <span className="mt-0.5 flex flex-wrap items-center gap-1.5 font-mono text-[11px] leading-tight tabular-nums tracking-wide text-[#F5F2EB]/55">
                                <span className="truncate">{tDynamic(post.date)}</span>
                                {post.isPinned && (
                                  <span className="inline-flex items-center gap-0.5 rounded-full border border-[#DFAA63]/35 bg-[#DFAA63]/15 px-1.5 py-0.5 font-sans text-[10px] font-semibold text-[#DFAA63]">
                                    <PinIcon className="h-2.5 w-2.5" />
                                    {t('activities.pinnedBadge')}
                                  </span>
                                )}
                                {post.isHidden && (
                                  <span className="inline-flex items-center gap-0.5 rounded-full border border-amber-400/35 bg-amber-500/15 px-1.5 py-0.5 font-sans text-[10px] font-semibold text-amber-200">
                                    <EyeOffIcon className="h-2.5 w-2.5" />
                                    {t('activities.hiddenBadge')}
                                  </span>
                                )}
                              </span>
                            </span>
                          </button>

                          {isAdmin ? (
                            <div className="relative shrink-0">
                              <button
                                type="button"
                                data-admin-post-menu-btn={post.id}
                                onClick={(e) => {
                                  e.stopPropagation()
                                  setOpenAdminMenuId((prev) => (prev === post.id ? null : post.id))
                                }}
                                aria-expanded={openAdminMenuId === post.id}
                                aria-haspopup="menu"
                                aria-label={t('activities.adminMenuAria')}
                                title={t('activities.adminMenuAria')}
                                className="relative flex h-9 w-9 items-center justify-center rounded-full text-[#C8D3C8] transition-colors hover:bg-white/[0.1] hover:text-[#F5F2EB] active:scale-95 before:absolute before:-inset-1"
                              >
                                <MoreHorizontalIcon className="h-4 w-4" />
                              </button>

                              {openAdminMenuId === post.id && (
                                <div
                                  role="menu"
                                  onClick={(e) => e.stopPropagation()}
                                  className="absolute right-0 z-30 mt-1.5 w-52 overflow-hidden rounded-2xl border border-white/[0.16] bg-[#141F17]/95 p-1.5 text-[12.5px] text-[#F5F2EB] shadow-[0_18px_40px_-10px_rgba(0,0,0,0.75)] backdrop-blur-xl"
                                >
                                  <button
                                    type="button"
                                    role="menuitem"
                                    onClick={() => handleModeratePost(post, { is_pinned: !post.isPinned })}
                                    className="flex min-h-[40px] w-full items-center gap-2.5 rounded-xl px-3 py-2 text-left font-medium transition-colors hover:bg-white/[0.09]"
                                  >
                                    <PinIcon className="h-3.5 w-3.5 shrink-0 text-[#DFAA63]" />
                                    <span>
                                      {post.isPinned
                                        ? t('activities.adminUnpinPost')
                                        : t('activities.adminPinPost')}
                                    </span>
                                  </button>
                                  <button
                                    type="button"
                                    role="menuitem"
                                    onClick={() => handleModeratePost(post, { is_hidden: !post.isHidden })}
                                    className="flex min-h-[40px] w-full items-center gap-2.5 rounded-xl px-3 py-2 text-left font-medium transition-colors hover:bg-white/[0.09]"
                                  >
                                    {post.isHidden ? (
                                      <EyeIcon className="h-3.5 w-3.5 shrink-0 text-[#8FB596]" />
                                    ) : (
                                      <EyeOffIcon className="h-3.5 w-3.5 shrink-0 text-amber-300" />
                                    )}
                                    <span>
                                      {post.isHidden
                                        ? t('activities.adminUnhidePost')
                                        : t('activities.adminHidePost')}
                                    </span>
                                  </button>
                                  <div className="my-1 h-px bg-white/[0.09]" />
                                  <button
                                    type="button"
                                    role="menuitem"
                                    onClick={() => {
                                      setOpenAdminMenuId(null)
                                      setPostToDelete(post.id)
                                    }}
                                    className="flex min-h-[40px] w-full items-center gap-2.5 rounded-xl px-3 py-2 text-left font-semibold text-rose-300 transition-colors hover:bg-rose-500/15"
                                  >
                                    <TrashIcon className="h-3.5 w-3.5 shrink-0" />
                                    <span>{t('activities.adminDeletePost')}</span>
                                  </button>
                                </div>
                              )}
                            </div>
                          ) : (
                            canDelete && (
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
                                <TrashIcon className="h-[15px] w-[15px]" />
                              </button>
                            )
                          )}
                        </div>

                        {/* Gambar Postingan (klik buka detail & komentar) */}
                        <button
                          type="button"
                          onClick={() => setActivePostId(post.id)}
                          aria-label={t('activities.commentAria')}
                          className="relative aspect-[16/10] w-full overflow-hidden rounded-xl border border-white/[0.1] bg-[#1B261B] text-left"
                        >
                          <SafeImage
                            src={post.image}
                            fallback={DEFAULT_IMAGE_PLACEHOLDER}
                            alt={post.title}
                            className="h-full w-full object-cover object-center transition-transform duration-300 group-hover:scale-[1.02]"
                            loading="lazy"
                            decoding="async"
                          />
                        </button>

                        {/* Konten Keterangan & Lokasi */}
                        <div className="mt-3 flex flex-1 flex-col">
                          <button
                            type="button"
                            onClick={() => setActivePostId(post.id)}
                            className="text-left"
                          >
                            <h3 className="line-clamp-2 text-[14px] font-bold leading-snug text-[#EBF0EB] transition-colors group-hover:text-[#E2D7B5]">
                              {post.title}
                            </h3>
                          </button>
                          <p className="mt-auto flex items-center gap-1.5 pt-2 text-[12px] text-[#C8D3C8]">
                            <MapPinIcon className="h-3.5 w-3.5 shrink-0 text-[#E2D7B5]" />
                            <span className="truncate">{post.location}</span>
                          </p>
                        </div>

                        {/* Action Bar Bergaya Instagram: Like, Komentar, & Bagikan */}
                        <div className="mt-3 flex items-center justify-between border-t border-white/[0.08] pt-2.5">
                          <div className="flex items-center gap-1">
                            <button
                              type="button"
                              data-post-like-btn={post.id}
                              onClick={(e) => {
                                e.stopPropagation()
                                handleToggleLike(post)
                              }}
                              aria-pressed={Boolean(post.isLiked)}
                              aria-label={
                                post.isLiked
                                  ? t('activities.unlikeAria')
                                  : t('activities.likeAria')
                              }
                              className={`inline-flex min-h-[38px] items-center gap-1.5 rounded-xl px-2.5 py-1.5 text-[12.5px] font-semibold transition-all duration-150 active:scale-95 ${
                                post.isLiked
                                  ? 'bg-rose-500/15 text-rose-400'
                                  : 'text-[#C8D3C8] hover:bg-white/[0.08] hover:text-[#F5F2EB]'
                              }`}
                            >
                              <HeartIcon className="h-[17px] w-[17px]" filled={Boolean(post.isLiked)} />
                              <span className="font-mono tabular-nums">{post.likesCount ?? 0}</span>
                            </button>

                            <button
                              type="button"
                              data-post-comment-btn={post.id}
                              onClick={(e) => {
                                e.stopPropagation()
                                setActivePostId(post.id)
                              }}
                              aria-label={t('activities.commentAria')}
                              className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl px-2.5 py-1.5 text-[12.5px] font-semibold text-[#C8D3C8] transition-colors duration-150 hover:bg-white/[0.08] hover:text-[#F5F2EB] active:scale-95"
                            >
                              <MessageCircleIcon className="h-[17px] w-[17px]" />
                              <span className="font-mono tabular-nums">{post.commentsCount ?? 0}</span>
                            </button>
                          </div>

                          <button
                            type="button"
                            data-post-share-btn={post.id}
                            onClick={(e) => {
                              e.stopPropagation()
                              handleSharePost(post)
                            }}
                            aria-label={t('activities.shareAria')}
                            title={t('activities.shareAria')}
                            className="inline-flex h-[38px] w-[38px] items-center justify-center rounded-xl text-[#C8D3C8] transition-colors duration-150 hover:bg-white/[0.08] hover:text-[#E2D7B5] active:scale-95"
                          >
                            <ShareIcon className="h-4 w-4" />
                          </button>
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
            {isAdmin ? t('activities.deleteModalDescAdmin') : t('activities.deleteModalDesc')}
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

      {/* Modal Detail Postingan & Komentar Bertingkat */}
      <ActivityDetailModal
        post={activePost}
        isOpen={Boolean(activePost)}
        onClose={() => setActivePostId(null)}
        isLoggedIn={isLoggedIn}
        currentUser={currentUser}
        onRequireLogin={onRequireLogin}
        onToggleLike={handleToggleLike}
        onSharePost={handleSharePost}
        onCommentsCountChange={handleCommentsCountChange}
        onOpenAuthorProfile={handleOpenAuthorProfile}
      />

      {/* Drawer Notifikasi (termasuk Like, Komentar, & Balasan dari Database) */}
      {showNotificationDrawer && (
        <Suspense fallback={null}>
          <NotificationDrawer
            isOpen={showNotificationDrawer}
            onClose={() => setShowNotificationDrawer(false)}
            tourists={tourists}
            favorites={favorites}
            onSelectPlace={onSelectPlace}
            socialNotifications={visibleSocialNotifications}
            onMarkSocialRead={handleMarkSocialRead}
            onMarkAllSocialRead={handleMarkAllSocialRead}
            onOpenActivityPost={handleOpenPostFromNotification}
          />
        </Suspense>
      )}

      {/* Toast Feedback Salin Tautan */}
      {toastMessage &&
        typeof document !== 'undefined' &&
        createPortal(
          <div
            role="status"
            aria-live="polite"
            className="pointer-events-none fixed inset-x-0 bottom-24 z-[2200] flex justify-center px-4"
          >
            <div className="inline-flex items-center gap-2 rounded-full border border-[#8FB596]/35 bg-[#152218]/95 px-4 py-2.5 text-[12.5px] font-semibold text-[#F5F2EB] shadow-[0_14px_34px_-8px_rgba(0,0,0,0.68)] backdrop-blur-xl">
              <CheckIcon className="h-4 w-4 text-[#86efac]" />
              <span>{toastMessage}</span>
            </div>
          </div>,
          document.body,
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
