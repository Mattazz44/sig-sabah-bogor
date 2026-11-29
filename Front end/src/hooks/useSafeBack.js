import { useCallback } from 'react'
import { useNavigate } from 'react-router-dom'

/**
 * Mengecek apakah tumpukan riwayat router internal masih memiliki halaman sebelumnya.
 * React Router menyimpan indeks urutan entri di `window.history.state.idx` (0 = halaman awal langsung).
 */
export function hasInternalRouterHistory() {
  if (typeof window === 'undefined') return false
  const idx = window.history.state?.idx
  if (typeof idx === 'number') {
    return idx > 0
  }
  return window.history.length > 1
}

/**
 * Hook navigasi kembali yang aman untuk semua ukuran layar & mode PWA standalone:
 * - Jika ada riwayat navigasi internal, kembali ke halaman sebelumnya (`navigate(-1)`).
 * - Jika halaman dibuka langsung tanpa riwayat sebelumnya, arahkan ke `fallbackPath` (default `/`).
 */
export function useSafeBack(fallbackPath = '/', onFallback) {
  const navigate = useNavigate()

  return useCallback(() => {
    if (hasInternalRouterHistory()) {
      navigate(-1)
      return
    }
    onFallback?.()
    navigate(fallbackPath, { replace: true })
  }, [navigate, fallbackPath, onFallback])
}
