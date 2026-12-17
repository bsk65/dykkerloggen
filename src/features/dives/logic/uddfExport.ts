import type { Dive, DiveProfile } from '../types'

/** Et dyk med sin dykkerprofil (null, når dykket ikke har en). */
export type ExportDive = { dive: Dive; profile: DiveProfile | null }

/**
 * Appens egne felter lægges som JSON i dette element på hvert dyk, fordi UDDF
 * ikke har plads til dem alle (vejr, strøm, formål …). Andre programmer springer
 * elementet over; Dykkerloggen bruger det til at genskabe dykket helt.
 */
export const OWN_NAMESPACE = 'https://dykkerloggen.web.app/uddf'
export const OWN_ELEMENT = 'dykkerloggen'

type Value = string | number | null | undefined

function escapeXml(value: string | number): string {
  return (
    String(value)
      // Tegn, der slet ikke må stå i XML (kan følge med indsat tekst)
      // eslint-disable-next-line no-control-regex
      .replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f￾￿]/g, '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
  )
}

/** `<navn>værdi</navn>` — eller ingenting, når værdien mangler. */
function el(name: string, value: Value): string {
  return value === null || value === undefined || value === ''
    ? ''
    : `<${name}>${escapeXml(value)}</${name}>`
}
/** Element med færdigt XML-indhold — eller ingenting, når indholdet er tomt. */
function wrap(name: string, inner: string): string {
  return inner ? `<${name}>${inner}</${name}>` : ''
}
const link = (ref: string) => `<link ref="${escapeXml(ref)}"/>`

/** UDDF bruger SI-enheder: kelvin, pascal, sekunder og m³. */
const scaled = (n: number | null, factor: number, digits = 0) =>
  n === null ? null : Number((n * factor).toFixed(digits))
const kelvin = (c: number | null) => (c === null ? null : Number((c + 273.15).toFixed(2)))
const pascal = (bar: number | null) => scaled(bar, 100_000)
const seconds = (min: number | null) => scaled(min, 60)

/** Giver hver forskellig værdi ét id, så den kun defineres én gang i filen. */
class Registry {
  private readonly ids = new Map<string, string>()
  private readonly prefix: string
  constructor(prefix: string) {
    this.prefix = prefix
  }
  id(key: string): string {
    const id = this.ids.get(key) ?? `${this.prefix}${this.ids.size + 1}`
    this.ids.set(key, id)
    return id
  }
  render(definition: (key: string, id: string) => string): string {
    return [...this.ids].map(([key, id]) => definition(key, id)).join('')
  }
}

type Registries = { sites: Registry; buddies: Registry; computers: Registry; mixes: Registry }

type SiteKey = [
  name: string,
  country: string | null,
  region: string | null,
  lat: number | null,
  lng: number | null,
]

function siteXml(key: string, id: string): string {
  const [name, country, region, lat, lng] = JSON.parse(key) as SiteKey
  const geography =
    el('location', region ?? country) +
    el('latitude', lat) +
    el('longitude', lng) +
    wrap('address', el('country', country))
  return `<site id="${id}">${el('name', name || '–')}${wrap('geography', geography)}</site>`
}

function buddyXml(name: string, id: string): string {
  const words = name.split(/\s+/)
  const last = words.length > 1 ? words.pop() : null
  return `<buddy id="${id}"><personal>${el('firstname', words.join(' '))}${el('lastname', last)}</personal></buddy>`
}

function samplesXml(profile: DiveProfile, mixes: Registry): string {
  let gas = 0
  const waypoints = profile.t.map((t, i) => {
    let mix: string | null = null
    // Gasskiftet skrives på den første måling fra og med skiftet.
    while (gas < profile.gas.length && profile.gas[gas].t <= t) {
      mix = mixes.id(String(profile.gas[gas++].o2))
    }
    const stop = profile.stop[i]
    return wrap(
      'waypoint',
      el('depth', profile.d[i]) +
        el('divetime', t) +
        (mix ? `<switchmix ref="${mix}"/>` : '') +
        el('tankpressure', pascal(profile.bar[i])) +
        el('temperature', kelvin(profile.temp[i])) +
        el('nodecotime', seconds(profile.ndl[i])) +
        (stop === null ? '' : `<decostop kind="mandatory" decodepth="${stop}" duration="0"/>`),
    )
  })
  return wrap('samples', waypoints.join(''))
}

function tankXml(
  mixes: Registry,
  o2: number | null,
  volumeL: number | null,
  start: number | null,
  end: number | null,
): string {
  if (volumeL === null && start === null && end === null) return ''
  return wrap(
    'tankdata',
    (o2 === null ? '' : link(mixes.id(String(o2)))) +
      el('tankvolume', scaled(volumeL, 0.001, 5)) +
      el('tankpressurebegin', pascal(start)) +
      el('tankpressureend', pascal(end)),
  )
}

