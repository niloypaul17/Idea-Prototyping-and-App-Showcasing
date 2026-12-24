// Turns text lines into a PDF file, with no library. Each A4 page is drawn on a canvas (so Bangla and any other
// script shows correctly, using the device's own fonts) and stored in the PDF as a JPEG picture.
// Limit: the text in the PDF is a picture, so it cannot be selected or searched. Fine for a personal data copy.

export type PdfLine = { text: string; style?: 'title' | 'head' | 'body' }

const W = 1190 // A4 at about 144 dpi
const H = 1684
const MARGIN = 90
const FONT = '"Inter Tight Variable", system-ui, "Noto Sans Bengali", sans-serif'

/** Draws the pages one after another on the same canvas and hands each one over (`done`) before starting the next,
 *  so a long chat history does not fill a phone's memory. */
async function pages(lines: PdfLine[], done: (c: HTMLCanvasElement) => Promise<void>) {
  const c = document.createElement('canvas')
  const g = c.getContext('2d')!
  let y = 0
  const fresh = () => {
    c.width = W // setting the size also wipes the canvas
    c.height = H
    g.fillStyle = '#fff'
    g.fillRect(0, 0, W, H)
    g.fillStyle = '#08090b'
    g.textBaseline = 'top'
    y = MARGIN
  }
  fresh()
  for (const l of lines) {
    const size = l.style === 'title' ? 44 : l.style === 'head' ? 30 : 22
    const lead = Math.round(size * 1.45)
    g.font = `${l.style === 'body' || !l.style ? 400 : 700} ${size}px ${FONT}`
    // break the line into rows that fit the page width (by words; a long word is cut)
    const rows: string[] = []
    for (const para of l.text.split('\n')) {
      let row = ''
      for (const word of para.split(/(\s+)/)) {
        if (g.measureText(row + word).width > W - 2 * MARGIN && row) {
          rows.push(row.trimEnd())
          row = word.trimStart()
        } else row += word
        while (g.measureText(row).width > W - 2 * MARGIN) {
          let n = row.length
          while (n > 1 && g.measureText(row.slice(0, n)).width > W - 2 * MARGIN) n--
          rows.push(row.slice(0, n))
          row = row.slice(n)
        }
      }
      rows.push(row)
    }
    if (l.style === 'head') y += lead / 2
    for (const r of rows) {
      if (y + lead > H - MARGIN) {
        await done(c)
        fresh()
        g.font = `${l.style === 'body' || !l.style ? 400 : 700} ${size}px ${FONT}`
      }
      g.fillText(r, MARGIN, y)
      y += lead
    }
  }
  await done(c)
}

const bytes = (s: string) => Uint8Array.from(s, (ch) => ch.charCodeAt(0) & 255)

/** Build the PDF file (one JPEG per A4 page). */
export async function makePdf(lines: PdfLine[]): Promise<Blob> {
  await document.fonts?.ready
  const jpgs: Uint8Array[] = []
  await pages(lines, async (c) => {
    const blob: Blob = await new Promise((res, rej) => c.toBlob((b) => (b ? res(b) : rej(new Error('No picture'))), 'image/jpeg', 0.7))
    jpgs.push(new Uint8Array(await blob.arrayBuffer()))
  })
  const parts: Uint8Array[] = []
  const offsets: number[] = []
  let len = 0
  const add = (p: Uint8Array | string) => {
    const u = typeof p === 'string' ? bytes(p) : p
    parts.push(u)
    len += u.length
  }
  const obj = (n: number, body: Uint8Array | string, head = '') => {
    offsets[n] = len
    add(`${n} 0 obj\n${head}`)
    add(body)
    add('\nendobj\n')
  }
  add('%PDF-1.4\n')
  const n = jpgs.length
  obj(1, '<< /Type /Catalog /Pages 2 0 R >>')
  obj(2, `<< /Type /Pages /Kids [${jpgs.map((_, i) => `${3 + i * 3} 0 R`).join(' ')}] /Count ${n} >>`)
  jpgs.forEach((j, i) => {
    const page = 3 + i * 3
    obj(page, `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Resources << /XObject << /Im0 ${page + 1} 0 R >> >> /Contents ${page + 2} 0 R >>`)
    offsets[page + 1] = len
    add(`${page + 1} 0 obj\n<< /Type /XObject /Subtype /Image /Width ${W} /Height ${H} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${j.length} >>\nstream\n`)
    add(j)
    add('\nendstream\nendobj\n')
    const draw = 'q 595 0 0 842 0 0 cm /Im0 Do Q'
    obj(page + 2, `<< /Length ${draw.length} >>\nstream\n${draw}\nendstream`)
  })
  const total = 3 + n * 3
  const xref = len
  add(`xref\n0 ${total}\n0000000000 65535 f \n`)
  for (let i = 1; i < total; i++) add(`${String(offsets[i]).padStart(10, '0')} 00000 n \n`)
  add(`trailer\n<< /Size ${total} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF`)
  return new Blob(parts as BlobPart[], { type: 'application/pdf' })
}
