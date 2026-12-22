import { useEffect, useRef, useState } from 'react'
import QRCode from 'qrcode'
import jsQR from 'jsqr'
import { Camera } from 'lucide-react'
import { Button, inputClass } from './ui'
import { t as tr } from '../lib/i18n'

// QR payload format: haatmilao:<post id>:<6-digit code>
export const handshakePayload = (postId: string, code: string) => `haatmilao:${postId}:${code}`

export function parseHandshake(text: string): { postId: string; code: string } | null {
  const m = text.trim().match(/^haatmilao:([0-9a-f-]{36}):(\d{6})$/)
  return m ? { postId: m[1], code: m[2] } : null
}

// The helper's screen: a large QR on a ticket-like card, plus the digits for typing.
export function QrShow({ payload, code }: { payload: string; code: string }) {
  const [src, setSrc] = useState('')
  useEffect(() => {
    QRCode.toDataURL(payload, {
      margin: 1,
      width: 480,
      color: { dark: '#1b1a17', light: '#ffffff' },
    }).then(setSrc)
  }, [payload])
  return (
    <div className="glass-strong mx-auto w-full max-w-[300px] rounded-[20px] p-4 text-center">
      {src ? (
        <img src={src} alt={tr('Handshake QR code')} className="mx-auto aspect-square w-full rounded-[12px]" />
      ) : (
        <div className="aspect-square w-full animate-pulse rounded-[12px] bg-ink-100" />
      )}
      <div className="mt-4 border-t border-dashed border-ink-300 pt-3">
        <p className="text-xs text-ink-500">{tr('Or type this code')}</p>
        <p className="mt-1 font-mono text-[28px] font-medium tracking-[0.2em] tabular-nums text-ink-950">
          {code}
        </p>
      </div>
    </div>
  )
}

// The requester's screen: scan with the camera (jsQR reads frames locally, nothing is uploaded),
// or type the 6 digits if the camera is not available.
export function QrScan({
  onCode,
  busy,
}: {
  onCode: (code: string, postId?: string) => void
  busy?: boolean
}) {
  const videoRef = useRef<HTMLVideoElement>(null)
  const [scanning, setScanning] = useState(false)
  const [error, setError] = useState('')
  const [typed, setTyped] = useState('')

  useEffect(() => {
    if (!scanning) return
    let stream: MediaStream | null = null
    let frame = 0
    let stopped = false
    const canvas = document.createElement('canvas')
    const ctx = canvas.getContext('2d', { willReadFrequently: true })

    const tick = () => {
      const video = videoRef.current
      if (stopped || !video || !ctx) return
      if (video.readyState === video.HAVE_ENOUGH_DATA) {
        canvas.width = video.videoWidth
        canvas.height = video.videoHeight
        ctx.drawImage(video, 0, 0)
        const image = ctx.getImageData(0, 0, canvas.width, canvas.height)
        const found = jsQR(image.data, image.width, image.height, {
          inversionAttempts: 'dontInvert',
        })
        const parsed = found && parseHandshake(found.data)
        if (parsed) {
          setScanning(false)
          onCode(parsed.code, parsed.postId)
          return
        }
      }
      frame = requestAnimationFrame(tick)
    }

    navigator.mediaDevices
      ?.getUserMedia({ video: { facingMode: 'environment' } })
      .then((s) => {
        stream = s
        if (videoRef.current) {
          videoRef.current.srcObject = s
          void videoRef.current.play()
          frame = requestAnimationFrame(tick)
        }
      })
      .catch(() => {
        setError(tr('Camera is not available. Type the code instead.'))
        setScanning(false)
      })

    return () => {
      stopped = true
      cancelAnimationFrame(frame)
      stream?.getTracks().forEach((t) => t.stop())
    }
  }, [scanning, onCode])

  return (
    <div className="space-y-3">
      {scanning ? (
        <div className="overflow-hidden rounded-2xl bg-ink-950">
          <video ref={videoRef} className="aspect-square w-full object-cover" playsInline muted />
        </div>
      ) : (
        <Button kind="primary" className="w-full" onClick={() => setScanning(true)} busy={busy}>
          <Camera size={18} strokeWidth={1.5} />
          {tr('Scan the helper\'s code')}
        </Button>
      )}
      {scanning && (
        <Button kind="secondary" className="w-full" onClick={() => setScanning(false)}>
          {tr('Stop camera')}
        </Button>
      )}
      {error && <p className="text-sm text-caution">{error}</p>}
      <form
        className="flex gap-2"
        onSubmit={(e) => {
          e.preventDefault()
          if (typed.length === 6) onCode(typed)
        }}
      >
        <input
          className={`${inputClass} font-mono tracking-[0.2em]`}
          inputMode="numeric"
          maxLength={6}
          placeholder={tr('6-digit code')}
          aria-label={tr('Handshake code')}
          value={typed}
          onChange={(e) => setTyped(e.target.value.replace(/\D/g, ''))}
        />
        <Button kind="secondary" type="submit" disabled={typed.length !== 6 || busy}>
          {tr('Confirm')}
        </Button>
      </form>
    </div>
  )
}
