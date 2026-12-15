// Theme before the first paint (no flash): saved choice light / dark / system. See src/lib/theme.ts.
// Loaded by index.html as a file (not inline) so the Content-Security-Policy can allow only our own scripts.
;(function () {
  try {
    var pref = localStorage.getItem('hm-theme') || 'system'
    var dark = pref === 'dark' || (pref === 'system' && matchMedia('(prefers-color-scheme: dark)').matches)
    document.documentElement.dataset.theme = dark ? 'dark' : 'light'
    var accent = localStorage.getItem('hm-accent')
    // shortcut: a saved 'green' was the old default, so it shows orange unless green was chosen on purpose (hm-accent-v2)
    if (accent === 'green' && !localStorage.getItem('hm-accent-v2')) accent = 'orange'
    if (/^(blue|red|green|teal|rose)$/.test(accent || '')) document.documentElement.dataset.accent = accent
    if (dark) document.querySelector('meta[name="theme-color"]').content = '#0e0e10'
  } catch (e) {}
})()
