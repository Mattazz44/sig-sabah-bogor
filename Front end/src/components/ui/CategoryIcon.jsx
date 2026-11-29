import { ALL_CATEGORY, CATEGORY_ICON_TONES } from './categories'

export default function CategoryIcon({ category, isActive = false, className = 'h-3.5 w-3.5' }) {
  const toneClass = isActive
    ? 'text-current'
    : CATEGORY_ICON_TONES[category] || 'text-[#EBF0EB]/75'

  const combined = `shrink-0 ${className} ${toneClass}`

  if (category === 'Alam & Curug') {
    return (
      <svg
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
        aria-hidden="true"
        className={combined}
      >
        <path d="m12 3-7 10h4l-3 5h12l-3-5h4L12 3Z" />
        <path d="M12 18v3" />
      </svg>
    )
  }

  if (category === 'Taman Kota') {
    return (
      <svg
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
        aria-hidden="true"
        className={combined}
      >
        <circle cx="8" cy="8" r="4" />
        <path d="M8 12v8" />
        <path d="M13 12h8" />
        <path d="M13 15h8" />
        <path d="M14.5 15v5" />
        <path d="M19.5 15v5" />
      </svg>
    )
  }

  if (category === 'Rekreasi & Wahana') {
    return (
      <svg
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
        aria-hidden="true"
        className={combined}
      >
        <path d="M2 13c2-2 4-2 6 0s4 2 6 0 4-2 6 0 2 1 2 1" />
        <path d="M2 18c2-2 4-2 6 0s4 2 6 0 4-2 6 0 2 1 2 1" />
        <path d="M9 8a3 3 0 1 1 6 0" />
      </svg>
    )
  }

  if (category === 'Kuliner') {
    return (
      <svg
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
        aria-hidden="true"
        className={combined}
      >
        <path d="M6 2v7a3 3 0 0 0 6 0V2" />
        <path d="M9 2v20" />
        <path d="M18 22V2c-2.2 1.6-3 5-3 9h3" />
      </svg>
    )
  }

  if (category === 'Edukasi & Budaya') {
    return (
      <svg
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
        aria-hidden="true"
        className={combined}
      >
        <path d="m12 3 9 5H3l9-5Z" />
        <path d="M5 10v8" />
        <path d="M10 10v8" />
        <path d="M14 10v8" />
        <path d="M19 10v8" />
        <path d="M2 20h20" />
      </svg>
    )
  }

  if (category === ALL_CATEGORY) {
    return (
      <svg
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
        aria-hidden="true"
        className={combined}
      >
        <rect x="3" y="3" width="7" height="7" rx="1.5" />
        <rect x="14" y="3" width="7" height="7" rx="1.5" />
        <rect x="3" y="14" width="7" height="7" rx="1.5" />
        <rect x="14" y="14" width="7" height="7" rx="1.5" />
      </svg>
    )
  }

  return null
}
