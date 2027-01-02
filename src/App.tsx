import { lazy, Suspense, type ReactNode } from 'react'
import { Navigate, Route, Routes, useLocation } from 'react-router'
import { useSession } from './hooks/useSession'
import { isSupabaseConfigured } from './lib/supabase'
import { afterLoginPath, arrived, rememberPath } from './lib/afterLogin'
import { sharedLink } from './lib/shared'
import { useLang } from './lib/i18n'
import { useTrail } from './lib/trail'
import { AppShell } from './components/AppShell'
import { LeaveOverlay } from './components/LeaveOverlay'
import { Suspended } from './components/Suspended'
import { EmailCodeGate } from './components/EmailCodeGate'
import { Notice, Spinner } from './components/ui'
import WelcomeAuth from './pages/WelcomeAuth'
import Home from './pages/Home'
import Dashboard from './pages/Dashboard'
import { AUTH_HOLD } from './components/AuthForms'
import NotFound from './pages/NotFound'
import { t } from './lib/i18n'

// Screens other than the first ones load on demand, so the app opens fast on mobile data.
const Shared = lazy(() => import('./pages/Shared'))
const FeedPost = lazy(() => import('./pages/FeedPost'))
const Tag = lazy(() => import('./pages/Tag'))
const People = lazy(() => import('./pages/People'))
const Profile = lazy(() => import('./pages/Profile'))
const Arcade = lazy(() => import('./pages/Arcade'))
const ArcadeGame = lazy(() => import('./pages/ArcadeGame'))
const ArcadeUpload = lazy(() => import('./pages/ArcadeUpload'))
const MyGames = lazy(() => import('./pages/MyGames'))
const Join = lazy(() => import('./pages/Join'))
const NewPost = lazy(() => import('./pages/NewPost'))
const PostDetail = lazy(() => import('./pages/PostDetail'))
const MyWay = lazy(() => import('./pages/MyWay'))
const Wallet = lazy(() => import('./pages/Wallet'))
const Me = lazy(() => import('./pages/Me'))
const Settings = lazy(() => import('./pages/Settings'))
const Active = lazy(() => import('./pages/Active'))
const Scan = lazy(() => import('./pages/Scan'))
const About = lazy(() => import('./pages/About'))
const Terms = lazy(() => import('./pages/Terms'))
const Privacy = lazy(() => import('./pages/Privacy'))
const Cookies = lazy(() => import('./pages/Cookies'))
const Stay = lazy(() => import('./pages/Stay'))
const Tickets = lazy(() => import('./pages/Tickets'))
const Opportunities = lazy(() => import('./pages/Opportunities'))
const Opportunity = lazy(() => import('./pages/Opportunity'))
const PostOpportunity = lazy(() => import('./pages/PostOpportunity'))
const History = lazy(() => import('./pages/History'))
const Spare = lazy(() => import('./pages/Spare'))
const Tours = lazy(() => import('./pages/Tours'))
const TourNew = lazy(() => import('./pages/TourNew'))
const Tour = lazy(() => import('./pages/Tour'))
const TourJoin = lazy(() => import('./pages/TourJoin'))
const CircleAdmin = lazy(() => import('./pages/CircleAdmin'))
const Admin = lazy(() => import('./pages/Admin'))
const AdminPerson = lazy(() => import('./pages/AdminPerson'))
const Games = lazy(() => import('./pages/Games'))
const ResetPassword = lazy(() => import('./pages/ResetPassword'))
const Notifications = lazy(() => import('./pages/Notifications'))
const Messages = lazy(() => import('./pages/Messages'))
const Chat = lazy(() => import('./pages/Chat'))
const Contact = lazy(() => import('./pages/Contact'))
const Saved = lazy(() => import('./pages/Saved'))
const GamePlay = lazy(() => import('./pages/GamePlay'))

// Signed-in screens only. Without a session -> welcome page, or for a shared link that one item to look at (Shared.tsx); without a circle -> join one.
// Old addresses (invite links people already sent, notifications): same page under /events, keeping ? and #k=
function ToEvents() {
  const { pathname, search, hash } = useLocation()
  return <Navigate to={pathname.replace(/^\/tours/, '/events') + search + hash} replace />
}

