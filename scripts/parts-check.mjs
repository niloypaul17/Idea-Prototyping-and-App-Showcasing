// Proof that cutting a long video loses nothing: an iPhone-like film (HEVC, HDR, turned upright) is cut by the app's own code,
// then every picture and the sound of the parts are compared with the film. Needs ffmpeg. No network.
//   node scripts/parts-check.mjs [folder for the files]
import { execFileSync } from 'node:child_process'
import { existsSync, mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { originalParts } from '../src/lib/videoParts.ts'

const dir = process.argv[2] ?? mkdtempSync(join(tmpdir(), 'hm-parts-'))
mkdirSync(dir, { recursive: true })
const ff = (...a) => execFileSync('ffmpeg', ['-y', '-loglevel', 'error', ...a], { maxBuffer: 1 << 28 })
const probe = (f, what) => JSON.parse(execFileSync('ffprobe', ['-v', 'error', '-show_streams', '-show_format', '-of', 'json', f]))[what]
const hashes = (f, map) => ff('-i', f, '-map', map, '-f', 'framemd5', '-').toString().split('\n').filter((l) => l && !l.startsWith('#')).map((l) => l.split(',').at(-1).trim())
// without what lies before 0: the silence an encoder puts in front
const packets = (f, map) => ff('-i', f, '-map', map, '-c', 'copy', '-f', 'framemd5', '-').toString().split('\n').filter((l) => l && !l.startsWith('#')).map((l) => l.split(',')).filter((c) => Number(c[1]) >= 0).map((c) => c[5].trim())
let bad = 0
const ok = (c, what) => { console.log(`${c ? 'ok ' : 'BAD'} ${what}`); if (!c) bad++ }

for (const [name, open] of [['closed', 0], ['open', 1]]) {
  const film = join(dir, `film-${name}.mov`), flat = join(dir, `flat-${name}.mov`)
  if (!existsSync(film)) {
    ff('-f', 'lavfi', '-i', 'testsrc2=size=1280x720:rate=30:duration=10', '-f', 'lavfi', '-i', 'sine=frequency=440:duration=10', '-vf', 'noise=alls=20:allf=t,format=yuv420p10le', '-c:v', 'libx265', '-preset', 'ultrafast', '-b:v', '12M',
      '-x265-params', `log-level=error:keyint=30:min-keyint=30:open-gop=${open}:bframes=3:colorprim=bt2020:transfer=arib-std-b67:colormatrix=bt2020nc`, '-tag:v', 'hvc1', '-c:a', 'aac', '-metadata', 'location=+23.8103+090.4125/', flat)
    ff('-display_rotation', '-90', '-i', flat, '-c', 'copy', '-metadata', 'location=+23.8103+090.4125/', film)
  }
  const bytes = readFileSync(film)
  const parts = []
  for await (const p of originalParts(new File([bytes], 'film.mov', { type: 'video/quicktime' }), 'mov', false, 0, 6 * 1024 * 1024)) {
    const f = join(dir, `${name}-${parts.length}.mov`)
    writeFileSync(f, Buffer.from(await p.file.arrayBuffer()))
    parts.push({ f, seconds: p.seconds, size: p.file.size })
  }
  ok(parts.length > 2 && parts.every((p) => p.size < 6.3 * 1024 * 1024), `${name}: ${parts.length} parts, the biggest ${(Math.max(...parts.map((p) => p.size)) / 1048576).toFixed(1)} MB`)
  const [a, b] = [hashes(film, '0:v'), parts.flatMap((p) => hashes(p.f, '0:v'))]
  const lost = a.length - b.length
  ok(open ? lost >= 0 && lost <= 3 * parts.length : lost === 0 && a.every((h, i) => h === b[i]), `${name}: ${a.length} pictures in the film, ${b.length} in the parts${open ? '' : ', all the same'}`)
  const [sa, sb] = [packets(film, '0:a'), parts.flatMap((p) => packets(p.f, '0:a'))]
  ok(sa.length === sb.length && sa.every((h, i) => h === sb[i]), `${name}: the sound is the same, piece by piece (${sa.length})`)
  const v = probe(parts[1].f, 'streams').find((s) => s.codec_type === 'video')
  ok(v.color_transfer === 'arib-std-b67' && v.color_primaries === 'bt2020', `${name}: a later part is still HDR`)
  ok(v.side_data_list?.some((s) => Math.abs(s.rotation) === 90), `${name}: and still upright`)
  ok(!parts.some((p) => readFileSync(p.f).includes('+23.8103')), `${name}: no part knows the place`)
  const total = parts.reduce((s, p) => s + p.seconds, 0)
  ok(Math.abs(total - 10) < 0.1, `${name}: together ${total.toFixed(2)} s`)
}
process.exit(bad ? 1 : 0)
