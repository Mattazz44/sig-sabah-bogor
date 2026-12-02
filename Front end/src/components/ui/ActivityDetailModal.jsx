import { memo, useEffect, useRef, useState } from 'react'
import GlassModal from './GlassModal'
import SafeImage from './SafeImage'
import {
  HeartIcon,
  MapPinIcon,
  MessageCircleIcon,
  PinIcon,
  SendIcon,
  ShareIcon,
  TrashIcon,
  XIcon,
} from './VectorIcons'
import { apiFetch } from '../../utils/api'
import {
  DEFAULT_AVATAR_PLACEHOLDER,
  DEFAULT_IMAGE_PLACEHOLDER,
} from '../../utils/imageHelper'
import { formatNotificationTime } from '../../utils/notifications'
import { usePreferences } from '../../utils/preferences'

function ActivityDetailModal({
  post,
  isOpen,
  onClose,
  isLoggedIn = false,
  currentUser = null,
  onRequireLogin,
  onToggleLike,
  onSharePost,
  onCommentsCountChange,
  onOpenAuthorProfile,
}) {
  const { language, t, tDynamic } = usePreferences()
  const [comments, setComments] = useState([])
  const [loadedPostId, setLoadedPostId] = useState(null)
  const [commentInput, setCommentInput] = useState('')
  const [replyTarget, setReplyTarget] = useState(null) // { id, userName }
  const [isSubmitting, setIsSubmitting] = useState(false)
  const [deletingCommentId, setDeletingCommentId] = useState(null)
  const [errorMsg, setErrorMsg] = useState('')
  const inputRef = useRef(null)

  const isAdmin = currentUser?.role === 'admin'
  const postId = post?.id ?? null
  const sessionKey = isOpen && postId ? String(postId) : ''
  const [prevSessionKey, setPrevSessionKey] = useState(sessionKey)

  if (sessionKey !== prevSessionKey) {
    setPrevSessionKey(sessionKey)
    setReplyTarget(null)
    setCommentInput('')
    setErrorMsg('')
  }

  const isLoadingComments = Boolean(
    isOpen &&
      postId &&
      !String(postId).startsWith('post-') &&
      String(loadedPostId) !== String(postId),
  )

  useEffect(() => {
    if (!isOpen || !postId || String(postId).startsWith('post-')) return undefined
    let active = true

    apiFetch(`/api/activities/${postId}/comments`)
      .then((res) => {
        if (!res.ok) throw new Error(`HTTP ${res.status}`)
        return res.json()
      })
      .then((json) => {
        if (!active) return
        const list = Array.isArray(json?.data) ? json.data : []
        setComments(list)
        if (typeof json?.comments_count === 'number') {
          onCommentsCountChange?.(postId, json.comments_count)
        }
      })
      .catch(() => {
        if (!active) return
        setErrorMsg(t('activities.loadErrorDesc'))
      })
      .finally(() => {
        if (active) setLoadedPostId(postId)
      })

    return () => {
      active = false
    }
  }, [isOpen, postId, onCommentsCountChange, t])

  const handleSelectReply = (commentObj) => {
    if (!isLoggedIn) {
      onRequireLogin?.()
      return
    }
    setReplyTarget({
      id: commentObj.id,
      userName: commentObj.user?.name || t('common.defaultUser'),
    })
    window.setTimeout(() => {
      inputRef.current?.focus()
    }, 20)
  }

  const handleSubmitComment = async (e) => {
    e.preventDefault()
    e.stopPropagation()

    if (!isLoggedIn) {
      onRequireLogin?.()
      return
    }
    const content = commentInput.trim()
    if (!content || !postId || isSubmitting) return

    setIsSubmitting(true)
    setErrorMsg('')

    try {
      const payload = { content }
      if (replyTarget?.id) {
        payload.parent_comment_id = replyTarget.id
      }

      const res = await apiFetch(`/api/activities/${postId}/comments`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      })

      const json = await res.json().catch(() => ({}))
      if (!res.ok || !json?.data) {
        throw new Error(json?.message || `HTTP ${res.status}`)
      }

      const created = json.data
      const rootParentId = created.root_parent_id

      setComments((prev) => {
        if (!rootParentId) {
          return [...prev, { ...created, replies: [] }]
        }
        let attached = false
        const next = prev.map((item) => {
          if (Number(item.id) === Number(rootParentId)) {
            attached = true
            return {
              ...item,
              replies: [...(item.replies || []), created],
            }
          }
          return item
        })
        return attached ? next : [...prev, { ...created, replies: [] }]
      })

      if (typeof json.comments_count === 'number') {
        onCommentsCountChange?.(postId, json.comments_count)
      }

      setCommentInput('')
      setReplyTarget(null)
    } catch (err) {
      setErrorMsg(err?.message || t('activities.loadErrorDesc'))
    } finally {
      setIsSubmitting(false)
    }
  }

  const handleDeleteComment = async (commentId) => {
    if (!postId || !commentId || deletingCommentId) return
    setDeletingCommentId(commentId)
    setErrorMsg('')

    try {
      const res = await apiFetch(`/api/activities/${postId}/comments/${commentId}`, {
        method: 'DELETE',
      })
      const json = await res.json().catch(() => ({}))
      if (!res.ok) {
        throw new Error(json?.message || `HTTP ${res.status}`)
      }

      setComments((prev) =>
        prev
          .filter((item) => Number(item.id) !== Number(commentId))
          .map((item) => ({
            ...item,
            replies: (item.replies || []).filter(
              (reply) =>
                Number(reply.id) !== Number(commentId) &&
                Number(reply.parent_comment_id) !== Number(commentId),
            ),
          })),
      )

      if (typeof json?.comments_count === 'number') {
        onCommentsCountChange?.(postId, json.comments_count)
      }
    } catch (err) {
      setErrorMsg(err?.message || t('activities.loadErrorDesc'))
    } finally {
      setDeletingCommentId(null)
    }
  }

  const renderCommentRow = (comment, isReply = false) => {
    const canDeleteComment = Boolean(
      isLoggedIn &&
        (isAdmin ||
          (currentUser?.id && Number(comment.user_id) === Number(currentUser.id))),
    )
    const authorName = comment.user?.name || t('common.defaultUser')
    const authorIsAdmin = comment.user?.role === 'admin'

    return (
      <div
        key={comment.id}
        data-comment-id={comment.id}
        data-is-reply={isReply ? 'true' : 'false'}
        className={`flex items-start gap-2.5 rounded-2xl border px-3 py-2.5 ${
          isReply
            ? 'border-white/[0.07] bg-white/[0.03]'
            : 'border-white/[0.1] bg-white/[0.045]'
        }`}
      >
        <SafeImage
          src={comment.user?.avatar}
          fallback={DEFAULT_AVATAR_PLACEHOLDER}
          alt={authorName}
          className={`${isReply ? 'h-7 w-7' : 'h-8 w-8'} mt-0.5 shrink-0 rounded-full border border-white/[0.18] object-cover`}
          loading="lazy"
          decoding="async"
        />

        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex min-w-0 flex-wrap items-center gap-1.5">
              <span className="truncate text-[12.5px] font-semibold text-[#F5F2EB]">
                {authorName}
              </span>
              {authorIsAdmin && (
                <span className="rounded-full border border-[#8FB596]/40 bg-[#8FB596]/15 px-1.5 py-0.5 text-[10px] font-semibold text-[#A3C4A8]">
                  {t('activities.adminBadge')}
                </span>
              )}
              <span className="font-mono text-[10.5px] tabular-nums text-[#F5F2EB]/45">
                {formatNotificationTime(comment.created_at, language)}
              </span>
            </div>

            {canDeleteComment && (
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation()
                  handleDeleteComment(comment.id)
                }}
                disabled={deletingCommentId === comment.id}
                title={t('activities.deleteCommentTitle')}
                aria-label={t('activities.deleteCommentAria')}
                className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-[#C8D3C8]/75 transition-colors hover:bg-rose-500/15 hover:text-rose-300 disabled:opacity-40"
              >
                <TrashIcon className="h-3.5 w-3.5" />
              </button>
            )}
          </div>

          <p className="mt-1 break-words text-[12.5px] leading-relaxed text-[#EBF0EB]/90">
            {isReply && comment.reply_to_user_name && (
              <span className="mr-1.5 font-semibold text-[#8FB596]">
                @{comment.reply_to_user_name}
              </span>
            )}
            {comment.content}
          </p>

          <div className="mt-1.5 flex items-center gap-3">
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation()
                handleSelectReply(comment)
              }}
              className="text-[11.5px] font-semibold text-[#C8D3C8]/80 transition-colors hover:text-[#E2D7B5]"
            >
              {t('activities.replyAction')}
            </button>
          </div>
        </div>
      </div>
    )
  }

  return (
    <GlassModal
      isOpen={isOpen && Boolean(post)}
      onClose={onClose}
      overlayId="modal-activity-detail-overlay"
      modalId="modal-activity-detail"
      closeButtonId="btn-close-activity-detail"
      titleId="modal-activity-detail-title"
      closeAriaLabel={t('activities.commentsCloseAria')}
      maxWidthClass="max-w-lg"
    >
      {post && (
        <div className="-mt-4 space-y-4">
          {/* Header Penulis & Info Postingan */}
          <div className="flex items-center justify-between gap-2 pr-10">
            <button
              type="button"
              onClick={() => {
                onClose?.()
                onOpenAuthorProfile?.(post)
              }}
              className="flex min-w-0 items-center gap-2.5 text-left transition-opacity hover:opacity-90"
            >
              <SafeImage
                src={post.userAvatar}
                fallback={DEFAULT_AVATAR_PLACEHOLDER}
                alt={post.userName}
                className="h-10 w-10 shrink-0 rounded-full border border-white/[0.2] object-cover"
              />
              <div className="min-w-0">
                <div className="flex items-center gap-1.5">
                  <p className="truncate text-[13.5px] font-semibold text-[#F5F2EB]">
                    {post.userName}
                  </p>
                  {post.isPinned && (
                    <span className="inline-flex items-center gap-1 rounded-full border border-[#DFAA63]/35 bg-[#DFAA63]/15 px-2 py-0.5 text-[10px] font-semibold text-[#DFAA63]">
                      <PinIcon className="h-2.5 w-2.5" />
                      {t('activities.pinnedBadge')}
                    </span>
                  )}
                </div>
                <p className="font-mono text-[11px] tabular-nums text-[#F5F2EB]/55">
                  {tDynamic(post.date)}
                </p>
              </div>
            </button>
          </div>

          {/* Foto Postingan */}
          {post.image && (
            <div className="overflow-hidden rounded-2xl border border-white/[0.1] bg-[#161D19]">
              <SafeImage
                src={post.image}
                fallback={DEFAULT_IMAGE_PLACEHOLDER}
                alt={post.title}
                className="max-h-72 w-full object-cover object-center"
              />
            </div>
          )}

          {/* Judul / Caption & Lokasi */}
          <div>
            <h3
              id="modal-activity-detail-title"
              className="text-[16px] font-bold leading-snug text-[#F5F2EB]"
            >
              {post.title}
            </h3>
            <p className="mt-1.5 flex items-center gap-1.5 text-[12.5px] text-[#C8D3C8]">
              <MapPinIcon className="h-3.5 w-3.5 shrink-0 text-[#E2D7B5]" />
              <span>{post.location}</span>
            </p>
          </div>

          {/* Action Bar Interaksi di Dalam Modal */}
          <div className="flex items-center justify-between border-y border-white/[0.09] py-2">
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation()
                  onToggleLike?.(post)
                }}
                aria-pressed={Boolean(post.isLiked)}
                aria-label={post.isLiked ? t('activities.unlikeAria') : t('activities.likeAria')}
                className={`inline-flex min-h-[40px] items-center gap-1.5 rounded-xl px-3 py-1.5 text-[12.5px] font-semibold transition-all duration-150 active:scale-95 ${
                  post.isLiked
                    ? 'bg-rose-500/15 text-rose-400'
                    : 'text-[#C8D3C8] hover:bg-white/[0.07] hover:text-[#F5F2EB]'
                }`}
              >
                <HeartIcon className="h-[18px] w-[18px]" filled={Boolean(post.isLiked)} />
                <span className="font-mono tabular-nums">{post.likesCount ?? 0}</span>
              </button>

              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation()
                  inputRef.current?.focus()
                }}
                aria-label={t('activities.commentAria')}
                className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl px-3 py-1.5 text-[12.5px] font-semibold text-[#C8D3C8] transition-colors hover:bg-white/[0.07] hover:text-[#F5F2EB]"
              >
                <MessageCircleIcon className="h-[18px] w-[18px]" />
                <span className="font-mono tabular-nums">{post.commentsCount ?? 0}</span>
              </button>
            </div>

            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation()
                onSharePost?.(post)
              }}
              aria-label={t('activities.shareAria')}
              className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl px-3 py-1.5 text-[12.5px] font-semibold text-[#C8D3C8] transition-colors hover:bg-white/[0.07] hover:text-[#E2D7B5] active:scale-95"
            >
              <ShareIcon className="h-4 w-4" />
            </button>
          </div>

          {/* Daftar Komentar & Nested Replies */}
          <div className="space-y-3">
            <h4 className="text-[12.5px] font-semibold tracking-wide text-[#F5F2EB]/70">
              {t('activities.commentsCountLabel', { count: post.commentsCount ?? 0 })}
            </h4>

            {errorMsg && (
              <p
                role="alert"
                className="rounded-xl border border-rose-400/25 bg-rose-950/50 px-3 py-2 text-[12px] text-rose-200"
              >
                {errorMsg}
              </p>
            )}

            {isLoadingComments ? (
              <div className="space-y-2.5" aria-live="polite">
                {[1, 2].map((sk) => (
                  <div
                    key={sk}
                    className="h-16 animate-pulse rounded-2xl border border-white/[0.06] bg-white/[0.04]"
                  />
                ))}
              </div>
            ) : comments.length === 0 ? (
              <p className="rounded-2xl border border-white/[0.08] bg-white/[0.03] px-4 py-6 text-center text-[12.5px] text-[#C8D3C8]/75">
                {t('activities.commentsEmpty')}
              </p>
            ) : (
              <div className="max-h-72 space-y-3 overflow-y-auto overscroll-contain pr-1">
                {comments.map((comment) => (
                  <div key={comment.id} className="space-y-2">
                    {renderCommentRow(comment, false)}
                    {Array.isArray(comment.replies) && comment.replies.length > 0 && (
                      <div className="ml-6 space-y-2 border-l-2 border-[#8FB596]/25 pl-3 sm:ml-8">
                        {comment.replies.map((reply) => renderCommentRow(reply, true))}
                      </div>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Form Input Komentar / Balas Komentar */}
          {isLoggedIn ? (
            <form onSubmit={handleSubmitComment} className="space-y-2 pt-1">
              {replyTarget && (
                <div className="flex items-center justify-between gap-2 rounded-xl border border-[#8FB596]/30 bg-[#1B2B1F]/90 px-3 py-1.5 text-[11.5px] text-[#C8DEC9]">
                  <span className="truncate">
                    {t('activities.replyingTo', { name: replyTarget.userName })}
                  </span>
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation()
                      setReplyTarget(null)
                    }}
                    aria-label={t('activities.cancelReplyAria')}
                    className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-[#F5F2EB]/70 hover:bg-white/[0.1] hover:text-[#F5F2EB]"
                  >
                    <XIcon className="h-3.5 w-3.5" />
                  </button>
                </div>
              )}

              <div className="flex items-center gap-2">
                <input
                  ref={inputRef}
                  type="text"
                  id="input-activity-comment"
                  value={commentInput}
                  onChange={(e) => setCommentInput(e.target.value)}
                  placeholder={
                    replyTarget
                      ? t('activities.replyPlaceholder', { name: replyTarget.userName })
                      : t('activities.commentPlaceholder')
                  }
                  maxLength={1000}
                  className="liquid-glass-input min-h-[44px] flex-1 rounded-xl px-3.5 py-2 text-[13px] text-[#EBF0EB] placeholder:text-[#C8D3C8]/70"
                  required
                />
                <button
                  type="submit"
                  id="btn-submit-activity-comment"
                  disabled={isSubmitting || !commentInput.trim()}
                  aria-label={t('activities.sendCommentAria')}
                  className="apple-retro-cta flex h-11 w-11 shrink-0 items-center justify-center rounded-xl transition-transform active:scale-95 disabled:opacity-45"
                >
                  <SendIcon className="h-4 w-4" />
                </button>
              </div>
            </form>
          ) : (
            <button
              type="button"
              onClick={() => {
                onClose?.()
                onRequireLogin?.()
              }}
              className="w-full rounded-xl border border-[#8FB596]/30 bg-[#1A281E]/85 py-2.5 text-[12.5px] font-semibold text-[#EBF0EB] transition-colors hover:bg-[#223427]"
            >
              {t('activities.loginToComment')}
            </button>
          )}
        </div>
      )}
    </GlassModal>
  )
}

export default memo(ActivityDetailModal)
