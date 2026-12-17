// @vitest-environment jsdom
import { describe, expect, it } from 'vitest'
import type { DiveProfile } from '../types'
import { testDive } from './testDive'
import { parseUddf } from './uddf'
import { buildUddf, exportFileName } from './uddfExport'
import { planUddfImport } from './uddfImport'

const NOW = new Date(2026, 11, 7, 12, 0)

const manual = testDive({
  id: '7abc',
  diveNumber: 12,
  date: '2026-05-02',
  entryTime: null,
  siteName: 'Vrag & "rev" <nord>',
  country: 'Danmark',
  region: 'Fyn',
  lat: 55.4,
  lng: 10.4,
  buddies: ['Anna Berg Holm', 'Bo'],
  comment: 'Linje 1\nLinje 2 \u0001æøå',
  rating: 4,
  weather: null,
  diveTimeMin: null,
  maxDepthM: null,
  tankVolumeL: 12,
  startBar: 200,
  endBar: 60,
  ssiId: '991',
  source: 'ssi',
})
const profile: DiveProfile = {
  t: [0, 60, 1200, 1800],
  d: [0, 18.2, 18, 0],
  temp: [26, 24.5, null, null],
  bar: [null, 195, null, 60],
  ndl: [null, 50, 0, null],
  stop: [null, null, 3, null],
  gas: [
    { t: 0, o2: 32 },
    { t: 1200, o2: 50 },
  ],
}
const computer = testDive({
  id: 'uddf-D1',
  diveNumber: 13,
  date: '2026-06-01',
  entryTime: '09:32',
  siteName: '',
  maxDepthM: 18.2,
  source: 'computer',
  computerDiveId: 'D1',
  profile: {
    computer: 'Perdix AI',
    samples: 4,
    gfLow: 40,
    gfHigh: 85,
    decoRequired: true,
    maxCns: 12,
  },
})
const xml = buildUddf(
  [
    { dive: computer, profile },
    { dive: manual, profile: null },
  ],
  NOW,
)

describe('buildUddf', () => {
  const doc = new DOMParser().parseFromString(xml, 'application/xml')
  const all = (name: string) =>
    Array.from(doc.getElementsByTagNameNS('*', name)).map((e) => e.textContent)

  it('writes standard UDDF in SI units for other programs', () => {
    expect(doc.getElementsByTagName('parsererror')).toHaveLength(0)
    expect(all('datetime').slice(1)).toEqual(['2026-05-02T00:00:00', '2026-06-01T09:32:00'])
    expect(all('tankvolume')).toContain('0.012')
    expect(all('tankpressurebegin')).toContain('20000000')
    expect(all('temperature')).toEqual(['299.15', '297.65'])
    expect(all('name')).toContain('Vrag & "rev" <nord>')
    expect(all('lastname')).toEqual(['Holm'])
    expect(all('ratingvalue')).toEqual(['8'])
  })

  it('defines everything that is referred to', () => {
    const ids = new Set(Array.from(doc.querySelectorAll('[id]')).map((e) => e.getAttribute('id')))
    const refs = Array.from(doc.querySelectorAll('[ref]')).map((e) => e.getAttribute('ref'))
    expect(refs.length).toBeGreaterThan(0)
    expect(refs.filter((r) => !ids.has(r))).toEqual([])
  })

  it('can be imported again without losing anything', () => {
    const plan = planUddfImport(parseUddf(xml), [])
    expect(plan.links).toHaveLength(0)
    const restored = plan.newDives.map(({ data, docId }) => ({ ...data, id: docId }))
    expect(restored).toHaveLength(2)
    expect(restored).toContainEqual({ ...manual, comment: 'Linje 1\nLinje 2 \u0001æøå' })
    expect(restored).toContainEqual(computer)
    expect(plan.newDives.find((d) => d.docId === '7abc')?.profile).toBeNull()
    expect(plan.newDives.find((d) => d.docId === 'uddf-D1')?.profile).toEqual(profile)
  })

  it('skips dives that are still in the log, and restores only the missing one', () => {
    // Samme dag, intet klokkeslæt, samme dybde: må ikke forveksles med det slettede dyk.
    const sibling = testDive({ ...manual, id: 'other', ssiId: null })
    const plan = planUddfImport(parseUddf(xml), [computer, sibling])
    expect(plan.duplicates).toBe(1)
    expect(plan.links).toHaveLength(0)
    expect(plan.newDives.map((d) => d.docId)).toEqual(['7abc'])
  })
})

it('names the file by local date', () => {
  expect(exportFileName(NOW)).toBe('dykkerloggen-2026-12-07.uddf')
})
