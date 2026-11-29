import { useCallback, useEffect, useState } from 'react'

const DISMISSED_SESSION_KEY = 'sabah_install_banner_dismissed_v1'

export function isRunningStandalone() {
  if (typeof window === 'undefined') return false
  return Boolean(
    window.matchMedia?.('(display-mode: standalone)')?.matches ||
      window.matchMedia?.('(display-mode: fullscreen)')?.matches ||
      window.navigator?.standalone === true,
  )
}

export function isIosSafariDevice() {
  if (typeof window === 'undefined') return false
  const ua = window.navigator.userAgent || ''
  const isIos =
    /iPad|iPhone|iPod/i.test(ua) ||
    (window.navigator.platform === 'MacIntel' && window.navigator.maxTouchPoints > 1)
  const isNonSafariIos = /CriOS|FxiOS|OPiOS|EdgiOS/i.test(ua)
  return isIos && !isNonSafariIos
}

function readDismissedFromSession() {
  if (typeof window === 'undefined') return false
  try {
    return window.sessionStorage.getItem(DISMISSED_SESSION_KEY) === '1'
  } catch {
    return false
  }
}

/**
 * Hook ringan untuk menangkap event `beforeinstallprompt` sejak awal boot aplikasi,
 * mendeteksi Safari iOS, menyembunyikan otomatis bila sudah standalone / di-dismiss
 * pada sesi ini, serta menunda kemunculan banner agar tidak mengganggu FCP & detik pertama.
 */
export function usePwaInstall({ delayMs = 3500, disabled = false } = {}) {
  const [deferredPrompt, setDeferredPrompt] = useState(null)
  const [isStandalone, setIsStandalone] = useState(isRunningStandalone)
  const [isDismissed, setIsDismissed] = useState(readDismissedFromSession)
  const [isDelayElapsed, setIsDelayElapsed] = useState(false)
  const [isIosSafari] = useState(isIosSafariDevice)

  useEffect(() => {
    if (typeof window === 'undefined') return undefined

    const handleBeforeInstallPrompt = (e) => {
      e.preventDefault()
      setDeferredPrompt(e)
    }

    const handleAppInstalled = () => {
      setIsStandalone(true)
      setDeferredPrompt(null)
    }

    const mql = window.matchMedia?.('(display-mode: standalone)')
    const handleDisplayModeChange = (event) => {
      if (event.matches) setIsStandalone(true)
    }

    window.addEventListener('beforeinstallprompt', handleBeforeInstallPrompt)
    window.addEventListener('appinstalled', handleAppInstalled)
    mql?.addEventListener?.('change', handleDisplayModeChange)

    return () => {
      window.removeEventListener('beforeinstallprompt', handleBeforeInstallPrompt)
      window.removeEventListener('appinstalled', handleAppInstalled)
      mql?.removeEventListener?.('change', handleDisplayModeChange)
    }
  }, [])

  useEffect(() => {
    if (isStandalone || isDismissed) return undefined
    const timerId = window.setTimeout(() => {
      setIsDelayElapsed(true)
    }, delayMs)
    return () => window.clearTimeout(timerId)
  }, [delayMs, isStandalone, isDismissed])

  const dismiss = useCallback(() => {
    setIsDismissed(true)
    try {
      window.sessionStorage.setItem(DISMISSED_SESSION_KEY, '1')
    } catch {
      // Abaikan bila sessionStorage dibatasi
    }
  }, [])

  const triggerInstall = useCallback(async () => {
    if (deferredPrompt) {
      try {
        await deferredPrompt.prompt()
        const choice = await deferredPrompt.userChoice
        setDeferredPrompt(null)
        if (choice?.outcome === 'accepted') {
          setIsStandalone(true)
          return 'accepted'
        }
        return 'dismissed'
      } catch {
        setDeferredPrompt(null)
        return isIosSafari ? 'ios-guide' : 'manual-guide'
      }
    }
    return isIosSafari ? 'ios-guide' : 'manual-guide'
  }, [deferredPrompt, isIosSafari])

  const isVisible = !disabled && !isStandalone && !isDismissed && isDelayElapsed

  return {
    isVisible,
    isStandalone,
    isIosSafari,
    canNativePrompt: Boolean(deferredPrompt),
    triggerInstall,
    dismiss,
  }
}
