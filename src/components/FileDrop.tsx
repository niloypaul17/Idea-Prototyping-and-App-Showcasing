// A friendly file picker: a big drop area (tap or drag files in), then a neat list with picture previews, sizes
// and a remove button. Used by the game upload page. `existing` shows what is already saved when editing.
import { useEffect, useMemo, useRef, useState } from 'react'
import { FileArchive, FileCode2, ImagePlus, UploadCloud, X } from 'lucide-react'
import { formatSize } from '../lib/gameHub'
import { t } from '../lib/i18n'

export function FileDrop({
  label,
  hint,
  accept,
  multiple = false,
  max = 1,
  files,
  onChange,
  existing,
  kind,
  error,
}: {
  label: string
  hint: string
  accept: string
  multiple?: boolean
  max?: number
  files: File[]
  onChange: (f: File[]) => void
  existing?: string
  kind: 'image' | 'html' | 'archive'
  error?: string
}) {
  const input = useRef<HTMLInputElement>(null)
  const [over, setOver] = useState(false)
  const Icon = kind === 'image' ? ImagePlus : kind === 'html' ? FileCode2 : FileArchive
  const urls = useMemo(() => files.map((f) => (kind === 'image' ? URL.createObjectURL(f) : '')), [files, kind])
  useEffect(() => () => urls.forEach((u) => u && URL.revokeObjectURL(u)), [urls])

  function take(list: FileList | null) {
    if (!list) return
    const next = multiple ? [...files, ...Array.from(list)].slice(0, max) : Array.from(list).slice(0, 1)
    onChange(next)
  }

  return (
    <div className="space-y-2">
      <p className="text-[13px] font-medium text-ink-700">{label}</p>
      <div
        role="button"
        tabIndex={0}
        onClick={() => input.current?.click()}
        onKeyDown={(e) => (e.key === 'Enter' || e.key === ' ') && input.current?.click()}
        onDragOver={(e) => {
          e.preventDefault()
          setOver(true)
        }}
        onDragLeave={() => setOver(false)}
        onDrop={(e) => {
          e.preventDefault()
          setOver(false)
          take(e.dataTransfer.files)
        }}
        className={`flex cursor-pointer flex-col items-center gap-1.5 rounded-[14px] border-2 border-dashed px-4 py-5 text-center transition ${
          over ? 'border-accent-strong bg-accent-tint' : 'border-ink-900/20 bg-ink-100/40 hover:bg-ink-100/70'
        }`}
      >
        <span className="flex h-11 w-11 items-center justify-center rounded-full bg-surface text-accent-strong shadow-sm">
          {files.length ? <UploadCloud size={22} strokeWidth={1.7} aria-hidden /> : <Icon size={22} strokeWidth={1.7} aria-hidden />}
        </span>
        <span className="text-[15px] font-medium text-ink-950">{files.length && !multiple ? t('Choose a different file') : multiple && files.length ? t('Add more') : t('Tap to choose, or drop here')}</span>
        <span className="text-xs text-ink-500">{hint}</span>
        {existing && !files.length && <span className="text-xs text-accent-strong">{t('Already saved:')} {existing}{t('. Leave empty to keep it.')}</span>}
        <input ref={input} type="file" hidden accept={accept} multiple={multiple} onChange={(e) => { take(e.target.files); e.target.value = '' }} />
      </div>
      {error && <p className="text-xs text-red-700">{error}</p>}
      {files.length > 0 && (
        <ul className={kind === 'image' ? 'grid grid-cols-3 gap-2' : 'space-y-2'}>
          {files.map((f, i) => (
            <li key={`${f.name}-${i}`} className={kind === 'image' ? 'relative aspect-[4/3] overflow-hidden rounded-[10px] bg-ink-100' : 'flex items-center gap-3 rounded-[12px] bg-ink-100/60 px-3 py-2'}>
              {kind === 'image' ? (
                <img src={urls[i]} alt={f.name} className="h-full w-full object-cover" />
              ) : (
                <>
                  <Icon size={20} strokeWidth={1.6} className="shrink-0 text-accent-strong" aria-hidden />
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-sm font-medium text-ink-950">{f.name}</span>
                    <span className="text-xs text-ink-500">{formatSize(f.size)}</span>
                  </span>
                </>
              )}
              <button
                type="button"
                aria-label={t('Remove {name}', { name: f.name })}
                onClick={() => onChange(files.filter((_, j) => j !== i))}
                className={kind === 'image' ? 'absolute right-1 top-1 flex h-6 w-6 items-center justify-center rounded-full bg-black/60 text-white' : 'shrink-0 p-1 text-ink-500'}
              >
                <X size={14} aria-hidden />
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}
