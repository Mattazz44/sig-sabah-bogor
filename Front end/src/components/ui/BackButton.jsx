import { memo } from 'react'
import { motion, useReducedMotion } from 'framer-motion'
import { ArrowLeftIcon } from './VectorIcons'

/**
 * Tombol Kembali (<-) standar lintas perangkat (Mobile, Tablet, Desktop, & PWA standalone).
 * Tidak pernah disembunyikan pada breakpoint lebar dan dilengkapi efek tekan/hover halus.
 */
function BackButton({
  id,
  onClick,
  ariaLabel,
  title,
  label = null,
  variant = 'surface',
  className = '',
  iconClassName = 'h-5 w-5',
}) {
  const prefersReduced = useReducedMotion()

  const variantClasses =
    variant === 'glass'
      ? 'apple-glass-pill pointer-events-auto inline-flex h-11 min-w-[44px] items-center justify-center gap-2 rounded-full px-3 text-[13px] font-semibold text-[#F5F2EB] shadow-md transition-colors duration-150 hover:bg-white/[0.16] sm:px-4'
      : variant === 'compact'
        ? 'inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-[#F2ECE1]/10 bg-white/[0.06] text-[#F5F2EB]/85 transition-colors duration-150 hover:border-[#F2ECE1]/20 hover:bg-white/[0.12] hover:text-[#F5F2EB]'
        : 'inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl border border-[#F2ECE1]/10 bg-[#161E19] text-[#F5F2EB]/90 transition-colors duration-150 hover:border-[#F2ECE1]/22 hover:bg-[#1E2822] hover:text-[#F5F2EB]'

  return (
    <motion.button
      type="button"
      id={id}
      onClick={onClick}
      aria-label={ariaLabel}
      title={title || ariaLabel}
      whileTap={prefersReduced ? undefined : { scale: 0.92 }}
      whileHover={prefersReduced ? undefined : { scale: 1.05 }}
      transition={{ type: 'spring', stiffness: 460, damping: 24 }}
      className={`${variantClasses} ${className}`.trim()}
    >
      <ArrowLeftIcon className={iconClassName} />
      {label && <span className="hidden sm:inline">{label}</span>}
    </motion.button>
  )
}

export default memo(BackButton)
