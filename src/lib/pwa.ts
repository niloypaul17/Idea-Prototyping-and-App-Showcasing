import { registerSW } from 'virtual:pwa-register'

// Offline support + instant updates.
// The service worker keeps a copy of the app so it opens fast and works on weak mobile data.
// When we deploy a new version, the browser downloads it in the background; with autoUpdate,
// registerSW reloads the page into the new version as soon as it is ready, so nobody is stuck
// on an old copy. We also ask for updates when the app is opened again and once an hour.
// Not while a window is open or a post is being sent (PostingBar.tsx): a reload would lose it.
function reloadWhenFree() {
  if (document.querySelector('[role="dialog"], .posting-card, .posting-line')) setTimeout(reloadWhenFree, 2000)
  else location.reload()
}

export function startPwa() {
  if (!('serviceWorker' in navigator)) return
  registerSW({
    immediate: true,
    onNeedReload: reloadWhenFree,
    onRegisteredSW(_url, registration) {
      if (!registration) return
      const check = () => {
        if (navigator.onLine) void registration.update()
      }
      setInterval(check, 60 * 60 * 1000)
      document.addEventListener('visibilitychange', () => {
        if (document.visibilityState === 'visible') check()
      })
    },
  })
}
