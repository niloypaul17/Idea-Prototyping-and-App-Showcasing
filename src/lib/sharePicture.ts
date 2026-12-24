// Give a picture made on this phone to the phone's own share sheet, or save it where there is none (computers).
export async function sharePicture(blob: Blob, name: string, title: string, text: string) {
  const file = new File([blob], name, { type: blob.type })
  if (navigator.canShare?.({ files: [file] })) {
    try {
      return await navigator.share({ files: [file], title, text })
    } catch (e) {
      if ((e as Error).name === 'AbortError') return // the person closed the share sheet
    }
  }
  const a = document.createElement('a')
  a.href = URL.createObjectURL(blob)
  a.download = name
  a.click()
  window.setTimeout(() => URL.revokeObjectURL(a.href), 30_000)
}
