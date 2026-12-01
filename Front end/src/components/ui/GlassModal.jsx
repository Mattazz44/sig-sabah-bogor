import { useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { XIcon } from './VectorIcons'
import { usePreferences } from '../../utils/preferences'

function getFocusableElements(container) {
  if (!container) return []
  return Array.from(
    container.querySelectorAll(
      'button:not([disabled]), [href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])',
    ),
  )
}

/**
 * Dialog modal bergaya Liquid Glass konsisten dengan LoginModal dan NotificationDrawer.
 * Menyediakan animasi masuk/keluar 60fps, Escape key, klik luar overlay yang aman, dan fokus aksesibel.
 */
export default function GlassModal({
  isOpen,
  onClose,
  overlayId,
  modalId,
  closeButtonId,
  titleId,
  closeAriaLabel,
  maxWidthClass = 'max-w-sm',
  children,
}) {
  const { t } = usePreferences()
  const resolvedCloseAriaLabel = closeAriaLabel || t('common.closeDialog')
  const cardRef = useRef(null)
  const previousFocusRef = useRef(null)
  const onCloseRef = useRef(onClose)
  const backdropMouseDownRef = useRef(false)

  useEffect(() => {
    onCloseRef.current = onClose
  }, [onClose])

  const [prevOpen, setPrevOpen] = useState(isOpen)
  const [isClosing, setIsClosing] = useState(false)
  const [isEntered, setIsEntered] = useState(isOpen)

  if (isOpen !== prevOpen) {
    setPrevOpen(isOpen)
    if (isOpen) {
      setIsClosing(false)
      setIsEntered(false)
    } else {
      setIsClosing(true)
    }
  }

  useEffect(() => {
    if (isOpen) {
      let nestedRafId = 0
      const rafId = requestAnimationFrame(() => {
        nestedRafId = requestAnimationFrame(() => {
          setIsEntered(true)
        })
      })
      return () => {
        cancelAnimationFrame(rafId)
        cancelAnimationFrame(nestedRafId)
      }
    }

    if (!isClosing) return undefined
    const timerId = setTimeout(() => {
      setIsClosing(false)
      setIsEntered(false)
    }, 240)
    return () => clearTimeout(timerId)
  }, [isOpen, isClosing])

  const shouldRender = isOpen || isClosing
  const isVisible = isOpen && isEntered && !isClosing

  useEffect(() => {
    if (!shouldRender) return undefined
    previousFocusRef.current = document.activeElement
    const focusTimer = window.setTimeout(() => {
      // Fokuskan kontainer dialog sekali saat modal dibuka agar tombol X tidak tertekan tak sengaja saat mengetik
      if (cardRef.current && !cardRef.current.contains(document.activeElement)) {
        cardRef.current.focus({ preventScroll: true })
      }
    }, 20)

    const handleKeyDown = (e) => {
      if (e.key === 'Escape' && onCloseRef.current) {
        onCloseRef.current()
        return
      }
      if (e.key === 'Tab') {
        const focusables = getFocusableElements(cardRef.current)
        if (focusables.length === 0) return
        const first = focusables[0]
        const last = focusables[focusables.length - 1]
        if (e.shiftKey && document.activeElement === first) {
          e.preventDefault()
          last.focus()
        } else if (!e.shiftKey && document.activeElement === last) {
          e.preventDefault()
          first.focus()
        }
      }
    }

    window.addEventListener('keydown', handleKeyDown)
    return () => {
      window.clearTimeout(focusTimer)
      window.removeEventListener('keydown', handleKeyDown)
      if (previousFocusRef.current instanceof HTMLElement) {
        previousFocusRef.current.focus()
      }
    }
  }, [shouldRender])

  if (!shouldRender) return null

  const handleBackdropMouseDown = (e) => {
    backdropMouseDownRef.current = e.target === e.currentTarget
  }

  const handleBackdropClick = (e) => {
    if (e.target === e.currentTarget && backdropMouseDownRef.current) {
      onCloseRef.current?.()
    }
    backdropMouseDownRef.current = false
  }

  const modalContent = (
    <div
      id={overlayId}
      onMouseDown={handleBackdropMouseDown}
      onClick={handleBackdropClick}
      className={`fixed inset-0 z-[2000] flex items-center justify-center bg-black/55 p-4 backdrop-blur-sm transition-opacity duration-200 ease-out sm:p-6 md:p-8 motion-reduce:transition-none ${
        isVisible ? 'opacity-100' : 'opacity-0'
      }`}
    >
      <div
        ref={cardRef}
        id={modalId}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        tabIndex={-1}
        onMouseDown={(e) => e.stopPropagation()}
        onClick={(e) => e.stopPropagation()}
        className={`liquid-glass-modal relative max-h-[85vh] w-full ${maxWidthClass} overflow-y-auto overscroll-contain rounded-3xl p-6 text-[#F5F2EB] outline-none transition-[opacity,transform] duration-[240ms] ease-out sm:p-7 motion-reduce:transition-none ${
          isVisible
            ? 'translate-y-0 scale-100 opacity-100'
            : 'translate-y-3 scale-95 opacity-0'
        }`}
      >
        <button
          type="button"
          id={closeButtonId}
          onClick={(e) => {
            e.stopPropagation()
            onCloseRef.current?.()
          }}
          aria-label={resolvedCloseAriaLabel}
          className="apple-glass-pill relative ml-auto flex h-9 w-9 items-center justify-center rounded-full text-[#F5F2EB] transition-colors duration-150 hover:bg-white/[0.12] active:scale-[0.97] before:absolute before:-inset-1"
        >
          <XIcon className="h-4 w-4" />
        </button>

        {children}
      </div>
    </div>
  )

  return typeof document !== 'undefined'
    ? createPortal(modalContent, document.body)
    : modalContent
}