/** Appens egne felter — uden billederne, som ikke følger med i filen. */
function ownXml(dive: Dive): string {
  const own: Partial<Dive> = { ...dive }
  delete own.sitePhotoPath
  delete own.logbookImages
  return `<${OWN_ELEMENT} xmlns="${OWN_NAMESPACE}">${escapeXml(JSON.stringify(own))}</${OWN_ELEMENT}>`
}

function diveXml({ dive, profile }: ExportDive, reg: Registries): string {
  const hasSite = dive.siteName !== '' || dive.lat !== null
  const siteKey: SiteKey = [dive.siteName, dive.country, dive.region, dive.lat, dive.lng]
  const before =
    (hasSite ? link(reg.sites.id(JSON.stringify(siteKey))) : '') +
    dive.buddies.map((name) => link(reg.buddies.id(name))).join('') +
    el('divenumber', dive.diveNumber) +
    // UDDF kræver et tidspunkt; at det er ukendt, står i appens egne felter.
    el('datetime', `${dive.date}T${dive.entryTime ?? '00:00'}:00`) +
    el('airtemperature', kelvin(dive.airTempC)) +
    (dive.profile ? wrap('equipmentused', link(reg.computers.id(dive.profile.computer))) : '')
  const after =
    el('lowesttemperature', kelvin(dive.waterTempC)) +
    el('greatestdepth', dive.maxDepthM) +
    el('averagedepth', dive.avgDepthM) +
    el('diveduration', seconds(dive.diveTimeMin)) +
    el('visibility', dive.visibilityM) +
    wrap('equipmentused', el('leadquantity', dive.weightKg)) +
    wrap('notes', el('para', dive.comment)) +
    // UDDF's skala går til 10, appens til 5.
    wrap('rating', el('ratingvalue', dive.rating > 0 ? dive.rating * 2 : null))
  const o2 = dive.o2Percent ?? (dive.nitrox ? null : 21)

  return (
    `<dive id="${escapeXml(dive.computerDiveId ?? `dykkerloggen-${dive.id}`)}">` +
    wrap('informationbeforedive', before) +
    tankXml(reg.mixes, o2, dive.tankVolumeL, dive.startBar, dive.endBar) +
    tankXml(
      reg.mixes,
      dive.decoO2Percent,
      dive.decoTankVolumeL,
      dive.decoStartBar,
      dive.decoEndBar,
    ) +
    (profile ? samplesXml(profile, reg.mixes) : '') +
    wrap('informationafterdive', after) +
    ownXml(dive) +
    '</dive>'
  )
}

/** Alle dyk som én UDDF-fil (3.2), ældste først. Kan importeres igen i appen. */
export function buildUddf(dives: ExportDive[], now: Date): string {
  const reg: Registries = {
    sites: new Registry('site'),
    buddies: new Registry('buddy'),
    computers: new Registry('computer'),
    mixes: new Registry('mix'),
  }
  const when = (d: Dive) => `${d.date}T${d.entryTime ?? ''}`
  const body = [...dives]
    .sort(
      (a, b) =>
        when(a.dive).localeCompare(when(b.dive)) ||
        (a.dive.diveNumber ?? 0) - (b.dive.diveNumber ?? 0),
    )
    .map((d) => `<repetitiongroup>${diveXml(d, reg)}</repetitiongroup>\n`)
    .join('')

  const computers = reg.computers.render(
    (name, id) => `<divecomputer id="${id}">${el('name', name)}${el('model', name)}</divecomputer>`,
  )
  const mixes = reg.mixes.render((o2, id) => {
    const name = o2 === '21' ? 'Air' : `EAN${o2}`
    return `<mix id="${id}">${el('name', name)}${el('o2', scaled(Number(o2), 0.01, 4))}<he>0</he></mix>`
  })

  return [
    '<?xml version="1.0" encoding="utf-8"?>',
    '<uddf version="3.2.3" xmlns="http://www.streit.cc/uddf/3.2/">',
    `<generator><name>Dykkerloggen</name><type>logbook</type>${el('datetime', now.toISOString())}</generator>`,
    `<diver><owner id="owner">${wrap('equipment', computers)}</owner>${reg.buddies.render(buddyXml)}</diver>`,
    wrap('divesite', reg.sites.render(siteXml)),
    wrap('gasdefinitions', mixes),
    `<profiledata>\n${body}</profiledata>`,
    '</uddf>',
    '',
  ]
    .filter((line, i, all) => line !== '' || i === all.length - 1)
    .join('\n')
}

/** F.eks. "dykkerloggen-2026-12-17.uddf" (lokal dato). */
export function exportFileName(now: Date): string {
  const two = (n: number) => String(n).padStart(2, '0')
  return `dykkerloggen-${now.getFullYear()}-${two(now.getMonth() + 1)}-${two(now.getDate())}.uddf`
}
