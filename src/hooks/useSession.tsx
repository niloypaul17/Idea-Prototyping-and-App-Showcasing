import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from 'react'
import type { Session } from '@supabase/supabase-js'
import { PUBLIC_PROFILE, supabase } from '../lib/supabase'
import { forgetLinks } from '../lib/mediaLinks'
import type { Circle, Profile } from '../types'
import { TERMS_VERSION } from '../lib/validate'
import { forgetDevice } from '../lib/push'
import { forgetKept, keep, kept } from '../lib/kept'
import { NEED_KEY, VIEW_KEY, chosenOf, neededOf, readNeed, type Need, type Rank } from '../lib/community'

// Everything the app needs to know about "me": login, profile, circles and the circle in view.
interface SessionState {
  loading: boolean
  session: Session | null
  profile: Profile | null
  circles: Circle[]
  /** what the chooser at the top stands on: one of my communities, or null for All */
  chosen: Circle | null
  /** the community to use where one is needed, also when All is chosen (lib/community.ts) */
  circle: Circle | null
  circleByAi: boolean
  circleUnsure: boolean
  setCircleId: (id: string) => void
  /** the community for screens that need one, while the chooser stays on All */
  setNeed: (id: string, by: 'me' | 'ai') => void
  refresh: () => Promise<void>
  // admin rights, decided by the database (my_admin_status); the app only uses them to show screens
  isAppAdmin: boolean
  adminCircleIds: string[]
  banned: boolean
  /** my private details (birth date, mobile, city, terms, CV, theme). Birth date, mobile and city
   *  may be empty: Google sign-ins add them later (Home card, Settings > Private details). */
  privateProfile: PrivateProfile | null
  /** a Google account that has not confirmed its email with a code yet: the app shows EmailCodeGate */
  needsEmailCode: boolean
}

export interface PrivateProfile {
  birth_date: string | null
  phone: string | null
  city: string | null
  terms_version: string
  cv_path: string | null
  theme: string
  email_updates: boolean
  /** when the email was confirmed with a 6-digit code (email sign-up, or the code after Google) */
  email_code_at: string | null
}

interface AdminStatus {
  app_admin: boolean
  circles: string[]
  banned: boolean
}
type Me = { profile: Profile; circles: Circle[]; ranks: Rank[]; admin: AdminStatus; priv: PrivateProfile }
const NO_ADMIN: AdminStatus = { app_admin: false, circles: [], banned: false }

const SessionContext = createContext<SessionState | null>(null)

