import { useCallback, useEffect, useRef, useState } from 'react'
import { Capacitor } from '@capacitor/core'
import { Geolocation } from '@capacitor/geolocation'

export const BOGOR_CENTER = [-6.598, 106.805] // Pusat Kota Bogor untuk default viewport peta

/**
 * Hook untuk mendapatkan dan memantau posisi GPS riil pengguna.
 * Mendukung Android native via @capacitor/geolocation dan web browser via navigator.geolocation.
 */
function clearWatchId(watchId) {
  if (watchId === null || watchId === undefined) return
  if (Capacitor.isNativePlatform()) {
    Geolocation.clearWatch({ id: watchId }).catch(() => { })
  } else if (
    typeof navigator !== 'undefined' &&
    navigator.geolocation &&
    typeof watchId === 'number'
  ) {
    navigator.geolocation.clearWatch(watchId)
  }
}

function subscribeUserLocation({
  watchIdRef,
  onSuccess,
  onDenied,
  onUnavailable,
}) {
  let stopped = false

  const start = async () => {
    // Jika berjalan di platform native Android Capacitor
    if (Capacitor.isNativePlatform()) {
      try {
        const check = await Geolocation.checkPermissions()
        if (stopped) return
        if (check.location !== 'granted') {
          const req = await Geolocation.requestPermissions()
          if (stopped) return
          if (req.location !== 'granted') {
            onDenied('Izin akses lokasi perangkat ditolak.')
            return
          }
        }

        const pos = await Geolocation.getCurrentPosition({
          enableHighAccuracy: true,
          timeout: 10000,
        })
        if (stopped) return
        onSuccess(pos.coords.latitude, pos.coords.longitude, pos.coords.accuracy)

        if (watchIdRef.current !== null) {
          await Geolocation.clearWatch({ id: watchIdRef.current }).catch(() => { })
          watchIdRef.current = null
        }

        const watchId = await Geolocation.watchPosition(
          { enableHighAccuracy: true },
          (livePos) => {
            if (!stopped && livePos?.coords) {
              onSuccess(livePos.coords.latitude, livePos.coords.longitude, livePos.coords.accuracy)
            }
          },
        )
        if (stopped) {
          Geolocation.clearWatch({ id: watchId }).catch(() => { })
          return
        }
        watchIdRef.current = watchId
        return
      } catch (err) {
        console.warn('Capacitor Geolocation error:', err)
        if (!stopped) {
          onUnavailable('Gagal memperoleh koordinat GPS perangkat.')
        }
        return
      }
    }

    // Fallback Web Browser biasa
    if (typeof window === 'undefined' || !navigator.geolocation) {
      return
    }

    const handleSuccess = (pos) => {
      if (stopped) return
      const { latitude, longitude, accuracy } = pos.coords
      onSuccess(latitude, longitude, accuracy)
    }

    const handleError = (err) => {
      if (stopped) return
      console.warn('Geolocation info:', err.message)
      if (err.code === 1) {
        onDenied('Izin akses lokasi ditolak.')
      } else {
        onUnavailable('Tidak dapat memperoleh lokasi perangkat.')
      }
    }

    navigator.geolocation.getCurrentPosition(handleSuccess, handleError, {
      enableHighAccuracy: true,
      timeout: 10000,
      maximumAge: 5000,
    })

    if (watchIdRef.current !== null && typeof watchIdRef.current === 'number') {
      navigator.geolocation.clearWatch(watchIdRef.current)
    }

    watchIdRef.current = navigator.geolocation.watchPosition(handleSuccess, handleError, {
      enableHighAccuracy: true,
      maximumAge: 5000,
      timeout: 10000,
    })
  }

  start()

  return () => {
    stopped = true
    clearWatchId(watchIdRef.current)
    watchIdRef.current = null
  }
}

export function useUserLocation() {
  const hasGeoSupport =
    Capacitor.isNativePlatform() ||
    (typeof window !== 'undefined' && Boolean(navigator?.geolocation))

  const [position, setPosition] = useState(null)
  const [accuracy, setAccuracy] = useState(null)
  const [status, setStatus] = useState(() => (hasGeoSupport ? 'requesting' : 'unavailable')) // 'idle' | 'requesting' | 'granted' | 'denied' | 'unavailable'
  const [errorMessage, setErrorMessage] = useState(() =>
    hasGeoSupport ? null : 'Geolocation tidak didukung oleh browser Anda',
  )
  const watchIdRef = useRef(null)

  const handleGeoSuccess = useCallback((lat, lng, acc) => {
    setPosition([lat, lng])
    setAccuracy(acc)
    setStatus('granted')
    setErrorMessage(null)
  }, [])

  const handleGeoDenied = useCallback((msg) => {
    setStatus('denied')
    setErrorMessage(msg)
  }, [])

  const handleGeoUnavailable = useCallback((msg) => {
    setStatus('unavailable')
    setErrorMessage(msg)
  }, [])

  const requestLocation = useCallback(() => {
    if (!hasGeoSupport) {
      setStatus('unavailable')
      setErrorMessage('Geolocation tidak didukung oleh browser Anda')
      return Promise.resolve()
    }
    setStatus('requesting')
    return subscribeUserLocation({
      watchIdRef,
      onSuccess: handleGeoSuccess,
      onDenied: handleGeoDenied,
      onUnavailable: handleGeoUnavailable,
    })
  }, [hasGeoSupport, handleGeoSuccess, handleGeoDenied, handleGeoUnavailable])

  useEffect(() => {
    if (!hasGeoSupport) return undefined
    const stopWatch = subscribeUserLocation({
      watchIdRef,
      onSuccess: handleGeoSuccess,
      onDenied: handleGeoDenied,
      onUnavailable: handleGeoUnavailable,
    })

    return () => {
      stopWatch()
    }
  }, [hasGeoSupport, handleGeoSuccess, handleGeoDenied, handleGeoUnavailable])

  return {
    position,
    accuracy,
    status,
    errorMessage,
    requestLocation,
  }
}
