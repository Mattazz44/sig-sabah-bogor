import { memo, useId } from 'react'
import { motion, useReducedMotion } from 'framer-motion'
import { usePreferences } from '../../utils/preferences'

export interface MascotWritingAnimationProps {
  /** Ukuran komponen dalam piksel (disarankan 140 - 180) */
  size?: number
  className?: string
  label?: string
  id?: string
}

const LOOP_DURATION = 3.8

/**
 * Ilustrasi & animasi interaktif Maskot Rusa Tutul Sabah Bogor sedang menulis artikel wisata.
 * Menggunakan transform & stroke GPU-accelerated (60fps) serta mematuhi prefers-reduced-motion.
 */
function MascotWritingAnimation({
  size = 164,
  className = '',
  label,
  id = 'mascot-writing-animation',
}: MascotWritingAnimationProps) {
  const { t } = usePreferences()
  const prefersReduced = useReducedMotion() ?? false
  const rawUid = useId().replace(/:/g, '')
  const clipId = `sabah-writing-clip-${rawUid}`
  const glowId = `sabah-writing-glow-${rawUid}`

  const ariaLabel = label || t('mascot.writing')

  return (
    <motion.div
      id={id}
      data-mascot-variant="writing"
      data-reduced-motion={prefersReduced ? 'true' : 'false'}
      whileHover={prefersReduced ? undefined : { scale: 1.035 }}
      whileTap={prefersReduced ? undefined : { scale: 0.97 }}
      transition={{ type: 'spring', stiffness: 360, damping: 24 }}
      style={{ width: size, height: size }}
      className={`relative inline-flex shrink-0 items-center justify-center select-none ${className}`}
    >
      {/* Aura latar hijau gelap lembut agar menyatu harmonis dengan kartu empty state */}
      <span
        aria-hidden="true"
        className="pointer-events-none absolute inset-2 rounded-full bg-[#86efac]/[0.08] blur-xl"
      />

      <svg
        viewBox="0 0 160 160"
        width={size}
        height={size}
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        role="img"
        aria-label={ariaLabel}
        className="relative z-10 h-full w-full overflow-visible drop-shadow-[0_14px_26px_rgba(0,0,0,0.42)]"
      >
        <defs>
          <clipPath id={clipId}>
            <circle cx="80" cy="80" r="68" />
          </clipPath>
          <radialGradient id={glowId} cx="50%" cy="42%" r="58%">
            <stop offset="0%" stopColor="#26392A" />
            <stop offset="68%" stopColor="#1B281E" />
            <stop offset="100%" stopColor="#141E16" />
          </radialGradient>
        </defs>

        {/* Medali latar kanopi gelap yang menyatu dengan kartu Aktivitas */}
        <circle cx="80" cy="80" r="68" fill={`url(#${glowId})`} />
        <circle
          cx="80"
          cy="80"
          r="67.2"
          stroke="#86efac"
          strokeOpacity="0.24"
          strokeWidth="1.5"
        />

        {/* Konten dalam bingkai lingkaran (kontur topografi Bogor + bahu & tubuh maskot) */}
        <g clipPath={`url(#${clipId})`}>
          <path
            d="M 10 112 Q 46 96 82 106 T 152 98"
            stroke="#76937A"
            strokeOpacity="0.22"
            strokeWidth="1.5"
            strokeLinecap="round"
          />
          <path
            d="M 14 126 Q 54 112 90 122 T 152 114"
            stroke="#86efac"
            strokeOpacity="0.12"
            strokeWidth="1.4"
            strokeLinecap="round"
          />

          {/* Bahu, tubuh krem, bintik tutul, dan syal hijau sage khas Maskot Sabah Bogor */}
          <path
            d="M 42 152 C 44 123 55 106 68 101 H 92 C 105 106 116 123 118 152 Z"
            fill="#F2EFE9"
          />
          <path
            d="M 42 152 C 44 123 55 106 68 101 H 77 C 72 117 69 135 69 152 Z"
            fill="#76937A"
            fillOpacity="0.22"
          />
          <circle cx="56" cy="126" r="2.6" fill="#C5A868" fillOpacity="0.7" />
          <circle cx="104" cy="124" r="2.4" fill="#76937A" fillOpacity="0.52" />
          {/* Syal explorer sage */}
          <path
            d="M 56 102 C 63 110 97 110 104 102 L 108 111 C 96 119 64 119 52 111 Z"
            fill="#76937A"
          />
          <path
            d="M 59 106.5 C 70 112 90 112 101 106.5"
            stroke="#1E2B20"
            strokeOpacity="0.42"
            strokeWidth="1.5"
            strokeLinecap="round"
          />
        </g>

        {/* Kepala Maskot Rusa Tutul Sabah Bogor (mengangguk antusias mengikuti irama menulis) */}
        <motion.g
          style={{ transformOrigin: '80px 96px' }}
          animate={
            prefersReduced
              ? undefined
              : {
                  rotate: [0, -2.6, 1.4, -2.1, 0.8, 0],
                  y: [0, 1.8, -0.4, 1.4, 0.2, 0],
                }
          }
          transition={{
            duration: LOOP_DURATION,
            repeat: Infinity,
            ease: 'easeInOut',
          }}
        >
          {/* Tanduk bercabang emas */}
          <g stroke="#C5A868" strokeWidth="3.2" strokeLinecap="round" strokeLinejoin="round">
            <path d="M 64 52 C 56 40 50 30 55 18" />
            <path d="M 55.5 34 C 61 31.2 64.8 26.8 66.8 21.5" />
            <path d="M 53.5 27.5 C 47.5 26 44 23.4 42 19.5" />
            <path d="M 96 52 C 104 40 110 30 105 18" />
            <path d="M 104.5 34 C 99 31.2 95.2 26.8 93.2 21.5" />
            <path d="M 106.5 27.5 C 112.5 26 116 23.4 118 19.5" />
          </g>

          {/* Telinga kiri bergerak halus */}
          <motion.g
            style={{ transformOrigin: '58px 62px' }}
            animate={prefersReduced ? undefined : { rotate: [0, -7, 2.5, -4, 0] }}
            transition={{
              duration: LOOP_DURATION,
              repeat: Infinity,
              ease: 'easeInOut',
            }}
          >
            <path
              d="M 59 57 C 45 50.5 34.5 54.5 34.5 63.5 C 34.5 70 46 72.5 58 68.5 Z"
              fill="#F2EFE9"
              stroke="#1E2B20"
              strokeWidth="1.8"
              strokeLinejoin="round"
            />
            <path
              d="M 55 60.2 C 46.5 57 40 59 40 63.5 C 40 66.8 46.5 68 54.5 65.5 Z"
              fill="#76937A"
            />
          </motion.g>

          {/* Telinga kanan bergerak halus */}
          <motion.g
            style={{ transformOrigin: '102px 62px' }}
            animate={prefersReduced ? undefined : { rotate: [0, 7, -2.5, 4, 0] }}
            transition={{
              duration: LOOP_DURATION,
              repeat: Infinity,
              ease: 'easeInOut',
            }}
          >
            <path
              d="M 101 57 C 115 50.5 125.5 54.5 125.5 63.5 C 125.5 70 114 72.5 102 68.5 Z"
              fill="#F2EFE9"
              stroke="#1E2B20"
              strokeWidth="1.8"
              strokeLinejoin="round"
            />
            <path
              d="M 105 60.2 C 113.5 57 120 59 120 63.5 C 120 66.8 113.5 68 105.5 65.5 Z"
              fill="#76937A"
            />
          </motion.g>

          {/* Wajah utama Rusa Tutul */}
          <path
            d="M 55 62 C 55 46.5 105 46.5 105 62 C 105 81.5 95 100 80 104 C 65 100 55 81.5 55 62 Z"
            fill="#F2EFE9"
            stroke="#1E2B20"
            strokeWidth="2"
          />
          <path
            d="M 80 48 C 64 48 55 53 55 62 C 55 81.5 65 100 80 104 C 72 93.5 69.5 78 70.8 62 C 71.5 54.5 74.8 50 80 48 Z"
            fill="#76937A"
            fillOpacity="0.16"
          />

          {/* Topi penjelajah sage + pita emas */}
          <path
            d="M 59 54.5 C 60.5 42 99.5 42 101 54.5 Z"
            fill="#76937A"
            stroke="#1E2B20"
            strokeWidth="1.8"
            strokeLinejoin="round"
          />
          <path
            d="M 55.5 55.2 Q 80 50 104.5 55.2"
            stroke="#1E2B20"
            strokeWidth="2.8"
            strokeLinecap="round"
          />
          <path
            d="M 62 52.2 Q 80 48.6 98 52.2"
            stroke="#C5A868"
            strokeWidth="2.2"
            strokeLinecap="round"
          />

          {/* Bintik tutul khas di dahi */}
          <circle cx="80" cy="60.5" r="1.85" fill="#C5A868" />
          <circle cx="73.2" cy="62.8" r="1.45" fill="#76937A" fillOpacity="0.72" />
          <circle cx="86.8" cy="62.8" r="1.45" fill="#76937A" fillOpacity="0.72" />

          {/* Mata ceria menatap buku catatan */}
          <circle cx="68.5" cy="73.5" r="3.6" fill="#1E2B20" />
          <circle cx="69.8" cy="72" r="1.35" fill="#F2EFE9" />
          <circle cx="67.1" cy="74.8" r="0.75" fill="#86efac" />
          <circle cx="91.5" cy="73.5" r="3.6" fill="#1E2B20" />
          <circle cx="92.8" cy="72" r="1.35" fill="#F2EFE9" />
          <circle cx="90.1" cy="74.8" r="0.75" fill="#86efac" />

          {/* Rona pipi hangat */}
          <ellipse cx="61.5" cy="80.5" rx="4.2" ry="2.2" fill="#C5A868" fillOpacity="0.45" />
          <ellipse cx="98.5" cy="80.5" rx="4.2" ry="2.2" fill="#C5A868" fillOpacity="0.45" />

          {/* Moncong, hidung, dan senyum ceria */}
          <ellipse cx="80" cy="88" rx="11" ry="7.8" fill="#F2EFE9" />
          <path
            d="M 75.5 84.5 C 75.5 82.6 84.5 82.6 84.5 84.5 C 84.5 86.6 82 88.4 80 88.4 C 78 88.4 75.5 86.6 75.5 84.5 Z"
            fill="#1E2B20"
          />
          <path
            d="M 73.5 91.5 Q 80 97.6 86.5 91.5 Z"
            fill="#1E2B20"
          />
          <path
            d="M 76.5 94.4 Q 80 96.2 83.5 94.4"
            stroke="#C5A868"
            strokeWidth="1.6"
            strokeLinecap="round"
            fill="none"
          />
        </motion.g>

        {/* Buku Catatan / Lembar Artikel Terbuka di Depan Maskot */}
        <g>
          {/* Sampul belakang buku catatan sage */}
          <rect
            x="38"
            y="108"
            width="78"
            height="42"
            rx="7"
            fill="#47634D"
            stroke="#1E2B20"
            strokeWidth="2"
          />
          {/* Halaman kertas kiri & kanan */}
          <path
            d="M 43 112.5 Q 60 110 77 113.5 V 146.5 Q 60 143.5 43 146.5 Z"
            fill="#F5F2EB"
            stroke="#1E2B20"
            strokeWidth="1.5"
            strokeLinejoin="round"
          />
          <path
            d="M 77 113.5 Q 94 110 111 112.5 V 146.5 Q 94 143.5 77 146.5 Z"
            fill="#EDE7DA"
            stroke="#1E2B20"
            strokeWidth="1.5"
            strokeLinejoin="round"
          />
          {/* Pita pembatas buku emas */}
          <path
            d="M 75 112 H 79 V 125 L 77 122.5 L 75 125 Z"
            fill="#C5A868"
            stroke="#1E2B20"
            strokeWidth="1"
            strokeLinejoin="round"
          />

          {/* Ilustrasi kecil peta/foto di halaman kiri buku */}
          <rect
            x="48"
            y="117.5"
            width="23"
            height="12"
            rx="2.5"
            fill="#76937A"
            fillOpacity="0.32"
            stroke="#76937A"
            strokeWidth="1"
          />
          <path
            d="M 51 127 L 56 121.5 L 60.5 125.5 L 64.5 122 L 68.5 127"
            stroke="#1E2B20"
            strokeOpacity="0.58"
            strokeWidth="1.3"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          <circle cx="65.5" cy="120.5" r="1.5" fill="#C5A868" />
          <line
            x1="49"
            y1="134.5"
            x2="68"
            y2="134.5"
            stroke="#1E2B20"
            strokeOpacity="0.45"
            strokeWidth="1.8"
            strokeLinecap="round"
          />
          <line
            x1="49"
            y1="139.5"
            x2="63"
            y2="139.5"
            stroke="#1E2B20"
            strokeOpacity="0.32"
            strokeWidth="1.8"
            strokeLinecap="round"
          />

          {/* 3 Baris Tulisan Artikel pada Halaman Kanan yang Muncul Perlahan Saat Pena Menulis */}
          <motion.path
            d="M 83 121 H 105"
            stroke="#1E2B20"
            strokeOpacity="0.78"
            strokeWidth="2.1"
            strokeLinecap="round"
            initial={{ pathLength: prefersReduced ? 1 : 0 }}
            animate={
              prefersReduced
                ? { pathLength: 1 }
                : { pathLength: [0, 1, 1, 1, 0] }
            }
            transition={{
              duration: LOOP_DURATION,
              times: [0, 0.28, 0.86, 0.94, 1],
              repeat: Infinity,
              ease: 'easeInOut',
            }}
          />
          <motion.path
            d="M 83 128.5 H 103"
            stroke="#1E2B20"
            strokeOpacity="0.68"
            strokeWidth="2.1"
            strokeLinecap="round"
            initial={{ pathLength: prefersReduced ? 1 : 0 }}
            animate={
              prefersReduced
                ? { pathLength: 1 }
                : { pathLength: [0, 0, 1, 1, 0] }
            }
            transition={{
              duration: LOOP_DURATION,
              times: [0, 0.3, 0.58, 0.94, 1],
              repeat: Infinity,
              ease: 'easeInOut',
            }}
          />
          <motion.path
            d="M 83 136 H 99"
            stroke="#2E5E3E"
            strokeOpacity="0.88"
            strokeWidth="2.1"
            strokeLinecap="round"
            initial={{ pathLength: prefersReduced ? 1 : 0 }}
            animate={
              prefersReduced
                ? { pathLength: 1 }
                : { pathLength: [0, 0, 0, 1, 1, 0] }
            }
            transition={{
              duration: LOOP_DURATION,
              times: [0, 0.3, 0.6, 0.85, 0.94, 1],
              repeat: Infinity,
              ease: 'easeInOut',
            }}
          />

          {/* Tangan kiri menopang tepi buku catatan */}
          <ellipse
            cx="41.5"
            cy="128"
            rx="5.5"
            ry="6.8"
            transform="rotate(14 41.5 128)"
            fill="#F2EFE9"
            stroke="#1E2B20"
            strokeWidth="1.8"
          />
        </g>

        {/* Tangan Kanan + Pena Bulu Daun (Quill) Mengayun Halus Menulis Baris Artikel */}
        <motion.g
          style={{ transformOrigin: '104px 124px' }}
          animate={
            prefersReduced
              ? undefined
              : {
                  x: [-14, 5, -14, 3, -14, -1, -14],
                  y: [-5, -5, 2.5, 2.5, 10, 10, -5],
                  rotate: [-5, 4, -4, 3, -5, 2, -5],
                }
          }
          transition={{
            duration: LOOP_DURATION,
            times: [0, 0.28, 0.31, 0.58, 0.61, 0.86, 1],
            repeat: Infinity,
            ease: 'easeInOut',
          }}
        >
          {/* Bulu pena hijau segar (#86efac) + batang emas (#C5A868) */}
          <path
            d="M 111 112 C 117 97 128 87 139 83 C 136 96 128 107 115 115 Z"
            fill="#86efac"
            stroke="#1E2B20"
            strokeWidth="1.6"
            strokeLinejoin="round"
          />
          <path
            d="M 113 113 Q 124 99 135 88"
            stroke="#1E2B20"
            strokeOpacity="0.55"
            strokeWidth="1.25"
            strokeLinecap="round"
          />
          {/* Batang pena & ujung nib */}
          <path
            d="M 101 123 L 114 110 L 118 114 L 105 127 Z"
            fill="#C5A868"
            stroke="#1E2B20"
            strokeWidth="1.5"
            strokeLinejoin="round"
          />
          <path
            d="M 101 123 L 97.5 128.5 L 105 127 Z"
            fill="#1E2B20"
          />
          {/* Tangan kanan rusa memegang pena */}
          <ellipse
            cx="114.5"
            cy="121"
            rx="6"
            ry="7.2"
            transform="rotate(-24 114.5 121)"
            fill="#F2EFE9"
            stroke="#1E2B20"
            strokeWidth="1.8"
          />
        </motion.g>

        {/* Efek Kilauan (Sparkle) Hijau Aksen (#86efac) di Sekitar Ujung Pena & Ide Menulis */}
        <motion.g
          style={{ transformOrigin: '126px 76px' }}
          animate={
            prefersReduced
              ? { opacity: 0.9 }
              : {
                  opacity: [0.35, 1, 0.45, 1, 0.35],
                  scale: [0.78, 1.16, 0.85, 1.12, 0.78],
                }
          }
          transition={{
            duration: 2.6,
            repeat: Infinity,
            ease: 'easeInOut',
          }}
        >
          <path
            d="M 126 67 L 128.1 73.2 L 134 75.3 L 128.1 77.4 L 126 83.6 L 123.9 77.4 L 118 75.3 L 123.9 73.2 Z"
            fill="#86efac"
          />
        </motion.g>

        <motion.g
          style={{ transformOrigin: '104px 104px' }}
          animate={
            prefersReduced
              ? { opacity: 0.85 }
              : {
                  opacity: [0.25, 0.95, 0.25],
                  scale: [0.7, 1.15, 0.7],
                  y: [0, -3.5, 0],
                }
          }
          transition={{
            duration: 2.1,
            delay: 0.45,
            repeat: Infinity,
            ease: 'easeInOut',
          }}
        >
          <path
            d="M 104 98 L 105.4 102 L 109.4 103.4 L 105.4 104.8 L 104 108.8 L 102.6 104.8 L 98.6 103.4 L 102.6 102 Z"
            fill="#86efac"
          />
        </motion.g>

        <motion.circle
          cx="29"
          cy="43"
          r="2.6"
          fill="#86efac"
          animate={
            prefersReduced
              ? { opacity: 0.75 }
              : { opacity: [0.3, 0.95, 0.3], scale: [0.8, 1.2, 0.8] }
          }
          transition={{ duration: 3, delay: 0.9, repeat: Infinity, ease: 'easeInOut' }}
          style={{ transformOrigin: '29px 43px' }}
        />

        <motion.path
          d="M 33 88 L 34.4 91.8 L 38.2 93.2 L 34.4 94.6 L 33 98.4 L 31.6 94.6 L 27.8 93.2 L 31.6 91.8 Z"
          fill="#C5A868"
          animate={
            prefersReduced
              ? { opacity: 0.8 }
              : { opacity: [0.3, 0.95, 0.3], scale: [0.82, 1.1, 0.82] }
          }
          transition={{ duration: 3.2, delay: 1.2, repeat: Infinity, ease: 'easeInOut' }}
          style={{ transformOrigin: '33px 93.2px' }}
        />
      </svg>
    </motion.div>
  )
}

export default memo(MascotWritingAnimation)
