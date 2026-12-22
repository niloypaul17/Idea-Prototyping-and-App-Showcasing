// Group voice and video calls for a tour, free. Sound and video are encrypted between the phones (WebRTC).
//
// How it works:
//   - Every phone in the call connects straight to every other one (WebRTC "mesh", up to 6 people).
//     Sound and video travel only between the phones, encrypted by WebRTC itself (DTLS-SRTP); no
//     server receives them.
//   - To find each other, phones exchange small setup messages (offer, answer, network candidates) over
//     a Supabase Realtime channel. Each one is wrapped by tourLock.ts (a plain tour-members-only message) before
//     it is sent, so the server can't read them and nobody outside the tour can join or swap the
//     encryption fingerprints in them.
//   - Network help: free public STUN servers; a TURN relay (still encrypted end to end) only when the
//     owner adds free Cloudflare keys to the `turn-credentials` Edge Function.
import { supabase } from './supabase'
import type { TourLock } from './tourLock'
import type { RealtimeChannel } from '@supabase/supabase-js'

export type CallKind = 'audio' | 'video'
export const MAX_IN_CALL = 6

type Signal =
  | { type: 'hello'; from: string; user: string }
  | { type: 'offer' | 'answer'; from: string; user: string; to: string; sdp: string }
  | { type: 'ice'; from: string; user: string; to: string; cand: RTCIceCandidateInit }
  | { type: 'bye'; from: string; user: string }
  | { type: 'full'; from: string; user: string; to: string }

export type CallPeer = {
  session: string
  user: string
  stream: MediaStream | null
  state: RTCPeerConnectionState | 'new'
}

const STUN: RTCIceServer[] = [{ urls: ['stun:stun.cloudflare.com:3478', 'stun:stun.l.google.com:19302'] }]

/** Free STUN always; TURN too when the Edge Function has keys (it checks that I'm signed in). */
async function iceServers(): Promise<RTCIceServer[]> {
  try {
    const { data } = await supabase.functions.invoke('turn-credentials', { body: {} })
    if (Array.isArray(data?.iceServers) && data.iceServers.length) return [...STUN, ...data.iceServers]
  } catch {
    // no TURN: direct connections still work on most networks
  }
  return STUN
}

export class TourCall {
  readonly session = crypto.randomUUID() // this phone in this call
  local: MediaStream | null = null
  peers = new Map<string, CallPeer>()
  /** true once we are listening on the call's channel (so silence really means nobody is there) */
  subscribed = false
  /** true when the people in the call said it is full (6 people) */
  full = false
  micOn = true
  camOn: boolean
  facing: 'user' | 'environment' = 'user'
  private pcs = new Map<string, RTCPeerConnection>()
  private pending = new Map<string, RTCIceCandidateInit[]>()
  private channel: RealtimeChannel | null = null
  private ice: RTCIceServer[] = STUN
  private closed = false
  private tourId: string
  private me: string
  private lock: TourLock
  readonly kind: CallKind
  private onChange: () => void

  constructor(opts: { tourId: string; me: string; lock: TourLock; kind: CallKind; onChange: () => void }) {
    this.tourId = opts.tourId
    this.me = opts.me
    this.lock = opts.lock
    this.kind = opts.kind
    this.camOn = opts.kind === 'video'
    this.onChange = opts.onChange
  }

  /** Turn on the mic (and camera), then say hello to whoever is already in the call. */
  async join(): Promise<string> {
    const audio = { echoCancellation: true, noiseSuppression: true, autoGainControl: true }
    try {
      this.local = await navigator.mediaDevices.getUserMedia({
        audio,
        video: this.kind === 'video' ? { facingMode: 'user', width: { ideal: 640 }, height: { ideal: 480 } } : false,
      })
    } catch {
      if (this.kind !== 'video') return 'The microphone is blocked. Allow it in Settings > Permissions.'
      // no camera (or blocked): join with sound only
      try {
        this.local = await navigator.mediaDevices.getUserMedia({ audio })
        this.camOn = false
      } catch {
        return 'The microphone and camera are blocked. Allow them in Settings > Permissions.'
      }
    }
    this.ice = await iceServers()
    if (this.closed) return ''
    // private: the database lets only tour members join (migration 20261231090000), since messages are no longer locked with a key
    this.channel = supabase.channel(`tour-call:${this.tourId}`, { config: { private: true, broadcast: { self: false } } })
    this.channel
      .on('broadcast', { event: 'sig' }, ({ payload }) => void this.receive(payload?.c))
      .subscribe((status) => {
        if (status !== 'SUBSCRIBED') return
        this.subscribed = true
        void this.send({ type: 'hello', from: this.session, user: this.me })
      })
    this.onChange()
    return ''
  }

  leave() {
    if (this.closed) return
    this.closed = true
    void this.send({ type: 'bye', from: this.session, user: this.me })
    for (const pc of this.pcs.values()) pc.close()
    this.pcs.clear()
    this.peers.clear()
    this.local?.getTracks().forEach((t) => t.stop())
    window.setTimeout(() => this.channel && void supabase.removeChannel(this.channel), 300)
    this.onChange()
  }

  toggleMic() {
    this.micOn = !this.micOn
    this.local?.getAudioTracks().forEach((t) => (t.enabled = this.micOn))
    this.onChange()
  }

