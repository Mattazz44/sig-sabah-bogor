// Pure UI constants shared by sidebar, filter pills, admin, and map pins.

export const ALL_CATEGORY = 'Semua'

export const DESTINATION_CATEGORIES = [
  'Alam & Curug',
  'Taman Kota',
  'Rekreasi & Wahana',
  'Kuliner',
  'Edukasi & Budaya',
]

export const CATEGORIES = [ALL_CATEGORY, ...DESTINATION_CATEGORIES]

export const CATEGORY_COLORS = {
  'Alam & Curug': 'var(--color-pin-alam)',
  'Taman & Alam': 'var(--color-pin-alam)',
  'Wisata Alam': 'var(--color-pin-alam)',
  Agrowisata: 'var(--color-pin-alam)',
  'Taman Kota': 'var(--color-pin-taman)',
  'Ruang Publik': 'var(--color-pin-taman)',
  'Rekreasi & Wahana': 'var(--color-pin-rekreasi)',
  'Rekreasi Keluarga': 'var(--color-pin-rekreasi)',
  Kuliner: 'var(--color-pin-kuliner)',
  Belanja: 'var(--color-pin-kuliner)',
  'Edukasi & Budaya': 'var(--color-pin-edukasi)',
  'Sejarah & Budaya': 'var(--color-pin-edukasi)',
  Edukasi: 'var(--color-pin-edukasi)',
  Landmark: 'var(--color-pin-edukasi)',
  'Kampung Wisata': 'var(--color-pin-edukasi)',
}

export const CATEGORY_RGB = {
  'Alam & Curug': '31, 138, 91',
  'Taman & Alam': '31, 138, 91',
  'Wisata Alam': '31, 138, 91',
  Agrowisata: '31, 138, 91',
  'Taman Kota': '101, 163, 13',
  'Ruang Publik': '101, 163, 13',
  'Rekreasi & Wahana': '14, 165, 233',
  'Rekreasi Keluarga': '14, 165, 233',
  Kuliner: '239, 138, 34',
  Belanja: '239, 138, 34',
  'Edukasi & Budaya': '226, 72, 154',
  'Sejarah & Budaya': '226, 72, 154',
  Edukasi: '226, 72, 154',
  Landmark: '226, 72, 154',
  'Kampung Wisata': '226, 72, 154',
}

// Warna aksen ikon kategori di pill filter gelap (vs teks gelap saat pill aktif)
export const CATEGORY_ICON_TONES = {
  [ALL_CATEGORY]: 'text-[#EBF0EB]/80',
  'Alam & Curug': 'text-[#4ADE80]',
  'Taman Kota': 'text-[#A3E635]',
  'Rekreasi & Wahana': 'text-[#38BDF8]',
  Kuliner: 'text-[#FB923C]',
  'Edukasi & Budaya': 'text-[#F472B6]',
}

// White glyphs drawn in a 24x24 viewBox, used inside map pins.
const GLYPH_ALAM =
  '<path fill="#fff" d="M12 2 5 12h4l-3.5 5h13L15 12h4L12 2Z"/><rect fill="#fff" x="10.75" y="17" width="2.5" height="5" rx="1"/>'
const GLYPH_TAMAN =
  '<circle fill="#fff" cx="8.5" cy="8" r="4.2"/><rect fill="#fff" x="7.4" y="11.5" width="2.2" height="8.5" rx="1"/><rect fill="#fff" x="12.5" y="11.5" width="9" height="2" rx="1"/><rect fill="#fff" x="12.5" y="14.5" width="9" height="2" rx="1"/><rect fill="#fff" x="13.8" y="16" width="1.8" height="4" rx="0.8"/><rect fill="#fff" x="18.4" y="16" width="1.8" height="4" rx="0.8"/>'
const GLYPH_REKREASI =
  '<g fill="none" stroke="#fff" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M2.5 14c1.8-1.8 3.7-1.8 5.5 0s3.7 1.8 5.5 0 3.7-1.8 5.5 0 2 1 2.5 1"/><path d="M2.5 19c1.8-1.8 3.7-1.8 5.5 0s3.7 1.8 5.5 0 3.7-1.8 5.5 0 2 1 2.5 1"/><path d="M8.5 9.5a3.5 3.5 0 1 1 7 0"/></g>'
const GLYPH_KULINER =
  '<g fill="none" stroke="#fff" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M6 2v7a3 3 0 0 0 6 0V2M9 2v20"/><path d="M18 22V2c-2.2 1.6-3 5-3 9h3"/></g>'
const GLYPH_EDUKASI =
  '<path fill="#fff" d="M12 2 2 8v2h20V8L12 2Z"/><rect fill="#fff" x="4" y="11" width="2.6" height="7"/><rect fill="#fff" x="10.7" y="11" width="2.6" height="7"/><rect fill="#fff" x="17.4" y="11" width="2.6" height="7"/><rect fill="#fff" x="2" y="19" width="20" height="3"/>'

export const CATEGORY_GLYPHS = {
  'Alam & Curug': GLYPH_ALAM,
  'Taman & Alam': GLYPH_ALAM,
  'Wisata Alam': GLYPH_ALAM,
  Agrowisata: GLYPH_ALAM,
  'Taman Kota': GLYPH_TAMAN,
  'Ruang Publik': GLYPH_TAMAN,
  'Rekreasi & Wahana': GLYPH_REKREASI,
  'Rekreasi Keluarga': GLYPH_REKREASI,
  Kuliner: GLYPH_KULINER,
  Belanja: GLYPH_KULINER,
  'Edukasi & Budaya': GLYPH_EDUKASI,
  'Sejarah & Budaya': GLYPH_EDUKASI,
  Edukasi: GLYPH_EDUKASI,
  Landmark: GLYPH_EDUKASI,
  'Kampung Wisata': GLYPH_EDUKASI,
}
