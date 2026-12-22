// Cookie policy (/cookies, public): the small things Haatmilao keeps in your browser. Everything listed is
// strictly necessary (sign-in, your choices, the chat key), so no cookie banner is needed. There is no
// analytics, advertising or tracking code at all; if that ever changes, it must load only after a "yes"
//. Keep this list in step with the code (grep localStorage / sessionStorage).
import { LegalPage, Part } from '../components/LegalPage'
import { t } from '../lib/i18n'

export default function Cookies() {
  return (
    <LegalPage
      title={t('Cookie policy')}
      intro={<>{t('The small pieces of information Haatmilao keeps in your browser, why, and how to clear them.')}</>}
      other={{ to: '/privacy', label: 'Privacy policy' }}
    >
      <Part title={t('What we keep, and why')}>
        <li>{t('Sign-in: your session (Supabase) so you stay signed in. Without it the app cannot know who you are.')}</li>
        <li>{t('Your choices: light or dark mode, colour, chosen community, closed notices, photo quality (HD or SD) in tour chats.')}</li>
        <li>{t('Chat key: a lock key made on your phone for tour chats. It never leaves the device, and the server only gets its public half.')}</li>
        <li>{t('Short-lived notes for this visit only (cleared when you close the tab): where to go after sign-in, that a sign-in code was sent, that the app reloaded once for an update.')}</li>
        <li>{t('Hotel search: the hotels found for an area on the Stay map are kept for 24 hours on your phone so the same search is not asked twice.')}</li>
        <li>{t('Offline copy: the app files and map pictures, so the app opens fast and works with a weak connection.')}</li>
      </Part>

      <Part title={t('What we do not use')}>
        <li>{t('No analytics, no advertising, no tracking pixels and no social-media buttons.')}</li>
        <li>{t('Nothing is loaded from third parties until it is needed for what you asked for: map pictures when you open a map, place search when you type a place.')}</li>
        <li>{t('If we ever add optional measuring, it will be off until you say yes, and you will be able to say no without losing anything.')}</li>
      </Part>

      <Part title={t('Your control')}>
        <li>{t('You can clear all of this in your browser settings (site data). You will be signed out, and tour chats on that phone need another member to open the tour so the chat key can be shared again.')}</li>
        <li>{t('Signing out removes your session. Deleting your account (Settings) removes your data from our servers.')}</li>
      </Part>
    </LegalPage>
  )
}
