// Terms and conditions (/terms, public): what using Haatmilao means, Shabash points are not money, safety,
// what is not allowed, accounts, tours and listings, and the open-source parts it uses. What we
// store and who sees it is on the privacy page (/privacy, Privacy.tsx).
import { ContactLink, LegalPage, Part } from '../components/LegalPage'
import { t } from '../lib/i18n'

export default function Terms() {
  return (
    <LegalPage
      title={t('Terms and conditions')}
      intro={
        <>
          {t('Haatmilao is a community app for people in the same campus, office or neighbourhood in Bangladesh: help each other with small favours, play and share games, plan group tours, and find jobs, internships and to-lets. By creating an account or using the app you agree to these terms.')}
        </>
      }
      other={{ to: '/privacy', label: 'Privacy policy' }}
    >
      <Part title={t('Who can use it')}>
        <li>{t('You must be 13 or older. If you are under 18, use Haatmilao with a parent or guardian\'s permission, and meet people only in public places.')}</li>
        <li>{t('Use your real name. When you add a mobile number, it must be your own Bangladeshi number. One account per person.')}</li>
        <li>{t('Keep your password to yourself. You are responsible for what is done with your account.')}</li>
      </Part>

      <Part title={t('The service')}>
        <li>{t('Haatmilao is free. It is provided as it is: we work to keep it correct and available, but we can\'t promise it never fails or loses data.')}</li>
        <li>{t('We are not responsible for loss that comes from using it, as far as the law of Bangladesh allows.')}</li>
        <li>{t('We may change or stop features. Important changes to these terms are shown in the app before they apply.')}</li>
      </Part>

      <Part title={t('Shabash points are not money')}>
        <li>{t('Shabash points are thanks and points for helping. They have no money value and can\'t be bought, sold, exchanged or cashed out.')}</li>
        <li>{t('Nothing in Haatmilao is a payment service. Never pay anyone because of something you saw here.')}</li>
        <li>{t('Game points, streaks and badges are for fun. Plays made by scripts or bots don\'t count and can lead to deactivation.')}</li>
      </Part>

      <Part title={t('Communities')}>
        <li>{t('A community is a group such as a campus, office or area. Its admin can post notices, hide posts that break these terms and remove members.')}</li>
        <li>{t('What you post in a community is seen by its members. Keep it kind and true.')}</li>
      </Part>

      <Part title={t('Sending things (Relay Chain)')}>
        <li>{t('Relay Chain is for small things worth up to 1,500 taka. It never carries cash, phones, documents, medicine, jewellery, weapons or alcohol.')}</li>
        <li>{t('Only Trusted members carry, and every hand-over is checked with a photo. If something goes wrong, anyone in the relay can freeze it and the admins review it.')}</li>
        <li>{t('We can\'t give lost or stolen things back or pay for them. Send only what you can afford to lose. For a crime, tell the police; we help with what we hold about an account when the law asks.')}</li>
      </Part>

      <Part title={t('Games made by members')}>
        <li>{t('Only upload games you made or have the right to share. No viruses, hacking tools, cheats for other apps, stolen work, adult or hateful content.')}</li>
        <li>{t('An admin checks every game and every change before it goes live. Browser games run in a sandbox; downloads may be scanned, but no scan is perfect, so only run files from people you trust.')}</li>
        <li>{t('Breaking these rules means the game is removed and the account can be banned. Report any game that looks wrong.')}</li>
      </Part>

      <Part title={t('Be safe')}>
        <li>{t('Help happens between people, not by us. You decide whom you meet; meet in public places.')}</li>
        <li>{t('In an emergency call 999. For blood requests, confirm with the hospital before going.')}</li>
        <li>{t('Haatmilao AI can be wrong. Check anything important yourself. It only helps with Haatmilao.')}</li>
      </Part>

      <Part title={t('Tours and group chats')}>
        <li>{t('The person who plans a tour is its admin. The admin can make moderators, remove people, delete the chat and cancel the tour. Moderators can remove members.')}</li>
        <li>{t('Share only photos, voice notes and files you have the right to share. Deleting the chat or the tour deletes its files.')}</li>
        <li>{t('Costs noted in a tour are reminders between friends, not bills.')}</li>
      </Part>

      <Part title={t('Jobs, internships and to-lets')}>
        <li>{t('Post only real offers you are allowed to make. Photos of a room must show that room.')}</li>
        <li>{t('Haatmilao does not check employers or landlords. Never pay a fee to apply or to see a flat.')}</li>
        <li>{t('You can delete your listing at any time; its photos are deleted with it.')}</li>
      </Part>

      <Part title={t('Not allowed')}>
        <li>{t('Cash deals, weapons, drugs, other people\'s documents, harassment, hate, scams, or anything illegal in Bangladesh.')}</li>
        <li>{t('Trying to break into accounts, read other people\'s data, trick the AI, or overload the app.')}</li>
        <li>{t('Report anything wrong with the flag button. Admins can hide it, deactivate the account or remove it. A deactivated person can write to the admins from the app.')}</li>
      </Part>

      <Part title={t('Built with free, open-source parts')}>
        <li>{t('React, React Router, Supabase JS (MIT), Leaflet (BSD), React Leaflet (Hippocratic License 2.1), lucide icons (ISC), jsQR (Apache 2.0), qrcode, web-push and browser-image-compression (MIT).')} {t('mediabunny (MPL 2.0) and MapLibre GL (BSD).')}</li>
        <li>{t('Songs in posts and stories are free music from Wikimedia Commons: public domain, CC0 or Creative Commons Attribution (CC BY). The artist and the licence are shown with every song, and a post plays only a part of it. Do not add music you have no right to use to your own videos.')}</li>
        <li>{t('Fonts: Inter Tight and JetBrains Mono (SIL Open Font License).')}</li>
        <li>{t('Map data © OpenStreetMap contributors (ODbL), map style © CARTO. Sustainable Development Goal colours and numbers belong to the United Nations and are shown for information only.')}</li>
        <li>{t('The Haatmilao name, logo and icons are our own. "AIUB Campus" is a sample community; Haatmilao is not run by or for any university.')}</li>
      </Part>

      <Part title={t('Questions')}>
        <li>
          {t('Write to')} <ContactLink /> {t('or use the contact form.')}
        </li>
      </Part>
    </LegalPage>
  )
}
