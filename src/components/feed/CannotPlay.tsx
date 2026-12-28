import { Download } from 'lucide-react'
import { num, t } from '../../lib/i18n'
import './parts.css'

/** A film kept only as it was recorded, in a format this browser does not know: say so, and offer the file. */
export function CannotPlay({ urls }: { urls: string[] }) {
  return (
    <div className="no-play" role="status">
      <p>{t('This browser cannot play this video. It was recorded in a format that needs another phone or app.')}</p>
      <p className="flex flex-wrap justify-center gap-2">
        {urls.map((u, i) => (
          <a key={u} href={`${u}${u.includes('?') ? '&' : '?'}download=`} className="btn-glass h-11 gap-1.5 px-4 text-sm"><Download size={16} aria-hidden /> {urls.length > 1 ? t('Download part {n}', { n: num(i + 1) }) : t('Download')}</a>
        ))}
      </p>
    </div>
  )
}
