import { useT } from '../../../shared/i18n/useT'
import { Button } from '../../../shared/ui/Button'
import { useDives } from '../hooks/useDives'
import { useExportDives } from '../hooks/useExportDives'
import styles from './ImportDivesSection.module.css'

/** "Eksportér dyk" på profilsiden — alle dyk som én UDDF-fil. */
export function ExportDivesSection() {
  const { t } = useT()
  const { dives } = useDives()
  const { state, runExport } = useExportDives()

  return (
    <section className={styles.section}>
      <h2 className={styles.heading}>{t('dives.exportTitle')}</h2>
      <p className={styles.muted}>{t('dives.exportHint')}</p>
      {dives?.length === 0 && <p className={styles.muted}>{t('dives.exportEmpty')}</p>}
      {state.step === 'done' && (
        <p className={styles.success}>✓ {t('dives.exportDone', { n: state.count })}</p>
      )}
      {state.step === 'error' && <p className={styles.error}>{t('dives.exportError')}</p>}
      <Button
        type="button"
        variant="secondary"
        disabled={!dives || dives.length === 0 || state.step === 'exporting'}
        onClick={() => dives && void runExport(dives)}
      >
        {t(state.step === 'exporting' ? 'dives.exporting' : 'dives.exportRun')}
      </Button>
    </section>
  )
}
