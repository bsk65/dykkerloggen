import type { Dive } from '../types'
import { compareDivesNewestFirst } from './diveSites'

/** Det nyeste dyk, der har et billede fra dykkerstedet — eller null. */
export function latestDiveWithSitePhoto(dives: Dive[]): Dive | null {
  const withPhoto = dives.filter((d) => d.sitePhotoPath)
  if (withPhoto.length === 0) return null
  return [...withPhoto].sort(compareDivesNewestFirst)[0]
}
