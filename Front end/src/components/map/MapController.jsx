import { memo } from 'react'
import { useFlyToSelected } from '../../hooks/useMapControls'

/** Renders nothing; syncs the selected place camera flyTo inside MapLibreContext. */
function MapController({
  selected,
  markerRefs,
  getFocusOffset,
  suppressAutoPopup = false,
}) {
  useFlyToSelected(selected, markerRefs, getFocusOffset, suppressAutoPopup)
  return null
}

export default memo(MapController)
