import { useCallback, useEffect, useState } from 'react'

function readFavoritesFromStorage(storageKey) {
  try {
    const saved = localStorage.getItem(storageKey)
    if (saved) {
      const parsed = JSON.parse(saved)
      if (Array.isArray(parsed)) {
        return parsed
      }
    }
  } catch {
    // ignore storage read errors
  }
  return []
}

export function useFavorites(userKey = 'guest') {
  const storageKey = `sig_wisata_favorites_${userKey}`

  const [store, setStore] = useState(() => ({
    key: storageKey,
    items: readFavoritesFromStorage(storageKey),
  }))

  // Sinkronisasi tanpa setState-in-effect saat akun/storageKey berganti
  if (store.key !== storageKey) {
    setStore({
      key: storageKey,
      items: readFavoritesFromStorage(storageKey),
    })
  }

  const favorites = store.key === storageKey ? store.items : readFavoritesFromStorage(storageKey)

  useEffect(() => {
    if (store.key !== storageKey) return
    try {
      localStorage.setItem(storageKey, JSON.stringify(store.items))
    } catch {
      // ignore storage write errors
    }
  }, [store, storageKey])

  const toggleFavorite = useCallback(
    (slug) => {
      setStore((prev) => {
        const current = prev.key === storageKey ? prev.items : readFavoritesFromStorage(storageKey)
        const next = current.includes(slug)
          ? current.filter((s) => s !== slug)
          : [...current, slug]
        return { key: storageKey, items: next }
      })
    },
    [storageKey],
  )

  const isFavorite = useCallback((slug) => favorites.includes(slug), [favorites])

  return { favorites, toggleFavorite, isFavorite }
}