function Protected({
  children,
  needCircle = true,
}: {
  children: ReactNode
  needCircle?: boolean
}) {
  const { loading, session, circles, banned, needsEmailCode } = useSession()
  const { pathname } = useLocation()
  if (loading) return <Spinner />
  if (!session) {
    rememberPath(pathname + window.location.hash) // come back here after sign-in
    const link = sharedLink(pathname)
    if (link) return <Shared key={link.id} link={link} />
    return <Navigate to="/welcome" replace />
  }
  if (banned) return <Suspended /> // a main admin deactivated this account
  if (needsEmailCode) return <EmailCodeGate /> // a new Google account: the 6-digit code from the email first
  if (needCircle && circles.length === 0) {
    rememberPath(pathname + window.location.hash) // an event link: on to it after joining a community
    return <Navigate to="/join" replace />
  }
  arrived(pathname + window.location.hash)
  return children
}

export default function App() {
  const { session, loading } = useSession()
  useTrail()
  useLang() // a new language draws every screen again

  if (!isSupabaseConfigured) {
    return (
      <div className="mx-auto max-w-[480px] p-4">
        <Notice>{t('Supabase is not set up: add your keys to .env.local and restart the app.')}</Notice>
      </div>
    )
  }

  return (
    <Suspense fallback={<Spinner />}>
      {/* sign-out / delete-account animation, above every screen */}
      <LeaveOverlay />
      <Routes>
        <Route
          path="/welcome"
          element={
            !loading && session && !sessionStorage.getItem(AUTH_HOLD) ? <Navigate to={afterLoginPath()} replace /> : <WelcomeAuth />
          }
        />
        <Route
          path="/login"
          element={
            !loading && session && !sessionStorage.getItem(AUTH_HOLD) ? <Navigate to={afterLoginPath()} replace /> : <WelcomeAuth />
          }
        />
        <Route path="/about" element={<About />} />
        <Route path="/terms" element={<Terms />} />
        <Route path="/privacy" element={<Privacy />} />
        <Route path="/cookies" element={<Cookies />} />
        <Route path="/contact" element={<Contact />} />
        {/* older links: details are added in Settings now */}
        <Route path="/complete-profile" element={<Navigate to="/settings/personal" replace />} />
        <Route
          path="/reset-password"
          element={
            <Protected needCircle={false}>
              <ResetPassword />
            </Protected>
          }
        />
        <Route
          path="/join"
          element={
            <Protected needCircle={false}>
              <Join />
            </Protected>
          }
        />
        <Route
          element={
            <Protected>
              <AppShell />
            </Protected>
          }
        >
          <Route index element={<Dashboard />} />
          <Route path="nearby" element={<Home />} />
          <Route path="new" element={<NewPost />} />
          <Route path="post/:id" element={<PostDetail />} />
          <Route path="route" element={<MyWay />} />
          <Route path="wallet" element={<Wallet />} />
          <Route path="feed/:id" element={<FeedPost />} />
          <Route path="tag/:tag" element={<Tag />} />
          <Route path="saved" element={<Saved />} />
          <Route path="people" element={<People />} />
          <Route path="u/:id" element={<Profile />} />
          <Route path="me" element={<Me />} />
          <Route path="profile" element={<Navigate to="/me" replace />} />
          <Route path="settings/:topic?" element={<Settings />} />
          <Route path="active" element={<Active />} />
          <Route path="scan" element={<Scan />} />
          <Route path="opportunities" element={<Opportunities />} />
          <Route path="opportunities/new" element={<PostOpportunity />} />
          <Route path="opportunities/:id" element={<Opportunity />} />
          <Route path="to-let" element={<Opportunities fixedKind="to_let" />} />
          <Route path="to-let/:id" element={<Opportunity />} />
          <Route path="history" element={<History />} />
          <Route path="spare" element={<Spare />} />
          <Route path="events" element={<Tours />} />
          <Route path="events/new" element={<TourNew />} />
          <Route path="events/join/:code" element={<TourJoin />} />
          <Route path="events/:id" element={<Tour />} />
          <Route path="tours/*" element={<ToEvents />} />
          <Route path="stay" element={<Stay />} />
          <Route path="tickets" element={<Tickets />} />
          <Route path="circle-admin/:id" element={<CircleAdmin />} />
          <Route path="admin" element={<Admin />} />
          <Route path="admin/user/:id" element={<AdminPerson />} />
          <Route path="games" element={<Arcade />} />
          <Route path="games/new" element={<ArcadeUpload />} />
          <Route path="games/mine" element={<MyGames />} />
          <Route path="games/g/:id" element={<ArcadeGame />} />
          <Route path="games/g/:id/edit" element={<ArcadeUpload />} />
          <Route path="games/daily" element={<Games />} />
          <Route path="games/:id" element={<GamePlay />} />
          <Route path="notifications" element={<Notifications />} />
          <Route path="messages" element={<Messages />} />
          <Route path="messages/:id" element={<Chat />} />
        </Route>
        <Route path="*" element={<NotFound />} />
      </Routes>
    </Suspense>
  )
}
