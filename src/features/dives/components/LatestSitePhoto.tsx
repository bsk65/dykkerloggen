import { useMemo } from 'react'
import { Link } from 'react-router-dom'
import { useStorageUrl } from '../../../shared/hooks/useStorageUrl'
import { useT } from '../../../shared/i18n/useT'
import { formatDiveDate } from '../logic/formatDiveDate'
import { latestDiveWithSitePhoto } from '../logic/latestSitePhoto'
import type { Dive } from '../types'
import styles from './LatestSitePhoto.module.css'

/** Forsidens billedfelt: det seneste billede fra et dykkersted. Skjult, hvis der ikke er nogen. */
export function LatestSitePhoto({ dives }: { dives: Dive[] }) {
  const dive = useMemo(() => latestDiveWithSitePhoto(dives), [dives])
  if (!dive) return null
  return <Photo dive={dive} />
}

function Photo({ dive }: { dive: Dive }) {
  const { t, locale } = useT()
  const url = useStorageUrl(dive.sitePhotoPath)
  return (
    <Link to={`/dyk/${dive.id}`} className={styles.card} aria-label={t('stats.latestPhoto')}>
      {url && <img className={styles.image} src={url} alt={t('dives.sitePhoto')} />}
      <span className={styles.caption}>
        <span className={styles.site}>{dive.siteName}</span>
        <span className={styles.date}>{formatDiveDate(dive, locale)}</span>
      </span>
    </Link>
  )
}
