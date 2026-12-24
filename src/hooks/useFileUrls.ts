// Addresses for pictures that are only on this device yet, for a preview. Keep the same array while nothing changes.
import { useEffect, useMemo } from 'react'

export function useFileUrls(files: File[]): string[] {
  const urls = useMemo(() => files.map((f) => (f.type.startsWith('image/') ? URL.createObjectURL(f) : '')), [files])
  useEffect(() => () => urls.forEach((u) => u && URL.revokeObjectURL(u)), [urls])
  return urls
}
