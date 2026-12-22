// Full-screen view of a photo, ticket or file from the tour chat, with Download and Share.
// The file was unlocked on this phone (end-to-end encrypted), so `url` is a local blob: link and
// downloading or sharing it never sends it through our server.
import { useEffect, useState } from 'react'
import { Download, FileText, Share2, Ticket, X } from 'lucide-react'
import { t } from '../../lib/i18n'

export interface OpenedFile {
  url: string
  name: string
  mime: string
  ticket: boolean
  /** made just for this viewer: free its memory when the viewer closes (chat photos are reused, so not those) */
  fresh?: boolean
}

export function FileViewer({ file, onClose: closeViewer }: { file: OpenedFile; onClose: () => void }) {
  const [note, setNote] = useState('')
  const isImage = file.mime.startsWith('image/')
  const isPdf = file.mime === 'application/pdf'

  // closing frees the file's memory when it was opened just for this viewer
  function onClose() {
    if (file.fresh) URL.revokeObjectURL(file.url)
    closeViewer()
  }

  useEffect(() => {
    const esc = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return
      if (file.fresh) URL.revokeObjectURL(file.url)
      closeViewer()
    }
    window.addEventListener('keydown', esc)
    return () => window.removeEventListener('keydown', esc)
  }, [file, closeViewer])

  function download() {
    const a = document.createElement('a')
    a.href = file.url
    a.download = file.name
    a.click()
    setNote(t('Saved to your downloads.'))
  }

  // share the real file (to WhatsApp, Drive, email...) where the phone allows it
  async function share() {
    setNote('')
    try {
      const blob = await (await fetch(file.url)).blob()
      const f = new File([blob], file.name, { type: file.mime })
      if (navigator.canShare?.({ files: [f] })) await navigator.share({ files: [f], title: file.name })
      else download()
    } catch (e) {
      if ((e as Error).name !== 'AbortError') setNote(t('Sharing is not available here. Use Download.'))
    }
  }

  return (
    <div className="file-viewer" role="dialog" aria-modal="true" aria-label={file.ticket ? t('Ticket') : file.name}>
      <header className="file-viewer-bar">
        <button type="button" className="file-viewer-btn" onClick={onClose} aria-label={t('Close')}>
          <X size={22} strokeWidth={1.8} />
        </button>
        <p className="min-w-0 flex-1 truncate text-sm font-medium">
          {file.ticket && (
            <span className="mr-1.5 inline-flex items-center gap-1 rounded-md bg-white/15 px-1.5 py-0.5 text-xs">
              <Ticket size={12} strokeWidth={2} aria-hidden /> {t('Ticket')}
            </span>
          )}
          {file.name}
        </p>
      </header>

      <div className="file-viewer-body" onClick={(e) => e.target === e.currentTarget && onClose()}>
        {isImage ? (
          <img src={file.url} alt={file.name} className="file-viewer-img" />
        ) : (
          <div className="file-viewer-doc">
            <FileText size={44} strokeWidth={1.4} aria-hidden />
            <p className="mt-2 max-w-[260px] break-words text-center text-sm">{file.name}</p>
            {isPdf && (
              <a href={file.url} target="_blank" rel="noopener" className="mt-3 text-sm font-medium underline underline-offset-4">
                {t('Open the PDF')}
              </a>
            )}
          </div>
        )}
      </div>

      <footer className="file-viewer-actions">
        {note && <p className="w-full text-center text-xs text-white/75">{note}</p>}
        <button type="button" className="file-viewer-action" onClick={download}>
          <Download size={18} strokeWidth={1.9} /> {t('Download')}
        </button>
        <button type="button" className="file-viewer-action" onClick={() => void share()}>
          <Share2 size={18} strokeWidth={1.9} /> {t('Share')}
        </button>
      </footer>
    </div>
  )
}
