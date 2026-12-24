/** An iPhone blocks a new tab that opens after waiting for an address: open it with the tap, then send it there. */
export async function openTab(address: () => Promise<string | undefined>) {
  const tab = window.open('', '_blank')
  if (tab) tab.opener = null
  const url = await address().catch(() => undefined)
  if (!url) return tab?.close()
  if (tab) tab.location.href = url
  else window.location.assign(url)
}
