import { useState } from 'react'
import { downloadTextFile } from '../../../shared/utils/downloadFile'
import { useUid } from '../../auth/hooks/useUid'
import { buildUddf, exportFileName } from '../logic/uddfExport'
import { getDiveProfile } from '../repository'
import type { Dive } from '../types'

export type ExportState =
  { step: 'idle' } | { step: 'exporting' } | { step: 'done'; count: number } | { step: 'error' }

/** Eksport af alle dyk med profiler til en UDDF-fil. */
export function useExportDives() {
  const uid = useUid()
  const [state, setState] = useState<ExportState>({ step: 'idle' })

  async function runExport(dives: Dive[]) {
    setState({ step: 'exporting' })
    try {
      // Kan en profil ikke hentes, stoppes der — filen må ikke mangle noget i det skjulte.
      const withProfiles = await Promise.all(
        dives.map(async (dive) => ({
          dive,
          profile: dive.profile ? await getDiveProfile(uid, dive.id) : null,
        })),
      )
      const now = new Date()
      downloadTextFile(exportFileName(now), buildUddf(withProfiles, now))
      setState({ step: 'done', count: dives.length })
    } catch (error) {
      console.error('Dykkene kunne ikke eksporteres', error)
      setState({ step: 'error' })
    }
  }

  return { state, runExport }
}
