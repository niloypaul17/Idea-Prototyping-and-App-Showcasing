// Is a file what its name says? Told by its first bytes, never by the type the sender gave.
const starts = (b: Uint8Array, ...x: number[]) => x.every((n, i) => b[i] === n)
const word = (b: Uint8Array, at: number, w: string) => [...w].every((c, i) => b[at + i] === c.charCodeAt(0))
const IS = new Map<string, (b: Uint8Array) => boolean>(Object.entries({
  jpg: (b: Uint8Array) => starts(b, 0xff, 0xd8, 0xff),
  png: (b: Uint8Array) => starts(b, 0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a),
  webp: (b: Uint8Array) => word(b, 0, 'RIFF') && word(b, 8, 'WEBP'),
  heic: (b: Uint8Array) => word(b, 4, 'ftyp') && ['hei', 'hev', 'mif', 'msf'].some((w) => word(b, 8, w)),
  mp4: (b: Uint8Array) => word(b, 4, 'ftyp'),
  mov: (b: Uint8Array) => ['ftyp', 'moov', 'mdat', 'wide', 'free', 'skip'].some((w) => word(b, 4, w)), // older films have no ftyp
  webm: (b: Uint8Array) => starts(b, 0x1a, 0x45, 0xdf, 0xa3),
  pdf: (b: Uint8Array) => word(b, 0, '%PDF-'),
}))
export const looksLike = (ext: string, b: Uint8Array): boolean => IS.get(({ jpeg: 'jpg', heif: 'heic' } as Record<string, string>)[ext.toLowerCase()] ?? ext.toLowerCase())?.(b) ?? false
