/** Gemmer tekst som en fil via browserens almindelige download. */
export function downloadTextFile(name: string, content: string): void {
  // Neutral type: ellers kan telefonen sætte ".xml" efter filnavnet.
  const url = URL.createObjectURL(new Blob([content], { type: 'application/octet-stream' }))
  const link = document.createElement('a')
  link.href = url
  link.download = name
  document.body.append(link)
  link.click()
  link.remove()
  // Browseren skal nå at læse filen, før adressen frigives.
  setTimeout(() => URL.revokeObjectURL(url), 60_000)
}
