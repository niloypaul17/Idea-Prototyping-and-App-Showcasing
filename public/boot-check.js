// Browsers older than 2023 (before Chrome 111, Safari 16.2, Firefox 113) cannot show the app's styles.
// Instead of a broken page they get a clear message. Runs right after <div id="root"> (see index.html).
if (!(window.CSS && CSS.supports && CSS.supports('color', 'color-mix(in srgb, red, blue)'))) {
  document.getElementById('root').innerHTML =
    '<div style="font:16px/1.5 system-ui,sans-serif;max-width:420px;margin:0 auto;padding:32px 20px;color:#1b1a17">' +
    '<p style="font-size:22px;font-weight:600;margin:0 0 8px">Please update your browser</p>' +
    '<p style="margin:0;color:#4a4842">Haatmilao works on Chrome, Edge, Firefox, Samsung Internet and Safari from 2023 or newer. ' +
    'Update your browser, or open this link in Chrome.</p></div>'
}
