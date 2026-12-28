import { useRef, useState } from 'react'
import { Camera, LoaderCircle } from 'lucide-react'
import { useSession } from '../hooks/useSession'
import { removeAvatar, setAvatar } from '../lib/avatars'
import { errorText } from '../lib/supabase'
import { t as tr } from '../lib/i18n'
import { CropPhoto } from './CropPhoto'
import { Avatar } from './ui'

// Profile photo: tap to pick one, choose the part inside the circle (made small on the phone), or remove it. Saved at once.
// Used in Settings and in Edit profile. `onPicked` gets the new photo (or null) after it is saved.
export function PhotoPicker({ onPicked }: { onPicked?: (photo: File | null) => void }) {
  const { profile, refresh } = useSession()
  const input = useRef<HTMLInputElement>(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [picked, setPicked] = useState<File | null>(null) // being cropped
  if (!profile) return null

  async function run(job: () => Promise<unknown>, photo: File | null) {
    setBusy(true)
    setError('')
    try {
      await job()
      await refresh()
      onPicked?.(photo)
    } catch (e) {
      setError(errorText(e))
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="flex items-center gap-2">
      <button
        type="button"
        className="relative rounded-full"
        aria-label={profile.avatar ? tr('Change profile photo') : tr('Add a profile photo')}
        onClick={() => input.current?.click()}
        disabled={busy}
      >
        <Avatar name={profile.full_name} photo={profile.avatar} size={64} />
        <span className="absolute -right-0.5 -bottom-0.5 grid size-6 place-items-center rounded-full bg-accent text-on-accent ring-2 ring-white">
          {busy ? <LoaderCircle size={13} className="animate-spin" /> : <Camera size={13} strokeWidth={2} />}
        </span>
      </button>
      <div className="min-w-0 flex-1">
        <p className="text-sm font-medium text-ink-950">{tr('Profile photo')}</p>
        <p className="text-xs leading-4 text-ink-500">{tr('Shown next to your name. Resized on your phone before it is uploaded.')}</p>
        <div className="mt-1 flex gap-2 text-sm">
          <button type="button" className="font-medium text-accent-strong" disabled={busy} onClick={() => input.current?.click()}>
            {profile.avatar ? tr('Change') : tr('Add photo')}
          </button>
          {profile.avatar && (
            <button
              type="button"
              className="text-ink-500 hover:text-urgent"
              disabled={busy}
              onClick={() => void run(() => removeAvatar(profile.id, profile.avatar), null)}
            >
              {tr('Remove')}
            </button>
          )}
        </div>
        {error && <p className="mt-1 text-xs text-urgent">{error}</p>}
      </div>
      <input
        ref={input}
        type="file"
        accept="image/jpeg,image/png,image/webp"
        hidden
        onChange={(e) => {
          const f = e.target.files?.[0]
          e.target.value = ''
          if (f) setPicked(f)
        }}
      />
      {picked && <CropPhoto file={picked} round onClose={() => setPicked(null)} onDone={(f) => (setPicked(null), void run(() => setAvatar(profile.id, profile.avatar, f), f))} />}
    </div>
  )
}
