import { describe, expect, it } from 'vitest'
import { latestDiveWithSitePhoto } from './latestSitePhoto'
import { testDive } from './testDive'

describe('latestDiveWithSitePhoto', () => {
  it('picks the newest dive that has a site photo', () => {
    const dive = latestDiveWithSitePhoto([
      testDive({ id: 'old', date: '1990-01-01', sitePhotoPath: 'a.jpg' }),
      testDive({ id: 'newest-no-photo', date: '1995-01-01' }),
      testDive({ id: 'new', date: '1993-05-06', sitePhotoPath: 'b.jpg' }),
    ])
    expect(dive?.id).toBe('new')
  })

  it('returns null when no dive has a photo', () => {
    expect(latestDiveWithSitePhoto([testDive({ id: 'a' })])).toBeNull()
  })
})
