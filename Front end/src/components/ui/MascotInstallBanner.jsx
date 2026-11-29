import { memo, useState } from 'react'
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion'
import { usePreferences } from '../../utils/preferences'
import { XIcon } from './VectorIcons'

function IosShareIcon({ className = 'h-3.5 w-3.5' }) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2.1"
      strokeLinecap="round"
      strokeLinejoin="round"
      className={className}
      aria-hidden="true"
    >
      <path d="M12 3v12" />
      <polyline points="7 8 12 3 17 8" />
      <path d="M5 13v6a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-6" />
    </svg>
  )
}

function MascotInstallBanner({
  isVisible = false,
  isIosSafari = false,
  canNativePrompt = false,
  liftAbovePeek = false,
  onInstall,
  onDismiss,
}) {
  const { t } = usePreferences()
  const prefersReduced = useReducedMotion()
  const [guideMode, setGuideMode] = useState(null) // null | 'ios-guide' | 'manual-guide'
  const [isPrompting, setIsPrompting] = useState(false)

  const handleInstallClick = async () => {
    if (isPrompting) return
    setIsPrompting(true)
    try {
      const outcome = await onInstall?.()
      if (outcome === 'ios-guide' || outcome === 'manual-guide') {
        setGuideMode(outcome)
      }
    } finally {
      setIsPrompting(false)
    }
  }

  return (
    <AnimatePresence>
      {isVisible && (
        <motion.aside
          id="mascot-install-banner"
          role="region"
          aria-label={t('install.bannerAria')}
          data-ios={isIosSafari ? 'true' : 'false'}
          data-native-prompt={canNativePrompt ? 'true' : 'false'}
          initial={prefersReduced ? { opacity: 0 } : { opacity: 0, y: 24, scale: 0.97 }}
          animate={{ opacity: 1, y: 0, scale: 1 }}
          exit={prefersReduced ? { opacity: 0 } : { opacity: 0, y: 18, scale: 0.97 }}
          transition={{ duration: 0.36, ease: [0.22, 1, 0.36, 1] }}
          className={`pointer-events-auto fixed inset-x-3 z-[940] mx-auto max-w-md md:inset-x-auto md:right-20 md:bottom-[92px] md:mx-0 md:w-[348px] lg:w-[368px] will-change-transform ${
            liftAbovePeek ? 'bottom-[178px]' : 'bottom-[88px]'
          }`}
        >
          <div className="relative overflow-hidden rounded-2xl border border-white/[0.14] bg-[#161E19]/95 p-3 text-[#F5F2EB] shadow-[0_18px_40px_-10px_rgba(0,0,0,0.68)] backdrop-blur-xl">
            <div className="flex items-center gap-3">
              {/* Maskot Rusa dengan gerakan memantul & melambai lembut */}
              <motion.div
                id="install-banner-mascot"
                aria-hidden="true"
                animate={
                  prefersReduced
                    ? undefined
                    : {
                        y: [0, -3.5, 0],
                        rotate: [0, -3.5, 2.5, 0],
                      }
                }
                transition={
                  prefersReduced
                    ? undefined
                    : {
                        duration: 3.1,
                        repeat: Infinity,
                        ease: 'easeInOut',
                      }
                }
                className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-[#202C24] p-1 shadow-inner will-change-transform"
              >
                <img
                  src="/assets/mascot/mascot-happy.svg"
                  alt=""
                  width={48}
                  height={48}
                  loading="lazy"
                  decoding="async"
                  draggable={false}
                  className="h-full w-full object-contain"
                />
              </motion.div>

              {/* Kolom konten: Header (Judul + Tutup) & Baris bawah (Deskripsi + CTA) */}
              <div className="min-w-0 flex-1">
                <div className="flex items-start justify-between gap-2">
                  <h2 className="text-[13.5px] font-semibold leading-snug tracking-tight text-[#F5F2EB]">
                    {t('install.title')}
                  </h2>
                  <button
                    type="button"
                    id="btn-dismiss-install-banner"
                    onClick={onDismiss}
                    aria-label={t('install.closeAria')}
                    className="relative -mt-0.5 -mr-1 flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-[#9BA89F] transition-colors duration-150 hover:bg-white/[0.1] hover:text-[#F5F2EB] active:scale-[0.94] before:absolute before:-inset-1.5"
                  >
                    <XIcon className="h-3.5 w-3.5" />
                  </button>
                </div>

                <div className="mt-1 flex items-center justify-between gap-2.5">
                  <p className="min-w-0 flex-1 text-[11.5px] leading-snug text-[#B8C4BC]">
                    {t('install.subtitle')}
                  </p>
                  <motion.button
                    type="button"
                    id="btn-install-pwa"
                    disabled={isPrompting}
                    whileTap={prefersReduced ? undefined : { scale: 0.96 }}
                    onClick={handleInstallClick}
                    className="shrink-0 rounded-xl bg-[#F2ECE1] px-3.5 py-2 text-[12px] font-semibold text-[#141A14] shadow-sm transition-colors duration-150 hover:bg-[#E7DFD1] disabled:opacity-60"
                  >
                    {t('install.cta')}
                  </motion.button>
                </div>
              </div>
            </div>

            {/* Instruksi visual khusus Safari iOS / browser tanpa beforeinstallprompt */}
            <AnimatePresence initial={false}>
              {guideMode && (
                <motion.div
                  id="install-ios-guide"
                  role="status"
                  aria-live="polite"
                  initial={prefersReduced ? { opacity: 0 } : { opacity: 0, height: 0 }}
                  animate={{ opacity: 1, height: 'auto' }}
                  exit={prefersReduced ? { opacity: 0 } : { opacity: 0, height: 0 }}
                  transition={{ duration: 0.22, ease: [0.22, 1, 0.36, 1] }}
                  className="overflow-hidden"
                >
                  <div className="mt-2.5 flex items-center gap-2 rounded-xl bg-white/[0.06] px-3 py-2 text-[11.5px] leading-snug text-[#E2EAE4]">
                    <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-lg bg-[#DFAA63]/20 text-[#DFAA63]">
                      <IosShareIcon className="h-3.5 w-3.5" />
                    </span>
                    <p className="min-w-0 flex-1">
                      {guideMode === 'ios-guide'
                        ? t('install.iosInstruction')
                        : t('install.browserInstruction')}
                    </p>
                  </div>
                </motion.div>
              )}
            </AnimatePresence>
          </div>
        </motion.aside>
      )}
    </AnimatePresence>
  )
}

export default memo(MascotInstallBanner)