export function SessionProvider({ children }: { children: ReactNode }) {
  const [ready, setReady] = useState(false)
  // whose profile and circles are loaded: until it matches the session, screens wait
  const [loadedFor, setLoadedFor] = useState<string | null>(null)
  const [session, setSession] = useState<Session | null>(null)
  const [profile, setProfile] = useState<Profile | null>(null)
  const [circles, setCircles] = useState<Circle[]>([])
  const [admin, setAdmin] = useState<AdminStatus>(NO_ADMIN)
  const [privateProfile, setPrivateProfile] = useState<PrivateProfile | null>(null)
  const [circleId, setCircleIdState] = useState<string | null>(() =>
    localStorage.getItem(VIEW_KEY),
  )
  const [ranks, setRanks] = useState<Rank[]>([])
  const [need, setNeedState] = useState<Need | null>(readNeed)

  const load = useCallback(async (s: Session | null, first = false) => {
    if (!s) {
      setProfile(null)
      setCircles([])
      setRanks([])
      setAdmin(NO_ADMIN)
      setPrivateProfile(null)
      setLoadedFor(null)
      return
    }
    // what this device knows from last time, at once
    const old = kept<Me>(s.user.id, 'me')
    if (old && first) {
      setProfile(old.profile)
      setCircles(old.circles)
      setRanks(old.ranks)
      setAdmin(old.admin)
      setPrivateProfile(old.priv)
      setLoadedFor(s.user.id)
    }
    const [p, credits, c, a, pp, top] = await Promise.all([
      supabase.from('profiles').select(PUBLIC_PROFILE).eq('id', s.user.id).single(),
      // my balance is private to me: only this function returns it
      supabase.rpc('my_credits'),
      // only circles I am a member of (asked for explicitly: main admins may read every circle)
      supabase
        .from('circles')
        .select('id, name, kind, code, center_lat, center_lng, circle_members!inner(user_id)')
        .eq('circle_members.user_id', s.user.id)
        .order('name'),
      supabase.rpc('my_admin_status'),
      // only I (and main admins) can read this row
      supabase
        .from('profile_private')
        .select('birth_date, phone, city, terms_version, cv_path, theme, email_updates, email_code_at')
        .eq('user_id', s.user.id)
        .maybeSingle(),
      supabase.rpc('my_top_community'),
    ])
    // no answer: what is on the screen stays. An empty answer would look like a person without communities
    if ([p, c, a, pp].some((r) => r.error && (r.status === 0 || r.status >= 500))) return
    const mine = p.data ? ({ ...p.data, credits: credits.data ?? 0 } as Profile) : null
    setProfile(mine)
    setCircles(c.data ?? [])
    setRanks((top.data ?? []) as Rank[])
    setAdmin((a.data as AdminStatus | null) ?? NO_ADMIN)
    let priv = (pp.data as PrivateProfile | null) ?? null
    if (!priv && p.data) {
      // first sign-in (Google, or an older account): the sign-in screen said "By continuing you
      // agree to the Terms"; record it, and go straight into the app
      await supabase.rpc('accept_terms', { p_version: TERMS_VERSION })
      const again = await supabase
        .from('profile_private')
        .select('birth_date, phone, city, terms_version, cv_path, theme, email_updates, email_code_at')
        .eq('user_id', s.user.id)
        .maybeSingle()
      priv = (again.data as PrivateProfile | null) ?? null
    }
    setPrivateProfile(priv)
    setLoadedFor(s.user.id)
    if (mine && priv) keep(s.user.id, 'me', { profile: mine, circles: c.data ?? [], ranks: (top.data ?? []) as Rank[], admin: (a.data as AdminStatus | null) ?? NO_ADMIN, priv } satisfies Me)
  }, [])

  useEffect(() => {
    supabase.auth.getSession().then(async ({ data }) => {
      setSession(data.session)
      setReady(true)
      await load(data.session, true)
    })
    const { data: sub } = supabase.auth.onAuthStateChange((event, s) => {
      setSession(s)
      if (event === 'SIGNED_OUT') {
        forgetLinks()
        forgetKept()
        void forgetDevice().catch(() => undefined) // also when the session simply ran out
      }
      // Supabase advises not to call it from inside this callback, so load right after
      if (event === 'SIGNED_IN' || event === 'SIGNED_OUT' || event === 'USER_UPDATED')
        setTimeout(() => void load(s), 0)
    })
    return () => sub.subscription.unsubscribe()
  }, [load])

  const setCircleId = (id: string) => {
    localStorage.setItem(VIEW_KEY, id)
    setCircleIdState(id)
  }

  const setNeed = useCallback((id: string, by: 'me' | 'ai') => {
    const next = { id, by, at: Date.now() }
    localStorage.setItem(NEED_KEY, JSON.stringify(next))
    setNeedState(next)
  }, [])

  const loading = !ready || (session !== null && loadedFor !== session.user.id)
  // Google-only accounts confirm their email with a code once (email sign-ups did it when they signed up)
  const providers = (session?.user.app_metadata?.providers as string[] | undefined) ?? []
  const needsEmailCode = Boolean(session && privateProfile && !privateProfile.email_code_at && !providers.includes('email'))
  const chosen = chosenOf(circles, circleId)
  const { circle, byAi: circleByAi, unsure: circleUnsure } = neededOf(circles, circleId, need, ranks)

  return (
    <SessionContext.Provider
      value={{
        loading,
        session,
        profile,
        circles,
        chosen,
        circle,
        circleByAi,
        circleUnsure,
        setCircleId,
        setNeed,
        refresh: () => load(session),
        isAppAdmin: admin.app_admin,
        adminCircleIds: admin.circles,
        banned: admin.banned,
        privateProfile,
        needsEmailCode,
      }}
    >
      {children}
    </SessionContext.Provider>
  )
}

export function useSession(): SessionState {
  const ctx = useContext(SessionContext)
  if (!ctx) throw new Error('useSession must be used inside <SessionProvider>')
  return ctx
}