  toggleCam() {
    const v = this.local?.getVideoTracks()
    if (!v?.length) return
    this.camOn = !this.camOn
    v.forEach((t) => (t.enabled = this.camOn))
    this.onChange()
  }

  /** Front or back camera (phones). */
  async flip() {
    if (!this.local?.getVideoTracks().length) return
    const facing = this.facing === 'user' ? 'environment' : 'user'
    try {
      const s = await navigator.mediaDevices.getUserMedia({ video: { facingMode: facing, width: { ideal: 640 } } })
      const track = s.getVideoTracks()[0]
      for (const pc of this.pcs.values()) {
        const sender = pc.getSenders().find((x) => x.track?.kind === 'video')
        await sender?.replaceTrack(track)
      }
      this.local.getVideoTracks().forEach((t) => {
        t.stop()
        this.local!.removeTrack(t)
      })
      this.local.addTrack(track)
      track.enabled = this.camOn
      this.facing = facing
      this.onChange()
    } catch {
      // only one camera: nothing to flip to
    }
  }

  // ---------- signalling (every message locked with the tour's key) ----------
  private async send(sig: Signal) {
    if (!this.channel) return
    const c = await this.lock.encrypt({ t: JSON.stringify(sig) })
    await this.channel.send({ type: 'broadcast', event: 'sig', payload: { c } })
  }

  private async receive(c: unknown) {
    if (this.closed || typeof c !== 'string') return
    const opened = await this.lock.decrypt(c)
    if (!opened) return // not locked with our tour's key: ignore it
    let sig: Signal
    try {
      sig = JSON.parse(opened.t)
    } catch {
      return
    }
    if (!sig?.from || sig.from === this.session) return
    if ('to' in sig && sig.to !== this.session) return

    if (sig.type === 'full') {
      this.full = true // the call is alive, just full: we must not end it
      this.onChange()
    } else if (sig.type === 'hello') {
      if (this.pcs.size >= MAX_IN_CALL - 1) {
        // tell the newcomer it is full, so they don't think the call is over
        await this.send({ type: 'full', from: this.session, user: this.me, to: sig.from })
        return
      }
      const pc = this.connect(sig.from, sig.user)
      await pc.setLocalDescription(await pc.createOffer())
      await this.send({ type: 'offer', from: this.session, user: this.me, to: sig.from, sdp: pc.localDescription!.sdp })
    } else if (sig.type === 'offer') {
      let pc = this.pcs.get(sig.from)
      if (!pc) {
        if (this.pcs.size >= MAX_IN_CALL - 1) return
        pc = this.connect(sig.from, sig.user)
      }
      if (pc.signalingState === 'have-local-offer') {
        // both offered at once: the phone with the smaller id waits for the other
        if (this.session < sig.from) return
        await pc.setLocalDescription({ type: 'rollback' })
      }
      await pc.setRemoteDescription({ type: 'offer', sdp: sig.sdp })
      await this.flushIce(sig.from, pc)
      await pc.setLocalDescription(await pc.createAnswer())
      await this.send({ type: 'answer', from: this.session, user: this.me, to: sig.from, sdp: pc.localDescription!.sdp })
    } else if (sig.type === 'answer') {
      const pc = this.pcs.get(sig.from)
      if (pc?.signalingState === 'have-local-offer') {
        await pc.setRemoteDescription({ type: 'answer', sdp: sig.sdp })
        await this.flushIce(sig.from, pc)
      }
    } else if (sig.type === 'ice') {
      const pc = this.pcs.get(sig.from)
      if (pc?.remoteDescription) await pc.addIceCandidate(sig.cand).catch(() => {})
      else this.pending.set(sig.from, [...(this.pending.get(sig.from) ?? []), sig.cand])
    } else if (sig.type === 'bye') {
      this.drop(sig.from)
    }
  }

  private async flushIce(from: string, pc: RTCPeerConnection) {
    for (const cand of this.pending.get(from) ?? []) await pc.addIceCandidate(cand).catch(() => {})
    this.pending.delete(from)
  }

  private connect(session: string, user: string) {
    this.drop(session)
    const pc = new RTCPeerConnection({ iceServers: this.ice })
    this.pcs.set(session, pc)
    this.peers.set(session, { session, user, stream: null, state: 'new' })
    this.local?.getTracks().forEach((t) => pc.addTrack(t, this.local!))
    pc.onicecandidate = (e) => {
      if (e.candidate) void this.send({ type: 'ice', from: this.session, user: this.me, to: session, cand: e.candidate.toJSON() })
    }
    pc.ontrack = (e) => {
      const p = this.peers.get(session)
      if (p) p.stream = e.streams[0] ?? new MediaStream([e.track])
      this.onChange()
    }
    pc.onconnectionstatechange = () => {
      const p = this.peers.get(session)
      if (p) p.state = pc.connectionState
      if (pc.connectionState === 'failed' || pc.connectionState === 'closed') this.drop(session)
      this.onChange()
    }
    this.onChange()
    return pc
  }

  private drop(session: string) {
    this.pcs.get(session)?.close()
    this.pcs.delete(session)
    this.pending.delete(session)
    if (this.peers.delete(session)) this.onChange()
  }
}
